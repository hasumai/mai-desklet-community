// Coordinates are in the same 64-unit material space as the live outline.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const breakDistance=48;
const recoilMs=150;

function areaOf(points){
 let area=0;
 for(let i=0,j=points.length-1;i<points.length;j=i++)area+=points[j][0]*points[i][1]-points[i][0]*points[j][1];
 return Math.abs(area)/2;
}

function contactLip(points,axis,side){
 const wall=side<0?0:64;
 const lip=points.filter(q=>Math.abs(q[axis]-wall)<1).map(q=>q[1-axis]);
 if(!lip.length)return {center:32,radius:1};
 const low=Math.min(...lip),high=Math.max(...lip);
 return {center:(low+high)/2,radius:Math.max(1,(high-low)/2)};
}

// Measure the narrowing material strip before the shoulders start widening
// into the belly. A shallow strand moves its waist closer to the wall.
function neckWidth(radius,t,roll,depth){
 const foot=1-.84*t-.28*roll*(1-t);
 return 2*radius*foot*(1-.62*t*(1-Math.exp(-depth/2.8)));
}

export function beginPeel(body,area,grip){
 if(!body?.outline)return null;
 const origin=[body.x,body.y],size=body.size;
 const low=[area.x,area.y],high=[area.x+area.width-size,area.y+area.height-size];
 const sides=origin.map((v,axis)=>{
  if(v===low[axis]&&body.outline.some(p=>p[axis]<=.08))return -1;
  if(v===high[axis]&&body.outline.some(p=>p[axis]>=63.92))return 1;
  return 0;
 });
 const thickness=[0,1].map(axis=>{
  const skin=body.outline.map(p=>p[axis]);
  return Math.max(...skin)-Math.min(...skin);
 });
 // Gravity loads a side attachment in shear. A shallow side footprint
 // should roll off sooner than a broad patch hanging from the ceiling.
 const sideShear=smooth(clamp((64-thickness[0])/16,0,1));
 const reach=thickness.map((depth,i)=>clamp(depth*(i===0?.84-.28*sideShear:.84),20,breakDistance));
 const lips=sides.map((side,i)=>contactLip(body.outline,i,side));
 // The last bonded end is opposite the finger. Preserve this offset while
 // the contact front reopens in reverse order on a partial pushback.
 const gripBias=lips.map((lip,i)=>grip?clamp((lip.center-grip[1-i])/lip.radius,-1,1):0);
 return sides.some(Boolean)?{origin,size,sides,reach,lips,gripBias,sideShear,broken:[null,null],last:[0,0],
  lag:[0,0],roll:[0,0],anchor:[0,0],seal:[0,0],bias:[...gripBias],time:null}:null;
}

// A planted patch can slide along its own wall. Only the normal pull stretches it;
// its lip rolls along the wall while a short-lived shear trails the hand.
export function samplePeel(state,x,y,size,now){
 if(!state||size!==state.size)return null;
 const delta=[x,y].map((v,i)=>(v-state.origin[i])*64/size);
 const dt=state.time===null?0:Math.max(0,now-state.time);
 const decay=Math.exp(-dt/72),gain=dt?-Math.expm1(-dt/72)*72/dt:1;
 const patches=state.sides.map((side,i)=>{
  if(!side)return null;
  const gap=Math.max(0,-side*delta[i]),travel=delta[1-i]-state.last[1-i];
  state.lag[i]=clamp(state.lag[i]*decay+travel*gain,-12,12);
  if(Math.abs(state.lag[i])<.04)state.lag[i]=0;
  state.roll[i]=Math.min(1,state.roll[i]+Math.abs(travel)/64);
  const creep=8*Math.tanh(state.lag[i]/8);
  const previousGap=Math.max(0,-side*state.last[i]);
  // Slide the footprint with the hand while planted, then leave the final
  // foothold behind as the normal load peels it away.
  const mobile=1-smooth(clamp(Math.max(gap,previousGap)/12,0,1));
  state.anchor[i]+=travel*mobile;
  const slip=delta[1-i]-state.anchor[i];
  const slide=creep+(1-mobile)*18*Math.tanh(slip/18);
  if(mobile>.9&&travel)state.bias[i]=clamp(state.gripBias[i]-.5*Math.tanh(state.lag[i]/6),-1,1);
  const strain=gap+.65*Math.abs(slide)*Math.min(1,gap/12),reach=state.reach[i];
  const load=clamp(strain/reach,0,1),roll=smooth(state.roll[i]);
  const radius=state.lips[i].radius,waistDepth=Math.min(8,reach*.16);
  const waist=neckWidth(radius,smooth(load),roll,waistDepth);
  // The optical minimum scales with the material, with a one-DIP floor for
  // a narrow foot. Check the rendered strip before declaring the break.
  const minimum=Math.max(64/size,neckWidth(radius,1,roll,waistDepth));
  if(load>.72&&waist<=minimum+.000001&&state.broken[i]===null)state.broken[i]=now;
  const opening=state.seal[i];
  state.seal[i]=load>=opening?load:mix(load,opening,Math.exp(-dt/55));
  if(state.seal[i]-load<.001)state.seal[i]=load;
  const shear=i===0?state.sideShear:0;
  const elapsed=state.broken[i]===null?0:clamp((now-state.broken[i])/(recoilMs-48*shear),0,1);
  // A large single input sample must never stretch a strand across the desktop.
  const strength=(1-smooth(elapsed))*(1-smooth(clamp((strain-reach)/(.32*reach),0,1)));
  if(!strength){state.sides[i]=0;return null;}
  return {side,gap,slide,roll,shear,strain:state.seal[i],bias:state.bias[i],
   recoil:state.broken[i]===null?null:elapsed,waist:Math.max(1,waist),strength};
 });
 state.time=now;state.last=delta;
 return patches.some(Boolean)?patches:null;
}

