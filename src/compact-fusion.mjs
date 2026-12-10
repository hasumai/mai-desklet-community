import {fusionPhaseAt,fusionDuration} from './fusion-timing.mjs';
import {geometryCache,contourSamples,frameBudget} from './companion-render-budget.mjs';
import {fusionBridge} from './fusion-bridge.mjs';
import {clockSkin} from './clock-skin.mjs';
import {distanceTable,contourSurface} from './fusion-contour.mjs';

const zoom=.5412,clamp=t=>Math.max(0,Math.min(1,t)),mix=(a,b,t)=>a+(b-a)*t;
function ease(t,a,b){const u=clamp((t-a)/(b-a));return u*u*(3-2*u);}
function pulse(t,a,b){const u=clamp((t-a)/(b-a));return Math.sin(Math.PI*u)**2;}
function ring(t,start){
 const u=clamp((t-start)/(1-start));
 return Math.sin(u*Math.PI*2.4)*Math.exp(-3.5*u)*(1-ease(u,.75,1));
}

// Feet, belly and clock shoulder transfer weight on different beats. The
// return has an impact and absorption of its own, with a late settling wave.
export function fusionPose(t,offset,size,face,away=true){
 t=clamp(t);
 const birth=away?ease(t,.08,.72):1-ease(t,.44,.94);
 const drain=away?ease(t,.23,.81):1-ease(t,.45,.92);
 const feet=away?ease(t,.12,.73):1-ease(t,.02,.64);
 const belly=away?ease(t,.26,.84):1-ease(t,.15,.84);
 const start=-52*zoom,dir=Math.sign(offset-start)||-1;
 const recoil=away?ring(t,.68):ring(t,.51);
 const load=away?pulse(t,0,.33):pulse(t,.33,.72);
 const footX=mix(start,offset,feet)-dir*3.5*load;
 const x=mix(start,offset,belly)+dir*(away?4:-4)*recoil;
 const shear=Math.max(-13,Math.min(13,x-footX));
 const sag=away?pulse(t,.07,.69):pulse(t,.29,.81);
 const sy=mix(.82,1,birth)+.27*sag+(away?-.15:.16)*recoil;
 const sx=(.83+.17*birth)/Math.sqrt(sy)+.12*load;
 const unit=size/64,eyeLevel=face[1]*unit;
 const eyeWeight=ease(eyeLevel,0,44*unit);
 const gaze=away?pulse(t,0,.42):pulse(t,.04,.52);
 const eyeX=footX+eyeWeight*shear+mix(0,(face[0]-32)*unit*sx,birth)+dir*(away?1.8:-1.6)*gaze;
 const eyeY=mix(28*zoom,eyeLevel*sy,birth)+2*sag;
 return {x,footX,shear,sy,sx,dir,eyeX,eyeY,eyeScale:mix(20*zoom/13,unit,birth),eyeHeight:mix(18*zoom/12,unit,birth),
  eyeSquash:1-(away?.14:.28)*load,tilt:-dir*shear*.48,
  width:mix(184,132,drain)*zoom,clockShift:25*(1-drain),
  shoulder:4.5*sag+(away?-4:3)*recoil,adhesion:away?1-ease(t,.58,.8):ease(t,.21,.52),
  birth};
}

function blend(a,b,k){
 const overlap=Math.max(k-Math.abs(a-b),0);
 return Math.min(a,b)-overlap*overlap/(4*k);
}
export {pairedFrame} from './companion-render-budget.mjs';
const shapeFields=geometryCache(8),clockOutlines=geometryCache(8);
export function sampleClockOutline(path,width,height){
 return clockOutlines.get([width,height,path.getAttribute('d')].join('/'),()=>
  contourSamples(path,96).map(p=>({x:p.x/width,y:p.y/height})));
}
export function fusionResponse(t,away,{entry='left',speed=.45,quiet=false}={}){
 const level=quiet?.35:1,v=Number.isFinite(speed)?clamp(speed):.45;
 const impact=pulse(t,away?.06:.28,away?.66:.85)*level;
 const vertical=entry==='bottom'?-1:1;
 return {duration:fusionDuration(away,v),
  lift:impact*(away?-2.8:vertical*(1.7+2.4*v)),
  spread:impact*(entry==='left'?-1:entry==='right'?1:0)*(1.4+1.6*v),
  clock:(away?-1:1)*pulse(t,.26,.96)*2.7*level,
  seam:pulse(t,away?.01:.03,away?.76:.97)*level,
  gain:level};
}

