import { uiText, uiLocale } from './locale.mjs';
import {beijingDate, scheduleForDate, slotTime, workCountdown, formatWorkTime} from './model.mjs';
import {weatherOutlook} from './weather.mjs';

export function shiftBrief(schedule,now=Date.now()){
  const date=beijingDate(now), midnight=Date.parse(date+'T00:00:00+08:00');
  const seconds=(now-midnight)/1000, slots=scheduleForDate(schedule,date);
  for(const [start,end] of slots){
    if(seconds<start)return {label:uiText('下段开工'),value:slotTime(start),note:'今天'};
    if(seconds<end)return {label:uiText('本段下班倒计时'),value:formatWorkTime(Math.ceil(end-seconds)),note:slotTime(start)+' – '+slotTime(end)};
  }
  const next=workCountdown(now,schedule);
  return {label:slots.length?uiText('今日已下班'):uiText('今日休息'),value:next.targetText||'暂无排班',note:next.targetText?'下次上班':''};
}

export function commuteBrief(cache,schedule,now=Date.now()){
  if(!cache?.config?.enabled||cache.config.remind===false)return {label:uiText('通勤天气'),value:'尚未开启',note:'可在「设置 → 通勤天气」选择城市'};
  const city=cache.config.city?.name||'通勤天气', data=cache.data;
  if(!data)return {label:city,value:'暂无预报',note:'等待天气服务更新'};
  const outlook=weatherOutlook(cache,schedule,now);
  const stamp=Number.isFinite(data.fetchedAt)?new Date(data.fetchedAt).toLocaleString(uiLocale(),{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'未知';
  const stale=cache.stale||(data.source?.id==='metno'?now>data.validUntil:now-data.fetchedAt>3600000);
  const probability=!stale&&outlook.end&&now<=outlook.end+15*60000&&outlook.probability!==null?'降雨 '+outlook.probability+'% · ':'';
  return {label:city,value:stale?'预报已过期':outlook.caption,note:probability+'更新于 '+stamp+' · '+(data.source?.id==='metno'?'MET Norway':'Open-Meteo')};
}

export function createPetBrief({document,readSchedule,readWeather,close}){
  const panel=document.getElementById('pet-office-brief'),island=document.getElementById('island');
  const label=document.getElementById('pet-brief-label'),value=document.getElementById('pet-brief-value'),note=document.getElementById('pet-brief-note');
  const back=document.getElementById('pet-brief-close');
  let view=null,cache=null,failed=false,loading=false,epoch=0,nextRead=0;
  function paint(now){
    const schedule=readSchedule();
    const data=view==='shift'?shiftBrief(schedule,now):failed?{label:uiText('通勤天气'),value:'暂时无法读取',note:'稍后重试'}:loading&&!cache?{label:uiText('通勤天气'),value:'读取中…',note:''}:commuteBrief(cache,schedule,now);
    label.textContent=data.label;value.textContent=data.value;note.textContent=data.note;
  }
  async function read(now){
    const token=epoch;loading=true;nextRead=now+60000;
    try{const result=await readWeather();if(epoch===token){cache=result;failed=false;}}
    catch{if(epoch===token)failed=true;}
    finally{if(epoch===token){loading=false;paint(Date.now());}}
  }
  function tick(){
    if(!view)return;
    const now=Date.now();
    if(view==='weather'&&!loading&&now>=nextRead)void read(now);
    paint(now);
  }
  function hide(){
    if(!view)return;
    view=null;epoch++;cache=null;loading=failed=false;panel.hidden=true;
    island.classList.remove('pet-brief-view');document.defaultView.removeEventListener('island-clock',tick);
  }
  function open(kind){
    hide();view=kind;nextRead=0;panel.hidden=false;island.classList.add('pet-brief-view');
    tick();document.defaultView.addEventListener('island-clock',tick);back.focus({preventScroll:true});
  }
  back.addEventListener('click',close);
  panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}});
  return {open,hide,get active(){return !!view;}};
}
