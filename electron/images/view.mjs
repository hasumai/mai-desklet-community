import { uiText } from '../../src/locale.mjs';
import {cleanViewport,wheelViewport,clampPan} from './viewport.mjs';
const $=id=>document.getElementById(id),api=window.pictureNote,area=$('image-area');let view=null,drag=null,busy=false,timer,saveTimer,frame,space=false,viewport=cleanViewport();
let imageWidth=0,imageHeight=0;
let revision=0,viewportFrame,panArmed=false,lastTap=null;
function message(text){$('feedback').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('feedback').textContent='',2500);}
function paint(){if(view?.kind==='capture')return;const v=clampPan(viewport,imageWidth,imageHeight,innerWidth,innerHeight);$('picture').style.transform=`translate(${v.x*innerWidth-imageWidth/2}px, ${v.y*innerHeight-imageHeight/2}px) scale(${v.zoom})`;}
function acceptGeometry(value,version){if(value?.viewport&&version===revision){viewport=cleanViewport(value.viewport);paint();}}
function persist(){clearTimeout(saveTimer);cancelAnimationFrame(viewportFrame);viewportFrame=null;if(view?.kind==='note'){const version=revision;void api.action('viewport',viewport).then(value=>acceptGeometry(value,version)).catch(()=>message(uiText('图片位置未能保存')));}}
function saveSoon(){if(!viewportFrame)viewportFrame=requestAnimationFrame(()=>{viewportFrame=null;persist();});}
function render(value){
 if(!value||typeof value!=='object')return;
 if(value.copyVisible||value.attachVisible){
   const rect=$('picture').getBoundingClientRect();
   if(rect.width<=0||rect.height<=0)return;
   const x=Math.max(0,-rect.left/rect.width),y=Math.max(0,-rect.top/rect.height);
   const right=Math.min(1,(innerWidth-rect.left)/rect.width),bottom=Math.min(1,(innerHeight-rect.top)/rect.height);
   void api.action(value.attachVisible?'attach-visible':'copy-visible',{x,y,width:right-x,height:bottom-y}).then(render).catch(()=>message(uiText('复制未完成，请重试')));
   return;
 }
 if(value.markOptions){setMarkOptions(value.markOptions);return;}if(value.tool){startMark(value);return;}if(value.message){message(value.message);return;}
 const first=!view;view=value;document.documentElement.dataset.theme=value.theme||'classic';document.body.classList.toggle('capture',value.kind==='capture');
 if($('picture').getAttribute('src')!==value.image)$('picture').src=value.image;document.title=value.title||uiText('框选截图');$('capture-hint').hidden=value.kind!=='capture';
 if(first||value.resetView){
   clearTimeout(saveTimer);cancelAnimationFrame(viewportFrame);viewportFrame=null;revision++;viewport=cleanViewport(value.viewport);
   if(value.kind==='note'){const size=value.imageSize||{width:innerWidth,height:innerHeight},fit=value.fitScale||Math.min(innerWidth/size.width,innerHeight/size.height);imageWidth=size.width*fit;imageHeight=size.height*fit;Object.assign($('picture').style,{inset:'auto',left:'50%',top:'50%',width:imageWidth+'px',height:imageHeight+'px'});}
   paint();if(value.initialTool)startMark({tool:value.initialTool});
 }
}
async function action(name,payload){if(busy)return;busy=true;try{render(await api.action(name,payload));}catch{message(uiText('操作未完成，请重试'));}finally{busy=false;}}
function nativeAction(name,payload){const version=revision;return api.action(name,payload).then(value=>acceptGeometry(value,version)).catch(()=>{message(uiText('窗口未能移动，请重试'));});}
function finish(cancel=false){
 if(!drag)return;const previous=drag;drag=null;area.classList.remove('dragging');cancelAnimationFrame(frame);frame=null;
 if(previous.kind==='native')void nativeAction(cancel?'gesture-cancel':'gesture-end');
 else if(previous.kind==='pan'){panArmed=!cancel&&!previous.moved;if(cancel){viewport=previous.viewport;revision++;paint();}persist();}
 if(previous.target?.hasPointerCapture?.(previous.id))previous.target.releasePointerCapture(previous.id);
}
document.addEventListener('keydown',e=>{
 if(view?.kind==='capture'&&adjustSelection(e))return;
 if(view?.kind==='note'&&e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='z'){e.preventDefault();if(!e.repeat&&!stroke&&!busy&&!drag&&view.canUndo)void action('undo-mark');return;}
 if(e.key==='Escape'){panArmed=false;lastTap=null;if(view?.kind==='capture')void action('cancel');else finish(true);return;}
 if(e.code==='Space'){space=true;e.preventDefault();}
 if(view?.kind==='note'&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();persist();void action('menu');}
 if(view?.kind==='note'&&e.ctrlKey&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='s'){
  e.preventDefault();
  if(!e.repeat&&!drag&&!tool)void action('save');
 }
 if(view?.kind==='note'&&e.ctrlKey&&e.key.toLowerCase()==='c'){e.preventDefault();void action('copy');}
});
document.addEventListener('keyup',e=>{if(e.code==='Space')space=false;});window.addEventListener('blur',()=>{space=false;if(drag?.kind==='capture')clearSelection();finish();panArmed=false;lastTap=null;});
document.addEventListener('contextmenu',e=>{e.preventDefault();if(view?.kind==='capture')void action('cancel');else{finish();panArmed=false;lastTap=null;persist();void action('menu');}});
const point=e=>({x:Math.max(0,Math.min(innerWidth,e.clientX)),y:Math.max(0,Math.min(innerHeight,e.clientY))});
let fineSelection=null;
function capturePixels(rect){
 const {width,height}=view.imageSize;
 const x=Math.floor(rect.x/innerWidth*width+1e-7),y=Math.floor(rect.y/innerHeight*height+1e-7);
 const right=Math.min(width,Math.ceil((rect.x+rect.width)/innerWidth*width-1e-7));
 const bottom=Math.min(height,Math.ceil((rect.y+rect.height)/innerHeight*height-1e-7));
 return {x,y,width:right-x,height:bottom-y};
}
function showSelection(rect){
 const size=view.imageSize,box=$('selection'),label=$('selection-size');
 const x=rect.x/size.width*innerWidth,y=rect.y/size.height*innerHeight;
 Object.assign(box.style,{left:x+'px',top:y+'px',width:rect.width/size.width*innerWidth+'px',height:rect.height/size.height*innerHeight+'px'});
 box.hidden=false;label.hidden=false;label.textContent=rect.width+' × '+rect.height+' px';
 label.style.left='clamp(0px,'+x+'px,calc(100vw - 16ch))';
 label.style.top=Math.max(0,Math.min(innerHeight-24,y>=24?y-24:y+4))+'px';
}
function clearSelection(){
 fineSelection=null;$('selection').hidden=true;$('selection-size').hidden=true;
 $('capture-hint').hidden=false;$('capture-hint').textContent=uiText('拖动框选 · 松开即置顶 · Shift 精调');
}
function submitSelection(rect){
 const size=view.imageSize;
 void action('select',{x:rect.x/size.width,y:rect.y/size.height,width:rect.width/size.width,height:rect.height/size.height});
}
function adjustSelection(e){
 if(!fineSelection||busy)return false;
 const {key}=e,r=fineSelection,size=view.imageSize;
 if(key==='Enter'){e.preventDefault();submitSelection(r);return true;}
 const dx=Number(key==='ArrowRight')-Number(key==='ArrowLeft'),dy=Number(key==='ArrowDown')-Number(key==='ArrowUp');
 if(!dx&&!dy)return false;
 e.preventDefault();r.x=Math.max(0,Math.min(size.width-r.width,r.x+dx));r.y=Math.max(0,Math.min(size.height-r.height,r.y+dy));showSelection(r);return true;
}

