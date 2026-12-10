const sameSample=(a,b)=>a.screenX===b.screenX&&a.screenY===b.screenY&&a.buttons===b.buttons;

export function pointerSamples(event){
 const path=event.getCoalescedEvents?.()||[];
 if(!path.length)return [event];
 // Some drivers include the delivered endpoint, others supply only its predecessors.
 const samples=path.filter(p=>(p.pointerId===undefined||p.pointerId===event.pointerId)&&
  Number.isFinite(p.screenX)&&Number.isFinite(p.screenY));
 if(samples.length&&sameSample(samples.at(-1),event))samples.pop();
 samples.push(event);
 return samples;
}

// Distances are measured in viewport pixels relative to the visible body size.
export function surfaceGesture(){
 let trail=[],spent=false;
 function reset(){trail=[];spent=false;}
 function feed(x,y,t,size){
  if(trail.length&&(t-trail.at(-1).t>300||t-trail[0].t>2400))reset();
  if(spent)return null;
  const last=trail.at(-1);
  if(last&&Math.hypot(x-last.x,y-last.y)<size*.025)return null;
  trail.push({x,y,t});if(trail.length>180){reset();return null;}
  if(trail.length<3)return null;
  const first=trail[0],age=t-first.t;
  const dx=x-first.x,dy=y-first.y,net=Math.hypot(dx,dy);
  let length=0,turn=0,absoluteTurn=0;
  for(let i=1;i<trail.length;i++){
   const a=trail[i-1],b=trail[i],vx=b.x-a.x,vy=b.y-a.y;
   length+=Math.hypot(vx,vy);
   if(i<2)continue;
   const u=trail[i-2],ux=a.x-u.x,uy=a.y-u.y;
   const angle=Math.atan2(ux*vy-uy*vx,ux*vx+uy*vy);
   turn+=angle;absoluteTurn+=Math.abs(angle);
  }
  if(age<80)return null;
  const circle=net<size*.15&&length>size*.95&&Math.abs(turn)>Math.PI*1.68&&Math.abs(turn)>absoluteTurn*.78;
  const comb=net>size*.54&&net>length*.95&&Math.abs(turn)<.7;
  if(!circle&&!comb)return null;
  spent=true;return {kind:circle?'circle':'comb',direction:Math.sign(circle?turn:dx)||1,speed:length/Math.max(1,age)};
 }
 return {feed,reset};
}
export function createHoverIntent(){
 let anchor,previous,recent=[],travel=0;
 let start,axis,tip,sign=1,turns=0,strokeSince=0,lastSample=0;
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function resetStroke(p){
  start=p;axis=null;tip=turns=0;sign=1;strokeSince=lastSample=p?.t??0;
 }
 function reanchor(p){anchor=previous=p;recent=[p];travel=0;}
 function begin(x,y,t){const p={x,y,t};reanchor(p);resetStroke(p);}
 function movesAnchor(p,steady){
  if(!anchor){reanchor(p);return true;}
  travel+=distance(previous,p);previous=p;
  recent.push(p);
  while(recent.length>2&&(recent[1].t<p.t-160||recent.length>96))recent.shift();
  const radial=distance(p,anchor);
  if(radial<(steady?7:3.5))return false;
  // A jittering hand travels back and forth. Deliberate transit keeps its sign over
  // several samples; a slow one can still accumulate enough net displacement.
  const net=distance(p,recent[0]),dt=p.t-recent[0].t;
  const directed=radial>=travel*.82 && recent.length>=3;
  if(radial<=(steady?11:6.5) && !(directed&&((dt>=45&&net/dt>.018)||p.t-anchor.t>320)))return false;
  reanchor(p);return true;
 }
 function stroke(p,active){
  if(!start||p.t-lastSample>420||(!active&&p.t-strokeSince>1100)){resetStroke(p);return null;}
  lastSample=p.t;
  const dx=p.x-start.x,dy=p.y-start.y;
  if(!axis){
   const length=Math.hypot(dx,dy);
   if(length<8)return null;
   axis=[dx/length,dy/length];tip=length;return null;
  }
  const projection=dx*axis[0]+dy*axis[1];
  if((projection-tip)*sign>0)tip=projection;
  else if((tip-projection)*sign>=8){
   sign=-sign;tip=projection;turns++;
  }
  return active||turns>=2?[axis[0]*sign,axis[1]*sign]:null;
 }
 function observe(event,now,active=false,steady=false){
  let moved=false,vector=null,length=0,elapsed=0;
  for(const sample of pointerSamples(event)){
   const age=Number.isFinite(event.timeStamp-sample.timeStamp)?Math.max(0,event.timeStamp-sample.timeStamp):0;
   const p={x:sample.screenX,y:sample.screenY,t:Math.max(0,now-age)};
   if(previous&&p.x===previous.x&&p.y===previous.y)continue;
   if(previous){length+=distance(p,previous);elapsed+=Math.max(0,p.t-previous.t);}
   if(movesAnchor(p,steady))moved=true;
   const next=stroke(p,active||Boolean(vector));
   if(next)vector=next;
  }
  return {moved,vector,speed:length/Math.max(1,elapsed)};
 }
 return {begin,observe,resetStroke:()=>resetStroke(previous)};
}

// Only discard a button-up outlier when recent held samples agree on a resting point.
export function releasePoint(samples,event){
 const end={x:event.screenX,y:event.screenY},last=samples.at(-1);
 if(!last||event.timeStamp<last.t||event.timeStamp-last.t>100)return end;
 const recent=samples.filter(p=>last.t-p.t<=120);
 if(recent.length<3||last.t-recent[0].t<28)return end;
 if(recent.some(p=>Math.hypot(p.x-last.x,p.y-last.y)>5))return end;
 return Math.hypot(end.x-last.x,end.y-last.y)>22?{x:last.x,y:last.y}:end;
}

// Retain the largest reversal as well as the final coalesced coordinate.
export function carrySamples(x,y){
 let start=[x,y],end=[x,y],low=[x,y],high=[x,y],lastSign=[0,0];
 return {
  add(px,py){
   for(let i=0;i<2;i++){
    const value=i?py:px;
    if(value!==end[i])lastSign[i]=Math.sign(value-end[i]);
    end[i]=value;low[i]=Math.min(low[i],value);high[i]=Math.max(high[i],value);
   }
  },
  take(){
   const turn=end.map((v,i)=>{
    const positive=Math.min(start[i],v)-low[i],negative=high[i]-Math.max(start[i],v);
    if(Math.max(positive,negative)<1)return 0;
    if(positive>=1&&negative>=1)return lastSign[i]>0?v-low[i]:v-high[i];
    return positive>negative?v-low[i]:v-high[i];
   });
   const frame={x:end[0],y:end[1],turn};
   start=[...end];low=[...end];high=[...end];return frame;
  }
 };
}
