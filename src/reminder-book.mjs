import {beijingDate,nextWorkDate,scheduleForDate} from './model.mjs';
export const reminderNames={'task-due':'任务到期','habit-due':'习惯提醒','focus-complete':'专注完成','rest-complete':'休息结束','water-due':'喝水时间','weather-due':'下班带伞','schedule-due':'日程开始'};
export function deadlineEvents(tasks,now){
 const events=[];
 for(const task of tasks){
  if(task.done||!task.dueDate)continue;
  const time=task.dueTime||'23:59',at=new Date(task.dueDate+'T'+time+':00').getTime();
  // On wake or restart deliver the current day's missed deadline, once per task and timestamp.
  if(at<=now&&new Date(at).toDateString()===new Date(now).toDateString())events.push({type:'task-due',at,id:'deadline/'+task.id+'/'+at,taskId:task.id});
 }
 return events;
}
export function nextSegment(finance,now){
 const day=beijingDate(now),mid=Date.parse(day+'T00:00:00+08:00');
 for(const [start] of scheduleForDate(finance,day))if(mid+start*1000>now)return mid+start*1000;
 const next=nextWorkDate(finance,day);
 return next?Date.parse(next+'T00:00:00+08:00')+scheduleForDate(finance,next)[0][0]*1000:null;
}
const zoneClocks=new Map();
export function workPeriod(finance,now,zone='Asia/Shanghai'){
 let fmt=zoneClocks.get(zone);if(!fmt){fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});zoneClocks.set(zone,fmt);}
 const parts=Object.fromEntries(fmt.formatToParts(now).map(x=>[x.type,x.value]));
 const day=parts.year+'-'+parts.month+'-'+parts.day,mid=now-(+parts.hour*3600 + +parts.minute*60 + +parts.second)*1000-(now%1000);
 return scheduleForDate(finance,day).map(([a,b])=>({id:day+'/'+a,start:mid+a*1000,end:mid+b*1000})).find(x=>x.start<=now&&now<x.end);
}
export function workZoneDay(time,zone){
 return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(time));
}
export function reminderBook(input={},persist=()=>{}){
 const rows=(Array.isArray(input.rows)?input.rows:[]).filter(r=>r&&Object.hasOwn(reminderNames,r.type)&&typeof r.id==='string'&&Number.isFinite(r.at));
 const mute={...input.mute};
 function commit(){
  // Today's deadline scan can run again after wake. Preserve its acknowledgements for the day.
  const today=new Date().toDateString();
  while(rows.length>160){const i=rows.findIndex(r=>r.status==='done'&&new Date(r.updated||r.at).toDateString()!==today);if(i<0)break;rows.splice(i,1);}
  persist({rows,mute});
 }
 function offer(type,at,extra={}){
  const id=extra.id||type+'/'+at;
  let row=rows.find(r=>r.id===id);if(row)return row;
  if(!Object.hasOwn(reminderNames,type)||!Number.isFinite(at))return null;
  row={...extra,id,type,at,status:'pending',until:0};rows.push(row);commit();return row;
 }
 function settle(id,status,until=0){const row=rows.find(r=>r.id===id);if(!row)return;
  Object.assign(row,{status,until,updated:Date.now(),sawIdle:false});commit();return row;
 }
 function wake(now,idle){
  const ready=[];let changed=false;
  for(const row of rows){
   if(row.status==='away'&&idle>=30&&!row.sawIdle){row.sawIdle=true;changed=true;}
   if(row.status==='later'&&row.until<=now||row.status==='away'&&row.sawIdle&&idle!=null&&idle<5){
    Object.assign(row,{status:'pending',until:0,sawIdle:false});ready.push(row);changed=true;
   }
  }
  if(changed)commit();return ready;
 }
 return {rows,mute,offer,settle,wake,muteUntil(type,until){mute[type]=until;for(const row of rows)if(row.type===type&&row.status==='pending')Object.assign(row,{status:'later',until});commit();}};
}

