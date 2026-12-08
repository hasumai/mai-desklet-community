'use strict';
const {carryTarget}=require('./companion-route.cjs');
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const finitePoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
function inArea(p,a,size){
 return {x:Math.round(clamp(p.x,a.x,a.x+a.width-size)),y:Math.round(clamp(p.y,a.y,a.y+a.height-size))};
}
function rebase(distance,from,to){
 if(distance==null||!from||from.width===to.width&&from.height===to.height)return distance;
 const old=[from.width,from.height,from.width,from.height],next=[to.width,to.height,to.width,to.height];
 const length=2*(from.width+from.height);
 let n=((distance%length)+length)%length,base=0;
 for(let i=0;i<4;i++){
  if(n<=old[i])return base+n/old[i]*next[i];
  n-=old[i];base+=next[i];
 }
 return 0;
}
function placement(a,size,raw,shift,previousSide){
 const position=inArea(raw,a,size);
 const target=carryTarget(a,size,position,previousSide);
 if(!shift)return {position,target};
 const horizontal=target.side%2===0,key=horizontal?'x':'y';
 const middle=a[key]+((horizontal?a.width:a.height)-size)/2;
 const wallGap=[position.y-a.y,a.x+a.width-position.x-size,a.y+a.height-position.y-size,position.x-a.x][target.side];
 if(wallGap>size*1.25||Math.abs(position[key]-middle)>size*.65)return {position,target};
 position[key]=Math.round(middle);
 const snapped=carryTarget(a,size,position,target.side);
 // Retain exact half-DIP centres on odd-sized work areas until final window rounding.
 snapped.distance=[a.width/2,a.width+a.height/2,1.5*a.width+a.height,2*a.width+1.5*a.height][target.side];
 return {position,target:snapped,snapped:true};
}
function project(a,size,raw,velocity,age,scale){
 const speed=Math.hypot(velocity.x,velocity.y);
 if(age>110||speed<.68*scale)return null;
 const dt=Math.min(90,1.8*size/speed);
 return inArea({x:raw.x+velocity.x*dt,y:raw.y+velocity.y*dt},a,size);
}
// The live clock uses the same rounded horns and pressure displacement as the SVG.
const {compactClockSkin}=require('../src/clock-skin.mjs');
function overClock(rect,cursor,body,contact=0){
 if(!rect||!(rect.width>0&&rect.height>0))return false;
 const {x,y,width,height}=rect;
 const skin=compactClockSkin(contact),points=skin.points;
 function inside(px,py){
  const u=(px-x)*skin.width/width,v=(py-y)*skin.height/height;
  if(v<0||v>skin.height)return false;
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
   const a=points[j],b=points[i];
   if((a.y>v)!==(b.y>v)&&u<a.x+(v-a.y)*(b.x-a.x)/(b.y-a.y))hit=!hit;
  }
  return hit;
 }
 if(inside(cursor.x,cursor.y))return true;
 // A deliberate release in a transparent corner takes precedence over the
 // usual forgiving centre hit for a pet held outside the clock.
 if(cursor.x>=x&&cursor.x<=x+width&&cursor.y>=y&&cursor.y<=y+height)return false;
 return inside(body.x+body.size/2,body.y+body.size/2);
}
module.exports={inArea,rebase,placement,project,finitePoint,overClock};
