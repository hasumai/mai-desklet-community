const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
export function cleanViewport(v){return{zoom:clamp(Number.isFinite(v?.zoom)?v.zoom:1,.1,20),x:clamp(Number.isFinite(v?.x)?v.x:0,-50,50),y:clamp(Number.isFinite(v?.y)?v.y:0,-50,50)};}
export function clampPan(value,imageWidth,imageHeight,width,height){const v=cleanViewport(value),mx=Math.max(0,(imageWidth*v.zoom-width)/2/width),my=Math.max(0,(imageHeight*v.zoom-height)/2/height);return{...v,x:clamp(v.x,-mx,mx),y:clamp(v.y,-my,my)};}
export function wheelViewport(current,event,width,height){
 const v=cleanViewport(current),unit=event.deltaMode===1?16:event.deltaMode===2?height:1,d=clamp((event.deltaY||event.deltaX||0)*unit,-500,500);
 if(event.ctrlKey)return cleanViewport({...v,x:v.x-d/Math.max(1,width)});
 if(event.shiftKey)return cleanViewport({...v,y:v.y-d/Math.max(1,height)});
 const zoom=clamp(v.zoom*Math.exp(-d*.0015),.1,20),ratio=zoom/v.zoom,x=event.clientX/Math.max(1,width)-.5,y=event.clientY/Math.max(1,height)-.5;
 return cleanViewport({zoom,x:x-(x-v.x)*ratio,y:y-(y-v.y)*ratio});
}
