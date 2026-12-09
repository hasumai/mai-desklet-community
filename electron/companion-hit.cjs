// Native rectangles use integer DIPs. Resolve the two padded endpoints once;
// the SVG and the input region both use this exact local origin.
function bodyFrame(x,y,size,pad){
 const left=Math.round(x),top=Math.round(y);
 const px=Math.round(pad?.[0]||0),py=Math.round(pad?.[1]||0);
 const bounds={x:left+Math.min(0,px),y:top+Math.min(0,py),width:size+Math.abs(px),height:size+Math.abs(py)};
 const dx=left-bounds.x,dy=top-bounds.y;
 return {bounds,dx,dy,viewBox:[-dx,-dy,bounds.width,bounds.height].map(v=>v*64/size).join(' ')};
}
// A horizontal cross-section of the same sampled Beziers used for the cheek
// highlight. The contact edge can turn a right angle at a screen corner.
function regionRows(outline,size,padding){
 const scaled=outline.map(([x,y])=>[x*size/64,y*size/64]);
 const rows=Array.from({length:size},()=>[]);
 for(let y=0;y<size;y++){
  const scan=y+.5,crossings=[];
  for(let i=0;i<scaled.length;i++){
   const [x1,y1]=scaled[i],[x2,y2]=scaled[(i+1)%scaled.length];
   if((y1>scan)!==(y2>scan))crossings.push(x1+(scan-y1)*(x2-x1)/(y2-y1));
  }
  crossings.sort((a,b)=>a-b);
  for(let i=0;i+1<crossings.length;i+=2)rows[y].push([crossings[i],crossings[i+1]]);
 }
 const rectangles=[];
 let previous=new Map();
 for(let y=0;y<size;y++){
  const spans=[];
  for(let j=Math.max(0,y-padding);j<=Math.min(size-1,y+padding);j++){
   const extension=Math.sqrt(padding*padding-(y-j)*(y-j));
   for(const [a,b] of rows[j])spans.push([Math.max(0,Math.floor(a-extension)),Math.min(size,Math.ceil(b+extension))]);
  }
  spans.sort((a,b)=>a[0]-b[0]);
  const merged=[];
  for(const [left,right] of spans){
   if(right<=left)continue;
   const last=merged.at(-1);
   if(last&&left<=last[1])last[1]=Math.max(right,last[1]);
   else merged.push([left,right]);
  }
  const current=new Map();
  for(const [left,right] of merged){
   const key=left*size+right;
   let rect=previous.get(key);
   if(rect)rect.height++;
   else{rect={x:left,y,width:right-left,height:1};rectangles.push(rect);}
   current.set(key,rect);
  }
  previous=current;
 }
 return rectangles;
}

// Chromium sends a mouse click after some touch gestures, so select precise
// mode on real mouse travel, not the tap's compatibility click.
function inputMode(type){
 if(type==='touchStart')return true;
 if(type==='mouseMove'||type==='mouseEnter')return false;
}

function companionHitRegion(win,initialTouch=false){
 let signature='',lastOutline,extent=0,touch=initialTouch,geometry='';
 let previous=null,extended=false,cut=0,lastFrame,lastBadge,previousOrigin;
 function update(outline,size,hot=0,frame,badge=null){
  if(!win.setShape||!outline?.length||!(size>0))return;
  const changedInset=(frame?.dx||0)!==(lastFrame?.dx||0)||(frame?.dy||0)!==(lastFrame?.dy||0);
  lastOutline=outline;lastFrame=frame;lastBadge=badge;
  const origin=frame?{x:frame.bounds.x+frame.dx,y:frame.bounds.y+frame.dy}:{x:0,y:0};
  const shifted=previousOrigin&&(origin.x!==previousOrigin.x||origin.y!==previousOrigin.y);
  if(cut!==hot||extent!==size){previous=null;extended=false;geometry='';}
  cut=hot;extent=size;
  const pad=touch?Math.max(1,Math.min(6,Math.round(size*.115))):0;
  const badgeRect=badge&&{x:Math.floor((badge[0]-12)*size/64),y:Math.floor((badge[1]-12)*size/64),
   width:Math.ceil((badge[0]+12)*size/64)-Math.floor((badge[0]-12)*size/64),
   height:Math.ceil((badge[1]+12)*size/64)-Math.floor((badge[1]-12)*size/64)};
  const key=(badgeRect?Object.values(badgeRect).join(','):'')+' '+size+' '+pad+' '+outline.map(([x,y])=>
   Math.round(x*size/64)+','+Math.round(y*size/64)).join(' ');
  if(key===geometry&&!extended&&!shifted&&!changedInset)return;
  const current=key===geometry?previous:regionRows(outline,size,pad);
  if(!current?.length)return;
  if(key!==geometry&&badgeRect)current.push(badgeRect);
  // The renderer interpolates between the previous and latest native samples.
  // Cover both until the intermediate frame has finished, including at corners.
  extended=Boolean(previous&&(key!==geometry||shifted));
  let rects=extended?[...previous.map(r=>({...r,x:r.x+previousOrigin.x-origin.x,y:r.y+previousOrigin.y-origin.y})),...current]:current;
  previous=current;previousOrigin=origin;
  geometry=key;
  if(cut||extended||frame?.dx||frame?.dy){
   const inset=2;
   rects=rects.map(r=>{
    const x=Math.max(r.x,cut&1?inset:0),y=Math.max(r.y,cut&2?inset:0);
    return {x:x+(frame?.dx||0),y:y+(frame?.dy||0),width:Math.min(r.x+r.width,size-(cut&4?inset:0))-x,
     height:Math.min(r.y+r.height,size-(cut&8?inset:0))-y};
   }).filter(r=>r.width>0&&r.height>0);
  }
  const next=JSON.stringify(rects);
  if(next!==signature){win.setShape(rects);signature=next;}
 }
 function mode(value){
  if(value===undefined||touch===value)return;
  touch=value;previous=null;extended=false;geometry='';
  if(lastOutline)update(lastOutline,extent,cut,lastFrame,lastBadge);
 }
 win.webContents.on('input-event',(_e,input)=>mode(inputMode(input.type)));
 return {update,mode,release(){
  lastOutline=previous=null;extended=false;geometry='';
  if(signature){win.setShape([]);signature='';}
 }};
}
module.exports={regionRows,companionHitRegion,inputMode,bodyFrame};
