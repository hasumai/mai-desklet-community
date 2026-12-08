'use strict';
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const { QuotaError } = require('./errors.cjs');
const METHODS = new Set(['initialize', 'account/read', 'account/rateLimits/read']);

// Dedicated quota-only JSONL client. Raw errors and stderr deliberately never
// leave this process: upstream diagnostics can contain account/private data.
class QuotaRpc extends EventEmitter {
  constructor(file, { spawnProcess = spawn, timeoutMs = 30000, maxLineBytes = 1024 * 1024,
    cwd, env = process.env, args = ['app-server'] } = {}) {
    super();
    this.pending = new Map(); this.nextId = 1; this.closed = false;
    this.buffer = ''; this.timeoutMs = timeoutMs; this.maxLineBytes = maxLineBytes;
    try { this.child = spawnProcess(file, args, { shell: false, windowsHide: true, cwd, env, stdio: ['pipe', 'pipe', 'pipe'] }); }
    catch { this.closed = true; throw new QuotaError('launch-failed'); }
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', chunk => this.receive(chunk));
    this.child.stderr.on('data', () => {});
    this.child.on('error', () => this.fail('launch-failed'));
    this.child.on('exit', () => this.fail('connection-lost'));
    this.child.stdin.on('error', () => this.fail('connection-lost'));
  }
  send(message) {
    if (this.closed) throw new QuotaError('connection-lost');
    this.child.stdin.write(JSON.stringify(message) + '\n');
  }
  request(method, params) {
    if (!METHODS.has(method)) return Promise.reject(new QuotaError('method-blocked'));
    if (this.closed) return Promise.reject(new QuotaError('connection-lost'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.fail('timeout'), method === 'initialize' ? Math.min(this.timeoutMs,12000) : this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.send(params === undefined ? { id, method } : { id, method, params }); }
      catch { this.fail('connection-lost'); }
    });
  }
  async initialize() {
    await this.request('initialize', { clientInfo: { name: 'island_desktop_quota', title: 'Island Desktop Quota', version: '0.2.0' }, capabilities: { experimentalApi: false } });
    this.send({ method: 'initialized' });
  }
  receive(chunk) {
    if (this.closed) return;
    this.buffer += chunk;
    let newline;
    while ((newline = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, newline); this.buffer = this.buffer.slice(newline + 1);
      if (Buffer.byteLength(line, 'utf8') > this.maxLineBytes) { this.fail('protocol-error'); return; }
      if (!line.trim()) continue;
      let message;
      try { message = JSON.parse(line); } catch { this.fail('protocol-error'); return; }
      if (!message || typeof message !== 'object' || Array.isArray(message)) { this.fail('protocol-error'); return; }
      if (typeof message.method === 'string') {
        if (Object.hasOwn(message, 'id')) {
          // Never perform tool, token refresh, login, filesystem, or approval requests.
          try { this.send({ id: message.id, error: { code: -32601, message: 'Quota-only client: request unsupported' } }); } catch {}
        } else if (['account/updated', 'account/rateLimits/updated'].includes(message.method)) {
          // Notification data is not forwarded. A fresh account read avoids
          // attaching a new account's limits to the previous account identity.
          this.emit('account-change', message.method);
        }
        continue;
      }
      const entry = this.pending.get(message.id);
      if (!entry) continue;
      this.pending.delete(message.id); clearTimeout(entry.timer);
      if (message.error) entry.reject(new QuotaError(message.error.code === -32601 ? 'unsupported' : 'request-failed'));
      else if (!Object.hasOwn(message, 'result')) entry.reject(new QuotaError('protocol-error'));
      else entry.resolve(message.result);
    }
    if (Buffer.byteLength(this.buffer, 'utf8') > this.maxLineBytes) this.fail('protocol-error');
  }
  fail(code) {
    if (this.closed) return;
    this.closed = true;
    for (const { reject, timer } of this.pending.values()) { clearTimeout(timer); reject(new QuotaError(code)); }
    this.pending.clear(); this.buffer = '';
    this.child.stdin.destroy();
    if (this.child.exitCode === null) this.child.kill();
    this.emit('closed', code);
  }
  close() { this.fail('disconnected'); }
}
module.exports = { QuotaRpc };
