'use strict';

function usableArea(area){
  return area && [area.x,area.y,area.width,area.height].every(Number.isFinite) && area.width>=64 && area.height>=64;
}

function geometry(display){
  if(!display)return '';
  const rect=a=>a && [a.x,a.y,a.width,a.height];
  return JSON.stringify([display.id,rect(display.workArea),rect(display.bounds),display.scaleFactor,display.rotation]);
}

function displayDescriptions(displays){
  const frame=d=>d.bounds||d.workArea;
  const arranged=[...displays].sort((a,b)=>frame(a).x-frame(b).x||frame(a).y-frame(b).y||a.id-b.id);
  const counts=new Map(), names=new Map();
  for(const d of arranged){
    const key=(d.label||'').trim().toLowerCase();
    counts.set(key,(counts.get(key)||0)+1);
  }
  for(const [index,d] of arranged.entries()){
    const label=(d.label||'').trim(),number=index+1;
    const base=label||'显示器 '+number,scale=d.scaleFactor;
    const size=d.size||d.bounds;
    let resolution='';
    if(size?.width>0&&size?.height>0&&scale>0){
      const width=size.width*scale,height=size.height*scale;
      resolution=(Number.isInteger(width)&&Number.isInteger(height)?'':'约 ')+Math.round(width)+' × '+Math.round(height);
    }
    const repeated=label&&counts.get(label.toLowerCase())>1;
    const name=repeated?base+' · 排列 '+number:base;
    const full=[name,resolution].filter(Boolean).join(' · ');
    names.set(d.id,{menu:repeated?full:name,full});
  }
  return names;
}

function displayTopology(){
  let displays=[],active=null,primary=null,dragId=null,menuKey='',names=new Map();
  function resolve(preferred,busy=false){
    const current=displays.find(d=>d.id===active?.id);
    const desired=displays.find(d=>d.id===(dragId??preferred))||primary;
    active=busy && current ? current : desired;
  }
  function refresh(list,primaryId,preferred,busy=false){
    const before=geometry(active),oldMenu=menuKey,oldName=names.get(active?.id)?.full;
    const lastById=new Map(displays.map(d=>[d.id,d]));
    const valid=[],seen=new Set();
    // Windows may briefly enumerate both mirrored outputs with the same desktop bounds.
    const ordered=[...list].sort((a,b)=>Number(b.id===primaryId)-Number(a.id===primaryId));
    for(const d of ordered){
      const key=d.bounds&&[d.bounds.x,d.bounds.y,d.bounds.width,d.bounds.height].join('/');
      if(key&&seen.has(key))continue;
      if(key&&usableArea(d.workArea))seen.add(key);
      if(usableArea(d.workArea)){
        valid.push({...d,workArea:{...d.workArea},bounds:d.bounds&&{...d.bounds}});
      }else if(lastById.has(d.id)){
        valid.push({...lastById.get(d.id),label:d.label});
      }
    }
    // A remote session may briefly report no usable monitor at all.
    if(!valid.length)return {layout:false,menu:false};
    displays=valid;names=displayDescriptions(valid);
    primary=displays.find(d=>d.id===primaryId)||displays[0];
    if(!displays.some(d=>d.id===dragId))dragId=null;
    resolve(preferred,busy);
    menuKey=JSON.stringify([primary.id,displays.map(d=>[d.id,names.get(d.id).menu])]);
    return {layout:before!==geometry(active)||oldName!==names.get(active?.id)?.full,menu:oldMenu!==menuKey};
  }
  return {refresh,resolve,description:id=>names.get(id),current:()=>active,displays:()=>displays,primaryId:()=>primary?.id,
    choose(){dragId=null;},
    useForDrag(id){
      const display=displays.find(d=>d.id===id);
      if(!display)return false;
      dragId=id;active=display;return true;
    }};
}

// Preserve the pet's inset from its contact wall; only its along-wall coordinate scales.
function reprojectAnchor(point,from,to,edge){
  if(!point||!from||!to)return point;
  const axis=(v,a,b,axis,length,low,high)=>{
    const offset=v-a[axis];
    let next=offset/a[length]*b[length];
    if(low)next=offset;
    if(high)next=b[length]-(a[length]-offset);
    return b[axis]+Math.max(0,Math.min(b[length],next));
  };
  const corner=point.corner ? (point.y<from.y+from.height/2?'top':'bottom')+'-'+(point.x<from.x+from.width/2?'left':'right') : '';
  return {...point,x:axis(point.x,from,to,'x','width',edge==='left'||corner.includes('left'),edge==='right'||corner.includes('right')),
    y:axis(point.y,from,to,'y','height',edge==='top'||corner.includes('top'),edge==='bottom'||corner.includes('bottom'))};
}

module.exports={displayTopology,reprojectAnchor};
