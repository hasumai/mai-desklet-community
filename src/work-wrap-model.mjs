import {availableGaps} from './agenda-availability.mjs';
import {localDay,minuteLabel,plannedDay,changeSchedule} from './agenda-model.mjs';

const text=(value,max=2000)=>typeof value==='string'?value.slice(0,max):'';
const list=v=>Array.isArray(v)?v:[];
const validMinute=m=>Number.isInteger(m)&&m>=0&&m<1440;
export function wrapRange(value){
 const day=text(value?.day,10),bounds=localDay(day);
 if(!bounds)return null;
 if(value.mode!=='shift')return {day,mode:'day',from:bounds[0],to:bounds[1]};
 const {start,end}=value;
 if(!validMinute(start)||!validMinute(end)||start===end)return null;
 const at=(minute,next)=>{const d=new Date(bounds[next?1:0]);d.setHours(Math.floor(minute/60),minute%60,0,0);return +d;};
 return {day,mode:'shift',start,end,from:at(start,false),to:at(end,end<start)};
}
export const rangeLabel=r=>r.day+(r.mode==='shift'?' '+minuteLabel(r.start)+'–'+(r.end<r.start?'次日 ':'')+minuteLabel(r.end):'');
function intervalTotal(items){
 let total=0,last=-Infinity;
 for(const [a,b] of items.sort((x,y)=>x[0]-y[0])){total+=Math.max(0,b-Math.max(last,a));last=Math.max(last,b);}
 return total;
}
export function wrapReview(s,r,now=Date.now()){
 const tasks=new Map(s.todos.map(t=>[t.id,t])),projects=new Map(s.projects.map(p=>[p.id,p.name]));
 const all=[],times=new Map(),reflections=new Map(),rows=[];
 for(const rec of [...s.focusRecords,...(s.activeFocus?[s.activeFocus]:[])]){
  let counted=false;
  for(const seg of rec.segments||[]){
   const a=Math.max(r.from,seg.startedAt),b=Math.min(r.to,seg.endedAt??Math.min(now,s.focus.endAt??now),now);
   if(b<=a)continue;
   const pair=[a,b];all.push(pair);if(!times.has(rec.taskId))times.set(rec.taskId,[]);times.get(rec.taskId).push(pair);counted=true;
  }
  if(counted&&rec.reflection){if(!reflections.has(rec.taskId))reflections.set(rec.taskId,[]);reflections.get(rec.taskId).push(rec.reflection);}
 }
 function row(kind,id,taskId,title,projectId,description){
  rows.push({key:kind+':'+id,kind,taskId,title,projectId:projectId||'',project:projects.get(projectId)||'',description:description||'',ms:times.has(taskId)?intervalTotal(times.get(taskId)):null});
 }
 const recorded=new Set();
 for(const c of s.taskCompletions){
  recorded.add(c.taskId);
  if(c.undoneAt!=null)continue;
  const matches=c.completedAt==null?r.mode==='day'&&c.completedDate===r.day:c.completedAt>=r.from&&c.completedAt<r.to;
  if(!matches)continue;
  const t=tasks.get(c.taskId);
  row('output',c.id,c.taskId,c.taskTitle,c.projectId??t?.projectId,[t?.notes,...(reflections.get(c.taskId)||[])].filter(Boolean).join('\n'));
 }
 for(const t of s.todos){
  if(t.done){if(r.mode==='day'&&t.dueDate===r.day&&!recorded.has(t.id))row('output',t.id,t.id,t.text,t.projectId,t.notes);continue;}
  const blocks=(t.timeBlocks||[]).filter(b=>{
   const mid=localDay(b.date);if(!mid)return false;
   const at=m=>{const d=new Date(mid[0]);d.setMinutes(m);return +d;};
   return at(b.start)<r.to&&at(b.end)>r.from;
  });
  if(blocks.length||(r.mode==='day'&&t.dueDate===r.day))row('risk',t.id,t.id,t.text,t.projectId,blocks.map(b=>b.note||'').filter(Boolean).join(' · ')||t.notes);
 }
 return {rows,ms:intervalTotal(all)};
}
export function wrapLine(r){
 const time=r.ms==null?(r.kind==='output'?' · 已完成、未记时':''):' · '+Math.max(1,Math.round(r.ms/60000))+' 分钟';
 return (r.project?'['+r.project+'] ':'')+r.title+time+(r.description?' — '+r.description:'');
}
export function handoffText(rows){return ['output','risk'].map(kind=>{
 const matching=rows.filter(r=>r.kind===kind);
 return matching.length?(kind==='output'?'产出':'风险')+'\n'+matching.map(r=>'• '+wrapLine(r)).join('\n'):'';
}).filter(Boolean).join('\n\n');}
export function wrapDiff(doc,rows){
 const previous=new Map(doc.rows.map(r=>[r.key,r]));
 const scoped=rows.filter(r=>doc.projects.includes(r.projectId)&&!doc.excluded.includes(r.key)),live=new Map(scoped.map(r=>[r.key,r]));
 return [...scoped.flatMap(r=>!previous.has(r.key)?['新增 · '+wrapLine(r)]:wrapLine(r)!==wrapLine(previous.get(r.key))?['更新 · '+wrapLine(r)]:[]),...doc.rows.filter(r=>!live.has(r.key)).map(r=>'移除 · '+wrapLine(r))];
}
export function normalizeWrap(value){
 const v=value||{},id=x=>text(x,100),strings=v=>list(v).filter(x=>typeof x==='string').map(x=>text(x,180));
 const notes=list(v.notes).filter(x=>x?.id&&localDay(x.day)&&x.message).map(x=>({id:id(x.id),day:x.day,message:text(x.message,400),read:x.read===true}));
 const links=list(v.links).filter(x=>x?.source&&x.target&&wrapRange(x.range)).map(x=>({source:id(x.source),target:id(x.target),range:wrapRange(x.range)}));
 const copies=list(v.copies).filter(x=>x?.id&&wrapRange(x.range)&&typeof x.body==='string').map(x=>({id:id(x.id),kind:x.kind==='review'?'review':'handoff',range:wrapRange(x.range),body:x.body,savedAt:Number(x.savedAt)||0,projects:strings(x.projects),excluded:strings(x.excluded),rows:list(x.rows).filter(r=>r?.key&&['risk','output'].includes(r.kind)).map(r=>({key:text(r.key,180),kind:r.kind,taskId:id(r.taskId),title:text(r.title,140),description:typeof r.description==='string'?r.description:'',projectId:id(r.projectId),project:text(r.project,200),ms:Number.isFinite(r.ms)?r.ms:null}))}));
 return {notes,links,copies,resume:v.resume?.taskId?{taskId:id(v.resume.taskId),projectId:id(v.resume.projectId),blockId:id(v.resume.blockId)}:null};
}
export function resumeTargets(s){
 const last=s.workWrap?.resume;if(!last)return {};
 const task=s.todos.find(t=>t.id===last.taskId),project=s.projects.find(p=>p.id===(task?.projectId??last.projectId));
 return {task,project,block:task?.timeBlocks?.find(b=>b.id===last.blockId)};
}
export function changeWrap(s,action,p,{addTodo,nextWorkDate,scheduleForDate}){
 const w=s.workWrap??=normalizeWrap(),fail=error=>({ok:false,error}),task=s.todos.find(t=>t.id===p.taskId),now=Date.now();
 if(action==='wrap-read'){const n=w.notes.find(n=>n.id===p.taskId&&n.day===p.day);if(!n)return fail('提示已移除');n.read=true;return {ok:true};}
 if(action==='wrap-resume'){if(!task)return fail('任务已移除');const block=(task.timeBlocks||[]).find(b=>b.id===p.blockId);w.resume={taskId:task.id,projectId:task.projectId||'',blockId:block?.id||''};return {ok:true};}
 if(action==='wrap-continue'){
  if(!task||task.done||!localDay(p.day))return fail('任务或工作日期已变化');
  let day=nextWorkDate(s.finance,p.day);
  if(!day)return fail('请先设置下个工作日');
  // Reuse a scheduled continuation on the next workday. Otherwise take the earliest free work interval.
  let block;
  for(let attempt=0;day&&attempt<366&&!block;attempt++){
   const scheduled=plannedDay(s,day);
   block=scheduled.find(b=>b.taskId===task.id);
   if(block)break;
   const desired=task.estimateMinutes||30;
   const gap=availableGaps(scheduleForDate(s.finance,day),scheduled)[0];
   if(gap){const [start,end]=gap;block={id:'wrap-'+crypto.randomUUID(),date:day,start,end:Math.min(end,start+desired)};}
   if(!block)day=nextWorkDate(s.finance,day);
  }
  if(!block)return fail('未来一年没有可用工作时段');
  if(!task.timeBlocks?.some(b=>b.id===block.id)){const result=changeSchedule(s,'schedule-set',{taskId:task.id,block});if(!result.ok)return result;}
  w.resume={taskId:task.id,projectId:task.projectId||'',blockId:block.id};
  if(text(p.message,400).trim()){w.notes=w.notes.filter(n=>n.id!==task.id||n.day!==block.date);w.notes.push({id:task.id,day:block.date,message:text(p.message,400).trim(),read:false});}
  return {ok:true,block};
 }
 if(action==='wrap-note'){if(!task||!localDay(p.day)||!text(p.message,400).trim())return fail('请填写开工提示');w.notes=w.notes.filter(n=>n.id!==task.id||n.day!==p.day);w.notes.push({id:task.id,day:p.day,message:text(p.message,400).trim(),read:false});return {ok:true};}
 const range=wrapRange(p.range);if(!range)return fail('日期或班次无效');
 if(action==='wrap-blocker'){
  if(!task||!text(p.text,140).trim())return fail('请填写阻碍');const result=addTodo(s,p.text,null,now);
  if(!result.ok)return result;
  result.todo.projectId=task.projectId||'';w.links.push({source:task.id,target:result.todo.id,range});return {ok:true,id:result.todo.id};
 }
 if(action==='wrap-archive'){
  const rows=wrapReview(s,range,now).rows;if(!rows.length)return fail('当前范围暂无可归档任务');
  const last=w.copies.findLast(c=>c.kind==='review'&&c.range.from===range.from&&c.range.to===range.to);
  if(last&&JSON.stringify(last.rows)===JSON.stringify(rows))return {ok:true,id:last.id};
  const id=crypto.randomUUID();w.copies.push({id,kind:'review',range,savedAt:now,body:handoffText(rows),rows,projects:[...new Set(rows.map(r=>r.projectId))],excluded:[]});return {ok:true,id};
 }
 if(action==='wrap-copy'){
  const asOf=Number.isFinite(p.asOf)&&p.asOf<=now?p.asOf:now;
  const rows=wrapReview(s,range,asOf).rows,keys=new Set(list(p.keys)),selected=rows.filter(r=>keys.has(r.key));
  if(!selected.length||selected.length!==keys.size||!text(p.body,1000000).trim()||typeof p.id!=='string'||!p.id)return fail('请重新选择交接内容');
  if(w.copies.some(c=>c.id===p.id))return {ok:true,id:p.id};
  if(typeof p.baseline!=='string'||JSON.stringify(selected)!==p.baseline)return fail('所选任务有更新，请重新生成交接稿');
  w.copies.push({id:p.id,kind:'handoff',range,savedAt:now,body:p.body,rows:selected,projects:[...new Set(selected.map(r=>r.projectId))],excluded:rows.filter(r=>!keys.has(r.key)).map(r=>r.key)});return {ok:true,id:p.id};
 }
 return fail('未知日结操作');
}
