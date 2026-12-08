import {plannedDay, validTimeBlock, normalizeTimeBlocks, dependencyWarning} from './agenda-model.mjs';
import {availableGaps, overlaps} from './agenda-availability.mjs';

const key=b=>JSON.stringify([b.taskId,b.id]);
const same=(a,b)=>a.id===b.id&&a.taskId===b.taskId;
const fail=error=>({ok:false,error,updates:[],conflicts:[],affected:[]});
const range=b=>({taskId:b.taskId,id:b.id,start:b.start,end:b.end});

// The preview and the commit calculate from the same source. No state changes
// until all selected blocks have a valid destination and the preview still matches.
export function previewAdjustment(state,p,slots){
 const plans=plannedDay(state,p.date),tasks=new Map(state.todos.map(t=>[t.id,t]));
 const updates=[],affected=[],moved=new Set(),conflicts=[];
 if(p.mode==='insert'){
  const task=tasks.get(p.taskId);
  if(!task||task.done||!validTimeBlock(p.block)||p.block.date!==p.date)return fail('要插入的安排已变化');
  const existing=task.timeBlocks?.find(b=>b.id===p.block.id);
  if(existing?.locked)return fail('请先解除固定');
  const inserted={...existing,...p.block,taskId:task.id,title:task.text};
  const rest=plans.filter(b=>!same(b,inserted));
  affected.push(...rest.filter(b=>overlaps(b,inserted)));
  updates.push(inserted);
  const ids=new Set(p.move||[]);
  const relocate=affected.filter(b=>ids.has(key(b)));
  if(relocate.length!==ids.size||relocate.some(b=>b.locked||b.done))return fail('选中的安排已变化');
  const busy=[inserted,...rest.filter(b=>!ids.has(key(b)))];
  for(const b of relocate){
   const lead=b.bufferBefore||0,tail=b.bufferAfter||0,length=b.end-b.start;
   const gaps=availableGaps(slots,busy,lead+length+tail,inserted.end+(inserted.bufferAfter||0));
   const gap=gaps.find(([a])=>!dependencyWarning(tasks.get(b.taskId),tasks,p.date,a+lead));
   if(!gap)return {...fail('当天没有足够空档挪开所选安排'),affected};
   const start=gap[0]+lead,movedBlock={...b,start,end:start+length};
   updates.push(movedBlock);busy.push(movedBlock);
  }
 }else if(p.mode==='shift'){
  if(!p.first||!p.last||!Number.isInteger(p.delta)||!p.delta||Math.abs(p.delta)>1440)return fail('请选择连续范围与移动分钟数');
  const visible=plans.filter(b=>!p.projectId||b.projectId===p.projectId);
  const first=visible.findIndex(b=>key(b)===p.first),last=visible.findIndex(b=>key(b)===p.last);
  if(first<0||last<first)return fail('结束时段应在起始时段之后');
  for(const b of visible.slice(first,last+1)){
   if(b.locked||b.done)return fail('所选范围包含固定或已完成时段');
   const next={...b,start:b.start+p.delta,end:b.end+p.delta};
   if(!validTimeBlock(next))return fail('移动超出当天范围');
   updates.push(next);
  }
 }else return fail('请选择调整方式');
 updates.forEach(b=>moved.add(key(b)));
 const final=[...plans.filter(b=>!moved.has(key(b))),...updates];
 for(const b of updates){
  for(const other of final){
   if(same(b,other)||!overlaps(b,other))continue;
   if(conflicts.some(pair=>same(pair[0],other)&&same(pair[1],b)))continue;
   conflicts.push([b,other]);
  }
 }
 const trial=new Map([...tasks].map(([id,t])=>[id,{...t,timeBlocks:[...(t.timeBlocks||[])]}]));
 for(const b of updates){
  const t=trial.get(b.taskId);
  t.timeBlocks=t.timeBlocks.filter(old=>old.id!==b.id);
  t.timeBlocks.push(b);
 }
 for(const b of final){
  if(!moved.has(key(b))&&!(tasks.get(b.taskId).dependencies||[]).some(id=>updates.some(u=>u.taskId===id)))continue;
  if(dependencyWarning(trial.get(b.taskId),trial,p.date,b.start))return {...fail('调整后无法满足前置任务'),affected};
 }
 const signature=JSON.stringify([slots,plans.map(b=>[key(b),b.date,b.start,b.end,b.locked,b.bufferBefore,b.bufferAfter,b.alternative,b.note,b.done]),updates.map(range),conflicts.map(pair=>pair.map(range))]);
 return {ok:true,updates,affected,conflicts,signature};
}
export const blockKey=key;
export function commitAdjustment(state,p,slots){
 const result=previewAdjustment(state,p,slots);
 if(!result.ok)return result;
 if(!p.signature||p.signature!==result.signature)return fail('安排已变化，请重新核对预览');
 for(const b of result.updates){
  const t=state.todos.find(t=>t.id===b.taskId);
  t.timeBlocks=[...(t.timeBlocks||[]).filter(old=>old.id!==b.id),...normalizeTimeBlocks([b])];
 }
 return {ok:true};
}

