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
 const skin=rect.skin||compactClockSkin(contact),points=skin.points;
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
// Distance to the painted edge in DIP, including the horns outside the clock box.
function clockEdgeDistance(rect,cursor){
 if(!rect)return Infinity;
 const skin=rect.skin||compactClockSkin(0),points=skin.points;
 let best=Infinity;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[j],b=points[i],ax=rect.x+a.x*rect.width/skin.width,ay=rect.y+a.y*rect.height/skin.height;
  const dx=(b.x-a.x)*rect.width/skin.width,dy=(b.y-a.y)*rect.height/skin.height;
  const t=Math.max(0,Math.min(1,((cursor.x-ax)*dx+(cursor.y-ay)*dy)/(dx*dx+dy*dy||1)));
  best=Math.min(best,(cursor.x-ax-t*dx)**2+(cursor.y-ay-t*dy)**2);
 }
 return Math.sqrt(best);
}
// Find the first outside-to-inside crossing. The screen-space normal distinguishes
// a deliberate insertion from a shallow brush even on a curved shoulder.
function clockEntry(rect,from,to,contact=0){
 if(!rect||!from||!to)return null;
 const skin=rect.skin||compactClockSkin(contact),points=skin.points;
 const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
 if(length<.25)return null;
 let earliest=Infinity,entry=null;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[j],b=points[i],ax=rect.x+a.x*rect.width/skin.width,ay=rect.y+a.y*rect.height/skin.height;
  const ex=(b.x-a.x)*rect.width/skin.width,ey=(b.y-a.y)*rect.height/skin.height;
  const cross=ex*dy-ey*dx;
  if(cross<=1e-8)continue;
  const u=((from.x-ax)*dy-(from.y-ay)*dx)/cross;
  const t=((from.x-ax)*ey-(from.y-ay)*ex)/cross;
  if(u<0||u>1||t<0||t>1||t>=earliest)continue;
  earliest=t;
  const normal=Math.hypot(ex,ey);
  entry={side:Math.abs(ey)>Math.abs(ex)?(ey<0?'left':'right'):(ex>0?'top':'bottom'),
   inward:cross/(normal*length),nx:-ey/normal,ny:ex/normal,x:from.x+dx*t,y:from.y+dy*t};
 }
 return entry;
}

// The renderer reports a sampled visible path in viewport coordinates. Pair it
// with the native layout that produced that viewport, including on negative-origin screens.
function clockDropLayout(){
 let sequence=0,key='',bounds=null,local=null;
 function layout(next,enabled,generation){
  const id=enabled?[generation,next.x,next.y,next.width,next.height].join('/'):'';
  if(id!==key){sequence++;key=id;local=null;}
  bounds=enabled?{...next}:null;
  return enabled?sequence:null;
 }
 function report(version,frame){
  if(!bounds||version!==sequence||!frame)return false;
  const {left,top,width,height,viewportWidth,viewportHeight,points}=frame;
  if(![left,top,width,height,viewportWidth,viewportHeight].every(Number.isFinite)||
   viewportWidth<=0||viewportHeight<=0||width<=0||height<=0||
   Math.abs(viewportWidth-bounds.width)>1||Math.abs(viewportHeight-bounds.height)>1||
   left+width<=0||top+height<=0||left>=viewportWidth||top>=viewportHeight||
   width>viewportWidth*2||height>viewportHeight*2||points?.length!==96||
   !Array.isArray(points)||!points.every(p=>finitePoint(p)&&Math.abs(p.x)<=2&&Math.abs(p.y)<=2))return false;
  const sx=bounds.width/viewportWidth,sy=bounds.height/viewportHeight;
  local={x:left*sx,y:top*sy,width:width*sx,height:height*sy,revision:sequence,skin:{width:1,height:1,points}};
  return true;
 }
 function target(current=bounds){
  if(!local||!current||current.width!==bounds.width||current.height!==bounds.height)return null;
  return {...local,x:current.x+local.x,y:current.y+local.y};
 }
 return {layout,report,target};
}
module.exports={inArea,rebase,placement,project,finitePoint,overClock,clockDropLayout,clockEntry,clockEdgeDistance};
