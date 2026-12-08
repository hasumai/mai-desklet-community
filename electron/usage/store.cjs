'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const retention = raw => Number.isInteger(raw?.retentionDays) && raw.retentionDays >= 1 && raw.retentionDays <= 3650 ? {retentionDays:raw.retentionDays} : {};
const preferences = raw => ({ ...retention(raw), idleMinutes: [3, 5, 10].includes(raw?.idleMinutes) ? raw.idleMinutes : 5,
  excludedApps: [...new Set((Array.isArray(raw?.excludedApps) ? raw.excludedApps : []).filter(v => typeof v === 'string').map(v => v.replace(/[\x00-\x1f\x7f]/g, '').trim().slice(0, 80)).filter(Boolean))].slice(0, 100) });
const identity = name => {const key=name.toLowerCase().replace(/\.exe$/, '');return key==='weixin'?'wechat':key;};
class UsageStore {
  constructor(file) {
    if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    try {
      this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
        CREATE TABLE IF NOT EXISTS sessions (id INTEGER PRIMARY KEY, start INTEGER NOT NULL, end INTEGER NOT NULL, kind TEXT NOT NULL, app TEXT);
        CREATE INDEX IF NOT EXISTS sessions_end ON sessions(end);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);`);
    } catch (error) { this.db.close(); throw error; }
  }
  get(key, fallback) { const row = this.db.prepare('SELECT value FROM settings WHERE key=?').get(key); return row ? JSON.parse(row.value) : fallback; }
  set(key, value) { this.db.prepare('INSERT OR REPLACE INTO settings(key,value) VALUES (?,?)').run(key, JSON.stringify(value)); }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { fn(); this.db.exec('COMMIT'); } catch (error) { this.db.exec('ROLLBACK'); throw error; }
  }
  append(start, end, kind, app) {
    if (end <= start) return;
    const last = this.db.prepare('SELECT * FROM sessions ORDER BY end DESC,start DESC,id DESC LIMIT 1').get();
    // Never overwrite previous time if the system clock moves backwards.
    if (last) start = Math.max(start, last.end);
    if (end <= start) return;
    if (last && last.end === start && last.kind === kind && last.app === app) this.db.prepare('UPDATE sessions SET end=? WHERE id=?').run(end, last.id);
    else this.db.prepare('INSERT INTO sessions(start,end,kind,app) VALUES (?,?,?,?)').run(start, end, kind, app);
  }
  record(start, end, kind, app, idleSince) {
    this.transaction(() => {
      if (Number.isFinite(idleSince)) {
        const rows = this.db.prepare("SELECT * FROM sessions WHERE end>? AND kind='active'").all(idleSince);
        for (const row of rows) {
          if (row.start < idleSince) {
            this.db.prepare('UPDATE sessions SET end=? WHERE id=?').run(idleSince, row.id);
            this.db.prepare("INSERT INTO sessions(start,end,kind,app) VALUES (?,?,'idle',NULL)").run(idleSince, row.end);
          } else this.db.prepare("UPDATE sessions SET kind='idle',app=NULL WHERE id=?").run(row.id);
        }
      }
      if (kind) this.append(start, end, kind, app);
    });
  }
  sessions(since = 0) { return this.db.prepare('SELECT start,end,kind,app FROM sessions WHERE end>? ORDER BY start,end').all(since); }
  between(start,end) { return this.db.prepare('SELECT start,end,kind,app FROM sessions WHERE end>? AND start<? ORDER BY start,end').all(start,end); }
  latestEnd() { return this.db.prepare('SELECT MAX(end) AS last FROM sessions').get().last || 0; }
  prune(cutoff) {
    this.transaction(() => {
      this.db.prepare('DELETE FROM sessions WHERE end<=?').run(cutoff);
      this.db.prepare('UPDATE sessions SET start=? WHERE start<? AND end>?').run(cutoff,cutoff,cutoff);
    });
  }
  clear() { this.db.exec('DELETE FROM sessions'); }
  close() { this.db.close(); }
}
function csv(sessions) {
  const cell = value => '"' + String(value).replace(/^[=+@\-\t\r]/, "'$&").replace(/"/g, '""') + '"';
  return '\ufeff开始时间（UTC）,结束时间（UTC）,类型,软件,秒数\r\n' + sessions.map(s => [new Date(s.start).toISOString(), new Date(s.end).toISOString(), s.kind === 'idle' ? '空闲' : '使用', s.app || '', (s.end - s.start) / 1000].map(cell).join(',')).join('\r\n');
}
module.exports = { UsageStore, preferences, identity, csv };
