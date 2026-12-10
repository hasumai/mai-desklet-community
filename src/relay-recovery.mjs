import { uiText } from './locale.mjs';
const relay=window.islandDesktop?.relay;
if(relay){
 const shelf=window.islandDesktop.shelf,button=document.getElementById('recover-delivery'),dialog=document.getElementById('relay-recovery');
 const items=document.getElementById('relay-items'),info=document.getElementById('relay-info');
 let revision=0;
 function session(value){
  if(window.islandRelayLocked===value)return;
  window.islandRelayLocked=value;
  if(value&&dialog.open)dialog.close();
  window.dispatchEvent(new CustomEvent('island-relay-session',{detail:{locked:value}}));
 }
 const reasons={desktop:'接收端在其他桌面',display:'目的显示器已断开',locked:'解锁后继续',closed:'窗口已关闭',reload:'窗口已重载',saved:'已保存草稿',restart:'已保存草稿'};
 async function refresh(show=false){
  const epoch=++revision,result=await relay.list();
  if(epoch!==revision||!result?.items)return;
  session(result.locked);
  const waiting=result.items.some(row=>row.state==='paused');
  const pending=result.items.filter(row=>row.state==='paused'||((show||dialog.open)&&row.state==='ready'));
  button.hidden=!waiting||result.locked;
  void shelf?.setParcelHint?.('recovery',button.hidden?'':'待取递交')?.catch(()=>{});
  if(result.locked||(!show&&!dialog.open))return;
  items.replaceChildren();info.textContent=pending.length?'':uiText('没有待取的递交');
  for(const row of pending){
   const box=document.createElement('section'),heading=document.createElement('strong'),controls=document.createElement('div');
   controls.className='quick-task-footer';heading.textContent=(reasons[row.reason]||uiText('待取递交'))+' · '+row.count+uiText(' 个文件');
   const monitor=document.createElement('select');
   monitor.setAttribute('aria-label',uiText('接收显示器'));
   for(const display of result.displays){const option=new Option(display.label,String(display.id));option.selected=display.id===row.displayId;monitor.add(option);}
   if(row.reason==='display'||result.displays.length>1)box.append(heading,monitor);else box.append(heading);
   const resume=document.createElement('button');resume.type='button';resume.className='primary';resume.textContent=uiText('继续选择');resume.disabled=!result.displays.length;
   resume.onclick=async()=>{
    if(window.islandOfficeNavigationBusy?.()){info.textContent=uiText('请先结束当前操作');return;}
    resume.disabled=true;
    try{
     const r=await relay.resume({id:row.id,displayId:Number(monitor.value)});
     if(!r.ok){info.textContent=r.error;return;}
     if(window.islandRelayLocked)return;
     const files=r.files.map(f=>f.missing?{name:f.name,missing:true}:new File([f.bytes],f.name,{type:f.type,lastModified:f.lastModified}));
     dialog.close();button.hidden=true;
     window.dispatchEvent(new CustomEvent('island-relay-resume',{detail:{id:r.id,files,targetIds:r.targetIds,selected:r.selected}}));
     await refresh();
    }catch{info.textContent=uiText('恢复失败，请重试');}finally{resume.disabled=false;}
   };
   const discard=document.createElement('button');discard.type='button';discard.textContent=uiText('放弃');
   discard.onclick=async()=>{const r=await relay.discard({id:row.id});if(r.ok)await refresh();else info.textContent=r.error;};
   controls.append(discard,resume);box.append(controls);items.append(box);
  }
  if(show&&!dialog.open)dialog.showModal();
 }
 const notify=show=>void refresh(show).catch(()=>{if(dialog.open)info.textContent=uiText('暂时无法读取递交');});
 button.onclick=()=>notify(true);window.addEventListener('island-recover-delivery',()=>notify(true));
 relay.onChange(event=>{if(event.kind==='session')session(event.locked);notify(false);});
 notify(false);
}
