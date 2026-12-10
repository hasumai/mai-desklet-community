'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {shellGeometry}=require('../src/shell-outline.mjs');
const {shell}=require('./window-layout.cjs');

function peekShell(layout){
 const {bounds:b,scale,dockEdge:edge,dockPoint}=layout;
 const width=Math.min(b.width,shell.expanded.width*scale),height=Math.min(b.height,shell.expanded.height*scale);
 const corner=dockPoint?.corner||'';
 const x=edge==='left'||corner.endsWith('left')?b.x:edge==='right'||corner.endsWith('right')?b.x+b.width-width:b.x+(b.width-width)/2;
 const y=edge==='top'||corner.startsWith('top')?b.y:edge==='bottom'||corner.startsWith('bottom')?b.y+b.height-height:b.y+(b.height-height)/2;
 return {x,y,width,height};
}
function overlaps(a,b){return !!a&&!!b&&a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;}
function canPeek(layout,pointer,context,toPixels){
 if(!context.onDesktop)return false;
 const shell=peekShell(layout);
 const unit=.5412*layout.scale;
 const shape=shellGeometry(shell.width,shell.height,56*unit,26*unit,layout.dockEdge||'top');
 const x=pointer.x-shell.x,y=pointer.y-shell.y,nearest=shape.closest(x,y);
 const fringe=26*unit;
 if(x>=-fringe&&y>=-fringe&&x<=shell.width+fringe&&y<=shell.height+fringe&&(x-nearest.x)*nearest.nx+(y-nearest.y)*nearest.ny<=0)return false;
 const physical=toPixels(shell);
 return !overlaps(physical,context.caret)&&!overlaps(physical,context.fullscreen);
}
function peekSchedule(now){
 let earliest=0;
 function defer(){earliest=now()+180000;}
 return {defer,ready(state){
  if(state==='idle'||state==='locked'){defer();return false;}
  return now()>=earliest;
 }};
}
function createPresence(win,onDesktop,getPet=()=>null,onTransport=()=>{}){
 let verified=false,sampling=null,child=null,reader,pending=null,timer,restartAfter=0,enabled=false;
 const neutral={onDesktop:true,caret:null,fullscreen:null};
 function finish(value){clearTimeout(timer);const resolve=pending;pending=null;resolve?.(value);}
 function stop(){if(!child)return;const old=child;child=null;reader.close();old.stdin.end();finish({...neutral,onDesktop:false});}
 function start(){
  if(child||!enabled||Date.now()<restartAfter||process.platform!=='win32'||!win.getNativeWindowHandle)return;
  const exe=path.join(__dirname.replace(/app\.asar(?=[\\/])/,'app.asar.unpacked'),'compact/bin/PresenceContext.exe');
  const instance=spawn(exe,[win.getNativeWindowHandle().readBigUInt64LE().toString(16)],{windowsHide:true,stdio:['pipe','pipe','ignore']});child=instance;
  reader=createInterface({input:instance.stdout});
  reader.on('line',line=>{
   if(child!==instance)return;
   if(line==='transport:up'||line==='transport:down'){onTransport(line==='transport:up');return;}
   if(line==='present'||line==='away'){verified=line==='present';onDesktop(verified);return;}
   try{const sample=JSON.parse(line);if(typeof sample.onDesktop==='boolean')finish(sample);}catch{}
  });
  const ended=()=>{if(child!==instance)return;child=null;verified=false;finish({...neutral,onDesktop:false});onDesktop(false);restartAfter=Date.now()+5000;};
  instance.once('error',ended);instance.once('exit',ended);instance.stdin.on('error',ended);
 }
 return {
  setEnabled(value){enabled=value;if(value)start();else stop();},
  sample(){start();if(!child)return Promise.resolve({...neutral,onDesktop:verified});if(pending)return sampling;
   return sampling=new Promise(resolve=>{pending=resolve;timer=setTimeout(()=>{verified=false;finish({...neutral,onDesktop:false});stop();onDesktop(false);},1800);const peer=getPet();child.stdin.write((peer?'sample '+peer:'sample')+'\n');});},
  close(){enabled=false;stop();}
 };
}
module.exports={createPresence,canPeek,peekShell,peekSchedule};