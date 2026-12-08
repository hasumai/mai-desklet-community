'use strict';
const fs=require('node:fs'),path=require('node:path'),{randomUUID}=require('node:crypto');
const {city,forecast,fresh,commute}=require('./weather-data.cjs');
const {WeatherError}=require('./weather-errors.cjs');
const {MetWeather}=require('./weather-met.cjs');
const {commuteMinutes,commuteLengths}=require('../src/commute-window.mjs');
function recentCities(current,history){
 const cities=[];
 for(const item of [current,...(Array.isArray(history)?history.slice(0,5):[])]){
  if(!item)continue;
  try{const place=city(item);if(!cities.some(c=>c.latitude===place.latitude&&c.longitude===place.longitude))cities.push(place);}catch{}
 }
 return cities.slice(0,5);
}
function atomic(file,data){const temp=file+'.'+randomUUID()+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(data));fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}}
class WeatherService{
 constructor({electron,directory,trusted,fetchImpl=null,now=Date.now,autoStart=true}){
  this.e=electron;this.directory=directory;this.fetch=fetchImpl||(electron.net?.fetch?((...args)=>electron.net.fetch(...args)):fetch);this.now=now;this.controllers=new Set();this.handlers=[];this.generation=0;this.pending=null;this.closed=false;this.lastSearch=-Infinity;this.lastFetch=-Infinity;this.error='';this.cache=null;
  fs.mkdirSync(directory,{recursive:true});this.file=path.join(directory,'weather.json');
  this.config={enabled:false,remind:true,provider:'personal',city:null,key:'',claimed:[],metFallback:false,commuteMinutes:60,earlyReminder:false,recentCities:[]};
  try{const saved=JSON.parse(fs.readFileSync(this.file,'utf8'));this.config={...this.config,commuteMinutes:commuteMinutes(saved.commuteMinutes),earlyReminder:saved.earlyReminder===true,recentCities:recentCities(saved.city,saved.recentCities),enabled:saved.enabled===true,remind:saved.remind!==false,provider:saved.provider==='licensed'?'licensed':'personal',city:saved.city?city(saved.city):null,key:typeof saved.key==='string'?saved.key:'',claimed:Array.isArray(saved.claimed)?saved.claimed.filter(x=>typeof x==='string').slice(-30):[]};}catch{}
  try{this.config.metFallback=JSON.parse(fs.readFileSync(this.file,'utf8')).metFallback===true;}catch{}
  try{const data=JSON.parse(fs.readFileSync(path.join(directory,'cache.json'),'utf8'));if(JSON.stringify(data.city)===JSON.stringify(this.config.city)&&data.provider===this.config.provider&&(data.data?.source?.id!=='metno'||this.config.metFallback)&&fresh(data.data,this.now()))this.cache=data.data;}catch{}
  this.met=new MetWeather(this);this.primaryRetryAt=0;
  for(const [name,fn]of Object.entries({source:p=>this.e.shell.openExternal(p==='metno'?'https://api.met.no/doc/TermsOfService':p==='met-license'?'https://creativecommons.org/licenses/by/4.0/':'https://open-meteo.com/en/terms'),snapshot:()=>this.snapshot(),configure:p=>this.configure(p),search:p=>this.search(p),refresh:()=>this.refresh(),check:p=>this.check(p)})){const channel='island:weather-'+name;this.handlers.push(channel);electron.ipcMain.handle(channel,(event,p,...extra)=>{if(!trusted(event)||extra.length)throw Error('请求来源无效');return fn(p);});}
  if(autoStart){this.timer=setInterval(()=>void this.refresh(),30*60000);this.timer.unref?.();void this.refresh();}
 }
 snapshot(){const {key,claimed,...config}=this.config;return {config:{...config,hasKey:!!key},data:this.config.enabled?this.cache:null,stale:!fresh(this.cache,this.now()),error:this.error};}
 configure(p){
  if(!p||typeof p.enabled!=='boolean'||typeof p.remind!=='boolean'||!['personal','licensed'].includes(p.provider))throw Error('天气设置无效');
  const next={...this.config,enabled:p.enabled,remind:p.remind,provider:p.provider,city:p.city?city(p.city):null};
  if(p.commuteMinutes!==undefined){if(!commuteLengths.includes(p.commuteMinutes))throw Error('通勤时长无效');next.commuteMinutes=p.commuteMinutes;}
  if(p.earlyReminder!==undefined){if(typeof p.earlyReminder!=='boolean')throw Error('提醒时间无效');next.earlyReminder=p.earlyReminder;}
  next.recentCities=recentCities(next.city,this.config.recentCities);
  if(p.metFallback!==undefined){if(typeof p.metFallback!=='boolean')throw Error('备用天气设置无效');next.metFallback=p.metFallback;}
  if(p.clearKey)next.key='';
  if(p.key){if(typeof p.key!=='string'||p.key.length>512||!p.key.trim())throw Error('天气密钥无效');if(!this.e.safeStorage.isEncryptionAvailable())throw Error('系统密钥保护不可用');next.key=this.e.safeStorage.encryptString(p.key.trim()).toString('base64');}
  if(next.enabled&&(!next.city||(next.provider==='licensed'&&!next.key)))throw Error(next.city?'请填写天气服务密钥':'请先选择城市');
  atomic(this.file,next);const changed=JSON.stringify(next.city)!==JSON.stringify(this.config.city)||next.provider!==this.config.provider||next.key!==this.config.key||next.metFallback!==this.config.metFallback;
  this.generation++;for(const c of this.controllers)c.abort();this.pending=null;this.config=next;this.error='';if(changed){this.cache=null;this.lastFetch=-Infinity;this.primaryRetryAt=0;}return this.snapshot();
 }
 url(kind){const licensed=this.config.provider==='licensed',host=kind==='search'?'geocoding-api':'api',u=new URL(`https://${licensed?'customer-':''}${host}.open-meteo.com/v1/${kind==='search'?'search':'forecast'}`);if(licensed){if(!this.config.key)throw Error('请先保存天气服务密钥');try{u.searchParams.set('apikey',this.e.safeStorage.decryptString(Buffer.from(this.config.key,'base64')));}catch{throw Error('天气密钥不可读取，请重新保存');}}return u;}
 async request(url,signal,{headers={},metadata=false,allow304=false}={}){
  const c=new AbortController();this.controllers.add(c);const timer=setTimeout(()=>c.abort(),12000);timer.unref?.();
  const abort=()=>c.abort();signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)c.abort();
  const label=url.pathname.includes('/search')?'城市查询':url.hostname==='api.met.no'?'备用天气预报':'天气预报';
  try{c.signal.throwIfAborted();const response=await this.fetch(url.href,{signal:c.signal,redirect:'error',headers:{Accept:'application/json',...headers}});const meta={status:response.status,expires:response.headers.get('Expires'),lastModified:response.headers.get('Last-Modified')};if(response.status===304&&allow304){await response.body?.cancel();c.signal.throwIfAborted();return meta;}
   if(!response.ok){await response.body?.cancel();const code=[401,403].includes(response.status)?'weather_auth':response.status===429?'weather_rate_limit':response.status>=500?'weather_server':'weather_http';throw new WeatherError(code,`${label}服务返回 ${response.status}，${code==='weather_auth'?'请检查服务授权':code==='weather_rate_limit'?'请稍后重试':'暂不可用'}。`);}let size=0,text='';const decoder=new TextDecoder();for await(const chunk of response.body){size+=chunk.length;if(size>512*1024)throw new WeatherError('weather_data',`${label}响应过大。`);text+=decoder.decode(chunk,{stream:true});}c.signal.throwIfAborted();text+=decoder.decode();let data;try{data=JSON.parse(text);}catch{throw new WeatherError('weather_data',`${label}数据格式无效。`);}return metadata?{...meta,data}:data;
  }catch(e){if(e instanceof WeatherError)throw e;if(signal?.aborted)throw new WeatherError('weather_cancelled','天气查询已取消。');if(c.signal.aborted||e.cause?.code==='UND_ERR_CONNECT_TIMEOUT')throw new WeatherError('weather_timeout',`${label}连接超时。`);throw new WeatherError('weather_network',`${label}连接暂不可用，请检查网络。`);}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);this.controllers.delete(c);}
 }
 async forecastAt(location,signal){
  const generation=this.generation;const guard=()=>{signal?.throwIfAborted();if(this.closed||generation!==this.generation)throw new WeatherError('weather_cancelled','天气设置已变更，请重试。');};guard();
  if(this.config.metFallback&&this.now()<this.primaryRetryAt)return this.met.get(location,signal);
  try{const url=this.url('forecast');for(const [k,v]of Object.entries({latitude:location.latitude,longitude:location.longitude,current:'temperature_2m,weather_code',hourly:'precipitation_probability,precipitation',forecast_days:3,timeformat:'unixtime',timezone:'Asia/Shanghai'}))url.searchParams.set(k,String(v));const data=forecast(await this.request(url,signal),this.now());guard();this.primaryRetryAt=0;return data;}
  catch(e){guard();if(!this.config.metFallback||!['weather_network','weather_timeout','weather_server'].includes(e.code))throw e;this.primaryRetryAt=this.now()+15*60000;return this.met.get(location,signal);}
 }
 async queryForAssistant(input,{signal}={}){
  const {queryWeather}=require('./weather-query.cjs');return queryWeather(this,input,signal);
 }
 async search(query){
  if(typeof query!=='string'||query.trim().length<2||query.length>80)throw Error('请输入至少两个字的城市名称');
  if(this.now()-this.lastSearch<1000)throw Error('请稍后再搜索');this.lastSearch=this.now();const generation=this.generation;
  const url=this.url('search');url.searchParams.set('name',query.trim());url.searchParams.set('count','8');url.searchParams.set('language','zh');
  const data=await this.request(url);if(this.closed||generation!==this.generation)return [];
  if(!Array.isArray(data.results))return [];return data.results.slice(0,8).flatMap(r=>{try{return [city({name:[r.name,r.admin1,r.country].filter(v=>typeof v==='string').filter((v,i,a)=>a.indexOf(v)===i).join(' · ').slice(0,120),latitude:r.latitude,longitude:r.longitude,timezone:r.timezone})];}catch{return [];}});
 }
 async refresh(){
  if(this.closed||!this.config.enabled||!this.config.city)return this.snapshot();if(this.pending)return this.pending;
  if(this.now()-this.lastFetch<60000)return this.snapshot();this.lastFetch=this.now();
  const generation=this.generation,location=this.config.city;
  const work=async()=>{await Promise.resolve();if(generation!==this.generation||this.closed)return this.snapshot();try{const data=await this.forecastAt(location);if(generation===this.generation&&!this.closed){this.cache=data;this.error='';try{atomic(path.join(this.directory,'cache.json'),{city:location,provider:this.config.provider,data});}catch{this.error='天气已更新，缓存未能保存';}}}catch(e){if(generation===this.generation&&!this.closed)this.error=e instanceof WeatherError?e.message:'天气预报不完整或已过期。';}finally{if(generation===this.generation)this.pending=null;}return this.snapshot();};
  this.pending=work();return this.pending;
 }
 async check(p){
  if(!this.config.enabled||!this.config.remind||!p||!Number.isSafeInteger(p.end)||typeof p.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.date))return {remind:false};
  const now=this.now(),start=Date.parse(p.date+'T00:00:00+08:00');
  if(!Number.isFinite(start)||p.end<=start||p.end>start+86400000||now<p.end-(this.config.earlyReminder?600000:0)||now-p.end>15*60000||this.config.claimed.includes(p.date))return {remind:false};
  const generation=this.generation;if(!fresh(this.cache,now))await this.refresh();
  if(generation!==this.generation||this.closed||!this.config.enabled||!this.config.remind||this.config.claimed.includes(p.date)||this.now()<p.end-(this.config.earlyReminder?600000:0)||this.now()-p.end>15*60000)return {remind:false};
  const risk=commute(this.cache,p.end,this.now(),this.config.commuteMinutes);if(!risk?.rain)return {remind:false};
  const next={...this.config,claimed:[...this.config.claimed,p.date].slice(-30)};atomic(this.file,next);this.config=next;return {remind:true,probability:risk.probability};
 }
 close(){this.closed=true;this.generation++;clearInterval(this.timer);for(const c of this.controllers)c.abort();for(const channel of this.handlers)this.e.ipcMain.removeHandler(channel);}
}
module.exports={WeatherService};
