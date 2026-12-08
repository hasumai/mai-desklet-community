import { uiLocale } from './locale.mjs';
// Collector-independent usage contract. No operating-system data is collected here.
export function usagePreferences(raw = {}) {
  return {...(Number.isInteger(raw?.retentionDays)&&raw.retentionDays>=1&&raw.retentionDays<=3650?{retentionDays:raw.retentionDays}:{}),idleMinutes:[3,5,10].includes(raw?.idleMinutes)?raw.idleMinutes:5,
    excludedApps:[...new Set((Array.isArray(raw?.excludedApps)?raw.excludedApps:[]).filter(v=>typeof v==='string').map(v=>v.trim().slice(0,80)).filter(Boolean))].slice(0,100)};
}
const appName = value => typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,80):'';
export function normalizeUsageSnapshot(raw) {
  const available=raw?.available===true;
  const status=available && ['paused','starting','recording','error'].includes(raw?.status)?raw.status:'unavailable';
  let end=0;
  const sessions=(Array.isArray(raw?.sessions)?raw.sessions:[])
    .filter(s=>s&&Number.isFinite(s.start)&&s.start>=0&&Number.isFinite(s.end)&&s.end>s.start&&['active','idle'].includes(s.kind)&&(s.kind==='idle'||appName(s.app)))
    .slice().sort((a,b)=>a.start-b.start).flatMap(s=>{
      const start=Math.max(end,s.start);if(s.end<=start)return [];end=s.end;
      return [{start,end:s.end,kind:s.kind,app:s.kind==='active'?appName(s.app):null}];
    });
  return {available,status,enabled:typeof raw?.enabled==='boolean'?raw.enabled:['starting','recording'].includes(status),
    resumeAt:status==='paused'&&Number.isSafeInteger(raw?.resumeAt)&&raw.resumeAt>0?raw.resumeAt:0,
    storageReady:raw?.storageReady===true,preferences:raw?.preferences?usagePreferences(raw.preferences):null,
    activity:['active','idle','self','excluded','unknown','locked','suspended'].includes(raw?.activity)?raw.activity:'unknown',
    message:appName(raw?.message),currentApp:status==='recording'?appName(raw.currentApp):'',sessions};
}
export function usageIdentity(name){
 const key=name.toLowerCase().replace(/\.exe$/,'');return key==='weixin'?'wechat':key;
}
export function filteredUsageRecords(records,filter,bounds){
 return records.flatMap(row=>{
  if(filter==='idle'&&row.kind!=='idle')return [];
  if(filter.startsWith('app:')&&(row.kind!=='active'||'app:'+usageIdentity(row.app)!==filter))return [];
  const start=bounds?Math.max(row.start,bounds.start):row.start,end=bounds?Math.min(row.end,bounds.end):row.end;
  return end>start?[{...row,start,end}]:[];
 });
}

