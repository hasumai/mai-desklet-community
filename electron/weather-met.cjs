'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {WeatherError}=require('./weather-errors.cjs');
const HOUR=3600000,SOURCE={id:'metno',name:'MET Norway',url:'https://api.met.no/',license:'https://creativecommons.org/licenses/by/4.0/',kind:'气象模式预报，非现场实测；已转换字段和时间',timezone:'Asia/Shanghai'};
const valid=(v,a,b)=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b;
const coordinate=v=>(Math.trunc(v*10000)/10000).toFixed(4);
function code(symbol){
 const s=String(symbol||'').replace(/_(day|night|polartwilight)$/,'');
 if(s.includes('thunder'))return 95;if(s.includes('sleet'))return 69;if(s.includes('snow'))return s.includes('shower')?85:73;if(s.includes('rain'))return s.includes('shower')?81:s.startsWith('heavy')?65:s.startsWith('light')?61:63;
 return ({clearsky:0,fair:1,partlycloudy:2,cloudy:3,fog:45})[s]??null;
}
function parse(raw,now){
 const p=raw?.properties,updatedAt=Date.parse(p?.meta?.updated_at),units=p?.meta?.units;
 if(!valid(updatedAt,now-12*HOUR,now+60000)||units?.air_temperature!=='celsius'||units?.precipitation_amount!=='mm'||!Array.isArray(p?.timeseries)||p.timeseries.length>300)throw new WeatherError('weather_data','备用天气预报不完整或已过期。');
 const points=p.timeseries.flatMap(r=>{const time=Date.parse(r?.time),d=r?.data?.instant?.details,h=r?.data?.next_1_hours,precip=h?.details?.precipitation_amount,prob=h?.details?.probability_of_precipitation;
  if(!valid(time,1,1e14)||!valid(d?.air_temperature,-100,70))throw new WeatherError('weather_data','备用天气预报格式无效。');
  if(!h)return [];if(!valid(precip,0,2000)||(prob!=null&&!valid(prob,0,100)))throw new WeatherError('weather_data','备用降水预报格式无效。');
  return [{time,temperature:d.air_temperature,code:code(h.summary?.symbol_code),symbol:String(h.summary?.symbol_code||'').slice(0,80),precipitation:precip,probability:prob??null}];
 });
 if(points.length<3||points.some((p,i)=>i&&p.time-points[i-1].time!==HOUR))throw new WeatherError('weather_data','备用逐小时预报不完整。');
 return {updatedAt,points};
}
function project(entry,now){
 if(!entry||!valid(entry.updatedAt,now-12*HOUR,now+60000)||!valid(entry.fetchedAt,now-12*HOUR,now+60000))throw new WeatherError('weather_data','备用天气预报已过期，请稍后刷新。');
 const point=entry.points.find(p=>p.time<=now&&now-p.time<HOUR);
 if(!point||entry.updatedAt<now-12*HOUR)throw new WeatherError('weather_data','备用天气预报已过期，请稍后刷新。');
 return {source:SOURCE,fetchedAt:entry.fetchedAt,validUntil:Math.min(entry.updatedAt+12*HOUR,entry.fetchedAt+12*HOUR),updatedAt:entry.updatedAt,current:{time:point.time,temperature:point.temperature,code:point.code,symbol:point.symbol},hours:entry.points.map(p=>({time:p.time+HOUR,precipitation:p.precipitation,probability:p.probability}))};
}
class MetWeather{
 constructor(service){this.s=service;this.entries=new Map();this.pending=new Map();this.file=path.join(service.directory,'met-cache.json');
  try{const saved=JSON.parse(fs.readFileSync(this.file,'utf8'));for(const [key,e]of saved.slice(-8)){if(!/^-?\d+\.\d{4},-?\d+\.\d{4}$/.test(key)||!valid(e.fetchedAt,service.now()-12*HOUR,service.now()+60000)||!valid(e.nextFetchAt,e.fetchedAt,e.fetchedAt+7*24*HOUR)||!Array.isArray(e.points))continue;const validPoints=e.points.every(p=>valid(p.time,1,1e14)&&valid(p.temperature,-100,70)&&(p.code===null||valid(p.code,0,99))&&valid(p.precipitation,0,2000)&&(p.probability===null||valid(p.probability,0,100)));if(validPoints){project(e,service.now());this.entries.set(key,e);}}}catch{}
 }
 save(){const tmp=this.file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(tmp,JSON.stringify([...this.entries].slice(-8)));fs.renameSync(tmp,this.file);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}}
 async get(location,signal){
  signal?.throwIfAborted();const key=coordinate(location.latitude)+','+coordinate(location.longitude),now=this.s.now(),cached=this.entries.get(key);
  if(cached&&now<cached.nextFetchAt)return project(cached,now);
  let active=this.pending.get(key);if(active?.controller.signal.aborted)active=null;
  if(!active){
   const controller=new AbortController(),generation=this.s.generation;active={controller,users:0,settled:false};
   const work=async()=>{const url=new URL('https://api.met.no/weatherapi/locationforecast/2.0/compact');const [lat,lon]=key.split(',');url.searchParams.set('lat',lat);url.searchParams.set('lon',lon);
    const headers={'User-Agent':'IslandDesktop/0.3.0 (Windows desktop weather)'};if(cached?.lastModified)headers['If-Modified-Since']=cached.lastModified;
    const result=await this.s.request(url,controller.signal,{headers,metadata:true,allow304:!!cached});
    controller.signal.throwIfAborted();if(this.s.closed||generation!==this.s.generation)throw new WeatherError('weather_cancelled','天气设置已变更，请重试。');
    const stamp=this.s.now(),expires=Date.parse(result.expires),entry=result.status===304?{...cached}:{...parse(result.data,stamp),fetchedAt:stamp};
    entry.nextFetchAt=Math.max(stamp+3*HOUR,Number.isFinite(expires)?expires:0);entry.lastModified=result.lastModified||cached?.lastModified||'';
    const value=project(entry,stamp);this.entries.delete(key);this.entries.set(key,entry);while(this.entries.size>8)this.entries.delete(this.entries.keys().next().value);try{this.save();}catch{}return value;
   };
   active.promise=work().finally(()=>{active.settled=true;if(this.pending.get(key)===active)this.pending.delete(key);});this.pending.set(key,active);
  }
  active.users++;return new Promise((resolve,reject)=>{let finished=false;const finish=(fn,value)=>{if(finished)return;finished=true;signal?.removeEventListener('abort',abort);active.users--;if(!active.users&&!active.settled)active.controller.abort();fn(value);};const abort=()=>finish(reject,new WeatherError('weather_cancelled','天气查询已取消。'));signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();active.promise.then(v=>finish(resolve,v),e=>finish(reject,e));});
 }
}
module.exports={MetWeather,parseMet:parse,projectMet:project,MET_SOURCE:SOURCE};
