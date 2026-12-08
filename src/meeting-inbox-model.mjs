import {isValidDateKey} from './recurrence.mjs';
import {descendantIds,hasCycle,taskSearchKey} from './office-model.mjs';

const fail=error=>({ok:false,error});
export function meetingFields(t){
 const log=(Array.isArray(t.waitHistory)?t.waitHistory:[]).filter(row=>row&&isValidDateKey(row.start)&&isValidDateKey(row.review)&&(!row.end||isValidDateKey(row.end))).map(({start,review,end})=>({start,review,end:end||''}));
 const sources=(Array.isArray(t.noteSources)?t.noteSources:[]).filter(row=>row&&typeof row.id==='string'&&typeof row.notes==='string').map(r=>({id:r.id,title:String(r.title||'').slice(0,140),notes:r.notes.slice(0,2000),date:String(r.date||'').slice(0,10)}));
 return {...(t.contact?{contact:String(t.contact).trim().slice(0,120)}:{}),...(log.length?{waitHistory:log}:{}),...(sources.length?{noteSources:sources}:{})};
}
export function activeWait(task){const last=task?.waitHistory?.at(-1);return last&&!last.end?last:null;}
export function meetingConfirmation(tasks){
 return tasks.map(t=>[t.text,t.contact||'待定',t.meetingAt?.replace('T',' ')||[t.dueDate,t.dueTime].filter(Boolean).join(' ')||'时间待定'].join(' · ')).join('\n');
}
export function reuseMeetingTask(t){
 return {text:'',dueDate:'',projectId:t.projectId||'',contact:t.contact||'',requester:t.requester||'',stage:t.stage,definition:t.definition||'',acceptance:t.acceptance||'',dependencies:[],attachments:[]};
}
function mergeTasks(s,keep,other,date){
 if(!keep||!other||keep.id===other.id||taskSearchKey(keep.text)!==taskSearchKey(other.text))return fail('请选择两个同名任务');
 if(keep.projectId!==other.projectId||keep.parentId!==other.parentId||keep.done!==other.done)return fail('请先统一两项的项目、父任务与完成状态');
 if(keep.templateId||other.templateId||s.dailyTemplates?.some(t=>[keep.id,other.id].includes(t.adopted?.id)))return fail('周期实例保留独立的生成记录');
 if(activeWait(keep)&&activeWait(other))return fail('请先结束其中一条等待记录');
 const deps=[...new Set([...(keep.dependencies||[]),...(other.dependencies||[])])].filter(id=>id!==keep.id&&id!==other.id);
 const remap=id=>id===other.id?keep.id:id;
 const graph=s.todos.filter(t=>t!==other).map(t=>({...t,dependencies:t===keep?deps:[...new Set((t.dependencies||[]).map(remap))]}));
 if(hasCycle(graph,keep.id,deps)||descendantIds(s.todos,keep.id).has(other.id))return fail('合并会形成任务循环');
 const attachments=[...new Set([...(keep.attachments||[]),...(other.attachments||[])])];
 if(attachments.length>30)return fail('合并后附件超过 30 个，请先整理');
 const blocks=[...(keep.timeBlocks||[]),...(other.timeBlocks||[])];
 if(new Set(blocks.map(b=>b.id)).size!==blocks.length)return fail('两个任务有同编号时段，请先调整安排');
 const sources=[...(keep.noteSources||[]),...(other.noteSources||[])];
 for(const t of [keep,other])if(t.notes&&!sources.some(r=>r.id===t.id&&r.notes===t.notes))sources.push({id:t.id,title:t.text,date:t.dueDate||date,notes:t.notes});
 const log=[...(keep.waitHistory||[]),...(other.waitHistory||[])].sort((a,b)=>Number(!a.end)-Number(!b.end)||a.start.localeCompare(b.start));
 Object.assign(keep,{attachments,timeBlocks:blocks,noteSources:sources,dependencies:deps,waitHistory:log});
 for(const t of s.todos){if(t.parentId===other.id)t.parentId=keep.id;if(t!==keep&&t.dependencies)t.dependencies=[...new Set(t.dependencies.map(remap))];}
 for(const record of [...s.focusRecords,...s.taskCompletions,s.activeFocus,...(s.deliveryReceipts||[])])if(record?.taskId===other.id)record.taskId=keep.id;
 // Keep active navigation attached to the surviving task. Sent handoff copies are historical.
 if(s.workWrap){
  for(const note of s.workWrap.notes||[])note.id=remap(note.id);
  for(const link of s.workWrap.links||[]){link.source=remap(link.source);link.target=remap(link.target);}
  s.workWrap.links=(s.workWrap.links||[]).filter(link=>link.source!==link.target);
  if(s.workWrap.resume)s.workWrap.resume.taskId=remap(s.workWrap.resume.taskId);
 }
 s.focusTaskId=remap(s.focusTaskId);
 if(s.focus.returnTo){s.focus.returnTo.insertId=remap(s.focus.returnTo.insertId);}
 if(s.taskRelay?.pin?.id===other.id)s.taskRelay.pin.id=keep.id;
 if(s.taskRelay?.pause?.task===other.id)s.taskRelay.pause.task=keep.id;
 s.taskPlan.queue=[...new Set(s.taskPlan.queue.map(remap))];
 const hasPlace=s.taskPlan.placements.some(p=>p.taskId===keep.id);
 s.taskPlan.placements=s.taskPlan.placements.filter(p=>!hasPlace||p.taskId!==other.id).map(p=>({...p,taskId:remap(p.taskId)}));
 s.todos=s.todos.filter(t=>t!==other);return {ok:true,id:keep.id};
}
export function meetingAction(s,action,p,today){
 const task=s.todos.find(t=>t.id===p.id);
 if(action==='meeting-assign'){
  if(!s.projects.some(x=>x.id===p.projectId&&!x.archived)||!Array.isArray(p.ids)||!p.ids.length)return fail('请选择任务与项目');
  const rows=[...new Set(p.ids)].map(id=>s.todos.find(t=>t.id===id));
  if(rows.some(t=>!t||t.projectId||t.done||t.parentId||t.dependencies?.length||s.todos.some(x=>x.parentId===t.id||x.dependencies?.includes(t.id))))return fail('所选任务归属或依赖已变化，请重新选择');
  for(const t of rows)t.projectId=p.projectId;
  return {ok:true};
 }
 if(action==='meeting-merge')return mergeTasks(s,task,s.todos.find(t=>t.id===p.other),today);
 if(!task||task.done)return fail('任务已完成或已移除');
 if(action==='meeting-wait'){
  if(activeWait(task)||!isValidDateKey(p.review)||p.review<today)return fail('请选择今天或之后的复查日期');
  (task.waitHistory??=[]).push({start:today,review:p.review,end:''});
  s.taskPlan.queue=s.taskPlan.queue.filter(id=>id!==task.id);
  return {ok:true};
 }
 if(action==='meeting-reply'){
  const wait=activeWait(task);if(!wait)return fail('这条任务没有待回复事项');
  wait.end=today;if(!s.taskPlan.queue.includes(task.id))s.taskPlan.queue.push(task.id);
  return {ok:true};
 }
 return fail('未知操作');
}
