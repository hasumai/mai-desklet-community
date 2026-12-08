'use strict';
const { EventEmitter } = require('node:events');
const { discoverCli } = require('./discovery.cjs');
const { QuotaRpc } = require('./rpc.cjs');
const { cleanAccount, cleanLimits, MESSAGES, emptyState, describeFailure } = require('./state.cjs');

class QuotaService extends EventEmitter {
  constructor({ discover = discoverCli, rpcFactory = (file, opts) => new QuotaRpc(file, opts),
    cwd, pollMs = 60000, notificationDelayMs = 300, now = Date.now } = {}) {
    super();
    this.discover = discover; this.rpcFactory = rpcFactory; this.cwd = cwd;
    this.pollMs = pollMs; this.notificationDelayMs = notificationDelayMs; this.now = now;
    this.state = emptyState(); this.generation = 0; this.enabled = false;
    this.rpc = null; this.inFlight = null; this.pollTimer = null; this.updateTimer = null;
    this.notificationPending = false; this.accountRevision = 0; this.accountId = null;
    this.discoveryAbort = null; this.lastReadStartedAt = -Infinity;
  }
  getState() { return structuredClone(this.state); }
  publish(change) { Object.assign(this.state, change); this.emit('update', this.getState()); }
  setStatus(status, change = {}) { this.publish({ status, message: MESSAGES[status], ...change }); }
  refresh() {
    if (this.inFlight) return this.inFlight;
    if (!this.enabled) {
      this.enabled = true; this.generation++;
      this.pollTimer = setInterval(() => this.refresh(), this.pollMs); this.pollTimer.unref?.();
    }
    const generation = this.generation;
    const promise = this.read(generation).finally(() => {
      if (generation !== this.generation) return;
      this.inFlight = null;
      if (this.notificationPending) { this.notificationPending = false; this.queueNotification(); }
    }).then(() => this.getState());
    this.inFlight = promise;
    return promise;
  }
  queueNotification(method) {
    if (!this.enabled) return;
    if (method === 'account/updated') {
      this.accountRevision++;
      this.setStatus('connecting', { account: null, buckets: [], ordinaryUsageAllowed: null, updatedAt: null });
    }
    // A rate notification during a read is covered by that read (or the next
    // periodic poll). Only an account switch invalidates an in-flight result.
    // Otherwise a server notifying on every read could cause an infinite loop.
    if (this.inFlight) { if (method === 'account/updated') this.notificationPending = true; return; }
    if (this.updateTimer) return;
    const delay = method === 'account/rateLimits/updated' ? Math.max(this.notificationDelayMs, this.lastReadStartedAt + 5000 - this.now()) : this.notificationDelayMs;
    this.updateTimer = setTimeout(() => { this.updateTimer = null; if (this.enabled) this.refresh(); }, delay);
    this.updateTimer.unref?.();
  }
  async read(generation) {
    this.lastReadStartedAt = this.now();
    let step = 'discovery';
    this.publish({ refreshing: true, failure: null, step });
    try {
      if (!this.rpc || this.rpc.closed) {
        this.setStatus('connecting');
        this.discoveryAbort = new AbortController();
        const cli = await this.discover({ cwd: this.cwd, signal: this.discoveryAbort.signal });
        if (generation !== this.generation) return this.getState();
        this.discoveryAbort = null;
        const rpc = this.rpcFactory(cli.file, { cwd: this.cwd });
        this.rpc = rpc; this.publish({ cliVersion: cli.version, connectionSource: cli.source === 'desktop' ? 'desktop' : 'cli' });
        rpc.on('account-change', method => { if (this.rpc === rpc) this.queueNotification(method); });
        rpc.on('closed', code => {
          if (generation !== this.generation || this.rpc !== rpc) return;
          this.rpc = null;
          if (code !== 'disconnected') this.setStatus('error', { refreshing: false, ...describeFailure(code,this.state.step) });
        });
        step = 'initialize'; this.publish({step});
        await rpc.initialize();
      }
      const rpc = this.rpc;
      const accountRevision = this.accountRevision;
      step = 'account'; this.publish({step});
      const accountResult = cleanAccount(await rpc.request('account/read', { refreshToken: false }));
      if (generation !== this.generation || accountRevision !== this.accountRevision) return this.getState();
      if (accountResult.status !== 'ready') {
        this.accountId = null;
        this.setStatus(accountResult.status, { account: null, buckets: [], ordinaryUsageAllowed: null, updatedAt: null });
        return this.getState();
      }
      // A different visible identity must never inherit another account's data.
      const changed = JSON.stringify(accountResult.account) !== JSON.stringify(this.state.account);
      if (changed) this.accountId = null;
      this.publish({ account: accountResult.account, ...(changed ? { buckets: [], ordinaryUsageAllowed: null, updatedAt: null } : {}) });
      step = 'limits'; this.publish({step});
      const rawLimits = await rpc.request('account/rateLimits/read');
      const limits = cleanLimits(rawLimits);
      if (generation !== this.generation) return this.getState();
      // If login changed during a read, discard that read and verify again.
      if (accountRevision !== this.accountRevision) return this.getState();
      this.accountId = typeof rawLimits.accountId === 'string' ? rawLimits.accountId.slice(0, 200) : null;
      const hasWindow = limits.buckets.some(bucket => bucket.primary || bucket.secondary);
      this.setStatus(hasWindow ? 'ready' : 'unavailable', { ...limits, updatedAt: this.now(), step:null, failure:null,
        ...(limits.ordinaryUsageAllowed === false ? { message: '当前账号普通用量不可用；详情以 Codex 提示为准。' } : {}) });
    } catch (error) {
      if (generation !== this.generation) return this.getState();
      const status = ['missing-cli', 'unsupported'].includes(error?.code) ? error.code : 'error';
      this.setStatus(status, status === 'error' ? describeFailure(error?.code,step) : {failure:null});
      if (status === 'unsupported') { const rpc = this.rpc; this.rpc = null; rpc?.close(); }
    } finally {
      if (generation === this.generation) this.publish({ refreshing: false });
    }
    return this.getState();
  }
  disconnect() {
    this.enabled = false; this.generation++; this.notificationPending = false;
    this.discoveryAbort?.abort(); this.discoveryAbort = null; this.accountId = null;
    clearInterval(this.pollTimer); clearTimeout(this.updateTimer);
    this.pollTimer = null; this.updateTimer = null; this.inFlight = null;
    const rpc = this.rpc; this.rpc = null; rpc?.close();
    this.state = emptyState(); this.emit('update', this.getState());
    return this.getState();
  }
}
module.exports = { QuotaService };
