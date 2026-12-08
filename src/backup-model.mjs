import {normalizeWrap} from './work-wrap-model.mjs';
import {cleanIgnoredSuggestions} from './recurrence.mjs';
import { normalizeState, salaryForMonth, beijingDate, validSalaryHistory, validDailyTemplate, isDailyOrigin, isValidDateKey, validWeeklySchedule, validWorkSlots } from './model.mjs';
import { validTimeBlocks } from './agenda-model.mjs';

export const BACKUP_SCOPES=Object.freeze(['tasks','settings','finance','history','attachments']);
export const ALL_SCOPES=Object.freeze(Object.fromEntries(BACKUP_SCOPES.map(k=>[k,true])));
const copy=value=>JSON.parse(JSON.stringify(value));
const fail=text=>{throw Error(text);};
export function backupScopes(value=ALL_SCOPES){
 if(!value||BACKUP_SCOPES.some(k=>typeof value[k]!=='boolean'))fail('请选择有效备份范围');
 const out=Object.fromEntries(BACKUP_SCOPES.map(k=>[k,value[k]]));out.attachments=out.tasks&&out.attachments;
 if(!BACKUP_SCOPES.slice(0,4).some(k=>out[k]))fail('请至少选择一类资料');return out;
}
function interactionPreferences(value){
 if(!value||!Array.isArray(value.favorites)||value.favorites.length>3||!value.favorites.every(k=>['hello','blink','breathe'].includes(k)))fail('互动偏好无效');
 return {favorites:[...new Set(value.favorites)]};
}
export function freezeSnapshot(raw,now=Date.now()){
 const s=copy(raw);if(s.focus?.running){const end=Math.min(now,s.focus.endAt??now);s.focus.remainingMs=Math.max(0,s.focus.endAt-now);s.focus.remaining=Math.ceil(s.focus.remainingMs/1000);s.focus.running=false;s.focus.endAt=null;
  if(s.activeFocus){s.activeFocus.status='paused';s.activeFocus.segments=(s.activeFocus.segments||[]).map(segment=>({...segment,endedAt:segment.endedAt??Math.max(segment.startedAt,end)}));s.activeFocus.elapsedMs=s.activeFocus.segments.reduce((sum,x)=>sum+Math.max(0,x.endedAt-x.startedAt),0);}}
 return s;
}
export function selectBackupState(raw,selection,now=Date.now()){
 const scopes=backupScopes(selection),s=freezeSnapshot(raw,now),out={version:2};
 if(scopes.tasks){out.todos=s.todos;out.dailyTemplates=s.dailyTemplates||[];out.ignoredRecurringSuggestions=s.ignoredRecurringSuggestions||[];out.projects=s.projects||[];out.taskPlan=s.taskPlan||{placements:[],queue:[]};if(!scopes.attachments)for(const t of out.todos){t.attachments=[];delete t.sourceAttachmentId;delete t.readingRegions;delete t.sourceQuote;delete t.sourceRegion;delete t.sourceImageId;}}
 if(scopes.settings){for(const k of ['settings','profile','setup','usage'])if(s[k]!==undefined)out[k]=s[k];out.office={pins:s.office?.pins||[],...(s.office?.navigationVersion===2?{navigationVersion:2}:{})};out.finance={schedules:s.finance?.schedules||{},...(s.finance?.weeklySchedule?{weeklySchedule:s.finance.weeklySchedule}:{})};}
 if(scopes.settings&&s.interactionPrefs)out.interactionPrefs=interactionPreferences(s.interactionPrefs);
 if(scopes.finance)out.finance={...out.finance,monthlyCents:s.finance?.monthlyCents??0,...(s.finance?.salaryHistory?{salaryHistory:{...s.finance.salaryHistory}}:{}),entries:s.finance?.entries||[]};
 if(scopes.history){for(const k of ['focus','focusTaskId','activeFocus','focusRecords','taskCompletions','legacySessions'])if(s[k]!==undefined)out[k]=s[k];out.water={date:s.water?.date,amount:s.water?.amount,history:s.water?.history||{}};}
 if(s.workWrap&&(scopes.tasks||scopes.history)){
  const {notes,links,resume,copies}=normalizeWrap(s.workWrap);
  out.workWrap={...(scopes.tasks?{notes,links,resume}:{}),...(scopes.history?{copies}:{})};
 }
 validateBackupState(out,scopes);return out;
}
function rows(value,label){if(!Array.isArray(value))fail(label+'格式不完整');const ids=new Set();for(const row of value){if(!row||typeof row.id!=='string'||!row.id||row.id.length>100||ids.has(row.id))fail(label+'含无效或重复 ID');ids.add(row.id);}return value;}
function textFields(row,fields){for(const [key,max]of Object.entries(fields))if(row[key]!==undefined&&(typeof row[key]!=='string'||row[key].length>max))fail('备份文字字段无效或过长：'+key);}
export function validateBackupState(raw,selection){
 const scopes=backupScopes(selection);if(!raw||raw.version!==2)fail('备份资料版本不支持');
 if(raw.workWrap!=null&&(scopes.tasks||scopes.history)){
  if(typeof raw.workWrap!=='object'||Array.isArray(raw.workWrap))fail('日结资料格式无效');
  const clean=normalizeWrap(raw.workWrap);
  for(const k of [...(scopes.tasks?['notes','links']:[]),...(scopes.history?['copies']:[])])if(k in raw.workWrap&&(!Array.isArray(raw.workWrap[k])||raw.workWrap[k].length!==clean[k].length))fail('日结资料不完整');
  if(scopes.history&&raw.workWrap.copies)rows(raw.workWrap.copies,'日结副本');
 }
 if(scopes.settings&&raw.interactionPrefs!==undefined)interactionPreferences(raw.interactionPrefs);
 if(scopes.tasks)for(const t of raw.todos||[])if(t.timeBlocks!==undefined&&!validTimeBlocks(t.timeBlocks))fail('任务时间安排无效');
 if(scopes.tasks){
  if(raw.ignoredRecurringSuggestions!==undefined&&(!Array.isArray(raw.ignoredRecurringSuggestions)||cleanIgnoredSuggestions(raw.ignoredRecurringSuggestions).length!==raw.ignoredRecurringSuggestions.length))fail('已忽略周期建议格式无效');
  if(rows(raw.dailyTemplates ?? [],'每日任务').some(t=>!validDailyTemplate(t)))fail('每日任务模板无效');
  rows(raw.projects||[],'项目');rows(raw.todos,'任务');for(const p of raw.projects||[])if(typeof p.name!=='string'||!p.name.trim()||p.name.length>80)fail('项目名称无效');
  for(const t of raw.todos){if((t.templateId!==undefined||t.occurrenceDate!==undefined)&&!isDailyOrigin(t))fail('每日任务来源或日期无效');if(typeof t.text!=='string'||!t.text.trim()||t.text.length>140||t.dueDate&&!isValidDateKey(t.dueDate))fail('任务名称或日期无效');if(t.attachments!==undefined&&(!Array.isArray(t.attachments)||t.attachments.length>30||t.attachments.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))))fail('任务附件无效');if(t.dependencies!==undefined&&!Array.isArray(t.dependencies))fail('任务前置关系无效');}
  const normal=normalizeState({...raw,version:2}),map=new Map(normal.todos.map(t=>[t.id,t]));for(const t of raw.todos){const n=map.get(t.id);if(!n||n.projectId!==(t.projectId||'')||n.parentId!==(t.parentId||'')||JSON.stringify(n.dependencies)!==JSON.stringify(t.dependencies||[]))fail('项目关系有缺失、冲突或循环，请检查后重试');}}
 if(scopes.tasks){for(const t of raw.todos){textFields(t,{requester:120,definition:2000,background:2000,notes:2000,acceptance:2000,meetingAt:16});if(t.meetingAt&&(!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(t.meetingAt)||!isValidDateKey(t.meetingAt.slice(0,10))))fail('会议日期无效');}for(const p of raw.projects||[]){textFields(p,{background:2000,owner:120,requester:120,goal:2000,acceptance:2000});if(['startDate','dueDate'].some(k=>p[k]&&!isValidDateKey(p[k]))||p.startDate&&p.dueDate&&p.startDate>p.dueDate)fail('项目起止日期无效');}}
 if(scopes.settings){const f=raw.finance||{};if(f.weeklySchedule!==undefined&&!validWeeklySchedule(f.weeklySchedule))fail('每周工作时间无效');if(f.schedules!==undefined&&(!f.schedules||typeof f.schedules!=='object'||Array.isArray(f.schedules)||Object.entries(f.schedules).some(([date,slots])=>!isValidDateKey(date)||!validWorkSlots(slots))))fail('工作时间调整无效');textFields(raw.profile||{},{nickname:24});}
 if(scopes.finance){const f=raw.finance;if(f?.salaryHistory!==undefined&&!validSalaryHistory(f.salaryHistory))fail('历史工资数据无效');if(!f||!Number.isSafeInteger(f.monthlyCents)||f.monthlyCents<0||f.monthlyCents>1e10)fail('工资数据无效');rows(f.entries,'账本');for(const e of f.entries){if(!['income','expense'].includes(e.type)||!Number.isSafeInteger(e.cents)||e.cents<=0||e.cents>1e10||!isValidDateKey(e.date))fail('账本数据无效');textFields(e,{category:20,note:100});}}
 if(scopes.history){const history=raw.water?.history;
  if(history!==undefined&&(!history||typeof history!=='object'||Array.isArray(history)||Object.entries(history).some(([day,ml])=>!isValidDateKey(day)||!Number.isInteger(ml)||ml<=0||ml>20000)))fail('饮水历史格式无效');
  const normal=normalizeState(raw);for(const k of ['focusRecords','taskCompletions'])if(raw[k]!==undefined){rows(raw[k],k==='focusRecords'?'专注记录':'完成记录');const ids=new Set(normal[k].map(r=>r.id));if(raw[k].some(r=>!ids.has(r.id)))fail('历史记录格式无效，未恢复');}if(raw.activeFocus&&!normal.activeFocus)fail('进行中的专注记录无效');}
 return true;
}
export function backupSummary(state,selection){const scopes=backupScopes(selection);return {scopes,dailyTemplates:scopes.tasks?(state.dailyTemplates||[]).length:0,tasks:scopes.tasks?(state.todos||[]).length:0,projects:scopes.tasks?(state.projects||[]).length:0,ledger:scopes.finance?(state.finance?.entries||[]).length:0,focus:scopes.history?(state.focusRecords||[]).length:0,completions:scopes.history?(state.taskCompletions||[]).length:0,attachments:scopes.attachments?new Set((state.todos||[]).flatMap(t=>t.attachments||[])).size:0};}
function mergeRows(local,incoming,prefer){const map=new Map(local.map(r=>[r.id,r]));for(const r of incoming)if(!map.has(r.id)||prefer==='incoming')map.set(r.id,r);return [...map.values()];}
export function planRestore(current,incoming,selection,{mode='merge',conflict='local'}={}){
 const scopes=backupScopes(selection);if(!['merge','replace'].includes(mode)||!['local','incoming'].includes(conflict))fail('恢复方式无效');validateBackupState(incoming,scopes);
 const next=copy(current),source=copy(incoming),conflicts={tasks:0,projects:0,ledger:0,focus:0,completions:0,settings:0,salary:0};
 if(source.workWrap&&(scopes.tasks||scopes.history)){
  const dest=normalizeWrap(next.workWrap),imported=normalizeWrap(source.workWrap);
  const combineWrap=(key,identity)=>{
   if(!(key in source.workWrap))return;
   if(mode==='replace'){dest[key]=imported[key];return;}
   const union=new Map(dest[key].map(r=>[identity(r),r]));
   for(const row of imported[key])if(!union.has(identity(row))||conflict==='incoming')union.set(identity(row),row);
   dest[key]=[...union.values()];
  };
  if(scopes.tasks){
   combineWrap('notes',r=>JSON.stringify([r.id,r.day]));combineWrap('links',r=>r.target);
   if('resume' in source.workWrap&&(mode==='replace'||!dest.resume||conflict==='incoming'&&imported.resume))dest.resume=imported.resume;
  }
  if(scopes.history)combineWrap('copies',r=>r.id);
  next.workWrap=dest;
 }
 if(scopes.settings)conflicts.settings=['settings','profile','setup','usage','office'].filter(k=>source[k]!==undefined&&JSON.stringify(source[k])!==JSON.stringify(current[k])).length+(JSON.stringify(source.finance?.weeklySchedule)!==JSON.stringify(current.finance?.weeklySchedule)?1:0)+(JSON.stringify(source.finance?.schedules||{})!==JSON.stringify(current.finance?.schedules||{})?1:0);
 const combine=(a=[],b=[],kind)=>{const map=new Map(a.map(r=>[r.id,r]));conflicts[kind]=b.filter(r=>map.has(r.id)&&JSON.stringify(map.get(r.id))!==JSON.stringify(r)).length;return mode==='replace'?b:mergeRows(a,b,conflict);};
 if(scopes.tasks){
  const localTemplates=next.dailyTemplates||[], incomingTemplates=source.dailyTemplates||[];
  next.ignoredRecurringSuggestions=mode==='replace'?(source.ignoredRecurringSuggestions||[]):cleanIgnoredSuggestions([...(next.ignoredRecurringSuggestions||[]),...(source.ignoredRecurringSuggestions||[])]);
  next.dailyTemplates=combine(localTemplates,incomingTemplates,'dailyTemplates');
  if(mode==='merge'){
    const latest=new Map();
    for(const t of [...localTemplates,...incomingTemplates])if(t.lastDate && (!latest.has(t.id)||latest.get(t.id)<t.lastDate))latest.set(t.id,t.lastDate);
    for(const t of next.dailyTemplates)t.lastDate=latest.get(t.id)||null;
  }
  next.projects=combine(next.projects,source.projects||[],'projects');next.todos=combine(next.todos,source.todos,'tasks');
  const a=next.taskPlan||{placements:[],queue:[]},b=source.taskPlan||{placements:[],queue:[]};next.taskPlan=mode==='replace'?b:{placements:mergeRows(a.placements.map(r=>({...r,id:r.taskId})),b.placements.map(r=>({...r,id:r.taskId})),conflict).map(({id,...r})=>r),queue:[...new Set([...a.queue,...b.queue])]};}
 if(scopes.settings&&(mode==='replace'||conflict==='incoming')){for(const k of ['settings','profile','setup','usage'])if(source[k]!==undefined)next[k]=source[k];next.office={...next.office,...source.office,aiEnabled:current.office?.aiEnabled===true,quietUntil:0};next.finance={...next.finance,schedules:source.finance?.schedules||{}};if(source.finance?.weeklySchedule)next.finance.weeklySchedule=source.finance.weeklySchedule;else delete next.finance.weeklySchedule;}
 if(scopes.finance){
  next.finance.entries=combine(next.finance?.entries,source.finance.entries,'ledger');
  const local=current.finance.salaryHistory||{base:current.finance.monthlyCents};
  const incoming=source.finance.salaryHistory||{base:source.finance.monthlyCents};
  conflicts.salary=Object.keys(incoming).filter(k=>Object.hasOwn(local,k)&&local[k]!==incoming[k]).length;
  const rates=mode==='replace'?incoming:conflict==='incoming'?{...local,...incoming}:{...incoming,...local};
  next.finance.salaryHistory=rates;
  next.finance.monthlyCents=salaryForMonth(next.finance,beijingDate().slice(0,7));
  if(Object.keys(rates).length===1)delete next.finance.salaryHistory;
 }
 if(scopes.history){next.focusRecords=combine(next.focusRecords,source.focusRecords||[],'focus');next.taskCompletions=combine(next.taskCompletions,source.taskCompletions||[],'completions');
  const incomingWater=normalizeState(source).water;
  const archived=incomingWater.history,localHistory=next.water.history||{};
  next.water.history=mode==='replace'?archived:conflict==='incoming'?{...localHistory,...archived}:{...archived,...localHistory};
  if(mode==='replace'){for(const k of ['focus','focusTaskId','activeFocus','legacySessions'])if(source[k]!==undefined)next[k]=source[k];next.focus={...next.focus,running:false,endAt:null};if(next.activeFocus)next.activeFocus.status='paused';next.water={...next.water,date:incomingWater.date,amount:incomingWater.amount};}}
 // A mixed merge may create a cross-project edge even when each input was valid.
 // Reject that plan rather than silently dropping relationships or tasks.
 validateBackupState(next,{...ALL_SCOPES,history:false,finance:false});
 const normalized=normalizeState(next);
 if(scopes.settings&&source.interactionPrefs){
  const incoming=interactionPreferences(source.interactionPrefs).favorites,local=current.interactionPrefs?interactionPreferences(current.interactionPrefs).favorites:[];
  normalized.interactionPrefs={favorites:mode==='replace'?incoming:[...new Set([...local,...incoming])]};
 }
 return {state:normalized,conflicts,summary:backupSummary(normalized,scopes),mode,conflict,scopes};
}
