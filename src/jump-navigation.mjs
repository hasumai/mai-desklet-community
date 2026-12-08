import { uiText } from './locale.mjs';
// Session-only navigation state. A destination is remembered only after an explicit switch.
const initials = {
 todos:'d',newTask:'j',agenda:'r',focus:'f',focusHistory:'z',weekly:'m',tasks:'d',recurring:'z',projects:'x',priority:'y',calendar:'r',summary:'j',
 work:'g',water:'h',ledger:'s',newExpense:'j',weather:'t',music:'y',assistant:'w',files:'l',vision:'j',usage:'s',ai:'a',ritual:'t',
 home:'g',pet:'z',settings:'p',appearance:'w',connections:'a',backup:'b',usageBoard:'s',schedule:'m',salary:'d',monthly:'d',setup:'j',capture:'j'
};
const transient=new Set(['newTask','capture','newExpense','setup']);
export function jumpNavigation({dialog,trigger,current,visit,available,names}){
 const find=id=>dialog.querySelector('#'+id),filter=find('jump-filter'),preview=find('jump-preview');
 const aliases={newExpense:'报销 消费 花销 记账',schedule:'周排班 班次',assistant:'提问 聊天',files:'文件架 附件',salary:'工资 月薪',focus:'专注 倒计时',agenda:'时间轴 时段'};
 const hints={calendar:'按月份查看每天的任务',agenda:'按时段查看或安排任务',schedule:'编辑一周的上班时段',newExpense:'录入一笔消费或收入',salary:'核对指定月份的底薪'};
 let pairing=false,pair=[];
 try{const saved=JSON.parse(localStorage.getItem('island-jump-pair'));if(Array.isArray(saved)&&saved.length===2&&saved.every(key=>names.has(key)))pair=saved;}catch{}
 const peer=()=>pair.includes(current())?pair.find(key=>key!==current()):null;
 const direct=document.createElement('button');direct.id='jump-peer';direct.type='button';direct.hidden=true;trigger.after(direct);
 direct.onclick=()=>{const target=peer();if(target)visit(target);};
 function syncPair(){
  const target=peer();direct.hidden=!target;if(direct.textContent!=='⇄')direct.textContent='⇄';direct.title=uiText('转到')+(names.get(target)||'');direct.setAttribute('aria-label',direct.title);
  find('jump-pair').textContent=target?uiText('取消配对'):pairing?uiText('选择另一页'):uiText('配对');find('jump-pair').setAttribute('aria-pressed',String(pairing));
 }
 const observer=new MutationObserver(()=>{if(pair.length||!direct.hidden)syncPair();});
 observer.observe(document.querySelector('#island'),{attributes:true,attributeFilter:['data-active-page','class']});
 observer.observe(document.querySelector('#panel-title'),{subtree:true,childList:true,characterData:true});
 find('jump-pair').onclick=()=>{if(peer()){pair=[];localStorage.removeItem('island-jump-pair');pairing=false;}else pairing=!pairing;syncPair();};
 function intercept(key){
  if(!pairing)return false;
  if(key!==current()&&!transient.has(key)){pair=[current(),key];localStorage.setItem('island-jump-pair',JSON.stringify(pair));pairing=false;syncPair();}
  return true;
 }
 function search(){
  const term=filter.value.trim().toLowerCase();
  for(const b of dialog.querySelectorAll('.jump-target'))b.hidden=!((names.get(b.dataset.destination)+' '+(aliases[b.dataset.destination]||'')).toLowerCase().includes(term));
  for(const row of dialog.querySelectorAll('.jump-row'))row.hidden=!row.querySelector('.jump-target:not([hidden])');
  preview.textContent='';find('jump-recover').hidden=true;
 }
 filter.oninput=search;
 filter.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='Enter'){e.preventDefault();dialog.querySelector('.jump-target:not([hidden])')?.click();}};
 for(const ev of ['focusin','pointerover'])dialog.addEventListener(ev,e=>{const b=e.target.closest('.jump-target');if(b){preview.textContent=b.dataset.unavailable||b.dataset.setupHint||hints[b.dataset.destination]||(uiText('打开')+names.get(b.dataset.destination));find('jump-recover').hidden=!b.dataset.setupHint;}});
 find('jump-recover').onclick=()=>visit('connections');
 let recent=[],origin=null,pointerOrigin=null,chosen=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 function capture(){
  const el=document.activeElement;
  return {el,start:el?.selectionStart,end:el?.selectionEnd,direction:el?.selectionDirection};
 }
 trigger.addEventListener('pointerdown',()=>{pointerOrigin=capture();});
 function remember(key){
  if(!names.has(key)||transient.has(key))return;
  recent=[key,...recent.filter(item=>item!==key)].slice(0,3);
 }
 function previous(){
  return recent.find(key=>key!==current());
 }
 function decorate(){
  origin=document.activeElement===trigger&&pointerOrigin?pointerOrigin:capture();
  pointerOrigin=null;chosen=false;filter.value='';search();pairing=false;syncPair();
  const host=dialog.querySelector('#jump-recent');
  host.replaceChildren();
  for(const key of recent.filter(k=>k!==current()).slice(0,2)){
   const b=document.createElement('button');
   b.type='button';b.textContent='↶ '+names.get(key);b.className='jump-related-link';
   b.title=uiText('返回')+names.get(key);b.onclick=()=>visit(key);host.append(b);
  }
 }
 function selected(key){
  remember(current());remember(key);chosen=true;
 }
 function arrived(key,keyboard){
  const title=document.querySelector('#panel-title');
  if(!reduced.matches)title.animate?.([{color:'var(--accent)'},{color:getComputedStyle(title).color}],{duration:420});
  if(keyboard&&!document.querySelector('dialog[open]')&&!document.activeElement?.matches('input,textarea,select,[contenteditable=true]')&&!document.activeElement?.closest('.ow-body'))title.focus({preventScroll:true});
 }
 dialog.addEventListener('close',()=>{
  if(dialog.open)return;
  if(!chosen&&origin?.el?.isConnected&&!origin.el.closest('[inert],[hidden],.hidden')){
   origin.el.focus({preventScroll:true});
   if(Number.isInteger(origin.start)&&origin.el.setSelectionRange)origin.el.setSelectionRange(origin.start,origin.end,origin.direction);
  }
  origin=null;
 });
 dialog.addEventListener('keydown',e=>{
  if(e.target===filter||e.isComposing||e.ctrlKey||e.altKey||e.metaKey)return;
  const cells=[...dialog.querySelectorAll('.jump-target:not([hidden])')],active=cells.indexOf(document.activeElement);
  const search=/^[a-z]$/i.test(e.key);
  if(!search&&!['Home','End','ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key))return;
  const rows=[...dialog.querySelectorAll('.jump-row:not([hidden])')].map(row=>[...row.querySelectorAll('.jump-target:not([hidden])')]);
  const row=rows.find(group=>group.includes(cells[active]))||rows[0]||[],column=Math.max(0,row.indexOf(cells[active]));
  const group=search?cells.filter(b=>initials[b.dataset.destination]===e.key.toLowerCase()):['ArrowUp','ArrowDown'].includes(e.key)?rows.map(group=>group[Math.min(column,group.length-1)]).filter(Boolean):row;
  const choices=group.filter(b=>!b.disabled);if(!choices.length)return;
  const i=choices.indexOf(cells[active]),n=choices.length;
  const reverse=['ArrowLeft','ArrowUp'].includes(e.key);
  const next=e.key==='Home'?0:e.key==='End'?n-1:i<0?0:(i+(reverse?-1:1)+n)%n;
  e.preventDefault();e.stopPropagation();choices[next].focus();
 });
 dialog.addEventListener('pointermove',e=>{
  const b=e.target.closest('.jump-target');
  if(b&&e.pointerType==='mouse'&&!e.buttons&&document.activeElement!==b)b.focus({preventScroll:true});
 });
 window.addEventListener('keydown',e=>{
  if(e.altKey&&e.key==='ArrowLeft'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&available()&&!document.querySelector('dialog[open]')){
   const key=previous();if(key){e.preventDefault();e.stopImmediatePropagation();visit(key,true);}
  }
 },true);
 return {decorate,selected,arrived,intercept};
}