// A single highlight follows the existing vector contour during live contact.
export function createIslandSeam(island,reduced){
 const doc=island.ownerDocument,win=doc.defaultView,svg=island.querySelector('#shell-vector');
 const ns='http://www.w3.org/2000/svg';
 function make(tag,parent,attrs){
  const el=doc.createElementNS(ns,tag);
  for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value);
  parent.append(el);return el;
 }
 const gradient=make('radialGradient',svg.querySelector('defs'),{id:'pet-contact-tint',cy:'.6',r:'.52'});
 const color='color-mix(in srgb,var(--accent) 48%,var(--palette-fff))';
 make('stop',gradient,{offset:'0','stop-color':color});
 make('stop',gradient,{offset:'1','stop-color':color,'stop-opacity':'0'});
 const edge=make('path',svg,{'class':'pet-contact-edge',fill:'none','stroke-width':'2.6','pointer-events':'none'});
 edge.style.stroke='url(#pet-contact-tint)';
 function sync(){if(energy||target)edge.setAttribute('d',svg.querySelector('#shell-outline').getAttribute('d')||'');}
 edge.style.opacity=0;
 let energy=0,target=0,side=.5,aim=.5,frame=0,last=0,timer=0,expression;
 function paint(){sync();gradient.setAttribute('cx',side);edge.style.opacity=energy;}
 function tick(now){
  const k=1-Math.exp(-Math.min(80,now-last)/52);last=now;
  energy+=(target-energy)*k;side+=(aim-side)*k;
  if(Math.abs(target-energy)+Math.abs(aim-side)<.009){frame=0;energy=target;side=aim;paint();return;}
  paint();frame=win.requestAnimationFrame(tick);
 }
 function contact(amount,quiet=false,band=32,arc){
  const located=Array.isArray(arc)&&arc.length===2&&arc.every(n=>Number.isFinite(n)&&n>=0&&n<=1);
  gradient.setAttribute('r',String(.28+.36*Math.min(1,Math.max(0,band)/48)));
  clearTimeout(timer);target=Math.min(1,Math.abs(amount)/16)*(quiet?.38:.78);
  if(amount){aim=located?arc[0]:amount<0?.04:.96;gradient.setAttribute('cy',located?arc[1]:.6);}
  if(reduced()){win.cancelAnimationFrame(frame);frame=0;energy=target;side=aim;paint();}
  else if(!frame&&(energy!==target||side!==aim)){last=win.performance.now();frame=win.requestAnimationFrame(tick);}
 }
 function clear(){gradient.setAttribute('cy','.6');clearTimeout(timer);win.cancelAnimationFrame(frame);frame=0;energy=target=0;expression?.cancel();expression=null;paint();}
 function cue(away){contact(away?-9:9);timer=win.setTimeout(()=>contact(0),260);}
 function release(amount){
  if(reduced()){cue(amount<0);return;}
  target=energy=Math.min(.78,Math.abs(amount));side=aim=amount<0?.04:.96;
  paint();contact(0);
 }
 function arrive(quiet){
  if(reduced()){cue(false);return;}
  expression?.cancel();const eyes=island.querySelector('.character-eyes');
  expression=eyes?.animate?.([{scale:quiet?'1.02 .97':'1.09 .86'},{scale:quiet?'.99 1.02':'.97 1.06',offset:.56},{scale:'1 1'}],{duration:220,easing:'ease-out'});
 }
 function dock(edgeName){
  clear();side=aim=edgeName==='left'?0:edgeName==='right'?1:.5;gradient.setAttribute('cy',edgeName==='top'?'0':edgeName==='bottom'?'1':'.5');
  energy=target=.72;paint();timer=win.setTimeout(()=>{target=0;if(!frame){last=win.performance.now();frame=win.requestAnimationFrame(tick);}},120);
 }
 return {contact,clear,cue,arrive,sync,release,dock};
}

