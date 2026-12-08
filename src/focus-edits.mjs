// Actual work is always derived from measured segments, including after corrections.
const M=60000;
const fail=error=>({ok:false,error});
const sum=segments=>segments.reduce((n,s)=>n+(s.endedAt==null?0:s.endedAt-s.startedAt),0);
const find=(s,id)=>s.activeFocus?.id===id?s.activeFocus:s.focusRecords.find(r=>r.id===id);
const stamp=()=>globalThis.crypto.randomUUID();
const validTime=t=>Number.isSafeInteger(t)&&t>=0;
export const countsFocusRound=r=>r.source!=='manual'&&!r.splitFrom;
export function lastFocusRound(state){return state.focusRecords.findLast(countsFocusRound);}
const taskFor=(s,id)=>id==null||id===''?null:s.todos.find(t=>t.id===id);
const identity=r=>({taskId:r.taskId,taskTitle:r.taskTitle,...r.planSlot&&{planSlot:{...r.planSlot}}});
function setTask(s,r,identity){
 delete r.planSlot;Object.assign(r,identity);
 if(r===s.activeFocus)s.focusTaskId=r.taskId;
}
const taskIdentity=t=>({taskId:t?.id??null,taskTitle:t?.text??null});
export function restoreFocusFields(raw,r){
 if(raw.source==='manual')r.source='manual';
 if(typeof raw.splitFrom==='string'&&raw.splitFrom)r.splitFrom=raw.splitFrom.slice(0,100);
 if(Array.isArray(raw.idleRanges)){
  const ranges=raw.idleRanges.filter(x=>x&&validTime(x.startedAt)&&validTime(x.endedAt)&&x.endedAt>x.startedAt&&x.startedAt>=r.startedAt&&x.endedAt<=(r.endedAt??Infinity));
  if(ranges.length)r.idleRanges=ranges.map(({startedAt,endedAt})=>({startedAt,endedAt}));
 }
 if(raw.reassignment&&typeof raw.reassignment.token==='string'&&raw.reassignment.token.length<=100){
  const a=raw.reassignment;
  r.reassignment={token:a.token,taskId:typeof a.taskId==='string'?a.taskId.slice(0,100):null,taskTitle:typeof a.taskTitle==='string'?a.taskTitle.slice(0,140):null};
  if(a.planSlot?.id&&typeof a.planSlot.date==='string'&&Number.isInteger(a.planSlot.start)&&Number.isInteger(a.planSlot.end)&&a.planSlot.start>=0&&a.planSlot.end<=1440&&a.planSlot.start<a.planSlot.end)r.reassignment.planSlot={id:a.planSlot.id,date:a.planSlot.date,start:a.planSlot.start,end:a.planSlot.end};
 }
}
function clip(segments,start,end){
 return segments.map(s=>({startedAt:Math.max(start,s.startedAt),endedAt:Math.min(end,s.endedAt??end)})).filter(s=>s.endedAt>s.startedAt);
}
export function manualOverlapMs(state,start,end,now=Date.now()){
 const spans=[];
 for(const r of [...state.focusRecords,...state.activeFocus?[state.activeFocus]:[]]){
  if(r.source==='manual')continue;
  spans.push(...clip(r.segments,start,Math.min(end,now,r.endedAt??state.focus.endAt??now)));
 }
 spans.sort((a,b)=>a.startedAt-b.startedAt);
 let total=0,right=-Infinity;
 for(const p of spans){total+=Math.max(0,p.endedAt-Math.max(right,p.startedAt));right=Math.max(right,p.endedAt);}
 return total;
}
export function medianFocusMinutes(state,taskId){
 const t=state.todos.find(x=>x.id===taskId);if(!t)return null;
 const same=new Set(state.todos.filter(x=>t.templateId?x.templateId===t.templateId:x.text===t.text).map(x=>x.id));
 const samples=state.focusRecords.filter(r=>r.status==='completed'&&r.elapsedMs>0&&(same.has(r.taskId)||!t.templateId&&r.taskTitle===t.text)).map(r=>r.elapsedMs).sort((a,b)=>a-b);
 if(!samples.length)return null;
 const middle=Math.floor(samples.length/2);
 return {minutes:Math.max(1,Math.round((samples[middle]+samples[Math.floor((samples.length-1)/2)])/2/M)),count:samples.length};
}
export function weekFocusVariance(state,start,end){
 const rows=new Map(),stamps=new Set();
 function row(id,title){if(!rows.has(id))rows.set(id,{id,title,plannedMs:0,actualMs:0,parts:[],plans:[]});return rows.get(id);}
 function plan(id,title,b){
  if(!b||!id)return;
  const day=new Date(b.date+'T00:00:00').getTime(),key=id+'|'+b.id;
  if(!(day>=start&&day<end)||stamps.has(key))return;
  stamps.add(key);const item=row(id,title);item.plannedMs+=(b.end-b.start)*M;item.plans.push({date:b.date,start:b.start,end:b.end});
 }
 for(const t of state.todos)for(const b of t.timeBlocks||[])plan(t.id,t.text,b);
 for(const r of state.focusRecords){
  if(!r.taskId)continue;
  plan(r.taskId,r.taskTitle,r.planSlot);
  for(const p of clip(r.segments,start,end)){
   const item=row(r.taskId,r.taskTitle);item.actualMs+=p.endedAt-p.startedAt;item.parts.push({...p,id:r.id,source:r.source||'timer'});
  }
 }
 return [...rows.values()].filter(r=>r.plannedMs>0).map(r=>({...r,delta:r.actualMs-r.plannedMs})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||String(a.title).localeCompare(String(b.title)));
}
// Track system input only while a measured segment is open. The first return sample
// closes the idle interval at the latest OS input timestamp.
export function idleObserver(){
 let tracked=null;
 return (id,seconds,now)=>{
  if(!Number.isFinite(seconds)||seconds<0){tracked=null;return null;}
  const input=now-seconds*1000;
  let result=null;
  if(tracked&&(input>tracked.lastInput+1500||id&&id!==tracked.id)){
   if(input>tracked.lastInput+1500)result={id:tracked.id,startedAt:tracked.lastInput,endedAt:Math.min(now,input)};
   tracked=null;
  }
  if(id&&seconds>=300&&!tracked)tracked={id,lastInput:input};
  return result;
 };
}
export function focusEdit(state,action,p={},now=Date.now()){
 const r=find(state,p.id),t=taskFor(state,p.taskId);
 if(action==='fx-manual'){
  if(!validTime(p.start)||!validTime(p.end)||p.end<=p.start||p.end>now)return fail('请选择已过去的有效时段');
  if(p.taskId&&!t)return fail('关联任务已变化');
  const overlap=manualOverlapMs(state,p.start,p.end,now);
  if(overlap!==p.overlap)return fail('重叠时段已变化，请重新确认');
  if(state.focusRecords.some(x=>x.source==='manual'&&x.taskId===(t?.id??null)&&x.startedAt===p.start&&x.endedAt===p.end))return fail('这段手工记录已存在');
  const session={id:'manual-'+stamp(),...taskIdentity(t),startedAt:p.start,endedAt:p.end,source:'manual',status:'completed',reason:'completed',timing:'up',partial:false,plannedMs:0,elapsedMs:p.end-p.start,segments:[{startedAt:p.start,endedAt:p.end}]};
  state.focusRecords.push(session);return {ok:true,id:session.id};
 }
 if(!r)return fail('本轮记录已变化');
 if(action==='fx-pause-note'){
  const pause=r.pauses?.at(-1);
  if(r!==state.activeFocus||r.status!=='paused'||pause?.startedAt!==p.pause||pause.endedAt!==null)return fail('暂停已经结束');
  if(typeof p.note!=='string'||p.note.length>120)return fail('恢复提示最多120字');
  pause.note=p.note.trim();return {ok:true};
 }
 if(action==='fx-idle-detected'){
  if(!validTime(p.startedAt)||!validTime(p.endedAt)||p.endedAt>now||p.endedAt-p.startedAt<5*M)return fail('空闲区间无效');
  const spans=clip(r.segments,p.startedAt,Math.min(p.endedAt,r.endedAt??state.focus.endAt??now));
  if(!spans.length)return fail('此区间没有计时');
  const pending=(r.idleRanges??=[]);
  for(const span of spans)if(!pending.some(x=>x.startedAt===span.startedAt&&x.endedAt===span.endedAt))pending.push(span);
  return {ok:true};
 }
 if(action==='fx-idle-review'){
  const i=r.idleRanges?.findIndex(x=>x.startedAt===p.start&&x.endedAt===p.end);
  if(i==null||i<0)return fail('空闲时段已处理');
  if(p.remove===true){
   r.segments=r.segments.flatMap(seg=>{
    const a=seg.startedAt,b=seg.endedAt??Infinity;
    if(a>=p.end||b<=p.start)return [seg];
    return [...a<p.start?[{startedAt:a,endedAt:p.start}]:[],...b>p.end?[{startedAt:p.end,endedAt:seg.endedAt}]:[]];
   });
   r.elapsedMs=sum(r.segments);
  }
  r.idleRanges.splice(i,1);return {ok:true};
 }
 if(action==='fx-reassign'){
  if((r.taskId??null)!==(p.expected??null)||p.taskId&&!t)return fail('归属已变化，请刷新');
  if((r.taskId??null)===(t?.id??null))return fail('请选择其他归属');
  r.reassignment={...identity(r),token:stamp()};setTask(state,r,taskIdentity(t));return {ok:true,token:r.reassignment.token};
 }
 if(action==='fx-undo'){
  if(!r.reassignment||r.reassignment.token!==p.token)return fail('这次改派已失效');
  const {token,...old}=r.reassignment;delete r.reassignment;setTask(state,r,old);return {ok:true};
 }
 if(action==='fx-split'){
  if(r===state.activeFocus||r.idleRanges?.length||!validTime(p.at)||p.at<=r.startedAt||p.at>=r.endedAt||p.taskId&&!t)return fail('请先处理空闲提醒，再选择有效切分时刻和任务');
  if(state.focus.returnTo?.recordId===r.id)return fail('请先接回挂起的专注');
  const first=clip(r.segments,r.startedAt,p.at),second=clip(r.segments,p.at,r.endedAt);
  if(!first.length||!second.length)return fail('切分两侧都需要有实际用时');
  const right={...r,id:'part-'+stamp(),splitFrom:r.splitFrom||r.id,startedAt:p.at,segments:second,elapsedMs:sum(second)};
  delete right.reflection;delete right.reassignment;delete r.reassignment;
  if((r.taskId??null)!==(t?.id??null))setTask(state,right,taskIdentity(t));
  if(r.pauses){const cut=(a,b)=>r.pauses.map(q=>({...q,startedAt:Math.max(q.startedAt,a),endedAt:Math.min(q.endedAt,b)})).filter(q=>q.endedAt>q.startedAt);right.pauses=cut(p.at,r.endedAt);r.pauses=cut(r.startedAt,p.at);}
  const total=sum(first)+sum(second);right.plannedMs=Math.round(r.plannedMs*sum(second)/total);r.plannedMs-=right.plannedMs;
  r.endedAt=p.at;r.segments=first;r.elapsedMs=sum(first);
  state.focusRecords.splice(state.focusRecords.indexOf(r)+1,0,right);return {ok:true,id:right.id};
 }
 if(action==='fx-extend'){
  if(state.activeFocus||state.focus.running||state.focus.mode!=='focus'||state.focus.remainingMs!==0||r!==lastFocusRound(state)||r.status!=='completed'||r.reason!=='completed'||r.timing==='up'||!Number.isInteger(p.minutes)||p.minutes<1||p.minutes>60||state.focusRecords.some(x=>x.splitFrom===r.id))return fail('当前无法延长这轮计时');
  const ms=p.minutes*M;
  state.focusRecords.splice(state.focusRecords.indexOf(r),1);state.activeFocus=r;
  state.focusTaskId=r.taskId;r.segments.push({startedAt:now,endedAt:null});r.endedAt=null;r.status='running';r.reason=null;r.extended=true;r.plannedMs+=ms;
  Object.assign(state.focus,{timing:'down',remainingMs:ms,remaining:ms/1000,endAt:now+ms,running:true,sessions:Math.max(0,state.focus.sessions-1)});return {ok:true};
 }
 return fail('不支持的记录操作');
}
