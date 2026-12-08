'use strict';
const edges=['top','right','bottom','left'];
function edgeMask(selected){
 if(!Array.isArray(selected))return 15;
 return edges.reduce((mask,edge,i)=>selected.includes(edge)?mask|(1<<i):mask,0)||15;
}
// Each continuous stretch has one interval. A stretch across the top-left
// corner continues above one full perimeter, so a step there never jumps.
function patrolPlan(area,size,mask){
 const lengths=[area.width,area.height,area.width,area.height];
 const perimeter=2*(area.width+area.height);
 const ranges=[];
 if(mask!==15){
  let offset=0;
  for(let i=0;i<4;i++){
   if((mask&(1<<i))&&!(mask&(1<<((i+3)%4)))){
    let length=0;
    for(let j=i;mask&(1<<(j%4));j++)length+=lengths[j%4];
    const margin=Math.min(size/2,length/2);
    ranges.push([offset+margin,offset+length-margin]);
   }
   offset+=lengths[i];
  }
 }
 return {perimeter,ranges};
}
function locate(plan,distance){
 const {perimeter,ranges}=plan;
 const d=((distance%perimeter)+perimeter)%perimeter;
 for(let i=0;i<ranges.length;i++){
  const [lo,hi]=ranges[i],at=d<lo?d+perimeter:d;
  if(at>=lo&&at<=hi)return {i,at};
 }
 return null;
}
function startPatrol(plan,distance,previous){
 const {ranges,perimeter}=plan;
 if(!ranges.length)return {i:null,at:distance};
 const current=locate(plan,distance);
 if(current&&(ranges.length===1||previous===null||current.i!==previous))return current;
 let i=0;
 if(previous!==null)i=(previous+1)%ranges.length;
 else{
  // Depart on the closest permitted stretch if the previous dock is excluded.
  const d=((distance%perimeter)+perimeter)%perimeter;
  const toRange=([lo,hi])=>Math.min(...[-perimeter,0,perimeter].map(k=>Math.max(lo-(d+k),d+k-hi,0)));
  for(let j=1;j<ranges.length;j++)if(toRange(ranges[j])<toRange(ranges[i]))i=j;
 }
 const [lo,hi]=ranges[i];
 return {i,at:(lo+hi)/2};
}
function advancePatrol(plan,distance,step){
 if(!plan.ranges.length)return {at:distance+step,turn:false};
 const current=locate(plan,distance);
 // A user may intentionally place the pet on any edge. It rests there until
 // another departure instead of walking across a disabled edge to rejoin.
 if(!current)return {at:distance,turn:false,parked:true};
 const [lo,hi]=plan.ranges[current.i];
 const next=current.at+step,at=Math.max(lo,Math.min(hi,next));
 return {at:distance+(at-current.at),turn:at!==next};
}
module.exports={edgeMask,patrolPlan,locate,startPatrol,advancePatrol};
