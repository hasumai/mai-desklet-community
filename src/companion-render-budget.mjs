// Bounded per-document geometry. Sampling uses local SVG units only.
export function geometryCache(capacity=8){
 const entries=new Map();
 return {get(key,build){
  if(entries.has(key)){const value=entries.get(key);entries.delete(key);entries.set(key,value);return value;}
  const value=build();entries.set(key,value);
  if(entries.size>capacity)entries.delete(entries.keys().next().value);
  return value;
 },clear(){entries.clear();},get size(){return entries.size;}};
}

// Keep corners and shoulders while spending fewer vertices on straight runs.
// The squared deviation from the proposed chord is measured on the original curve.
export function contourSamples(path,count){
 const length=path.getTotalLength();if(!length)return [];
 const fine=4*count,points=Array.from({length:fine},(_,i)=>{const p=path.getPointAtLength(length*i/fine);return {x:p.x,y:p.y};});
 const selected=new Set(),segments=[];
 function add(left,right){
  selected.add(left);if(right-left<=1)return;
  const a=points[left],b=points[right%fine],dx=b.x-a.x,dy=b.y-a.y,span=dx*dx+dy*dy;
  let error=-1,pick=0;
  for(let i=left+1;i<right;i++){
   const p=points[i],u=span?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/span)):0;
   const e=(p.x-a.x-dx*u)**2+(p.y-a.y-dy*u)**2;
   if(e>error){error=e;pick=i;}
  }
  if(error<1e-8)pick=(left+right)>>1;
  segments.push({left,right,pick,error,span:right-left});
 }
 for(let i=0;i<4;i++)add(i*count,(i+1)*count);
 while(selected.size<count&&segments.length){
  segments.sort((a,b)=>a.error-b.error||a.span-b.span);
  const {left,right,pick}=segments.pop();add(left,pick);add(pick,right);
 }
 return [...selected].sort((a,b)=>a-b).map(i=>points[i]);
}

// Both renderers receive the same sequence and target time in epoch-relative milliseconds.
export function pairedFrame(win,apply){
 let latest=0,pending=null,frame=0;
 const epoch=()=>win.performance.timeOrigin+win.performance.now();
 function draw(){
  frame=0;
  if(!pending)return;
  if(epoch()<pending.presentAt-.5){frame=win.requestAnimationFrame(draw);return;}
  const value=pending;pending=null;apply(value);
 }
 return {submit(value){
  if(!Number.isSafeInteger(value?.commit)){apply(value);return;}
  if(value.commit<=latest)return;
  latest=value.commit;pending=value;
  if(!frame)frame=win.requestAnimationFrame(draw);
 },clear(){pending=null;win.cancelAnimationFrame(frame);frame=0;}};
}

export function frameBudget(hz=60){
 const period=1000/Math.min(500,Math.max(24,hz||60));let pressure=0,quality=0,good=0;
 return {sample(elapsed){
  if(elapsed>period*1.45){good=0;if(++pressure>=2){quality=Math.min(3,quality+1);pressure=0;}}
  else{pressure=0;if(++good>=8){quality=Math.max(0,quality-1);good=0;}}
  return quality;
 },get level(){return quality;}};
}
