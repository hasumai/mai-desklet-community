'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const MAX=50*1024*1024, fail=error=>({ok:false,error});
function fileList(list,encoded=false){
 if(!Array.isArray(list)||!list.length||list.length>10)throw Error('请选择 1–10 个文件');
 let total=0;
 return list.map(f=>{
  if(!f||typeof f.name!=='string'||!f.name||f.name.length>1000)throw Error('文件名无效');
  if(f.missing)return {name:f.name,missing:true};
  const bytes=encoded&&typeof f.bytes==='string'?Buffer.from(f.bytes,'base64'):f.bytes;
  if(!(bytes instanceof Uint8Array)||bytes.byteLength>20*1024*1024||(total+=bytes.byteLength)>MAX)throw Error('递交内容超出文件架容量');
  return {name:f.name,type:String(f.type||'').slice(0,256),lastModified:Number(f.lastModified)||0,bytes:Buffer.from(bytes)};
 });
}
function updateFields(item,p){
 const files=p.files?fileList(p.files):item.files;
 const selected=p.selected??item.selected??files.map((_,i)=>i),targets=p.targetIds??item.targetIds??[];
 if(!Array.isArray(selected)||selected.length>files.length||selected.some(i=>!Number.isInteger(i)||i<0||i>=files.length)||
    !Array.isArray(targets)||targets.length>100||targets.some(t=>typeof t!=='string'||t.length>256))throw Error('递交选择无效');
 Object.assign(item,{files,selected:[...new Set(selected)],targetIds:[...new Set(targets)]});
}
function createRelayLife({directory,blocked,unavailable=()=>false,display,displays,move,emit}){
 const filename=path.join(directory,'delivery-draft-v1.json');
 let active=null,saved=null,documentGeneration=0;
 try{
  if(fs.statSync(filename).size>MAX*1.4+100000)throw Error();
  const raw=JSON.parse(fs.readFileSync(filename,'utf8'));
  if(!/^[a-f0-9-]{36}$/.test(raw.id))throw Error();
  saved={id:raw.id,reason:'restart',phase:'paused',displayId:raw.displayId};
  updateFields(saved,{...raw,files:fileList(raw.files,true)});
 }catch{saved=null;}
 function clearSaved(id){
  if(saved?.id!==id)return;
  fs.rmSync(filename,{force:true});saved=null;
 }
 function info(item){return item&&{id:item.id,reason:item.reason,state:item.phase,count:item.files.length,displayId:item.displayId};}
 function list(){return {locked:blocked(),items:[info(active),saved?.id!==active?.id&&info(saved)].filter(Boolean),displays:displays()};}
 function pause(reason){
  if(!active)return;
  active.reason=reason;active.phase='paused';emit({kind:'paused',id:active.id,reason});
 }
 function interrupt(reason){if(reason==='reload')documentGeneration++;pause(reason);}
 function call(op,p){
  if(op==='list')return list();
  if(blocked())return fail(unavailable()?'接收端在其他桌面':'桌面已锁定，解锁后再继续');
  if(op==='begin'){
   const next={id:randomUUID(),lease:randomUUID(),phase:'ready',owner:documentGeneration,reason:'',displayId:display()};updateFields(next,p);
   if(active)pause('replaced');active=next;return {ok:true,id:next.id,lease:next.lease};
  }
  const id=typeof p==='string'?p:p?.id;
  let a=active?.id===id?active:null;
  if(op==='resume'){
   if(!a&&saved?.id===id)a={...saved};if(!a||a.phase==='claimed')return fail('递交已结束');
   const target=p.displayId??display();if(!displays().some(d=>d.id===target))return fail('请重新选择显示器');
   if(active&&active!==a&&active.phase!=='paused')return fail('请先处理当前递交');
   active=a;move(target);Object.assign(a,{phase:'ready',lease:randomUUID(),owner:documentGeneration,displayId:target,reason:''});
   return {ok:true,id,lease:a.lease,files:a.files,selected:a.selected,targetIds:a.targetIds};
  }
  if(op==='discard'){
   if(a?.phase==='claimed')return fail('正在递交');
   clearSaved(id);if(a)active=null;emit({kind:'changed',id});return {ok:true};
  }
  if(!a||a.phase==='paused'||a.owner!==documentGeneration)return fail('本次递交已暂停或结束');
  if(op==='status')return {ok:true,state:a.phase};
  if(op==='claim'){
   if(a.phase!=='ready')return fail('本轮已经确认');
   a.phase='claimed';return {ok:true};
  }
  if(op==='finish'){
   if(a.phase!=='claimed')return fail('确认已失效');
   if(p.success){clearSaved(id);active=null;emit({kind:'complete',id});}else a.phase='ready';
   return {ok:true};
  }
  if(a.phase!=='ready')return fail('正在递交');
  if(op==='cancel'){active=null;emit({kind:'changed',id});return {ok:true};}
  if(op==='save'||op==='update'){
   updateFields(a,p);
   if(op==='save'){
    if(saved&&saved.id!==id)return fail('请先取回或放弃上一份已存草稿');
    const data={id:a.id,displayId:a.displayId,targetIds:a.targetIds,selected:a.selected,files:a.files.map(f=>f.missing?f:{...f,bytes:f.bytes.toString('base64')})};
    const temp=filename+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(data));fs.renameSync(temp,filename);}finally{fs.rmSync(temp,{force:true});}
    saved={...a,phase:'paused',reason:'saved'};
   }
   return {ok:true};
  }
  return fail('无效的递交动作');
 }
 function fromRenderer(op,p){
  if(!['begin','list','resume','discard'].includes(op)&&(!active||typeof p?.lease!=='string'||p.lease!==active.lease))return fail('旧窗口的递交已结束');
  return call(op,p);
 }
 return {call,fromRenderer,interrupt,list,removed(id){if(active?.displayId===id)pause('display');},available(){if(active||saved)emit({kind:'available',id:(active||saved).id});}};
}
module.exports={createRelayLife};