export function usageRange(period, now=Date.now(), offset=0,firstDay=1) {
  const date=new Date(now),start=new Date(date.getFullYear(),date.getMonth(),date.getDate());
  if(period==='week')start.setDate(start.getDate()-(start.getDay()-firstDay+7)%7);
  if(period==='month')start.setDate(1);
  const step=Number.isSafeInteger(offset)?Math.min(0,offset):0;
  if(period==='month')start.setMonth(start.getMonth()+step);else start.setDate(start.getDate()+step*(period==='week'?7:1));
  const until=new Date(start);
  if(period==='month')until.setMonth(until.getMonth()+1);else until.setDate(until.getDate()+(period==='week'?7:1));
  return {start:+start,end:step?+until:now};
}
export function summarizeUsage(raw,period='today',now=Date.now(),preferences={},offset=0,firstDay=1) {
  const data=normalizeUsageSnapshot(raw),range=usageRange(period,now,offset,firstDay),prefs=usagePreferences(preferences);
  const identity=usageIdentity;
  const excluded=new Set(prefs.excludedApps.map(identity));
  const apps=new Map(),timeline=[];let activeMs=0,idleMs=0;
  for(const s of data.sessions){
    const start=Math.max(s.start,range.start),end=Math.min(s.end,range.end);
    if(end<=start)continue;
    if(s.kind==='idle'){idleMs+=end-start;continue;}
    if(excluded.has(identity(s.app)))continue;
    const key=identity(s.app),row=apps.get(key)||{app:s.app,duration:0,count:0};row.count++;row.duration+=end-start;apps.set(key,row);activeMs+=end-start;
    timeline.push({...s,start,end});
  }
  return {...data,activeMs,idleMs,apps:[...apps.values()].sort((a,b)=>b.duration-a.duration||a.app.localeCompare(b.app)),timeline:timeline.reverse()};
}
export function usageDuration(ms) {
  const minutes=Math.floor(Math.max(0,ms)/60000);
  const locale=uiLocale();
  if(locale!=='zh-CN'){
    const unit=(value,unit)=>new Intl.NumberFormat(locale,{style:'unit',unit,unitDisplay:'short'}).format(value);
    if(minutes>=60)return unit(Math.floor(minutes/60),'hour')+' '+unit(minutes%60,'minute');
    return minutes===0&&ms>0?'< '+unit(1,'minute'):unit(minutes,'minute');
  }
  return minutes>=60?`${Math.floor(minutes/60)} 小时 ${minutes%60} 分`:minutes?`${minutes} 分`:(ms>0?'不足 1 分':'0 分');
}
export function demoUsage(now=Date.now()) {
  const day=usageRange('today',now).start,unit=Math.min(60000,(now-day)/152);
  let cursor=Math.max(day,now-152*unit);
  return {available:true,status:'paused',currentApp:'',sessions:[['Excel',72],['Visual Studio Code',48],['Chrome',24],['WeChat',8]].map(([app,minutes])=>{const start=cursor;cursor+=minutes*unit;return {app,kind:'active',start,end:cursor};})};
}
export function usageLiveDuration(ms) {
  const seconds=Math.floor(Math.max(0,ms)/1000);
  const locale=uiLocale();
  if(locale!=='zh-CN' && seconds<3600){
    const unit=(n,unit)=>new Intl.NumberFormat(locale,{style:'unit',unit,unitDisplay:'short'}).format(n);
    return seconds<60?unit(seconds,'second'):unit(Math.floor(seconds/60),'minute')+' '+unit(seconds%60,'second');
  }
  return seconds<60?`${seconds} 秒`:seconds<3600?`${Math.floor(seconds/60)} 分 ${seconds%60} 秒`:usageDuration(ms);
}
export function usageAppLabel(name) {
  const labels={excel:'Excel',winword:'Word',powerpnt:'PowerPoint',code:'VS Code',chrome:'Chrome',msedge:'Edge',firefox:'Firefox',wechat:'微信',weixin:'微信',qq:'QQ',dingtalk:'钉钉',feishu:'飞书',explorer:'文件资源管理器',windowsterminal:'终端',applicationframehost:'Windows 应用',notepad:'记事本',photoshop:'Photoshop'};
  return labels[name.toLowerCase().replace(/\.exe$/,'')]||name;
}
export function usageDashboard(raw, period='today', now=Date.now(), preferences={},offset=0,firstDay=1) {
  const summary=summarizeUsage(raw,period,now,preferences,offset,firstDay),range=usageRange(period,now,offset,firstDay);
  const excluded=new Set(usagePreferences(preferences).excludedApps.map(usageIdentity));
  const records=summary.sessions.flatMap(s=>{
    const start=Math.max(range.start,s.start),end=Math.min(range.end,s.end);
    if(end<=start||(s.kind==='active'&&excluded.has(usageIdentity(s.app))))return [];
    return [{...s,start,end,originStart:s.start,originEnd:s.end}];
  });
  const limit=new Date(range.start);
  if(period==='week')limit.setDate(limit.getDate()+7);
  else if(period==='month')limit.setMonth(limit.getMonth()+1);
  else limit.setDate(limit.getDate()+1);
  const buckets=[];
  for(let start=range.start;start<+limit;){
    const next=new Date(start);if(period==='today')next.setTime(start+3600000);else next.setDate(next.getDate()+1);
    const end=Math.min(+next,+limit);buckets.push({start,end,activeMs:0,idleMs:0});start=end;
  }
  let first=0;
  for(const r of records){
    while(first<buckets.length&&buckets[first].end<=r.start)first++;
    for(let i=first;i<buckets.length&&buckets[i].start<r.end;i++){
      const b=buckets[i],duration=Math.max(0,Math.min(r.end,b.end)-Math.max(r.start,b.start));
      b[r.kind==='active'?'activeMs':'idleMs']+=duration;
    }
  }
  return {...summary,records:records.reverse(),buckets};
}
