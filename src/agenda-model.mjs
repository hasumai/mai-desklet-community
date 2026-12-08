import {occupiedSpan, overlaps, availableGaps} from './agenda-availability.mjs';
import {activeWait} from './meeting-inbox-model.mjs';
// Task calendars use local civil dates, matching dateKey() and existing history.
const validDate=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d+'T12:00:00Z'))&&new Date(d+'T12:00:00Z').toISOString().slice(0,10)===d;
const validBuffer=n=>n===undefined||Number.isInteger(n)&&n>=0&&n<=1440;
const validInterval=b=>!!b&&validDate(b.date)&&Number.isInteger(b.start)&&Number.isInteger(b.end)&&b.start>=0&&b.end<=1440&&b.start<b.end;
function copyFields(b){
 const {id,date,start,end,note,locked,bufferBefore,bufferAfter,alternative}=b;
 return {id,date,start,end,...(locked?{locked:true}:{}),...(note?{note}:{}),...(bufferBefore?{bufferBefore}:{}),...(bufferAfter?{bufferAfter}:{}),...(alternative?{alternative:{date:alternative.date,start:alternative.start,end:alternative.end}}:{})};
}
export const validTimeBlock=b=>!!b&&typeof b.id==='string'&&b.id.length>0&&b.id.length<=100&&validDate(b.date)&&Number.isInteger(b.start)&&Number.isInteger(b.end)&&b.start>=0&&b.end<=1440&&b.end>b.start&&(b.locked===undefined||typeof b.locked==='boolean')&&(b.note===undefined||typeof b.note==='string'&&b.note.length<=2000)&&validBuffer(b.bufferBefore)&&validBuffer(b.bufferAfter)&&(b.alternative==null||validInterval(b.alternative));
export function normalizeTimeBlocks(value){const ids=new Set();return (Array.isArray(value)?value:[]).filter(b=>validTimeBlock(b)&&!ids.has(b.id)&&ids.add(b.id)).map(copyFields);}
export function validTimeBlocks(value){return Array.isArray(value)&&value.every(validTimeBlock)&&new Set(value.map(b=>b.id)).size===value.length;}
export const minuteLabel=m=>m===1440?'24:00':`${String(Math.floor(m/60)).padStart(2,'0')}:${String(Math.floor(m%60)).padStart(2,'0')}`;
export function localDay(date){if(!validDate(date))return null;const [y,m,d]=date.split('-').map(Number);return [new Date(y,m-1,d).getTime(),new Date(y,m-1,d+1).getTime()];}
const minuteOf=t=>{const d=new Date(t);return d.getHours()*60+d.getMinutes()+d.getSeconds()/60;};
export function plannedDay(state,date){return (state.todos||[]).flatMap(t=>(t.timeBlocks||[]).filter(b=>b.date===date).map(b=>({...b,taskId:t.id,title:t.text,done:t.done,projectId:t.projectId}))).sort((a,b)=>a.start-b.start||a.end-b.end);}
export function currentPlanBlocks(state,date,minute){
 const seen=new Set();
 return plannedDay(state,date).filter(block=>{
  if(block.done||block.start>minute||minute>=block.end||seen.has(block.taskId))return false;
  seen.add(block.taskId);return true;
 });
}
function unchanged(block,expected){
 return !!block&&['date','start','end'].every(key=>block[key]===expected[key])&&!!block.locked===!!expected.locked&&(block.note||'')===(expected.note||'')&&(block.bufferBefore||0)===(expected.bufferBefore||0)&&(block.bufferAfter||0)===(expected.bufferAfter||0)&&['date','start','end'].every(k=>block.alternative?.[k]===expected.alternative?.[k]);
}
export function changeSchedule(state,action,p){
 if(action==='schedule-remove'){const t=state.todos.find(t=>t.id===p.taskId);if(!t||(t.timeBlocks||[]).every(b=>b.id!==p.id))return {ok:false,error:'这个时段已不存在'};t.timeBlocks=t.timeBlocks.filter(b=>b.id!==p.id);return {ok:true};}
 let items=action==='schedule-batch'?p.items:[p],created;
 if(action==='schedule-copy'||action==='schedule-split'){
  const task=state.todos.find(t=>t.id===p.taskId),source=task?.timeBlocks?.find(b=>b.id===p.id);
  if(!source||!p.expected||!unchanged(source,p.expected))return {ok:false,error:'这段安排已有变动，请重新打开核对'};
  if(task.timeBlocks.some(b=>b.id===p.newId))return {ok:false,error:'时段已存在，请重新打开核对'};
  created={...source,id:p.newId,alternative:null};
  if(action==='schedule-copy'){
   if(!validDate(p.date)||source.date===p.date)return {ok:false,error:'请选择另一天作为复制日期'};
   created.date=p.date;
   items=[{taskId:task.id,block:created}];
  }else{
   if(!Number.isInteger(p.minute)||p.minute<=source.start||p.minute>=source.end)return {ok:false,error:'拆分时刻须在时段起止之间'};
   created.start=p.minute;created.bufferBefore=0;
   items=[{taskId:task.id,block:{...source,end:p.minute,bufferAfter:0,alternative:null}},{taskId:task.id,block:created}];
  }
 }
 if(!Array.isArray(items)||!items.length||items.length>1000)return {ok:false,error:'请选择需要安排的任务'};
 const draft={todos:state.todos.map(t=>({...t,timeBlocks:[...(t.timeBlocks||[])]}))};
 for(const item of items){
  const task=draft.todos.find(t=>t.id===item?.taskId),block=item?.block;
  if(!task||!validTimeBlock(block))return {ok:false,error:'请选择任务和有效的起止时间'};
  const existing=task.timeBlocks.find(b=>b.id===block.id);
  if(item.expected&&!unchanged(existing,item.expected))return {ok:false,error:'这段安排已有变动，请重新打开核对'};
  if(task.done&&!existing)return {ok:false,error:'任务已完成，请刷新后重新安排'};
  const merged={...existing,...block};
  const timingChanged=!existing||existing.date!==block.date||existing.start!==block.start||existing.end!==block.end||(existing.bufferBefore||0)!==(merged.bufferBefore||0)||(existing.bufferAfter||0)!==(merged.bufferAfter||0);
  if(timingChanged&&plannedDay(draft,block.date).some(b=>!(b.taskId===task.id&&b.id===block.id)&&overlaps(merged,b)))return {ok:false,error:'与已有安排或缓冲重叠，请调整时间'};
  task.timeBlocks=task.timeBlocks.filter(b=>b.id!==block.id);const note=block.note??existing?.note;
  task.timeBlocks.push(copyFields({...merged,note}));
 }
 if(action==='schedule-batch'){
  const tasks=new Map(draft.todos.map(t=>[t.id,t]));
  for(const {taskId,block} of items)if(dependencyWarning(tasks.get(taskId),tasks,block.date,block.start))return {ok:false,error:'前置任务的安排已变化，请重新预览'};
 }
 for(let i=0;i<state.todos.length;i++)state.todos[i].timeBlocks=draft.todos[i].timeBlocks;
 return created?{ok:true,block:created}:{ok:true};
}
// Queue order takes precedence; dated tasks (including generated occurrences) follow it.
export function pendingDay(state,date){
 const todos=state.todos||[], tasks=new Map(todos.map(t=>[t.id,t]));
 const planned=new Set(plannedDay(state,date).map(b=>b.taskId));
 const ids=new Set([...(state.taskPlan?.queue||[]),...todos.filter(t=>t.dueDate===date).map(t=>t.id)]);
 return [...ids].map(id=>tasks.get(id)).filter(t=>t&&!t.done&&!activeWait(t)&&!planned.has(t.id)&&(!t.occurrenceDate||t.dueDate===date));
}
// An unfinished prerequisite must have a plan that ends before the dependent starts.
function dependencyEnd(task,tasks,date,proposed){
 let earliest=0;
 for(const id of task.dependencies||[]){
  const prior=tasks.get(id);
  if(prior?.done)continue;
  const blocks=prior?.timeBlocks||[];
  if(blocks.some(b=>b.date>date)||(!blocks.length&&!proposed.has(id)))return Infinity;
  if(proposed.has(id))earliest=Math.max(earliest,proposed.get(id));
  for(const b of blocks)if(b.date===date)earliest=Math.max(earliest,b.end);
 }
 return earliest;
}
export function dependencyWarning(task,tasks,date,start){
 return task&&dependencyEnd(task,tasks,date,new Map())>start?'前置任务尚未安排在此时段之前':'';
}
// A proposal only. Applying it is a separate, atomic, conflict-checked action.
export function workCapacity(slots,plans){
 const ordered=plans.map(occupiedSpan).sort((a,b)=>a.start-b.start);
 let scheduled=0,total=0;
 for(const [from,to] of slots){
  const start=from/60,end=to/60;
  total+=end-start;
  let cursor=start;
  for(const block of ordered){
   if(block.start>=end)break;
   const left=Math.max(cursor,block.start),right=Math.min(end,block.end);
   if(right<=left)continue;
   scheduled+=right-left;cursor=right;
  }
 }
 return {scheduled,free:total-scheduled};
}

