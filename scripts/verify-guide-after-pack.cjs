'use strict';
const path = require('node:path');
const fs = require('node:fs');
const {verifyGuide} = require('./verify-packaged-action-guide.cjs');

// A shareable Windows build must match its accompanying offline action guide.
module.exports = function verifyPackagedGuide(context) {
  const archive = path.join(context.appOutDir, 'resources', 'app.asar');
  const guide = path.join(context.packager.projectDir, 'docs', '史莱姆动作手册.html');
  const installedGuide = path.join(context.appOutDir, 'resources', 'docs', '史莱姆动作手册.html');
  if (!fs.readFileSync(guide).equals(fs.readFileSync(installedGuide))) throw new Error('安装版手册与分享源码中的手册不同');
  const result = verifyGuide(archive, installedGuide);
  if (!result.passed) throw new Error('动作手册与打包程序不一致：' + JSON.stringify(result));
  console.log('动作手册已核对 ' + result.totalActions + ' 项 · ' + result.packagedDigest);
};
