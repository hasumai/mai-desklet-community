'use strict';
const { spawn } = require('node:child_process');
const path = require('node:path');
function samplerPath() { return path.join(__dirname.replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked'), 'bin/UsageSampler.exe'); }
function collect({ onSample, onError }) {
  const child = spawn(samplerPath(), ['--parent', String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], shell: false });
  let stopped = false, buffer = '', watchdog;
  const stop = () => { if (stopped) return; stopped = true; clearTimeout(watchdog); child.stdin.destroy(); child.kill(); };
  const fail = () => { if (stopped) return; stop(); onError(); };
  const arm = () => { clearTimeout(watchdog); watchdog = setTimeout(fail, 10000); watchdog.unref?.(); };
  child.stdin.on('error', fail);
  child.on('error', fail); child.on('exit', fail);
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', chunk => {
    if (stopped) return;
    buffer += chunk;
    if (buffer.length > 16384) return fail();
    let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline); buffer = buffer.slice(newline + 1);
      let sample;
      try { sample = JSON.parse(line); } catch { return fail(); }
      if (!sample || !Number.isSafeInteger(sample.pid) || sample.pid < 0 || !Number.isSafeInteger(sample.tick) || sample.tick < 0 || !Number.isSafeInteger(sample.idleMs) || sample.idleMs < 0 || typeof sample.app !== 'string' || sample.app.length > 260) return fail();
      arm(); onSample(sample);
      if (stopped) return;
    }
  });
  arm(); return stop;
}
module.exports = { collect, samplerPath };
