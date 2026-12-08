import { uiText } from './locale.mjs';
import {activeWait,meetingConfirmation,reuseMeetingTask} from './meeting-inbox-model.mjs';
import {dateKey} from './model.mjs';
import {taskSearchKey} from './office-model.mjs';
import {createPager} from './pagination.mjs';

const core=window.islandCore,dialog=document.getElementById('meeting-inbox'),pager=createPager(document);
const head=dialog.querySelector('strong'),body=dialog.querySelector('.meeting-body'),status=dialog.querySelector('output');
const make=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;return el;};
function button(label,run){const el=make('button',label);el.type='button';el.onclick=async()=>{try{await run();}catch(e){status.textContent=e.message;}};return el;}
function action(type,p){const result=core.action(type,p);if(!result.ok)throw Error(result.error);return result;}
function copy(text){return window.islandDesktop?.office?.copyText?.(text)??navigator.clipboard.writeText(text);}
const close=()=>dialog.close();
document.getElementById('meeting-inbox-close').onclick=close;
function open(kind='inbox',id=''){
 const s=core.snapshot(),today=dateKey(),t=s.todos.find(x=>x.id===id);
 body.replaceChildren();status.textContent='';
 head.textContent=uiText(({wait:'等待答复',inbox:'收件箱',follow:'待跟进',merge:'合并同名待办',confirmation:'会议确认单'})[kind]||'收件箱');
 if(!dialog.open)dialog.showModal();
 if(kind==='wait'){
  if(!t||t.done){status.textContent=uiText('该任务已完成或移除');return;}
  body.append(make('strong',t.text));
  const pending=activeWait(t);
  if(pending){
   body.append(make('span',uiText('复查日 ')+pending.review),button(uiText('收到回复'),()=>{action('meeting-reply',{id});close();core.toast(uiText('已回执行队列'));}));
  }else{
   const date=make('input');date.type='date';date.min=today;date.value=today;date.setAttribute('aria-label',uiText('复查日期'));
   body.append(date,button(uiText('开始等待'),()=>{action('meeting-wait',{id,review:date.value});close();core.toast(uiText('已移至待跟进'));}));
  }
  return;
 }
 if(kind==='merge'){
  if(!t){status.textContent=uiText('任务已移除');return;}
  const matches=s.todos.filter(x=>x.id!==id&&taskSearchKey(x.text)===taskSearchKey(t.text));
  body.append(make('strong',uiText('保留 · ')+t.text),make('p',t.notes||uiText('无备注')));
  const group=make('div');body.append(group);
  let chosen=null;
  const apply=button(uiText('确认合并'),()=>{action('meeting-merge',{id,other:chosen});close();core.toast(uiText('已合并，两份备注可在任务详情查看'));window.dispatchEvent(new CustomEvent('island-relay-task-detail',{detail:{id,project:t.projectId||''}}));});apply.disabled=true;
  for(const item of matches){
   const row=button([s.projects.find(p=>p.id===item.projectId)?.name||'日常',item.dueDate,item.notes||'无备注'].filter(Boolean).join(' · '),()=>{
    chosen=item.id;for(const b of group.children)b.setAttribute('aria-pressed',String(b===row));apply.disabled=false;
   });row.setAttribute('aria-pressed','false');group.append(row);
  }
  body.append(matches.length?apply:make('span',uiText('没有同名任务')));return;
 }
 if(kind==='inbox'||kind==='follow'){
  const controls=make('nav');
  for(const [key,label] of [['inbox','待分派'],['follow','待跟进']]){
   const item=button(label,()=>open(key));item.setAttribute('aria-pressed',String(key===kind));controls.append(item);
  }
  body.append(controls);
 }
 const tasks=s.todos.filter(t=>kind==='confirmation'?t.projectId===id:kind==='follow'?!t.done&&activeWait(t):!t.done&&!t.projectId&&!activeWait(t));
 if(kind==='follow')tasks.sort((a,b)=>activeWait(a).review.localeCompare(activeWait(b).review));
 const selected=new Set(),list=make('div'),controls=make('div');controls.className='meeting-controls';
 const selector=make('select');selector.setAttribute('aria-label',uiText('分派至项目'));
 for(const p of s.projects.filter(p=>!p.archived))selector.add(new Option(p.name,p.id));
 const apply=button(kind==='confirmation'?uiText('复制确认单'):uiText('分派'),async()=>{
  if(!selected.size)return;
  if(kind==='confirmation'){
   const latest=core.snapshot().todos.filter(t=>t.projectId===id&&selected.has(t.id));
   if(latest.length!==selected.size)throw Error('所选任务已变化，请重新核对');
   await copy(meetingConfirmation(latest));core.toast(uiText('已复制 ')+latest.length+uiText(' 项'));close();
  }else{action('meeting-assign',{ids:[...selected],projectId:selector.value});open('inbox');core.toast(uiText('已分派 ')+selected.size+uiText(' 项'));}
 });
 const sync=()=>{apply.disabled=!selected.size||(kind==='inbox'&&!selector.value);};
 const draw=()=>{
  const page=pager.page(tasks,'meeting:'+kind+':'+id,30,draw);list.replaceChildren();
  const future=make('details');if(kind==='follow')future.append(make('summary',uiText('尚未到复查日')));
  for(const task of page.items){
   if(kind==='follow'){
    const line=make('div');line.className='meeting-controls';
    const review=activeWait(task).review;
    line.append(button(task.text,()=>open('wait',task.id)),make('small',review<=today?uiText('待复查 · ')+review:review));(review<=today?list:future).append(line);
   }else{
    const line=make('label'),cb=make('input');cb.type='checkbox';cb.checked=selected.has(task.id);
    cb.onchange=()=>{if(cb.checked)selected.add(task.id);else selected.delete(task.id);sync();};
    line.append(cb,document.createTextNode([task.text,task.contact].filter(Boolean).join(' · ')));list.append(line);
   }
  }
  if(kind==='follow'&&future.children.length>1)list.append(future);
  if(page.controls)list.append(page.controls);
 };
 body.append(list);
 if(!tasks.length){list.append(make('small',kind==='inbox'?uiText('没有待分派任务'):kind==='follow'?uiText('没有等待中的任务'):uiText('项目中还没有待办')));return;}
 draw();
 if(kind==='inbox')controls.append(selector);
 if(kind!=='follow'){sync();controls.append(apply);body.append(controls);}
}
window.addEventListener('island-meeting-inbox',e=>open(e.detail?.kind,e.detail?.id));
document.getElementById('todo-inbox-open').onclick=e=>open(e.currentTarget.classList.contains('has-followup')?'follow':'inbox');
window.addEventListener('island-meeting-reuse',e=>{
 const task=core.snapshot().todos.find(t=>t.id===e.detail.id&&t.done);if(!task)return;
 window.dispatchEvent(new CustomEvent('island-meeting-draft',{detail:reuseMeetingTask(task)}));
});
