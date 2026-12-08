'use strict';
const {city,forecast,fresh}=require('./weather-data.cjs');
const source={name:'Open-Meteo',url:'https://open-meteo.com/',kind:'气象模式数据，非现场实测',timezone:'Asia/Shanghai'};
const normalize=s=>s.trim().toLowerCase().replace(/[市县]$/u,'');
function validQuery(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='city')||typeof input.city!=='string'||input.city.length>80||/[\x00-\x1f<>/:\\]/.test(input.city))throw Error('天气查询参数无效');
 return input.city.trim();
}
function output(location,data,now){
 return {ok:true,source:data.source||source,location,queriedAt:new Date(now).toISOString(),fetchedAt:new Date(data.fetchedAt).toISOString(),current:{...data.current,time:new Date(data.current.time).toISOString(),codeSystem:data.source?.id==='metno'?'WMO approximate mapping from MET symbol':'WMO',temperatureUnit:'°C'},hours:data.hours.filter(h=>h.time>=Math.floor(now/3600000)*3600000).slice(0,48).map(h=>({...h,time:new Date(h.time).toISOString()})),units:{probability:'%',precipitation:'mm'},note:'逐小时降水量对应该时间点之前一小时；仅按返回的时间范围回答。probability 为 null 表示未提供概率，不能当成 0%。所有显示时间转换为北京时间。'};
}
async function queryWeather(service,input,signal){
 const query=validQuery(input),generation=service.generation;
 const guard=()=>{signal?.throwIfAborted();if(service.closed||generation!==service.generation)throw Error('天气设置已变更，请重试');};
 guard();
 // On-demand reads never enable reminders or replace the user's saved city.
 const cache=service.assistantWeatherCache??=new Map();
 const key=generation+':'+normalize(query),saved=cache.get(key);
 if(saved&&fresh(saved.data,service.now()))return output(saved.location,saved.data,service.now());
 let location=!query?service.config.city:null;
 if(!query&&!location)return {ok:false,code:'city_required',message:'请告诉我需要查询的城市。'};
 if(query&&service.config.city&&normalize(service.config.city.name.split(' · ')[0])===normalize(query))location=service.config.city;
 if(!location){
  const url=service.url('search');url.searchParams.set('name',query);url.searchParams.set('count','8');url.searchParams.set('language','zh');
  const result=await service.request(url,signal);guard();
  const locations=(Array.isArray(result.results)?result.results:[]).slice(0,8).flatMap(r=>{try{return [city({name:[r.name,r.admin1,r.country].filter(v=>typeof v==='string').filter((v,i,a)=>a.indexOf(v)===i).join(' · ').slice(0,120),latitude:r.latitude,longitude:r.longitude})];}catch{return [];}});
  const unique=[...new Map(locations.map(r=>[r.latitude+':'+r.longitude,r])).values()];
  // Localized names can hide an exact alias (Guangzhou also names a Jiangxi village).
  // Never pick a different place solely because its untranslated name matches.
  if(unique.length===1)location=unique[0];
  else return unique.length?{ok:false,code:'ambiguous_city',message:'存在同名地区，请用户补充省份或国家，不要自行猜测。',candidates:unique.map(r=>r.name)}:{ok:false,code:'city_not_found',message:'未找到城市，请补充城市名称或英文名。'};
 }
 guard();let data;
 if(JSON.stringify(location)===JSON.stringify(service.config.city)&&fresh(service.cache,service.now()))data=service.cache;
 else{
  data=await service.forecastAt(location,signal);guard();
 }
 cache.delete(key);cache.set(key,{location,data});while(cache.size>8)cache.delete(cache.keys().next().value);
 return output(location,data,service.now());
}
module.exports={queryWeather,validQuery};
