'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
if (process.platform !== 'win32') { console.log('Windows usage sampler: build on Windows.'); process.exit(0); }
const compiler = path.join(process.env.SystemRoot || 'C:/Windows', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
for (const [folder,name] of [['usage','UsageSampler'],['compact','PointerProbe'],['compact','TaskbarProbe'],['compact','PresenceProbe'],['compact','ShelfExport'],['compact','ShortcutGesture'],['music','MediaSession']]) {
  const root = path.resolve(__dirname, '../electron',folder);
  const source=path.join(root,name+'.cs'),output=path.join(root,'bin',(name==='PresenceProbe'?'PresenceContext':name)+'.exe');
  if(fs.existsSync(output)&&fs.statSync(output).mtimeMs>=fs.statSync(source).mtimeMs)continue;
  fs.mkdirSync(path.dirname(output),{recursive:true});
  const metadata = path.join(process.env.SystemRoot || 'C:/Windows','System32','WinMetadata');
  const references = folder === 'music' ? ['System.Runtime.dll','System.Runtime.WindowsRuntime.dll','System.Web.Extensions.dll',
    path.join(metadata,'Windows.Foundation.winmd'),path.join(metadata,'Windows.Media.winmd')].map(file=>'/r:'+file) : ['ShelfExport','PresenceProbe'].includes(name)?['/r:System.Windows.Forms.dll','/r:System.Drawing.dll']:[];
  execFileSync(compiler,['/nologo','/utf8output','/optimize+','/target:exe','/platform:anycpu','/out:'+output,...references,source],{windowsHide:true,stdio:'inherit'});
}

