// Shares face geometry with the offline action guide. Coordinates are SVG units.
const sleepy=new Set(['探头打盹','睡意点头','打个哈欠','舒服打盹','慢眨眼']);
const surprised=new Set(['惊讶瞪眼','醒眼巡视','醒来抖抖']);
const winks=new Map([['偷偷睁眼','left'],['被摸眨眼','right'],['贴角犹豫','hesitate'],['迟疑回望','hesitate']]);
export function eyeAxisCorrection(angle){
 // Keep the pair upright relative to the desk, while leaning towards the wall.
 return 18*Math.sin(angle*Math.PI/180)-angle;
}
export function boundedGaze(x,y,rx,ry){
 const r=Math.hypot(x/rx,y/ry);
 if(!Number.isFinite(r))return [0,0];
 if(r<=.68)return [x,y];
 const factor=(.68+.32*(1-Math.exp(-((r-.68)/.32))))/r;
 return [x*factor,y*factor];
}
const winkShape=[[0,0],[.33,1],[.46,1],[1,0]];
function closure(t){
 if(t<=0||t>=1)return 0;
 for(let i=1;i<winkShape.length;i++){
  const [x1,y1]=winkShape[i], [x0,y0]=winkShape[i-1];
  if(t<=x1){const u=(t-x0)/(x1-x0);return y0+(y1-y0)*u*u*(3-2*u);}
 }
 return 0;
}
function winkTiming(duration,peak){
 const length=Math.min(146,duration*.60);
 return {length,start:Math.max(0,Math.min(duration-length-26,peak*duration-length*.39))};
}
export function eyeOffsets(score,duration){
 if(!winks.has(score.name))return score.offsets;
 const {length,start}=winkTiming(duration,score.offsets[score.peak]);
 const offsets=new Set(score.offsets);
 const delays=winks.get(score.name)==='hesitate'?[0,26]:[0];
 for(const delay of delays)for(const [t] of winkShape)offsets.add(Math.max(0,Math.min(1,(start+delay+t*length)/duration)));
 return [...offsets].sort((a,b)=>a-b);
}
export function eyePose(name,height,progress,duration,{held=false,strength=1,peak=.5}={}){
 const wink=winks.get(name),isSleepy=sleepy.has(name),surprise=surprised.has(name);
 const anchor=isSleepy?.22:surprise?.78:.5;
 const shape=(eyeh,eyew=1)=>[1+(eyew-1)*strength,Math.max(held?.58:.09,1+(eyeh-1)*strength)];
 if(wink){
  const {length,start}=winkTiming(duration,peak);
  const blink=delay=>closure((progress*duration-start-delay)/length);
  if(wink==='hesitate')return {anchor,left:shape(1-.43*blink(0)),right:shape(1-.56*blink(26))};
  return {anchor,left:shape(wink==='left'?1-.89*blink(0):1),right:shape(wink==='right'?1-.89*blink(0):1)};
 }
 const width=isSleepy?1+.20*Math.max(0,1-height):surprise?1-.32*Math.max(0,height-1):1;
 const dimensions=shape(height,width);
 return {anchor,left:dimensions,right:dimensions};
}

