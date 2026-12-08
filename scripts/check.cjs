'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
let checked = 0;
function check(dir) {
  for (const file of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, file.name);
    if (file.isDirectory()) check(target);
    else if (/\.(cjs|mjs)$/.test(file.name)) {
      const result = spawnSync(process.execPath, ['--check', target], { stdio: 'inherit', shell: false });
      if (result.status !== 0) process.exit(result.status || 1);
      checked++;
    }
  }
}
for (const dir of ['electron', 'src', 'scripts']) check(path.join(root, dir));
console.log(`Syntax passed: ${checked} JavaScript files`);
