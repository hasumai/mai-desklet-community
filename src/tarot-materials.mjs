import { uiText } from './locale.mjs';
// The reading owns its selected files; the attachment library never receives them.
const MB=1024*1024,previewLimit=16000;
const formats={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',md:'text/markdown',csv:'text/csv'};
export function createTarotMaterials(document,changed){
 const win=document.defaultView,make=tag=>document.createElement(tag);
 const area=make('div'),line=make('div'),picker=make('input'),add=make('button'),list=make('div'),status=make('small'),preview=make('div');
 area.className='tarot-materials';line.className='tarot-question-line';list.className='tarot-file-list';preview.className='tarot-file-preview';
 picker.type='file';picker.multiple=true;picker.hidden=true;picker.accept=Object.keys(formats).map(ext=>'.'+ext).join(',');
 add.type='button';add.className='ow-button tarot-attach';add.setAttribute('aria-label',uiText('添加图片或附件'));add.title=uiText('添加图片或附件 · 支持 PNG、JPG、WebP、TXT、MD、CSV，可拖入或粘贴图片');
 add.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 15 7-7a2 2 0 0 0-3-3l-8 8a4 4 0 0 0 6 6l9-9"/></svg>';
 add.onclick=()=>picker.click();status.setAttribute('role','status');status.className='ow-muted';line.append(add,picker);area.append(line,list,preview,status);
 const details=make('details');
 details.className='tarot-import-details';details.hidden=true;area.append(details);
 let entries=[],next=0,shown=null,previewVersion=0;
 function clearReceipt(){status.textContent='';details.hidden=true;details.open=false;details.replaceChildren();}
 function showReceipt(added,issues){
  clearReceipt();if(!issues.length)return;
  const summary=make('summary'),reasons=make('ul');
  status.textContent=uiText('已添加 ')+added+uiText(' 个，未添加 ')+issues.length+uiText(' 个');
  summary.textContent=uiText('查看原因');
  for(const {name,reason} of issues){const row=make('li');row.textContent=name+' · '+reason;reasons.append(row);}
  details.append(summary,reasons);details.hidden=false;
 }
 function showText(value){
  const chars=Array.from(value),pre=make('pre');
  if(chars.length<=previewLimit){pre.textContent=value;preview.append(pre);return;}
  const excerpt=chars.slice(0,previewLimit).join(''),toggle=make('button');
  toggle.type='button';toggle.className='ow-text-button';
  function display(full){
   pre.textContent=full?value:excerpt;pre.scrollTop=0;
   toggle.setAttribute('aria-expanded',String(full));
   toggle.textContent=full?uiText('收起全文'):uiText('展开全文');
   range.textContent=(full?uiText('全文 ')+chars.length:uiText('前 ')+previewLimit+' / '+chars.length)+uiText(' 字');
  }
  const range=make('small');range.className='ow-muted';
  toggle.onclick=()=>display(toggle.getAttribute('aria-expanded')!=='true');
  display(false);preview.append(range,toggle,pre);
 }
 function closePreview(){previewVersion++;shown=null;preview.replaceChildren();}
 function paint(){
  list.replaceChildren();
  for(const item of entries){
   const chip=make('span'),open=make('button'),remove=make('button');open.type=remove.type='button';
   open.textContent=item.file.name;open.title=uiText('预览 ')+item.file.name;open.onclick=async()=>{
    if(shown===item){closePreview();return;}closePreview();shown=item;
    if(item.type.startsWith('image/')){const img=make('img');img.alt=item.file.name;img.src=item.url;preview.append(img);}
    else{
     const version=previewVersion;
     try{const value=await item.file.text();if(previewVersion===version)showText(value);}
     catch{if(previewVersion===version)preview.textContent=uiText('预览失败，请重新打开附件');}
    }
   };
   remove.textContent='×';remove.title=uiText('移除 ')+item.file.name;remove.setAttribute('aria-label',remove.title);
   remove.onclick=()=>{
    const index=entries.indexOf(item);if(index<0)return;
    if(shown===item)closePreview();entries.splice(index,1);
    if(item.url)win.URL.revokeObjectURL(item.url);
    clearReceipt();paint();changed();
    const neighbor=list.children[Math.min(index,entries.length-1)];
    (neighbor?.lastElementChild||add).focus();
   };
   chip.append(open,remove);list.append(chip);
  }
 }
 // A paste and a drop can overlap while Chromium reads a matching-size image.
 let generation=0,importing=false;
 const batches=[];
 async function sameImage(file,type,candidates){
  const matches=candidates.filter(item=>item.type===type&&item.file.size===file.size);
  if(!matches.length)return null;
  const bytes=new Uint8Array(await file.arrayBuffer());
  for(const item of matches){
   const other=new Uint8Array(await item.file.arrayBuffer());
   if(bytes.every((value,i)=>value===other[i]))return item;
  }
  return null;
 }
 async function importBatch(files,version){
  const issues=[],accepted=[];
  for(const file of files){
   const ext=file.name.split('.').pop().toLowerCase();
   const type=Object.hasOwn(formats,ext)?formats[ext]:Object.values(formats).find(t=>t.startsWith('image/')&&t===file.type);
   const image=type?.startsWith('image/');
   let reason='';
   if(!type)reason='格式不支持';
   else if(!file.size)reason='文件为空';
   else if(file.size>(image?8*MB:64*1024))reason=image?'图片超过 8 MB':'文本超过 64 KB';
   else if(image){
    try{
     const match=await sameImage(file,type,entries.concat(accepted));
     if(match&&(entries.includes(match)||accepted.includes(match)))reason='已使用 '+match.file.name;
    }catch{reason='图片读取失败，请重试';}
    if(version!==generation)return;
   }
   const selected=entries.concat(accepted);
   if(!reason&&selected.length>=4)reason='本轮最多 4 个附件';
   if(!reason&&file.size+selected.reduce((n,item)=>n+item.file.size,0)>12*MB)reason='附件合计超过 12 MB';
   if(reason)issues.push({name:file.name,reason});
   else accepted.push({file,type});
  }
  for(const item of accepted){
   item.id=++next;item.url=item.type.startsWith('image/')?win.URL.createObjectURL(item.file):null;
   entries.push(item);
  }
  showReceipt(accepted.length,issues);if(accepted.length){paint();changed();}
 }
 async function select(files){
  batches.push(Array.from(files));if(importing)return;
  importing=true;
  try{while(batches.length)await importBatch(batches.shift(),generation);}
  finally{importing=false;}
 }
 picker.onchange=()=>{select(Array.from(picker.files));picker.value='';};
 area.ondragover=e=>{if(Array.from(e.dataTransfer?.types||[]).includes('Files')){e.preventDefault();e.stopPropagation();}};
 area.ondrop=e=>{if(e.dataTransfer?.files.length){e.preventDefault();e.stopPropagation();select(e.dataTransfer.files);}};
 area.onpaste=e=>{if(e.clipboardData?.files.length){e.preventDefault();e.stopPropagation();select(e.clipboardData.files);}};
 return {area,line,ids:()=>entries.map(x=>x.id),async payload(){
   const files=entries.slice();return Promise.all(files.map(async x=>({name:x.file.name.slice(0,180),type:x.type,bytes:new Uint8Array(await x.file.arrayBuffer())})));
 },clear(){generation++;batches.length=0;for(const x of entries)if(x.url)win.URL.revokeObjectURL(x.url);entries=[];clearReceipt();closePreview();paint();}};
}
