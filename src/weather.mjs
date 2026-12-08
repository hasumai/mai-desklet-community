import { uiText, uiLocale } from './locale.mjs';
import {commuteMinutes,commuteRisk,commuteLengths} from './commute-window.mjs';
import { beijingDate, scheduleForDate, nextWorkDate } from './model.mjs';

export function departure(finance,now=Date.now(),early=false){
 // Include yesterday only for a shift ending at midnight (24:00).
 for(const date of [beijingDate(now-86400000),beijingDate(now)]){
  const last=scheduleForDate(finance,date).at(-1);if(!last)continue;
  const end=Date.parse(date+'T00:00:00+08:00')+last[1]*1000;
  if(now>=end-(early?600000:0)&&now-end<=15*60000)return {date,end};
 }
 return null;
}
const description=code=>!Number.isFinite(code)?'天气情况未知':code===0?'晴':code<=3?'多云':code<=48?'有雾':code<=67?'有雨':code<=77?'有雪':code<=82?'阵雨':code<=86?'阵雪':'雷雨';
const zone = 'Asia/Shanghai';
const clocks = new Map(), days = new Map();
function formatAt(time, timezone, dayOnly) {
 const cache=dayOnly?days:clocks;
 if(!cache.has(timezone))cache.set(timezone,new Intl.DateTimeFormat(uiLocale(),dayOnly?{timeZone:timezone,month:'2-digit',day:'2-digit'}:{timeZone:timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
 return cache.get(timezone).format(time);
}
const clock=time=>formatAt(time,zone,false);
function timeRange(start,end,timezone,withDate=false){
 const first=formatAt(start,timezone,true),last=formatAt(end,timezone,true);
 return (withDate?first+' ':'')+formatAt(start,timezone,false)+'–'+(first===last?'':last+' ')+formatAt(end,timezone,false);
}
export function weatherOutlook(state,finance,now=Date.now(),limit=6,date=beijingDate(now)){
 const today=beijingDate(now),last=scheduleForDate(finance,date).at(-1),end=last?Date.parse(date+'T00:00:00+08:00')+last[1]*1000:null;
 const fresh=state.config.enabled&&state.data&&!state.stale&&(state.data.source?.id==='metno'?now<=state.data.validUntil:now-state.data.fetchedAt<=3600000);
 const hours=fresh?(state.data.hours||[]):[],minutes=commuteMinutes(state.config.commuteMinutes);
 const risk=end===null?null:commuteRisk(hours,end,minutes);
 const forecastEnd=hours.at(-1)?.time;
 const beyond=end!==null&&date!==today&&fresh&&Number.isFinite(forecastEnd)&&end+minutes*60000>forecastEnd;
 const caption=!last?'今日休息':date===today&&now>end+15*60000?'今日已下班':beyond?'超出当前预报范围':!risk?'通勤预报待更新':risk.rain?'下班记得带伞':risk.probability===null?'通勤暂无预计降水':'通勤降雨风险低';
 const visible=hours.filter(h=>h.time>now&&(date===today||beijingDate(h.time-1)===date||(end!==null&&h.time>end&&h.time-3600000<end+minutes*60000)));
 return {date,end,until:end===null?null:end+minutes*60000,probability:risk?.probability??null,rain:risk?.rain??false,caption,hours:visible.slice(0,limit)};
}
export function createWeather({document,core,api,onOpen,now=Date.now}){
 const win=document.defaultView;let state={config:{enabled:false,remind:true,provider:'personal',city:null,hasKey:false},data:null,stale:true,error:''},disposed=false,nextTick=0,busy=false,editingBusy=false,refreshing=false,generation=0,loaded=false,loadError='';const waitingViews=new Set();let activeRoot=null;
 const node=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls||'';if(text!==undefined)e.textContent=text;return e;};
 const message=e=>String(e?.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');
 const quick=document.getElementById('work-weather');if(quick)quick.onclick=onOpen;
 const rainLink=document.getElementById('work-rain');if(rainLink)rainLink.onclick=onOpen;
 function updateQuick(){if(rainLink){
   const when=now(), outlook=state.config.enabled && state.config.remind && !state.stale && state.data ? weatherOutlook(state,core.snapshot().finance,when) : null;
   rainLink.hidden=!(outlook?.rain && when>=outlook.end-3600000 && when<=outlook.end+15*60000);
  }
  if(!quick)return;const c=state.config,d=state.data;quick.textContent=c.enabled&&d?uiText("通勤天气 · {0}°{1}", Math.round(d.current.temperature), state.stale?' · 旧预报':''):uiText('通勤天气');quick.title=c.enabled?`${c.city?.name||''} · ${state.error||'通勤天气与带伞提醒'}`:uiText('选择城市，开启通勤天气');}
 function accept(s){state=s;loaded=true;loadError='';updateQuick();activeRoot?.refreshWeather?.();}
 async function tick(){
  if(disposed||busy||editingBusy||refreshing||!api||now()<nextTick)return;nextTick=now()+60000;busy=true;const version=generation;
  try{const snapshot=await api.snapshot();if(disposed||version!==generation)return;accept(snapshot);if(snapshot.config.enabled&&snapshot.config.remind){const due=departure(core.snapshot().finance,now(),snapshot.config.earlyReminder);if(due){const result=await api.check(due);if(!disposed&&version===generation&&result.remind)core.remind?.('weather-due',{end:due.end,until:due.end+commuteMinutes(snapshot.config.commuteMinutes)*60000});}}}catch(e){if(!loaded)loadError=message(e);}finally{busy=false;for(const root of waitingViews){if(root.isConnected)root.replaceWith(render());}waitingViews.clear();}
 }
 function render(){
  if(activeRoot){activeRoot.refreshWeather?.();return activeRoot;}
  const root=node('section','ow-weather'),heading=node('div','ow-settings-heading');heading.append(node('h3','sr-only',uiText('通勤天气')));root.append(heading);
  if(!api){root.append(node('p','ow-muted',uiText('请在桌面版设置天气')));return root;}
  if(!loaded){root.append(node('p','ow-muted',loadError||uiText('读取设置…')));if(loadError){const retry=node('button','ow-button',uiText('重试'));retry.onclick=()=>{nextTick=0;waitingViews.add(root);void tick();};root.append(retry);}else waitingViews.add(root);return root;}
  const status=node('p','ow-settings-status');status.setAttribute('role','status');
  const summary=node('div','ow-weather-summary');let credit,license,showDay=false,selectedHour=null,previewNext=false;
  function paint(){
   summary.replaceChildren();const c=state.config,d=state.data,hero=node('div','ow-weather-now');hero.append(node('strong','',c.city?.name||uiText('选择你的城市')));
   if(c.enabled&&d){hero.append(node('span','ow-weather-degree',`${Math.round(d.current.temperature)}°`),node('span','ow-muted',description(d.current.code)+(state.stale?uiText(' · 旧预报'):'')));hero.title=uiText("更新于 {0}", clock(d.fetchedAt));}
   else if(c.enabled || c.city)hero.append(node('span','ow-muted',c.enabled?uiText('等待天气'):uiText('天气已关闭')));
   summary.append(hero);
   if(c.enabled){
    const when=now(),finance=core.snapshot().finance,today=beijingDate(when),next=nextWorkDate(finance,today);
    const outlook=weatherOutlook(state,finance,when,24,previewNext&&next?next:today);
    const commute=node('div','ow-weather-commute');
    const otherZone=c.city?.timezone&&c.city.timezone!==zone?c.city.timezone:null;
    const period=outlook.end===null?'今日安排':timeRange(outlook.end,outlook.until,zone,!!otherZone||previewNext);
    commute.append(node('span','ow-muted',(otherZone?uiText('北京 '):'')+period),node('strong','',outlook.caption));
    if(otherZone&&outlook.end!==null)commute.append(node('span','ow-muted',uiText('城市当地 ')+timeRange(outlook.end,outlook.until,otherZone,true)));
    if(outlook.probability!==null)commute.append(node('span','ow-muted',uiText("降雨概率 {0}%", outlook.probability)));
    if(next){
     const toggle=node('button','ow-text-button',previewNext?uiText('返回今天'):uiText('下个工作日'));toggle.type='button';toggle.dataset.commuteNext='';toggle.setAttribute('aria-pressed',String(previewNext));toggle.title=next;
     toggle.onclick=()=>{previewNext=!previewNext;selectedHour=null;showDay=false;paint();summary.querySelector('[data-commute-next]')?.focus({preventScroll:true});};commute.append(toggle);
    }
    summary.append(commute);
    if(!outlook.hours.length)selectedHour=null;
    if(outlook.hours.length){const trend=node('div','ow-weather-trend'),amount=outlook.hours.some(h=>!Number.isFinite(h.probability)),max=Math.max(.1,...outlook.hours.map(h=>h.precipitation));trend.setAttribute('aria-label',amount?uiText('未来时段降水量'):uiText('未来时段降雨概率'));const hours=outlook.hours.slice(0,showDay?24:6);if(otherZone)trend.title=uiText('逐时图使用北京时间，点时段可查看城市当地时间');
     if(!hours.some(h=>h.time===selectedHour))selectedHour=null;
     for(const h of hours){const item=node('button','ow-weather-hour'),bar=node('i');item.type='button';item.dataset.hour=h.time;
      if(outlook.end!==null&&outlook.until>h.time-3600000&&outlook.end<h.time){item.classList.add('commute-hour');item.setAttribute('aria-label',uiText('通勤时段 ')+clock(h.time)+'，'+(amount?h.precipitation+uiText(' 毫米'):h.probability+'%'));}
      item.setAttribute('aria-pressed',String(selectedHour===h.time));bar.style.setProperty('--rain',Math.max(0,Math.min(100,amount?h.precipitation/max*100:h.probability))+'%');item.title=uiText('查看 ')+clock(h.time)+uiText(' 的逐时预报');item.onclick=()=>{selectedHour=selectedHour===h.time?null:h.time;paint();summary.querySelector('[data-hour="'+h.time+'"]')?.focus({preventScroll:true});};item.append(node('span','',clock(h.time)),bar,node('span','',amount?h.precipitation+' mm':h.probability+'%'));trend.append(item);}summary.append(trend);
     const slot=hours.find(h=>h.time===selectedHour);if(slot){const start=slot.time-3600000;const day=new Date(start).toLocaleDateString(uiLocale(),{month:'numeric',day:'numeric',timeZone:'Asia/Shanghai'});const info=node('p','ow-weather-hour-detail',(otherZone?uiText('北京 '):'')+day+' '+timeRange(start,slot.time,zone)+uiText(' · 降水 ')+slot.precipitation+' mm'+(Number.isFinite(slot.probability)?uiText(' · 概率 ')+slot.probability+'%':''));if(otherZone)info.append(node('span','ow-weather-local',uiText('城市当地 ')+timeRange(start,slot.time,otherZone,true)));info.setAttribute('role','status');summary.append(info);}
     if(outlook.hours.length>6){const toggle=node('button','ow-text-button',showDay?uiText('收起预报'):uiText('更多时段'));toggle.type='button';toggle.dataset.forecastRange='';toggle.setAttribute('aria-expanded',String(showDay));toggle.onclick=()=>{showDay=!showDay;paint();summary.querySelector('[data-forecast-range]')?.focus({preventScroll:true});};summary.append(toggle);}
    }
   }if(state.error)summary.append(node('small','ow-weather-error',state.error));if(credit)credit.textContent=d?.source?.id==='metno'?'MET Norway':'Open-Meteo';if(license)license.hidden=d?.source?.id!=='metno';
  }
  paint();root.append(summary);
  const settings=node('details','ow-weather-settings');settings.open=!state.config.enabled||!state.config.city;settings.append(node('summary','',uiText('城市与提醒')));root.append(settings);
  const form=node('form','ow-weather-form'),toggles=node('div','ow-toolbar');
  function toggle(text,checked){const label=node('label','ow-weather-toggle'),input=node('input');input.type='checkbox';input.checked=checked;label.append(input,node('span','',text));toggles.append(label);return input;}
  const enabled=toggle('显示天气',state.config.enabled),remind=toggle('下班带伞提醒',state.config.remind);form.append(toggles);
  const commuteSettings=node('div','ow-toolbar ow-commute-settings');
  const lengthLabel=node('label','ow-weather-toggle',uiText('通勤时长')),length=node('select');length.setAttribute('aria-label',uiText('通勤时长'));
  for(const minutes of commuteLengths){const option=node('option','',minutes+uiText(' 分钟'));option.value=String(minutes);length.append(option);}
  length.value=String(commuteMinutes(state.config.commuteMinutes));lengthLabel.append(length);
  const early=toggle('提前 10 分钟',state.config.earlyReminder===true);early.disabled=!remind.checked;
  remind.onchange=()=>{early.disabled=!remind.checked;};
  commuteSettings.append(lengthLabel);form.append(commuteSettings);
  const search=node('div','ow-toolbar'),query=node('input');query.type='search';query.placeholder=uiText('搜索城市');query.setAttribute('aria-label',uiText('搜索城市'));query.maxLength=80;
  const searchButton=node('button','ow-button',uiText('搜索'));searchButton.type='button';search.append(query,searchButton);form.append(search);
  const recent=node('div','ow-toolbar ow-weather-recent');recent.setAttribute('aria-label',uiText('最近城市'));form.append(recent);
  function paintRecent(){
   recent.replaceChildren();const c=state.config;
   for(const place of c.recentCities||[]){
    if(place.latitude===c.city?.latitude&&place.longitude===c.city?.longitude)continue;
    const button=node('button','ow-text-button',place.name.split(' · ')[0]);button.type='button';button.title=uiText('切换至 ')+place.name;
    button.onclick=async()=>{
     if(editingBusy)return;lock(true);generation++;refreshing=false;refresh.removeAttribute('aria-busy');searchId++;results.replaceChildren();delete query.dataset.cityEscape;
     try{
      accept(await api.configure({enabled:c.enabled,remind:c.remind,provider:c.provider,city:place}));
      chosen=state.config.city;selected.textContent=uiText('已选择：')+chosen.name;query.value='';paintRecent();
      accept(await api.refresh());status.textContent=state.error||uiText('已切换城市');nextTick=0;
     }catch(error){status.textContent=message(error);}finally{lock(false);query.focus();void tick();}
    };recent.append(button);
   }
   recent.hidden=!recent.childElementCount;
  }
  const results=node('div','ow-weather-cities');results.setAttribute('aria-label',uiText('城市搜索结果'));form.append(results);
  let chosen=state.config.city,searchId=0;const selected=node('div','ow-muted',chosen?uiText('已选择：')+chosen.name:'');form.append(selected);paintRecent();
  const options=node('details','ow-weather-options');options.append(node('summary','',uiText('天气来源')));
  const provider=node('select');provider.setAttribute('aria-label',uiText('天气服务'));for(const [value,text]of [['personal','个人免费 · Open-Meteo'],['licensed','自有商用密钥 · Open-Meteo']]){const o=node('option','',text);o.value=value;provider.append(o);}provider.value=state.config.provider;
  const key=node('input');key.type='password';key.autocomplete='off';key.placeholder=state.config.hasKey?uiText('已保存密钥；留空保留'):uiText('天气服务密钥');key.setAttribute('aria-label',uiText('天气服务密钥'));key.maxLength=512;
  const clear=node('input');clear.type='checkbox';const clearLabel=node('label','ow-weather-toggle');clearLabel.append(clear,node('span','',uiText('清除已存密钥')));
  const source=node('button','ow-text-button',uiText('Open-Meteo · 来源与使用条款'));source.type='button';source.onclick=()=>void api.source?.();source.title=uiText('天气数据 © Open-Meteo · CC BY 4.0');
  const fallback=node('input');fallback.type='checkbox';fallback.checked=state.config.metFallback===true;fallback.setAttribute('aria-label',uiText('同意 MET Norway 条款并启用备用源'));const fallbackLabel=node('label','ow-weather-toggle');fallbackLabel.append(fallback,node('span','',uiText('启用备用源 · MET Norway')));fallbackLabel.title=uiText('勾选表示已阅读并同意 MET Norway 条款；主接口连接失败时查询备用源，仅发送城市坐标和应用名称。');const metTerms=node('button','ow-text-button',uiText('备用源条款'));metTerms.type='button';metTerms.onclick=()=>void api.source?.('metno');
  options.append(provider,key,clearLabel,node('small','ow-muted',uiText('个人免费接口仅供非商业使用。商用需配置已授权密钥。')),source,fallbackLabel,metTerms);form.append(options);
  remind.title=uiText('按北京时间和最后一段排班检查通勤雨雪');
  const actions=node('div','ow-toolbar ow-weather-actions'),save=node('button','ow-primary',uiText('保存')),refresh=node('button','ow-button ow-weather-refresh',uiText('刷新天气'));save.type='submit';refresh.type='button';actions.append(save);form.append(actions);settings.append(form);const footer=node('div','ow-weather-footer');footer.append(refresh);credit=node('button','ow-text-button',state.data?.source?.id==='metno'?'MET Norway':'Open-Meteo');credit.type='button';credit.title=uiText('天气来源与使用条款');credit.onclick=()=>void api.source?.(state.data?.source?.id==='metno'?'metno':undefined);license=node('button','ow-text-button','CC BY 4.0');license.type='button';license.hidden=state.data?.source?.id!=='metno';license.title=uiText('基于 MET Norway 预报，字段和时间已转换');license.onclick=()=>void api.source?.('met-license');footer.append(credit,license);root.append(footer,status);
  async function find(){if(editingBusy)return;const id=++searchId;query.dataset.cityEscape='';searchButton.disabled=true;status.textContent=uiText('搜索中…');try{const list=await api.search(query.value);if(id!==searchId||disposed)return;results.replaceChildren();for(const place of list){const b=node('button','ow-weather-city',place.name);b.type='button';b.onclick=()=>{chosen=place;selected.textContent=uiText('已选择：')+place.name;results.replaceChildren();delete query.dataset.cityEscape;query.focus();};results.append(b);}status.textContent=list.length?'':uiText('没有找到，请尝试拼音或英文城市名');}catch(e){if(id===searchId&&!disposed)status.textContent=message(e);}finally{if(id===searchId){searchButton.disabled=editingBusy;query.toggleAttribute('data-city-escape',!!results.childElementCount);}}}
  function dismissCities(){delete query.dataset.cityEscape;searchId++;results.replaceChildren();status.textContent='';searchButton.disabled=editingBusy;query.focus();}
  results.onkeydown=e=>{
   const options=[...results.children],index=options.indexOf(e.target);if(index<0)return;
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dismissCities();}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const step=e.key==='ArrowDown'?1:-1;const target=index+step;target<0?query.focus():options[Math.min(target,options.length-1)].focus();}
  };
  query.oninput=()=>{delete query.dataset.cityEscape;searchId++;results.replaceChildren();searchButton.disabled=editingBusy;};
  searchButton.onclick=()=>void find();query.onkeydown=e=>{if(e.isComposing||e.keyCode===229)return;if(e.key==='ArrowDown'&&results.firstElementChild){e.preventDefault();results.firstElementChild.focus();}if(e.key==='Escape'&&(results.childElementCount||searchButton.disabled)){e.preventDefault();e.stopPropagation();dismissCities();}if(e.key==='Enter'){e.preventDefault();void find();}};
  function lock(value){editingBusy=value;root.setAttribute('aria-busy',String(value));for(const control of root.querySelectorAll('button,input,select'))control.disabled=value;early.disabled=value||!remind.checked;}
  form.onsubmit=async e=>{e.preventDefault();if(editingBusy)return;lock(true);generation++;refreshing=false;refresh.removeAttribute('aria-busy');searchId++;try{accept(await api.configure({enabled:enabled.checked,remind:remind.checked,commuteMinutes:Number(length.value),earlyReminder:early.checked,provider:provider.value,city:chosen,key:key.value,clearKey:clear.checked,metFallback:fallback.checked}));key.value='';clear.checked=false;paintRecent();status.textContent=uiText('已保存');accept(await api.refresh());paint();settings.open=!state.config.enabled;nextTick=0;}catch(error){status.textContent=message(error);}finally{lock(false);void tick();}};
  refresh.onclick=async()=>{
   if(editingBusy||refreshing)return;
   const version=++generation,queryVersion=searchId;refreshing=true;refresh.disabled=true;refresh.setAttribute('aria-busy','true');
   try{
    const result=await api.refresh();
    if(disposed||version!==generation)return;
    accept(result);
    if(queryVersion===searchId)status.textContent=state.error||(!state.config.enabled?uiText('请先保存并开启天气'):state.stale?uiText('暂时没有新天气'):uiText('已更新'));
   }catch(e){if(!disposed&&version===generation&&queryVersion===searchId)status.textContent=message(e);}
   finally{if(version===generation){refreshing=false;refresh.disabled=false;refresh.removeAttribute('aria-busy');}}
  };
  root.refreshWeather=paint;activeRoot=root;return root;
 }
 win.addEventListener('island-clock',tick);void tick();
 return {render,tick,get interactionBusy(){return editingBusy;},dispose(){disposed=true;win.removeEventListener('island-clock',tick);if(quick)quick.onclick=null;if(rainLink)rainLink.onclick=null;}};
}
