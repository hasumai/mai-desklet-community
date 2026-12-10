import {cheekGlint} from './companion-glint.mjs';
import {bodyPoseAt} from './companion-actions.mjs';
// Distance follows the actual perimeter. Both feet can attach to different walls.
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
// Shared by the rendered cheek badge and the native window's input mask.
export function badgeCenter(face,angle){
 const radians=angle*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
 return [clamp(face[0]+18*(c-s),12,52),clamp(face[1]+18*(s+c),12,52)];
}
function edgeAt(area,t){
 const {width:w,height:h}=area,loop=2*(w+h);
 t=((t%loop)+loop)%loop;
 if(t<w)return [t,0];
 if((t-=w)<h)return [w,t];
 if((t-=h)<w)return [w-t,h];
 return [0,h-(t-w)];
}
function faceRotation(angle){
 const quarter=Math.floor(angle/90),turn=angle/90-quarter;
 return 90*(quarter+turn*turn*(3-2*turn));
}
// During drag only the look direction is needed; the dock outline is never drawn.
export function contactFaceAngle(area,size,distance){
 const half=size*.325,a=edgeAt(area,distance-half),b=edgeAt(area,distance+half);
 return faceRotation((Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI+360)%360);
}
export function routePoint(area,size,distance,stretch=0,motion={},expression,origin){
 // A narrower footprint lets the leading end extend without spreading the cheeks.
 const mid=edgeAt(area,distance),half=Math.min(size*.47,size*.325+stretch);
 const a=edgeAt(area,distance-half),b=edgeAt(area,distance+half);
 const dx=b[0]-a[0],dy=b[1]-a[1],span=Math.hypot(dx,dy)||1;
 const tx=dx/span,ty=dy/span,nx=-ty,ny=tx;
 const x=origin?.x??Math.round(clamp(mid[0]-size/2,0,area.width-size)),y=origin?.y??Math.round(clamp(mid[1]-size/2,0,area.height-size));
 const unit=64/size,local=([px,py])=>[(px-x)*unit,(py-y)*unit];
 const A=local(a),B=local(b);
 const bend=Math.abs(tx*ty)*2,depth=(44-2*bend-stretch*unit*.21+(motion.lift||0))*(expression?.height??1);
 const C=[(A[0]+B[0])/2,(A[1]+B[1])/2];
 const point=(u,v)=>[C[0]+tx*u+nx*v,C[1]+ty*u+ny*v];
 const s=p=>p.map(v=>v.toFixed(2)).join(' ');
 // Draw the contact along both edges, including the exact screen vertex.
 let contact='',cornerPoint;
 if(Math.abs(dx)>.0001&&Math.abs(dy)>.0001){
  const vertex=[a[0]===0||b[0]===0?0:area.width,a[1]===0||b[1]===0?0:area.height];
  cornerPoint=local(vertex);contact=' L'+s(cornerPoint);
 }
 const lip=span*unit/2;
 // Keep full cheeks even when the chord between two walls becomes short.
 const width=Math.min(28.25,Math.max(26.8,lip+.4))-.55*(motion.breath||0);
 // Only deform the free cheek. Both planted contacts and the corner vertex stay fixed.
 const cheekWidth=Math.min(29.5,width*(expression?.width??1));
 const sign=motion.direction||0,reach=Math.min(3,stretch*unit*.42);
 const load=motion.load||0;
 // Mass lingers on the old face while the trailing foot is still on it.
 const lean=(motion.belly||0)+(expression?.lean??0)+load-sign*bend*2.6;
 const cheek=lean*.46;
 const right=Math.min(29.8,cheekWidth+(sign>0?reach:0))+cheek;
 const left=-Math.min(29.8,cheekWidth+(sign<0?reach:0))+cheek;
 const shoulder=expression?.shoulder||0,tail=expression?.tail||0;
 // A planted foot may meet the viewport boundary, but a reaching free cheek
 // still needs room for its curve when the action and stride lean together.
 const cheekPoint=(u,v)=>point(u,v).map(coord=>clamp(coord,.4,63.6));
 const curves=[
  [cheekPoint(lip-.9,5),cheekPoint(right+Math.max(0,shoulder),depth*.28),cheekPoint(right,depth*.48)],
  [cheekPoint(right+Math.max(0,tail),depth*.83),cheekPoint(lean+cheekWidth*.58,depth),cheekPoint(lean,depth)],
  [cheekPoint(lean-cheekWidth*.58,depth),cheekPoint(left+Math.min(0,tail),depth*.83),cheekPoint(left,depth*.48)],
  [cheekPoint(left+Math.min(0,shoulder),depth*.28),cheekPoint(.9-lip,5),A]
 ];
 const path='M'+s(A)+contact+' L'+s(B)+curves.map(c=>' C'+c.map(s).join(' ')).join('')+' Z';
 const angle=(Math.atan2(ty,tx)*180/Math.PI+360)%360,face=point((motion.eyes||0)+(expression?.lean??0)*.38,depth*.56);
 // Ease the face into and out of each wall while both contacts follow the true vertex.
 const faceAngle=faceRotation(angle);
 const outline=cornerPoint?[A,cornerPoint,B]:[A,B];
 for(const [a,b,end] of curves){
  const from=outline.at(-1);
  for(let i=1;i<=5;i++){
   const t=i/5,u=1-t;
   outline.push([0,1].map(k=>u*u*u*from[k]+3*u*u*t*a[k]+3*u*t*t*b[k]+t*t*t*end[k]));
  }
 }
 return {x:area.x+x,y:area.y+y,angle,corner:!!contact,outline,shape:{path,face,angle:faceAngle,glint:cheekGlint(outline,face,faceAngle)}};
}

