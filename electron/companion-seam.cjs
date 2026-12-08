'use strict';

// Windows screens use different DIP scales. Intersect a drag with the actual
// shared segment in physical coordinates, then measure the entry depth in DIP.
function displayMap(displays,toPhysical){
 return displays.filter(d=>d.bounds?.width>0&&d.bounds?.height>0)
  .map(({id,bounds:b})=>({id,b,px:toPhysical?toPhysical(b):b}));
}
function inBounds(b,p){
 return p.x>=b.x&&p.x<b.x+b.width&&p.y>=b.y&&p.y<b.y+b.height;
}
function physical(d,p){
 return {x:d.px.x+(p.x-d.b.x)*d.px.width/d.b.width,y:d.px.y+(p.y-d.b.y)*d.px.height/d.b.height};
}
function sharedSide(a,b){
 for(const [axis,other,length,span] of [['x','y','width','height'],['y','x','height','width']]){
  const lo=Math.max(a[other],b[other]),hi=Math.min(a[other]+a[span],b[other]+b[span]);
  if(hi<=lo)continue;
  if(Math.abs(a[axis]+a[length]-b[axis])<=1)return {axis,other,line:b[axis],sign:1,lo,hi};
  if(Math.abs(b[axis]+b[length]-a[axis])<=1)return {axis,other,line:a[axis],sign:-1,lo,hi};
 }
}
function crossSeam(displays,currentId,from,to,candidateId){
 const current=displays.find(d=>d.id===currentId);
 if(!current)return null;
 const next=displays.find(d=>d.id!==currentId&&inBounds(d.b,to)&&(candidateId==null||d.id===candidateId));
 if(!next)return null;
 const seam=sharedSide(current.px,next.px);
 if(!seam)return null;
 const {axis,other,line,sign,lo,hi}=seam,start=physical(current,from),end=physical(next,to);
 const scale=next.px.width/next.b.width,depth=(end[axis]-line)*sign;
 if(depth<6*scale||end[other]<lo||end[other]>=hi)return null;
 const delta=end[axis]-start[axis];
 if(!delta)return null;
 const t=Math.max(0,Math.min(1,(line-start[axis])/delta));
 const cross=start[other]+t*(end[other]-start[other]);
 return cross>=lo&&cross<hi?next.id:null;
}
module.exports={displayMap,crossSeam,inBounds};