const rectangle=end=>({x:Math.min(drag.x,end.x),y:Math.min(drag.y,end.y),width:Math.abs(end.x-drag.x),height:Math.abs(end.y-drag.y)});
document.addEventListener('pointerdown',e=>{
 if(!view||(busy&&!pendingMarks.length)||drag||e.isPrimary===false||![0,1].includes(e.button))return;e.preventDefault();const p=point(e),edge=e.target.dataset?.edge;
 if(view.kind==='capture'){if(e.button!==0)return;clearSelection();drag={kind:'capture',...p};showSelection(capturePixels({...p,width:0,height:0}));$('capture-hint').hidden=true;}
 else{
   const doublePress=e.detail===2||lastTap&&performance.now()-lastTap.time<500&&Math.hypot(e.screenX-lastTap.x,e.screenY-lastTap.y)<6;
   const pan=!edge&&!e.altKey&&!space&&e.button===0&&(panArmed||doublePress);lastTap=null;panArmed=false;revision++;persist();
   if(pan)drag={kind:'pan',x:e.clientX,y:e.clientY,viewport:{...viewport}};
   else{drag={kind:'native',tap:!edge&&e.button===0&&!e.altKey&&!space};void nativeAction('gesture-start',edge||'move');}
   drag.screenX=e.screenX;drag.screenY=e.screenY;drag.moved=false;area.classList.add('dragging');
 }
 drag.target=e.target;drag.id=e.pointerId;e.target.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove',e=>{
 if(!drag||drag.id!==e.pointerId)return;
 if(drag.kind!=='capture'&&Math.hypot(e.screenX-drag.screenX,e.screenY-drag.screenY)>4)drag.moved=true;
 if(drag.kind==='capture'){showSelection(capturePixels(rectangle(point(e))));}
 else if(drag.kind==='pan'){revision++;viewport=clampPan({...drag.viewport,x:drag.viewport.x+(e.clientX-drag.x)/innerWidth,y:drag.viewport.y+(e.clientY-drag.y)/innerHeight},imageWidth,imageHeight,innerWidth,innerHeight);paint();}
 else if(!frame)frame=requestAnimationFrame(()=>{frame=null;if(drag?.kind==='native')void nativeAction('gesture-update');});
});
document.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return;if(drag.kind!=='capture'){if(drag.kind==='native'&&drag.tap&&!drag.moved)lastTap={time:performance.now(),x:e.screenX,y:e.screenY};finish();return;}const r=rectangle(point(e));finish();
 const pixels=capturePixels(r);
 if(r.width<3||r.height<3||pixels.width<2||pixels.height<2){clearSelection();message(uiText('拖动框选需要的区域'));return;}
 if(e.shiftKey){fineSelection=pixels;showSelection(pixels);$('capture-hint').textContent=uiText('方向键微调 · Enter 贴图 · Esc 取消');$('capture-hint').hidden=false;return;}
 submitSelection(pixels);
});
function cancelPointer(e){
 if(!drag||drag.id!==e.pointerId)return;
 finish(true);
 if(view?.kind==='capture')clearSelection();
}
document.addEventListener('pointercancel',cancelPointer);
document.addEventListener('lostpointercapture',cancelPointer);
area.addEventListener('wheel',e=>{if(view?.kind!=='note'||drag)return;e.preventDefault();lastTap=null;panArmed=false;revision++;viewport=wheelViewport(viewport,e,innerWidth,innerHeight);paint();saveSoon();},{passive:false});
area.addEventListener('dblclick',e=>e.preventDefault());window.addEventListener('resize',()=>{if(fineSelection)showSelection(fineSelection);else paint();});
api.onUpdate(render);api.action('ready').then(render).catch(()=>message(uiText('图片无法打开')));