// Both the native staging window and marching grid must contain the moving cheek
// and the receiving shoulder. A stretched release may extend beyond its 64-unit box.
export function fusionExtent(offset,size,startY,points=[]){
 const scale=size/64;
 const xs=points.map(p=>(p[0]-32)*scale),ys=points.map(p=>p[1]*scale);
 const radius=Math.max(size*.6,...xs.map(Math.abs))*1.25+16;
 const depth=Math.max(size,...ys)*1.4;
 return {left:Math.min(-64,offset-radius,-52*zoom-radius),
  right:Math.max(64,offset+radius,-52*zoom+radius),bottom:Math.ceil(Math.max(44,startY+depth+8))};
}
export function playCompactFusion(island,away,fusion,done,{quiet=false,startPhase=0}={}){
 const doc=island.ownerDocument,win=doc.defaultView;
 function make(name,parent,attrs={}){
  const node=doc.createElementNS('http://www.w3.org/2000/svg',name);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
  parent.append(node);return node;
 }
 const svg=make('svg',doc.body,{class:'compact-fusion-skin','aria-hidden':'true'});
 const stage=make('g',svg),skin=make('path',stage,{id:'active-compact-fusion-skin'});
 const grad=make('radialGradient',make('defs',svg),{id:'fusion-edge-tint',gradientUnits:'userSpaceOnUse',cy:'16',r:'20'});
 const color='color-mix(in srgb,var(--accent) 48%,var(--palette-fff))';
 make('stop',grad,{offset:0,'stop-color':color});
 make('stop',grad,{offset:1,'stop-color':color,'stop-opacity':0});
 const seam=make('path',stage,{class:'fusion-seam',fill:'none',stroke:'url(#fusion-edge-tint)','stroke-width':1.4});
 skin.setAttribute('class','fusion-material');
 const glint=make('path',stage,{d:fusion.shape.glint||'',fill:'none',stroke:'var(--palette-fff)','stroke-width':1.8,'stroke-linecap':'round'});
 const eyes=make('g',stage,{class:'fusion-eyes'});
 for(const x of [-9,4])make('rect',eyes,{x,y:-6,width:5,height:12,rx:2.5});
 const {scale,shape}=fusion,offset=fusion.offset/scale,size=fusion.size/scale,unit=size/64;
 const depth=56*zoom,fullWidth=184*zoom;
 const slimWidth=132*zoom;
 const receivedWidth=Number.isFinite(fusion.clockWidth)&&fusion.clockWidth>0?fusion.clockWidth:slimWidth;
 const fieldFor=(width,contact)=>shapeFields.get('clock/'+width+'/'+contact,()=>distanceTable(clockSkin(width,depth,contact).map(p=>({x:p.x-width/2,y:p.y}))));
 const clockField=fieldFor(fullWidth,0);
 const slimField=fusion.clockBoundary
  ?shapeFields.get('sample/'+JSON.stringify(fusion.clockBoundary),()=>distanceTable(fusion.clockBoundary.map(p=>({x:(p.x-66)*zoom,y:p.y*zoom}))))
  :fieldFor(slimWidth,shape.shoulderContact||0);
 skin.setAttribute('d',shape.path);
 const sampleCount=fusion.onBattery?64:100;
 const {petPoints,petField}=shapeFields.get([shape.path,size,sampleCount].join('/'),()=>{
  const petPoints=contourSamples(skin,sampleCount).map(p=>({x:(p.x-32)*unit,y:p.y*unit}));
  return {petPoints,petField:distanceTable(petPoints)};
 });
 const bodyWidth=Math.max(...petPoints.map(p=>p.x))-Math.min(...petPoints.map(p=>p.x));
 const bodyArea=Math.abs(petPoints.reduce((sum,p,i)=>{
  const q=petPoints[(i+1)%petPoints.length];return sum+p.x*q.y-q.x*p.y;
 },0))/2;
 const dropped=Number.isFinite(fusion.dropY),startY=dropped?fusion.dropY/scale:0;
 const extent=fusionExtent(offset,size,startY,shape.points);
 const surfaces=geometryCache(2),budget=frameBudget(fusion.hz),screenCenter=Number.isFinite(fusion.center)?fusion.center:win.innerWidth/2;
 const entry=fusion.entry||(offset<0?'left':'right'),response={entry,speed:fusion.speed,quiet};
 const duration=fusionResponse(0,away,response).duration;
 const epoch=()=>win.performance.timeOrigin+win.performance.now();
 const timing=fusion.timing;
 let endpointTimer=0,battery=fusion.onBattery===true,previousFrame=null,skipFlash=false;
 let frame=0,start=null,closed=false,reported=false,phase=timing?fusionPhaseAt(timing,epoch()):clamp(startPhase);
 const late=()=>Boolean(timing&&epoch()>timing.endsAt+100);
 function cancel(){
  if(closed)return;closed=true;win.clearTimeout(endpointTimer);win.cancelAnimationFrame(frame);
  svg.remove();island.classList.remove('compact-fusing');island.style.removeProperty('--fusion-clock');
 }
 function finish(){if(!closed&&!reported){reported=true;win.clearTimeout(endpointTimer);win.cancelAnimationFrame(frame);if(away)eyes.style.visibility='hidden';done();}}
 function paint(t){
  const p=fusionPose(t,offset,size,shape.face,away);
  const cue=fusionResponse(t,away,response);
  p.shoulder=p.shoulder*cue.gain+cue.lift;
  p.clockShift+=cue.clock;
  let dy=0,angle=p.tilt;
  if(dropped){
   const absorb=ease(t,.25,.91),squeeze=1-.78*absorb;
   p.sx*=squeeze;p.sy*=squeeze;
   dy=startY*(1-ease(t,.04,.72))+absorb*(28*zoom-shape.face[1]*unit*p.sy);
   const inward=pulse(t,.18,.8)*Math.min(size*.085,Math.max(0,depth-startY)*.16);
   dy+=inward;
   p.eyeY+=startY*(1-ease(t,.04,.72))+inward;
   angle+=((shape.angle+540)%360-180)*(1-ease(t,.04,.72));
  }
  const spread=(p.width-slimWidth)/(fullWidth-slimWidth);
  if(dropped)p.width+=(receivedWidth-slimWidth)*(1-spread);
  const widthScale=p.width/fullWidth,side=Math.sign(offset)||-1;
  const root=side*p.width*.42,cheek=p.footX+p.shear*.53-side*size*.31*p.sx;
  const gap=side*(cheek-root);
  const reach=clamp((gap+7)/15),adhesion=p.adhesion*reach;
  const bridge=fusionBridge(root,cheek,depth*.49,depth*.64+dy,size,adhesion,bodyArea);
  // Transfer volume from the far cheek while the connecting strip is loaded.
  const farScale=1-(bridge?.take||0);
  const overflow=dropped?Math.max(0,bodyWidth*p.sx-p.width*.72):0;
  const spreadLoad=Math.min(depth*.18,overflow*.16)*pulse(t,.08,.83);
  const entryX=fusion.entryPoint?.[0];
  const shoulderMark=(Number.isFinite(entryX)?clamp(entryX)-.5:entry==='left'?-.35:entry==='right'?.35:side*.2)*p.width+cue.spread;
  if(Number.isFinite(fusion.entryPoint?.[1]))grad.setAttribute('cy',depth*clamp(fusion.entryPoint[1]));
  grad.setAttribute('cx',shoulderMark);
  seam.style.opacity='calc('+(skipFlash?0:cue.seam)+' * var(--seam-strength,.72))';
  svg.style.setProperty('--shadow-depth',String(1.4+1.7*(1-p.birth))+'px');
  const center=screenCenter;
  stage.setAttribute('transform','translate('+center+' 0) scale('+scale+')');
  // A rounded join develops after the sampled release pose.
  const join=dropped?.08+(1+5.8*p.birth)*ease(t,0,.18):1+5.8*p.birth;
  const core=petField.core;
  const coreX=p.footX+p.shear*ease(core.y,0,44*unit)+core.x*p.sx*(core.x*side>0?farScale:1);
  const step=budget.level===3?1.75:1.25;
  const surface=surfaces.get(step,()=>contourSurface(extent.left,extent.right,extent.bottom,step));
  if(budget.level>=2)p.shear*=.65;
  const path=surface(y=>{
   const v=(y-dy)/p.sy,lean=ease(v,0,44*unit),cx=p.footX+p.shear*lean;
   const shoulderWeight=ease(y,0,depth);
   return x=>{
    const dx=(x-shoulderMark)/24,weight=Math.max(0,1-dx*dx);
    const cheekLoad=spreadLoad?Math.exp(-((Math.abs(x)/p.width-.32)**2)/.014)*spreadLoad:0;
    const shellY=y-shoulderWeight*(weight*weight*p.shoulder+cheekLoad);
    const full=clockField(x/widthScale,shellY);
    const shell=spread>=1?full:mix(slimField(x*slimWidth/p.width,shellY),full,spread);
    const sx=p.sx*((x-cx)*side>0?farScale:1);
    const body=petField((x-cx)/sx,v)*Math.min(sx,p.sy);
    let material=blend(shell,body,join);
    if(bridge)material=blend(material,bridge.distance(x,y),1+2*adhesion);
    return Math.max(-y,material);
   };
  },[{x:0,y:depth/2},{x:coreX,y:Math.max(.01,dy+core.y*p.sy)}]);
  skin.setAttribute('d',path);seam.setAttribute('d',path);
  glint.setAttribute('transform','translate('+(p.footX+p.shear*.52)+' '+dy+') scale('+unit*p.sx+' '+unit*p.sy+') translate(-32 0)');
  glint.style.opacity=skipFlash||budget.level?0:.17*ease(p.birth,.45,.96);
  eyes.setAttribute('transform','translate('+p.eyeX+' '+p.eyeY+') rotate('+angle+') scale('+p.eyeScale+' '+p.eyeHeight*p.eyeSquash+')');
  island.style.setProperty('--fusion-clock',p.clockShift+'px');
 }
 function draw(now){
  if(closed)return;
  if(doc.hidden||win.matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
  start??=now-phase*duration;const t=phase=timing?Math.max(phase,fusionPhaseAt(timing,win.performance.timeOrigin+now)):clamp((now-start)/duration);
  skipFlash=previousFrame!==null&&now-previousFrame>=100;previousFrame=now;
  const before=win.performance.now();paint(t);budget.sample(win.performance.now()-before);if(t===1){finish();return;}
  frame=win.requestAnimationFrame(draw);
 }
 function schedule(){
  if(battery){
   const remaining=timing?timing.endsAt-epoch():(1-phase)*duration;
   endpointTimer=win.setTimeout(()=>{if(!closed&&!reported){phase=1;skipFlash=true;paint(1);finish();}},Math.max(0,remaining));
  }else frame=win.requestAnimationFrame(draw);
 }
 function setBattery(value){
  if(closed||reported||battery===value)return;
  battery=value;win.cancelAnimationFrame(frame);win.clearTimeout(endpointTimer);schedule();
 }
 island.classList.add('compact-fusing');paint(phase);schedule();
 return {cancel,finish,setBattery,away,late,phase:()=>timing?fusionPhaseAt(timing,epoch()):phase,residue:()=>Math.sign(offset||-1)*fusionResponse(phase,away,response).seam};
}
