import { uiText, uiLocale } from '../../src/locale.mjs';
const api=window.pictureNote,$=id=>document.getElementById(id);
let submitted=false;
async function pick(action,value){
 if(submitted)return;
 submitted=true;
 try{await api.action(action,value);}catch{submitted=false;}
}
$('close').onclick=$('cancel').onclick=()=>pick('cancel');
document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();void pick('cancel');}});
async function open(){
 const model=await api.action('ready'),content=$('content');
 document.documentElement.dataset.theme=model.theme;document.body.dataset.kind=model.kind;$('heading').textContent=document.title=model.heading;
 if(model.kind==='history'){
   content.className='history';
   const rows=[];
   for(const item of model.rows){
     const tile=document.createElement('button'),image=document.createElement('img'),name=document.createElement('span'),time=document.createElement('small');
     tile.className='tile';tile.dataset.id=item.id;tile.title=name.textContent=item.title;image.alt='';time.textContent=new Date(item.closedAt).toLocaleString(uiLocale(),{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
     tile.append(image,name,time);tile.onclick=()=>pick('choose',item.id);content.append(tile);rows.push([image,item.id]);
   }
   content.firstElementChild?.focus();
   for(const [image,id] of rows){if(submitted)return;const url=await api.action('thumbnail',id);if(url)image.src=url;}
 }else{
   const image=document.createElement('img'),name=document.createElement('div'),detail=document.createElement('div');image.className='preview';image.alt=uiText('贴图预览');image.src=model.preview;
   name.className='caption';name.textContent=name.title=model.title;detail.className='detail';detail.textContent=model.detail||'';content.append(image,name,detail);
   $('confirm').textContent=model.confirm;$('confirm').onclick=()=>pick('choose','confirm');$('actions').hidden=false;$('cancel').focus();
 }
}
open().catch(()=>{if(!submitted)$('heading').textContent=uiText('贴图预览未能打开');});