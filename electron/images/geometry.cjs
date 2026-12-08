'use strict';
function cropRect(rect, size, minimum=2) {
  if (!rect || !['x','y','width','height'].every(k => Number.isFinite(rect[k])) || rect.x < 0 || rect.y < 0 || rect.width <= 0 || rect.height <= 0 || rect.x + rect.width > 1.001 || rect.y + rect.height > 1.001) throw Error('截图区域无效');
  const x=Math.floor(rect.x*size.width+1e-7),y=Math.floor(rect.y*size.height+1e-7),right=Math.min(size.width,Math.ceil((rect.x+rect.width)*size.width-1e-7)),bottom=Math.min(size.height,Math.ceil((rect.y+rect.height)*size.height-1e-7));
  if(right-x<minimum||bottom-y<minimum)throw Error('请框选更大的区域');
  return {x,y,width:right-x,height:bottom-y};
}
function fitBounds(bounds, area) {
  const width=Math.round(Math.min(area.width,Math.max(32,Number.isFinite(bounds?.width)?bounds.width:360)));
  const height=Math.round(Math.min(area.height,Math.max(24,Number.isFinite(bounds?.height)?bounds.height:260)));
  const x=Number.isFinite(bounds?.x)?bounds.x:area.x+(area.width-width)/2,y=Number.isFinite(bounds?.y)?bounds.y:area.y+(area.height-height)/2;
  return {width,height,x:Math.round(Math.min(area.x+area.width-width,Math.max(area.x,x))),y:Math.round(Math.min(area.y+area.height-height,Math.max(area.y,y)))};
}
function frameImage(bounds,size,fit,viewport,area){
  const zoom=Math.max(viewport.zoom,Math.min(20,Math.max(33/(size.width*fit),25/(size.height*fit))));
  const iw=size.width*fit*zoom,ih=size.height*fit*zoom,width=Math.min(bounds.width,Math.max(32,Math.floor(iw))),height=Math.min(bounds.height,Math.max(24,Math.floor(ih)));
  const shrinkX=width<bounds.width,shrinkY=height<bounds.height;
  const next=fitBounds({...bounds,width,height,x:bounds.x+(shrinkX?(bounds.width-width)/2+viewport.x*bounds.width:0),y:bounds.y+(shrinkY?(bounds.height-height)/2+viewport.y*bounds.height:0)},area);
  return{bounds:next,viewport:boundViewport({...viewport,zoom,x:shrinkX?0:viewport.x,y:shrinkY?0:viewport.y},size,fit,next)};
}
function boundViewport(viewport,size,fit,bounds){
  // Native fractional-DPI rounding can add a pixel to the requested content bounds.
  const zoom=Math.min(20,Math.max(viewport.zoom,bounds.width/(size.width*fit),bounds.height/(size.height*fit))),maxX=Math.max(0,(size.width*fit*zoom-bounds.width)/2/bounds.width),maxY=Math.max(0,(size.height*fit*zoom-bounds.height)/2/bounds.height);
  return{zoom,x:Math.max(-maxX,Math.min(maxX,viewport.x)),y:Math.max(-maxY,Math.min(maxY,viewport.y))};
}
module.exports={cropRect,fitBounds,frameImage,boundViewport};
