'use strict';
const { protocol } = require('electron');
protocol?.registerSchemesAsPrivileged([{scheme:'island-audio',privileges:{standard:true,secure:true,stream:true,supportFetchAPI:true}}]);
const { app, BrowserWindow, Menu, Tray, nativeImage, globalShortcut, ipcMain, screen, Notification, systemPreferences, powerMonitor, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { QuotaService } = require('./quota/service.cjs');
const { registerQuotaIpc } = require('./quota/ipc.cjs');
const { UsageService } = require('./usage/service.cjs');
const { registerUsageIpc } = require('./usage/ipc.cjs');
const { ImageService } = require('./images/service.cjs');
const { OfficeService } = require('./office-service.cjs');
const { WeatherService } = require('./weather-service.cjs');
const { AssistantShortcut } = require('./assistant-shortcut.cjs');
let maintenance,assistantShortcut,petTrace,relayLife,gestureGate;
let office, weather;
const { FileShelfService } = require('./file-shelf.cjs');
const {fusionTiming}=require('../src/fusion-timing.mjs');
const {fusionExtent}=require('../src/compact-fusion.mjs');
const {compactClockSkin}=require('../src/clock-skin.mjs');
const { windowLayout, displayPreferences } = require('./window-layout.cjs');
let dashboard = false, dashboardResizeTimer;
let alarmActive = false;
const blockedSessionReasons = new Set();
const {createPresence,canPeek}=require('./companion-presence.cjs');
let captionButtons=null,lastOctant=null;
let islandCovered=false,petDesktop=true,onBattery=false,petDisplayId=null;
const petDisplay=()=>topology.displays().find(d=>d.id===petDisplayId)||targetDisplay();
function choosePetDisplay(id){if(!topology.displays().some(d=>d.id===id))return false;petDisplayId=id;return true;}

let landingPreview,quietDockEdge=null,petSpace,spaceTimer,presence,onCurrentDesktop=true,pausePeek=false;
const schedulePeek=require('./companion-presence.cjs').peekSchedule(()=>performance.now());
function mayPeek(){
 return !petSpace?.state().quiet&&!petSpace?.state().hidden&&!petTraits?.focusQuiet&&!companion?.duetQuiet&&!pausePeek&&onCurrentDesktop&&!blockedSessionReasons.size&&schedulePeek.ready(powerMonitor?.getSystemIdleState?.(300));
}

 let avoidance,compactDrop=false;
 function syncAvoidance(){avoidance?.enable(!quitting&&!expanded&&!dashboard&&!alarmActive&&!compactDrop&&!petAnchor&&win.isVisible());}
let win, tray, expanded = false, pinned = true, quitting = false;
let quota, removeQuotaIpc;
let usage, removeUsageIpc;
let pictures;
let fileShelf, fileDeliverySequence=0;
let appearance = displayPreferences();
let dragTolerance={x:4,y:4},petTraits=null;
let appearancePath, companion, petAnchor=null, strollEnabled=false;
const {createPetPreferences,readPetPreferences}=require('./companion-preferences.cjs');
let petPreferences, petState=readPetPreferences(), workingNow=false, watchingPosition=false, petAway=false, petShown=false;
function sendOwner(channel, ...args) {
  if (!quitting && win && !win.isDestroyed() && !win.webContents.isDestroyed() && !win.webContents.isCrashed()) {
    win.webContents.send(channel, ...args);
  }
}
function sendPosition(edge, fraction) {
  if (!watchingPosition) return;
  const position = edge && petAway ? {edge,fraction,away:true} : companion?.position?.();
  if (petAway && position?.away) {
    sendOwner('island:pet-position',{edge:position.edge,fraction:position.fraction,away:true});
  } else {
    const last = strollEnabled && position?.last;
    sendOwner('island:pet-position',{edge:'top',fraction:0.5,away:false,...(last ? {last} : {})});
  }
}
function persistAppearance(pet) {
  const temp = appearancePath + '.tmp';
  fs.writeFileSync(temp, JSON.stringify({...appearance, pinned, strollEnabled:pet.mode === 'stroll',
    returnPetOnFold:pet.returnOnFold, petPreferences:pet}), {encoding:'utf8', flush:true});
  fs.renameSync(temp, appearancePath);
}
let dragToleranceRequested=false;
function readPetDragTolerance(){
  if(dragToleranceRequested||!strollEnabled)return;
  dragToleranceRequested=true;
  require('./companion-tolerance.cjs').readDragTolerance().then(value=>{
    dragTolerance=value;if(petTraits)companion?.traits({...petTraits,dragTolerance});
  });
}
function applyPetState(state,action) {
  petState=state;
  const wasEnabled=strollEnabled;
  strollEnabled=state.mode==='stroll' || Boolean(state.temporary);
  readPetDragTolerance();
  returnPetOnFold=state.returnOnFold;
  if (!strollEnabled) {quietDockEdge=null;companion?.request(false);}
  if (wasEnabled !== strollEnabled && !expanded) petAnchor=null;
  if (strollEnabled && ['choose','trial','once','keep'].includes(action) && companion?.retryNeeded) companion.retry();
  placeWindow();
  tray?.setContextMenu(menu());
  sendOwner('island:pet-preference-update',state);
  if (watchingPosition) sendPosition();
}
const {anchorLayout}=require('./companion-route.cjs');
const {displayTopology,reprojectAnchor}=require('./companion-displays.cjs');
const topology=displayTopology();
let returnPetOnFold=false,boardEpoch=0;
let displayTimer,anchorArea,lastDockEdge,revealWhenAvailable=false;
const targetDisplay=topology.current;
function readDisplays(busy=expanded||dashboard||alarmActive||compactDrop||Boolean(compactFusion)){
  const displays=screen.getAllDisplays();
  return topology.refresh(displays,displays.length?screen.getPrimaryDisplay()?.id:null,appearance.displayId,busy);
}
function updateAppearance(change) {
  appearance = displayPreferences({...appearance, ...change});
  try { persistAppearance(readPetPreferences({petPreferences:petState})); }
  catch { console.warn('Display preferences could not be saved.'); }
  if(Object.hasOwn(change,'displayId')){
    petDisplayId=null;topology.choose();
    topology.resolve(appearance.displayId);
  }
  placeWindow(); tray?.setContextMenu(menu());
}
const entry = path.join(__dirname, '..', 'src', 'index.html');
const entryURL = pathToFileURL(entry).href;
// An explicit test profile takes precedence over a local legacy-profile selection.
const {resolveUserProfile}=require('./user-profile.cjs');
app.setPath('userData',resolveUserProfile(app.getPath('appData'),app.commandLine?.getSwitchValue?.('user-data-dir')));
const hasLock = app.requestSingleInstanceLock();
if (!hasLock) app.quit();

function trusted(event) {
  try{return Boolean(win&&!win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame?.url===entryURL);}catch{return false;}
}
function chooseMode(value){
  try { petPreferences.command('choose',value?'stroll':'top'); }
  catch { console.warn('Display preferences could not be saved.'); }
}
function applyBounds(bounds){
  const current=win.getBounds();
  if(current.x!==bounds.x||current.y!==bounds.y||current.width!==bounds.width||current.height!==bounds.height)win.setBounds(bounds);
}
let compactFusion=null,fusionTimer;
const clockDrop=require('./companion-placement.cjs').clockDropLayout();
let ownerGeneration=0,expectedPaint=null;
function retireOwnerPaint(){
  ownerGeneration++;
  expectedPaint=null;
  clearCompactFusion();
}
function recoverDisplayOwner(){
  retireOwnerPaint();
  companion.request(false);
  companion.interruptKeyboard();
  // Cancelling a visible pet can synchronously offer a return animation.
  // The old screen has no usable surface for that transition.
  expectedPaint=null;clearCompactFusion();petShown=petAway=false;
  sendOwner('island:pet-away',false,null,null,ownerGeneration,true);
}
function clearCompactFusion(){
  clearTimeout(fusionTimer);compactFusion=null;
}
function placeWindow() {
  if (!win || win.isDestroyed() || blockedSessionReasons.size) return;
  presence?.setEnabled?.(strollEnabled&&win.isVisible());
  topology.resolve(appearance.displayId,expanded||dashboard||alarmActive||compactDrop||Boolean(compactFusion));
  const display = targetDisplay();
  if(!display)return;
  const area = display.workArea;
  if(petAnchor && anchorArea && (area.x!==anchorArea.x||area.y!==anchorArea.y||area.width!==anchorArea.width||area.height!==anchorArea.height)){
    petAnchor=reprojectAnchor(petAnchor,anchorArea,area,lastDockEdge);
  }
  anchorArea=area;
  const layout = windowLayout(area, alarmActive ? 'alarm' : dashboard ? 'dashboard' : expanded ? 'expanded' : 'compact', appearance.scale,petAway);
  layout.displayInfo={name:topology.description(display.id).full,systemScale:display.scaleFactor||null,islandScale:appearance.scale};
  layout.petTemporary=petState.temporary || null;
  layout.returnPetOnFold=returnPetOnFold;
  layout.strollEnabled=strollEnabled&&!companion?.retryNeeded;
  const quietSeat=quietDockEdge&&{x:area.x+area.width*({left:0,right:1}[quietDockEdge]??.5),y:area.y+area.height*({top:0,bottom:1}[quietDockEdge]??.5),angle:{top:0,right:90,bottom:180,left:270}[quietDockEdge]};
  anchorLayout(layout,area,alarmActive?null:petAnchor||quietSeat,lastDockEdge);
  if(layout.dockEdge)lastDockEdge=layout.dockEdge;
  if(layout.dockPoint?.corner && petAnchor)petAnchor.corner=layout.dockPoint.corner;
  if(compactFusion){
    if(layout.mode==='compact'&&!petAnchor&&compactFusion.display===display.id&&compactFusion.scale===layout.scale){
      const width=Math.min(area.width,compactFusion.width);
      layout.fusionToken=compactFusion.token;layout.bounds.height=Math.min(area.height,Math.max(layout.bounds.height,compactFusion.height));layout.bounds.width=width;layout.bounds.x=Math.round(area.x+(area.width-width)/2);
    }else clearCompactFusion();
  }
  if(layout.mode==='compact'&&captionButtons)layout.bounds=require('./companion-space.cjs').captionSafeBounds(layout.bounds,captionButtons,area);
  applyBounds(layout.bounds);
  layout.clockRevision=clockDrop.layout(layout.bounds,layout.mode==='compact'&&petAway&&!petAnchor&&!quietDockEdge&&!compactFusion,ownerGeneration);
  if(layout.mode==='compact')avoidance?.setWidth(layout.compactWidth);
  companion?.sync();
  companion?.displayChanged?.();
  syncAvoidance();
  win.webContents.send('island:layout', layout);
  if (dashboard && !alarmActive) win.webContents.send('island:dashboard-size', layout.dashboardSize);
}
let captureReveal=false,captureFocus=false;
function captureChanged(){
  if(pictures?.captureJob)clearCompactFusion();
  companion?.sync();
  if(pictures?.captureJob)return;
  const reveal=captureReveal,focus=captureFocus;captureReveal=captureFocus=false;
  if(pendingEntry&&!win.webContents.isLoadingMainFrame?.())dispatchEntry();
  else if(focus)show();
  else if(reveal&&alarmActive&&!win.isVisible())win.showInactive();
}
function hideFromUser(){
  relayLife?.interrupt('closed');gestureGate?.cancel();
  pendingEntry=null;captureReveal=captureFocus=false;revealWhenAvailable=false;
  if(!win||win.isDestroyed())return;
  pictures?.keepHidden?.(win);
  win.webContents.send('island:user-hide');
  win.hide();
}
function show() {
  if (!win) return;
  if(pictures?.captureJob){captureFocus=true;return;}
  if(!targetDisplay()){revealWhenAvailable=true;return;}
  placeWindow();
  win.show();
  win.focus();
}
let pendingEntry=null, quickReturnFocus=false;
function openEntry(channel,payload){
  if(!win||win.isDestroyed())return;
  const previousExternalFocus=!win.isFocused()||Boolean(pendingEntry?.returnFocus);
  pendingEntry={channel,payload,returnFocus:channel==='island:quick-task'&&previousExternalFocus};
  if(!win.webContents.isLoadingMainFrame?.())dispatchEntry();
}
function dispatchEntry(){
  if(!pendingEntry||blockedSessionReasons.size||pictures?.captureJob||!targetDisplay())return;
  show();
  const {channel,payload,returnFocus}=pendingEntry;pendingEntry=null;quickReturnFocus=returnFocus;
  if(payload)win.webContents.send(channel,payload);else win.webContents.send(channel);
}
function openQuickTask(){openEntry('island:quick-task');}
function openAssistant(){openEntry('island:assistant-open');}
let menuLocale = 'zh-CN', menuLabels = {};
function setMenuLanguage(language) {
  if (!['zh-CN','en','ja','es'].includes(language)) return;
  menuLocale = language;
  menuLabels = language === 'zh-CN' ? {} : require('../src/locales/' + language + '.mjs').default;
}
const menuText = label => Object.hasOwn(menuLabels,label) ? menuLabels[label] : label;
function menu() {
  const items = [
    { label: '显示灵动岛', click: show },
    { label: '快速记待办', click: openQuickTask },
    { label: '问一问 AI', click: openAssistant },
    { label: '键盘操作史莱姆', enabled:strollEnabled&&!companion?.retryNeeded, click:()=>companion?.focusKeyboard('tray') },
    { label: '隐藏灵动岛', click: hideFromUser },
    { type: 'separator' },
    { label: '保持置顶', type: 'checkbox', checked: pinned, click: item => {
      pinned = item.checked; win?.setAlwaysOnTop(pinned, 'floating'); updateAppearance({});
    } },
    { label:'显示模式',submenu:[
      {label:'仅顶部灵动岛',type:'radio',checked:!strollEnabled||Boolean(companion?.retryNeeded),click:()=>chooseMode(false)},
      {label:'史莱姆巡视 · 原地展开',type:'radio',checked:strollEnabled&&!companion?.retryNeeded,click:()=>chooseMode(true)},
      {label:'桌宠动作反馈…',click:()=>companion?.openFeedback()},
      {label:'离线动作手册',click:async()=>{
        const directory=app.isPackaged?process.resourcesPath:path.join(__dirname,'..');
        try {
          const error=await require('electron').shell.openPath(path.join(directory,'docs','史莱姆动作手册.html'));
          if(error)throw new Error(error);
        } catch {
          await dialog.showMessageBox({type:'error',message:menuText('未能打开离线手册，可从源码与说明中的 docs 文件夹打开。')});
        }
      }},
      ...(strollEnabled&&companion?.retryNeeded?[{label:'重试史莱姆巡视',click:()=>chooseMode(true)}]:[])
    ] },
    { label:'暂停自动展开',enabled:strollEnabled,type:'checkbox',checked:pausePeek,click:item=>{pausePeek=item.checked;} },
    { label:'收起后回到史莱姆',type:'checkbox',checked:returnPetOnFold,enabled:strollEnabled,click:item=>{try {petPreferences.command('import',{returnOnFold:item.checked});} catch { console.warn('Display preferences could not be saved.'); }} },
    { label: '界面大小', submenu: [[1, '紧凑 · 100%'], [1.25, '适中 · 125%'], [1.5, '清晰 · 150%']].map(([scale, label]) => ({label, type: 'radio', checked: appearance.scale === scale, click: () => updateAppearance({scale})})) },
    { label: '显示器', submenu: [
      {label: '跟随主屏', type: 'radio', checked: appearance.displayId === null, click: () => updateAppearance({displayId: null})},
      ...topology.displays().map(display => ({ label: `${topology.description(display.id).menu}${display.id === topology.primaryId() ? menuText('（主屏）') : ''}`, type: 'radio', checked: appearance.displayId === display.id, click: () => updateAppearance({displayId: display.id}) }))
    ] },
    { type: 'separator' },
    ...(maintenance?maintenance.menu():[]),
    { label: '退出', click: () => { quitting = true; app.quit(); } }
  ];
  function localize(item) {
    if (item.label) item.label = menuText(item.label);
    if (item.submenu) item.submenu.forEach(localize);
  }
  items.forEach(localize);
  return Menu.buildFromTemplate(items);
}
if (hasLock) {
  app.setAppUserModelId('local.island.desktop.beta');
  app.on('second-instance', show);
  app.whenReady().then(() => {
    const languageFile=path.join(app.getPath('userData'),'ui-language.json');
    try { setMenuLanguage(JSON.parse(fs.readFileSync(languageFile,'utf8'))); } catch { /* Renderer supplies the system default on first launch. */ }
    ipcMain.on('island:menu-language',(event,language,...extra)=>{
      if(!trusted(event)||extra.length||!['zh-CN','en','ja','es'].includes(language)||language===menuLocale)return;
      setMenuLanguage(language);
      tray?.setToolTip(menuText('Island Desktop · Ctrl+Shift+Space 显示 / 隐藏'));
      tray?.setContextMenu(menu());
      try { fs.writeFileSync(languageFile,JSON.stringify(language)); } catch { /* In-memory menu labels still work. */ }
    });
    if(protocol)require('./music/service.cjs').installMusic({app,protocol,dialog,ipcMain,trusted,window:()=>win});
    appearancePath = path.join(app.getPath('userData'), 'display-preferences.json');
    let saved={};
    try { saved=JSON.parse(fs.readFileSync(appearancePath,'utf8')) || {}; } catch { /* First run or invalid preferences. */ }
    appearance=displayPreferences(saved);
    pinned=saved.pinned!==false;
    petPreferences=createPetPreferences({saved,save:persistAppearance,changed:applyPetState});
    petState=petPreferences.snapshot();
    strollEnabled=petState.mode==='stroll';
    readPetDragTolerance();
    returnPetOnFold=petState.returnOnFold;
    readDisplays(false);
    win = new BrowserWindow({
      width: 120, height: 42, frame: false, transparent: true,
      backgroundColor: '#00000000', alwaysOnTop: pinned, skipTaskbar: true,
      resizable: false, maximizable: false, fullscreenable: false, show: false,
      hasShadow: false, title: 'Island Desktop', icon: path.join(__dirname, '..', 'assets', 'icon.png'),
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
        additionalArguments: ['--desklet-region='+(app.getSystemLocale?.() || '')],
        nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    presence=createPresence(win,current=>{
      if(onCurrentDesktop===current)return;
      onCurrentDesktop=current;if(!current)relayLife?.interrupt('desktop');else relayLife?.available();companion?.sync();
      sendOwner('island:peer-status',{available:current&&petDesktop});
    },()=>companion?.peerHandle(),online=>sessionChanged('transport',!online));
    if(app.commandLine?.hasSwitch('pet-diagnostics'))petTrace=require('./companion-trace.cjs').openCompanionTrace(app.getPath('userData'));
    petSpace=require('./companion-space.cjs').createSpace({directory:app.getPath('userData'),displayList:topology.displays,selectedDisplay:petDisplay,
      translate:menuText,requestPlaceName:id=>openEntry('island:pet-place-name',{id}),
      selectDisplay:id=>{choosePetDisplay(id);},redraw:()=>companion?.spaceChanged?.(),
      sample:async()=>{
       const value=await presence.sample();
       if(typeof value.petDesktop==='boolean'&&value.petDesktop!==petDesktop){
         petDesktop=value.petDesktop;if(!petDesktop)relayLife?.interrupt('desktop');else relayLife?.available();
         sendOwner('island:peer-status',{available:onCurrentDesktop&&petDesktop});
       }
       if(typeof value.islandCovered==='boolean'&&islandCovered!==value.islandCovered){
         islandCovered=value.islandCovered;sendOwner('island:render-policy',{covered:islandCovered,onBattery});
       }
       companion?.environment({covered:value.petCovered===true,onBattery,peer:petDesktop,fullscreen:!!value.fullscreen});
       const dip=r=>r&&screen.screenToDipRect?screen.screenToDipRect(null,r):r;
       const foreground=dip(value.window),caption=value.maximized&&foreground?
        dip(value.caption)||{x:foreground.x+foreground.width-150,y:foreground.y,width:150,height:42}:null;
       if(JSON.stringify(caption)!==JSON.stringify(captionButtons)){captionButtons=caption;placeWindow();}
       return {...value,window:foreground,caption};
      },
      selectRegion:bounds=>require('./companion-region.cjs').selectRegion(BrowserWindow,bounds)});
    spaceTimer=setInterval(()=>{if(strollEnabled&&win.isVisible()&&!blockedSessionReasons.size&&!pictures?.captureJob)petSpace.refresh().catch(()=>{});},1200);spaceTimer.unref?.();
    ipcMain.handle('island:pet-space',(event,action,value)=>trusted(event)&&['privacy','avoid-active','remove-active','wake','clear-apps','save-place-name'].includes(action)?petSpace.action(action,value):false);
    landingPreview=require('./companion-preview.cjs').placementPreview(BrowserWindow,win,()=>pinned);
    companion=require('./companion.cjs').createCompanion({previewLanding:pose=>landingPreview.update(pose),space:petSpace,menuText,onQuietDock:(edge,returning)=>{quietDockEdge=edge;if(returning)sendOwner('island:pet-seat-return',edge);placeWindow();},onPetWindowLost:()=>relayLife?.interrupt('closed'),trace:petTrace,BrowserWindow,owner:win,ipcMain,screen,getDisplays:topology.displays,targetDisplay:petDisplay,selectDragDisplay:choosePetDisplay,area:()=>petDisplay()?.workArea,scale:()=>appearance.scale,pinned:()=>pinned,
      patrolEdges:()=>petState.edges, patrolAllowed:()=>Boolean(petState.temporary)||!petState.workOnly||workingNow,
      positionWatched:()=>watchingPosition, onPosition:sendPosition,onInteraction:kind=>sendOwner('island:pet-interaction',kind),
      duetAvailable:()=>!alarmActive&&!blockedSessionReasons.size&&!quitting&&win.isVisible()&&onCurrentDesktop&&!pictures?.captureJob,
      onFileHover:active=>sendOwner('island:pet-file-hover',active),
      clockTarget:()=>petDisplay()?.id===targetDisplay()?.id?clockDrop.target():null,onCarryState:state=>sendOwner('island:pet-carry-state',state),
      onIslandContact:(value,{revision,token,band,arc,commit,presentAt})=>{
        const {contact,path,center}=compactClockSkin(value);
        sendOwner('island:pet-contact',{contact,path,center,revision,token,band,arc,commit,presentAt,generation:ownerGeneration});
      },
      onBearing:(point)=>{
        const bounds=clockDrop.target()||win.getBounds();if(!bounds)return;
        const octant=(Math.round(Math.atan2(point.y-bounds.y-bounds.height/2,point.x-bounds.x-bounds.width/2)/(Math.PI/4))+8)%8;
        if(octant!==lastOctant){lastOctant=octant;sendOwner('island:peer-bearing',octant);}
      },
      onPeerSignal:(mode,point)=>{
        const bounds=win.getBounds();sendOwner('island:peer-signal',{mode,dx:point.x-(bounds.x+bounds.width/2),dy:point.y-(bounds.y+bounds.height/2)});
      },
      allowed:keyboard=>Boolean(targetDisplay())&&onCurrentDesktop&&strollEnabled&&!fileShelf?.dragging&&!pictures?.captureJob&&!blockedSessionReasons.size&&!quitting&&(keyboard||(!expanded&&!dashboard))&&!alarmActive&&!compactDrop&&win.isVisible(),
      setAway:(away,token,pose)=>{
        if(!away && petShown && petState.temporary==='once'){
          const end=petState.expiresAt;
          // The companion may still be finishing a return-to-island handoff.
          Promise.resolve().then(()=>{
            if(!quitting&&petState.temporary==='once'&&petState.expiresAt===end)petPreferences.command('cancel');
          });
        }
        petShown=false;lastOctant=null;
        const changed=petAway!==away;
        petAway=away;
        sendPosition();
        avoidance?.eyesAvailable?.(!away);
        const previousTiming=compactFusion?.timing;
        clearCompactFusion();
        let fusion=null;
        const display=targetDisplay(),area=display?.workArea,scale=area?windowLayout(area,'compact',appearance.scale,away).scale:appearance.scale;
        if(changed&&!blockedSessionReasons.size&&(pose?.displayId==null||pose.displayId===display?.id)&&!pictures?.captureJob&&!compactDrop&&!quietDockEdge&&area&&pose?.shape&&pose.angle===0&&(pose.y===area.y||pose.fromDrop)&&!expanded&&!dashboard&&!alarmActive&&!petAnchor&&!quitting&&win.isVisible()){
          const offset=pose.x+pose.size/2-(area.x+area.width/2);
          if(Math.abs(offset)<=165*scale){
            const dropY=pose.fromDrop?Math.max(0,pose.y-area.y):0;
            const extent=fusionExtent(offset/scale,pose.size/scale,dropY/scale,pose.shape.points);
            const width=Math.ceil(2*Math.max(-extent.left,extent.right)*scale);
            compactFusion={token,width,scale,display:display.id,height:Math.ceil(extent.bottom*scale)};
            const sampled=pose.fromDrop&&pose.clockSurface?.skin?pose.clockSurface:null;
            const boundary=sampled?sampled.skin.points.map(p=>({x:p.x*132,y:p.y*56})):compactClockSkin(pose.shape.shoulderContact).points;
            fusion={onBattery:powerMonitor?.isOnBatteryPower?.()===true,hz:display.displayFrequency,offset,size:pose.size,shape:pose.shape,clockBoundary:boundary,clockWidth:sampled?sampled.width/scale:undefined,
             center:area.x+area.width/2-Math.round(area.x+(area.width-Math.min(width,area.width))/2),scale,...(pose.fromDrop?{dropY,entry:pose.entry,entryPoint:pose.entryPoint,speed:pose.speed}:{})};
            const timing=fusionTiming(performance.timeOrigin+performance.now(),away,pose.speed,pose.sourceHz,display.displayFrequency,previousTiming);
            compactFusion.timing=fusion.timing=timing;
            fusionTimer=setTimeout(()=>{if(compactFusion?.token===token){clearCompactFusion();placeWindow();}},950);
          }
        }
        expectedPaint=token;
        sendOwner('island:pet-away',away,token,fusion,ownerGeneration);
        if(changed)Promise.resolve().then(()=>{
          if(!quitting&&petAway===away&&!expanded&&!dashboard&&!alarmActive&&!petAnchor)placeWindow();
        });
        return fusion?.timing;
      },
      recoveryChanged:()=>{if(!quitting){placeWindow();tray?.setContextMenu(menu());}},
      keyboardCanFocus:source=>source!=='island'||win.isFocused(),
      keyboardEnded:(source,reason)=>{
        if(quitting)return;
        const islandAvailable=win&&!win.isDestroyed()&&!win.webContents.isDestroyed()&&!win.webContents.isCrashed();
        if(source==='island'&&islandAvailable){
          const restore=reason==='exit'&&win.isVisible();
          if(restore)win.focus();
          win.webContents.send('island:pet-keyboard-end',restore);
        }else if(source==='tray'&&reason==='exit'&&tray&&!tray.isDestroyed?.())tray.focus?.();
      },
      summon:(point,ai,automatic=false,pose,files,keyboard=false,destination)=>{
        if(petDisplayId!=null)topology.useForDrag(petDisplayId);
        petAnchor={...point};anchorArea=targetDisplay()?.workArea;expanded=true;
        if(petState.temporary==='once')petPreferences.command('cancel');
        else placeWindow();
        if(keyboard||destination==='claim'||destination?.kind==='task-relay'||destination?.kind==='pet-reminder')win.focus();
        const bounds=win.getBounds();win.webContents.send('island:pet-open',{ai,automatic,pose,keyboard,...(destination?{destination}:{}),...(automatic?{pointer:screen.getCursorScreenPoint()}:{}),...(files?{files,deliverySequence:++fileDeliverySequence}:{}),x:point.x-bounds.x,y:point.y-bounds.y,width:bounds.width,height:bounds.height,angle:point.angle});
      }});
    win.webContents.on('input-event',(_event,input)=>companion?.input(input.type));
    ipcMain.on('island:shelf-parcel-hint',(event,source,label)=>{
      if(trusted(event)&&!blockedSessionReasons.size)companion?.setParcelHint(source,label);
    });
    ipcMain.on('island:pet-peek',async(event,token)=>{
      if(!trusted(event)||!Number.isSafeInteger(token)||!strollEnabled||!mayPeek())return;
      const context=await presence.sample();
      if(quitting||win.isDestroyed()||!mayPeek())return;
      companion.peek(token,point=>{
        const area=targetDisplay().workArea;
        const layout=anchorLayout(windowLayout(area,'expanded',appearance.scale),area,point,lastDockEdge);
        const pixels=r=>screen.dipToScreenRect?screen.dipToScreenRect(null,{x:Math.floor(r.x),y:Math.floor(r.y),width:Math.ceil(r.width),height:Math.ceil(r.height)}):r;
        return canPeek(layout,screen.getCursorScreenPoint(),context,pixels);
      });
    });
    ipcMain.handle('island:pet-preference',(event,action,value,...extra)=>{
      if(!trusted(event)||extra.length||typeof action!=='string')return null;
      return petPreferences.command(action,value);
    });
    ipcMain.on('island:pet-working',(event,value)=>{
      if(!trusted(event)||typeof value!=='boolean'||workingNow===value)return;
      workingNow=value;
      if(petState.workOnly)companion.sync();
    });
    ipcMain.on('island:pet-watch',(event,value)=>{
      if(!trusted(event)||typeof value!=='boolean')return;
      watchingPosition=value;
      if(value)sendPosition();
    });
    ipcMain.on('island:stroll',(event,value)=>{if(trusted(event)&&typeof value==='boolean')chooseMode(value);});
    ipcMain.on('island:relay-focus',(event,...args)=>{if(!args.length&&trusted(event)&&!blockedSessionReasons.size&&onCurrentDesktop&&petDesktop)companion.relayFocus();});
    ipcMain.on('island:peer-locate',event=>{if(trusted(event)&&!blockedSessionReasons.size&&onCurrentDesktop&&petDesktop)companion?.locatePeer();});
    ipcMain.on('island:pet-ready',(event,ready)=>{if(trusted(event)&&typeof ready==='boolean')companion.request(ready);});
    ipcMain.handle('island:pet-keyboard',event=>Boolean(trusted(event)&&win.isFocused()&&companion.focusKeyboard('island')));
    ipcMain.on('island:clock-outline',(event,revision,frame)=>{
      if(trusted(event))clockDrop.report(revision,frame);
    });
    ipcMain.on('island:pet-away-painted',(event,token,generation)=>{
      if(!trusted(event)||generation!==ownerGeneration||!Number.isSafeInteger(token)||token!==expectedPaint)return;
      expectedPaint=null;companion.acknowledge(token);petShown=Boolean(companion.position?.().away);
      if(compactFusion?.token===token){clearCompactFusion();placeWindow();}
    });
    ipcMain.handle('island:duet-control',(event,key,first)=>{
      if(!trusted(event)||!companion)return null;
      const accepted=key==='state'||Boolean(companion.duetRequest(key,first));
      return {accepted,state:companion.duetSnapshot};
    });
    ipcMain.on('island:duet',(event,key,first)=>{
      if(!trusted(event)||typeof key!=='string'||alarmActive||blockedSessionReasons.size||quitting)return;
      if(key==='menu')companion.duetMenu();else companion.duetRequest(key,first);
    });
    ipcMain.on('island:meeting-policy',(event,p)=>{
      if(!trusted(event)||!p||typeof p!=='object')return;
      companion?.meeting?.({guest:p.guest===true,presentation:p.presentation===true,hidePreview:p.hidePreview===true,quietUntil:Number(p.quietUntil)||0,reminderId:typeof p.reminderId==='string'&&p.reminderId.length<=240?p.reminderId:'',habit:p.reminder==='habit-due'&&['stand','eyes'].includes(p.habit)?p.habit:'',reminder:['water-due','schedule-due','focus-complete','rest-complete','weather-due','task-due','habit-due'].includes(p.reminder)?p.reminder:'',profile:['A','B','C'].includes(p.profile)?p.profile:'A',favorites:Array.isArray(p.favorites)?p.favorites.filter(x=>['hello','blink','breathe'].includes(x)):[],shown:typeof p.shown==='string'?p.shown.slice(0,80):'',breakRemaining:Number(p.breakRemaining)||0,greeting:p.greeting===true});
    });
    ipcMain.on('island:pet-traits',(event,p)=>{
      if(!trusted(event)||!p||![p.affinity,p.growth].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||!['classic','paper','graphite'].includes(p.theme))return;
      const {petRecallLabels}=require('../src/companion-timings.mjs');
      petTraits={petRecallTarget:Object.hasOwn(petRecallLabels,p.petRecallTarget)?p.petRecallTarget:'assistant',focusQuiet:p.focusQuiet===true,affinity:p.affinity,growth:p.growth,theme:p.theme,petLongPress:p.petLongPress===true,petClickPlace:p.petClickPlace===true,petThrowAssist:p.petThrowAssist===true,...require('../src/companion-timings.mjs').petTimings(p)};
      companion.traits({...petTraits,dragTolerance});
    });
    win.on('hide',()=>{presence.setEnabled?.(false);companion.sync();});win.on('show',()=>{presence.setEnabled?.(strollEnabled);companion.sync();});
    relayLife=require('./relay-life.cjs').createRelayLife({
      directory:app.getPath('userData'),blocked:()=>blockedSessionReasons.size>0||!onCurrentDesktop||!petDesktop,unavailable:()=>!onCurrentDesktop||!petDesktop,
      display:()=>targetDisplay()?.id,displays:()=>topology.displays().map((d,i)=>({id:d.id,label:d.label||'显示器 '+(i+1)})),
      move:id=>{if(targetDisplay()?.id!==id&&topology.useForDrag(id)){petAnchor=null;placeWindow();}},
      emit:event=>sendOwner('island:relay-life',event)
    });
    ipcMain.handle('island:focus-idle',event=>trusted(event)?powerMonitor.getSystemIdleTime():null);
    ipcMain.handle('island:relay-call',(event,op,p)=>trusted(event)?relayLife.fromRenderer(op,p):{ok:false,error:'旧窗口请求已取消'});
    gestureGate=require('./gesture-shortcut.cjs').gestureShortcut({hold:value=>companion?.holdForShortcut?.(value),external:()=>win.isFocused?.()!==true,blocked:()=>quitting||blockedSessionReasons.size>0});
    win.webContents.on('did-start-loading',()=>{
      relayLife.interrupt('reload');gestureGate.cancel();
      watchingPosition=false;workingNow=false;petAnchor=null;companion.request(false);companion.interruptKeyboard();retireOwnerPaint();
      if(petState.temporary)petPreferences.command('cancel');
    });
    if(typeof win.getNativeWindowHandle==='function'&&process.platform==='win32'){
       avoidance=require('./compact/avoid.cjs').compactAvoidance(win);
       win.on('show',syncAvoidance);win.on('hide',()=>avoidance.enable(false));
       win.webContents.on('did-start-loading',()=>{compactDrop=false;avoidance.enable(false);});
       ipcMain.on('island:eye-bounds',(event,value)=>{if(trusted(event))avoidance.geometry(value);});
       ipcMain.on('island:drop-active',(event,value)=>{if(trusted(event)&&typeof value==='boolean'){compactDrop=value;if(value)clearCompactFusion();companion.sync();if(value)placeWindow();syncAvoidance();}});
     }
     win.setMenu(null);
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event, url) => { if (url !== entryURL) event.preventDefault(); });
    win.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    const quotaCwd = path.join(app.getPath('userData'), 'quota-runtime');
    fs.mkdirSync(quotaCwd, { recursive: true });
    quota = new QuotaService({ cwd: quotaCwd });
    removeQuotaIpc = registerQuotaIpc({ ipcMain, getWindow: () => win, entryURL, service: quota });
    usage = new UsageService({ directory: path.join(app.getPath('userData'), 'usage') });
    removeUsageIpc = registerUsageIpc({ ipcMain, getWindow: () => win, entryURL, service: usage, dialog });
    try { pictures = new ImageService({ electron: require('electron'), getWindow: () => win, entryURL, directory: path.join(app.getPath('userData'), 'picture-notes'),onCaptureChange:captureChanged,onImage:input=>{if(input.mode==='attach'){openEntry('island:attach-current',{name:input.name,bytes:input.bytes,region:input.cropRegion});return;}if(input.mode==='ask'){openEntry('island:assistant-open',{name:input.name,bytes:input.bytes});return;}if(!office)throw Error('截图助手暂不可用');const item=office.enqueueImage(input);if(item&&win&&!win.isDestroyed()){win.webContents.send('island:vision-inbox',{id:item.id,automatic:input.automatic});if(!input.automatic){win.show();win.focus();}}return item;} }); }
    catch { console.warn('Picture tools could not be initialized.'); }
    try { fileShelf = new FileShelfService({canExport:()=>!blockedSessionReasons.size,electron:require('electron'),getWindow:()=>win,entryURL,directory:path.join(app.getPath('userData'),'file-shelf-cache'),iconPath:path.join(__dirname,'..','assets','icon.png')}); }
    catch { console.warn('File drag-out could not be initialized.'); }
    try { office = new OfficeService({electron:require('electron'),directory:path.join(app.getPath('userData'),'office'),getWindow:()=>win,trusted,queryWeather:(input,options)=>{if(!weather)throw Error('天气服务未启动');return weather.queryForAssistant(input,options);}}); }
    catch { console.warn('Office storage could not be initialized.'); }
    try { weather = new WeatherService({electron:require('electron'),directory:path.join(app.getPath('userData'),'weather'),trusted}); }
    catch { console.warn('Weather could not be initialized.'); }
    const powerChanged=value=>{
      onBattery=value;companion?.environment({onBattery});
      sendOwner('island:render-policy',{onBattery,covered:islandCovered});
    };
    onBattery=powerMonitor?.isOnBatteryPower?.()===true;
    companion.environment({onBattery});
    powerMonitor?.on('on-ac',()=>powerChanged(false));powerMonitor?.on('on-battery',()=>powerChanged(true));
    if (powerMonitor?.getSystemIdleState?.(300) === 'locked') {
      blockedSessionReasons.add('locked');companion?.duetRequest('cancel');
      usage.block('locked', true);
    }
    function sessionChanged(reason,blocked){
        if(quitting)return;
        if(reason==='transport'&&!blocked&&!blockedSessionReasons.has(reason)&&(petAway||compactFusion))recoverDisplayOwner();
        if(blocked){blockedSessionReasons.add(reason);clearTimeout(displayTimer);if(petAway||compactFusion)recoverDisplayOwner();pendingEntry=null;gestureGate.cancel();relayLife.interrupt('locked');companion?.clearParcelHints?.();companion?.duetRequest('cancel');}
        else{blockedSessionReasons.delete(reason);clearTimeout(displayTimer);}
        sendOwner('island:relay-life',{kind:'session',locked:blockedSessionReasons.size>0});
        if(!blocked)schedulePeek.defer();
        if(reason!=='transport')usage.block(reason,blocked);
        if(!win||win.isDestroyed())return;
        companion.sync();
        if(!blocked&&!blockedSessionReasons.size){petDisplayId=null;readDisplays();relayLife.available();petPreferences.command('get');placeWindow();win.webContents.send('island:resume');}
    }
    for(const [event,reason,blocked] of [['lock-screen','locked',true],['unlock-screen','locked',false],['suspend','suspended',true],['resume','suspended',false]]){
      powerMonitor?.on(event,()=>sessionChanged(reason,blocked));
    }
    let lastRendererRestart=-Infinity;
    win.webContents.on('render-process-gone', (_event,details) => {
      relayLife.interrupt('reload');
      watchingPosition=false;workingNow=false;companion.request(false);companion.interruptKeyboard();retireOwnerPaint();
      if(petState.temporary)petPreferences.command('cancel');
      quota.disconnect();
      if(!quitting&&details?.reason!=='clean-exit'&&Date.now()-lastRendererRestart>15000){
        lastRendererRestart=Date.now();
        setTimeout(()=>{if(!quitting&&!win.isDestroyed()&&win.webContents.isCrashed())win.loadFile(entry).catch(()=>{});},150);
      }
    });
    app.on('child-process-gone',(_event,details)=>{
      if(!quitting&&details.type==='GPU'&&details.reason!=='clean-exit'&&!win.isDestroyed()){
        if(petAway||compactFusion)recoverDisplayOwner();
        sendOwner('island:surface-reset');placeWindow();
      }
    });
    win.on('closed', () => quota.disconnect());
    win.on('close', event => { if (!quitting) { event.preventDefault(); hideFromUser(); } });
    // A new main document starts collapsed; the old document no longer owns the window mode.
    win.webContents.on('did-navigate', (_event, url) => {
      if (url !== entryURL) return;
      clearTimeout(dashboardResizeTimer);
      if (!expanded && !dashboard && !alarmActive) return;
      expanded = false;
      dashboard = false;
      alarmActive = false;
      placeWindow();
    });
    win.webContents.on('did-finish-load', () => {placeWindow();dispatchEntry();sendOwner('island:render-policy',{onBattery,covered:islandCovered});sendOwner('island:peer-status',{available:onCurrentDesktop&&petDesktop});});
    win.once('ready-to-show', () => {
      if(!targetDisplay()){revealWhenAvailable=true;return;}
      placeWindow();win.showInactive();
    });
    win.loadFile(entry);
    maintenance=require('./maintenance.cjs').createMaintenance({app,net:require('electron').net,dialog,getWindow:()=>win,translate:menuText,changed:()=>tray?.setContextMenu(menu())});
    win.webContents.on('render-process-gone',()=>maintenance.record('renderer-exit'));
    win.on('unresponsive',()=>maintenance.record('renderer-unresponsive'));win.on('responsive',()=>maintenance.record('renderer-responsive'));
    tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png')));
    tray.setToolTip(menuText('Island Desktop · Ctrl+Shift+Space 显示 / 隐藏'));
    tray.setContextMenu(menu());
    tray.on('click', show);
    const shortcutRegistered = globalShortcut.register('CommandOrControl+Shift+Space', () => gestureGate.run(()=>{
      if(avoidance?.isPassing()){avoidance.enable(false);show();win.webContents.send('island:show-title');}
      else if (win.isVisible()) hideFromUser(); else show();
    }));
    if (!shortcutRegistered) console.warn('Ctrl+Shift+Space is in use. Use the system tray to show Island Desktop.');
    const quickTaskRegistered=globalShortcut.register('Control+Alt+Q',()=>gestureGate.run(openQuickTask));
    ipcMain.handle('island:shortcut-guide',event=>{
      if(!trusted(event))throw Error('不可用的调用来源');
      return {
        island:{shortcut:'Control+Shift+Space',active:shortcutRegistered},
        todo:{shortcut:'Control+Alt+Q',active:quickTaskRegistered},
        capture:pictures?.shortcutState()||null,
        assistant:assistantShortcut?.snapshot()||null
      };
    });
    ipcMain.handle('island:quick-close',(event,returnFocus)=>{
      if(!trusted(event))return;
      if(returnFocus===true&&quickReturnFocus&&win.isFocused())win.blur();
      quickReturnFocus=false;
    });
    assistantShortcut=new AssistantShortcut({directory:app.getPath('userData'),globalShortcut,ipcMain,trusted,onOpen:()=>gestureGate.run(openAssistant)});
    const displaysChanged=()=>{
      clearTimeout(displayTimer);
      if(blockedSessionReasons.size)return;
      displayTimer=setTimeout(()=>{
        if(quitting||blockedSessionReasons.size||!win||win.isDestroyed())return;
        const previousId=targetDisplay()?.id;
        const changes=readDisplays();
        const surviving=topology.displays();
        const lostClock=previousId!=null&&!surviving.some(d=>d.id===previousId);
        const lostPet=petDisplayId!=null&&!surviving.some(d=>d.id===petDisplayId);
        if(lostPet)petDisplayId=null;
        if((petAway||compactFusion)&&(lostClock||lostPet))recoverDisplayOwner();
        if(!changes.layout)companion?.displayChanged?.();
        if(changes.layout){
          placeWindow();
          if(revealWhenAvailable){revealWhenAvailable=false;if(pendingEntry&&!win.webContents.isLoadingMainFrame?.()){dispatchEntry();}else win.showInactive();}
        }
        if(changes.menu)tray?.setContextMenu(menu());
      },45);
    };
    screen.on('display-metrics-changed', displaysChanged);
    screen.on('display-removed', (_event,removed)=>{
      if(removed)relayLife.removed(removed.id);
      // Retire the transaction before a queued paint can claim the departed screen.
      if(removed&&(removed.id===targetDisplay()?.id||removed.id===petDisplayId)&&(petAway||compactFusion))recoverDisplayOwner();
      displaysChanged();
    });
    screen.on('display-added', displaysChanged);
    ipcMain.on('island:alarm', (event, value, ...extra) => {
      if (!trusted(event) || typeof value !== 'boolean' || extra.length) return;
      clearTimeout(dashboardResizeTimer);
      alarmActive = value;
      if(value)clearCompactFusion();
      if(value)companion?.duetRequest('pause-reminder');
      placeWindow();
      // Reveal a hidden reminder without stealing typing focus from another application.
      if(value){if(pictures?.captureJob)captureReveal=true;else win.showInactive();}
    });
    ipcMain.on('island:expand', (event, value) => {
      if (!trusted(event) || typeof value !== 'boolean') return;
      ++boardEpoch;expanded = value;
      if (!value) { petAnchor=null; dashboard = false; clearTimeout(dashboardResizeTimer); }
      placeWindow();
    });
    // The queue belongs to this profile. Only retire it after the renderer saves the full draft.
    const historyQueue=path.join(app.getPath('userData'),'recurring-import.pending.json');
    function pendingHistory(){
      if(!fs.existsSync(historyQueue))return null;
      if(fs.statSync(historyQueue).size>65536)throw Error('历史任务选择过大');
      const request=JSON.parse(fs.readFileSync(historyQueue,'utf8'));
      if(!/^[a-f0-9-]{36}$/.test(request.id)||!Array.isArray(request.selections))throw Error('历史任务选择无效');
      return request;
    }
    ipcMain.handle('island:history-import',event=>trusted(event)?pendingHistory():null);
    ipcMain.handle('island:history-import-saved',(event,id)=>{
      if(trusted(event)&&pendingHistory()?.id===id)fs.renameSync(historyQueue,path.join(app.getPath('userData'),'recurring-import.'+id+'.applied.json'));
    });
    ipcMain.handle('island:dashboard', (event, value, ...extra) => {
      if (!trusted(event) || !targetDisplay() || typeof value !== 'boolean' || extra.length) return null;
      const epoch=++boardEpoch;clearTimeout(dashboardResizeTimer); dashboard = value;
      if (value) { expanded = true; placeWindow(); }
      else {
        const area=targetDisplay().workArea;
        win.webContents.send('island:layout', anchorLayout(windowLayout(area,'expanded',appearance.scale),area,petAnchor,lastDockEdge));
        // The closing shell takes 415 ms; leave a small margin before reducing its native bounds.
        const animationSettings = systemPreferences?.getAnimationSettings?.();
        const reduceMotion = animationSettings?.prefersReducedMotion === true;
        dashboardResizeTimer = setTimeout(()=>{if(epoch===boardEpoch&&expanded&&!dashboard)placeWindow();}, reduceMotion ? 0 : 440);
      }
      const area=targetDisplay().workArea;
      return anchorLayout(windowLayout(area,'dashboard',appearance.scale),area,petAnchor,lastDockEdge).dashboardSize;
    });
    ipcMain.on('island:hide', event => { if (trusted(event)) hideFromUser(); });
    ipcMain.on('island:notify', (event, payload) => {
      if (!trusted(event) || !payload || typeof payload.title !== 'string' || typeof payload.body !== 'string') return;
      if (!Notification.isSupported()) return;
      const note = new Notification({ title: payload.title.slice(0, 80), body: payload.body.slice(0, 220),
        icon: path.join(__dirname, '..', 'assets', 'icon.png'), silent: false });
      const type=payload.type,at=payload.at;
      const known=['focus-complete','rest-complete','water-due','weather-due','schedule-due','task-due','habit-due'].includes(type)&&Number.isSafeInteger(at);
      note.on('click',known?()=>openEntry('island:reminder-open',{type,at,...(typeof payload.id==='string'&&payload.id.length<=240?{id:payload.id}:{})}):show);
      note.show();
    });
  });
  app.on('before-quit', () => { quitting = true;if(win&&!win.isDestroyed())win.hide();landingPreview?.close();maintenance?.close(); clearInterval(spaceTimer);gestureGate?.cancel();petPreferences?.close(); presence?.close();clearTimeout(displayTimer);companion?.close();petTrace?.finish(); avoidance?.close(); assistantShortcut?.close(); clearTimeout(dashboardResizeTimer); quota?.disconnect(); removeQuotaIpc?.(); removeUsageIpc?.(); usage?.close(); pictures?.close(); fileShelf?.close(); office?.close(); weather?.close(); });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => { if (quitting) app.quit(); });
}
