'use strict';
const HOUR=3600000, FRESH=HOUR;
const number=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function city(value){
 if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.length>120||!number(value.latitude,-90,90)||!number(value.longitude,-180,180))throw Error('请选择有效城市');
 const place={name:value.name.trim(),latitude:value.latitude,longitude:value.longitude};
 if(typeof value.timezone==='string'&&value.timezone.length<=80){
  try{place.timezone=new Intl.DateTimeFormat('en',{timeZone:value.timezone}).resolvedOptions().timeZone;}catch{}
 }
 return place;
}
function forecast(raw,now){
 const c=raw?.current,h=raw?.hourly;
 if(!c||!number(c.time,1,1e11)||!number(c.temperature_2m,-100,70)||!number(c.weather_code,0,99)||!Array.isArray(h?.time)||h.time.length<3||h.time.length>200)throw Error('天气数据不完整');
 const hours=h.time.map((time,i)=>({time:time*1000,probability:h.precipitation_probability?.[i],precipitation:h.precipitation?.[i]}));
 if(hours.some((r,i)=>!number(r.time,1,1e14)||(i&&r.time-hours[i-1].time!==HOUR)||!number(r.probability,0,100)||!number(r.precipitation,0,2000)))throw Error('天气数据不完整');
 if(Math.abs(now-c.time*1000)>90*60000)throw Error('天气数据已过期');
 return {fetchedAt:now,current:{time:c.time*1000,temperature:c.temperature_2m,code:c.weather_code},hours};
}
function fresh(data,now){const age=data?.source?.id==='metno'?12*HOUR:FRESH;return !!data&&number(data.fetchedAt,now-age,now+60000)&&(data.source?.id!=='metno'||number(data.validUntil,now,now+12*HOUR))&&number(data.current?.time,now-90*60000,now+60000);}
const {commuteRisk}=require('../src/commute-window.mjs');
function commute(data,end,now,minutes){
 return fresh(data,now)?commuteRisk(data.hours,end,minutes):null;
}
module.exports={city,forecast,fresh,commute};
