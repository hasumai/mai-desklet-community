import {uiLocale,uiText} from './locale.mjs';
// Mainland China, State Council notices 国办发明电〔2025〕7号 and 〔2026〕10号.
const holidays = {
  2026: [[101,103],[215,223],[404,406],[501,505],[619,621],[925,927],[1001,1007]],
  2027: [[101,103],[205,213],[403,405],[501,505],[609,609],[915,915],[1001,1007]]
};
const makeup = new Set(['2026-01-04','2026-02-14','2026-02-28','2026-05-09','2026-09-20','2026-10-10',
  '2027-01-31','2027-02-14','2027-05-08','2027-09-26','2027-10-09']);
export const hasHolidayCalendar=date=>Object.hasOwn(holidays,date.slice(0,4));
export function publicDay(date) {
  if (makeup.has(date)) return 'work';
  const n=Number(date.slice(5).replace('-',''));
  return holidays[date.slice(0,4)]?.some(([a,b])=>a<=n&&n<=b) ? 'rest' : null;
}
export function isValidDateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1000 || year > 9999) return false;
  const date = new Date(year, month - 1, day, 12);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
const weekOrder=[1,2,3,4,5,6,0];
export function ruleWeekdays(rule){
  if(rule?.unit!=='week')return [];
  return Array.isArray(rule.on)?rule.on:[rule.on];
}
export function validRule(rule) {
  if(!rule||typeof rule!=='object')return false;
  if(rule.startDate!==undefined&&!isValidDateKey(rule.startDate)||rule.dueTime!==undefined&&(typeof rule.dueTime!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.dueTime))||rule.calendarDays!==undefined&&typeof rule.calendarDays!=='boolean')return false;
  if(rule.endDate!==undefined&&!isValidDateKey(rule.endDate))return false;
  if(rule.interval!==undefined&&!(rule.unit==='week'&&rule.interval===2))return false;
  if(rule.interval===2&&(!isValidDateKey(rule.anchor)||(rule.endDate&&rule.endDate<rule.anchor)))return false;
  if(rule.unit==='day'||rule.unit==='calendar-day')return true;
  if(rule.unit==='month')return Number.isInteger(rule.on)&&rule.on>=1&&rule.on<=31;
  const days=ruleWeekdays(rule);
  return days.length>0&&days.length<=7&&new Set(days).size===days.length&&days.every(d=>Number.isInteger(d)&&d>=0&&d<=6);
}
function mondayStamp(date){
  const noon=Date.parse(date+'T12:00:00Z');
  return noon-((new Date(noon).getUTCDay()+6)%7)*86400000;
}
export function matchesRuleDate(rule,date){
  if(rule.startDate&&date<rule.startDate)return false;
  if(rule.endDate&&date>rule.endDate)return false;
  if(rule.unit==='month')return Number(date.slice(8))===rule.on;
  if(rule.unit==='day'||rule.unit==='calendar-day')return true;
  if(!ruleWeekdays(rule).includes(new Date(date+'T12:00:00Z').getUTCDay()))return false;
  if(rule.interval!==2)return true;
  return date>=rule.anchor&&(mondayStamp(date)-mondayStamp(rule.anchor))%(14*86400000)===0;
}
export function ruleLabel(rule={unit:'day'}) {
  if(rule.unit==='calendar-day')return uiText('每天');
  if(rule.unit==='month')return uiText('每月{0}日',rule.on);
  if(rule.unit!=='week')return uiText('每个工作日');
  const days=ruleWeekdays(rule);
  if(uiLocale()!=='zh-CN'){
    const format=new Intl.DateTimeFormat(uiLocale(),{weekday:'short',timeZone:'UTC'});
    const names=weekOrder.filter(d=>days.includes(d)).map(d=>format.format(Date.UTC(2023,0,1+d)));
    return uiText(rule.interval===2?'每两周 {0}':'每周 {0}',names.join(', '));
  }
  return (rule.interval===2?'隔周':'每周')+weekOrder.filter(d=>days.includes(d)).map(d=>'日一二三四五六'[d]).join('、');
}

