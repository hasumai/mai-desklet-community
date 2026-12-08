import {shellGeometry,displacedPoint,shellPath} from './shell-outline.mjs';

export function clockSkin(width,height,contact=0){
 const unit=height/56;
 const shell=shellGeometry(width,height,24*unit,14*unit);
 return sampleBoundary(shell,unit,contact,shell.closest(contact<0?0:width,height*.48).s);
}

function sampleBoundary(shell,unit,contact,center){
 const depth=Math.abs(contact)*.75*unit;
 // Include the endpoints of every straight and curved segment, especially the horns.
 return shell.segments.flatMap(segment=>{
  const count=Math.max(2,Math.ceil(segment.length/(2*unit)));
  return Array.from({length:count},(_,i)=>{
   const s=segment.start+segment.length*i/count;
   return depth?displacedPoint(shell,s,center,depth,33*unit):shell.at(s);
  });
 });
}

// The compact clock has a fixed material space. Screen origin and DPI only
// transform its points; neither requires rebuilding the contact silhouette.
const clock = shellGeometry(132,56,24,14);
const contacts = new Map();
export function compactClockSkin(amount=0){
 const contact=Number.isInteger(amount)?Math.max(-16,Math.min(16,amount)):0;
 if(!contacts.has(contact)){
  const center=clock.closest(contact<0?0:clock.width,clock.height*.48).s;
  const points=sampleBoundary(clock,1,contact,center).map(({x,y})=>({x,y}));
  const path=shellPath(clock,center,Math.abs(contact)*.75,33);
  contacts.set(contact,{width:clock.width,height:clock.height,contact,center,path,points});
 }
 return contacts.get(contact);
}
