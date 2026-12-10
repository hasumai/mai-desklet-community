import { uiText } from './locale.mjs';
import { petRecallLabels } from './companion-timings.mjs';
import {duetPlayer} from './joint-play-ui.mjs';
import {companionKeyboard} from './companion-keyboard.mjs';
import {surfaceGesture,createHoverIntent,pointerSamples,carrySamples,releasePoint} from './companion-intent.mjs';
import {attachFileDrop} from './companion-files.mjs';
import {pairedFrame} from './companion-render-budget.mjs';
import {carryShape} from './companion-carry.mjs';
import {eyeAxisCorrection,boundedGaze,eyeOffsets,eyePose} from './companion-eyes.mjs';
import {playScore,facePoseAt} from './companion-actions.mjs';
import {badgeCenter,createPoseFrames} from './companion-frames.mjs';
import {createActionDirector,createPlaybackAudit,horizontalSide} from './companion-director.mjs';
const api=window.companion,byId=id=>document.getElementById(id),button=byId('pet'),motion=matchMedia('(prefers-reduced-motion:reduce)');
let dragGaze=null,faceAngle=0;
const translate=([x,y])=>'translate('+x+'px,'+y+'px)';
function setTracking(x,y){
 byId('tracking').style.transform=translate(boundedGaze(x,y,1.6,1.25));
}
const parcelMark=byId('parcel-mark');
let faceCenter=[32,28],badgeHovered=false,badgeAction=null,pressedBadge;
function positionBadge(){
 const [x,y]=badgeCenter(faceCenter,faceAngle);
 parcelMark.setAttribute('transform',`translate(${x-45} ${y-40})`);
}
function orientGaze(angle,center){
 byId('eye-axis').setAttribute('transform','rotate('+eyeAxisCorrection(angle)+' 32 28)');
 faceAngle=angle;if(center)faceCenter=center;
 if(button.dataset.parcel)positionBadge();
 if(!dragGaze)return;
 const r=angle*Math.PI/180,[dx,dy]=dragGaze;
 byId('gaze').style.transform=translate(boundedGaze(3*(dx*Math.cos(r)+dy*Math.sin(r)),3*(dy*Math.cos(r)-dx*Math.sin(r)),4.7,4.7));
}
const shape=carryShape(byId('skin'),byId('surface'),()=>motion.matches,orientGaze,sample=>api.command('drag-measured',sample),points=>api.command('outline-sample',points));
let lastFlank='';
const framePlayer=createPoseFrames(value=>shape.edge(value,false),()=>performance.now(),
 fn=>requestAnimationFrame(fn),id=>cancelAnimationFrame(id));
