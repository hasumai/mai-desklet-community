import { uiText, uiLocale } from './locale.mjs';
import {deadlineEvents,nextSegment,reminderBook,reminderNames,workPeriod,workZoneDay} from './reminder-book.mjs';
import {currentPlanBlocks,localDay} from './agenda-model.mjs';
import {dateKey,beijingDate} from './model.mjs';
const key='island-meeting-desk-v1';
const clock=t=>new Date(t).toLocaleTimeString(uiLocale(),{hour:'2-digit',minute:'2-digit',hour12:false});
const read=(storage,k)=>{try{return JSON.parse(storage.getItem(k))||{};}catch{return {};}};
export function createMeetingDesk({document,snapshot,retire,deliver,focus,weather,water,saveShift,mask,pet,send,notice}){
 const window=document.defaultView,{localStorage,sessionStorage,Date,Event,Option}=window;
 const settings=read(localStorage,key),session=read(sessionStorage,key);
 const policy={presentation:!!session.presentation,guest:!!session.guest,hidePreview:settings.hidePreview===true,quietUntil:Number(settings.quietUntil)||0,profile:settings.profile||'A',zone:settings.zone||'Asia/Shanghai',backup:settings.backup!==false};
 const book=reminderBook(read(localStorage,key+'-history'),data=>localStorage.setItem(key+'-history',JSON.stringify(data)));
 const panel=document.createElement('dialog');panel.id='meeting-desk';panel.setAttribute('aria-labelledby','meeting-desk-heading');panel.className='meeting-desk';document.getElementById('island').append(panel);
 const header=document.createElement('header'),body=document.createElement('div');body.className='meeting-desk-body';panel.append(header,body);
 const button=(label,run,parent)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=run;parent.append(b);return b;};
 const title=document.createElement('strong');title.id='meeting-desk-heading';title.textContent=uiText('提醒与隐私');header.append(title);button(uiText('关闭'),()=>panel.close(),header);
 const favorites=()=>policy.guest?[]:settings.favorites?.[policy.profile]||[];
 function reminderState(){const row=carried();return {reminder:row?.type||'',...(row?{reminderId:row.id}:{}),...(row?.type==='habit-due'&&row.habitId?{habit:row.habitId}:{})};}
 const privacy=()=>({...policy,favorites:favorites(),quietApps:[],shown:peek,...reminderState(),breakRemaining:snapshot().focus?.mode==='rest'?snapshot().focus.endAt:0,greeting:!!greeting&&greeting.until>Date.now()&&greeting.shift===workPeriod(snapshot().finance,Date.now(),policy.zone)?.id&&!settings.shiftEnds?.includes(greeting.shift)&&!policy.presentation&&!policy.guest&&policy.quietUntil<=Date.now()});
 window.islandMeetingPrivacy=privacy;
 function sync(){document.documentElement.classList.toggle('guest-session',policy.guest);document.documentElement.classList.toggle('private-previews',policy.hidePreview);Object.assign(settings,{profile:policy.profile,hidePreview:policy.hidePreview,quietUntil:policy.quietUntil,zone:policy.zone,backup:policy.backup});localStorage.setItem(key,JSON.stringify(settings));sessionStorage.setItem(key,JSON.stringify({presentation:policy.presentation,guest:policy.guest}));send(privacy());window.dispatchEvent(new Event('island-meeting-privacy'));}
 let cardId=null,selected=null,opener=null,peek='',lastMinute='',idleAt=0,readingIdle=false,greeting=null,lastPolicy='';
 let habitsView=false;
 function open(id){habitsView=false;if(!panel.open){opener=document.activeElement;panel.showModal();}cardId=null;selected=id||null;paint();}
 panel.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();panel.close();}});
 panel.addEventListener('close',()=>{cardId=null;if(peek){peek='';sync();}opener?.focus?.({preventScroll:true});opener=null;});
 function act(row,status,until=0){book.settle(row.id,status,until);retire(row.type,row.at);sync();paint();}
 function group(label){const section=document.createElement('section'),name=document.createElement('strong');name.textContent=label;section.append(name);body.append(section);return section;}
 function paint(){
  body.replaceChildren();const now=Date.now(),state=snapshot(),rows=book.rows.slice().reverse(),editing=selected&&rows.find(r=>r.id===selected);
  title.textContent=uiText(habitsView?'习惯提醒':'提醒与隐私');
  if(habitsView){paintHabits(now);return;}
  if(cardId){const card=state.todos.find(t=>t.id===cardId);const box=group(uiText('本次任务展示'));const line=document.createElement('span');line.textContent=card&&peek?peek:uiText('任务');box.append(line);button(uiText('收起'),()=>panel.close(),box);return;}
  if(editing){
   const r=editing,task=state.todos.find(t=>t.id===r.taskId),s=group(r.type==='habit-due'?habitName(r.habitId):uiText(reminderNames[r.type])),future=r.until>now,missing=r.taskId&&!task;
   const note=document.createElement('small');s.append(note);
   note.textContent=missing?uiText('原任务已移除'):((policy.hidePreview||policy.guest)?'':task?.text||'')+' '+clock(r.at)+(future?' → '+clock(r.until):'');
   if(r.status!=='done'){
    button(missing?uiText('归档'):uiText('确认'),()=>act(r,'done'),s);
    if(!missing){
     const meeting=policy.quietUntil>now?policy.quietUntil:state.office?.quietUntil>now?state.office.quietUntil:meetingEnd(state,now);
     if(meeting)button(uiText('会议结束 ')+clock(meeting),()=>act(r,'later',meeting),s);
     button(uiText('延后 10 分钟'),()=>act(r,'later',Math.max(now,r.until)+600000),s);
     const until=nextSegment(state.finance,now);if(until)button(uiText('此类静音至 ')+clock(until),()=>{book.muteUntil(r.type,until);act(r,'later',until);},s);
     if(r.type==='water-due')button(uiText('回来再提醒'),()=>act(r,'away'),s);
     if(r.status==='later'||r.status==='away')button(uiText('撤销延后'),()=>{delete book.mute[r.type];book.settle(r.id,'pending');deliver(r);paint();},s);
     if(r.type==='schedule-due'&&task){const mins=Math.max(0,Math.ceil((r.end-now)/60000));if(mins)button(uiText('用剩余 ')+mins+uiText(' 分钟专注'),()=>{if(focus(r,mins)){act(r,'done');panel.close();}},s);}
     if(r.type==='weather-due')button(uiText('逐时降水'),async()=>{const cache=await weather();const hours=cache?.data?.hours||[],end=r.end||r.at;note.textContent=hours.filter(h=>h.time>end&&h.time-3600000<end+3600000).map(h=>clock(h.time-3600000)+'–'+clock(h.time)+' '+(h.probability==null?h.precipitation+' mm':h.probability+'%')).join(' · ')||uiText('暂无该时段预报');},s);
     if(task&&policy.hidePreview&&!policy.guest){button(peek?uiText('收起展示'):uiText('本次展示任务'),()=>{peek=peek?'':task.text;sync();paint();},s);if(peek)note.textContent=peek;}
     button(uiText('交给桌宠'),()=>{settings.carried=r.id;sync();paint();},s);
    }
   }
   button(uiText('返回'),()=>{selected=null;peek='';sync();paint();},s);return;
  }
  const list=group(uiText('提醒记录'));
  for(const r of rows.slice(0,40))button((r.type==='habit-due'?habitName(r.habitId):uiText(reminderNames[r.type]))+' · '+({pending:'待处理',later:'延后至 '+clock(r.until),away:'回来再提醒',done:'已确认',meeting:'会后回顾'}[r.status]||uiText('待处理')),()=>{selected=r.id;paint();},list);
  button(uiText('习惯提醒'),openHabits,list);
  const controls=group(uiText('会议与隐私'));
  button(uiText('稍后继续互动'),()=>{pet?.duetControl?.('resume-reminder','island');},controls);
  const toggle=(label,k,fn)=>{const b=button(label,()=>{policy[k]=!policy[k];fn?.();sync();paint();},controls);b.setAttribute('aria-pressed',String(policy[k]));return b;};
  toggle('演示时钟','presentation',()=>{panel.close();peek='';mask(policy.presentation);});
  toggle('隐藏通知预览','hidePreview');toggle('访客','guest');
  const input=document.createElement('input');input.type='time';input.setAttribute('aria-label',uiText('会议结束'));const until=policy.quietUntil>now?policy.quietUntil:now+30*60000;input.value=clock(until).replace('24:','00:');controls.append(input);
  button(policy.quietUntil>now?uiText('更新结束时刻'):uiText('会议安静'),()=>{if(!input.value)return;const [h,m]=input.value.split(':').map(Number),d=new Date(now);d.setHours(h,m,0,0);if(+d<=now)d.setDate(d.getDate()+1);policy.quietUntil=+d;sync();paint();},controls);
  if(policy.quietUntil>now)button(uiText('结束会议'),()=>{policy.quietUntil=0;sync();paint();},controls);
  button(uiText('当前应用安静'),()=>pet?.petQuietAction?.('avoid-active'),controls);
  const shift=workPeriod(state.finance,now,policy.zone);if(shift&&!settings.shiftEnds?.includes(shift.id))button(uiText('提前下班'),()=>{const c=group(uiText('确认结束本班？'));button(uiText('本班下班'),()=>{settings.shiftEnds=[...(settings.shiftEnds||[]).slice(-30),shift.id];sync();paint();},c);},controls);
  const day=beijingDate(now);button(settings.rest?.day===day?uiText('恢复今日排班'):uiText('今日调休'),()=>{const restore=settings.rest?.day===day;const previous=state.finance.schedules?.[day]??null;if(restore&&previous?.length){notice('今天的排班已另行调整，请在作息设置核对');return;}if(saveShift(day,restore?settings.rest.previous:[])){settings.rest=restore?null:{day,previous};sync();paint();}},controls);
  const personal=group(uiText('本机互动'));const select=(label,values,current,change)=>{const el=document.createElement('select');el.setAttribute('aria-label',label);for(const [v,n] of values){el.add(new Option(n,v));}el.value=current;el.onchange=()=>{change(el.value);sync();paint();};personal.append(el);};
  select('本地互动档案',[['A','档案 A'],['B','档案 B'],['C','档案 C']],policy.profile,v=>policy.profile=v);
  const zones=[...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone,'Asia/Shanghai','Asia/Tokyo','Europe/London','America/New_York',policy.zone])];
  select('工作时区',zones.map(z=>[z,z]),policy.zone,v=>policy.zone=v);
  if(!policy.guest){for(const [v,n] of [['hello','打招呼'],['blink','眨眼'],['breathe','同步呼吸']]){
   const active=favorites().includes(v);button((active?uiText('移除 '):uiText('收藏 '))+n,()=>{settings.favorites??={};settings.favorites[policy.profile]=active?favorites().filter(x=>x!==v):[...favorites(),v];sync();paint();},personal);
  }}
 }
 const routines={stand:{label:'起身活动',minutes:60},eyes:{label:'护眼休息',minutes:20},custom:{label:'自定义习惯',minutes:45}};
 function habitName(id){return id==='custom'&&settings.habits?.custom?.name?settings.habits.custom.name:uiText(routines[id]?.label||'习惯提醒');}
 function openHabits(){open();habitsView=true;paint();}
 function paintHabits(now){
  for(const [id,defaults] of Object.entries(routines)){
   const pref=settings.habits?.[id]||{},area=group(habitName(id)),form=document.createElement('form');
   form.className='habit-form';area.append(form);
   const field=(text,type,value)=>{const label=document.createElement('label'),box=document.createElement('input');box.type=type;if(type==='checkbox')box.checked=value;else box.value=value;label.append(box,document.createTextNode(uiText(text)));form.append(label);return box;};
   const enabled=field('开启','checkbox',pref.enabled===true),interval=field('间隔（分钟）','number',pref.minutes||defaults.minutes);
   interval.min='1';interval.max='1440';interval.required=true;
   const name=id==='custom'?field('习惯名称','text',pref.name||''):null;if(name)name.maxLength=60;
   const save=document.createElement('button');save.type='submit';save.textContent=uiText('保存');form.append(save);
   const status=document.createElement('output');status.setAttribute('role','status');area.append(status);
   form.onsubmit=e=>{e.preventDefault();const minutes=interval.valueAsNumber;if(!Number.isInteger(minutes)||minutes<1||minutes>1440)return;
    settings.habits??={};settings.habits[id]={enabled:enabled.checked,minutes,name:name?.value.trim()||'',nextAt:enabled.checked?Date.now()+minutes*60000:0};
    sync();status.textContent=uiText('设置已保存');};
   const count=book.rows.filter(r=>r.habitId===id&&r.status==='done'&&dateKey(r.updated)===dateKey(now)).length;
   status.textContent=uiText('今日已确认 {0} 次',count);
  }
 }
 function checkHabits(now){
  for(const id of Object.keys(routines)){
   const pref=settings.habits?.[id];if(!pref?.enabled||!(pref.nextAt<=now)||!(pref.minutes>=1&&pref.minutes<=1440))continue;
   const at=pref.nextAt,open=book.rows.some(r=>r.habitId===id&&r.status!=='done');
   if(!open){
    const row=book.offer('habit-due',at,{id:'habit/'+id+'/'+at,habitId:id});
    if(book.mute[row.type]>now)book.settle(row.id,'later',book.mute[row.type]);else deliver({...row,label:habitName(id)});
   }
   pref.nextAt=now+pref.minutes*60000;sync();
  }
 }
 function meetingEnd(state,now){
  const date=dateKey(now),m=new Date(now).getHours()*60+new Date(now).getMinutes(),base=localDay(date)[0];
  const meeting=currentPlanBlocks(state,date,m).find(b=>b.locked||/会议|周会/.test(b.title));return meeting?base+meeting.end*60000:0;
 }
 function offer(type,at,extra={}){
  if(!extra.id&&book.rows.some(r=>r.type===type&&(['away','meeting'].includes(r.status)||r.status==='later'&&r.until>Date.now())))return false;
  const row=book.offer(type,at,extra);if(!row)return false;
  if(row.status!=='pending')return false;
  if(book.mute[type]>Date.now()){book.settle(row.id,'later',book.mute[type]);return false;}
  return true;
 }
 function carried(){return book.rows.find(r=>r.id===settings.carried&&r.status==='pending')||book.rows.findLast(r=>r.status==='pending');}
 async function petAction(key){
  const row=carried();
  if(key==='review'&&row){act(row,'meeting');return;}
  if(key==='accept'&&row){if(row.type==='water-due'){water();if(row.status!=='done')return;}act(row,'done');return;}
  if(key==='desk'){open();return;}
 }
 function tick(now){
  const packet=privacy(),signature=JSON.stringify(packet);if(signature!==lastPolicy){lastPolicy=signature;send(packet);}
  if(policy.quietUntil&&policy.quietUntil<=now){policy.quietUntil=0;sync();}
  if(book.rows.some(r=>r.status==='away')&&!readingIdle&&now-idleAt>=3000){readingIdle=true;idleAt=now;Promise.resolve(pet?.focusIdle?.()).then(idle=>{for(const r of book.wake(Date.now(),idle))deliver(r);}).catch(()=>{}).finally(()=>readingIdle=false);}
  for(const r of book.wake(now,null))deliver(r);
  const minute=Math.floor(now/60000);if(lastMinute===minute)return; lastMinute=minute;
  checkHabits(now);
  const state=snapshot(),date=dateKey(now),d=new Date(now);
  const known=new Set(book.rows.map(r=>r.id));
  for(const event of deadlineEvents(state.todos,now)){if(known.has(event.id))continue;const row=book.offer(event.type,event.at,event);if(book.mute[event.type]>now)book.settle(row.id,'later',book.mute[event.type]);else deliver(row);}
  for(const b of currentPlanBlocks(state,date,d.getHours()*60+d.getMinutes())){
   const at=new Date(date+'T'+String(Math.floor(b.start/60)).padStart(2,'0')+':'+String(b.start%60).padStart(2,'0')).getTime(),id='slot/'+b.taskId+'/'+b.id+'/'+at;
   if(known.has(id))continue;
   const row=book.offer('schedule-due',at,{id,taskId:b.taskId,blockId:b.id,end:new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,b.end).getTime()});if(book.mute[row.type]>now)book.settle(row.id,'later',book.mute[row.type]);else deliver(row);
  }
  if(invitation(now)){greeting={shift:workPeriod(state.finance,now,policy.zone)?.id,until:now+10*60000};send(privacy());}
  if(panel.open&&!panel.contains(document.activeElement))paint();
 }
 function invitation(now=Date.now()){
  const shift=workPeriod(snapshot().finance,now,policy.zone);if(policy.guest||policy.presentation||policy.quietUntil>now||!shift||settings.shiftEnds?.includes(shift.id))return false;
  const day=workZoneDay(now,policy.zone);if(settings.greetedDays?.includes(day)||settings.lastGreeting===day||now-(settings.lastGreetingAt||0)<18*3600000||now-shift.start>10*60000)return false;
  settings.greetedDays=[...(settings.greetedDays||[]).slice(-7),day];settings.lastGreeting=day;settings.lastGreetingAt=now;sync();return true;
 }
 return {open,openHabits,tick,offer,book,policy,invitation,petAction,privacy,sync,
  revealTask(id){const card=snapshot().todos.find(t=>t.id===id);if(!card||policy.guest||!policy.hidePreview)return;open();cardId=id;peek=card.text;sync();paint();},
  openReminder(id){
   if(policy.guest||policy.presentation)return;
   open(book.rows.some(r=>r.id===id)?id:null);
  },
  mark(type,at){const r=book.rows.find(x=>x.type===type&&x.at===at&&x.status==='pending');if(r)book.settle(r.id,'done');},
  detail(type,at,id){const row=book.rows.find(r=>r.type===type&&r.at===at&&(!id||r.id===id));if(row)open(row.id);},
  exportPrefs(){return policy.backup&&!policy.guest?{favorites:[...favorites()]}:undefined;},
  importPrefs(p,profile=policy.profile){if(Array.isArray(p?.favorites)&&['A','B','C'].includes(profile)&&!policy.guest){settings.favorites??={};settings.favorites[profile]=p.favorites.filter(x=>['hello','blink','breathe'].includes(x));sync();}},
  setBackup(v){policy.backup=!!v;sync();}};
}

