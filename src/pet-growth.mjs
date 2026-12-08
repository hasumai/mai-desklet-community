const KEY='island-pet-growth-v1';
const KINDS=['stroke','play','focus'];
const SOURCE=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const RECEIPT=/^[a-f0-9]{64}$/;
const LIMIT=8, COOLDOWN=15000;
const empty=()=>({version:1,sources:[]});
const counts=()=>({stroke:0,play:0,focus:0});
const sum=row=>row.stroke+row.play+row.focus;
const copyCounts=row=>({stroke:row.stroke,play:row.play,focus:row.focus});
const bad=()=>{throw Error('成长档案格式无效');};
function localDate(timestamp){
  const d=new Date(timestamp);
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
function validDate(value){
  if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value))return false;
  const d=new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value;
}
// Construct the export from known fields only. No renderer state or individual focus receipts cross devices.
export function validateGrowth(data){
  if(data?.version!==1)throw Error('此成长档案的版本暂不支持');
  if(!Array.isArray(data.sources)||data.sources.length>2048)bad();
  const ids=new Set();let rows=0;
  const sources=data.sources.map(source=>{
    if(typeof source?.id!=='string'||!SOURCE.test(source.id)||!Array.isArray(source.days))bad();
    const id=source.id.toLowerCase();
    if(ids.has(id))bad();ids.add(id);
    rows+=source.days.length;if(rows>40000)bad();
    const dates=new Set();
    const days=source.days.map(row=>{
      if(!validDate(row?.date)||dates.has(row.date)||KINDS.some(k=>!Number.isSafeInteger(row[k])||row[k]<0)||sum(row)>LIMIT)bad();
      dates.add(row.date);return {date:row.date,...copyCounts(row)};
    }).sort((a,b)=>a.date.localeCompare(b.date));
    return {id,days};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {version:1,sources};
}

// Each local writer owns one source. Resolve a divergent day as a whole, keeping the daily cap intact.
function compare(a,b){return sum(a)-sum(b)||a.focus-b.focus||a.stroke-b.stroke||a.play-b.play;}
function combine(left,right,conflicts){
  const base=validateGrowth(left),incoming=validateGrowth(right);
  const sources=new Map(base.sources.map(s=>[s.id,s]));
  for(const source of incoming.sources){
    const local=sources.get(source.id);
    if(!local){sources.set(source.id,source);continue;}
    const days=new Map(local.days.map(d=>[d.date,d]));
    for(const row of source.days){
      const before=days.get(row.date);
      if(!before){days.set(row.date,row);continue;}
      const diff=compare(before,row);
      if(!diff)continue;
      const winner=diff>0?before:row;
      conflicts?.push({date:row.date,local:copyCounts(before),incoming:copyCounts(row),kept:copyCounts(winner)});
      days.set(row.date,winner);
    }
    local.days=[...days.values()];
  }
  return validateGrowth({version:1,sources:[...sources.values()]});
}
export function mergeGrowth(left,right){return combine(left,right);}
function stats(data,at){
  const monday=new Date(at);monday.setDate(monday.getDate()-(monday.getDay()+6)%7);
  const start=localDate(monday),date=localDate(at),week=counts(),all=counts();
  let today=0;
  for(const source of data.sources)for(const row of source.days){
    if(row.date===date)today+=sum(row);
    for(const k of KINDS){
      all[k]+=row[k];
      if(row.date>=start&&row.date<=date)week[k]+=row[k];
    }
  }
  const growthPoints=all.stroke+all.play*2+all.focus*4, affinityPoints=all.stroke*3+all.play*2+all.focus;
  return {growth:growthPoints/(500+growthPoints),affinity:affinityPoints/(150+affinityPoints),week,today,total:sum(all)};
}
function initial(){return {version:1,enabled:false,focusEnabled:false,source:null,data:empty(),receipts:[],undo:null};}
function readProfile(raw){
  if(raw===null)return initial();
  const p=JSON.parse(raw);
  if(p?.version!==1||typeof p.enabled!=='boolean'||typeof p.focusEnabled!=='boolean'||!SOURCE.test(p.source)||
    !Array.isArray(p.receipts)||!p.receipts.every(s=>typeof s==='string'&&RECEIPT.test(s)))bad();
  p.data=validateGrowth(p.data);
  if(p.undo){
    if(!SOURCE.test(p.undo.source))bad();
    if(!Array.isArray(p.undo.receipts)||!p.undo.receipts.every(id=>typeof id==='string'&&RECEIPT.test(id)))bad();
    p.undo={source:p.undo.source,data:validateGrowth(p.undo.data),receipts:p.undo.receipts};
  }
  return p;
}

export function createPetGrowth({storage,now=Date.now,uuid=()=>globalThis.crypto.randomUUID(),onChange=()=>{},batch=false,onSaveError=()=>{},schedule=setTimeout,cancel=clearTimeout}){
  let lastSocial=-Infinity,memoRaw,memoProfile;
  let pending=null, pendingCount=0, timer=null;
  function current(){
    if(pending)return pending;
    const raw=storage.getItem(KEY);
    if(raw!==memoRaw||!memoProfile){memoProfile=readProfile(raw);memoRaw=raw;}
    return memoProfile;
  }
  const view=p=>({...stats(p.data,now()),enabled:p.enabled,focusEnabled:p.focusEnabled,canUndo:!!p.undo,unavailable:false});
  function newSource(data){
    const id=uuid().toLowerCase();
    if(!SOURCE.test(id)||data.sources.some(s=>s.id===id))throw Error('无法创建成长来源编号');
    return id;
  }
  function persist(p){
    const result=view(p);
    // Keep the full-precision values alongside their anonymous, independently verifiable totals.
    const raw=JSON.stringify({...p,growth:result.growth,affinity:result.affinity});
    storage.setItem(KEY,raw);memoRaw=raw;memoProfile=p;
    pending=null;pendingCount=0;if(timer!==null){cancel(timer);timer=null;}
    return result;
  }
  function flush(){if(pending)persist(pending);}
  function arm(){
    if(timer!==null)return;
    timer=schedule(()=>{timer=null;try{flush();}catch(e){arm();onSaveError(e);}},60000);
    timer?.unref?.();
  }
  function commit(p,defer=false){
    let result;
    if(batch&&defer&&pendingCount<3){
      pending=p;pendingCount++;result=view(p);arm();
    }else result=persist(p);
    try{onChange(result);}catch{console.warn('桌宠成长显示尚未刷新');}
    return result;
  }
  function snapshot(){
    try{return view(current());}catch{return {...view(initial()),unavailable:true};}
  }
  function enable(enabled){
    const p=current();if(typeof enabled!=='boolean'||enabled===p.enabled)return view(p);
    return commit({...p,enabled,source:p.source||newSource(p.data)});
  }
  function setFocusEnabled(focusEnabled){
    const p=current();if(!p.enabled||typeof focusEnabled!=='boolean'||p.focusEnabled===focusEnabled)return view(p);
    return commit({...p,focusEnabled});
  }
  function record(kind,id){
    const p=current(),at=now();
    if(!p.enabled||!KINDS.includes(kind))return false;
    const usesReceipt=kind==='focus'||(kind==='play'&&id!==undefined);
    if(usesReceipt){
      if((kind==='focus'&&!p.focusEnabled)||typeof id!=='string'||!RECEIPT.test(id)||p.receipts.includes(id))return false;
    }else if(at>=lastSocial&&at-lastSocial<COOLDOWN)return false;
    const date=localDate(at),previous=p.data.sources.find(s=>s.id===p.source)?.days.find(r=>r.date===date);
    if(previous&&sum(previous)>=LIMIT)return false;
    const data=validateGrowth(p.data);
    let source=data.sources.find(s=>s.id===p.source);
    if(!source){source={id:p.source,days:[]};data.sources.push(source);}
    let row=source.days.find(r=>r.date===date);
    if(!row){row={date,...counts()};source.days.push(row);}
    row[kind]++;
    const previousSocial=lastSocial;
    if(kind!=='focus')lastSocial=at;
    try{commit({...p,data:validateGrowth(data),receipts:usesReceipt?[...p.receipts,id]:p.receipts,undo:null},!usesReceipt);}
    catch(error){lastSocial=previousSocial;throw error;}
    return true;
  }
  function previewImport(incoming){
    const p=current(),resolutions=[],data=combine(p.data,incoming,resolutions),before=stats(p.data,now()),after=stats(data,now());
    return {before,after,changed:JSON.stringify(p.data)!==JSON.stringify(data),conflicts:resolutions.length,resolutions};
  }
  function importData(incoming){
    const p=current(),data=mergeGrowth(p.data,incoming);
    if(JSON.stringify(p.data)===JSON.stringify(data))return view(p);
    return commit({...p,source:p.source||newSource(data),data,undo:null});
  }
  function clear(){
    const p=current();if(!p.data.sources.length)return view(p);
    const result=commit({...p,source:newSource(p.data),data:empty(),receipts:[],undo:{source:p.source,data:p.data,receipts:p.receipts}});
    lastSocial=-Infinity;return result;
  }
  function undo(){
    const p=current();if(!p.undo)return view(p);
    return commit({...p,...p.undo,undo:null});
  }
  return {flush,snapshot,enable,setFocusEnabled,record,exportData:()=>validateGrowth(current().data),previewImport,importData,clear,undo};
}