const director=createActionDirector(Math.random,performance.now()),audit=createPlaybackAudit();
Object.defineProperty(window,'companionPlaybackSnapshot',{value:()=>audit.snapshot()});
let animations=[],pressed=null,dragging=false,returning=false,hoverTimer,repeatTimer,group='idle',hoverAnchor=null,affinity=0,suppressHover=false;
let covered=false,battery=false,fullscreen=false,locatorTimer;
let lowActivity=false,focusQuiet=false,duetQuiet=false,socialRestUntil=0,menuHoverBlocked=false;
let activeUntil=0,activeKind='',openTimer,ambientAt=0,chainNext=false,lastAngle=0,travelSign=1,chainSign=1;
let auditTimer,auditFrame,auditPlaying=false;
let cueTimer,againstWall=false;
function clearEyeCue(){clearTimeout(cueTimer);delete button.dataset.eyeCue;}
function staticEyeCue(kind,force=false){
 if(!force&&!motion.matches)return;
 clearEyeCue();button.dataset.eyeCue=kind;
 cueTimer=setTimeout(clearEyeCue,kind==='land'?340:240);
}
function closeAnimation(){
 framePlayer.clearScore();
 clearTimeout(auditTimer);cancelAnimationFrame(auditFrame);
 if(auditPlaying){
  if(performance.now()>=activeUntil)audit.finish();else audit.interrupt();
  auditPlaying=false;
 }
 for(const animation of animations)animation.cancel();
 animations=[];
}
function continuePatrol(){
 clearTimeout(repeatTimer);
 if(covered||battery||lowActivity||focusQuiet||duetQuiet||document.hidden||pressed||dragging||returning||button.hasAttribute('data-stroking')||motion.matches)return;
 const wait=Math.max(ambientAt,activeUntil)-performance.now();
 if(wait>1){repeatTimer=setTimeout(continuePatrol,wait);return;}
 const chainIn=chainNext&&group==='walk';
 const kind=chainIn?'walk':director.ambient(group);
 const eyeOnly=kind==='look'&&group==='walk';
 const chainOut=kind==='walk'&&!chainIn;
 paint(kind,eyeOnly?650:1100,{chainIn,chainOut,eyeOnly,watch:kind==='look'&&!eyeOnly?'resting':undefined});
}
function changePhase(kind){
 group=kind;
 if(kind!=='walk'&&chainNext){chainNext=false;ambientAt=activeUntil+director.pause(performance.now());}
 continuePatrol();
}
function paint(kind,duration=1100,{chainIn=false,chainOut=false,eyeOnly=false,side,watch,strokeSide,cutoverAt}={}){
 if((kind==='touch'||kind==='look')&&tired(performance.now()))return;
 clearTimeout(repeatTimer);
 closeAnimation();
 chainNext=chainOut;
 let action;
 if(kind!=='touch')action=director.pick(kind,side);
 else action=strokeSide===undefined?director.tap():director.stroke(strokeSide);
 const direction=kind==='walk'?(chainIn?chainSign:travelSign):1;
 if(chainOut)chainSign=direction;
 const score=playScore(action,{chainIn,chainOut,direction,watch});
 button.dataset.action=action.name;
 const received=performance.now();
 // A late receipt joins the shared beat. An explicitly interrupted island
 // animation may finish early, in which case the companion starts immediately.
 const now=Number.isFinite(cutoverAt)?Math.min(received,cutoverAt-performance.timeOrigin):received;
 if(received-now>=duration){activeUntil=ambientAt=received;changePhase('idle');return;}
 const previous=kind==='depart'?'island':kind==='dock'?'landing':activeKind||group;
 activeKind=kind;activeUntil=now+duration;
 ambientAt=activeUntil+(chainOut?0:director.pause(now));
 if(motion.matches)return;
 api.command('expression',{name:action.name,duration,eyeOnly,chainIn,chainOut,direction,watch,previous,startAt:performance.timeOrigin+now});
 const strength=eyeOnly ? .45 : 1;
 const offsets=eyeOffsets(score,duration),peak=score.offsets[score.peak];
 const frames=offsets.map(offset=>{
  const pose=eyePose(action.name,facePoseAt(score,offset).height,offset,duration,{held:Boolean(pressed),strength,peak});
  const i=score.offsets.indexOf(offset);
  return {offset,easing:i<0?'ease-in-out':score.easings[i],pose};
 });
 byId('eyes').style.setProperty('--lid-anchor',(100*frames[0].pose.anchor)+'%');
 animations=['left','right'].map(eye=>byId('eye-'+eye).animate(frames.map(({offset,easing,pose})=>({
  offset,easing,transform:'scale('+pose[eye][0]+','+pose[eye][1]+')'
 })),{duration}));
 animations.push(byId('gaze').animate(score.poses.map((p,i)=>{
  const x=eyeOnly?travelSign*(.7*Math.sin(Math.PI*score.offsets[i])+.3*Math.abs(p[3])):p[3];
  const y=eyeOnly?p[4]*.18:p[4];
  return {offset:score.offsets[i],easing:score.easings[i],transform:translate(boundedGaze(x,y,3.4,2.75))};
 }),{duration}));
 for(const animation of animations)animation.startTime=now;
 framePlayer.play(eyeOnly?null:score,now,duration,chainOut,kind==='touch');
 audit.start(kind);auditPlaying=true;
 // A hidden or interrupted score must not receive credit for a pose that was never visible.
 auditTimer=setTimeout(()=>{
  auditFrame=requestAnimationFrame(()=>{
   const progress=(performance.now()-now)/duration;
   if(!auditPlaying||document.hidden||progress>score.offsets[score.peak+1])return;
   audit.primary();
  });
 },Math.max(0,now+duration*score.offsets[score.peak]-received));
 const lastAnimation=animations[0];
 lastAnimation.onfinish=()=>{
  if(auditPlaying&&lastAnimation===animations[0]){audit.finish();auditPlaying=false;}
 };
 repeatTimer=setTimeout(continuePatrol,Math.max(0,ambientAt-received));
}
function clearHover(){clearTimeout(hoverTimer);hoverAnchor=null;}
let gazeSettle,greetingTimer,pointerApproached,hoverEntry,hoverOpening=false,hoverPointer=null;
const intent=createHoverIntent(),gesture=surfaceGesture();
let recentTouches=[],fatigueUntil=0,occludedUntil=0;
function tired(now){return now<Math.max(fatigueUntil,socialRestUntil);}
function noteTouch(now){
 recentTouches=recentTouches.filter(t=>now-t<7000);recentTouches.push(now);
 if(recentTouches.length>=7){
  fatigueUntil=now+4200;recentTouches=[];button.dataset.tired='';
  setTimeout(()=>{if(performance.now()>=fatigueUntil)delete button.dataset.tired;},4201);
 }
}
function reactGesture(result,now){
 if(tired(now))return;
 clearTimeout(greetingTimer);clearHover();endStroke();clearTimeout(leaveTimer);clearTimeout(gestureReset);
 gestureConsumed=true;director.attention(now);
 const duration=Math.round(560+Math.max(0,1-result.speed)*330);
 paint('touch',duration,{strokeSide:result.direction});
 if(!motion.matches){
  const frames=result.kind==='circle'?[{transform:'scale(1)'},{transform:'scale(.88,1.08)'},{transform:'scale(1)'}]:
   [{transform:'translateX(0)'},{transform:'translateX('+result.direction*1.8+'px)'},{transform:'translateX(0)'}];
  byId('social-shell').animate(frames,{duration,easing:'ease-in-out'});
 }
 api.command('stroke-done');noteTouch(now);
 gestureReset=setTimeout(()=>{gestureConsumed=false;gesture.reset();intent.resetStroke();},duration);
}
let gestureConsumed=false,gestureReset;
let strokeRest,strokeSpeed=.5,strokeTime=0,lastBrushAt=null,leaveTimer,reading=false,lastLeave=-Infinity;
function clearCarryRest(){clearTimeout(gazeSettle);delete button.dataset.gazeRest;}
let settleEyes=[];
function stopEyeRelax(){for(const a of settleEyes)a.cancel();settleEyes=[];}
function endStroke(){
 const relax=lastBrushAt!==null&&strokeTime>=120&&!motion.matches&&!pressed&&!document.hidden;
 if(relax){
  stopEyeRelax();
  ['left','right'].forEach((side,i)=>{
   const a=byId('eye-'+side).animate([{scale:'1 .8'},{scale:'1 1'}],{duration:Math.round(150+90*(1-strokeSpeed)),delay:i*48,easing:'ease-out',fill:'backwards'});
   settleEyes.push(a);
  });
 }
 if(lastBrushAt!==null&&!tired(performance.now())){api.command('stroke-done');noteTouch(performance.now());}
 clearStroke();
}
function clearStroke(){
 clearTimeout(strokeRest);lastBrushAt=null;strokeTime=0;intent.resetStroke();
 delete button.dataset.stroking;button.style.removeProperty('--stroke-openness');
}
function brush(vector,now,speed){
 const initial=lastBrushAt===null;
 strokeSpeed=initial?Math.min(1,speed):.7*strokeSpeed+.3*Math.min(1,speed);
 const r=faceAngle*Math.PI/180;
 const x=vector[0]*Math.cos(r)+vector[1]*Math.sin(r);
 const y=vector[1]*Math.cos(r)-vector[0]*Math.sin(r);
 clearTimeout(greetingTimer);clearHover();director.attention(now);
 if(initial){
  stopEyeRelax();button.style.removeProperty('--social-lean');
  button.dataset.stroking='';paint('touch',Math.round(560+330*(1-strokeSpeed)),{strokeSide:x});
 }else strokeTime+=Math.min(110,now-lastBrushAt);
 lastBrushAt=now;
 if(!motion.matches){
  button.style.setProperty('--stroke-openness',String(1-.28*Math.min(1,strokeTime/1050)));
  const lean=.45+1.05*affinity;
  setTracking(x*lean,y*lean);
 }
 clearTimeout(strokeRest);strokeRest=setTimeout(()=>{
  endStroke();centerTracking();continuePatrol();
 },270+affinity*240);
}
function open(ai,fromHover=false){
 if(returning||dragging||pressed)return;
 hoverOpening=fromHover;returning=true;centerTracking();clearHover();api.command('hold');if(!battery&&!fullscreen&&!button.hasAttribute('data-locating'))paint('return',230,{side:horizontalSide(lastAngle)});
 clearTimeout(openTimer);openTimer=setTimeout(()=>{if(returning)api.command('open',ai);},motion.matches||battery||fullscreen||button.hasAttribute('data-locating')?0:230);
}
let petHoverOpen=true,petHoverDelay=650,petHoldDelay=480;
function dwell(e,moved=false){
 if(!petHoverOpen||badgeHovered||fullscreen||button.hasAttribute('data-locating'))return;
 if(pressed||returning||suppressHover||menuHoverBlocked||tired(performance.now())||e.buttons||e.pointerType==='touch')return;
 if(hoverAnchor&&!moved)return;
 clearHover();hoverAnchor={x:e.screenX,y:e.screenY};hoverTimer=setTimeout(()=>open(false,true),petHoverDelay);
}
function cancelHoverOpen(){
 if(!returning||!hoverOpening)return;
 clearTimeout(openTimer);
 hoverOpening=returning=false;
 closeAnimation();
 activeUntil=ambientAt=0;
 api.command('resume');
 changePhase(group);
}
function lift(latch=false){
 if(!pressed||dragging)return;
 centerTracking();clearTimeout(longTimer);
 dragging=true;lastFlank='';shape.lift();button.dataset.carried='';
 api.command('grab',{...pressed.offset,pointerType:pressed.type,point:pressed.point,shiftKey:shiftDown,latch});
 closeAnimation();
}
let pressSerial=0,cancelledClick=0,penNear=null,latched=false;
let longTimer,tapTimer,pendingTap=null,shiftDown=false;
let petSteady=false,petClickHint=true,petSideButton=0,petRecallTarget='assistant';
function refreshClickHint(){
 if(!petClickHint){button.title='';return;}
 button.title=petClickPlace?uiText('主键点取，再点放下'):petRecallTarget==='assistant'?uiText('主键轻点问 AI'):uiText('主键轻点打开{0}',uiText(petRecallLabels[petRecallTarget]));
}
let petClickPlace=false,petLongPress=false,dragTolerance={x:4,y:4};
const direct=kind=>kind==='touch'||kind==='pen';
const penAux=e=>e.pointerType==='pen'&&(e.button===5||e.button===2||(e.buttons&34)!==0);
function dragLimit(e){
 const contact=diameter=>Math.min(20,Math.max(10,(Number.isFinite(diameter)?diameter:1)*.45));
 const threshold=(system,width)=>Math.max(1+system+(petSteady&&e.pointerType==='mouse'?5:0),e.pointerType==='touch'?contact(width):e.pointerType==='pen'?6:5);
 return {x:threshold(dragTolerance.x,e.width),y:threshold(dragTolerance.y,e.height)};
}
function penFeedback(p){
 const pressure=p.pressure;
 if(pressed?.type!=='pen'||!Number.isFinite(pressure)||pressure<=0||pressure>1)return;
 if(pressed.firstPressure==null){pressed.firstPressure=pressure;return;}
 if(!pressed.variablePressure&&Math.abs(pressure-pressed.firstPressure)<.035)return;
 pressed.variablePressure=true;
 button.style.setProperty('--pen-eye-height',String(.98-.21*pressure));
}
function clearTap(notify=true){
 clearTimeout(tapTimer);
 if(pendingTap&&notify)api.command('unpress');
 pendingTap=null;
}
function finishTouch(p){
 if(p.doubleTap){api.command('unpress');open(false);return;}
 pendingTap={x:p.x,y:p.y,at:performance.now()};
 tapTimer=setTimeout(()=>{clearTap();open(true);},270);
}
function setShift(next){
 next=Boolean(next);
 if(next===shiftDown)return;
 shiftDown=next;
 if(dragging)api.command('snap',next);
}
function setPlacementCue(event){
 const mark=event.altKey?'park':event.shiftKey?'precise':'';
 if((mark==='park')!==(button.dataset.placement==='park'))api.command('park-modifier',mark==='park');
 if(mark)button.dataset.placement=mark;else delete button.dataset.placement;
}
function finishCarry(cancel,e={},point={x:e.screenX,y:e.screenY}){
 dragGaze=null;
 const settled=!cancel&&(point.x!==e.screenX||point.y!==e.screenY);
 api.command(cancel?'cancel-grab':'release',cancel?undefined:{...point,settled,shiftKey:Boolean(e.shiftKey),altKey:Boolean(e.altKey),skin:shape.dropSkin()});
 latched=dragging=false;suppressHover=true;clearCarryRest();
 delete button.dataset.placement;delete button.dataset.carried;delete button.dataset.latched;byId('gaze').style.transform='';
}
let carryInputFrame=0;
function clearCarryInput(){
 cancelAnimationFrame(carryInputFrame);carryInputFrame=0;
}
function flushCarryInput(){
 clearCarryInput();
 if(!pressed||!dragging)return;
 const sample=pressed.samples.take();
 const flank=shape.flank?.(),key=flank?.join('/')||'';
 if(direct(pressed.type)||sample.turn.some(Boolean)||key!==lastFlank){
  api.command('pointer',{...sample,shiftKey:shiftDown,...(flank?{flank}:{})});lastFlank=key;
 }
}
function updateTravel(samples){
 for(const p of samples){
  const {screenX:x,screenY:y}=p;
  if(!Number.isFinite(x)||!Number.isFinite(y))continue;
  if(p.buttons===1){
   const samples=pressed.heldSamples,t=p.timeStamp;
   samples.push({x,y,t});
   while(samples.length>1&&(t-samples[0].t>140||samples.length>128))samples.shift();
  }
  pressed.point={x,y};pressed.samples.add(x,y);
  const {limit}=pressed;
  pressed.maxTravel=Math.max(pressed.maxTravel,Math.hypot((x-pressed.x)/limit.x,(y-pressed.y)/limit.y));
  if(p.buttons===1)penFeedback(p);
 }
 if(!dragging&&pressed.maxTravel>=1)lift();
 if(dragging&&!carryInputFrame)carryInputFrame=requestAnimationFrame(flushCarryInput);
}
function release(e,cancel=false){
 if(!pressed||e.pointerId!==pressed.id)return;
 if(e.timeStamp<pressed.downStamp)return;
 let point;
 if(!cancel){
  const samples=pointerSamples(e);
  cancel=e.button!==0||e.buttons!==0||samples.some(p=>(p.buttons&~1)!==0);
  if(!cancel){
   updateTravel(samples.slice(0,-1));
   point=releasePoint(pressed.heldSamples,e);
   updateTravel([{screenX:point.x,screenY:point.y,buttons:0}]);
  }
 }
 if(cancel)clearCarryInput();else flushCarryInput();
 const session=pressed,id=session.id;
 clearTimeout(longTimer);
 if(cancel)cancelledClick=session.serial;
 const held=performance.now()-session.at>=session.holdDelay;
 if(!cancel&&!dragging&&!held&&petClickPlace&&session.type==='mouse'){
  lift(true);latched=true;pressed=null;button.dataset.latched='';button.focus({preventScroll:true});return;
 }
 againstWall=false;clearEyeCue();shape.release(cancel);pressed=null;delete button.dataset.held;
 button.style.removeProperty('--pen-eye-height');
 if(dragging)finishCarry(cancel,e,point);
 else if(!cancel&&!held&&session.type==='touch')finishTouch(session);
 else{
  api.command('unpress');
  if(!cancel&&!held)open(true);
  else{suppressHover=true;changePhase(group);}
 }
 if(cancel||held)centerTracking();
 if(cancel&&button.hasPointerCapture(id))button.releasePointerCapture(id);
}
function watchPointer(e,atPress=false){
 if(motion.matches||performance.now()<socialRestUntil||pressed&&!atPress||returning)return;
 const matrix=byId('surface').getScreenCTM();if(!matrix)return;
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
 const dx=p.x-32,dy=p.y-28,length=Math.max(18,Math.hypot(dx,dy));
 if(!Number.isFinite(length))return;
 button.dataset.watching='';
 if(!atPress){
  const r=lastAngle*Math.PI/180,shell=byId('social-shell');
  // Shearing around the contact line leaves both planted ends in place.
  shell.style.transformOrigin=(32+32*Math.sin(r))+'px '+(32-32*Math.cos(r))+'px';
  shell.style.setProperty('--wall-angle',lastAngle+'deg');
  button.style.setProperty('--social-lean',(2.6*dx/length).toFixed(2)+'deg');
 }
 setTracking((atPress?2.7:1.9)*dx/length,(atPress?2.4:2.2)*dy/length);
}
function centerTracking(){button.style.removeProperty('--social-lean');delete button.dataset.watching;byId('tracking').style.transform='';}
button.onpointerenter=e=>{
 if(keyboard.active)return;
 if(e.pointerType==='pen')penNear=e.pointerId;
 if(e.isPrimary===false||e.pointerType==='touch'||penAux(e)||e.buttons||returning||pressed||dragging||pendingTap||!hitsPaintedBody(e))return;
 const now=performance.now();
 clearTimeout(leaveTimer);clearTimeout(greetingTimer);
 occludedUntil=0;hoverEntry={x:e.screenX,y:e.screenY,at:now};hoverPointer=e.pointerId;reading=false;suppressHover=false;intent.begin(e.screenX,e.screenY,now);
 if(tired(now)||menuHoverBlocked||pointerApproached===false)return;
 greetingTimer=setTimeout(()=>{
  if(hoverPointer!==e.pointerId||pressed||reading||pointerApproached===false||tired(performance.now()))return;
  director.attention(performance.now());watchPointer(e);paint('look');
 },85);
 dwell(e);
};
button.onpointerleave=e=>{
 if(e.pointerType==='pen'&&penNear===e.pointerId&&pressed?.id!==e.pointerId)penNear=null;
 if(e.pointerId===hoverPointer||hoverPointer===null)menuHoverBlocked=false;
 if(e.pointerId!==hoverPointer)return;
 clearTimeout(greetingTimer);gesture.reset();gestureConsumed=false;clearTimeout(gestureReset);
 hoverPointer=null;reading=false;lastLeave=performance.now();
 const stroking=lastBrushAt!==null;endStroke();
 clearHover();cancelHoverOpen();clearTimeout(leaveTimer);
 leaveTimer=setTimeout(()=>{if(hoverPointer===null)centerTracking();},140);
 if(stroking)continuePatrol();
};
button.addEventListener('wheel',()=>{
 if(hoverPointer===null||pressed||dragging)return;
 reading=suppressHover=true;clearHover();cancelHoverOpen();clearStroke();centerTracking();
},{passive:true});
function hitsPaintedBody(event){
 const skin=byId('skin');
 if(!skin.isPointInFill)return true;
 return [skin,byId('wall-cap')].some(path=>{
  const matrix=path.getScreenCTM();
  return matrix&&path.isPointInFill(new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse()));
 });
}
function materialOffset(event){
 const box=byId('skin').ownerSVGElement.viewBox.baseVal;
 return {x:(box.x+event.clientX/innerWidth*box.width)/64,y:(box.y+event.clientY/innerHeight*box.height)/64};
}
button.onpointerdown=e=>{
 if(e.isPrimary!==false){
  if(keyboard.active&&returning)leaveKeyboard();
  keyboard.pointer();
 }
 if(e.isPrimary===false||e.pointerType==='touch'&&penNear!==null)return;
 if(petSideButton&&e.pointerType==='mouse'&&e.button===petSideButton&&!pressed&&!dragging&&!latched&&!returning){
  e.preventDefault();clearHover();
  if(hitsPaintedBody(e)&&!tired(performance.now())){paint('touch',580);api.command('stroke-done');noteTouch(performance.now());}
  return;
 }
 if(e.pointerType==='pen'){
  penNear=e.pointerId;
  if(pressed?.type==='touch')release({pointerId:pressed.id},true);
 }
 if(pressed&&e.pointerId!==pressed.id)return;
 if(e.button||e.buttons!==1||penAux(e)){
  if(pressed)release(e,true);
  clearTap();clearHover();cancelHoverOpen();suppressHover=true;return;
 }
 if(pressed||latched&&e.pointerType!=='mouse')return;
 if(!latched&&e.pointerType!=='touch'&&!hitsPaintedBody(e))return;
 director.attention(performance.now());
 cancelHoverOpen();if(returning)return;
 clearHover();
 try{button.setPointerCapture(e.pointerId);}catch{return;}
 const now=performance.now();
 const doubleTap=e.pointerType==='touch'&&pendingTap&&now-pendingTap.at<=270&&Math.hypot(e.screenX-pendingTap.x,e.screenY-pendingTap.y)<=18;
 clearTap();stopEyeRelax();clearStroke();centerTracking();cancelledClick=0;setShift(e.shiftKey);
 pressed={at:now,holdDelay:petHoldDelay,downStamp:e.timeStamp,serial:++pressSerial,id:e.pointerId,type:e.pointerType,doubleTap,
  x:e.screenX,y:e.screenY,heldSamples:[{x:e.screenX,y:e.screenY,t:e.timeStamp}],samples:carrySamples(e.screenX,e.screenY),point:{x:e.screenX,y:e.screenY},maxTravel:0,limit:dragLimit(e),
  offset:materialOffset(e)};
 if(latched)return;
 api.command('press');shape.press(pressed.offset.x,pressed.offset.y);button.dataset.held='';
 watchPointer(e,true);penFeedback(e);staticEyeCue('press');paint('touch',480);
 if(petLongPress&&e.pointerType==='touch'){
  const session=pressed;
  function commitHold(){
   if(!petLongPress||pressed!==session||dragging)return;
   // Give movement arriving at the hold boundary one input frame to claim the drag.
   if(session.maxTravel<.5){lift();return;}
   longTimer=setTimeout(()=>{if(petLongPress&&pressed===session&&!dragging)lift();},80);
  }
  longTimer=setTimeout(commitHold,Math.max(500,session.holdDelay));
 }
};
button.onpointermove=e=>{
 if(keyboard.active||returning||e.isPrimary===false)return;
 if(penAux(e)){
  if(pressed?.id===e.pointerId)release(e,true);
  clearHover();cancelHoverOpen();return;
 }
 if(latched&&e.pointerType==='mouse')setShift(e.shiftKey);
 if(pressed){
  if(e.pointerId!==pressed.id||e.timeStamp<pressed.downStamp)return;
  const samples=pointerSamples(e);
  if(samples.some(p=>p.buttons!==1))release(e,true);
  else{setShift(e.shiftKey);updateTravel(samples);if(dragging)setPlacementCue(e);}
  return;
 }
 if(latched||pendingTap||e.pointerId!==hoverPointer)return;
 const hoverMotion=e.movementX||e.movementY||e.screenX!==hoverEntry?.x||e.screenY!==hoverEntry?.y;
 if(e.buttons||e.pointerType==='touch'){clearHover();return;}
 if(reading||menuHoverBlocked||tired(performance.now()))return;
 const now=performance.now();
 if(pointerApproached===false&&!hoverAnchor&&!hoverMotion)return;
 if(pointerSamples(e).some(p=>Number.isFinite(p.clientX)&&!hitsPaintedBody(p))){
  gesture.reset();clearStroke();clearHover();intent.begin(e.screenX,e.screenY,now);
  if(!occludedUntil){occludedUntil=now+130;clearTimeout(leaveTimer);leaveTimer=setTimeout(centerTracking,130);}
  return;
 }
 if(occludedUntil){
  if(now<occludedUntil)return;
  clearTimeout(leaveTimer);occludedUntil=0;
 }
 if(gestureConsumed)return;
 const size=button.clientWidth||44;
 for(const sample of pointerSamples(e)){
  const gest=gesture.feed(sample.screenX,sample.screenY,now-Math.max(0,(e.timeStamp-sample.timeStamp)||0),size);
  if(gest){reactGesture(gest,now);return;}
 }
 const {moved,vector,speed}=intent.observe(e,now,lastBrushAt!==null,petSteady);
 if(vector){brush(vector,now,speed);return;}
 if(lastBrushAt!==null)return;
 watchPointer(e);
 if(activeKind==='touch'&&now<activeUntil)return;
 dwell(e,moved);
};
button.onpointerup=e=>{if(e.pointerType==='pen'&&penNear===e.pointerId)penNear=null;release(e);};
button.onpointercancel=e=>{if(e.pointerType==='pen'&&penNear===e.pointerId)penNear=null;release(e,true);};
button.addEventListener('contextmenu',e=>{
 if(pressed?.type==='touch'||e.pointerType==='touch'||e.sourceCapabilities?.firesTouchEvents)e.preventDefault();
});
button.onlostpointercapture=e=>{if(!button.hasPointerCapture(e.pointerId))release(e,true);};
function interruptPointer(){
 stopEyeRelax();clearTap();clearTimeout(longTimer);penNear=null;
 if(latched&&!pressed){cancelledClick=pressSerial;shape.release(true);delete button.dataset.held;finishCarry(true);}
 clearTimeout(leaveTimer);lastLeave=-Infinity;reading=false;hoverPointer=null;const stroking=lastBrushAt!==null;clearStroke();
 clearHover();cancelHoverOpen();centerTracking();
 if(stroking)continuePatrol();
 if(!pressed)return;
 release({pointerId:pressed.id},true);suppressHover=true;
}
const keyboard=companionKeyboard({
 getBadge:()=>button.dataset.parcel==='preview'?null:badgeAction,openBadge:()=>api.command('parcel-open',badgeAction),
 button,description:byId('pet-key-help'),status:byId('pet-key-status'),
 command:value=>api.command('keyboard',value),activate:open,
 available:()=>!pressed&&!dragging&&!pendingTap&&!returning&&!button.hasAttribute('data-file-drop')&&!document.hidden,
 prepare(){cancelledClick=0;hoverPointer=null;clearHover();centerTracking();clearStroke();suppressHover=true;}
});
function leaveKeyboard(){
 if(keyboard.active&&returning){clearTimeout(openTimer);returning=hoverOpening=false;closeAnimation();activeUntil=ambientAt=0;}
 keyboard.abandon();
}
window.addEventListener('blur',()=>{leaveKeyboard();interruptPointer();});
button.addEventListener('blur',leaveKeyboard);
document.addEventListener('keydown',e=>{
 if(keyboard.keydown(e))return;
 if(e.key==='Shift')setShift(true);
 if(dragging&&(e.key==='Shift'||e.key==='Alt'))setPlacementCue(e);
 if(e.key!=='Escape'||e.isComposing||e.repeat)return;
 if(!pressed&&!latched&&!hoverOpening&&!hoverAnchor&&!pendingTap){api.command('undo');return;}
 const canUndo=!pressed&&!latched&&!pendingTap;
 if(!pressed)cancelledClick=++pressSerial;
 e.preventDefault();interruptPointer();
 if(canUndo)api.command('undo');
});
document.addEventListener('keyup',e=>{if(keyboard.keyup(e))return;if(e.key==='Shift')setShift(false);if(dragging)setPlacementCue(e);});
button.onauxclick=e=>{if(petSideButton&&e.button===petSideButton)e.preventDefault();};
button.onclick=e=>{
 // Physical clicks already completed in pointerup. Keyboard and assistive
 // activation have no physical pointer and may arrive without a down event.
 if(e.detail||e.button||e.pointerType||pressed||latched||pendingTap||keyboard.keyHeld)return;
 if(cancelledClick===pressSerial&&cancelledClick&&!(e.isTrusted&&!(e.pointerId>=0))){
  cancelledClick=0;return;
 }
 open(true);
};
// Browsers supply the selected passage as text/plain only during the explicit drop.
for(const type of ['dragover','drop'])document.addEventListener(type,e=>{
 const data=e.dataTransfer;if(!data||data.types.includes('Files')||!data.types.includes('text/plain'))return;
 e.preventDefault();data.dropEffect='copy';
 if(type==='drop'){const text=data.getData('text/plain').trim();if(text)api.command('relay-text',text.slice(0,2001));}
});
const fileDrop=attachFileDrop(document,api,()=>{leaveKeyboard();interruptPointer();suppressHover=true;});
const playDuet=duetPlayer(document,'pet');
api.onDuet?.(event=>{
 duetQuiet=event.phase!=='clear'||event.quiet;
 if(duetQuiet){clearTimeout(repeatTimer);chainNext=false;if(activeKind==='idle'||activeKind==='walk')closeAnimation();}
 else continuePatrol();
 playDuet(event);
});
parcelMark.addEventListener('pointerenter',()=>{badgeHovered=true;clearHover();cancelHoverOpen();});
parcelMark.addEventListener('pointerleave',e=>{
 badgeHovered=false;
 if(e.relatedTarget?.nodeType&&button.contains(e.relatedTarget)&&!e.buttons)dwell(e);
});
for(const name of ['pointerdown','pointerup','pointermove','pointercancel','click'])parcelMark.addEventListener(name,e=>{
 e.stopPropagation();
 if(name==='pointerdown'){pressedBadge=badgeAction;return;}
 if(name==='pointercancel'){pressedBadge=undefined;return;}
 if(name==='click'){
  if(badgeAction&&(pressedBadge===undefined||pressedBadge===badgeAction))api.command('parcel-open',badgeAction);
  pressedBadge=undefined;
 }
});
const peerContactFrames=pairedFrame(window,p=>{
 const skin=byId('skin'),weight=Math.abs(p.contact)/16;
 skin.style.transformOrigin=p.contact<0?'left center':'right center';
 skin.style.transform=weight&&!motion.matches?'scale('+ (1+weight*.13)+','+(1-weight*.045)+')':'';
});
api.onPose(p=>{
 if(['cancel-input','depart','dock','visibility'].includes(p.kind)){peerContactFrames.clear();if(p.kind==='depart'||p.kind==='dock')byId('skin').style.transform='';}
 if(p.kind==='relay-focus'){staticEyeCue('wall',true);return;}
 if(p.kind==='record-outline'||p.kind==='end-outline'){shape.record?.(p.kind==='record-outline');return;}
 if(p.hz)shape.refresh?.(p.hz);
 if(p.kind==='visibility'){
  covered=p.covered===true;button.toggleAttribute('data-covered',covered);
  if(covered){interruptPointer();framePlayer.reset();clearTimeout(repeatTimer);closeAnimation();shape.suspend?.();clearHover();}
  else shape.reset();
  return;
 }
 if(covered&&['orient','carry','landing','walk','look','idle','corner'].includes(p.kind))return;
 if(typeof p.fullscreen==='boolean'){fullscreen=p.fullscreen;if(fullscreen)cancelHoverOpen();}
 if(typeof p.onBattery==='boolean'&&battery!==p.onBattery){battery=p.onBattery;document.documentElement.classList.toggle('low-power',battery);if(battery){framePlayer.reset();closeAnimation();clearTimeout(repeatTimer);}}
 if(p.kind==='locate'){const trail=byId('locator-trail');trail.setAttribute('d',p.direction<0?'M60 43 Q52 52 35 44':'M4 43 Q12 52 29 44');trail.setAttribute('transform','rotate('+(p.angle||0)+' 32 32)');button.dataset.locating='';clearTimeout(locatorTimer);locatorTimer=setTimeout(()=>delete button.dataset.locating,3200);return;}
 if(p.kind==='resume-local'){returning=false;delete button.dataset.locating;clearCarryRest();changePhase('idle');return;}
 if(Object.hasOwn(p,'parcel')){
  const parcel=p.parcel, glyph=byId('parcel-glyph');
  const label=parcel?.localized?uiText(parcel.label):parcel?.label||'';
  if(parcel){
   button.dataset.parcel=parcel.source;positionBadge();
   if(parcel.source!=='reminder')badgeAction=parcel.source;
   else if(badgeAction?.id!==parcel.id||badgeAction?.source!=='reminder')badgeAction={source:'reminder',id:parcel.id};
   glyph.setAttribute('href','#badge-'+parcel.icon);
   button.title=label;
  }else{
   badgeAction=null;badgeHovered=false;delete button.dataset.parcel;glyph.removeAttribute('href');button.removeAttribute('title');
  }
  button.setAttribute('aria-label',label?uiText('史莱姆')+' · '+label:uiText('史莱姆'));
  parcelMark.querySelector('title').textContent=label;keyboard.describe();
  if(p.kind==='parcel')return;
 }
 if(typeof p.duetQuiet==='boolean')duetQuiet=p.duetQuiet;
 if(p.kind==='island-contact'){
  peerContactFrames.submit(p);return;
 }
 if(typeof p.pointerApproached==='boolean'){
  pointerApproached=p.pointerApproached;
  if(!pointerApproached&&hoverPointer!==null&&performance.now()<(hoverEntry?.at??0)+85){clearTimeout(greetingTimer);clearHover();}
 }
 if(p.viewBox)byId('skin').ownerSVGElement.setAttribute('viewBox',p.viewBox);
 if(p.kind==='keyboard-focus'){cancelHoverOpen();keyboard.focus(true);return;}
 if(p.kind==='keyboard-position'){keyboard.position(p);return;}
 if(p.kind==='keyboard-end'){keyboard.reset();return;}
 if(p.kind==='depart'){keyboard.reset();clearTimeout(greetingTimer);gesture.reset();}
 if(p.kind==='menu-closed'){menuHoverBlocked=hoverPointer!==null;clearHover();cancelHoverOpen();return;}
 if(Number.isFinite(p.socialRest)){
  socialRestUntil=performance.now()+p.socialRest;
  if(p.socialRest){clearHover();cancelHoverOpen();clearStroke();gesture.reset();centerTracking();}
 }
 if(p.kind==='cancel-input'){clearTimeout(locatorTimer);delete button.dataset.locating;peerContactFrames.clear();byId('skin').style.transform='';shape.record?.(false);interruptPointer();return;}
 if(p.kind==='undo-start'){framePlayer.reset();shape.undo?.();return;}
 if(p.kind==='depart'){
  fileDrop.reset();clearTap(false);clearTimeout(longTimer);latched=shiftDown=false;penNear=null;
  delete button.dataset.latched;button.style.removeProperty('--pen-eye-height');
 }
 if((typeof p.petHoverOpen==='boolean'&&p.petHoverOpen!==petHoverOpen)||
    (Number.isInteger(p.petHoverDelay)&&p.petHoverDelay!==petHoverDelay)){
  if(typeof p.petHoverOpen==='boolean')petHoverOpen=p.petHoverOpen;
  if(Number.isInteger(p.petHoverDelay))petHoverDelay=p.petHoverDelay;
  clearHover();cancelHoverOpen();
  if(hoverPointer!==null&&!reading&&!latched&&!pendingTap&&!document.hidden)dwell({screenX:0,screenY:0,buttons:0});
 }
 if(typeof p.lowActivity==='boolean'&&p.lowActivity!==lowActivity){
  lowActivity=p.lowActivity;if(lowActivity){clearTimeout(repeatTimer);chainNext=false;}else if(!document.hidden)continuePatrol();
 }
 if(typeof p.focusQuiet==='boolean'&&focusQuiet!==p.focusQuiet){
  focusQuiet=p.focusQuiet;
  if(focusQuiet){clearTimeout(repeatTimer);chainNext=false;}
  else if(!document.hidden)continuePatrol();
 }
 if(Number.isInteger(p.petHoldDelay))petHoldDelay=p.petHoldDelay;
 if(typeof p.petLongPress==='boolean')petLongPress=p.petLongPress;
 if(typeof p.petClickPlace==='boolean')petClickPlace=p.petClickPlace;
 if(typeof p.petSteady==='boolean')petSteady=p.petSteady;
 if(Object.hasOwn(petRecallLabels,p.petRecallTarget))petRecallTarget=p.petRecallTarget;
 if(typeof p.petClickHint==='boolean')petClickHint=p.petClickHint;
 if([0,3,4].includes(p.petSideButton))petSideButton=p.petSideButton;
 if(p.kind==='traits'||p.kind==='depart')refreshClickHint();
 if(Number.isFinite(p.dragTolerance?.x)&&Number.isFinite(p.dragTolerance?.y))dragTolerance=p.dragTolerance;
 const root=document.documentElement;
 if(Number.isFinite(p.angle))lastAngle=p.angle;
 if(p.direction===-1||p.direction===1)travelSign=p.direction;
 if(p.theme && p.theme!==root.dataset.theme){
  root.classList.toggle('theme-transition',Boolean(root.dataset.theme)&&!document.hidden);
  root.dataset.theme=p.theme;
 }
 if(p.kind==='landing'){framePlayer.reset();shape.land(p.shape,p.angle,p.travel,p.press);return;}
 if(p.sample&&!battery&&!motion.matches&&!document.hidden){
  framePlayer.sample(p.sample);
 }else if(p.shape){
  framePlayer.reset();shape.edge(p.shape,p.kind==='dock');
 }

 if(Number.isFinite(p.growth))button.style.setProperty('--growth',p.growth);
 if(Number.isFinite(p.affinity))affinity=p.affinity;
 if(p.kind==='carry'){
  if(!dragging)return;
  clearCarryRest();
  const contact=Boolean(p.contact?.sides?.some(Boolean));
  if(contact&&!againstWall)staticEyeCue('wall');
  againstWall=contact;
  dragGaze=[p.dx,p.dy];orientGaze(faceAngle);shape.move(p.dx,p.dy,p.contact,p.measureId);
  gazeSettle=setTimeout(()=>{button.dataset.gazeRest='';dragGaze=p.gaze||[0,0];orientGaze(faceAngle);},76);
  return;
 }
 if(p.kind==='depart'){clearCarryInput();clearTimeout(leaveTimer);lastLeave=-Infinity;hoverPointer=null;badgeHovered=false;reading=false;clearEyeCue();againstWall=false;clearTimeout(openTimer);clearStroke();centerTracking();dragGaze=null;byId('gaze').style.transform='';returning=suppressHover=dragging=false;pressed=null;delete button.dataset.held;delete button.dataset.carried;clearCarryRest();shape.reset();clearHover();}
 if(['traits','orient'].includes(p.kind)||pressed||returning)return;
 if(p.kind==='depart'||p.kind==='dock'){
  if(p.kind==='dock')staticEyeCue('land');
  if(battery){framePlayer.reset();changePhase('idle');return;}
  group='idle';
  const side=p.kind==='dock'?(p.approachX??horizontalSide(lastAngle)):horizontalSide(lastAngle,true)*travelSign;
  paint(p.kind,p.kind==='dock'?820:1050,{side,cutoverAt:p.kind==='depart'?p.cutoverAt:undefined});
 }else if(['idle','walk','corner','look'].includes(p.kind))changePhase(p.kind);
});
function reduce(){stopEyeRelax();clearEyeCue();if(pressed&&motion.matches)staticEyeCue(againstWall?'wall':'press');framePlayer.reset();centerTracking();clearTimeout(repeatTimer);api.command('reduce',motion.matches);closeAnimation();chainNext=false;ambientAt=activeUntil=0;if(!motion.matches&&activeKind&&!document.hidden&&!pressed&&!returning)continuePatrol();}
motion.addEventListener('change',reduce);reduce();
document.addEventListener('visibilitychange',()=>{if(document.hidden){keyboard.reset();clearEyeCue();framePlayer.reset();interruptPointer();clearTimeout(openTimer);clearTimeout(repeatTimer);closeAnimation();ambientAt=activeUntil=0;chainNext=returning=false;}});
