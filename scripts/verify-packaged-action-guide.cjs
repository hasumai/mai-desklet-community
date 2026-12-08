'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {extractFile, listPackage} = require('@electron/asar');
const {buildManifest, digest} = require('./action-library-manifest.cjs');

function readGuide(file) {
  const html = fs.readFileSync(file, 'utf8');
  const payload = html.match(/const\s+book\s*=\s*(\{[\s\S]*?\})\s*,\s*createPlaybackAudit\s*=/);
  if (!payload) throw new Error('未找到手册内嵌的动作库。');
  const book = JSON.parse(payload[1]);
  if (!book.library?.actions) throw new Error('手册缺少逐项动作摘要，请重新生成。');
  return {book, label:html.match(/name="slime-action-digest" content="([^"]+)"/)?.[1]};
}

function differences(a, b) {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...ids].filter(id => a[id] !== b[id]).sort();
}

function previews(book) {
  const result = {};
  for (const [group, actions] of Object.entries(book.data)) {
    actions.forEach((action, index) => {
      result[group + '-' + String(index + 1).padStart(2, '0')] = digest(action);
    });
  }
  return result;
}

function verifyGuide(archive, guide) {
  const {book, label} = readGuide(guide);
  archive = path.resolve(archive);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'island-action-verify-'));
  try {
    // Use the shipped motion, eye and outline modules when regenerating frames.
    const entries = listPackage(archive).map(f => f.replace(/\\/g, '/').replace(/^\/+/, ''));
    for (const entry of entries.filter(f => /^(src\/companion[-\w]*\.mjs|electron\/companion-route\.cjs|package\.json)$/.test(f))) {
      const target = path.join(tmp, entry);
      fs.mkdirSync(path.dirname(target), {recursive:true});
      fs.writeFileSync(target, extractFile(archive, entry));
    }
    const actual = buildManifest(require(path.join(tmp, 'src/companion-actions.mjs')));
    const packagedVersion = JSON.parse(fs.readFileSync(path.join(tmp, 'package.json'))).version;
    const mismatchedActions = differences(book.library.actions, actual.actions);
    const result = {guideVersion:book.version, packagedVersion, guideDigest:book.library.digest,
      packagedDigest:actual.digest, displayedDigest:label, totalActions:Object.keys(actual.actions).length,
      mismatchedActions, mismatchedPreviews:[], passed:false};
    if (mismatchedActions.length || actual.digest !== book.library.digest || label !== actual.digest ||
        book.library.algorithm !== actual.algorithm || book.version !== packagedVersion) return result;
    const rendered = path.join(tmp, 'generated.html');
    execFileSync(process.execPath, [path.join(__dirname, 'build-action-guide.cjs'), tmp, rendered]);
    const reference = readGuide(rendered).book;
    result.mismatchedPreviews = differences(previews(book), previews(reference));
    result.preconditionsMatch = digest(book.cornerApproach) === digest(reference.cornerApproach);
    result.passed = result.mismatchedPreviews.length === 0 && result.preconditionsMatch;
    return result;
  } finally {
    fs.rmSync(tmp, {recursive:true, force:true});
  }
}

module.exports = {verifyGuide};
if (require.main === module) {
  const [archive, guide] = process.argv.slice(2);
  if (!archive || !guide) throw new Error('用法：node scripts/verify-packaged-action-guide.cjs <app.asar> <动作手册.html>');
  const result = verifyGuide(archive, guide);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.passed ? 0 : 1;
}
