import { shelfDropEntries, validateShelfFile } from './model.mjs';
export async function packDroppedFiles(files,current) {
 const result={files:[],rejected:0,error:'',failures:[]},accepted=[];
 function reject(file,reason){
  result.rejected++;result.error||=reason;
  if(result.failures.length<1024)result.failures.push({name:(file?.name||'未知文件').slice(0,1000),reason});
 }
 for(const [index,file] of Array.from(files).entries()){
  if(!current())return null;
  const error=validateShelfFile(accepted,file);
  if(error){reject(file,error);continue;}
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   if(!current())return null;
   if(bytes.byteLength!==file.size)throw Error('changed');
   result.files.push({index,name:file.name,type:file.type,lastModified:file.lastModified,bytes});
   accepted.push(file);
  }catch{reject(file,'文件未能读取，请重试。');const failure=result.failures.at(-1);if(failure?.name===file.name){failure.missing=true;failure.index=index;}}
 }
 if(!result.files.length&&!result.rejected){result.rejected=1;result.error='未能读取拖入的文件。';}
 return result;
}

export function attachFileDrop(doc,api,interrupt){
 let active=false,reading=false,round=0,leaveTimer;
 const target=doc.getElementById('pet');
 const reset=(notify=false)=>{
  ++round;clearTimeout(leaveTimer);
  if(active&&notify)api.command('file-leave');
  active=reading=false;delete target.dataset.fileDrop;
 };
 function enter(){
  clearTimeout(leaveTimer);
  // Explorer can cancel outside this window without delivering dragleave or Escape.
  if(!reading)leaveTimer=setTimeout(()=>reset(true),1200);
  if(active)return;
  interrupt();active=true;target.dataset.fileDrop='';api.command('file-enter');
 }
 const hasFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files')||e.dataTransfer?.files?.length>0;
 for(const type of ['dragenter','dragover'])doc.addEventListener(type,e=>{
  if(!hasFiles(e))return;
  e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=reading?'none':'copy';
  enter();
 },true);
 doc.addEventListener('dragleave',e=>{
  if(active&&!reading&&!doc.documentElement.contains(e.relatedTarget)){
   clearTimeout(leaveTimer);leaveTimer=setTimeout(()=>reset(true),80);
  }
 },true);
 doc.addEventListener('dragend',()=>{if(active&&!reading)reset(true);},true);
 doc.addEventListener('drop',async e=>{
  if(!hasFiles(e))return;
  e.preventDefault();e.stopPropagation();if(reading)return;
  enter();clearTimeout(leaveTimer);reading=true;const token=++round;
  const current=()=>token===round&&!doc.hidden;
  try{
   const data=await packDroppedFiles(shelfDropEntries(e.dataTransfer),current);
   if(current()&&data)api.command('file-drop',data);
  }catch{
   if(current())api.command('file-drop',{files:[],rejected:1,error:'文件未能读取，请重试。'});
  }finally{if(token===round)reset(true);}
 },true);
 for(const type of ['pointerenter','pointermove','pointerdown','pointerup','click'])
  doc.addEventListener(type,e=>{if(active){e.preventDefault();e.stopImmediatePropagation();}},true);
 doc.addEventListener('keydown',e=>{if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();reset(true);}},true);
 doc.addEventListener('visibilitychange',()=>{if(doc.hidden)reset(true);});
 return {reset};
}

