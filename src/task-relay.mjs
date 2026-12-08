import { uiText } from './locale.mjs';
import {dateKey,dailySummary,todosForDate,lastFocusRound} from './model.mjs';
import {minuteLabel} from './agenda-model.mjs';
import {nextGap,readyPin,relayTask} from './task-relay-model.mjs';

const core=window.islandCore,dialog=document.createElement('dialog');
dialog.id='task-relay-dialog';dialog.className='task-sheet reviewing';dialog.setAttribute('aria-labelledby','task-relay-title');
dialog.innerHTML='<div class="task-sheet-form"><header class="quick-task-header"><strong id="task-relay-title"></strong><button type="button" aria-label="关闭工作接力">×</button></header><div class="relay-body"></div><div class="quick-task-footer"><output role="status"></output></div></div>';
document.body.append(dialog);
const title=dialog.querySelector('strong'),body=dialog.querySelector('.relay-body'),foot=dialog.querySelector('output');
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=()=>{try{fn();}catch(e){foot.textContent=e.message;}};return b;};
const label=(key)=>({menu:'工作接力',text:'选文待办',pause:'暂停并留标记',resume:'接回专注',gap:'下个空档',steps:'拆分步骤',marks:'会议标记',pin:'留给下个工作日',take:'取回续做节点',reflect:'专注小结',review:'按日回顾'})[key];
const dismiss=()=>dialog.close();
dialog.querySelector('header button').onclick=dismiss;
dialog.oncancel=e=>{e.preventDefault();dismiss();};
let pendingSteps=null,offeredPin='',revision=0,notification=null,previous=null,lastHint='',hiddenForLock=Boolean(window.islandRelayLocked),heldPanel=false;
function signalLabel(s){
 const m=s.taskRelay||{};
 if(pendingSteps)return '取回步骤 '+(pendingSteps.index+1)+'/'+pendingSteps.items.length;
 return m.pause&&(s.activeFocus?.id===m.pause.session||s.focus.returnTo?.recordId===m.pause.session)?'接回专注':readyPin(s,Date.now())?'取回续做节点':m.marks?.length?'会后补写':notification?'补记专注结果':m.pin?'已留续做节点':'';
}
function sync(){
 const s=core.snapshot(),latest=lastFocusRound(s);
 if(previous!==null&&!s.activeFocus&&latest&&latest.id!==previous&&latest.status==='completed')notification=latest.id;
 previous=latest?.id||'';
 if(notification&&!s.focusRecords.some(r=>r.id===notification))notification=null;
 const hint=signalLabel(s);if(hint!==lastHint){lastHint=hint;window.islandDesktop?.shelf?.setParcelHint?.('task',hint)?.catch?.(()=>{});}
}
function act(key,p={}){
 if(hiddenForLock||window.islandRelayLocked)throw Error('解锁后可继续');
 const r=core.action(key,p);if(!r.ok)throw Error(r.error);return r;
}
function show(key,detail={}){
 if(hiddenForLock||window.islandRelayLocked||window.islandSetupActive||window.islandOfficeNavigationBusy?.()||document.querySelector('dialog[open]:not(#task-relay-dialog)'))return;
 if(heldPanel&&(key==='resume-marker'||key==='menu')){heldPanel=false;core.reveal?.();dialog.showModal();return;}
 heldPanel=false;
 const s=core.snapshot(),data=s.taskRelay||{},ticket=++revision;
 if(key==='mark'){act('relay-mark');sync();return;}
 if(key==='resume-marker'&&pendingSteps)key='receive-step';
 if(key==='resume-marker')key=({'接回专注':'resume','取回续做节点':'take','已留续做节点':'take','会后补写':'marks','补记专注结果':'reflect'})[signalLabel(s)]||'menu';
 title.textContent=key==='receive-step'?uiText('取回步骤'):label(key)||label('menu');body.replaceChildren();foot.textContent='';
 if(!dialog.open){core.reveal?.();dialog.showModal();}
 const add=(name,fn)=>body.append(button(name,()=>{if(ticket===revision&&dialog.open)fn();}));
 const done=text=>{dismiss();core.toast(text);sync();};
 const selectTask=()=>{const picker=el('select'),projects=new Map(s.projects.map(p=>[p.id,p]));picker.setAttribute('aria-label',uiText('目标任务'));for(const task of s.todos){
  const p=projects.get(task.projectId);if(task.done||p?.archived||(task.projectId&&!p))continue;const o=el('option',(p?p.name+' › ':'')+task.text);o.value=task.id;picker.append(o);
 }body.append(picker);return picker;};
 const field=(value,name,limit)=>{const n=el('textarea');n.setAttribute('aria-label',name);n.placeholder=name;n.maxLength=limit;n.value=value||'';body.append(n);return n;};
 function taskDetail(pin){const t=relayTask(core.snapshot(),pin.id);if(!t||t.projectId!==pin.project)throw Error('原任务已移除或已归档');
  act('relay-take-pin',pin);dismiss();window.dispatchEvent(new CustomEvent('island-relay-task-detail',{detail:pin}));}
 if(key==='menu'){
  if(pendingSteps)add('继续取回步骤',()=>show('receive-step'));
  for(const k of ['gap','steps','marks','pin','take','pause','resume','reflect','review'])add(label(k),()=>show(k));
 }else if(key==='text'){
  const text=field(detail.text?.slice(0,2000),uiText('选中的文字'),2000);
  if(detail.text?.length>2000)foot.textContent=uiText('选文超过 2000 字，已预览前 2000 字，可编辑后确认');
  add('记为待办',()=>{const value=text.value.trim();if(!value)throw Error('请输入内容');act('task',{text:value.slice(0,140),notes:value});done('已记下待办');});
 }else if(key==='pause'||key==='resume'){
  const m=data.pause,active=s.activeFocus;
  if(key==='pause'&&active?.taskId){body.append(el('strong',active.taskTitle));add('暂停并标记',()=>{act('relay-pause',{session:active.id});done('已留回归标记');});}
  else if(key==='resume'&&m){body.append(el('strong',s.todos.find(t=>t.id===m.task)?.text||uiText('原任务已移除')));add('接回专注',()=>{act('relay-resume',{session:m.session});dismiss();core.page('focus');sync();});}
  else body.append(el('small',key==='pause'?uiText('当前没有关联任务的专注'):uiText('没有待接回的专注')));
 }else if(key==='gap'){
  const picker=selectTask(),preview=el('output');body.append(preview);
  let proposal=null;function refresh(){proposal=nextGap(core.snapshot(),picker.value);preview.textContent=proposal?proposal.date+'　'+minuteLabel(proposal.start)+'–'+minuteLabel(proposal.end):uiText('没有合适的工作时段');}
  picker.onchange=refresh;refresh();add('确认安排',()=>{if(!proposal)return;const r=core.action('relay-gap',{id:picker.value,preview:proposal});if(!r.ok){refresh();throw Error(r.error);}done('已排入日程');});
 }else if(key==='steps'){
  const picker=selectTask(),list=el('div');body.append(list);
  const addStep=()=>{if(list.children.length>=10)return;const row=el('label'),input=el('input');input.maxLength=140;input.placeholder=uiText('小步骤');input.setAttribute('aria-label',uiText('小步骤'));row.append(input,button(uiText('移除'),()=>row.remove()));list.append(row);input.focus();};
  picker.onchange=()=>{list.replaceChildren();addStep();};add('＋ 步骤',addStep);addStep();
  add('递回步骤',()=>{const parent=relayTask(s,picker.value);if(!parent)throw Error('请选择任务');
   const items=[...list.querySelectorAll('input')].map(i=>i.value.trim()).filter(Boolean);if(!items.length)throw Error('先写下一个步骤');
   pendingSteps={id:parent.id,project:parent.projectId,items,index:0,keep:[]};sync();show('receive-step');});
 }else if(key==='receive-step'&&pendingSteps){
  const batch=pendingSteps;body.append(el('small',(batch.index+1)+' / '+batch.items.length),el('strong',batch.items[batch.index]));
  function advance(keep){
   if(batch!==pendingSteps)return;
   const accepted=keep?[...batch.keep,batch.items[batch.index]]:batch.keep;
   if(batch.index===batch.items.length-1){
    if(accepted.length)act('relay-steps',{id:batch.id,project:batch.project,steps:accepted});
    pendingSteps=null;done('已递回 '+accepted.length+' 个步骤');
   }else{batch.keep=accepted;batch.index++;sync();show('receive-step');}
  }
  add('接收',()=>advance(true));add('略过',()=>advance(false));add('取消整组',()=>{pendingSteps=null;done('已取消');});
 }else if(key==='marks'){
  add('记下此刻',()=>{act('relay-mark');show('marks');});for(const m of data.marks||[]){const row=el('div'),input=el('input');input.placeholder=uiText('补写待办');input.maxLength=140;input.setAttribute('aria-label',uiText('补写待办'));row.append(el('small',new Date(m.at).toLocaleString()),input,button(uiText('记下'),()=>{if(!dialog.open||revision!==ticket)return;act('relay-mark-task',{mark:m.id,text:input.value});show('marks');}),button(uiText('移除'),()=>{act('relay-forget-mark',{mark:m.id});show('marks');}));body.append(row);}
 }else if(key==='pin'){
  const picker=selectTask();add('留给下次',()=>{const t=relayTask(s,picker.value);if(!t)throw Error('请选择任务');act('relay-pin',{id:t.id,project:t.projectId});done('已留下续做节点');});
 }else if(key==='take'){
  const t=data.pin&&relayTask(s,data.pin.id);body.append(el('strong',t&&t.projectId===data.pin.project?t.text:uiText('没有可取回的节点')));if(t&&t.projectId===data.pin.project)add('回到节点',()=>taskDetail(data.pin));
 }else if(key==='reflect'){
  const r=s.focusRecords.find(r=>r.id===notification)||lastFocusRound(s);if(r){body.append(el('strong',r.taskTitle||uiText('自由专注')));
   const text=field(r.reflection,uiText('本轮结果'),800);add('保存小结',()=>{act('focus-reflection',{id:r.id,expected:r.reflection||'',text:text.value});if(notification===r.id)notification=null;done('已保存本轮小结');});
   add('略过',()=>{if(notification===r.id)notification=null;dismiss();sync();});
  }else body.append(el('small',uiText('还没有专注记录')));
 }else if(key==='review'){
  const date=el('input');date.type='date';date.value=dateKey();date.setAttribute('aria-label',uiText('回顾日期'));const result=el('div');body.append(date,result);
  const paint=()=>{if(!date.value)return;const current=core.snapshot(),summary=dailySummary(current,date.value);result.replaceChildren(el('strong',Math.floor(summary.focusMinutes)+uiText(' 分钟专注 · ')+summary.doneTodosCount+'/'+summary.todosCount+uiText(' 待办')));
   for(const t of todosForDate(current,date.value))result.append(el('p',(t.done?'✓ ':'○ ')+t.text));};date.onchange=paint;paint();
 }
}
window.addEventListener('island-task-relay',e=>show(e.detail?.action||'menu',e.detail||{}));
window.addEventListener('island-relay-first-touch',e=>{const pin=readyPin(core.snapshot(),Date.now()),key=pin&&JSON.stringify([pin.id,pin.project,pin.day,dateKey()]);if(pin&&offeredPin!==key&&!dialog.open&&!window.islandSetupActive&&!hiddenForLock){offeredPin=key;e.preventDefault();show('take');}});
window.islandDesktop?.onTaskRelayMark?.(()=>{if(!hiddenForLock)show('mark');});
window.addEventListener('island-relay-session',e=>{
 hiddenForLock=e.detail.locked;
 if(hiddenForLock&&dialog.open){heldPanel=true;dismiss();}
});
window.addEventListener('island-state',sync);sync();

