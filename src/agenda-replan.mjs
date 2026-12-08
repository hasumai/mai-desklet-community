import {changeSchedule,localDay,pendingDay,plannedDay} from './agenda-model.mjs';

import {occupiedSpan} from './agenda-availability.mjs';

function reserve(free,start,end){
 return free.flatMap(([a,b])=>end<=a||start>=b?[[a,b]]:[[a,Math.min(b,start)],[Math.max(a,end),b]].filter(([lo,hi])=>lo<hi));
}

// An existing block stays contiguous. A new task can use several work periods.
function fit(free,minutes,after,before,splittable){
 const pieces=[];
 for(const [a,b] of free){
  const start=Math.max(a,after),room=Math.min(before,b)-start;
  if(room<=0||(!splittable&&room<minutes))continue;
  const length=Math.min(room,minutes);
  pieces.push([start,start+length]);minutes-=length;
  if(!minutes)return pieces;
 }
 return null;
}

export function previewDayReplan(state,date,slots,now,projectId=''){
 const day=localDay(date);
 if(!day||now<day[0]||now>=day[1])return {items:[],remaining:[],signature:'',error:'请选择今天'};
 const time=new Date(now),minute=time.getHours()*60+time.getMinutes()+time.getSeconds()/60;
 const plans=plannedDay(state,date),tasks=new Map(state.todos.map(t=>[t.id,t]));
 const moves=new Map(),fixed=[],queue=state.taskPlan?.queue||[];
 for(const b of plans){
  if(b.locked||b.done||b.start<=minute||(projectId&&b.projectId!==projectId)){fixed.push(b);continue;}
  if(!moves.has(b.taskId))moves.set(b.taskId,[]);
  moves.get(b.taskId).push(b);
 }
 const pending=pendingDay(state,date).filter(t=>!projectId||t.projectId===projectId);
 const ids=new Set([...moves.keys(),...pending.map(t=>t.id)]);
 const order=[...new Set([...queue,...ids])].filter(id=>ids.has(id));
 const held=new Set();
 // If a task no longer fits, reserve its original slots before retrying. No
 // earlier proposal can consume a fallback position in the committed result.
 for(;;){
  let free=slots.map(([a,b])=>[Math.max(Math.ceil(minute/5)*5,a/60),b/60]).filter(([a,b])=>a<b);
  const anchored=[...fixed,...[...held].flatMap(id=>moves.get(id))];
  const ends=new Map(),deadlines=new Map();
  for(const b of anchored){
   const span=occupiedSpan(b);free=reserve(free,span.start,span.end);ends.set(b.taskId,Math.max(ends.get(b.taskId)||0,b.end));
   for(const dep of tasks.get(b.taskId).dependencies||[])deadlines.set(dep,Math.min(deadlines.get(dep)??1440,b.start));
  }
  const waiting=new Set(order.filter(id=>!held.has(id))),items=[],remaining=[];
  let retry=false;
  while(waiting.size){
   const ready=id=>(tasks.get(id).dependencies||[]).every(dep=>tasks.get(dep)?.done||!waiting.has(dep));
   const id=[...waiting].find(ready);
   if(!id){
    for(const blocked of waiting){if(moves.has(blocked)){held.add(blocked);retry=true;}else remaining.push(blocked);}
    break;
   }
   waiting.delete(id);
   const t=tasks.get(id),original=moves.get(id),before=deadlines.get(id)??1440;
   let after=0;
   for(const dep of t.dependencies||[]){
    const prior=tasks.get(dep);if(prior?.done)continue;
    const blocks=prior?.timeBlocks||[];
    if(blocks.some(b=>b.date>date)||(!ends.has(dep)&&!blocks.some(b=>b.date<date)))after=Infinity;
    after=Math.max(after,ends.get(dep)||0);
   }
   let freeForTask=free;const changes=[];
   for(const b of original||[null]){
    const lead=b?.bufferBefore||0,tail=b?.bufferAfter||0;
    const length=b?b.end-b.start+lead+tail:t.estimateMinutes||30;
    const pieces=fit(freeForTask,length,Math.max(0,after-lead),Math.min(1440,before+tail),!b);
    if(!pieces){freeForTask=null;break;}
    for(const [from,to] of pieces){
     const start=from+lead,end=to-tail;
     changes.push({taskId:id,id:b?.id||null,previous:b?.start??null,start,end});
     freeForTask=reserve(freeForTask,from,to);after=end;
    }
   }
   if(!freeForTask){
    if(original){held.add(id);retry=true;break;}
    remaining.push(id);continue;
   }
   free=freeForTask;ends.set(id,Math.max(ends.get(id)||0,after));
   items.push(...changes.filter(c=>c.start!==c.previous));
  }
  if(retry)continue;
  const signature=JSON.stringify([date,projectId,slots,queue,plans.map(b=>[b.taskId,b.id,b.start,b.end,b.locked,b.note,b.done,b.projectId,b.bufferBefore,b.bufferAfter,b.alternative]),items,remaining]);
  return {items,remaining,signature};
 }
}

export function commitDayReplan(state,p,slots,now){
 const plan=previewDayReplan(state,p.date,slots,now,p.projectId);
 if(!plan.items.length||!p.signature||plan.signature!==p.signature)return {ok:false,error:'日程已变化，请核对新预览再确认'};
 const trial={...state,todos:state.todos.map(t=>({...t,timeBlocks:[...(t.timeBlocks||[])]}))};
 const tasks=new Map(trial.todos.map(t=>[t.id,t]));
 const updates=plan.items.map(c=>{
  const t=tasks.get(c.taskId),old=c.id?t.timeBlocks.find(b=>b.id===c.id):null;
  if(old)t.timeBlocks=t.timeBlocks.filter(b=>b!==old);
  const block={...old,id:old?.id||'schedule-'+globalThis.crypto.randomUUID(),date:p.date,start:c.start,end:c.end};
  return {taskId:t.id,block};
 });
 const result=changeSchedule(trial,'schedule-batch',{items:updates});
 if(result.ok)for(const t of state.todos)t.timeBlocks=tasks.get(t.id).timeBlocks;
 return result;
}