// The renderer and main process have different performance origins. Transfer
// elapsed time once, then continue on each process's own monotonic clock.
export function receivedStart(value,receivedEpoch,receivedNow,duration){
 if(!Number.isFinite(value))return receivedNow;
 return receivedNow-clamp(receivedEpoch-value,0,duration);
}

const mix=(a,b,t)=>a+(b-a)*t;
export function sampleContour(previous,current,fraction,expression){
 const t=clamp(fraction,0,1),motion={};
 for(const key of ['belly','eyes','lift','breath','load']){
  motion[key]=mix(previous.motion[key]??0,current.motion[key]??0,t);
 }
 motion.direction=current.motion.direction;
 return routePoint(current.area,current.size,mix(previous.distance,current.distance,t),
  mix(previous.stretch,current.stretch,t),motion,expression,current.origin).shape;
}

// Keep the native window at its real sampled position. Interpolate only the
// material inside it, including the contact against each actual wall.
export function createPoseFrames(draw,now,schedule,cancel){
 let previous,current,arrival=0,span=0,handle=null,playing=null,lastPose;
 function stop(){if(handle!==null)cancel(handle);handle=null;}
 function reset(){stop();previous=current=playing=lastPose=null;}
 function queue(){if(handle===null&&current)handle=schedule(render);}
 function render(time){
  handle=null;
  if(!current)return;
  const fraction=span?(time-arrival)/span:1;
  let expression;
  if(playing){
   const progress=clamp((time-playing.start)/playing.duration,0,1);
   expression=bodyPoseAt(playing.score,progress);
   if(playing.from&&progress<.18){
    const blend=progress/.18;
    expression=Object.fromEntries(Object.entries(expression).map(([k,v])=>[k,mix(playing.from[k]??0,v,blend)]));
   }
   if(time>=playing.start+playing.duration+(playing.hold?96:0)){
    if(playing.hold)expression=undefined;
    playing=null;
   }
  }
  lastPose=expression;
  draw(sampleContour(previous,current,fraction,expression));
  if(fraction<1||playing)queue();
 }
 return {
  sample(input){
   const time=now();
   const continuous=current&&current.size===input.size&&current.area.width===input.area.width&&current.area.height===input.area.height&&
    Math.abs(input.distance-current.distance)<input.size*.5&&input.tick>current.tick&&input.tick-current.tick<=100;
   previous=continuous?current:input;span=continuous?input.tick-current.tick:0;
   current=input;arrival=time;
   if(continuous)queue();else{stop();render(time);}
  },
  play(score,start,duration,hold=false,carryPose=false){playing=score?{score,start,duration,hold,from:carryPose?lastPose:null}:null;queue();},
  clearScore(){playing=null;},
  reset
 };
}