const preview=$('mark-preview');
const palettes={
 classic:{ink:'#ef524f',highlight:'rgba(255,209,47,.45)',cover:'#18181b'},
 dark:{ink:'#172336',highlight:'rgba(18,48,85,.42)',cover:'#172336'},
 light:{ink:'#fff8e8',highlight:'rgba(255,248,211,.55)',cover:'#fff8e8'}
};
let tool=null,stroke=null,penWidth=3,colors=palettes.classic,continuous=false,saveQueue=Promise.resolve();
const pendingMarks=[];
function setMarkOptions(options){
 penWidth=[1.5,3,6].includes(options.width)?options.width:3;
 colors=palettes[options.palette]||palettes.classic;
 continuous=options.continuous===true;
}
function startMark(options){
 if(view?.kind!=='note'||busy)return;
 finish(true);tool=options.tool;setMarkOptions(options);stroke=null;preview.width=innerWidth;preview.height=innerHeight;
 preview.hidden=false;document.body.classList.add('marking');message(continuous?uiText('连续标注 · Esc 退出'):uiText('拖动标注 · Esc 取消'));
}
function leaveMark(){
 const active=stroke;tool=null;stroke=null;preview.hidden=true;document.body.classList.remove('marking');
 if(active&&preview.hasPointerCapture(active.id))preview.releasePointerCapture(active.id);
}
function drawMark(ctx,mode,a,b,width,style){
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),w=Math.abs(a.x-b.x),h=Math.abs(a.y-b.y);
 ctx.save();ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';
 if(mode==='cover'||mode==='cover-export'||mode==='highlight'){
  ctx.fillStyle=mode!=='highlight'?style.cover:style.highlight;ctx.fillRect(x,y,w,h);
 }else if(['outline','translate-region','tasks-region'].includes(mode)){ctx.strokeStyle=style.ink;ctx.strokeRect(x,y,w,h);}
 else{
  const angle=Math.atan2(b.y-a.y,b.x-a.x),tip=Math.min(width*5,Math.hypot(w,h)*.5);
  ctx.strokeStyle=style.ink;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
  for(const offset of [-.5,.5]){ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(angle+offset),b.y-tip*Math.sin(angle+offset));}ctx.stroke();
 }
 ctx.restore();
}
function markPoint(e){return {x:e.clientX,y:e.clientY};}
function redrawMarks(){
 if(!tool)return;
 const ctx=preview.getContext('2d');ctx.clearRect(0,0,preview.width,preview.height);
 for(const mark of pendingMarks)drawMark(ctx,mark.mode,mark.at,mark.end,mark.width,mark.colors);
 if(stroke?.end)drawMark(ctx,stroke.mode,stroke.at,stroke.end,stroke.width,stroke.colors);
}
preview.onpointerdown=e=>{if(!tool||e.button!==0||e.isPrimary===false||stroke)return;e.preventDefault();stroke={at:markPoint(e),id:e.pointerId,mode:tool,width:penWidth,colors};preview.setPointerCapture(e.pointerId);};
preview.onpointermove=e=>{
 if(stroke?.id!==e.pointerId)return;stroke.end=markPoint(e);redrawMarks();
};
async function commitMark(mark){
 try{
  const pic=$('picture');await pic.decode();const {rect,size}=mark,canvas=document.createElement('canvas');
  canvas.width=size.width;canvas.height=size.height;const ctx=canvas.getContext('2d');
  if(mark.mode.endsWith('-region')){
   const clamp=v=>Math.max(0,Math.min(1,v)),x=clamp((Math.min(mark.at.x,mark.end.x)-rect.left)/rect.width),y=clamp((Math.min(mark.at.y,mark.end.y)-rect.top)/rect.height);
   render(await api.action(mark.mode,{x,y,width:clamp((Math.max(mark.at.x,mark.end.x)-rect.left)/rect.width)-x,height:clamp((Math.max(mark.at.y,mark.end.y)-rect.top)/rect.height)-y}));return;
  }
  ctx.drawImage(pic,0,0,canvas.width,canvas.height);
  const sx=canvas.width/rect.width,sy=canvas.height/rect.height,local=p=>({x:(p.x-rect.left)*sx,y:(p.y-rect.top)*sy});
  drawMark(ctx,mark.mode,local(mark.at),local(mark.end),mark.width*sx,mark.colors);
  if(mark.mode==='cover-export'){render(await api.action('export-cover',canvas.toDataURL('image/png')));return;}render(await api.action('apply-mark',canvas.toDataURL('image/png')));await pic.decode();
  if(!tool)message(uiText('标注已保存'));
 }catch{message(uiText('标注未保存，请重试'));}finally{pendingMarks.shift();busy=pendingMarks.length>0;redrawMarks();}
}
preview.onpointerup=e=>{
 if(stroke?.id!==e.pointerId)return;
 const mark=stroke;stroke=null;mark.end=markPoint(e);
 if(!continuous)leaveMark();
 if(Math.hypot(mark.at.x-mark.end.x,mark.at.y-mark.end.y)<3){redrawMarks();return;}
 mark.rect=$('picture').getBoundingClientRect();mark.size=view.imageSize;
 pendingMarks.push(mark);busy=true;redrawMarks();saveQueue=saveQueue.then(()=>commitMark(mark));
};
function cancelStroke(e){
 if(stroke?.id!==e.pointerId)return;stroke=null;
 if(continuous)redrawMarks();else leaveMark();
}
preview.onpointercancel=cancelStroke;preview.addEventListener('lostpointercapture',cancelStroke);
for(const type of ['pointerdown','pointermove','pointerup','wheel'])preview.addEventListener(type,e=>{e.stopPropagation();if(type==='wheel')e.preventDefault();},{passive:false});
document.addEventListener('keydown',e=>{if(tool&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();leaveMark();}},true);
