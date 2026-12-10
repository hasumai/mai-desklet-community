import { uiText } from './locale.mjs';
import {petTimings,petRecallLabels} from './companion-timings.mjs';

const edges = ['top','right','bottom','left'];
const sides = {top:'上',right:'右',bottom:'下',left:'左'};
const newOptions=['petAnnounce','petClock','petSteady','petClickHint','petSideButton'];
const labels = {petAnnounce:uiText('播报桌宠位置变化'),petClock:uiText('显示收起时钟'),petSteady:uiText('手稳容差'),petClickHint:uiText('显示点击提示'),petSideButton:uiText('示范抚摸侧键'),petRecallTarget:uiText('点击史莱姆打开'),petFocusQuiet:uiText('专注时保持安静'),mode:uiText('显示模式'),edges:uiText('本机巡视边'),workOnly:uiText('仅在工作时段巡视'),returnOnFold:uiText('收起后回到史莱姆'),petLongPress:uiText('长按操作'),petClickPlace:uiText('点击放置'),petThrowAssist:uiText('抛掷辅助'),petHoverOpen:uiText('悬停展开'),petHoverDelay:uiText('悬停等待'),petHoldDelay:uiText('长按等待')};
const gestureDefaults = {petFocusQuiet:true,petRecallTarget:'assistant',petLongPress:false,petClickPlace:false,petThrowAssist:false,...petTimings()};
const defaults = {mode:'top',edges,workOnly:false,returnOnFold:false,...gestureDefaults};

export function petPreferences(native,settings) {
  const value = {mode:native.mode,edges:edges.filter(edge=>native.edges?.includes(edge)),workOnly:native.workOnly,returnOnFold:native.returnOnFold};
  for (const key of Object.keys(gestureDefaults)) value[key]=settings[key]??gestureDefaults[key];
  return value;
}
export function encodePetPreferences(native,settings) {
  return JSON.stringify({format:'island-pet-preferences',version:2,preferences:petPreferences(native,settings)},null,2);
}
export function decodePetPreferences(text) {
  const invalid=()=>{throw Error('请选择有效的桌宠偏好文件');};
  if(typeof text!=='string'||text.length>16384)invalid();
  let data;
  try {data=JSON.parse(text);} catch {invalid();}
  if(data?.format!=='island-pet-preferences'||![1,2].includes(data.version))invalid();
  const p=data.preferences;
  if(!p||!['top','stroll'].includes(p.mode)||!Array.isArray(p.edges)||!p.edges.length||p.edges.length>4||
     new Set(p.edges).size!==p.edges.length||p.edges.some(e=>!edges.includes(e)))invalid();
  for(const key of Object.keys(defaults)) {
    if((data.version===1&&key==='petFocusQuiet')||(newOptions.includes(key)&&!Object.hasOwn(p,key)))continue;
    if(typeof defaults[key]==='boolean'&&typeof p[key]!=='boolean')invalid();
  }
  const timing=petTimings(p);
  if(timing.petHoverDelay!==p.petHoverDelay||timing.petHoldDelay!==p.petHoldDelay)invalid();
  if(data.version===2&&!Object.hasOwn(petRecallLabels,p.petRecallTarget))invalid();
  if(Object.hasOwn(p,'petSideButton')&&![0,3,4].includes(p.petSideButton))invalid();
  const result=petPreferences(p,p);
  for(const key of newOptions)if(!Object.hasOwn(p,key))delete result[key];
  if(data.version===1){delete result.petRecallTarget;delete result.petFocusQuiet;}
  return result;
}
export function petChanges(before,after) {
  return Object.keys(after).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
}
function describe(key,v) {
  if(key==='mode')return v==='top'?'顶部时钟':'史莱姆巡视';
  if(key==='petSideButton')return v?uiText('已绑定侧键')+' '+(v+1):uiText('关');
  if(key==='petRecallTarget')return petRecallLabels[v];
  if(key==='edges')return v.map(e=>sides[e]).join('、');
  if(typeof v==='boolean')return v?'开':'关';
  return (v/1000)+' 秒';
}