export function historyTitle(text, date) {
  const title = text.trim();
  // Treat a four-digit edge as a date only when nearby completion supports it.
  const strip = (all,stamp) => {
    const month=Number(stamp.slice(0,2)),day=Number(stamp.slice(2));
    const anchor=new Date(date+'T12:00:00Z');
    for(const year of [anchor.getUTCFullYear()-1,anchor.getUTCFullYear(),anchor.getUTCFullYear()+1]){
      const candidate=new Date(Date.UTC(year,month-1,day,12));
      if(candidate.getUTCMonth()===month-1 && candidate.getUTCDate()===day && Math.abs(candidate-anchor)<=7*86400000)return '';
    }
    return all;
  };
  return title.replace(/^(\d{4})(?!\d)[\s_-]*/,strip).replace(/[\s_-]*(?<!\d)(\d{4})$/,strip).trim() || title;
}
export const suggestionKey=(text,projectId='')=>JSON.stringify([text,projectId||'']);
export function cleanIgnoredSuggestions(value){
  const rows=new Map();
  for(const item of Array.isArray(value)?value:[]){
    if(typeof item?.text!=='string'||!item.text.trim()||item.text.length>140||typeof item.projectId!=='string'||item.projectId.length>100)continue;
    rows.set(suggestionKey(item.text,item.projectId),{text:item.text,projectId:item.projectId});
  }
  return [...rows.values()];
}
export function historySuggestions(state,includeAll=false) {
  const groups=new Map(),tasks=new Map(state.todos.map(t=>[t.id,t])),projects=new Map(state.projects.map(p=>[p.id,p.name]));
  const existing=new Set(state.dailyTemplates.flatMap(t=>[t.text,t.sourceTitle].filter(Boolean).map(text=>suggestionKey(text,t.projectId))));
  const ignored=new Set((state.ignoredRecurringSuggestions||[]).map(r=>suggestionKey(r.text,r.projectId)));
  for(const record of state.taskCompletions){
    if(record.undoneAt!==null || !record.completedDate || record.taskId.startsWith('daily-'))continue;
    const text=historyTitle(record.taskTitle,record.completedDate),task=tasks.get(record.taskId);
    const projectId=record.projectId??task?.projectId??'',key=suggestionKey(text,projectId);
    if(!includeAll&&(existing.has(key)||ignored.has(key)))continue;
    const group=groups.get(key)||{text,projectId,dates:new Set(),unknown:false};
    group.dates.add(record.completedDate);if(record.projectId===undefined&&!task)group.unknown=true;
    groups.set(key,group);
  }
  return [...groups.values()].map(({text,projectId,dates,unknown})=>{
    const projectName=projectId?(projects.get(projectId)||'原项目已移除'):unknown?'项目未记录':'日常待办';

    const days=[...dates].sort(), latest=days.at(-1), anchor=new Date(latest+'T12:00:00Z');
    let rule={unit:'day'};
    if (/月会|月度|月报/.test(text))rule={unit:'month',on:anchor.getUTCDate()};
    else if (/周会|周报|周例会/.test(text))rule={unit:'week',on:anchor.getUTCDay()};
    const counts=new Map();
    for(const date of days){const day=new Date(date+'T12:00:00Z').getUTCDay();counts.set(day,(counts.get(day)||0)+1);}
    const evidence=weekOrder.filter(d=>counts.has(d)).map(d=>'周'+'日一二三四五六'[d]+' '+counts.get(d)+' 天').join('、');
    return {text,projectId,projectName,days:days.length,latest,rule,evidence};
  }).sort((a,b)=>b.days-a.days || b.latest.localeCompare(a.latest) || a.text.localeCompare(b.text));
}
