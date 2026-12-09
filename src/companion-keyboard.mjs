import { uiText } from './locale.mjs';
const instructions={
 idle:'回车展开灵动岛，空格问 AI，M 移动，Esc 返回。',
 moving:'用方向键沿边微调，Shift 加方向键换边，回车完成，Esc 撤回。'
};
const shortcuts={idle:'Enter Space M Escape',moving:'ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown Enter Escape'};
const arrows=new Map([['ArrowLeft','left'],['ArrowRight','right'],['ArrowUp','up'],['ArrowDown','down']]);
const edges={top:'上边',bottom:'下边',left:'左边',right:'右边'};

export function companionKeyboard({button,description,status,command,activate,available,prepare,getBadge,openBadge}){
 let active=false,moving=false,pendingKey=null,pendingBadge=null,awaitingPosition=false;
 function describe(){
  const mode=moving?'moving':'idle';
  const badge=!moving&&Boolean(getBadge?.());
  description.textContent=uiText(instructions[mode])+(badge?' '+uiText('按 B 打开角标。'):'');
  button.setAttribute('aria-keyshortcuts',shortcuts[mode]+(badge?' B':''));
 }
 function focus(fromTray=false){
  if(!available())return false;
  if(!active){
   active=true;prepare();delete button.dataset.pointerInput;button.dataset.keyFocus='';
   if(!fromTray)command('acquire');
  }
  if(fromTray)button.focus({preventScroll:true});
  return true;
 }
 function clear(){
  active=moving=awaitingPosition=false;pendingKey=pendingBadge=null;status.textContent='';
  if(button.hasAttribute('data-key-focus'))button.dataset.pointerInput='';
  delete button.dataset.keyFocus;describe();
 }
 function end(action){
  if(active){clear();command(action);}
 }
 function keydown(e){
  if(e.target!==button||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||!available())return false;
  const key=e.key.length===1?e.key.toLowerCase():e.key;
  if(arrows.has(key)){
   if(!moving)return false;
   e.preventDefault();command((e.shiftKey?'edge-':'nudge-')+arrows.get(key));return true;
  }
  if(key==='b'&&(moving||!getBadge?.()))return false;
  if(!['b','m','Enter',' ','Escape'].includes(key)||e.shiftKey||(key==='Escape'&&!active))return false;
  e.preventDefault();
  if(e.repeat||pendingKey&&key!=='Escape')return true;
  if(!focus())return true;
  if(key==='Escape'){
   pendingKey=null;
   if(moving){moving=false;awaitingPosition=true;describe();command('cancel');}
   else end('exit');
   return true;
  }
  pendingKey=key;if(key==='b')pendingBadge=getBadge();
  return true;
 }
 function keyup(e){
  const key=e.key.length===1?e.key.toLowerCase():e.key;
  if(e.target!==button||pendingKey!==key)return false;
  pendingKey=null;e.preventDefault();
  if(e.isComposing||e.altKey||e.metaKey||e.ctrlKey||!active||!available())return true;
  if(key==='b'){
   if(pendingBadge===getBadge?.())openBadge?.();pendingBadge=null;
  }else if(key==='m'){
   if(!moving){moving=true;awaitingPosition=false;status.textContent='';describe();command('begin');}
  }else if(moving){
   if(key==='Enter'){moving=false;awaitingPosition=true;describe();command('commit');}
  }else activate(key===' ');
  return true;
 }
 function position({cancelled,edge,percent}){
  if(!active||!awaitingPosition||!Object.hasOwn(edges,edge)||!Number.isFinite(percent))return;
  awaitingPosition=false;
  const where=edges[edge]+' '+Math.min(100,Math.max(0,Math.round(percent)))+'%';
  status.textContent=cancelled?uiText('已撤回，停靠在')+where:uiText('已停靠')+where;
 }
 describe();
 return {describe,get active(){return active;},get keyHeld(){return pendingKey!==null;},focus,keydown,keyup,position,
  reset:clear,abandon(){end('abandon');},pointer(){
   button.dataset.pointerInput='';end('abandon');
  }};
}