export function queueSchedule(state,date,slots,duration=30,now=Date.now(),{durations=new Map(),skipped=new Set(),projectId=''}={}){
 const bounds=localDay(date);if(!bounds||!Number.isInteger(duration)||duration<5||duration>480)return {items:[],remaining:[],error:'请填写 5 至 480 分钟'};
 const existing=plannedDay(state,date),queue=pendingDay(state,date).filter(t=>!projectId||t.projectId===projectId).map(t=>t.id);
 const cutoff=now>=bounds[1]?1440:now>=bounds[0]?Math.ceil(minuteOf(now)/5)*5:0;
 let free=availableGaps(slots,existing,1,cutoff);
 const items=[],remaining=[],blocked=[],ends=new Map(),tasks=new Map(state.todos.map(t=>[t.id,t]));
 const waiting=new Set(queue.filter(id=>!skipped.has(id)));
 for(const id of waiting){
  if(!durations.has(id))continue;
  const value=durations.get(id);
  if(!Number.isInteger(value)||value<5||value>480)return {items:[],remaining:[...waiting],blocked:[],error:'本次时长须为 5 至 480 分钟'};
 }
 while(waiting.size){
  // Reconsider the original queue after each placement to preserve its priority among ready tasks.
  let id;
  for(const candidate of waiting)if(Number.isFinite(dependencyEnd(tasks.get(candidate),tasks,date,ends))){id=candidate;break;}
  if(!id){blocked.push(...waiting);remaining.push(...waiting);break;}
  waiting.delete(id);
  const task=tasks.get(id),after=dependencyEnd(task,tasks,date,ends);
  let left=durations.get(id)??(task.estimateMinutes||duration);
  if(free.reduce((sum,[a,b])=>sum+Math.max(0,b-Math.max(a,after)),0)<left){remaining.push(id);continue;}
  const unused=[];
  for(const [a,b] of free){
   const start=Math.max(a,after);
   if(!left||start>=b){unused.push([a,b]);continue;}
   if(start>a)unused.push([a,start]);
   const end=Math.min(b,start+left);
   items.push({taskId:id,block:{id:'schedule-'+now+'-'+items.length+'-'+Math.random().toString(36).slice(2,8),date,start,end}});
   ends.set(id,end);left-=end-start;
   if(end<b)unused.push([end,b]);
  }
  free=unused;
 }
 return {items,remaining,blocked,error:queue.length?(!items.length&&!blocked.length&&remaining.length?'当天没有足够的空闲工作时段':''):'当天没有待安排任务'};
}
export function actualDay(state,date,now=Date.now(),projectId=''){
 const bounds=localDay(date);if(!bounds)return {segments:[],completions:[],untimed:[],focusMs:0};
 const members=projectId?new Set((state.todos||[]).filter(t=>t.projectId===projectId).map(t=>t.id)):null;
 const included=id=>!members||members.has(id);
 const [lo,hi]=bounds,segments=[],completions=[],records=[...(state.focusRecords||[]),...(state.activeFocus?[state.activeFocus]:[])];
 for(const r of records.filter(r=>included(r.taskId)))for(const [index,s] of (r.segments||[]).entries()){
  const end=s.endedAt??(state.focus?.running?Math.min(now,state.focus.endAt??now):s.startedAt),a=Math.max(lo,s.startedAt),b=Math.min(hi,end,now);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)continue;
  segments.push({...r.source==='manual'&&{source:'manual'},id:r.id+':'+index,recordId:r.id,taskId:r.taskId,title:r.taskTitle||'自由专注',start:a===lo?0:minuteOf(a),end:b===hi?1440:minuteOf(b),startedAt:a,endedAt:b,live:s.endedAt==null&&state.focus?.running&&b===now});
 }
 for(const r of state.taskCompletions||[])if(included(r.taskId)&&Number.isFinite(r.completedAt)&&r.completedAt>=lo&&r.completedAt<hi&&r.completedAt<=now)completions.push({id:r.id,taskId:r.taskId,title:r.taskTitle||'已删除的任务',at:minuteOf(r.completedAt),undone:r.undoneAt!=null});
 const known=new Set((state.taskCompletions||[]).map(r=>r.taskId));
 const dated=(state.taskCompletions||[]).filter(r=>included(r.taskId)&&r.completedAt==null&&r.undoneAt==null&&r.completedDate===date).map(r=>({taskId:r.taskId,title:r.taskTitle}));
 const legacy=(state.todos||[]).filter(t=>included(t.id)&&t.done&&t.dueDate===date&&!known.has(t.id)).map(t=>({taskId:t.id,title:t.text}));
 const untimed=[...new Map([...legacy,...dated].map(row=>[row.taskId,row])).values()];
 // Imported/overlapping records count wall time once, while every fragment remains visible.
 let focusMs=0,end=lo;for(const s of [...segments].sort((a,b)=>a.startedAt-b.startedAt)){focusMs+=Math.max(0,s.endedAt-Math.max(end,s.startedAt));end=Math.max(end,s.endedAt);}
 return {segments:segments.sort((a,b)=>a.start-b.start),completions:completions.sort((a,b)=>a.at-b.at),untimed,focusMs};
}

// Shorten whole off-duty intervals only when both plan and actual tracks are empty.
export function agendaRuler(low,high,density,slots,occupied,completions,fold){
 const gaps=[];
 function add(start,end){
  if(end-start<45||occupied.some(b=>b.start<end&&b.end>start)||completions.some(c=>c.at>=start&&c.at<end))return;
  gaps.push({start,end});
 }
 let last=low;
 for(const [a,b] of slots){add(last,a/60);last=b/60;}
 if(slots.length)add(last,high);
 const sections=[];let start=low,y=0;
 function section(end,rate){
  if(end<=start)return;
  const bottom=y+(end-start)*rate;
  sections.push({start,end,y,bottom,rate});start=end;y=bottom;
 }
 if(fold)for(const gap of gaps){section(gap.start,density);section(gap.end,Math.min(density,18/(gap.end-gap.start)));}
 section(high,density);
 const toY=m=>{const p=sections.find(q=>m<=q.end)||sections.at(-1);return p.y+(m-p.start)*p.rate;};
 const minuteAt=offset=>{const p=sections.find(q=>offset<=q.bottom)||sections.at(-1);return p.start+(offset-p.y)/p.rate;};
 return {gaps,height:y,toY,minuteAt};
}
