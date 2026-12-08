'use strict';
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),{randomUUID,createHash}=require('node:crypto');
const {gzipSync,gunzipSync}=require('node:zlib');
const backupCrypto=require('./backup-crypto.cjs');
const growthModel=()=>import(pathToFileURL(path.join(__dirname,'../src/pet-growth.mjs')).href);
const hasOffice=scopes=>['tasks','settings','finance','history'].some(k=>scopes?.[k]===true);
const LIMIT=200*1024*1024,FILE_LIMIT=20*1024*1024;
const model=()=>import(pathToFileURL(path.join(__dirname,'../src/backup-model.mjs')).href);
const hash=value=>createHash('sha256').update(value).digest('hex');
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const safeName=value=>String(value||'附件').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,120)||'附件';
function atomic(file,data){const temp=file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(temp,data);fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
function remapTaskAttachments(task, mapping){
 const ids=(task.attachments||[]).filter(id=>mapping.has(id));
 if(task.readingRegions)task.readingRegions=Object.fromEntries(ids.filter(id=>task.readingRegions[id]).map(id=>[mapping.get(id),task.readingRegions[id]]));
 task.attachments=ids.map(id=>mapping.get(id));
 if(task.sourceAttachmentId)task.sourceAttachmentId=mapping.get(task.sourceAttachmentId);
}
class BackupService{
 constructor(owner){this.owner=owner;this.candidate=null;this.plan=null;this.checkpoint=path.join(owner.directory,'before-restore.json');}
 async envelope(current,selection){
  const m=await model(),scopes=m.backupScopes(selection),exportedAt=Date.now(),state=m.selectBackupState(current,scopes,exportedAt),attachments=[];let size=Buffer.byteLength(JSON.stringify(state));
  for(const id of new Set((state.todos||[]).flatMap(t=>t.attachments||[]))){const item=this.owner.read(id);size+=Math.ceil(item.size*4/3)+500;if(size>LIMIT)throw Error('备份超过 200 MB，请减少附件范围');const data=Buffer.from(item.bytes);attachments.push({id:item.id,name:item.name,type:item.type,size:item.size,sha256:hash(data),data:data.toString('base64')});}
  const payload={app:'island-office-backup',version:2,exportedAt,scopes,state,attachments},checksum=hash(JSON.stringify(payload));return {...payload,checksum};
 }
 discardExport(token){
  if(!this.exportPreview||this.exportPreview.token!==token)return;
  clearTimeout(this.exportPreview.timer);this.exportPreview=null;
 }
 async export(p){
  if(p?.discardToken){this.discardExport(p.discardToken);return {ok:true};}
  let bytes,compressed=false,locked=false,summary;
  if(p?.saveToken){
   const pending=this.exportPreview;
   if(!pending||pending.token!==p.saveToken)return {expired:true};
   ({bytes,compressed,locked}=pending);
  }else{
   const includesGrowth=p?.scopes?.growth===true;
   const data=includesGrowth&&!hasOffice(p.scopes)?{app:'island-office-backup',version:2,exportedAt:Date.now(),scopes:{tasks:false,settings:false,finance:false,history:false,attachments:false},state:{version:2},attachments:[]}:await this.envelope(p?.state,p?.scopes);
   if(includesGrowth){
    delete data.checksum;
    data.scopes.growth=true;
    data.growth=(await growthModel()).validateGrowth(p.growth);
    data.checksum=hash(JSON.stringify(data));
   }
   if(hasOffice(data.scopes))summary=(await model()).backupSummary(data.state,data.scopes);
   bytes=Buffer.from(JSON.stringify(data),'utf8');
   if(bytes.length>LIMIT)throw Error('备份超过 200 MB');
   compressed=includesGrowth&&!hasOffice(data.scopes);
   if(compressed)bytes=gzipSync(bytes);
   if(p.password!==undefined){bytes=await backupCrypto.seal(bytes,p.password);locked=true;}
   if(p.prepare){
    this.discardExport(this.exportPreview?.token);
    const token=randomUUID(),timer=setTimeout(()=>this.discardExport(token),5*60000);
    timer.unref();this.exportPreview={token,bytes,compressed,locked,timer};
    return {token:this.exportPreview.token,bytes:bytes.length};
   }
  }
  const ext=locked?'maibak':compressed?'gz':'json',filename=compressed?'Island-Growth-':'Island-Backup-';
  const result=await this.owner.e.dialog.showSaveDialog(this.owner.getWindow(),{defaultPath:filename+new Date().toISOString().slice(0,10)+'.'+ext,filters:[{name:'灵动岛备份',extensions:[ext]}]});
  if(result.canceled)return {cancelled:true};
  atomic(result.filePath,bytes);if(p?.saveToken)this.discardExport(p.saveToken);return {ok:true,...(summary?{summary}:{})};
 }
 async open(p={}){
  if(this.plan?.applied||this.plan?.pending)throw Error('正在完成恢复，请稍后');let file;
  if(p.unlockToken){if(!this.lockedFile||p.unlockToken!==this.lockedFile.token)throw Error('请重新选择备份');file=this.lockedFile.file;}
  else if(p.checkpoint===true){this.lockedFile=null;file=this.checkpoint;}else{this.lockedFile=null;const result=await this.owner.e.dialog.showOpenDialog(this.owner.getWindow(),{properties:['openFile'],filters:[{name:'灵动岛备份',extensions:['json','gz','maibak']}]});if(result.canceled)return {cancelled:true};file=result.filePaths[0];}
  if(!fs.existsSync(file))throw Error('尚无恢复前副本');if(fs.statSync(file).size>LIMIT+backupCrypto.overhead)throw Error('备份超过 200 MB');let bytes=fs.readFileSync(file);
  if(backupCrypto.encrypted(bytes)){
   if(!p.unlockToken){this.lockedFile={token:randomUUID(),file};this.candidate=null;this.plan=null;return {unlockToken:this.lockedFile.token};}
   bytes=await backupCrypto.unseal(bytes,p.password);
   if(this.lockedFile?.token!==p.unlockToken)throw Error('请重新选择备份');
  }
  if(bytes.length>LIMIT)throw Error('备份超过 200 MB');let data;try{data=JSON.parse((bytes[0]===31&&bytes[1]===139?gunzipSync(bytes,{maxOutputLength:LIMIT}):bytes).toString('utf8'));}catch{throw Error('备份文件无法读取');}
  if(data?.app!=='island-office-backup'||![1,2].includes(data.version)||!Array.isArray(data.attachments))throw Error('不是有效的灵动岛备份');
  const m=await model(),scopes=data.version===1?{...m.ALL_SCOPES}:data.scopes?.growth===true&&!hasOffice(data.scopes)?{tasks:false,settings:false,finance:false,history:false,attachments:false}:m.backupScopes(data.scopes);
  if(data.version===2){const {checksum,...payload}=data;if(typeof checksum!=='string'||hash(JSON.stringify(payload))!==checksum)throw Error('备份校验不一致，未修改本机资料');}
  const office=hasOffice(scopes);
  if(office)m.validateBackupState(data.state,scopes);
  let growth=null,growthWarning='';
  if(data.version===2&&data.scopes?.growth===true){
   if(Number.isInteger(data.growth?.version)&&data.growth.version>1)growthWarning='成长版本较新，已跳过成长资料';
   else growth=(await growthModel()).validateGrowth(data.growth);
  }
  const seen=new Set(),attachments=[];
  for(const a of data.attachments){if(!a||!validId(a.id)||seen.has(a.id)||typeof a.data!=='string'||a.data.length>Math.ceil(FILE_LIMIT*4/3)+4||!/^[A-Za-z0-9+/]*={0,2}$/.test(a.data))throw Error('备份附件不完整');const bytes=Buffer.from(a.data,'base64');if(!bytes.length||bytes.length>FILE_LIMIT||a.size!==bytes.length||bytes.toString('base64')!==a.data||(data.version===2&&hash(bytes)!==a.sha256))throw Error('附件校验失败');seen.add(a.id);attachments.push({id:a.id,name:safeName(a.name),type:String(a.type||'').slice(0,100),bytes,size:bytes.length});}
  if((data.state.todos||[]).some(t=>(t.attachments||[]).some(id=>!seen.has(id))))throw Error('备份缺少任务附件');
  const summary=office?m.backupSummary(data.state,scopes):{tasks:0,projects:0,ledger:0,focus:0,attachments:0,scopes};summary.scopes={...summary.scopes,growth:!!growth};
  this.lockedFile=null;this.plan=null;this.candidate={token:randomUUID(),state:data.state,scopes,attachments};return {token:this.candidate.token,name:path.basename(file),verified:data.version===2,exportedAt:Number.isFinite(data.exportedAt)?data.exportedAt:null,summary,growth,growthWarning,checkpointAvailable:fs.existsSync(this.checkpoint)};
 }
 async preview(p){
  if(this.plan?.applied||this.plan?.pending)throw Error('正在完成恢复');const c=this.candidate;if(!c||p?.token!==c.token)throw Error('请重新选择备份');
  const m=await model(),scopes=m.backupScopes(p.scopes);if(Object.keys(scopes).some(k=>scopes[k]&&!c.scopes[k]))throw Error('文件不包含所选资料');
  const source=JSON.parse(JSON.stringify(c.state));if(!scopes.attachments)for(const t of source.todos||[])t.attachments=[];
  const original=m.planRestore(p.current,source,scopes,{mode:p.mode,conflict:p.conflict}),mapping=new Map(c.attachments.map(a=>[a.id,randomUUID()]));for(const t of source.todos||[])remapTaskAttachments(t,mapping);
  const result=m.planRestore(p.current,source,scopes,{mode:p.mode,conflict:p.conflict}),needed=new Set(result.state.todos.flatMap(t=>t.attachments||[]));
  const additions=c.attachments.filter(a=>needed.has(mapping.get(a.id))).map(a=>({...a,id:mapping.get(a.id)}));
  this.plan={id:randomUUID(),current:JSON.parse(JSON.stringify(p.current)),state:result.state,additions,applied:false};
  return {planId:this.plan.id,conflicts:original.conflicts,summary:result.summary,scopes,mode:p.mode,conflict:p.conflict,attachmentAdditions:additions.length,attachmentBytes:additions.reduce((bytes,a)=>bytes+a.size,0)};
 }
 async apply(id){
  const p=this.plan;if(!p||p.id!==id)throw Error('恢复预览已失效');if(p.applied)return {state:p.state,nativeCheckpoint:true};if(p.pending)return p.pending;
  p.pending=this.performApply(p);try{return await p.pending;}finally{delete p.pending;}
 }
 async performApply(p){
  // Write a complete recovery snapshot before changing any attachment or renderer state.
  const snapshot=await this.envelope(p.current,(await model()).ALL_SCOPES),text=JSON.stringify(snapshot);if(this.closed||this.plan!==p)throw Error('恢复已取消');if(Buffer.byteLength(text)>LIMIT)throw Error('恢复前副本超过 200 MB，请先手动整理附件');atomic(this.checkpoint,text);
  const added=[],items={...this.owner.items};try{for(const a of p.additions){const file=path.join(this.owner.directory,a.id);fs.writeFileSync(file,a.bytes,{flag:'wx'});added.push(file);items[a.id]={id:a.id,name:a.name,type:a.type,size:a.size};}atomic(this.owner.manifest,JSON.stringify(items));}catch(error){for(const file of added)try{fs.unlinkSync(file);}catch{}throw Error('附件保存失败，本机任务未被替换');}
  this.owner.items=items;p.applied=true;return {state:p.state,nativeCheckpoint:true};
 }
 finish(p){
  const plan=this.plan;if(!plan||plan.id!==p?.planId||typeof p.commit!=='boolean')throw Error('恢复事务已失效');
  if(plan.pending||p.commit&&!plan.applied)throw Error('恢复尚未完成');
  if(plan.applied&&!p.commit){const items={...this.owner.items};for(const a of plan.additions)delete items[a.id];atomic(this.owner.manifest,JSON.stringify(items));this.owner.items=items;for(const a of plan.additions)try{fs.unlinkSync(path.join(this.owner.directory,a.id));}catch{}}
  this.plan=null;if(p.commit)this.candidate=null;return {ok:true};
 }
 cancel(){if(this.plan?.applied||this.plan?.pending)throw Error('恢复尚未完成');this.plan=null;this.candidate=null;return {ok:true};}
 status(){return {planId:this.plan?.id||'',applied:this.plan?.applied===true,busy:!!this.plan?.pending,checkpointAvailable:fs.existsSync(this.checkpoint)};}
 close(){// A crash may follow the renderer commit; never delete uncertain attachments on restart.
  this.discardExport(this.exportPreview?.token);this.closed=true;this.plan=null;this.candidate=null;this.lockedFile=null;
 }
}
module.exports={BackupService,remapTaskAttachments};
