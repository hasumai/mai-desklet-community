'use strict';
const { contextBridge, ipcRenderer, webUtils } = require('electron');
function subscribe(channel, callback) {
  if(typeof callback!=='function')return ()=>{};
  const listener=(_event,value)=>callback(value);
  ipcRenderer.on(channel,listener);
  return ()=>ipcRenderer.removeListener(channel,listener);
}
let relayLease=null;
async function relayCall(op,p){
 const arg=typeof p==='string'?{id:p}:p;
 const reply=await ipcRenderer.invoke('island:relay-call',op,{...arg,lease:relayLease?.id===arg?.id?relayLease?.lease:undefined});
 if(reply?.ok&&reply.lease)relayLease={id:reply.id,lease:reply.lease};
 return reply;
}
contextBridge.exposeInMainWorld('islandDesktop', Object.freeze({
  systemRegion: globalThis.process?.argv?.find(value=>value.startsWith('--desklet-region='))?.slice('--desklet-region='.length),
  setMenuLanguage: language => ipcRenderer.send('island:menu-language',language),
  focusIdle:()=>ipcRenderer.invoke('island:focus-idle'),
  relay:Object.freeze({...Object.fromEntries(['list','begin','update','save','resume','claim','status','finish','cancel','discard'].map(op=>[op,p=>relayCall(op,p)])),onChange:cb=>subscribe('island:relay-life',cb)}),
  music: Object.freeze({
    list:()=>ipcRenderer.invoke('island:music','list'),
    pick:()=>ipcRenderer.invoke('island:music','pick'),
    remove:id=>ipcRenderer.invoke('island:music','remove',id),
    system:(action='read',source)=>ipcRenderer.invoke('island:music','system',action,source),
    idle:()=>ipcRenderer.invoke('island:music','idle')
  }),
  onPetSeatReturn:fn=>{const listen=(_,edge)=>fn(edge);ipcRenderer.on('island:pet-seat-return',listen);return ()=>ipcRenderer.removeListener('island:pet-seat-return',listen);},
  onRenderPolicy:fn=>subscribe('island:render-policy',fn),
  relayFocus:()=>ipcRenderer.send('island:relay-focus'),
  onPeerBearing:fn=>subscribe('island:peer-bearing',fn),
  onSurfaceReset:fn=>subscribe('island:surface-reset',fn),
  locatePeer:()=>ipcRenderer.send('island:peer-locate'),
  onPeerSignal:fn=>subscribe('island:peer-signal',fn),
  onPeerStatus:fn=>subscribe('island:peer-status',fn),
  onPetPlaceName:fn=>{const listener=(_,request)=>fn(request);ipcRenderer.on('island:pet-place-name',listener);return ()=>ipcRenderer.removeListener('island:pet-place-name',listener);},
  petQuietAction:(action,value)=>ipcRenderer.invoke('island:pet-space',action,value),
  petPreference:(action='get',value)=>ipcRenderer.invoke('island:pet-preference',action,value),
  onPetPreference:fn=>subscribe('island:pet-preference-update',fn),
  watchPetPosition:value=>ipcRenderer.send('island:pet-watch',value),
  duet:(key,first='island')=>ipcRenderer.send('island:duet',key,first),
  duetControl:(key='state',first='island')=>ipcRenderer.invoke('island:duet-control',key,first),
  onDuet:fn=>subscribe('island:duet-pose',fn),
  meetingPolicy:policy=>ipcRenderer.send('island:meeting-policy',policy),
  onMeetingCommand:fn=>subscribe('island:meeting-command',fn),
  onPetInteraction:fn=>subscribe('island:pet-interaction',fn),
  onPetPosition:fn=>subscribe('island:pet-position',fn),
  setPetWorkActive:value=>ipcRenderer.send('island:pet-working',value),
  setStroll:value=>ipcRenderer.send('island:stroll',value),
  petPeek:token=>ipcRenderer.send('island:pet-peek',token),
  petReady:value=>ipcRenderer.send('island:pet-ready',value),
  focusCompanion:()=>ipcRenderer.invoke('island:pet-keyboard'),
  onPetKeyboardEnd:fn=>{const f=(_,restore)=>fn(restore);ipcRenderer.on('island:pet-keyboard-end',f);return ()=>ipcRenderer.removeListener('island:pet-keyboard-end',f);},
  onUserHide:fn=>{const f=()=>fn();ipcRenderer.on('island:user-hide',f);return ()=>ipcRenderer.removeListener('island:user-hide',f);},
  onPetCarryState:fn=>subscribe('island:pet-carry-state',fn),
  onPetContact:fn=>subscribe('island:pet-contact',fn),
  onPetAway:fn=>{const f=(_,away,token,fusion,generation,reset)=>fn(away,token,fusion,generation,reset);ipcRenderer.on('island:pet-away',f);return ()=>ipcRenderer.removeListener('island:pet-away',f);},
  reportClockOutline:(revision,frame)=>ipcRenderer.send('island:clock-outline',revision,frame),
  petAwayPainted:(token,generation)=>ipcRenderer.send('island:pet-away-painted',token,generation),
  petTraits:value=>ipcRenderer.send('island:pet-traits',value),
  onTaskRelayMark:fn=>{const listener=()=>fn();ipcRenderer.on('island:task-relay-mark',listener);return ()=>ipcRenderer.removeListener('island:task-relay-mark',listener);},
  onPetOpen:fn=>{const f=(_,p)=>fn(p);ipcRenderer.on('island:pet-open',f);return ()=>ipcRenderer.removeListener('island:pet-open',f);},
  pendingHistory:()=>ipcRenderer.invoke("island:history-import"),
  historySaved:id=>ipcRenderer.invoke("island:history-import-saved",id),
  setExpanded: value => ipcRenderer.send('island:expand', Boolean(value)),
  setAlarm: value => ipcRenderer.send('island:alarm', Boolean(value)),
  setDashboard: value => ipcRenderer.invoke('island:dashboard', Boolean(value)),
  onShowTitle:callback=>{const fn=()=>callback();ipcRenderer.on('island:show-title',fn);return ()=>ipcRenderer.off('island:show-title',fn);},
  onCompactHit: callback=>{
     const listener=(_,mode,heldOutside)=>callback(mode,heldOutside===true);ipcRenderer.on('island:compact-hit',listener);
     return ()=>ipcRenderer.removeListener('island:compact-hit',listener);
   },
   reportEyeBounds:bounds=>ipcRenderer.send('island:eye-bounds',bounds),
   setDropActive:value=>ipcRenderer.send('island:drop-active',Boolean(value)),
   onLayout: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, layout) => callback(layout);
    ipcRenderer.on('island:layout', listener);
    return () => ipcRenderer.removeListener('island:layout', listener);
  },
  onResume: callback => {
    if(typeof callback !== 'function')return()=>{};
    const listener=()=>callback();ipcRenderer.on('island:resume',listener);
    return()=>ipcRenderer.removeListener('island:resume',listener);
  },
  onDashboardSize: callback => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, size) => callback(size);
    ipcRenderer.on('island:dashboard-size', listener);
    return () => ipcRenderer.removeListener('island:dashboard-size', listener);
  },
  hide: () => ipcRenderer.send('island:hide'),
  shortcutGuide: () => ipcRenderer.invoke('island:shortcut-guide'),
  assistantShortcut: Object.freeze({get:()=>ipcRenderer.invoke('island:assistant-shortcut-get'),set:value=>ipcRenderer.invoke('island:assistant-shortcut-set',value)}),
  onQuickTask:callback=>{if(typeof callback!=='function')return()=>{};const f=()=>callback();ipcRenderer.on('island:quick-task',f);return()=>ipcRenderer.removeListener('island:quick-task',f);},
  closeQuickTask:returnFocus=>ipcRenderer.invoke('island:quick-close',returnFocus),
  onAttachCurrent: callback=>subscribe("island:attach-current",callback),
  onAssistantOpen: callback => {if(typeof callback!=='function')return()=>{};const listener=(_event,pin)=>callback(pin);ipcRenderer.on('island:assistant-open',listener);return()=>ipcRenderer.removeListener('island:assistant-open',listener);},
  notify: (title,body,type,at,id) => ipcRenderer.send('island:notify',{title,body,type,at,...(id?{id}:{})}),
  onReminderOpen: callback => {
    const listener=(_,route)=>callback(route);
    ipcRenderer.on('island:reminder-open',listener);
    return ()=>ipcRenderer.removeListener('island:reminder-open',listener);
  },
  office: Object.freeze({...Object.fromEntries(['list','stage','stageDelivery','finishDelivery','read','readTextPreview','save','backup','restore','backupOpen','backupPreview','backupApply','backupFinish','backupCancel','backupStatus','config','configure','listModels','testConnection','cancelProviderCheck','readClipboardText','ask','cancel','weekly','cancelWeekly','tarot','tarotAuto','cancelTarot','imageList','imageRead','imageRetain','imageDismiss','vision','cancelVision','copyText'].map(name=>[name,payload=>ipcRenderer.invoke('island:office-'+name,payload)])),onImage:callback=>{if(typeof callback!=='function')return()=>{};const listener=(_e,value)=>callback(value);ipcRenderer.on('island:vision-inbox',listener);return()=>ipcRenderer.removeListener('island:vision-inbox',listener);}}),
  weather: Object.freeze(Object.fromEntries(['snapshot','configure','search','refresh','check','source'].map(name=>[name,payload=>ipcRenderer.invoke('island:weather-'+name,payload)]))),
  shelf: Object.freeze({
    prepareExport:open=>ipcRenderer.invoke('island:shelf-export-ready',open),
    exportOrdered:ids=>ipcRenderer.invoke('island:shelf-export-ordered',ids),
    setParcelHint:(kind,label)=>ipcRenderer.send('island:shelf-parcel-hint',kind,label),
    onPetFileHover:fn=>{const listener=(_,active)=>fn(active);ipcRenderer.on('island:pet-file-hover',listener);return()=>ipcRenderer.removeListener('island:pet-file-hover',listener);},
    stageFile: (payload,file) => ipcRenderer.invoke('island:shelf-stage',{...payload,origin:file?webUtils.getPathForFile(file):''}),
    revealOrigin: id=>ipcRenderer.invoke('island:shelf-origin',id),
    releaseFile: id => ipcRenderer.invoke('island:shelf-release',id),
    dragFile: id => ipcRenderer.send('island:shelf-drag',id),
    onDragReturned: callback => {if(typeof callback!=='function')return()=>{};const listener=(_e,result)=>callback(result);ipcRenderer.on('island:shelf-drag-returned',listener);return()=>ipcRenderer.removeListener('island:shelf-drag-returned',listener);},
    capture: () => ipcRenderer.invoke('island:images', 'capture'),
    recoverImage:()=>ipcRenderer.invoke('island:images','recover-picker'),
    pasteImage: () => ipcRenderer.invoke('island:images', 'paste'),
    pinImage: payload => ipcRenderer.invoke('island:images', 'pin', payload),
    setTheme: theme => ipcRenderer.invoke('island:images', 'theme', theme),
    getSettings: () => ipcRenderer.invoke('island:images', 'settings'),
    setShortcut: value => ipcRenderer.invoke('island:images', 'shortcut', value),
    onCaptured: callback => {if(typeof callback!=='function')return()=>{};const listener=(_e,result)=>callback(result);ipcRenderer.on('island:image-captured',listener);return()=>ipcRenderer.removeListener('island:image-captured',listener);}
  }),
  usage: Object.freeze({
    getSnapshot: () => ipcRenderer.invoke('island:usage-snapshot'),
    pauseBriefly: () => ipcRenderer.invoke('island:usage-pauseBriefly'),
    setEnabled: value => ipcRenderer.invoke('island:usage-enabled', value),
    configure: prefs => ipcRenderer.invoke('island:usage-configure', prefs),
    clearHistory: () => ipcRenderer.invoke('island:usage-clear', 'clear-usage-history'),
    readRange: (start,end) => ipcRenderer.invoke('island:usage-range',start,end),
    exportHistory: selection => selection===undefined?ipcRenderer.invoke('island:usage-export'):ipcRenderer.invoke('island:usage-export',selection),
    onUpdate: callback => {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, snapshot) => callback(snapshot);
      ipcRenderer.on('island:usage-update', listener);
      return () => ipcRenderer.removeListener('island:usage-update', listener);
    }
  }),
  quota: Object.freeze({
    getState: () => ipcRenderer.invoke('island:quota-state'),
    refresh: () => ipcRenderer.invoke('island:quota-refresh'),
    disconnect: () => ipcRenderer.invoke('island:quota-disconnect'),
    onUpdate: callback => {
      if (typeof callback !== 'function') return () => {};
      const listener = (_event, snapshot) => callback(snapshot);
      ipcRenderer.on('island:quota-update', listener);
      return () => ipcRenderer.removeListener('island:quota-update', listener);
    }
  })
}));