export function mountPetTransfer({host,desktop,settings,refresh,toast}) {
  if(!host||!desktop?.petPreference||host.dataset.transferMounted)return;
  host.dataset.transferMounted='true';
  const doc=host.ownerDocument,view=doc.defaultView;
  const el=(tag,text)=>{const e=doc.createElement(tag);if(text)e.textContent=text;return e;};
  const bar=el('div'),preview=el('div'),picker=el('input');
  bar.className='ow-toolbar';preview.className='ow-backup-preview';preview.hidden=true;
  preview.setAttribute('aria-live','polite');picker.type='file';picker.accept='.json,application/json';picker.hidden=true;
  let busy=false,session=0,lastFocus=null;
  const button=(name,fn)=>{
    const b=el('button',name);b.type='button';b.className='ow-button';
    b.addEventListener('click',async()=>{if(busy)return;busy=true;
      try{await fn(b);}catch(e){toast(e?.message||uiText('操作未完成'));}finally{busy=false;}});
    return b;
  };
  function close(){session++;preview.replaceChildren();preview.hidden=true;lastFocus?.focus({preventScroll:true});}
  async function review(kind,source,opener){
    const ticket=++session,native=await desktop.petPreference('get');
    if(ticket!==session||!host.isConnected)return;
    const before=petPreferences(native,settings());
    lastFocus=opener;preview.hidden=false;preview.replaceChildren();
    const selected={mode:true,edges:false,other:true};
    const title=el('strong',kind==='reset'?uiText('恢复桌宠默认设置'):uiText('导入桌宠偏好'));
    preview.append(title);
    const fields=el('div');fields.className='ow-backup-scopes';
    if(kind==='import')for(const [key,label] of [['mode','显示模式'],['edges','本机巡视边'],['other','时段、手势与办公']]){
      const row=el('label'),input=el('input');row.className='ow-backup-scope';input.type='checkbox';input.checked=selected[key];
      input.addEventListener('change',()=>{selected[key]=input.checked;update();});row.append(input,doc.createTextNode(label));fields.append(row);
    }
    const diff=el('ul'),controls=el('div');controls.className='ow-toolbar';
    const values=()=>Object.fromEntries(Object.entries(source).filter(([k])=>kind==='reset'||selected[k==='mode'||k==='edges'?k:'other']));
    const confirm=button(kind==='reset'?uiText('确认恢复'):uiText('应用所选'),async()=>{
      const data=values(),now=petPreferences(await desktop.petPreference('get'),settings());
      if(petChanges(now,before).length){await review(kind,source,opener);toast(uiText('偏好有变化，请重新确认'));return;}
      if(kind==='reset')await desktop.petPreference('reset');
      else{
        const patch=Object.fromEntries(Object.entries(data).filter(([k])=>['mode','edges','workOnly','returnOnFold'].includes(k)));
        if(Object.keys(patch).length)await desktop.petPreference('import',patch);
      }
      const local=settings();
      for(const key of Object.keys(gestureDefaults))if(key in data)local[key]=data[key];
      const stored=refresh();close();if(stored!==false)toast(kind==='reset'?uiText('已恢复桌宠默认设置'):uiText('已应用桌宠偏好'));
    });
    function update(){
      diff.replaceChildren();const data=values(),changes=petChanges(before,data);
      for(const k of changes)diff.append(el('li',labels[k]+'　'+describe(k,before[k])+' → '+describe(k,data[k])));
      if(!changes.length)diff.append(el('li',uiText('当前设置已一致')));
      confirm.disabled=!changes.length&&!(kind==='reset'&&native.temporary);
    }
    controls.append(button(uiText('取消'),close),confirm);preview.append(fields,diff,controls);update();
    preview.querySelector('input,button')?.focus({preventScroll:true});
  }
  const save=button(uiText('导出偏好'),async()=>{
    const data=encodePetPreferences(await desktop.petPreference('get'),settings());
    const url=view.URL.createObjectURL(new view.Blob([data],{type:'application/json'}));
    const link=el('a');link.href=url;link.download='灵动岛-桌宠偏好.json';host.append(link);
    try{link.click();}finally{link.remove();view.setTimeout(()=>view.URL.revokeObjectURL(url),1000);}
  });
  const open=button(uiText('导入偏好'),()=>{picker.value='';picker.click();});
  picker.addEventListener('change',async()=>{const file=picker.files[0];if(!file||busy)return;busy=true;
    try{if(file.size>16384)throw Error('文件过大，请选择桌宠偏好文件');await review('import',decodePetPreferences(await file.text()),open);}
    catch(e){toast(e.message);}finally{busy=false;}});
  bar.append(save,open,button(uiText('恢复默认'),b=>review('reset',defaults,b)));
  host.append(bar,picker,preview);
}
