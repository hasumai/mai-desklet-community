'use strict';
const fs=require('node:fs'),path=require('node:path');

function resolveUserProfile(appData, explicitPath) {
  if(explicitPath && path.isAbsolute(explicitPath)) return explicitPath;
  const standard=path.join(appData,'IslandDesktopBeta');
  const legacy=path.join(appData,'island-desktop');
  try {
    const choice=JSON.parse(fs.readFileSync(path.join(standard,'profile-source.json'),'utf8'));
    if(choice.source==='island-desktop' && fs.existsSync(path.join(legacy,'Local Storage','leveldb','CURRENT'))) return legacy;
  } catch { /* With no valid local choice, use the standard profile. */ }
  return standard;
}
module.exports={resolveUserProfile};
