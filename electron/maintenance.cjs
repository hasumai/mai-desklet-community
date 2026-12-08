'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {spawn}=require('node:child_process');
const {pipeline}=require('node:stream/promises');
const {Transform,Readable}=require('node:stream');
const repo='hasumai/mai-desklet-community';
function parts(tag){
 const m=/^v?(\d+)\.(\d+)\.(\d+)(?:-beta\.(\d+))?$/.exec(tag);
 return m?[+m[1],+m[2],+m[3],m[4]===undefined?Infinity:+m[4]]:null;
}
function compare(a,b){for(let i=0;i<a.length;i++){if(a[i]!==b[i])return a[i]>b[i]?1:-1;}return 0;}
function selectUpdate(current,releases){
 const version=parts(current);if(!version||!Array.isArray(releases))return null;
 const candidates=[];
 for(const r of releases){
  if(!r||typeof r.tag_name!=='string')continue;
  const tag=r.tag_name,v=parts(tag);if(!v||r.draft||compare(v,version)<=0||(!current.includes('-beta.')&&(r.prerelease||Number.isFinite(v[3]))))continue;
  const name='MAI-Desklet-'+tag.replace(/^v/,'')+'-Setup-x64.exe';
  const url='https://github.com/'+repo+'/releases/download/'+tag+'/'+name;
  const asset=r.assets?.find(a=>a.name===name&&a.browser_download_url===url&&a.state==='uploaded'&&Number.isSafeInteger(a.size)&&a.size>0&&a.size<=400*1024*1024&&/^sha256:[0-9a-f]{64}$/.test(a.digest));
  if(asset)candidates.push({tag,v,name,url,size:asset.size,digest:asset.digest.slice(7)});
 }
 return candidates.sort((a,b)=>compare(b.v,a.v))[0]||null;
}
async function download(item,fetcher,directory){
 const file=path.join(directory,item.name),hash=createHash('sha256');let count=0;
 const response=await fetcher(item.url,{signal:AbortSignal.timeout(10*60000)});
 if(!response.ok||!response.body)throw Error('download');
 const verify=new Transform({transform(chunk,encoding,cb){count+=chunk.length;if(count>item.size)return cb(Error('size'));hash.update(chunk);cb(null,chunk);}});
 await pipeline(Readable.fromWeb(response.body),verify,fs.createWriteStream(file,{flags:'wx'}));
 if(count!==item.size||hash.digest('hex')!==item.digest)throw Error('digest');
 return file;
}
const events=new Set(['start','renderer-exit','renderer-unresponsive','renderer-responsive','update-check','update-ready','update-failed']);
function createMaintenance({app,net,dialog,getWindow,translate,changed}){
 const settings=path.join(app.getPath('userData'),'maintenance.json'),log=path.join(app.getPath('userData'),'diagnostics.json');
 let prefs={updates:true,diagnostics:false},busy=false,timer,closed=false,offered='',rows=[];
 try{const value=JSON.parse(fs.readFileSync(settings,'utf8'));prefs={updates:value.updates!==false,diagnostics:value.diagnostics===true};}catch{}
 if(prefs.diagnostics)try{rows=JSON.parse(fs.readFileSync(log,'utf8')).filter(r=>events.has(r.code)&&Number.isFinite(r.at)).map(({at,code})=>({at,code})).slice(-200);}catch{}
 function write(file,data){fs.writeFileSync(file+'.tmp',JSON.stringify(data));fs.renameSync(file+'.tmp',file);}
 function record(code){if(!prefs.diagnostics||!events.has(code))return;rows.push({at:Date.now(),code});rows=rows.slice(-200);try{write(log,rows);}catch{}}
 function report(message){return dialog.showMessageBox(getWindow(),{type:'info',buttons:[translate('确定')],message:translate(message)});}
 async function check(manual){
  if(busy||closed)return;busy=true;let directory,launched=false;
  try{
   record('update-check');
   const response=await net.fetch('https://api.github.com/repos/'+repo+'/releases?per_page=30',{headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(30000)});
   if(!response.ok)throw Error('feed');
   const item=selectUpdate(app.getVersion(),await response.json());
   if(closed||(!manual&&!prefs.updates))return;
   if(!item){if(manual)await report('已是最新版本');return;}
   if(!manual&&offered===item.tag)return;
   offered=item.tag;
   const result=await dialog.showMessageBox(getWindow(),{type:'question',buttons:[translate('下载并安装'),translate('稍后')],defaultId:1,cancelId:1,message:translate('发现新版本')+' '+item.tag,detail:translate('下载并校验安装包后，将退出当前版本并打开安装向导。')});
   if(result.response!==0||closed)return;
   directory=fs.mkdtempSync(path.join(os.tmpdir(),'MAI-Desklet-Update-'));
   const file=await download(item,net.fetch.bind(net),directory);
   if(closed)return;
   record('update-ready');
   const child=spawn(file,[],{detached:true,stdio:'ignore',windowsHide:false});
   await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject);});
   launched=true;child.unref();app.quit();
  }catch{record('update-failed');if(!closed&&(manual||directory))await report('更新失败，请稍后重试');}
  finally{if(directory&&!launched)fs.rmSync(directory,{recursive:true,force:true});busy=false;}
 }
 function schedule(delay){clearTimeout(timer);if(!closed&&prefs.updates&&app.isPackaged){timer=setTimeout(async()=>{await check(false);schedule(6*3600000);},delay);timer.unref();}}
 function toggle(key,value){
  try{
   const next={...prefs,[key]:value};
   if(key==='diagnostics'&&!value){fs.rmSync(log,{force:true});rows=[];}
   write(settings,next);prefs=next;if(key==='updates')schedule(30000);
  }catch{void report('保存失败，请重试');}
  changed();
 }
 async function exportLog(){if(!prefs.diagnostics)return;const r=await dialog.showSaveDialog(getWindow(),{defaultPath:'MAI-diagnostics.json',filters:[{name:'JSON',extensions:['json']}]});if(!r.canceled&&prefs.diagnostics)fs.writeFileSync(r.filePath,JSON.stringify({version:app.getVersion(),platform:process.platform,arch:process.arch,events:rows},null,2));}
 record('start');schedule(30000);
 return {record,close(){closed=true;clearTimeout(timer);},menu(){return [
  {label:'检查更新',enabled:app.isPackaged,click:()=>check(true)},
  {label:'自动检查更新',type:'checkbox',checked:prefs.updates,enabled:app.isPackaged,click:i=>toggle('updates',i.checked)},
  {label:'记录诊断事件',type:'checkbox',checked:prefs.diagnostics,click:i=>toggle('diagnostics',i.checked)},
  {label:'导出诊断日志',enabled:prefs.diagnostics,click:()=>exportLog().catch(()=>report('保存失败，请重试'))}
 ];}};
}
module.exports={selectUpdate,download,createMaintenance};
