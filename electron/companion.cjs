'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {routePoint,carryTarget}=require('./companion-route.cjs');
const {inArea,rebase,placement,project,finitePoint,overClock,clockEntry,clockEdgeDistance}=require('./companion-placement.cjs');
const {companionHitRegion,inputMode,bodyFrame}=require('./companion-hit.cjs');
const {displayMap,crossSeam,inBounds}=require('./companion-seam.cjs');
const {taskbarEdges,hotEdges}=require('./companion-taskbar.cjs');
const {edgePosition,moveOnEdge}=require('./companion-keyboard.cjs');
const {edgeMask,patrolPlan,locate,startPatrol,advancePatrol}=require('./companion-patrol.cjs');
const {badgeCenter,receivedStart}=require('../src/companion-frames.mjs');
const {findAction,bodyPoseAt,playScore}=require('../src/companion-actions.mjs');
const {createGait,createBodyMotion}=require('./companion-gait.cjs');
const {skinPath}=require('../src/companion-carry.mjs');
const {cheekGlint}=require('../src/companion-glint.mjs');
const {beginPeel,samplePeel,peelPadding}=require('../src/companion-peel.mjs');
const {actions:duetActions,createDuet}=require('../src/joint-play.mjs');
const {createDragMeasure}=require('./drag-measure.cjs');
const {createFeedback,feedbackItems,favoriteMenu}=require('./companion-feedback.cjs');
function createCompanion({space,onBearing=()=>{},onPeerSignal=()=>{},previewLanding=()=>{},menuText=s=>s,onQuietDock=()=>{},onPetWindowLost=()=>{},BrowserWindow,owner,ipcMain,screen,area,scale,allowed,pinned,summon,setAway,getDisplays,targetDisplay,selectDragDisplay,recoveryChanged=()=>{},keyboardEnded=()=>{},keyboardCanFocus=()=>true,patrolAllowed=()=>true,patrolEdges=()=>null,positionWatched=()=>false,onPosition=()=>{},onInteraction=()=>{},duetAvailable=()=>true,onIslandContact=()=>{},onFileHover=()=>{},clockTarget=()=>null,onCarryState=()=>{},trace=null,clock=()=>performance.now()}){
 let pet,loaded=false,visible=false,requested=false,distance=null,frame,tick=0,dwell=0,near=false,last,phase='',reduced=false,returning=false,traits={};
 const file=path.join(__dirname,'../src/companion.html'),url=pathToFileURL(file).href;
 let bearingAt=-Infinity,lastBearingPoint,fullscreen=false;
 let covered=false,battery=false,peerVisible=true,locatingUntil=0;
 let expression=null,previousArea=null,quietDock=null,quietReturnTimer;
 const placements=[];
 const feedback=createFeedback(),dragMeasure=createDragMeasure();
 const {outlineRecording,phaseLog}=require('./companion-sample.cjs'),recording=outlineRecording(),transitions=phaseLog();
 let duetSnapshot={revision:0,phase:'clear',quiet:false};
 const duet=createDuet({
  emit:event=>{
   const packet={...event,away:visible,revision:duetSnapshot.revision+1};
   duetSnapshot=packet;
   if(!owner.isDestroyed())owner.webContents.send('island:duet-pose',packet);
   if(loaded&&pet&&!pet.isDestroyed())pet.webContents.send('pet:duet-pose',packet);
  },credit:()=>onInteraction('play')
 });
 function duetRequest(key,first){
  if(key==='pause-reminder')return duet.pause();
  if(key==='resume-reminder')return duetAvailable()&&duet.resume();
  if(key==='cancel'){duet.cancel();return true;}
  if(meeting.presentation||meeting.quietUntil>Date.now())return false;
  if(meeting.guest&&key!=='blink')return false;
  if(meeting.breakRemaining){const left=meeting.breakRemaining-Date.now();if(left<=0||left<900)return false;if(left<(key==='breathe'?1620:key==='stretch'?1320:900)+500)key='blink';}
  if(!duetAvailable()||grip||pressing||fileTarget||returning||lastContact)return;
  if((key==='quiet'&&duet.quiet)||(key==='wake'&&!duet.quiet))return false;
  expression=null;const started=duet.start(key,first);
  if(started&&key==='wake'&&quietDock){
   const edge=quietDock,token=handoff;quietDock=null;clearTimeout(quietReturnTimer);
   quietReturnTimer=setTimeout(()=>{if(!disposed&&token===handoff&&visible&&!grip&&!pressing&&!fileTarget&&!duet.quiet){requested=false;onQuietDock(edge,true);sync();}},920);
  }
  return started;
 }
 function duetItems(first){
  if(meeting.guest)return [{label:'眨眼',click:()=>duetRequest('blink',first)}];
  return Object.entries(duetActions).filter(([k])=>k!==(duet.quiet?'quiet':'wake')).map(([k,v])=>({
   label:v.label,click:()=>duetRequest(k,first)
  })).concat({type:'separator'},{label:'停止动作',enabled:duet.active,click:()=>duet.cancel()});
 }
 function duetMenu(){
  if(menuOpen)return;
  menuOpen=true;
  try{require('electron').Menu.buildFromTemplate(duetItems('island')).popup({window:owner,callback:()=>{menuOpen=false;}});}
  catch(error){menuOpen=false;throw error;}
 }
 const parcelHints=new Map();
 let receiptTimer,meeting={};
 const reminders={
  'water-due':['drop','喝水时间'], 'focus-complete':['timer','专注完成'], 'rest-complete':['cup','休息结束'],
  'schedule-due':['calendar','日程开始'], 'task-due':['flag','任务到期'], 'weather-due':['umbrella','下班带伞'],
  'habit-due':['leaf','习惯提醒']
 };
 const handoffIcons={delivery:'file',export:'download',task:'bookmark',recovery:'inbox',vision:'crop'};
 function parcel(){
  if(meeting.guest||meeting.presentation)return null;
  if(meeting.shown)return {source:'preview',icon:'view',label:meeting.shown};
  if(meeting.reminder){
   if(meeting.hidePreview)return {source:'reminder',id:meeting.reminderId,icon:'bell',label:'有一条提醒',localized:true};
   let [icon,label]=reminders[meeting.reminder]||['bell','有一条提醒'];
   if(meeting.reminder==='habit-due'){
    if(meeting.habit==='stand'){icon='stretch';label='起身活动';}
    if(meeting.habit==='eyes'){icon='eye';label='护眼休息';}
   }
   return {source:'reminder',id:meeting.reminderId,icon,label,localized:true};
  }
  if(meeting.greeting)return {source:'greeting',icon:'sun',label:'开工问候',localized:true};
  const hint=[...parcelHints].at(-1);
  if(!hint)return null;
  const [source,label]=hint;
  if(meeting.hidePreview)return {source,icon:'bell',label:'工作接力',localized:true};
  const icon=source==='delivery'&&label==='已递交'?'check':handoffIcons[source];
  return {source,icon,label};
 }
 function setParcelHint(source,label){
  if(!['delivery','export','task','recovery','vision'].includes(source)||typeof label!=='string'||label.length>80)return;
  if(parcelHints.get(source)===(label||undefined))return;
  parcelHints.delete(source);if(label)parcelHints.set(source,label);
  if(source==='delivery'){
   clearTimeout(receiptTimer);
   if(label==='已递交')receiptTimer=setTimeout(()=>setParcelHint(source,''),2000);
  }
  send('parcel',{parcel:parcel()});
 }
 function clearParcelHints(){clearTimeout(receiptTimer);parcelHints.clear();send('parcel',{parcel:null});}
 function openParcel(source,reminderId){
  if(!visible||!last||grip||fileTarget||returning||meeting.guest||meeting.presentation)return;
  if(source==='greeting'){if(parcel()?.source==='greeting')duetRequest('hello','pet');return;}
  const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
  if(source==='reminder'){
   if(parcel()?.source==='reminder'&&reminderId&&reminderId===meeting.reminderId)
    returnToIsland(point,false,false,undefined,{kind:'pet-reminder',id:reminderId});
   return;
  }
  if(!parcelHints.has(source))return;
  const destination=source==='vision'?'vision-inbox':source==='task'?{kind:'task-relay',action:'resume-marker'}:source==='export'?'shelf-export':'recover-delivery';
  returnToIsland(point,false,false,undefined,destination);
 }
 let menuOpen=false,externalHold=false,restoreScreenAt=0;
 let parked=false,practiceUntil=0,restUntil=0;
 function socialMode(mode){
  const until=clock()+5*60*1000;
  practiceUntil=mode==='practice'?until:0;restUntil=mode==='rest'?until:0;
  send('traits');
 }
 function openFeedback(parent=null){
  if(menuOpen)return;
  const electron=require('electron');
  const menuHandoff=handoff,items=feedbackItems(feedback.snapshot(),electron);
  if(parent)items.unshift({label:'认领下一项',click:()=>{
   if(!visible||parent!==pet||menuHandoff!==handoff||grip||fileTarget||returning||!last)return;
   const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
   returnToIsland(point,false,false,undefined,'claim');
  }},{label:'一起玩',submenu:duetItems('pet')},{type:'separator'});
  if(parent){
   const route=(action)=>{
    if(parent!==pet||!visible||menuHandoff!==handoff||grip||fileTarget||returning||!last)return;
    if(action==='mark'){owner.webContents.send('island:task-relay-mark');return;}
    const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
    returnToIsland(point,false,false,undefined,{kind:'task-relay',action});
   };
   items.splice(1,0,{label:'工作接力',submenu:[['menu','打开工作接力'],['mark','标记会议时间点'],['marks','会后补写'],['pause','暂停并留标记'],['resume-marker','取回工作'],['review','按日回顾']].map(([action,label])=>({label,click:()=>route(action)}))});
  }
  if(parent&&duet.quiet)items.push({label:'岛的停靠边',submenu:Object.entries({top:'顶边',right:'右边',bottom:'底边',left:'左边'}).map(([edge,label])=>({label,type:'radio',checked:quietDock===edge,click:()=>{quietDock=edge;onQuietDock(edge,false);}}))});
  if(space&&parent&&last)items.push(...space.menu(area(),last.size,distance,(at,stay)=>{if(stay){parked=true;restoreScreenAt=0;const a=area();alignArea(a,sizeFor(a));}distance=at;dwell=clock()+900;tick=clock();}));
  if(parent)for(const [source,label] of parcelHints)items.unshift({label:meeting.shown||((meeting.hidePreview||meeting.presentation||meeting.guest)?'工作接力':label),click:()=>{if(parent===pet&&menuHandoff===handoff)openParcel(source);}});
  if(parent)items.push({label:menuText('定位岛'),click:()=>signalPeer('island')},{label:menuText('查看剩余专注时间'),click:()=>signalPeer('focus')});
  items.push({type:'separator'},...dragMeasure.items(electron.clipboard),...recording.items(electron.dialog,menuText),{label:menuText('复制交接摘要'),click:()=>electron.clipboard.writeText(transitions.text())});
  if(parent){
   const command=k=>owner.webContents.send('island:meeting-command',k);
   if(meeting.presentation)items.splice(0,items.length,{label:'结束演示',click:()=>command('exit-show')});
   else if(meeting.guest)items.splice(0,items.length,{label:'眨眼',click:()=>duetRequest('blink','pet')});
   else{
    if(meeting.reminder==='weather-due')items.unshift({label:'查看通勤预报',click:()=>command('commute')});
    if(meeting.reminder)items.unshift({label:'会后回顾',click:()=>command('review')},{label:meeting.reminder==='water-due'?'喝一杯':'确认提醒',click:()=>command('accept')});
    if(duet.paused)items.unshift({label:'接着上一拍',click:()=>duetRequest('resume-reminder')});
    const favorites=favoriteMenu(()=>meeting,key=>duetRequest(key,'pet'));
    if(favorites)items.unshift(favorites);
    if(meeting.shown)items.unshift({label:meeting.shown,enabled:false});
    items.push({label:'提醒与隐私',click:()=>command('desk')});
   }
  }
  if(parent&&!meeting.guest&&!meeting.presentation){
   const practice=practiceUntil>clock(),rest=restUntil>clock();
   const remaining=until=>' · '+Math.ceil((until-clock())/60000)+' min';
   items.push({label:menuText('拖动与互动'),submenu:[
    {label:menuText(parked?'继续巡视':'停在这里'),click:()=>{parked=!parked;dwell=clock();}},
    {label:menuText(practice?'结束手势练习':'练习手势（5 分钟）')+(practice?remaining(practiceUntil):''),click:()=>socialMode(practice?'':'practice')},
    {label:menuText(rest?'唤醒互动':'互动短休（5 分钟）')+(rest?remaining(restUntil):''),click:()=>socialMode(rest?'':'rest')}
   ]});
  }
  if(parent&&!meeting.guest&&!meeting.presentation&&placements.length)items.unshift({label:menuText('撤销放置'),click:undoPlacement},{type:'separator'});

  menuOpen=true;
  try{
   const options={callback:()=>{menuOpen=false;if(parent===pet&&visible)send('menu-closed');}};
   if(parent)options.window=parent;
   electron.Menu.buildFromTemplate(items).popup(options);
  }catch(error){menuOpen=false;throw error;}
 }
 let mask=15,plan=null,previousStretch=null,reportedAt=-Infinity,reportedPosition=null;
 let lastPlace=null,rememberOnReturn=false;
 function planFor(a,size){
  if(!plan||plan.mask!==mask||plan.width!==a.width||plan.height!==a.height||plan.size!==size){
   plan={...patrolPlan(a,size,mask),width:a.width,height:a.height,size,mask};
  }
  return plan;
 }
 function position(){
  if(!visible)return {edge:'top',fraction:.5,away:false,last:lastPlace};
  return {...edgePosition(area(),grip?.target?.distance??distance??0),away:true};
 }
 function reportPosition(now,force=false){
  if(!positionWatched()||(!force&&now-reportedAt<200))return;
  reportedAt=now;
  const place=position();
  if(!force&&reportedPosition&&place.edge===reportedPosition.edge&&Math.abs(place.fraction-reportedPosition.fraction)<.0001)return;
  reportedPosition=place;onPosition(place.edge,place.fraction);
 }
 let map=null,mapSource=null,barKey=null,barMask=0,barToken=0;
 function refreshBar(display){
  if(!display||barKey===display.id)return;
  barKey=display.id;barMask=0;
  const token=++barToken;
  taskbarEdges(pet,display,mask=>{if(token===barToken)barMask=mask;});
 }
 function trackDisplay(cursor){
  if(!grip||!getDisplays||!selectDragDisplay)return;
  const current=targetDisplay();
  const displays=getDisplays();
  if(displays.length===1||!displays.some(d=>d.id!==current.id&&inBounds(d.bounds,cursor))){
   if(inBounds(current.bounds,cursor))grip.seamOrigin={...cursor};
   return;
  }
  if(!map||mapSource!==displays){
   mapSource=displays;map=displayMap(displays,screen.dipToScreenRect?rect=>screen.dipToScreenRect(null,rect):null);
  }
  const lastPoint=grip.seamOrigin||grip.cursor;
  const next=crossSeam(map,current.id,lastPoint,cursor,screen.getDisplayNearestPoint?.(cursor)?.id);
  if(next!=null){selectDragDisplay(next);grip.seamOrigin={...cursor};}
  else if(inBounds(current.bounds,cursor))grip.seamOrigin={...cursor};
 }
 function restorePlacement(origin){
  if(origin.displayId!=null&&getDisplays?.().some(d=>d.id===origin.displayId))selectDragDisplay(origin.displayId);
  const a=area();alignArea(a,sizeFor(a));distance=rebase(origin.distance,origin.area,a);
 }
 let keyboardSource=null,movement=null;
 const permitted=()=>allowed(Boolean(keyboardSource));
 const wanted=()=>!space?.state().hidden&&permitted()&&(away||!space?.state().quiet)&&(keyboardSource!==null||requested&&(patrolAllowed()||pressing||grip||fileTarget||returning));
 function restoreMovement(){
  if(movement)distance=rebase(movement.distance,movement.area,area());
  movement=null;
 }
 function endKeyboard(reason){
  if(!keyboardSource)return;
  const source=keyboardSource;keyboardSource=null;restoreMovement();
  if(reason!=='open')returning=false;
  if(loaded&&pet&&!pet.isDestroyed?.())send('keyboard-end');
  keyboardEnded(source,reason);
 }
 function showKeyboardFocus(){
  if(!keyboardCanFocus(keyboardSource)){endKeyboard('interrupt');sync();return;}
  pet.focus();send('keyboard-focus');
 }
 function focusKeyboard(source){
  if(disposed||retryNeeded||!allowed(true)||grip||pressing||returning||fileTarget||!['tray','island'].includes(source))return false;
  keyboardSource??=source;
  if(visible)showKeyboardFocus();
  else sync();
  return true;
 }
 function keyboard(action){
  if(action==='acquire'){
   if(!keyboardSource&&pet.isFocused()&&!pressing&&!grip&&!fileTarget&&!returning)keyboardSource='direct';
   return;
  }
  if(!keyboardSource)return;
  if(action==='exit'||action==='abandon'){
   endKeyboard(action);sync();return;
  }
  if(pressing||grip||fileTarget||returning)return;
  const a=area();alignArea(a,sizeFor(a));
  if(action==='begin'){
   if(!movement){movement={distance,area:{...a}};landing=touchdown=null;stretch=load=0;}
   return;
  }
  if(!movement)return;
  if(action==='cancel'||action==='commit'){
   if(action==='cancel')restoreMovement();else movement=null;
   const {edge,fraction}=edgePosition(a,distance);pace();
   send('keyboard-position',{edge,percent:Math.round(fraction*100),cancelled:action==='cancel'});
   return;
  }
  if(typeof action==='string'){distance=moveOnEdge(a,sizeFor(a),distance,action);pace();}
 }
 function sizeFor(a){return Math.min(Math.round(44*scale()),a.width,a.height);}
 function alignArea(a,size){
  if(previousArea&&(a.x!==previousArea.x||a.y!==previousArea.y||a.width!==previousArea.width||a.height!==previousArea.height)){
   distance=rebase(distance,previousArea,a);
   if(last&&landing&&!grip){
    const point=inArea(last,a,size);fit(point.x,point.y,size);last={...last,...point,size};
    const now=clock(),remaining=landing.travelMs-(now-landing.at);landing.stableAt=now+120;
    if(remaining>0){
     landing.x=point.x;landing.y=point.y;landing.at=now;landing.travelMs=remaining;
    }
   }
   if(grip){grip.peel=null;grip.target=null;grip.rawX=undefined;grip.velocity={x:0,y:0};}
  }
  previousArea={...a};
 }
 function undoPlacement(){
  if(!placements.length||!visible||!last||grip||pressing||returning||fileTarget||!allowed())return false;
  restorePlacement(placements.pop());const a=area(),size=sizeFor(a);
  send('undo-start');startLanding(a,size,clock());return true;
 }
 let pressing=false,grip=null,landing=null,touchdown=null,gait=createGait(),stretch=0,load=0;
 const body=createBodyMotion();
 let fileTarget=false,hitRegion,touchInput=false;
 let departTiming,away=false,handoff=0,retry=null,failures=0,disposed=false,shownAt=0;
 let ackTimer,retryNeeded=false;
 let cadence=0,oneShot=false,lastPaint=-Infinity;
 function activePeriod(){
  const hz=targetDisplay?.()?.displayFrequency;
  return 1000/(Number.isFinite(hz)&&hz>=24?Math.min(240,hz):60);
 }
 function stopFrame(){
  if(oneShot)clearTimeout(frame);else clearInterval(frame);
  frame=null;
 }
 function snapshot(){
  return {generation:handoff,window:!!pet,owner:away?'pet':'island',visible,frame:!!frame,ack:!!ackTimer,retry:!!retry};
 }
 function report(){if(trace)trace.record(snapshot());}
 function timedPace(){
  // Chromium can follow the monitor even when Windows rounds Node timers
  // to a 15.6 ms tick. Poll only when presentation pulses stop arriving.
  if((grip||landing)&&clock()-lastPaint<Math.max(24,activePeriod()*2))return;
  pace();
 }
 function motionPeriod(){
  return clock()-lastPaint< Math.max(24,activePeriod()*2)?32:activePeriod();
 }
 function setCadence(ms){
  if(!visible||covered||disposed||(frame&&cadence===ms))return;
  stopFrame();cadence=ms;oneShot=ms<32;
  if(!oneShot){frame=setInterval(timedPace,ms);return;}
  // Carry fractional milliseconds forward (180 Hz is 5.556 ms). A late
  // callback samples the current hand once and skips missed deadlines.
  let deadline=clock()+ms;
  function schedule(){
   const handle=setTimeout(()=>{
    if(frame!==handle)return;
    timedPace();
    if(frame!==handle)return;
    const now=clock();
    deadline+=ms*Math.max(1,Math.floor((now-deadline)/ms)+1);
    schedule();
   },Math.max(1,Math.round(deadline-clock())));
   frame=handle;
  }
  schedule();
 }
 function recoverLater(){
  if(disposed||retryNeeded)return;
  if(++failures>=3){retryNeeded=true;endKeyboard('interrupt');recoveryChanged();return;}
  if(wanted())retry=setTimeout(()=>{retry=null;sync();},500*2**(failures-1));
 }
 function prepareDeparture(){
  space?.returnDisplay();
  const a=area(),size=sizeFor(a);
  alignArea(a,size);
  distance??=Math.max(size,a.width/2-85*scale());
  if(!keyboardSource&&mask!==15){
   const start=startPatrol(planFor(a,size),distance,previousStretch);
   previousStretch=start.i;distance=start.at;
  }
  return {...routePoint(a,size,distance),size};
 }
 function ownership(next){
  if(away===next)return;
  duet.cancel();
  if(!next&&rememberOnReturn){
   rememberOnReturn=false;
   if(previousArea&&Number.isFinite(distance))lastPlace=edgePosition(previousArea,distance);
  }
  clearTimeout(ackTimer);ackTimer=null;
  away=next;const token=++handoff;
  transitions.record(next?'departure':'return',token,'island',targetDisplay?.()?.scaleFactor);
  if(!next)recording.finish();
  if(next)ackTimer=setTimeout(()=>{
   if(disposed||visible||!away||handoff!==token)return;
   ownership(false);recoverLater();
  },1200);
  const origin=next?prepareDeparture():last;
  const pose=origin?{...origin,displayId:origin.displayId??targetDisplay?.()?.id}:origin;
  if(!next){contact(0);setCarryState('idle');}
  departTiming=setAway(next,token,reduced?null:pose);report();
  if(!next)reportPosition(clock(),true);
 }
 let hasBadge=false;
 let nativeBounds=null,pendingView,view='0 0 64 64';
 function send(kind,extra={}){
  if(!loaded)return;
  if(kind==='traits'||kind==='depart')extra={...extra,fullscreen,onBattery:battery,lowActivity:!!(space?.state().simple||space?.state().quiet),duetQuiet:duet.quiet,socialRest:Math.max(0,restUntil-clock()),parcel:parcel()};
  if(Object.hasOwn(extra,'parcel'))hasBadge=Boolean(extra.parcel);
  const geometry=pendingView===undefined?{}:{viewBox:pendingView};
  pet.webContents.send('pet:pose',{kind,hz:targetDisplay?.()?.displayFrequency,...traits,...extra,...geometry,handoff});pendingView=undefined;
 }
 let carryState='idle';
 function setCarryState(next){
  if(next===carryState)return;
  carryState=next;if(next!=='drag')previewLanding(null);onCarryState(next);
 }
 let contactCommit=0,lastContact=0,lastContactRevision=null,lastContactBand=0,lastArc='';
 function contact(value,revision=null,band=0,arc=null){
  const key=arc?arc.join('/') : '';
  if(value===lastContact&&revision===lastContactRevision&&band===lastContactBand&&key===lastArc)return;
  lastArc=key;
  lastContactRevision=revision;lastContactBand=band;
  if(value)duet.cancel();
  lastContact=value;
  const period=1000/Math.max(24,Math.min(500,grip?.sourceHz||60,targetDisplay?.()?.displayFrequency||60));
  const now=performance.timeOrigin+performance.now(),presentAt=(Math.floor(now/period)+1)*period;
  const pair={commit:++contactCommit,presentAt};
  onIslandContact(value,{revision,token:handoff,band,arc,...pair});
  send('island-contact',{contact:value,...pair});
 }
 function contactPoint(rect,point){return ['x','y'].map((key,i)=>Math.max(0,Math.min(1,(point[key]-rect[key])/(i?rect.height:rect.width))));}
 function fit(x,y,size,pad,target=clockTarget()){
  if(visible&&target){
   const s=scale(),offset=x+size/2-target.x-target.width/2;
   const xFromClock=offset/s;
   const gap=(Math.abs(offset)-target.width/2-size*.39)/s;
   const nearSide=carryState==='over'?1:Math.max(0,1-Math.abs(gap+2)/17);
   const nearTop=Math.max(0,1-Math.abs(y-target.y)/(32*s));
   // Estimate the arc in contact from the sampled flank closest to the clock.
   const facing=xFromClock<0?1:-1,outline=last?.outline||[];
   let arc=0;
   if(grip?.flank)arc=grip.flank[facing>0?1:0];
   else if(nearSide&&nearTop&&outline.length){
    const tip=Math.max(...outline.map(p=>p[0]*facing));
    for(let i=0;i<outline.length;i++){
     const p=outline[i],q=outline[(i+1)%outline.length];
     if((p[0]+q[0])*.5*facing>=tip-6)arc+=Math.hypot(q[0]-p[0],q[1]-p[1]);
    }
   }
   const stroke=grip?.entry,point=stroke?contactPoint(target,stroke):null;
   contact(Math.sign(xFromClock||1)*Math.round(nearSide*nearTop*16),target.revision,Math.round(Math.min(64,arc)),point);
  }else contact(0);
  const frame=bodyFrame(x,y,size,pad),bounds=frame.bounds,next=frame.viewBox;
  if(next!==view){view=next;pendingView=view;}
  if(!nativeBounds||nativeBounds.width!==bounds.width||nativeBounds.height!==bounds.height)pet.setBounds(bounds);
  else if(nativeBounds.x!==bounds.x||nativeBounds.y!==bounds.y)pet.setPosition(bounds.x,bounds.y);
  if(grip&&dragMeasure.active&&(!nativeBounds||Object.keys(bounds).some(key=>bounds[key]!==nativeBounds[key]))){
   dragMeasure.sample(clock(),targetDisplay?.(),true,false);
  }
  nativeBounds=bounds;return frame;
 }
 function landingDistance(a,size,point,now,stay){
  const target=grip.target;
  const ahead=!stay&&!grip.shift&&traits.petThrowAssist&&project(a,size,point,grip.velocity,now-grip.motionAt,scale());
  if(!ahead)return target.distance;
  const projected=carryTarget(a,size,ahead),limit=size*1.8;
  return projected.side===target.side?target.distance+Math.max(-limit,Math.min(limit,projected.distance-target.distance)):projected.distance;
 }
 function carryTo(cursor,a,size,now,initial=false,inputAt=now){
  const geometryAt=dragMeasure.active?clock():0;
  const rawX=cursor.x-grip.x*size,rawY=cursor.y-grip.y*size;
  const turn=grip.turn;grip.turn=null;
  const previous=grip.target?.side;
  const positioned=placement(a,size,{x:rawX,y:rawY},grip.shift,previous);
  const {x,y}=positioned.position;
  const target=clockTarget(),previousCarry=carryState;
  const targetKey=target&&[target.revision,target.x,target.y,target.width,target.height].join('/');
  const sameTarget=grip.clockKey===targetKey;
  const moved=cursor.x!==grip.cursor.x||cursor.y!==grip.cursor.y;
  const recent=now-grip.motionAt<=180;
  if(!sameTarget||(moved&&!recent))grip.entry=null;
  const crossing=sameTarget&&moved&&recent?clockEntry(target,grip.cursor,cursor,lastContact):null;
  if(crossing)grip.entry=crossing;
  const over=overClock(target,cursor,{x,y,size},lastContact);
  const fringe=sameTarget&&previousCarry==='over'&&!over&&clockEdgeDistance(target,cursor)<=2*scale();
  if(!over&&!fringe)grip.entry=null;
  grip.clockKey=targetKey;
  grip.clockSurface=target;
  const entry=grip.entry;
  const pushedIn=entry&&((cursor.x-entry.x)*entry.nx+(cursor.y-entry.y)*entry.ny)>=4*scale();
  grip.acceptDrop=!grip.shift&&over&&(!entry||entry.inward>=.2||pushedIn);
  setCarryState(grip.acceptDrop||(!grip.shift&&fringe)?'over':'drag');
  grip.target=positioned.target;grip.snapped=Boolean(positioned.snapped);
  const priorPeel=grip.patches;
  grip.patches=!reduced?samplePeel(grip.peel,x,y,size,now):null;
  if(!grip.patches)grip.peel=null;
  const pad=peelPadding(grip.patches,size);
  // Clamp the transparent fringe to the work area, including when a landing returns to a wall.
  fit(x,y,size,insidePadding(x,y,a,size,pad),target);
  if(crossing&&!over){
   const sign=crossing.x<target.x+target.width/2?-1:1;
   contact(sign*6,target.revision,12,contactPoint(target,crossing));
  }
  const recoiling=grip.peel?.broken.some(at=>at!==null);
  const rolling=priorPeel?.some((patch,i)=>patch&&(patch.slide!==grip.patches?.[i]?.slide||patch.strain!==grip.patches?.[i]?.strain));
  if(initial||turn||previousCarry!==carryState||recoiling||rolling||(priorPeel&&!grip.patches)||rawX!==grip.rawX||rawY!==grip.rawY||x!==last.x||y!==last.y||size!==last.size){
   grip.rawX=rawX;grip.rawY=rawY;
   const dt=Math.max(4,now-grip.sampleAt);
   const direction=d=>initial?0:Math.max(-1,Math.min(1,d*32/(dt*size*.45)));
   if(!initial&&(cursor.x!==grip.cursor.x||cursor.y!==grip.cursor.y)){
    const elapsed=Math.max(1,now-grip.motionAt);
    grip.velocity={x:(cursor.x-grip.cursor.x)/elapsed,y:(cursor.y-grip.cursor.y)/elapsed};
    grip.motionAt=now;
   }
   // Continue reporting the hand after the transparent window reaches its stop.
   const toLocal=64/size;
   const contact={offset:[(rawX-x)*toLocal,(rawY-y)*toLocal],
    sides:[x===a.x?-1:x===a.x+a.width-size?1:0,y===a.y?-1:y===a.y+a.height-size?1:0]};
   if(carryState==='over'){
    // The held material stays under the pointer, its free cheek reaches for the eye slot.
    contact.home=[(target.x+target.width*.27-x)*toLocal,(target.y+target.height*.5-y)*toLocal];
   }
   if(grip.patches)contact.peel=grip.patches;
   const measureId=dragMeasure.active?dragMeasure.issue(targetDisplay?.(),inputAt,geometryAt,clock()):undefined;
   send('carry',{...(measureId?{measureId}:{}),dx:direction(turn?.[0]||cursor.x-grip.cursor.x),dy:direction(turn?.[1]||cursor.y-grip.cursor.y),contact,gaze:grip.target.gaze});
  }
  if(carryState==='drag'&&!initial&&!meeting.presentation&&!meeting.guest){
   const at=landingDistance(a,size,{x,y},now,grip.park),spot=routePoint(a,size,at);
   previewLanding(Math.hypot(spot.x-x,spot.y-y)>size*.3?{...spot,size}:null);
  }
  grip.cursor={...cursor};grip.sampleAt=now;
  last={...last,x,y,size,displayId:targetDisplay?.()?.id};
 }
 function insidePadding(x,y,a,size,pad){
  return [Math.max(a.x-x,Math.min(a.x+a.width-size-x,pad?.[0]||0)),
   Math.max(a.y-y,Math.min(a.y+a.height-size-y,pad?.[1]||0))];
 }
 function startLanding(a,size,now,pad){
  hitRegion?.release();
  const start=inArea(last,a,size);fit(start.x,start.y,size,insidePadding(start.x,start.y,a,size,pad));last={...last,...start,size};
  const target=routePoint(a,size,distance);
  const dx=target.x-last.x,dy=target.y-last.y;
  const travelMs=55+Math.hypot(dx,dy)/(2*scale());
  const normal=target.angle*Math.PI/180;
  const normalSpeed=Math.abs(dx*Math.sin(normal)-dy*Math.cos(normal))/travelMs;
  landing={pad,stableAt:now+120,x:last.x,y:last.y,at:now,travelMs,approachX:Math.sign(dx),impact:Math.min(3.6,.12+2*normalSpeed/scale())};
  dwell=now+travelMs+2200;
 }
 let proximitySample=null,aimUntil=0,lastApproachMotion=-Infinity,announcedApproach;
 function pace(){
  if(!visible||covered||fileTarget||(externalHold&&last&&!grip))return;
  const inputAt=grip&&dragMeasure.active?(grip.inputAt??clock()):undefined;
  const cursor=grip?.pointer||screen.getCursorScreenPoint();
  if(grip)trackDisplay(cursor);
  else if(restoreScreenAt&&clock()>=restoreScreenAt&&!pressing&&!keyboardSource&&!menuOpen&&!returning){restoreScreenAt=0;space?.returnDisplay();}
  const a=area(),size=sizeFor(a),now=clock();alignArea(a,size);
  distance??=Math.max(size,a.width/2-85*scale());
  const gap=last?Math.hypot(cursor.x-last.x-size/2,cursor.y-last.y-size/2):Infinity;
  if(!grip&&last&&proximitySample){
   const moved=Math.hypot(cursor.x-proximitySample.x,cursor.y-proximitySample.y);
   const speed=moved/Math.max(1,now-proximitySample.t);
   if(moved>.3)lastApproachMotion=speed>1.8*scale()?-Infinity:now;
   if(moved>.3&&speed<.9*scale()&&gap<size*1.4&&gap<proximitySample.gap)aimUntil=now+310;
   if(speed>1.8*scale()||gap>size*1.6)aimUntil=0;
  }
  proximitySample={...cursor,t:now,gap};
  const close=now<aimUntil;
  if(grip&&last){
   carryTo(cursor,a,size,now,false,inputAt);
   setCadence(now-grip.motionAt<160||grip.peel?.broken.some(t=>t!==null)?motionPeriod():32);
   reportPosition(now);
   tick=now;return;
  }
  if(pressing&&last){tick=now;return;}
  if(landing){
   setCadence(battery?48:motionPeriod());
   const p=routePoint(a,size,distance),elapsed=Math.max(0,now-landing.at);
   const u=reduced?1:Math.min(1,elapsed/landing.travelMs);
   const k=u*u*(2-u);
   const press=reduced?1:Math.max(0,Math.min(1,(elapsed-landing.travelMs)/104));
   const x=Math.round(landing.x+(p.x-landing.x)*k),y=Math.round(landing.y+(p.y-landing.y)*k);
   const fitted=fit(x,y,size,press<1?insidePadding(x,y,a,size,landing.pad):null);last={...p,x,y,size};tick=now;
   const display=targetDisplay?.();refreshBar(display);
   const cut=hotEdges(barMask,display?.bounds,last,size);
   if(cut)hitRegion?.update(p.outline,size,cut,fitted,hasBadge?badgeCenter(p.shape.face,p.shape.angle):null);else hitRegion?.release();
   if(press<1||now<landing.stableAt)send('landing',{shape:p.shape,angle:p.angle,travel:k,press:press*press*(3-2*press)});
   else{const approachX=landing.approachX;touchdown={at:now,impact:landing.impact};landing=null;phase='dock';send('dock',{angle:p.angle,shape:p.shape,approachX});}
   return;
  }
  const dt=Math.min(100,Math.max(0,now-tick));
  const local=space?.state();
  let resting=battery||parked||now<dwell||local?.quiet||traits.focusQuiet||reduced||duet.quiet||duet.active||Boolean(keyboardSource),delta=0;
  if(!resting&&!close&&!returning&&!pressing){
   const step=gait(dt*(local?.warming ? .32 : 1));delta=step.delta*(local?.warming ? .55 : 1);
   const previousDistance=distance;
   if(mask===15){distance+=delta*scale();stretch=step.stretch*scale();load=step.load;resting=step.rest;}
   else{
    const move=advancePatrol(planFor(a,size),distance,delta*scale());
    if(move.turn)gait.face(-Math.sign(delta));
    delta=(move.at-distance)/scale();distance=move.at;
    stretch=move.turn||move.parked?0:step.stretch*scale();load=move.parked?0:step.load;resting=step.rest||move.parked;
   }
   if(space){const safe=space.move(a,size,previousDistance,distance);distance=safe.at;if(safe.turn){gait.face(-Math.sign(delta));dwell=now+650;}}
  }else if(space&&!pressing&&!returning&&!duet.quiet)distance=space.protect(a,size,distance);
  tick=now;
  if(expression&&now-expression.start>=expression.duration){
   const keepPlant=expression.chainOut&&phase==='walk'&&!resting&&!close&&!returning&&!pressing;
   if(!keepPlant||now-expression.start>=expression.duration+96)expression=null;
  }
  const progress=expression?Math.max(0,Math.min(1,(now-expression.start)/expression.duration)):0;
  const fade=Math.min(1,progress/.16,(1-progress)/.16);
  const breathWeight=expression?.action.breath?1-fade*fade*(3-2*fade):1;
  const motion=reduced||battery&&resting?undefined:body(dt,delta,stretch/scale(),breathWeight);
  if(motion){motion.direction=gait.direction();motion.load=load;}
  const settle=touchdown===null?1:Math.min(1,(now-touchdown.at)/270);
  if(settle===1)touchdown=null;
  // Compress the free cheek while both contact points stay on the wall.
  if(motion&&touchdown!==null)motion.lift-=touchdown.impact*Math.sin(settle*Math.PI)*(1-settle);
  const pose=expression&&!reduced?bodyPoseAt(expression.action,progress):undefined;
  const p=routePoint(a,size,distance,reduced?0:stretch,motion,pose);
  const fitted=fit(p.x,p.y,size);
  const display=targetDisplay?.();refreshBar(display);
  if(!pressing)hitRegion?.update(p.outline,size,hotEdges(barMask,display?.bounds,p,size),fitted,hasBadge?badgeCenter(p.shape.face,p.shape.angle):null);
  const kind=returning?phase:touchdown!==null?'dock':close?'look':resting?'idle':p.corner?'corner':'walk';
  const approached=now-lastApproachMotion<=360;
  if(!last||last.shape?.path!==p.shape.path||phase!==kind||approached!==announcedApproach){
   announcedApproach=approached;
   const sample=reduced?undefined:{area:{x:0,y:0,width:a.width,height:a.height},size,distance,
    origin:{x:fitted.bounds.x+fitted.dx-a.x,y:fitted.bounds.y+fitted.dy-a.y},motion,stretch,tick:now};
   send(!phase||phase===kind?'orient':kind,{angle:p.angle,shape:p.shape,sample,direction:gait.direction(),pointerApproached:approached});phase=kind;
  }
  near=close;last={...p,size,displayId:targetDisplay?.()?.id};
  if(now-bearingAt>=600){
   bearingAt=now;const point={x:last.x+size/2,y:last.y+size/2};
   if(!lastBearingPoint||point.x!==lastBearingPoint.x||point.y!==lastBearingPoint.y){lastBearingPoint=point;onBearing(point);}
  }
  reportPosition(now);
  const settled=!close&&!landing&&!touchdown&&!expression&&!pressing&&!grip&&!returning;
  // Patrol contours already interpolate on the compositor clock. Supply
  // at most 60 geometry samples/s; directly moved windows need every position.
  const delay=settled&&battery?350:settled&&reduced?240:settled&&resting?96:touchdown?activePeriod():Math.min(32,Math.max(1000/60,activePeriod()*2));
  setCadence(now<dwell?Math.max(1,Math.min(delay,Math.ceil(dwell-now))):delay);
 }
 function sync(){
  if(disposed)return;
  const nextMask=edgeMask(patrolEdges());
  if(nextMask!==mask){
   mask=nextMask;previousStretch=null;
   if(visible&&mask!==15&&!keyboardSource&&!grip&&!pressing&&!returning&&!fileTarget){
    const a=area();
    if(!locate(planFor(a,sizeFor(a)),distance)){
     stopFrame();visible=false;pet.hide();ownership(false);
    }
   }
  }
  const want=!retryNeeded&&wanted();
  if(!want){recording.finish();if(visible)send('cancel-input');locatingUntil=0;dragMeasure.finish('收起');endKeyboard('interrupt');if(fileTarget)onFileHover(false);fileTarget=false;pressing=false;expression=null;clearTimeout(retry);retry=null;stopFrame();grip=landing=touchdown=null;visible=returning=false;pet?.hide();ownership(false);return;}
  if(retry)return;
  if(!pet){
   pet=new BrowserWindow({parent:owner,focusable:!fullscreen,width:38,height:38,frame:false,transparent:true,backgroundColor:'#00000000',show:false,hasShadow:false,skipTaskbar:true,resizable:false,alwaysOnTop:pinned(),webPreferences:{backgroundThrottling:false,sandbox:true,contextIsolation:true,nodeIntegration:false,preload:path.join(__dirname,'companion-preload.cjs')}});
   hitRegion=companionHitRegion(pet,touchInput);
   pet.setMenu(null);pet.webContents.setWindowOpenHandler(()=>({action:'deny'}));pet.webContents.on('will-navigate',(e,u)=>{if(u!==url)e.preventDefault();});
   const current=pet;
   current.on('closed',()=>{
    if(current!==pet)return;
    previewLanding(null);if(!disposed)onPetWindowLost();
    dragMeasure.finish('窗口关闭');endKeyboard('interrupt');
    if(visible&&clock()-shownAt>10000)failures=0;
    stopFrame();pet=null;if(fileTarget)onFileHover(false);fileTarget=false;pressing=loaded=visible=returning=false;grip=landing=touchdown=null;
    ownership(false);
    if(!disposed&&requested&&allowed())recoverLater();
   });
   current.webContents.on('context-menu',(_event,params)=>{
    if(params?.menuSourceType!=='mouse'||grip||pressing||!visible||fileTarget||returning)return;
    openFeedback(current);
   });
   const recover=()=>{if(pet===current)current.destroy();};
   current.webContents.on('render-process-gone',recover);
   let painted=false,documentLoaded=false;
   function activateDocument(){
    if(pet!==current||!painted||!documentLoaded)return;
    documentLoaded=false;
    if(loaded)endKeyboard('interrupt');
    loaded=true;send('traits');
    if(visible&&wanted()){
     // A reloaded document has no active pointer. Retire packets from its old renderer.
     setAway(true,++handoff);beginDisplay();return;
    }
    sync();
   }
   current.once('ready-to-show',()=>{painted=true;activateDocument();});
   current.webContents.on('did-finish-load',()=>{documentLoaded=true;activateDocument();});
   current.loadFile(file)?.catch(recover);return;
  }
  if(!loaded)return;
  pet.setAlwaysOnTop(pinned(),'floating');
  ownership(true);
 }
 function beginDisplay(){
  previewLanding(null);
  dragMeasure.finish('窗口重新显示');
  clearTimeout(ackTimer);ackTimer=null;
  stopFrame();fileTarget=pressing=returning=false;grip=landing=touchdown=expression=null;
  // Hidden HWNDs cannot stay occluded owners. Resample after this first visible pose.
  covered=false;send('visibility',{covered:false});
  barKey=null;visible=true;shownAt=tick=clock();dwell=tick+1300;phase='';last=null;nativeBounds=null;pendingView='0 0 64 64';
  reportedAt=-Infinity;reportedPosition=null;
  pace();pet.showInactive();transitions.record('painted',handoff,'pet',targetDisplay?.()?.scaleFactor);rememberOnReturn=true;send('depart',{angle:last.angle,direction:gait.direction(),cutoverAt:departTiming?.endsAt});departTiming=null;report();
  if(keyboardSource)showKeyboardFocus();
 }
 function acknowledge(token){
  if(token===handoff&&!away){transitions.record('settled',token,'island',targetDisplay?.()?.scaleFactor);return;}
  if(token!==handoff||!away||!loaded||visible)return;
  if(!wanted()){sync();return;}
  if(!pet||pet.isDestroyed?.()||pet.webContents.isDestroyed?.()||pet.webContents.isCrashed?.()){
   if(pet&&!pet.isDestroyed?.())pet.destroy();
   return;
  }
  beginDisplay();
 }
 function returnToIsland(point,ai,automatic=false,files,destination){
  const keyboard=Boolean(keyboardSource);endKeyboard('open');requested=false;
  // Give the main island its eyes back before opening at the pet.
  const pose={size:last.size,shape:last.shape};
  sync();
  summon(point,ai,automatic,pose,files,keyboard,destination);
 }
 function presentationFrame(e,token){
  if(!visible||covered||fileTarget||(!grip&&!landing)||!pet||token!==handoff||e.sender!==pet.webContents||
   e.senderFrame!==pet.webContents.mainFrame||e.senderFrame.url!==url)return;
  lastPaint=clock();
  if(grip&&dragMeasure.active)dragMeasure.sample(lastPaint,targetDisplay?.(),false,true);
  pace();
 }
 function command(e,kind,value,displayToken){
  if(!pet||e.sender!==pet.webContents||e.senderFrame!==pet.webContents.mainFrame||e.senderFrame.url!==url)return;
  if(kind==='park-modifier'&&grip&&visible&&displayToken===handoff){grip.park=value===true;return;}
  if(kind==='reduce'){reduced=value===true;if(reduced)expression=null;return;}
  if(!visible||displayToken!==handoff||!permitted()||!last||!peerVisible)return;
  if(kind==='relay-text'&&!grip&&!fileTarget&&!returning&&typeof value==='string'&&value.trim()&&value.length<=2001){
   const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
   returnToIsland(point,false,false,undefined,{kind:'task-relay',action:'text',text:value});return;
  }
  if(kind==='parcel-open'){if(value?.source==='reminder')openParcel('reminder',value.id);else openParcel(value);return;}
  if(kind==='outline-sample'){if(grip&&recording.active)recording.add(clock(),value,grip.inputAt);return;}
  if(kind==='drag-measured'){if(grip&&dragMeasure.active)dragMeasure.submitted(value);return;}
  if(['press','grab','expression','unpress','release','resume','file-leave'].includes(kind))setCadence(kind==='grab'||kind==='release'?activePeriod():32);
  if(['press','grab','file-enter','keyboard'].includes(kind))duet.cancel();
  if(kind==='stroke-done'&&!fileTarget&&!grip&&!returning){if(clock()>=practiceUntil&&clock()>=restUntil)onInteraction('stroke');return;}
  if(kind==='keyboard'){keyboard(value);return;}
  if(kind==='file-enter'){endKeyboard('abandon');hitRegion?.release();if(!fileTarget)onFileHover(true);fileTarget=true;returning=false;return;}
  if(kind==='file-leave'){if(fileTarget)onFileHover(false);fileTarget=false;tick=clock();if(!wanted())sync();return;}
  if(fileTarget){
   if(kind!=='file-drop')return;
   const {SHELF_LIMITS}=require('../src/model.mjs');
   if(!value||!Array.isArray(value.files)||value.files.length>SHELF_LIMITS.count)return;
   let total=0;
   for(const f of value.files){
    if(!f||!(f.bytes instanceof Uint8Array)||typeof f.name!=='string'||!f.name||f.name.length>1000||
       typeof f.type!=='string'||f.type.length>256||f.bytes.byteLength>SHELF_LIMITS.fileBytes)return;
    total+=f.bytes.byteLength;
   }
   if(value.failures!==undefined&&(!Array.isArray(value.failures)||value.failures.length>1024||
      value.failures.length>value.rejected||value.failures.some(f=>!f||typeof f.name!=='string'||f.name.length>1000||
      typeof f.reason!=='string'||f.reason.length>160)))return;
   if(total>SHELF_LIMITS.totalBytes||!Number.isSafeInteger(value.rejected)||value.rejected<0||
      typeof value.error!=='string'||value.error.length>160)return;
   const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
   returnToIsland(point,false,false,value);return;
  }
  if(kind==='expression'){
    if(duet.active||duet.quiet)return;
   if(reduced||grip||!value||!Number.isFinite(value.duration))return;
   const action=findAction(value.name);
   if(action){
    const duration=Math.min(2200,Math.max(160,value.duration));
    const start=receivedStart(value.startAt,performance.timeOrigin+performance.now(),clock(),duration);
    feedback.record(action,value.previous,last.angle,gait.direction(),Math.round(start));
    if(value.eyeOnly===true){expression=null;return;}
    const score=playScore(action,{watch:value.watch,chainIn:value.chainIn===true,chainOut:value.chainOut===true,direction:value.direction===-1?-1:1});
    expression={action:score,chainOut:action.group==='walk'&&value.chainOut===true,start,duration};
   }
   return;
  }
  if(kind==='undo'){undoPlacement();return;}
  if(kind==='pointer'&&grip&&finitePoint(value)){
   grip.inputAt=clock();if(grip.pointer)grip.pointer={x:value.x,y:value.y};
   if(Array.isArray(value.flank)&&value.flank.length===2&&value.flank.every(n=>Number.isInteger(n)&&n>=0&&n<=64))grip.flank=value.flank;
   if(Array.isArray(value.turn)&&value.turn.length===2&&value.turn.every(Number.isFinite)&&value.turn.some(Boolean)){
    grip.turn=value.turn;
   }
   grip.shift=value.shiftKey===true;return;
  }
  if(kind==='snap'&&grip){grip.shift=value===true;pace();return;}
  if(kind==='press'){hitRegion?.release();pressing=true;return;}
  if(kind==='unpress'){
   if(pressing&&landing)startLanding(area(),last.size,clock());
   pressing=false;if(!wanted())sync();return;
  }
  if(kind==='grab'&&value&&[value.x,value.y].every(Number.isFinite)){
   lastPaint=-Infinity;
   const offset=v=>Math.max(0,Math.min(1,v));
   const direct=value.pointerType==='touch'||value.pointerType==='pen';
   if(direct&&!finitePoint(value.point))return;
   const cursor=direct?value.point:screen.getCursorScreenPoint(),now=clock(),a=area(),size=sizeFor(a);
   alignArea(a,size);
   pressing=false;expression=null;grip={peel:!reduced&&!landing?beginPeel(last,a,[offset(value.x)*64,offset(value.y)*64]):null,x:offset(value.x),y:offset(value.y),cursor,sampleAt:now,
    sourceHz:targetDisplay?.()?.displayFrequency,origin:{distance,area:{...a},displayId:targetDisplay?.()?.id},grabStart:{...cursor},seamOrigin:{...cursor},
    pointer:direct?{...cursor}:null,shift:value.shiftKey===true,motionAt:now,velocity:{x:0,y:0}};
   dragMeasure.begin(now,targetDisplay?.());if(recording.begin(now))send('record-outline');
   if(value.latch&&traits.petClickPlace)pet.focus?.();
   landing=touchdown=null;carryTo(cursor,a,size,now,true);return;
  }
  if((kind==='release'||kind==='cancel-grab')&&grip){
   recording.finish();send('end-outline');
   const point=finitePoint(value)?value:grip.pointer||screen.getCursorScreenPoint();
   if(kind==='release')trackDisplay(point);else restorePlacement(grip.origin);
   const a=area(),size=sizeFor(a),now=clock();alignArea(a,size);
   if(kind==='release'){
    if(typeof value?.shiftKey==='boolean')grip.shift=value.shiftKey;
    // A rejected button-up spike may already have reached native cursor polling.
    if(value?.settled===true)grip.clockKey=undefined;
    carryTo(point,a,size,now);
    if(value?.settled===true)grip.velocity={x:0,y:0};
    if(Math.hypot(point.x-grip.grabStart.x,point.y-grip.grabStart.y)>=4&&clock()>=practiceUntil)onInteraction('play');
    if(grip.acceptDrop){
     // The release packet owns the screen point and the current carried skin.
     // A pet grabbed on a side or the bottom can have a different last patrol pose.
     const snap=value?.skin;
     const pair=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=128);
     const valid=snap?.points?.length===48&&Array.isArray(snap.points)&&snap.points.every(pair)&&pair(snap.face)&&Number.isFinite(snap.angle);
     const top=routePoint(a,size,last.x+size/2-a.x);
     const shape=valid?{shoulderContact:lastContact,points:snap.points,path:skinPath(snap.points),face:snap.face,angle:snap.angle,glint:cheekGlint(snap.points,snap.face,snap.angle)}:top.shape;
     // Preserve the last approach direction even if the user pauses before releasing.
     const {x:vx,y:vy}=grip.velocity;
     const entry=grip.entry?.side||(Math.abs(vy)>Math.abs(vx)?(vy>0?'top':'bottom'):(vx>=0?'left':'right'));
     const speed=Math.min(1,Math.hypot(vx,vy)/scale()/1.35)*Math.max(0,1-(now-grip.motionAt)/160);
     last={...last,angle:0,shape,fromDrop:true,clockSurface:grip.clockSurface,entry,entryPoint:grip.entry&&grip.clockSurface?contactPoint(grip.clockSurface,grip.entry):null,speed,sourceHz:grip.sourceHz};
     // Start the next patrol beside the clock, even after a drop on its centre.
     distance=Math.max(size,Math.min(a.width-size,a.width/2+(last.x+size/2<a.x+a.width/2?-1:1)*85*scale()));
     dragMeasure.finish('拖回岛内');endKeyboard('interrupt');requested=false;setCarryState('home');
     sync();return;
    }
    parked=value?.altKey===true;
    const dropDistance=landingDistance(a,size,last,now,parked);
    if(Math.hypot(point.x-grip.grabStart.x,point.y-grip.grabStart.y)>=4){
     placements.push(grip.origin);
     if(placements.length>10)placements.shift();
    }
    distance=dropDistance;
   }
   // While carried, distance still points to the last planted location.
   setCarryState('idle');
   const pad=peelPadding(grip.patches,size);
   dragMeasure.finish(kind==='release'?'松手':'取消抓取');
   if(kind==='release'){space?.relocate();restoreScreenAt=clock()+4500;}
   grip=null;gait=createGait();stretch=load=0;
   if(!wanted()){sync();return;}
   startLanding(a,size,clock(),pad);return;
  }
  if(kind==='resume'){returning=false;expression=null;if(!wanted())sync();return;}
  if(kind==='hold'){returning=true;return;}
  if(kind==='open'&&returning&&(clock()<locatingUntil||fullscreen||space?.state().fullscreen)){returning=false;signalPeer(clock()<locatingUntil?'island':'focus');locatingUntil=0;send('resume-local');return;}
  if(kind==='open'&&returning){const p={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};returnToIsland(p,value===true);}
 }
 const displayChanged=()=>{lastBearingPoint=null;map=null;barKey=null;barToken++;barMask=0;if(visible&&last)pace();};
 const ownEvents=getDisplays?[]:['display-removed','display-metrics-changed'];
 for(const event of ownEvents)screen.on?.(event,displayChanged);
 ipcMain.handle?.('pet:presentation-frame',presentationFrame);
 ipcMain.on('pet:command',command);
 function signalPeer(mode){
  if(!visible||!last||!peerVisible||!permitted())return false;
  if(mode==='pet'){locatingUntil=clock()+3200;send('locate',{direction:gait.direction(),angle:last.angle});}
  onPeerSignal(mode,{x:last.x+last.size/2,y:last.y+last.size/2});return true;
 }
 function environment(next){
  if(typeof next.fullscreen==='boolean'&&fullscreen!==next.fullscreen){
   fullscreen=next.fullscreen;if(pet&&!pet.isDestroyed()&&!keyboardSource)pet.setFocusable?.(!fullscreen);
   send('fullscreen',{fullscreen});
  }
  if(typeof next.peer==='boolean'&&peerVisible!==next.peer){
   peerVisible=next.peer;
   if(!peerVisible){send('cancel-input');grip=null;pressing=returning=false;recording.finish();dragMeasure.finish('桌面变化');setCarryState('idle');if(fileTarget)onFileHover(false);fileTarget=false;}
  }
  if(typeof next.onBattery==='boolean'&&battery!==next.onBattery){battery=next.onBattery;send('traits');}
  if(typeof next.covered!=='boolean'||covered===next.covered)return;
  covered=next.covered;tick=clock();send('visibility',{covered});
  if(covered){stopFrame();if(grip||pressing){send('cancel-input');pressing=false;grip=null;recording.finish();dragMeasure.finish('遮挡');setCarryState('idle');}}
  else if(visible){phase='';pace();if(!frame)setCadence(32);}
 }
 return {relayFocus:()=>{if(visible&&peerVisible&&!covered)send('relay-focus');},locatePeer:()=>signalPeer('pet'),environment,peerHandle:()=>pet&&!pet.isDestroyed?.()?pet.getNativeWindowHandle?.().readBigUInt64LE().toString(16):null,spaceChanged(){send('traits');sync();},meeting(value){meeting=value;send('parcel',{parcel:parcel()});},holdForShortcut(value){externalHold=value;tick=clock();},setParcelHint,clearParcelHints,duetRequest,duetMenu,get duetSnapshot(){return duetSnapshot;},get duetQuiet(){return duet.quiet||duet.active;},position,openFeedback,diagnostics:snapshot,get retryNeeded(){return retryNeeded;},retry(){
  if(!retryNeeded||disposed)return;
  retryNeeded=false;failures=0;requested=true;recoveryChanged();sync();
 },displayChanged,input(type){const mode=inputMode(type);if(mode!==undefined){touchInput=mode;hitRegion?.mode(mode);}},peek(token,canOpen){
  if(token!==handoff||!visible||!last||externalHold||keyboardSource||!allowed()||fileTarget||near||pressing||grip||landing||returning||menuOpen)return;
  const point={x:last.x+last.size/2,y:last.y+last.size/2,angle:last.angle,corner:last.corner};
  if(!canOpen(point))return;
  returnToIsland(point,false,true);
 },focusKeyboard,interruptKeyboard(){endKeyboard('interrupt');sync();},request(value){requested=value;sync();},sync,acknowledge,traits(v){traits=v;send('traits');},close(){clearTimeout(quietReturnTimer);clearTimeout(receiptTimer);duet.cancel();for(const event of ownEvents)screen.removeListener?.(event,displayChanged);disposed=true;clearTimeout(ackTimer);ackTimer=null;clearTimeout(retry);stopFrame();ipcMain.removeHandler?.('pet:presentation-frame');ipcMain.removeListener('pet:command',command);pet?.destroy();pet=null;frame=retry=null;visible=false;report();}};
}
module.exports={createCompanion};