// Keep the tail inside the same transparent native window as the grabbed body.
export function peelPadding(patches,size){
 return (patches||[null,null]).map(p=>p?p.side*Math.ceil((p.gap+1)*size/64):0);
}

export function peelPose(source,free,patches,home){
 if(!patches)return free;
 const lips=patches.map((p,i)=>p?contactLip(source,i,p.side):null);
 const planted=Math.max(...patches.map(p=>p?p.strength*(1-(p.roll||0))*(1-smooth(clamp(p.strain/.7,0,1))):0));
 function warp(material,point){
  const target=point.map((v,i)=>mix(v,material[i],planted)),weights=[0,0],anchors=[0,0];
  patches.forEach((p,axis)=>{
   if(!p)return;
   const tangent=1-axis,wall=p.side<0?0:64,depth=Math.abs(material[axis]-wall);
   // The shoulders peel first. The last few units of gel form a rounded neck.
   const t=smooth(p.strain),adhesion=p.strength*Math.exp(-depth/(11-4.5*t));
   const foot=1-.84*t-.28*(p.roll||0)*(1-t);
   const throat=1-.62*t*(1-Math.exp(-depth/2.8));
   const width=foot*throat;
   const lip=lips[axis],across=material[tangent]-lip.center;
   // Move a single fitted strip. Clamping separate vertices used to pile them
   // up on a transparent window edge and introduce a second flat side.
   const bias=(p.bias||0)*lip.radius*.36*(1-width);
   const start=lip.center+bias+across*width;
   const room=p.slide>0?start:64-start;
   const along=start-p.slide*room/(room+Math.abs(p.slide)||1);
   const shoulder=1-smooth(clamp((depth-3)/15,0,1));
   const tension=adhesion+(p.strength-adhesion)*shoulder*t;
   target[tangent]=mix(target[tangent],along,tension);
   weights[axis]=adhesion;
   // Once the seal lifts, pull the two ends of its contact line back into
   // the body first. The narrow strand ends in a cap as it recoils.
   const released=smooth(clamp((1-p.strength)/.25,0,1));
   const curl=(p.shear||0)*smooth(clamp((p.strain-.32)/.68,0,1));
   const cap=(3.4*released+4.5*curl)*Math.min(1,(across/lip.radius)**2)*Math.exp(-depth/4);
   const cut=p.recoil==null?0:Math.min(9,p.gap*.18)*(1-smooth(p.recoil));
   anchors[axis]=material[axis]+p.side*(p.gap-cap-cut);
  });
  return target.map((v,i)=>mix(v,anchors[i],weights[i]));
 }
 const pulled=free.points.map((p,i)=>warp(source[i],p));
 // Fair the shoulder where the thin neck joins the belly. Preserve the seal
 // and fade the correction as either the pull or the adhesion disappears.
 const rounding=Math.max(...patches.map(p=>p?smooth(p.strain)*p.strength:0));
 let points=pulled.map((point,i)=>{
  if(patches.some((p,axis)=>p&&Math.abs(source[i][axis]-(p.side<0?0:64))<1))return point;
  const before=pulled[(i+pulled.length-1)%pulled.length],after=pulled[(i+1)%pulled.length];
  return point.map((v,axis)=>v+rounding*clamp(((before[axis]+after[axis])/2-v)*.65,-2,2));
 });
 // Redistribute the additional neck area into the opposite cheek. Scaling
 // a single tangent keeps the polygon area linear and the seal on its wall.
 const active=patches.findIndex(Boolean),p=patches[active],tangent=1-active;
 if(p&&!patches[tangent]&&p.strain>0){
  const wall=p.side<0?0:64,center=free.face[tangent];
  const weight=smooth(clamp(p.strain/.25,0,1))*p.strength;
  const desired=mix(areaOf(free.points),areaOf(source),weight);
  const before=areaOf(points);
  const offset=points.map((q,i)=>(q[tangent]-center)*smooth(clamp((Math.abs(source[i][active]-wall)-2)/20,0,1)));
  const sample=points.map((q,i)=>q.map((v,k)=>k===tangent?v+offset[i]*.25:v));
  const slope=(areaOf(sample)-before)*4;
  if(slope>1){
   const scale=clamp((desired-before)/slope,-.6,.8)*smooth(clamp(p.strain/.16,0,1))*p.strength;
   points=points.map((q,i)=>q.map((v,k)=>k===tangent?clamp(v+offset[i]*scale,0,64):v));
  }
 }
 const caps=[];
 patches.forEach((p,i)=>{
  if(p?.recoil==null||p.recoil>=1)return;
  const lip=lips[i],wall=(p.side<0?0:64)+p.side*p.gap;
  const mid=lip.center+(p.bias||0)*lip.radius*.36;
  const room=p.slide>0?mid:64-mid;
  const c=mid-p.slide*room/(room+Math.abs(p.slide)||1);
  const pulse=1-smooth(p.recoil);
  const half=Math.min(6,Math.max(1,p.waist/2))*pulse;
  const h=Math.min(9,p.gap*.18)*pulse;
  const pt=(t,n)=>i===0?[wall-p.side*n,t]:[t,wall-p.side*n];
  if(half>.05)caps.push([pt(c-half,0),pt(c-half*.82,h*.48),pt(c,h),pt(c+half*.82,h*.48),pt(c+half,0)]);
 });
 return {points,caps,face:warp(home.face,free.face),angle:free.angle+((home.angle-free.angle+540)%360-180)*planted};
}
