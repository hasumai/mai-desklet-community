'use strict';
const {routePoint,contactFaceAngle}=require('../src/companion-frames.mjs');
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const dockEdges=['top','right','bottom','left'];
function dockEdge(angle,previous){
 const degrees=((angle||0)%360+360)%360,index=dockEdges.indexOf(previous);
 if(index>=0&&Math.abs((degrees-index*90+540)%360-180)<=51)return previous;
 return dockEdges[Math.round(degrees/90)%4];
}
function anchorLayout(layout,area,p,previousEdge){
 if(!p)return layout;
 const b=layout.bounds,edge=dockEdge(p.angle,previousEdge??p.edge);
 layout.dockEdge=edge;
 if(edge==='left'||edge==='right'){
  const scale=layout.scale||1,sideFringe=Math.ceil(18*scale);
  b.height=Math.min(area.height,b.height+sideFringe);
  if(layout.dashboardSize)layout.dashboardSize.height=Math.max(1,b.height-14*scale-sideFringe);
 }
 const corner=p.corner?(p.y<area.y+area.height/2?'top':'bottom')+'-'+(p.x<area.x+area.width/2?'left':'right'):null;
 b.x=Math.round(clamp(p.x-b.width/2,area.x,area.x+area.width-b.width));
 b.y=Math.round(clamp(p.y-b.height/2,area.y,area.y+area.height-b.height));
 if(edge==='left'||corner?.endsWith('left'))b.x=area.x;
 if(edge==='right'||corner?.endsWith('right'))b.x=area.x+area.width-b.width;
 if((edge==='top'&&Number.isFinite(p.angle))||corner?.startsWith('top'))b.y=area.y;
 if(edge==='bottom'||corner?.startsWith('bottom'))b.y=area.y+area.height-b.height;
 layout.dockPoint={x:p.x-b.x,y:p.y-b.y,width:b.width,height:b.height,...(corner?{corner}:{})};
 return layout;
}
function closestDistance(area,size,point,side){
 const w=area.width,h=area.height;
 const x=clamp(point.x-area.x,0,w-size),y=clamp(point.y-area.y,0,h-size);
 const gaps=[y,w-size-x,h-size-y,x];
 side??=gaps.indexOf(Math.min(...gaps));
 // Along a wall several contact points share the same clamped window position.
 // Blend the last three pixels into the exact vertex so both feet meet real walls.
 function along(start,length){
  const half=size/2,range=length-size;
  if(range<=0)return length/2;
  const inset=Math.min(start,range-start),band=Math.min(3,range/2);
  const contact=inset<band?(half+band)*inset/band:half+inset;
  return start<=range/2?contact:length-contact;
 }
 if(side===0)return along(x,w);
 if(side===1)return w+along(y,h);
 if(side===2)return w+h+along(w-size-x,w);
 return 2*w+h+along(h-size-y,h);
}
// For diagonal approaches project toward the corner along both axes. At a tie
// both candidate walls share the same vertex, so their contact frames agree.
function projectContact(area,size,pos){
 const left=pos.x-area.x,top=pos.y-area.y;
 const right=area.width-size-left,bottom=area.height-size-top;
 const gap=Math.max(0,Math.min(left,top,right,bottom)),reach=size*.65;
 if(gap>=reach)return null;
 const t=1-gap/reach,weight=t*t*(3-2*t);
 const projected={x:pos.x+(left<right?-1:1)*gap,y:pos.y+(top<bottom?-1:1)*gap};
 const distance=closestDistance(area,size,projected);
 return {weight,distance};
}
function carryContact(area,size,pos){
 const contact=projectContact(area,size,pos);
 return contact&&{...contact,shape:routePoint(area,size,contact.distance).shape};
}
// Select once for both the eyes and the drop. A few units of hysteresis let a
// held cheek keep its intended wall when the hand trembles on a diagonal.
function carryTarget(area,size,point,previousSide){
 const x=point.x-area.x,y=point.y-area.y;
 const gaps=[y,area.width-size-x,area.height-size-y,x];
 const nearest=Math.min(...gaps),natural=gaps.indexOf(nearest);
 const keep=nearest>0&&gaps[previousSide]<=nearest+size*.10;
 const side=keep?previousSide:natural;
 const contact=side===natural?projectContact(area,size,point):null;
 const distance=contact?.distance??closestDistance(area,size,point,side);
 const radians=(contact?contactFaceAngle(area,size,distance):side*90)*Math.PI/180;
 return {side,distance,gaze:[Math.sin(radians),-Math.cos(radians)]};
}
module.exports={routePoint,anchorLayout,closestDistance,carryContact,carryTarget};
