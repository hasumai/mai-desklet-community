window.selectionResult=new Promise(resolve=>{
 const box=document.querySelector('i');let origin;
 function rect(e){const x=Math.max(0,Math.min(innerWidth,e.clientX)),y=Math.max(0,Math.min(innerHeight,e.clientY));
  return {x:Math.min(origin.x,x),y:Math.min(origin.y,y),width:Math.abs(origin.x-x),height:Math.abs(origin.y-y)};}
 window.addEventListener('pointerdown',e=>{if(e.button!==0)return;origin={x:e.clientX,y:e.clientY,id:e.pointerId};document.body.setPointerCapture(e.pointerId);});
 window.addEventListener('pointermove',e=>{if(!origin||origin.id!==e.pointerId)return;const r=rect(e);box.hidden=false;
  Object.assign(box.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px'});});
 window.addEventListener('pointerup',e=>{if(!origin||origin.id!==e.pointerId)return;const r=rect(e);origin=null;box.hidden=true;
  if(r.width>=6&&r.height>=6)resolve({x:r.x/innerWidth,y:r.y/innerHeight,width:r.width/innerWidth,height:r.height/innerHeight});});
 window.addEventListener('keydown',e=>{if(e.key==='Escape')resolve(null);});
 window.addEventListener('blur',()=>resolve(null));window.addEventListener('pointercancel',()=>resolve(null));
});
