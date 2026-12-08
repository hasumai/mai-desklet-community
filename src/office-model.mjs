export const PAGE_TITLES = { usage:['使用','统计'], ledger: ['收支','记账'], work: ['工作','倒计时'], focus: ['番茄','专注'], water: ['饮水','提醒'], todos: ['待办','清单'], music: ['音乐','空间'], ai: ['AI ','额度'], calendar: ['日历','视图'], files: ['临时','文件架'] };
import {meetingFields} from './meeting-inbox-model.mjs';
// Additive v2 metadata. Existing timer, ledger and task history remain authoritative.
import { normalizeTimeBlocks } from './agenda-model.mjs';
const clean = (v, n = 2000) => typeof v === 'string' ? v.trim().slice(0, n) : '';
export function taskSearchKey(text){
  return String(text??'').normalize('NFKC').trim().toLowerCase();
}

// Build labels before pagination so each copy of a task has the same context.
export function duplicateTaskPaths(state,tasks){
  const titles=new Map(),paths=new Map();
  for(const task of tasks){
    const title=taskSearchKey(task.text);
    if(!titles.has(title))titles.set(title,[]);
    titles.get(title).push(task);
  }
  const duplicates=Array.from(titles.values()).filter(group=>group.length>1);
  if(!duplicates.length)return paths;
  const projects=new Map(state.projects.map(p=>[p.id,p.name]));
  const parents=new Map(state.todos.map(t=>[t.id,t.text]));
  for(const group of duplicates){
    const byPath=new Map();
    for(const task of group){
      const path=[projects.get(task.projectId)||'独立待办',parents.get(task.parentId)].filter(Boolean).join(' › ');
      if(!byPath.has(path))byPath.set(path,[]);
      byPath.get(path).push(task.id);
    }
    for(const [path,ids] of byPath){
      ids.forEach((id,index)=>paths.set(id,ids.length===1?path:path+' · '+(index+1)+'/'+ids.length));
    }
  }
  return paths;
}

