import { uiText } from './locale.mjs';
import {actions} from './joint-play.mjs';
const poses={
 hello:{rotate:'-10deg',scale:'1.08 .86'},knock:{translate:'0 2px',scale:'1.14 .72'},stretch:{scale:'.84 1.28'},breathe:{scale:'1.14 1.16'},
 left:{translate:'-3px 0',rotate:'-6deg'},right:{translate:'3px 0',rotate:'6deg'},quiet:{scale:'1.07 .7'},blink:{scale:'1 .18'}
};
const glyphs={hello:'✦',knock:'··',stretch:'↕',breathe:'◌',left:'‹',right:'›',quiet:'☾',blink:'⌣'};
export function duetPlayer(doc,side){
 let animation=null,badge=null;
 function clear(){animation?.cancel();badge?.remove();badge=null;animation=null;}
 const media=doc.defaultView.matchMedia('(prefers-reduced-motion: reduce)');
 media.addEventListener('change',clear);
 return event=>{
  clear();
  if(side==='island')doc.getElementById('duet-panel')?.applyState(event);
  if(event?.phase==='clear')return;
  if(!Object.hasOwn(poses,event?.pose))return;
  const isPet=side==='pet',shell=doc.getElementById('island');
  if(isPet&&event.actor!=='pet')return;
  if(!isPet&&event.away&&event.actor==='pet')return;
  const clock=!isPet&&event.away&&!shell.classList.contains('open');
  const host=isPet?doc.querySelector('#pet'):clock?doc.querySelector('#expand'):doc.querySelector('#island-character');
  const target=isPet?doc.querySelector('#joint-pet-eyes'):clock?doc.querySelector('#compact-clock'):doc.querySelector('#joint-island-eyes');
  if(!host||!target)return;
  const mark=doc.createElement('span');mark.className='duet-mark';mark.textContent=glyphs[event.pose];mark.setAttribute('aria-hidden','true');host.append(mark);badge=mark;
  if(!media.matches&&!doc.querySelector('.low-power'))animation=target.animate([{}, {...poses[event.pose],offset:.44},{}],{duration:event.beat,easing:'ease-in-out'});
 };
}
export function duetPanel(doc,desktop){
 const details=doc.createElement('details'),title=doc.createElement('summary'),row=doc.createElement('div'),status=doc.createElement('output');
 title.textContent=uiText('一起玩');row.className='pet-actions';status.id='duet-status';status.setAttribute('aria-live','polite');
 const order=doc.createElement('button');order.type='button';order.className='ow-button';order.textContent=uiText('岛先来');order.setAttribute('aria-pressed','false');let first='island';
 order.onclick=()=>{first=first==='island'?'pet':'island';order.textContent=first==='pet'?uiText('史莱姆先来'):uiText('岛先来');order.setAttribute('aria-pressed',String(first==='pet'));};row.append(order);
 details.id='duet-panel';
 let revision=-1,quiet=false,request=0;
 const controls=new Map();
 function paint(state){
  if(!state||!Number.isSafeInteger(state.revision)||state.revision<revision)return false;
  revision=state.revision;quiet=state.quiet;
  const active=state.phase!=='clear'&&Object.hasOwn(actions,state.key);
  const toggle=controls.get('quiet'),stop=controls.get('cancel');
  toggle.disabled=false;toggle.textContent=quiet?uiText('结束陪伴'):uiText('安静陪伴');
  toggle.setAttribute('aria-pressed',String(quiet));
  if(!active&&doc.activeElement===stop)toggle.focus({preventScroll:true});
  stop.hidden=!active;
  title.textContent=quiet?uiText('一起玩 · 安静陪伴中'):uiText('一起玩');
  status.textContent=active?(state.actor==='pet'?uiText('史莱姆'):uiText('岛'))+(state.phase==='reply'?uiText('回应'):uiText('先动'))+' · '+actions[state.key].label:'';
  return true;
 }
 async function control(key){
  const ticket=++request;
  try{
   const result=await desktop.duetControl(key,first);
   if(!result||ticket!==request)return;
   if(paint(result.state)&&!result.accepted)status.textContent=uiText('当前互动正忙，请稍后再试');
  }catch{if(ticket===request)status.textContent=uiText('暂时无法读取互动状态');}
 }
 for(const [key,label] of [...Object.entries(actions).filter(([k])=>k!=='wake').map(([k,v])=>[k,v.label]),['cancel','停止动作']]){
  const b=doc.createElement('button');b.type='button';b.className='ow-button';b.textContent=label;
  b.hidden=key==='cancel';b.disabled=key==='quiet';
  b.onclick=()=>control(key==='quiet'&&quiet?'wake':key);controls.set(key,b);row.append(b);
 }
 details.applyState=paint;details.refresh=()=>control('state');
 const updateWindow=()=>{
  if(!details.isConnected||!details.open){doc.defaultView.removeEventListener('island-clock',updateWindow);return;}
  const end=doc.defaultView.islandMeetingPrivacy?.().breakRemaining,left=end?end-Date.now():Infinity;
  for(const key of ['breathe','stretch']){
   const control=controls.get(key),short=left<=(key==='breathe'?2120:1820);
   control.textContent=short?uiText('眨眼 · 短回合'):actions[key].label;
   control.hidden=short&&key==='stretch';control.disabled=left<900;
  }
 };
 details.addEventListener('toggle',()=>{if(details.open){details.refresh();doc.defaultView.addEventListener('island-clock',updateWindow);}updateWindow();});
 details.append(title,row,status);details.refresh();return details;
}

