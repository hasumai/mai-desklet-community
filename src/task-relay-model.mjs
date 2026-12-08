import {dateKey, scheduleForDate, nextWorkDate, officeAction, toggleTimer, resumeEarlierFocus, isScheduledWorkTime} from './model.mjs';
import {plannedDay,dependencyWarning,changeSchedule} from './agenda-model.mjs';

import {availableGaps} from './agenda-availability.mjs';
const fail=error=>({ok:false,error});
const validId=v=>typeof v==='string'&&v.length>0&&v.length<=120;
export function normalizeRelay(raw={}){
 const marks=Array.isArray(raw?.marks)?raw.marks.filter(m=>validId(m?.id)&&Number.isSafeInteger(m.at)&&m.at>0).map(({id,at})=>({id,at})):[];
 const pin=raw?.pin,ref=raw?.pause;
 return {marks,pin:validId(pin?.id)&&typeof pin.project==='string'&&/^\d{4}-\d\d-\d\d$/.test(pin.day)?{id:pin.id,project:pin.project,day:pin.day}:null,
  pause:validId(ref?.session)&&validId(ref.task)?{session:ref.session,task:ref.task}:null};
}
export function relayTask(s,id){
 const t=s.todos.find(t=>t.id===id&&!t.done);return t&&(!t.projectId||s.projects.some(p=>p.id===t.projectId&&!p.archived))?t:null;
}
export function readyPin(s,now){
 const pin=s.taskRelay?.pin;return pin&&dateKey(now)>pin.day&&isScheduledWorkTime(s.finance,now)&&relayTask(s,pin.id)?.projectId===pin.project?pin:null;
}
export function nextGap(s,id,now=Date.now(),blockId=null){
 const task=relayTask(s,id);if(!task)return null;
 const today=dateKey(now),d=new Date(now),minute=d.getHours()*60+d.getMinutes()+(d.getSeconds()+d.getMilliseconds()/1000)/60;
 const source=blockId?task.timeBlocks?.find(b=>b.id===blockId&&!b.locked):(task.timeBlocks||[]).filter(b=>!b.locked&&(b.date>today||b.date===today&&b.end>minute)).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)[0];
 if(blockId&&!source)return null;
 const lead=source?.bufferBefore||0,tail=source?.bufferAfter||0;
 const length=source?source.end-source.start:task.estimateMinutes||30;
 const tasks=new Map(s.todos.map(t=>[t.id,t]));
 let date=today;
 for(let count=0;count<60&&date;count++,date=nextWorkDate(s.finance,date)){
  if(source&&date<source.date)continue;
  const busy=plannedDay(s,date).filter(b=>!(b.taskId===id&&b.id===source?.id));
  const cutoff=Math.max(date===today?Math.ceil(minute/5)*5:0,date===source?.date?source.end:0);
  for(const [a,b] of availableGaps(scheduleForDate(s.finance,date),busy,length+lead+tail,cutoff)){
   const start=a+lead;
   if(start+length+tail<=b&&!dependencyWarning(task,tasks,date,start))
    return {taskId:id,project:task.projectId||'',date,start,end:start+length,source:source?{...source}:null};
  }
 }
 return null;
}
export function applyTaskRelay(s,action,p,now=Date.now()){
 const data=s.taskRelay??=normalizeRelay(),task=relayTask(s,p.id);
 switch(action){
 case 'relay-mark':
  data.marks.push({id:crypto.randomUUID(),at:now});return {ok:true};
 case 'relay-forget-mark':
 case 'relay-mark-task':{
  const i=data.marks.findIndex(m=>m.id===p.mark);if(i<0)return fail('这个标记已经处理');
  if(action==='relay-mark-task'){const result=officeAction(s,'task',{text:p.text});if(!result.ok)return result;}
  data.marks.splice(i,1);return {ok:true};
 }
 case 'relay-pin':
  if(!task||task.projectId!==p.project)return fail('原任务已变化');
  data.pin={id:task.id,project:task.projectId,day:dateKey(now)};return {ok:true};
 case 'relay-take-pin':
  if(!task||data.pin?.id!==task.id||data.pin.project!==task.projectId)return fail('续做节点已变化，请重新选择');
  data.pin=null;return {ok:true};
 case 'relay-pause':
  if(!s.activeFocus?.taskId||s.activeFocus.id!==p.session)return fail('当前专注已变化');
  if(s.focus.running)toggleTimer(s,now);
  if(!s.activeFocus)return fail('此轮已结束');
  data.pause={task:s.activeFocus.taskId,session:s.activeFocus.id};return {ok:true};
 case 'relay-resume':{
  const mark=data.pause;if(!mark||!relayTask(s,mark.task)||mark.session!==p.session)return fail('原任务已移除或专注已变化');
  if(s.activeFocus?.id!==mark.session){
   if(s.focus.returnTo?.recordId!==mark.session)return fail('原专注已结束，请从记录查看');
   const result=resumeEarlierFocus(s,now);if(!result.ok)return result;
  }
  if(s.activeFocus?.id!==mark.session)return fail('原专注已变化');
  if(!s.focus.running)toggleTimer(s,now);data.pause=null;return {ok:true};
 }
 case 'relay-gap':{
  const fresh=nextGap(s,p.id,now,p.blockId||null);if(!fresh||JSON.stringify(fresh)!==JSON.stringify(p.preview))return fail('可用时段已变化，请确认新空档');
  const {date,start,end,source}=fresh,block={...source,id:source?.id||crypto.randomUUID(),date,start,end};
  return changeSchedule(s,'schedule-set',{taskId:p.id,block,expected:source||undefined});
 }
 case 'relay-steps':
  if(!task||p.project!==task.projectId)return fail('父任务已变化，请重新选择');
  if(!Array.isArray(p.steps)||!p.steps.length||p.steps.length>10||p.steps.some(t=>typeof t!=='string'||!t.trim()||t.length>140))return fail('每次可添加 1 至 10 个步骤');
  return officeAction(s,'task-batch',{items:p.steps.map(text=>({text,parentId:task.id,projectId:task.projectId}))});
 default:return fail('未知工作接力');
 }
}

