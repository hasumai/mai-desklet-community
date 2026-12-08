'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { QuotaError } = require('./errors.cjs');

// Only well-defined installed locations. Never execute a shell, a .cmd/.ps1
// shim, a renderer-supplied path, or a relative PATH/current-directory binary.
async function findCandidates({ platform = process.platform, arch = process.arch, env = process.env,
  cwd = process.cwd(), access = fs.access, readFile = fs.readFile, readdir = fs.readdir, stat = fs.stat } = {}) {
  const p = platform === 'win32' ? path.win32 : path;
  const value = key => Object.entries(env).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1];
  const dirs = String(value('PATH') || '').split(platform === 'win32' ? ';' : ':')
    .map(dir => dir.replace(/^"(.*)"$/, '$1')).filter(dir => p.isAbsolute(dir) && p.resolve(dir).toLowerCase() !== p.resolve(cwd).toLowerCase());
  if (platform === 'win32') {
    if (value('LOCALAPPDATA')) dirs.push(p.join(value('LOCALAPPDATA'), 'Programs', 'OpenAI', 'Codex', 'bin'));
    if (value('APPDATA')) dirs.push(p.join(value('APPDATA'), 'npm'));
  }
  const found = [], seen = new Set();
  async function add(file) {
    if (p.resolve(p.dirname(file)).toLowerCase() === p.resolve(cwd).toLowerCase()) return;
    const key = platform === 'win32' ? file.toLowerCase() : file;
    if (seen.has(key)) return;
    seen.add(key);
    try { await access(file, platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK); found.push(file); } catch {}
  }
  // Windows desktop app installs its native backend in versioned hash folders.
  // Search only this fixed install root, not app data, credentials or logs.
  const local = value('LOCALAPPDATA');
  if (platform === 'win32' && local && p.isAbsolute(local)) {
    const root = p.join(local, 'OpenAI', 'Codex', 'bin');
    try {
      const entries = (await readdir(root, { withFileTypes: true })).filter(e => e.isDirectory() && /^[a-f0-9]{16,64}$/i.test(e.name));
      const versions = await Promise.all(entries.map(async e => {
        const file = p.join(root, e.name, 'codex.exe');
        try { return { file, modified: (await stat(file)).mtimeMs }; } catch { return null; }
      }));
      for (const entry of versions.filter(Boolean).sort((a,b) => b.modified-a.modified)) await add(entry.file);
    } catch {}
  }
  for (const dir of [...new Set(dirs)]) {
    await add(p.join(dir, platform === 'win32' ? 'codex.exe' : 'codex'));
    if (platform !== 'win32' || !['x64', 'arm64'].includes(arch)) continue;
    const root = p.join(dir, 'node_modules', '@openai', 'codex');
    try {
      const metadata = JSON.parse(await readFile(p.join(root, 'package.json'), 'utf8'));
      if (metadata.name !== '@openai/codex') continue;
    } catch { continue; }
    const triple = `${arch === 'arm64' ? 'aarch64' : 'x86_64'}-pc-windows-msvc`;
    const optional = `codex-win32-${arch}`;
    const roots = [p.join(root, 'node_modules', '@openai', optional), p.join(dir, 'node_modules', '@openai', optional), root];
    for (const vendorRoot of roots) {
      // Both current and older official native-package layouts are supported.
      await add(p.join(vendorRoot, 'vendor', triple, 'bin', 'codex.exe'));
      await add(p.join(vendorRoot, 'vendor', triple, 'codex', 'codex.exe'));
    }
  }
  return found;
}

function probeVersion(file, { spawnProcess = spawn, timeoutMs = 5000, cwd, env = process.env, signal } = {}) {
  return new Promise((resolve, reject) => {
    let proc, output = '', done = false, timer;
    const aborted = () => finish(new QuotaError('disconnected'));
    const finish = (error, version) => {
      if (done) return; done = true; clearTimeout(timer);
      signal?.removeEventListener('abort', aborted);
      if (proc && proc.exitCode === null) proc.kill();
      error ? reject(error) : resolve(version);
    };
    if (signal?.aborted) { finish(new QuotaError('disconnected')); return; }
    signal?.addEventListener('abort', aborted, { once: true });
    try { proc = spawnProcess(file, ['--version'], { shell: false, windowsHide: true, cwd, env, stdio: ['ignore', 'pipe', 'ignore'] }); }
    catch { finish(new QuotaError('launch-failed')); return; }
    timer = setTimeout(() => finish(new QuotaError('timeout')), timeoutMs);
    proc.on('error', () => finish(new QuotaError('launch-failed')));
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', data => {
      output += data;
      if (output.length > 4096) finish(new QuotaError('unsupported'));
    });
    proc.on('close', code => {
      const match = /^codex-cli\s+(\d+\.\d+\.\d+(?:[-+][a-zA-Z0-9.-]+)?)\s*$/m.exec(output);
      finish(code === 0 && match ? null : new QuotaError('unsupported'), match?.[1]);
    });
  });
}

async function discoverCli(options = {}) {
  const files = await (options.findCandidates || findCandidates)(options);
  if (options.signal?.aborted) throw new QuotaError('disconnected');
  if (!files.length) throw new QuotaError('missing-cli');
  for (const file of files) {
    if (options.signal?.aborted) throw new QuotaError('disconnected');
    try {
      const result = { file, version: await (options.probeVersion || probeVersion)(file, options) };
      if (/[/\\]OpenAI[/\\]Codex[/\\]bin[/\\][a-f0-9]{16,64}[/\\]codex\.exe$/i.test(file)) result.source = 'desktop';
      return result;
    } catch {}
  }
  throw new QuotaError('unsupported');
}
module.exports = { findCandidates, probeVersion, discoverCli };