export const STAGES = ['准备', '进行', '交付'];
export const SHORTCUTS = ['todos','focus','files','projects','work','usage','water','calendar','music','ai','assistant'];
export const PRIMARY_REQUIRED = ['focus','work','water','files'];
export const DEFAULT_PRIMARY = ['todos',...PRIMARY_REQUIRED];
export function projectDetails(p={}){
 const date=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v?v:'';
 return {owner:clean(p.owner,120),requester:clean(p.requester,120),goal:clean(p.goal),acceptance:clean(p.acceptance),startDate:date(p.startDate),dueDate:date(p.dueDate)};
}
export function primaryPins(value,custom=false){
  const pins=Array.isArray(value)?[...new Set(value.filter(p=>SHORTCUTS.includes(p)))].slice(0,DEFAULT_PRIMARY.length):[];
  if(custom)return pins;
  if(pins.length===DEFAULT_PRIMARY.length&&PRIMARY_REQUIRED.every(p=>pins.includes(p)))return pins;
  // Preserve beta.11/12 ordering and the chosen optional shortcut; add the shelf.
  if(pins.length===4&&['focus','work','water'].every(p=>pins.includes(p))&&!pins.includes('files'))return [...pins,'files'];
  return [pins.find(p=>!PRIMARY_REQUIRED.includes(p))||'todos',...PRIMARY_REQUIRED];
}
export function sourceRegion(value){
 if(!Array.isArray(value)||value.length!==4||!value.every(n=>Number.isFinite(n)&&n>=0&&n<=1))return {};
 const [x,y,w,h]=value;
 return w>0&&h>0&&x+w<=1.00001&&y+h<=1.00001?{sourceRegion:[x,y,w,h]}:{};
}
export function taskDetails(t = {}) {
  const readingRegions=Object.fromEntries((Array.isArray(t.attachments)?t.attachments:[]).slice(0,30).filter(id=>/^[a-f0-9-]{36}$/.test(id)&&sourceRegion(t.readingRegions?.[id]).sourceRegion).map(id=>[id,sourceRegion(t.readingRegions[id]).sourceRegion]));
  return {...(Object.keys(readingRegions).length?{readingRegions}:{}),...sourceRegion(t.sourceRegion),...(clean(t.sourceQuote,500)?{sourceQuote:clean(t.sourceQuote,500)}:{}),...(/^[a-f0-9-]{36}$/.test(t.sourceAttachmentId)?{sourceAttachmentId:t.sourceAttachmentId}:{}),...meetingFields(t),...(Number.isInteger(t.estimateMinutes)&&t.estimateMinutes>=5&&t.estimateMinutes<=480?{estimateMinutes:t.estimateMinutes}:{}),
    ...(/^([01]\d|2[0-3]):[0-5]\d$/.test(t.dueTime||'')?{dueTime:t.dueTime}:{}),...(clean(t.sourceImageId,100)?{sourceImageId:clean(t.sourceImageId,100)}:{}),parentId:clean(t.parentId,100),position:t.position&&Number.isFinite(t.position.x)&&Number.isFinite(t.position.y)?{x:Math.max(0,Math.min(10000,t.position.x)),y:Math.max(0,Math.min(10000,t.position.y))}:null,projectId:clean(t.projectId,100),stage:STAGES.includes(t.stage)?t.stage:STAGES[0],
    timeBlocks:normalizeTimeBlocks(t.timeBlocks),
    dependencies:Array.isArray(t.dependencies)?[...new Set(t.dependencies.filter(x=>typeof x==='string'))]:[],
    attachments:Array.isArray(t.attachments)?[...new Set(t.attachments.filter(x=>/^[a-f0-9-]{36}$/.test(x)))].slice(0,30):[],
    requester:clean(t.requester,120),definition:clean(t.definition),meetingAt:/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(t.meetingAt||'')?t.meetingAt:'',
    background:clean(t.background),notes:clean(t.notes),acceptance:clean(t.acceptance)};
}
export function hasCycle(todos, id, deps) {
  const graph = new Map(todos.map(t=>[t.id,t.id===id?deps:t.dependencies||[]]));
  const stack=[...deps],visited=new Set();
  while(stack.length){const key=stack.pop();if(key===id)return true;if(visited.has(key))continue;visited.add(key);for(const next of graph.get(key)||[])stack.push(next);}
  return false;
}
export function taskIndex(todos){
 const byId=new Map(todos.map(t=>[t.id,t])),children=new Map();for(const t of todos){const key=t.parentId||'';if(!children.has(key))children.set(key,[]);children.get(key).push(t);}return {byId,children};
}
export function descendantIds(todos,id){
 const {children}=taskIndex(todos),found=new Set(),queue=[id];while(queue.length){for(const t of children.get(queue.pop())||[])if(!found.has(t.id)){found.add(t.id);queue.push(t.id);}}return found;
}
export function projectTree(todos,projectId){
 const tasks=todos.filter(t=>t.projectId===projectId),{byId,children}=taskIndex(tasks),rows=[],seen=new Set();
 const walk=start=>{const stack=[{task:start,depth:0}];while(stack.length){const row=stack.pop();if(seen.has(row.task.id))continue;seen.add(row.task.id);rows.push(row);const kids=children.get(row.task.id)||[];for(let i=kids.length-1;i>=0;i--)stack.push({task:kids[i],depth:row.depth+1});}};
 for(const t of tasks)if(!t.parentId||!byId.has(t.parentId))walk(t);for(const t of tasks)if(!seen.has(t.id))walk(t);return rows;
}
// Iterative DFS removes only back edges, without recursion or per-task graph rebuilds.
function acyclic(graph){
 const color=new Map(),result=new Map();for(const id of graph.keys()){if(color.has(id))continue;const stack=[{id,index:0}];color.set(id,1);result.set(id,[]);
  while(stack.length){const f=stack.at(-1),edges=graph.get(f.id)||[];if(f.index===edges.length){color.set(f.id,2);stack.pop();continue;}const to=edges[f.index++];if(color.get(to)===1)continue;result.get(f.id).push(to);if(!color.has(to)){color.set(to,1);result.set(to,[]);stack.push({id:to,index:0});}}
 }return result;
}
export function normalizeOffice(state, raw = {}) {
  const ids=new Set();
  state.projects=(Array.isArray(raw.projects)?raw.projects:[]).filter(p=>p&&clean(p.id,100)&&clean(p.name,80)&&!ids.has(p.id)&&ids.add(p.id))
    .map(p=>({id:clean(p.id,100),name:clean(p.name,80),background:clean(p.background),...projectDetails(p),archived:p.archived===true,view:['tree','canvas','board'].includes(p.view)?p.view:'tree'}));
  const details=new Map((Array.isArray(raw.todos)?raw.todos:[]).filter(t=>t&&typeof t.id==='string').map(t=>[t.id,t]));
  const projects=new Set(state.projects.map(p=>p.id)),byId=new Map(state.todos.map(t=>[t.id,t]));
  for(const t of state.todos){Object.assign(t,taskDetails(details.get(t.id)));if(!projects.has(t.projectId))t.projectId='';}
  const same=(t,id)=>id!==t.id&&t.projectId&&byId.get(id)?.projectId===t.projectId;
  const deps=acyclic(new Map(state.todos.map(t=>[t.id,t.dependencies.filter(id=>same(t,id))]))),parents=acyclic(new Map(state.todos.map(t=>[t.id,t.parentId&&t.id!==t.parentId&&byId.get(t.parentId)?.projectId===t.projectId?[t.parentId]:[]])));
  for(const t of state.todos){t.dependencies=deps.get(t.id);t.parentId=parents.get(t.id)[0]||'';}
  const o=raw.office||{},pins=primaryPins(o.pins,o.navigationVersion===2);
  state.office={pins,...(o.resumeSubview===false?{resumeSubview:false}:{}),...(o.navigationVersion===2?{navigationVersion:2}:{}),aiEnabled:o.aiEnabled===true,quietUntil:Number.isFinite(o.quietUntil)?Math.min(o.quietUntil,Date.now()+86400000):0};
  return state;
}
export function editOfficeTask(state, id, patch) {
  const t=state.todos.find(t=>t.id===id);if(!t)return {ok:false,error:'任务已不存在'};
  const next=taskDetails({...t,...patch,waitHistory:t.waitHistory,noteSources:t.noteSources});
  if(next.projectId&&!state.projects.some(p=>p.id===next.projectId))return {ok:false,error:'请选择有效项目'};
  if(next.dependencies.some(id=>!next.projectId||!state.todos.some(x=>x.id===id&&x.projectId===next.projectId)))return {ok:false,error:'前置任务需要属于同一项目'};
  if(t.projectId!==next.projectId&&state.todos.some(x=>x.dependencies?.includes(t.id)))return {ok:false,error:'请先解除其他任务对它的依赖'};
  if(hasCycle(state.todos,id,next.dependencies))return {ok:false,error:'这条关联会形成循环'};
  if(next.parentId&&!state.todos.some(x=>x.id===next.parentId&&x.projectId===next.projectId))return {ok:false,error:'父任务需要属于同一项目'};
  if(next.parentId===id||descendantIds(state.todos,id).has(next.parentId))return {ok:false,error:'不能将任务移入自己或自己的子任务'};
  if(t.projectId!==next.projectId&&state.todos.some(x=>x.parentId===id))return {ok:false,error:'请先移出子任务，再切换项目'};
  const text=patch.text===undefined?t.text:clean(patch.text,140);if(!text)return {ok:false,error:'请填写任务名称'};
  for(const field of ['sourceImageId','sourceRegion','sourceQuote','sourceAttachmentId','readingRegions'])if(!Object.hasOwn(next,field))delete t[field];
  if(!next.contact)delete t.contact;
  if(!next.estimateMinutes)delete t.estimateMinutes;if(!next.dueTime)delete t.dueTime;
  Object.assign(t,next,{text});return {ok:true,todo:t};
}
export function projectProgress(state,id,now=Date.now()){
 const project=state.projects.find(p=>p.id===id),tasks=state.todos.filter(t=>t.projectId===id),byId=new Map(tasks.map(t=>[t.id,t])),today=new Date(now+28800000).toISOString().slice(0,10),pending=tasks.filter(t=>!t.done);
 const blocked=pending.map(task=>({task,waiting:(task.dependencies||[]).filter(id=>!byId.get(id)?.done).map(id=>byId.get(id)?.text||'缺失的前置任务')})).filter(r=>r.waiting.length);
 const meetings=pending.filter(t=>t.meetingAt&&Date.parse(t.meetingAt+'+08:00')>=now&&Date.parse(t.meetingAt+'+08:00')<=now+7*86400000).sort((a,b)=>a.meetingAt.localeCompare(b.meetingAt));
 const records=(state.focusRecords||[]).filter(r=>byId.has(r.taskId)),focusMs=records.reduce((n,r)=>n+(Number.isFinite(r.elapsedMs)?Math.max(0,r.elapsedMs):0),0);
 return {project,tasks,today,total:tasks.length,done:tasks.length-pending.length,overdue:pending.filter(t=>t.dueDate&&t.dueDate<today),undated:pending.filter(t=>!t.dueDate),blocked,meetings,focusMinutes:Math.floor(focusMs/60000),focusRecords:records.length};
}
export function projectReport(state,id,now=Date.now()) {
 const r=projectProgress(state,id,now),p=r.project;if(!p)return '项目已不存在';
 const sections=(title,rows)=>[`${title}（${rows.length}）`,...rows.slice(0,20),...(rows.length>20?[`另有 ${rows.length-20} 项，可在项目中查看`]:[])];
 return [p.name,`截至 ${r.today} · 已完成 ${r.done} / ${r.total}`,p.owner&&`负责人：${p.owner}`,p.requester&&`需求方：${p.requester}`,(p.startDate||p.dueDate)&&`计划：${p.startDate||'未定'} → ${p.dueDate||'未定'}`,p.goal&&`目标：${p.goal}`,p.acceptance&&`验收：${p.acceptance}`,p.background&&`背景：${p.background}`,
  `已保存专注：${r.focusMinutes} 分钟（${r.focusRecords} 次记录，不代表实际总工时）`,
  ...sections('逾期未完成',r.overdue.map(t=>`○ ${t.text} · ${t.dueDate}`)),...sections('等待前置',r.blocked.map(({task,waiting})=>`○ ${task.text} ← ${waiting.slice(0,3).join('、')}${waiting.length>3?`等 ${waiting.length} 项`:''}`)),
  ...sections('未来七天会议',r.meetings.map(t=>`${t.meetingAt.replace('T',' ')} · ${t.text}${t.requester?' · '+t.requester:''}`)),`待排期：${r.undated.length} 项`,
  ...STAGES.flatMap(stage=>sections(stage,r.tasks.filter(t=>t.stage===stage).map(t=>`${t.done?'✓':'○'} ${t.text}${t.dueDate?' · '+t.dueDate:''}`)))].filter(x=>x!==false&&x!==undefined&&x!=='').join('\n');
}
