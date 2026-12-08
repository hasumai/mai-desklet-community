'use strict';
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { UsageStore, preferences, identity, csv } = require('./store.cjs');
const { collect, samplerPath } = require('./collector.cjs');
class UsageService extends EventEmitter {
  constructor({ directory, clock = Date.now, collector = collect, available = process.platform === 'win32' && fs.existsSync(samplerPath()), ownPid = process.pid, store } = {}) {
    super(); this.clock = clock; this.collector = collector; this.available = available; this.ownPid = ownPid;
    this.enabled = false; this.status = available ? 'paused' : 'unavailable'; this.activity = 'unknown'; this.blocks = new Set(); this.previous = null; this.runStart = 0;
    this.resumeAt = 0; this.resumeTimer = null; this.retentionTimer=null;
    this.prefs = null; this.message = ''; this.closed = false;
    try {
      this.store = store || new UsageStore(path.join(directory, 'usage.sqlite'));
      const saved = this.store.get('preferences', null); this.prefs = saved ? preferences(saved) : null;
      this.scheduleRetention();
      // A timed pause is one atomic preference, alongside the older true/false values.
      const mode = this.store.get('enabled', true);
      if (available && Number.isSafeInteger(mode) && mode > 0) {
        this.resumeAt = mode;
        this.checkResume();
      } else if (available && mode === true) { this.enabled = true; this.start(); }
    } catch { this.fail('使用记录无法打开，请检查本机存储后重试。'); }
  }
  getSnapshot() {
    const now = this.clock(), date = new Date(now), month = new Date(date.getFullYear(), date.getMonth(), 1), week = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    week.setDate(week.getDate() - (week.getDay() + 6) % 7);
    let sessions = [];
    try { if (this.store) sessions = this.store.sessions(Math.min(+month, +week)); }
    catch { this.cancelResume(); this.stop(); this.enabled = false; this.status = 'error'; this.message = '使用记录读取失败，请检查本机存储。'; try { this.store.set('enabled', false); } catch {} }
    return { available: this.available, storageReady: Boolean(this.store), enabled: this.enabled, status: this.status, resumeAt: this.resumeAt,
      activity: this.activity, currentApp: this.enabled && this.activity === 'active' ? this.previous?.app || '' : '',
      preferences: this.prefs, message: this.message, updatedAt: now, sessions };
  }
  publish() { if (!this.closed) this.emit('update', this.getSnapshot()); }
  stop() { this.stopCollector?.(); this.stopCollector = null; this.previous = null; this.runStart = 0; }
  fail(message = '采集暂时中断，点击开始记录可重试。') {
    this.cancelResume(); this.stop(); this.enabled = false; this.status = 'error'; this.activity = 'unknown'; this.message = message;
    try { this.store?.set('enabled', false); } catch { /* Keep the original data intact. */ }
    this.publish();
  }
  start() {
    if (!this.enabled || this.blocks.size || this.closed) return;
    this.stop(); this.status = 'starting'; this.message = ''; this.activity = 'unknown';
    try { this.stopCollector = this.collector({ onSample: sample => this.sample(sample), onError: () => this.fail() }); }
    catch { this.fail(); }
  }
  cancelResume() {
    clearTimeout(this.resumeTimer);
    this.resumeTimer = null;
    this.resumeAt = 0;
  }
  checkResume() {
    clearTimeout(this.resumeTimer);
    this.resumeTimer = null;
    if (!this.resumeAt || this.closed) return;
    const remaining = this.resumeAt - this.clock();
    if (remaining <= 0) {
      try { this.setEnabled(true); }
      catch { this.fail('使用记录未能恢复，请手动重试。'); }
    } else {
      this.resumeTimer = setTimeout(() => this.checkResume(), Math.min(remaining, 15 * 60000));
      this.resumeTimer.unref();
    }
  }
  pauseBriefly() {
    if (!this.available || !this.store || this.closed) throw new Error('Usage unavailable');
    if (!this.enabled) return this.getSnapshot();
    const deadline = this.clock() + 15 * 60000;
    this.store.set('enabled', deadline);
    this.enabled = false;
    this.stop();
    this.status = 'paused'; this.activity = 'unknown'; this.message = '';
    this.resumeAt = deadline;
    this.checkResume();
    this.publish();
    return this.getSnapshot();
  }
  setEnabled(value) {
    if (!this.available || !this.store || this.closed) throw new Error('Usage unavailable');
    if (!this.resumeAt && this.enabled === value && this.status !== 'error') return this.getSnapshot();
    this.store.set('enabled', value); this.cancelResume(); this.enabled = value; this.message = '';
    if (value) { this.start(); if (this.blocks.size) this.status = 'recording'; }
    else { this.stop(); this.status = 'paused'; this.activity = 'unknown'; }
    this.publish(); return this.getSnapshot();
  }
  scheduleRetention() {
    clearTimeout(this.retentionTimer);
    if (!this.prefs?.retentionDays || this.closed) return;
    this.store.prune(this.clock() - this.prefs.retentionDays * 86400000);
    this.retentionTimer=setTimeout(()=>{
      try { this.scheduleRetention(); this.publish(); }
      catch { this.fail('使用记录清理失败，请检查本机存储'); }
    },3600000);
    this.retentionTimer.unref();
  }
  configure(raw) {
    if (!this.store || this.closed) throw new Error('Usage storage unavailable');
    const prefs = preferences(raw); this.store.set('preferences', prefs); this.prefs = prefs; this.scheduleRetention();
    // A new baseline prevents a setting change from reclassifying past intervals.
    this.previous = null; this.runStart = 0; this.publish(); return this.getSnapshot();
  }
  block(reason, value) {
    if (value) this.blocks.add(reason); else this.blocks.delete(reason);
    this.stop();
    if (this.blocks.size) { this.activity = this.blocks.has('locked') ? 'locked' : 'suspended'; if (this.enabled) this.status = 'recording'; }
    else if (this.resumeAt) this.checkResume();
    else if (this.enabled) this.start();
    this.publish();
  }
  classify(sample) {
    if (sample.idleMs >= (this.prefs?.idleMinutes || 5) * 60000) return 'idle';
    if (!sample.app || !sample.pid) return 'unknown';
    if (sample.pid === this.ownPid) return 'self';
    if ((this.prefs?.excludedApps || []).some(name => identity(name) === identity(sample.app))) return 'excluded';
    return 'active';
  }
  sample(raw) {
    if (!this.enabled || this.blocks.size || this.closed) return;
    const now = this.clock(), sample = { ...raw, app: raw.app.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 80), wall: now };
    const activity = this.classify(sample), previous = this.previous;
    if (previous) {
      const elapsed = sample.tick - previous.tick, wallElapsed = now - previous.wall;
      if (elapsed > 0 && elapsed <= 6500 && Math.abs(wallElapsed - elapsed) <= 1500 && wallElapsed > 0) {
        const kind = activity === 'idle' || previous.activity === 'idle' ? 'idle' : previous.activity === 'active' ? 'active' : null;
        const idleSince = activity === 'idle' ? Math.max(this.runStart, now - sample.idleMs) : null;
        try { this.store.record(previous.wall, now, kind, kind === 'active' ? previous.app : null, idleSince); }
        catch { this.fail('使用记录写入失败，已暂停记录。'); return; }
      } else this.runStart = Math.max(this.runStart, now, previous.wall);
    } else {
      try { this.runStart = Math.max(now, this.store.latestEnd()); }
      catch { this.fail('使用记录读取失败，已暂停记录。'); return; }
    }
    this.previous = { ...sample, activity }; this.activity = activity; this.status = 'recording'; this.publish();
  }
  clearHistory() {
    if (!this.store) throw new Error('Usage storage unavailable');
    this.store.clear(); this.previous = null; this.runStart = 0; this.publish(); return this.getSnapshot();
  }
  readRange(start,end) {
    if(!this.store)throw Error('使用记录无法打开');
    return this.store.between(start,end);
  }
  async exportSelection({start,end,filter,excludedApps=[]}){
    const {filteredUsageRecords,normalizeUsageSnapshot}=await import('../../src/usage.mjs');
    const excluded=new Set([...excludedApps,...(this.prefs?.excludedApps||[])].map(identity));
    const rows=normalizeUsageSnapshot({sessions:this.readRange(start,end)}).sessions.filter(r=>r.kind==='idle'||!excluded.has(identity(r.app)));
    return csv(filteredUsageRecords(rows,filter,{start,end}));
  }
  exportCsv() { if (!this.store) throw new Error('Usage storage unavailable'); return csv(this.store.sessions()); }
  close() { this.closed = true; clearTimeout(this.retentionTimer); this.cancelResume(); this.stop(); this.store?.close(); }
}
module.exports = { UsageService };
