'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {OrderedExport}=require('./ordered-export.cjs');
const MAX_FILE=20*1024*1024,MAX_TOTAL=50*1024*1024,UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function safeName(name){
 if(typeof name!=='string'||!name||name.length>1000)throw Error('文件名无效');
 let result=name.replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,180).replace(/[. ]+$/g,'')||'文件';
 if(/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(result))result='_'+result;return result;
}
function exportPaths(items){
 const reserved=new Set(items.map(item=>item.name.toLowerCase())),used=new Set();
 return items.map(item=>{
  let name=item.name;
  if(used.has(name.toLowerCase())){
   const ext=path.extname(name),stem=path.basename(name,ext);
   let n=2;
   do{name=stem+' ('+(n++)+')'+ext;}while(reserved.has(name.toLowerCase())||used.has(name.toLowerCase()));
  }
  used.add(name.toLowerCase());
  if(!fs.existsSync(item.exportPath))fs.copyFileSync(item.sourcePath,item.exportPath);
  if(name===item.name)return item.exportPath;
  const alias=path.join(path.dirname(item.exportPath),name);
  if(!fs.existsSync(alias)){
   // Link two export names, keeping the immutable snapshot separate.
   try{fs.linkSync(item.exportPath,alias);}catch{fs.copyFileSync(item.sourcePath,alias);}
  }
  return alias;
 });
}
class FileShelfService{
 constructor({electron,getWindow,entryURL,directory,iconPath,canExport=()=>true}){
  Object.assign(this,{electron,getWindow,entryURL,canExport});this.directory=path.resolve(directory);this.items=new Map();this.bytes=0;this.dragging=false;
  fs.mkdirSync(this.directory,{recursive:true});this.directory=fs.realpathSync(this.directory);
  this.retired=new Map();
  // Retain recent exports: Explorer may still be reading after its drop returns.
  for(const entry of fs.readdirSync(this.directory,{withFileTypes:true})){
   if(!entry.isDirectory()||entry.isSymbolicLink()||!UUID.test(entry.name))continue;
   const target=path.join(this.directory,entry.name);
   try{this.retired.set(target,fs.statSync(target).mtimeMs+86400000);}catch{}
  }
  this.session=path.join(this.directory,randomUUID());fs.mkdirSync(this.session);this.icon=electron.nativeImage.createFromPath(iconPath);if(!this.icon.isEmpty())this.icon=this.icon.resize({width:32,height:32});
  this.cleanRetired();
  this.cleanupTimer=setInterval(()=>this.cleanRetired(),3600000);this.cleanupTimer.unref?.();
  this.exporter=new OrderedExport();
  this.reset=()=>{this.exporter.close();for(const id of this.items.keys())this.release(id);};this.contents=getWindow().webContents;this.contents.on('did-start-loading',this.reset);
  this.stageHandler=(event,payload,...extra)=>{if(!this.trusted(event)||extra.length)throw Error('File shelf request rejected');return this.stage(payload);};
  this.releaseHandler=(event,id,...extra)=>{if(!this.trusted(event)||extra.length||typeof id!=='string')throw Error('File shelf request rejected');this.release(id);return true;};
  this.dragHandler=(event,id,...extra)=>{
   if(!this.trusted(event)||extra.length)return;
   const ids=Array.isArray(id)?id:[id];
   if(!ids.length||ids.length>10||ids.some(key=>typeof key!=='string')||new Set(ids).size!==ids.length){
    this.reply(event,null,'文件选择无效，请重新勾选');return;
   }
   const items=ids.map(key=>this.items.get(key));
   if(this.dragging||items.some(item=>!item)){this.reply(event,ids[0],'文件暂未准备好，请稍后重试');return;}
   this.dragging=true;
   try{
    const paths=exportPaths(items);
    this.touch();const now=Date.now();for(const item of items)item.lastDrag=now;
    const payload={file:paths[0],icon:this.icon};
    if(paths.length>1)payload.files=paths;
    event.sender.startDrag(payload);this.reply(event,ids[0]);
   }
   catch{this.reply(event,ids[0],'拖出未能开始，请重新添加文件后重试');}finally{this.dragging=false;}
  };
  electron.ipcMain.handle('island:shelf-export-ready',(event,open)=>{
   if(!this.trusted(event))throw Error('请求来源无效');
   if(open===true){if(this.canExport())this.exporter.warm();}else this.exporter.close();
  });
  electron.ipcMain.handle('island:shelf-export-ordered',async(event,ids)=>{
   if(!this.trusted(event)||!this.canExport()||this.dragging||!Array.isArray(ids)||!ids.length||ids.length>10||new Set(ids).size!==ids.length)
    throw Error('请重新选择拖出文件');
   const selected=ids.map(id=>this.items.get(id));if(selected.some(item=>!item))throw Error('有文件已移除，请重新选择');
   this.dragging=true;
   try{
    const paths=exportPaths(selected);this.touch();for(const item of selected)item.lastDrag=Date.now();
    return await this.exporter.drag(paths);
   }finally{this.dragging=false;}
  });
  electron.ipcMain.handle('island:shelf-origin',(event,id)=>{
   const entry=this.trusted(event)&&this.items.get(id);if(!entry?.origin||!fs.statSync(entry.origin,{throwIfNoEntry:false})?.isFile())return false;
   electron.shell.showItemInFolder(entry.origin);return true;
  });
  electron.ipcMain.handle('island:shelf-stage',this.stageHandler);electron.ipcMain.handle('island:shelf-release',this.releaseHandler);electron.ipcMain.on('island:shelf-drag',this.dragHandler);
 }
 trusted(event){const win=this.getWindow();return win&&!win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame?.url===this.entryURL;}
 stage(payload){
  const name=safeName(payload?.name),data=payload?.bytes;
  const previous=this.items.get(payload.replaceId);
  if(payload.replaceId&&(!previous||previous.name!==name))throw Error('待替换文件已变化');
  if(!(data instanceof Uint8Array)||data.byteLength>MAX_FILE||(!previous&&this.items.size>=10)||this.bytes-(previous?.size||0)+data.byteLength>MAX_TOTAL)throw Error('暂存文件超出限制');
  const id=randomUUID(),folder=path.join(this.session,id),sourcePath=path.join(folder,'snapshot'),exportDir=path.join(folder,'export'),exportPath=path.join(exportDir,name);
  fs.mkdirSync(exportDir,{recursive:true});try{fs.writeFileSync(sourcePath,data);}catch(error){fs.rmSync(folder,{recursive:true,force:true});throw error;}
  this.items.set(id,{sourcePath,exportPath,size:data.byteLength,name,origin:typeof payload.origin==='string'&&path.isAbsolute(payload.origin)&&path.basename(payload.origin)===name?payload.origin:null});this.bytes+=data.byteLength;
  if(previous)this.release(payload.replaceId);
  this.touch();return{id,name};
 }
 release(id){
  const item=this.items.get(id);if(!item)return;
  this.items.delete(id);this.bytes-=item.size;
  const folder=path.dirname(item.sourcePath);
  try{
   fs.rmSync(item.sourcePath,{force:true});
   if(!item.lastDrag||Date.now()-item.lastDrag>=86400000){fs.rmSync(folder,{recursive:true,force:true});return;}
  }catch{ /* Retry locally if Explorer or a scanner has the file open. */ }
  this.retired.set(folder,item.lastDrag?item.lastDrag+86400000:0);
 }
 cleanRetired(){
  const now=Date.now();
  for(const [folder,expires] of this.retired){
   if(now<expires)continue;
   try{fs.rmSync(folder,{recursive:true,force:true});this.retired.delete(folder);}catch{}
  }
 }
 touch(){const now=new Date();try{fs.utimesSync(this.session,now,now);}catch{}}
 reply(event,id,message){if(!event.sender.isDestroyed())event.sender.send('island:shelf-drag-returned',{id,message:message||''});}
 close(){for(const channel of ['island:shelf-origin','island:shelf-export-ready','island:shelf-export-ordered'])this.electron.ipcMain.removeHandler(channel);clearInterval(this.cleanupTimer);this.touch();this.contents.removeListener('did-start-loading',this.reset);this.electron.ipcMain.removeHandler('island:shelf-stage');this.electron.ipcMain.removeHandler('island:shelf-release');this.electron.ipcMain.removeListener('island:shelf-drag',this.dragHandler);this.reset();}
}
module.exports={FileShelfService,safeName};
