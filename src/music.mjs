import { uiText } from './locale.mjs';
const el = id => document.getElementById(id);
const api = window.islandDesktop?.music;
const panel = el('panel-music');
const prefsKey = 'island.music.player.v1';
let prefs = {};
try { prefs = JSON.parse(localStorage.getItem(prefsKey)) || {}; } catch {}
let mode = api && prefs.mode !== 'local' ? 'system' : 'local';
const tracks = [];
let current = -1, player = null, blobUrl = '', localStatus = '选择本地歌曲';
let system = {state:'loading'}, timer, watching=false, epoch=0, commandBusy=false;
let loadingPosition=false, lastBucket=-1;
const clock = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0');
function save(){
  try { localStorage.setItem(prefsKey,JSON.stringify(prefs)); } catch {}
}
function remember(){
  const file=tracks[current];
  if(!file?.id || !player || loadingPosition)return;
  prefs.track=file.id;prefs.seconds=player.ended?0:player.currentTime || 0;save();
}
function control(id,enabled,label){
  const button=el('music-'+id);
  button.disabled=!enabled;button.title=label;button.setAttribute('aria-label',label);
}
function render(){
  const external=mode==='system', file=tracks[current], active=system.state==='active';
  const playing=external?active&&system.playing:player&&!player.paused&&!player.ended;
  const title=external?(active?system.title||'正在播放的媒体':'系统播放器'):file?.name||'本地音乐';
  el('music-title').textContent=title;el('music-title').title=title;
  const messages={loading:'正在连接',empty:'等待播放器开始播放',unavailable:'暂时无法连接 Windows 媒体',changed:'当前播放器已切换'};
  el('music-status').textContent=external?(active?(system.accepted===false?uiText('播放器未执行操作'):system.artist||(playing?uiText('播放中'):uiText('已暂停'))):messages[system.state]||uiText('等待播放器')):localStatus;
  el('music-play').textContent=playing?'Ⅱ':'▶';
  control('play',external?active&&!commandBusy&&(playing?system.pause:system.play):Boolean(file),playing?uiText('暂停'):uiText('播放'));
  control('prev',external?active&&!commandBusy&&system.prev:current>0,uiText('上一首'));
  control('next',external?active&&!commandBusy&&system.next:current>=0&&current+1<tracks.length,uiText('下一首'));
  const seek=el('music-seek'),duration=player?.duration,time=player?.currentTime||0;
  seek.disabled=external||!Number.isFinite(duration)||duration<=0;
  seek.max=seek.disabled?0:duration;seek.value=seek.disabled?0:time;
  el('music-elapsed').textContent=clock(time);
  el('music-duration').textContent=seek.disabled?'–:––':clock(duration);
  panel.dataset.source=mode;
  el('music-local').setAttribute('aria-pressed',String(!external));
  el('music-system').setAttribute('aria-pressed',String(external));
  el('music-system').hidden=!api;
}
async function readSystem(action='read'){
  if(!watching||commandBusy)return;
  const token=epoch;
  commandBusy=true;
  if(action!=='read')render();
  try {
    const value=await api.system(action,system.source);
    if(epoch===token&&value&&value.state!=='busy')system=value;
  } catch { if(epoch===token)system={state:'unavailable'}; }
  finally {
    if(epoch===token){commandBusy=false;render();clearTimeout(timer);timer=setTimeout(()=>readSystem(),action==='read'?3500:350);}
  }
}
function watch(){
  const visible=Boolean(api && mode==='system' && !document.hidden && !panel.classList.contains('hidden') && el('expand').getAttribute('aria-expanded')==='true');
  if(watching===visible)return;
  watching=visible;epoch++;clearTimeout(timer);commandBusy=false;
  if(visible){system={state:'loading'};render();void readSystem();}
  else void api?.idle().catch(()=>{});
}
function chooseMode(value){
  mode=value;prefs.mode=value;save();render();watch();
}
function queue(){
  if('mediaSession' in navigator){
    const file=tracks[current];
    if(navigator.mediaSession.metadata?.title!==file?.name)navigator.mediaSession.metadata=file?new MediaMetadata({title:file.name}):null;
    for(const [action,handler] of Object.entries({
      play:()=>void play(),pause:()=>player?.pause(),
      previoustrack:current>0?()=>select(current-1,true):null,
      nexttrack:current+1<tracks.length?()=>select(current+1,true):null
    }))navigator.mediaSession.setActionHandler(action,file?handler:null);
  }
  el('music-list').replaceChildren(...tracks.map((file,i)=>{
    const row=document.createElement('div'),track=document.createElement('button'),remove=document.createElement('button');
    track.textContent=file.name;track.title=file.name;track.setAttribute('aria-pressed',String(i===current));
    track.onclick=()=>select(tracks.indexOf(file),true);
    remove.textContent='×';remove.setAttribute('aria-label',uiText('移出队列 ')+file.name);
    remove.onclick=async()=>{
      remove.disabled=true;
      try{if(file.id)await api.remove(file.id);}
      catch{remove.disabled=false;localStatus='移除失败，请重试';render();return;}
      const index=tracks.indexOf(file);
      if(index<0)return;
      const wasPlaying=player&&!player.paused;
      if(index===current){release();current=-1;}
      tracks.splice(index,1);
      if(current<0)select(Math.min(index,tracks.length-1),wasPlaying);
      else {if(index<current)current--;queue();render();}
    };
    row.append(track,remove);return row;
  }));
}
function release(){
  if(player){const old=player;player=null;old.pause();old.removeAttribute('src');old.load();}
  if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl='';}
}
async function play(){
  const audio=player;
  if(!audio)return;
  try{await audio.play();}
  catch(e){if(player===audio&&e.name!=='AbortError'){localStatus='无法播放，请检查原文件';render();}}
}
function select(index,autoplay,seconds=0){
  remember();release();current=index;
  const file=tracks[index];
  loadingPosition=Boolean(seconds>0);lastBucket=-1;
  if(file){
    const audio=new Audio();player=audio;
    prefs.track=file.id||'';prefs.seconds=seconds;save();
    for(const event of ['loadedmetadata','durationchange','timeupdate','pause','playing','error','ended']){
      audio.addEventListener(event,()=>{
        if(player!==audio)return;
        if(event==='loadedmetadata'){
          if(loadingPosition&&Number.isFinite(audio.duration))audio.currentTime=Math.min(seconds,Math.max(0,audio.duration-.1));
          loadingPosition=false;
        }
        if(event==='ended'&&current+1<tracks.length){select(current+1,true);return;}
        if(event==='error')localStatus='原文件无法播放，请重新选曲';
        if(event==='playing')localStatus='播放中';
        if(event==='pause')localStatus='已暂停';
        if(event==='ended')localStatus='已播完';
        const bucket=Math.floor(audio.currentTime/5);
        if(event==='pause'||event==='ended'||(event==='timeupdate'&&bucket!==lastBucket)){lastBucket=bucket;remember();}
        if(mode==='local')render();
      });
    }
    localStatus=autoplay?'正在载入':seconds>0?'继续播放':'准备播放';
    audio.preload='metadata';audio.src=file.url||(blobUrl=URL.createObjectURL(file));
    if(autoplay)void play();
  }else {localStatus='选择本地歌曲';prefs.track='';prefs.seconds=0;save();}
  queue();render();
}
function add(files,playSelection){
  if(!files.length)return;
  const picked=[];
  for(const file of files){
    let i=file.id?tracks.findIndex(t=>t.id===file.id):tracks.indexOf(file);
    if(i<0){i=tracks.length;tracks.push(file);}
    picked.push(i);
  }
  if(current<0||playSelection)select(picked[0],true);
  else {queue();render();}
}
const ready=(async()=>{
  if(!api)return;
  try{
    const saved=await api.list();
    if(!saved?.length)return;
    tracks.push(...saved);
    const i=tracks.findIndex(t=>t.id===prefs.track);
    select(i<0?0:i,false,i<0?0:Number(prefs.seconds)||0);
  }catch{localStatus='无法读取歌单';render();}
})();
el('music-add').onclick=async()=>{
  if(!api){el('music-files').click();return;}
  const button=el('music-add');button.disabled=true;
  window.dispatchEvent(new CustomEvent('island-music-picker',{detail:true}));
  try{await ready;add(await api.pick()||[],false);}
  catch{localStatus='无法添加歌曲，请重试';render();}
  finally{button.disabled=false;window.dispatchEvent(new CustomEvent('island-music-picker',{detail:false}));}
};
el('music-files').onchange=e=>{add(Array.from(e.target.files),false);e.target.value='';};
el('music-local').onclick=()=>chooseMode('local');
el('music-system').onclick=()=>chooseMode('system');
el('music-play').onclick=()=>{
  if(mode==='system')void readSystem(system.playing?'pause':'play');
  else if(player?.paused)void play();else player?.pause();
};
el('music-prev').onclick=()=>{if(mode==='system')void readSystem('prev');else if(current>0)select(current-1,true);};
el('music-next').onclick=()=>{if(mode==='system')void readSystem('next');else if(current+1<tracks.length)select(current+1,true);};
el('music-seek').oninput=e=>{if(player&&!e.target.disabled){player.currentTime=Number(e.target.value);remember();}};
window.addEventListener('island-play-file',async e=>{if(e.detail instanceof File){await ready;chooseMode('local');add([e.detail],true);}});
window.addEventListener('beforeunload',()=>{remember();release();if(watching)void api.idle().catch(()=>{});},{once:true});
const observer=new MutationObserver(watch);
observer.observe(panel,{attributes:true,attributeFilter:['class']});
observer.observe(el('expand'),{attributes:true,attributeFilter:['aria-expanded']});
document.addEventListener('visibilitychange',watch);
render();watch();
