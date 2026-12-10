import {peelPose} from './companion-peel.mjs';
import {pressAgainstWalls} from './companion-wall.mjs';
import {frameBudget} from './companion-render-budget.mjs';
import {cheekGlint} from './companion-glint.mjs';
export {pressAgainstWalls};
// Both contours live in the pet window's 64-unit coordinate system. Sampling the
// live outline keeps the peel continuous even when the two feet straddle a corner.
const count=48;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const mix=(a,b,t)=>a+(b-a)*t;
const sampledPaths=new WeakMap();
function pointsOn(path){
 const key=path.getAttribute('d'),cached=sampledPaths.get(path);
 if(cached&&cached.key===key)return cached.points.map(p=>[...p]);
 const length=path.getTotalLength();
 const points=Array.from({length:count},(_,i)=>{const p=path.getPointAtLength(length*i/count);return [p.x,p.y];});
 sampledPaths.set(path,{key,points});return points.map(p=>[...p]);
}
function align(from,to){
 let best=0,score=Infinity;
 for(let offset=0;offset<count;offset++){
  let sum=0;
  for(let i=0;i<count;i++){const p=to[(i+offset)%count];sum+=(from[i][0]-p[0])**2+(from[i][1]-p[1])**2;}
  if(sum<score){score=sum;best=offset;}
 }
 return from.map((_,i)=>to[(i+best)%count]);
}
function areaOf(points){
 return Math.abs(points.reduce((sum,[x,y],i)=>{
  const [nx,ny]=points[(i+1)%points.length];return sum+x*ny-y*nx;
 },0))/2;
}
function nearestPoint(points,position){
 let nearest=0,best=Infinity;
 for(const [i,p] of points.entries()){
  const d=(p[0]-position[0])**2+(p[1]-position[1])**2;
  if(d<best){best=d;nearest=i;}
 }
 return nearest;
}
// Reserve space smoothly near the transparent window boundary.
function offsetWithin(value,change){
 const room=Math.max(0,change<0?value:64-value);
 return value+change*room/(room+Math.abs(change)||1);
}
export function pressedBody(source,grip){
 const radius=Math.sqrt(areaOf(source)/Math.PI),index=nearestPoint(source,grip);
 const center=source.reduce((c,p)=>[c[0]+p[0]/source.length,c[1]+p[1]/source.length],[0,0]);
 const depth=Math.hypot(source[index][0]-grip[0],source[index][1]-grip[1]);
 const pressure=1-clamp(depth/(.65*radius),0,1);
 const pin=source[index],vx=pin[0]-center[0],vy=pin[1]-center[1],length=Math.hypot(vx,vy)||1;
 // Channel tension along the grab normal through both shoulders. The remote side stays attached.
 return source.map(([x,y],i)=>{
  const weight=(1+Math.cos(2*Math.PI*(i-index)/source.length))/2;
  const pull=radius*.21*weight*weight*pressure;
  const nx=vx/length,ny=vy/length;
  const across=(-(x-center[0])*ny+(y-center[1])*nx)/radius;
  const shoulder=radius*.08*weight*across*pressure;
  return [offsetWithin(x,pull*nx+shoulder*ny),offsetWithin(y,pull*ny-shoulder*nx)];
 });
}
// Material indices stay with the same part of the skin throughout the lift.
// Build the relaxed contour once; incoming velocity only shears this rest pose.
export function liftedBody(source,grip){
 const center=source.reduce((c,p)=>[c[0]+p[0]/source.length,c[1]+p[1]/source.length],[0,0]);
 const amount=areaOf(source),radius=Math.sqrt(Math.max(1,amount)/Math.PI);
 const index=nearestPoint(source,grip),pin=source[index];
 const support=clamp((grip[1]-center[1])/radius,-1,1);
 const ry=radius*(1.07-.12*support),rx=amount/(Math.PI*ry);
 const n=source.length;
 // Preserve winding, including outlines sampled while returning from a corner.
 const winding=Math.sign(source.reduce((sum,p,i)=>{
  const q=source[(i+1)%n];return sum+p[0]*q[1]-p[1]*q[0];
 },0))||1;
 const alpha=Math.atan2(pin[1]-center[1],pin[0]-center[0]);
 const offsets=source.map((p,i)=>{
  const a=alpha+winding*2*Math.PI*(i-index)/n,x=Math.cos(a),y=Math.sin(a);
  return [rx*x*(1+.10*y),ry*y];
 });
 // Find a centre that fits the free cheek, then keep the contacted patch
 // on its original material coordinates even for a grab at the screen edge.
 const origin=[0,1].map(axis=>{
  const values=offsets.map(p=>p[axis]),lo=-Math.min(...values),hi=64-Math.max(...values);
  return clamp(pin[axis]-offsets[index][axis],lo,Math.max(lo,hi));
 });
 // Spread the pin correction around the whole circumference. This low-frequency
 // displacement keeps a supported belly round even when the dock outline was flat.
 const correction=pin.map((v,axis)=>v-origin[axis]-offsets[index][axis]);
 const suspended=offsets.map((p,i)=>{
  const free=(1-Math.cos(2*Math.PI*(i-index)/n))/2;
  const sag=radius*(.25-.20*support)*free;
  return [origin[0]+p[0]+correction[0]*(1-free),
   origin[1]+p[1]+correction[1]*(1-free)+sag];
 });
 const factors=[0,1].map(axis=>{
  const coordinates=suspended.map(p=>p[axis]-pin[axis]);
  return [Math.min(1,pin[axis]/(-Math.min(...coordinates)||1)),
   Math.min(1,(64-pin[axis])/(Math.max(...coordinates)||1))];
 });
 const base=suspended.map(p=>p.map((v,axis)=>{
  const delta=v-pin[axis];
  return pin[axis]+delta*factors[axis][delta<0?0:1];
 }));
 // Redistribute area about the held material point. On a tight corner expand
 // into available room instead of clipping individual vertices to the window.
 function scaled(factor){
  return base.map(p=>p.map((v,axis)=>{
   const z=pin[axis],delta=v-z;
   if(factor<=1)return z+factor*delta;
   const space=Math.max(0,delta>=0?64-v:v);
   const extra=(factor-1)*Math.abs(delta);
   return v+Math.sign(delta)*space*extra/Math.max(.0001,space+extra);
  }));
 }
 let lo=.35,hi=4;
 for(let i=0;i<14;i++){
  const scale=(lo+hi)/2;
  if(areaOf(scaled(scale))<amount)lo=scale;else hi=scale;
 }
 const points=scaled((lo+hi)/2);
 // An interior pick supports a patch of gel, not the nearest piece of rim.
 // Map the original material angles into a rounded belly. Close to the rim
 // the existing pinned contour takes over, continuously, including in corners.
 const depth=Math.hypot(grip[0]-pin[0],grip[1]-pin[1]);
 const t=clamp(depth/(.52*radius),0,1),interior=t*t*(3-2*t);
 const anchor=pin.map((v,k)=>mix(v,grip[k],interior));
 if(interior>0){
  const xs=source.map(p=>p[0]),ys=source.map(p=>p[1]);
  const half=[(Math.max(...xs)-Math.min(...xs))/2,(Math.max(...ys)-Math.min(...ys))/2];
  const normalized=p=>p.map((v,k)=>(v-center[k])/Math.max(1,half[k]));
  // Round the underside and gather the upper shoulder. Start from the
  // original material angles so the new belly still joins the peeling skin.
  const at=normalized(grip);
  const offsets=source.map(p=>{
   const [u,v]=normalized(p),length=Math.hypot(u,v)||1;
   const x=u/length,y=v/length;
   return [radius*x*(1+.31*y),radius*(y*.91+.13*(1-y*y))];
  });
  // Correct volume once on pickup. Translate the whole outline to fit;
  // clipping individual vertices can flatten the tip of a hanging cheek.
  const scale=Math.sqrt(amount/areaOf(offsets));
  const centerAt=[grip[0]-at[0]*radius,grip[1]-at[1]*radius*.91+radius*.27];
  const origin=centerAt.map((v,k)=>{
   const coords=offsets.map(p=>p[k]*scale);
   return clamp(v,-Math.min(...coords),64-Math.max(...coords));
  });
  for(let i=0;i<n;i++){
   points[i]=points[i].map((v,k)=>mix(v,origin[k]+offsets[i][k]*scale,interior));
  }
 }
 const mean=points.reduce((c,p)=>[c[0]+p[0]/n,c[1]+p[1]/n],[0,0]);
 const face=[mean[0],mean[1]+1];
 const weight=p=>{
  const span=clamp(Math.hypot(p[0]-anchor[0],p[1]-anchor[1])/(1.65*radius),0,1);
  const below=clamp((p[1]-anchor[1])/radius,-1,1);
  return clamp(span*span*(3-2*span)*(1+interior*.50*below),0,1);
 };
 return {points,face,angle:0,pin:anchor,index,radius,loads:points.map(weight),faceLoad:weight(face),interior,area:areaOf(points)};
}
// Sample turning at three material depths. A bend reaches the shoulder first
// and the far cheek last; once the hand rests the samples expire in order.
export function recordCarryTangent(history,time,x,y){
 const last=history.at(-1);
 if(last && Math.floor(time/5)===Math.floor(last.time/5)) history.pop();
 history.push({time,x,y});
 while(history.length>1 && history[1].time<time-180) history.shift();
}
export function carryTwist(history,time){
 function tangent(at){
  if(!history.length || at<history[0].time)return [0,0];
  for(let i=history.length-1;i>=0;i--){
   const a=history[i];
   if(at<a.time)continue;
   const b=history[i+1];
   if(!b || b.time-a.time>80){
    const fade=clamp(1-(at-a.time)/40,0,1);
    return [a.x*fade,a.y*fade];
   }
   const t=(at-a.time)/(b.time-a.time);
   return [mix(a.x,b.x,t),mix(a.y,b.y,t)];
  }
 }
 return [0,30,65].map(lag=>{
  const a=tangent(time-lag-40), b=tangent(time-lag);
  return clamp(a[0]*b[1]-a[1]*b[0],-1,1)*.30;
 });
}
// The hand leads the near skin. The heavy cheek retains the previous direction
// on reversal. A reciprocal transverse stretch limits changes in apparent volume.
export function carriedPose(rest,dx,dy,bellyX=dx,bellyY=dy,unload=0,twist=null){
 const [px,py]=rest.pin;
 // Stretch along the direction of pull, including horizontal drags.
 // The reciprocal cross-axis scale keeps a constant-area section. Use
 // the torso response for the axis, so reversing does not flip the contour.
 const speed=Math.hypot(bellyX,bellyY);
 const ax=speed?bellyX/speed:0,ay=speed?bellyY/speed:0;
 const tension=Math.min(1,speed)*(.09+.24*rest.interior);
 const along=1+tension,across=1/along;
 function shift(p,load){
  const x=mix(dx,bellyX,load),y=mix(dy,bellyY,load);
  const stretch=1+clamp(-y*.10,-.095,.095)*load;
  // Under gravity a supported centre is a pivot. A shear changes the
  // silhouette without thinning the whole body into a diagonal ellipse.
  // Compression travels through the shoulder before it reaches the heavy underside.
  // The contact point has zero displacement; the collar gathers on both sides.
  const shoulder=4*load*(1-load);
  const collar=shoulder*Math.min(1,speed)*.07;
  const gravity=load*(.55*Math.abs(x)-.55*Math.min(0,y));
  const slack=.07*unload*load;
  const swing=rest.interior*.32*bellyX*(p[1]-py);
  const rx=p[0]-px,ry=p[1]-py,projection=rx*ax+ry*ay;
  const lengthen=projection*(along-across);
  // Rotate each material band around the grip, keeping the pin fixed.
  const depth=2*load,band=depth<1?0:1;
  const turn=twist?mix(twist[band],twist[band+1],depth-band)*load:0;
  const sin=turn?Math.sin(turn):0,cos=turn?Math.cos(turn)-1:0;
  const pullX=rx*(across-1)+ax*lengthen+rx*cos-ry*sin;
  const pullY=ry*(across-1)+ay*lengthen+rx*sin+ry*cos;
  return [offsetWithin(p[0],pullX+rx*(1/stretch-1+slack-collar)-x*10*load-swing),
   offsetWithin(p[1],pullY+ry*(stretch-1-slack+collar)-y*8*load+gravity)];
 }
 const points=rest.points.map((p,i)=>shift(p,rest.loads[i])),face=shift(rest.face,rest.faceLoad);
 if(speed||dx||dy||unload||twist?.some(Boolean)){
  // Bounding the displaced skin near the native window costs volume. Refill
  // around the same grip, limited by the first vertex that would hit a wall.
  let refill=clamp(Math.sqrt(rest.area/Math.max(1,areaOf(points))),.92,1.12);
  if(refill>1)for(const p of points){
   for(let axis=0;axis<2;axis++){
    const anchor=rest.pin[axis],distance=p[axis]-anchor;
    if(distance>0)refill=Math.min(refill,(64-anchor)/distance);
    if(distance<0)refill=Math.min(refill,-anchor/distance);
   }
  }
  for(const p of points){p[0]=px+(p[0]-px)*refill;p[1]=py+(p[1]-py)*refill;}
  face[0]=px+(face[0]-px)*refill;face[1]=py+(face[1]-py)*refill;
 }
 return {points,face,angle:bellyX*5};
}
// Exact underdamped step: response is independent of monitor frame rate.
export function followHand(axis,target,dt,damping=22,frequency=28){
 const seconds=dt/1000,delta=axis.value-target;
 const wave=Math.sin(frequency*seconds),cos=Math.cos(frequency*seconds),decay=Math.exp(-damping*seconds);
 const b=(axis.speed+damping*delta)/frequency;
 axis.value=target+decay*(delta*cos+b*wave);
 axis.speed=decay*(axis.speed*cos-(damping*b+frequency*delta)*wave);
 return Math.abs(axis.value-target)>.004||Math.abs(axis.speed)>.09;
}
// A monotone cubic on each axis has no overshoot beyond its two endpoints.
// Shared wall vertices therefore stay on the wall while free cheeks stay smooth.
export function skinPath(points,refine=false){
 const numeric=v=>v.toFixed(3);
 const point=p=>p.map(numeric).join(' ');
 const n=points.length;
 const tangent=points.map((p,i)=>p.map((v,axis)=>{
  const a=v-points[(i+n-1)%n][axis],b=points[(i+1)%n][axis]-v;
  return a*b>0?2*a*b/(a+b):0;
 }));
 let path='M'+point(points[0]);
 for(let i=0;i<n;i++){
  const j=(i+1)%n,p=points[i],q=points[j];
  if(p[0]===q[0]||p[1]===q[1])path+=' L'+point(q);
  else{
   const a=p.map((v,k)=>v+tangent[i][k]/3),b=q.map((v,k)=>v-tangent[j][k]/3);
   if(refine&&Math.hypot(q[0]-p[0],q[1]-p[1])>7){
    // Split the long cubic exactly at its midpoint, retaining both endpoint tangents.
    const mid=(a,b)=>a.map((v,k)=>(v+b[k])/2);
    const u=mid(p,a),v=mid(a,b),w=mid(b,q),l=mid(u,v),r=mid(v,w);
    path+=' C'+point(u)+' '+point(l)+' '+point(mid(l,r))+' C'+point(r)+' '+point(w)+' '+point(q);
   }else path+=' C'+point(a)+' '+point(b)+' '+point(q);
  }
 }
 return path+' Z';
}
const arc=(a,b)=>((b-a+540)%360+360)%360-180;
function blendPose(from,to,k){
 return {points:from.points.map(([x,y],i)=>[mix(x,to.points[i][0],k),mix(y,to.points[i][1],k)]),
  face:from.face.map((v,i)=>mix(v,to.face[i],k)),angle:from.angle+arc(from.angle,to.angle)*k};
}
// The eyes and their gaze animation need a disk of skin around their centre.
// A tether can move the arithmetic centre out into the neck during a side pull.
export function supportedFace(points,preferred){
 const radius=15.5;
 function clearance([x,y]){
  let inside=false,best=Infinity;
  for(let j=points.length-1,i=0;i<points.length;j=i++){
   const [ax,ay]=points[j],[bx,by]=points[i],dx=bx-ax,dy=by-ay;
   if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)inside=!inside;
   const t=clamp(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1),0,1);
   best=Math.min(best,(x-ax-t*dx)**2+(y-ay-t*dy)**2);
  }
  return inside?Math.sqrt(best):-Math.sqrt(best);
 }
 let room=clearance(preferred);
 if(room>=radius)return {face:preferred,scale:1};
 let face=preferred;
 // Start in the mass, so even a face initially outside a concave shoulder
 // can return to the belly. Search locally only when the eyes need room.
 let sum=0,cx=0,cy=0;
 for(let j=points.length-1,i=0;i<points.length;j=i++){
  const [x,y]=points[j],[u,v]=points[i],area=x*v-y*u;
  sum+=area;cx+=(x+u)*area;cy+=(y+v)*area;
 }
 function consider(p){
  const gap=clearance(p);
  if(gap>room){room=gap;face=p;}
 }
 if(Math.abs(sum)>.001)consider([cx/(3*sum),cy/(3*sum)]);
 for(const step of [4,2,1]){
  if(room>=radius)break;
  const [x,y]=face;
  consider([x+step,y]);consider([x-step,y]);consider([x,y+step]);consider([x,y-step]);
 }
 if(room>=radius){
  let lo=0,hi=1;
  for(let i=0;i<5;i++){
   const t=(lo+hi)/2,p=preferred.map((v,k)=>mix(v,face[k],t));
   if(clearance(p)>=radius)hi=t;else lo=t;
  }
  return {face:preferred.map((v,k)=>mix(v,face[k],hi)),scale:1};
 }
 return {face,scale:clamp(room/radius,0,1)};
}
// During free travel a gentle release widens the belly. A flick first follows
// the throw axis. Both end exactly on the wall solver's incoming contact pose.
export function releasePose(pose,travel,vx,vy){
 const speed=Math.min(1,Math.hypot(vx,vy));
 const phase=Math.sin(Math.PI*Math.max(0,Math.min(1,travel)))**2;
 if(!phase)return pose;
 const magnitude=Math.hypot(vx,vy),ax=magnitude?vx/magnitude:1,ay=magnitude?vy/magnitude:0;
 const strain=.14*speed*phase,across=1/(1+strain),relax=.095*(1-speed)*phase;
 const [cx,cy]=pose.face;
 const points=pose.points.map(([x,y])=>{
  const rx=x-cx,ry=y-cy,along=(rx*ax+ry*ay)*(1+strain-across);
  return [offsetWithin(x,rx*(across-1+relax)+along*ax),offsetWithin(y,ry*(across-1-relax)+along*ay)];
 });
 return {...pose,points};
}
export function carryShape(skin,surface,reduced,onRotation,onMeasured,onOutline){
 const glint=skin.ownerSVGElement?.querySelector('#glint');
 const wallCap=skin.ownerSVGElement?.querySelector('#wall-cap');
 const template=document.createElementNS('http://www.w3.org/2000/svg','path');
 let mode='edge',edge={path:skin.getAttribute('d'),face:[32,28],angle:0},face=edge.face,angle=0,grip,frame=0;
 let pressedDuringLanding=false,unload=0,dropVelocity=null;
 let current,goal,wall,source,rest,landStart,landEnd,landTouch,carryFrame=0,lastTime=0;
 const stuck=[new Map(),new Map()];
 const tangentHistory=[];
 const inertia=[{value:0,speed:0},{value:0,speed:0}];
 const belly=[{value:0,speed:0},{value:0,speed:0}];
 let measurement=null,flank=null,recordOutline=false,budget=frameBudget(),refreshRate=60;
 let handX=0,handY=0,handAt=0,patches=null,home;
 function snapshot(){return {points:pointsOn(skin),face:[...face],angle};}
 function paintPose(p,measure,drawAt){
  const path=skinPath(p.points,mode==='carried'&&budget.level<3);
  if(mode==='carried'){
   // Measure the actual carried contour, including the pointed or flattened flank.
   const xs=p.points.map(q=>q[0]),lo=Math.min(...xs),hi=Math.max(...xs);
   flank=[lo,hi].map(tip=>Math.min(64,Math.round(p.points.reduce((sum,q,i)=>{
    const next=p.points[(i+1)%p.points.length];
    return sum+(Math.abs((q[0]+next[0])*.5-tip)<=6?Math.hypot(q[0]-next[0],q[1]-next[1]):0);
   },0))));
  }
  const caps=p.caps?.length?p.caps.map(skinPath).join(' '):null;
  const fitted=(mode==='carried'&&(patches||wall?.sides.some(Boolean)))||mode==='returning'
   ?supportedFace(p.points,p.face):{face:p.face,scale:1};
  const highlight=glint&&!budget.level&&cheekGlint(p.points,fitted.face,p.angle);
  const submitAt=measure?performance.now():0;
  skin.setAttribute('d',path);
  if(caps)wallCap?.setAttribute('d',caps);else if(wallCap?.hasAttribute('d'))wallCap.removeAttribute('d');
  if(glint)glint.setAttribute('d',highlight||'');
  if(recordOutline&&mode==='carried')onOutline?.(p.points);
  pose(fitted.face,p.angle,fitted.scale);
  if(measure)onMeasured?.({id:measure.id,wait:drawAt-measure.at,geometry:submitAt-drawAt,submit:performance.now()-submitAt});
 }
 function carryDraw(time){
  const measure=measurement,drawAt=performance.now();
  measurement=null;
  const dt=Math.min(64,Math.max(1,time-lastTime));lastTime=time;
  const still=reduced(),k=still?1:1-Math.exp(-dt/34);
  const age=Math.max(0,time-handAt-24);
  const drive=age>180?0:Math.exp(-age/30);
  const movingX=!still&&followHand(inertia[0],handX*drive,dt),movingY=!still&&followHand(inertia[1],handY*drive,dt);
  const bellyMovingX=!still&&followHand(belly[0],handX*drive,dt,11,19);
  const bellyMovingY=!still&&followHand(belly[1],handY*drive,dt,11,19);
  const relaxation=still?0:Math.max(0,1-drive*Math.min(1,Math.hypot(handX,handY)*3));
  unload=still?0:mix(unload,relaxation,1-Math.exp(-dt/(relaxation>unload?150:36)));
  if(Math.abs(unload-relaxation)<.002)unload=relaxation;
  const twist=still||budget.level>=2?null:carryTwist(tangentHistory,time);
  const free=carriedPose(rest,still?0:inertia[0].value,still?0:inertia[1].value,still?0:belly[0].value,still?0:belly[1].value,unload,twist);
  if(!still&&wall?.home){
   const target=wall.home.map(v=>clamp(v,3,61));
   const drawIn=(point,load)=>point.map((v,k)=>mix(v,target[k],.39*load));
   free.points=free.points.map((point,i)=>drawIn(point,rest.loads[i]));
   free.face=drawIn(free.face,rest.faceLoad);
  }
  goal=pressAgainstWalls(free,wall,stuck,still?[0,0]:[handX*drive,handY*drive]);
  const next=blendPose(current,goal,k);
  // Near the grip response is immediate. The hanging cheek settles later
  // without integrating a second spring into the contact solver.
  if(!still)next.points=current.points.map((p,i)=>{
   const span=rest.loads[i];
   const follow=1-Math.exp(-dt/(12+14*span));
   return p.map((v,axis)=>mix(v,goal.points[i][axis],follow));
  });
  current=next;
  const gap=Math.max(...current.points.map(([x,y],i)=>Math.hypot(x-goal.points[i][0],y-goal.points[i][1])),Math.abs(arc(current.angle,goal.angle)));
  if(gap<.035)current=goal;
  paintPose(peelPose(source,current,still?null:patches,home),measure,drawAt);
  budget.sample(performance.now()-drawAt);
  carryFrame=unload===relaxation&&current===goal&&!movingX&&!movingY&&!bellyMovingX&&!bellyMovingY&&(!twist||!twist.some(Boolean))&&(still||!drive||(!handX&&!handY))?0:requestAnimationFrame(carryDraw);
 }
 function updateCarry(dx,dy,contact,peel){
  patches=peel||null;
  if(contact!==undefined)wall=contact;
  // Preserve a visible response to ordinary desk motion and saturate smoothly
  // at the same limit for very fast flicks.
  handX=dx*3/(1+2*Math.abs(dx));handY=dy*3/(1+2*Math.abs(dy));handAt=performance.now();
  recordCarryTangent(tangentHistory,handAt,handX,handY);
  if(!carryFrame){lastTime=performance.now();carryFrame=requestAnimationFrame(carryDraw);}
 }
 function stopCarry(){measurement=null;wallCap?.removeAttribute('d');patches=null;stuck.forEach(s=>s.clear());cancelAnimationFrame(carryFrame);carryFrame=0;landStart=landEnd=wall=null;}
 function pose(next,a,scale=1){
  face=next;angle=a;onRotation?.(angle,face);
  surface.style.transform='translate('+next[0]+'px,'+next[1]+'px) rotate('+a+'deg) scale('+scale+') translate(-32px,-28px)';
 }
 function showEdge(){
  stopCarry();cancelAnimationFrame(frame);mode='edge';skin.setAttribute('d',edge.path);pose(edge.face,edge.angle);
  if(glint)glint.setAttribute('d',edge.glint??cheekGlint(pointsOn(skin),edge.face,edge.angle));
 }
 function tween(target,ms,finish){
  cancelAnimationFrame(frame);
  const from=pointsOn(skin),to=align(from,target.points),start=performance.now(),origin=face,turn=angle;
  const arc=((target.angle-turn+540)%360+360)%360-180;
  function draw(now){
   const t=reduced()?1:clamp((now-start)/ms,0,1),k=1-(1-t)**3;
   const line=from.map(([x,y],i)=>[mix(x,to[i][0],k),mix(y,to[i][1],k)]);
   paintPose({points:line,face:[mix(origin[0],target.face[0],k),mix(origin[1],target.face[1],k)],angle:turn+arc*k});
   if(t<1)frame=requestAnimationFrame(draw);else finish?.();
  }
  frame=requestAnimationFrame(draw);
 }
 function attach(){
  mode='attaching';template.setAttribute('d',edge.path);
  tween({points:pointsOn(template),face:edge.face,angle:edge.angle},140,showEdge);
 }
 return {
  record(value){recordOutline=value;},
  refresh(hz){if(Number.isFinite(hz)&&hz!==refreshRate){refreshRate=hz;budget=frameBudget(hz);}},
  dropSkin:()=>landStart||snapshot(),
  edge(shape,docked){
   edge=shape;
   if(mode==='edge')showEdge();
   else if(docked&&mode==='returning')attach();
  },
  flank:()=>flank,
  press(x,y){
   flank=null;
   pressedDuringLanding=mode==='returning';
   stopCarry();mode='pressed';grip=[x*64,y*64];
   source=pointsOn(skin);home={face:[...face],angle};
   tween({points:pressedBody(source,grip),face,angle},90);
  },
  lift(){
   if(mode!=='pressed')return;
   cancelAnimationFrame(frame);mode='carried';current=snapshot();
   rest=liftedBody(source,grip);
   unload=0;dropVelocity=null;tangentHistory.length=0;
   for(const axis of inertia){axis.value=0;axis.speed=0;}
   for(const axis of belly){axis.value=0;axis.speed=0;}
   current.points=align(source,current.points);
   updateCarry(0,0,null);
  },
  move(dx,dy,contact,measureId){
   if(mode!=='carried')return;
   measurement=Number.isSafeInteger(measureId)?{id:measureId,at:performance.now()}:null;
   updateCarry(dx,dy,contact,contact?.peel);
  },
  release(cancel=false){
   const decay=Math.exp(-Math.max(0,performance.now()-handAt-28)/45);
   dropVelocity=cancel||reduced()?null:[handX*decay,handY*decay];
   if(mode==='carried'||(mode==='pressed'&&pressedDuringLanding)){stopCarry();mode='returning';landStart=snapshot();}
   else if(mode==='pressed')attach();
  },
  undo(){dropVelocity=null;stopCarry();cancelAnimationFrame(frame);mode='returning';landStart=snapshot();},
  land(shape,edgeAngle,travel,press){
   if(mode!=='returning'||!landStart)return;
   if(!landEnd||landEnd.path!==shape.path){
    template.setAttribute('d',shape.path);
    const normal=edgeAngle*Math.PI/180;
    const shift=[Math.sin(normal),-Math.cos(normal)].map((v,axis)=>{
     const coords=landStart.points.map(point=>point[axis]);
     return v>.001?64-Math.max(...coords):v<-.001?-Math.min(...coords):0;
    });
    const translate=point=>point.map((v,axis)=>v+shift[axis]);
    landTouch={points:landStart.points.map(translate),face:translate(landStart.face),angle:landStart.angle};
    landEnd={...shape,points:align(landTouch.points,pointsOn(template))};
   }
   edge=shape;
   const raw=press>0?blendPose(landTouch,landEnd,press):blendPose(landStart,landTouch,travel);
   paintPose(!reduced()&&press===0&&dropVelocity?releasePose(raw,travel,...dropVelocity):raw);
  },
  suspend(){measurement=null;cancelAnimationFrame(carryFrame);cancelAnimationFrame(frame);frame=carryFrame=0;},
  reset:showEdge
 };
}

