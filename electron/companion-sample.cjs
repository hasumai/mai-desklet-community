'use strict';
const {writeFile}=require('node:fs/promises');
const {version}=require('../package.json');
function outlineRecording(){
 let armed=false,active=false,started=0,frames=[];
 function begin(now){
  if(!armed)return false;
  armed=false;active=true;started=now;frames=[];return true;
 }
 function add(now,points,inputAt){
  if(!active)return;
  const t=Math.round(now-started);
  if(t<0||t>10000||frames.length>=600){active=false;return;}
  if(!Array.isArray(points)||points.length!==48||!points.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=128)))return;
  const input=Number.isFinite(inputAt)?Math.max(0,Math.min(t,Math.round(inputAt-started))):t;
  frames.push({t,input,p:points.map(p=>p.map(v=>Math.round(v*16)/16))});
 }
 function html(){
  // Only validated numeric samples are embedded. The replay has no network access.
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src '+ "'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'" +'"><title>MAI Desklet · Outline replay</title><style>body{font:16px system-ui;background:#26272a;color:white;text-align:center}svg{display:block;margin:auto;width:min(70vw,62vh)}polygon{fill:#17181b;stroke:#ddd;stroke-width:.7}input{width:min(60vw,440px)}</style><h1>MAI Desklet · Outline replay</h1><svg viewBox="-8 -8 80 80"><polygon/></svg><button id="play">▶</button> <input id="seek" aria-label="Frame" type="range" min="0" step="1"><output id="time"></output><script>const frames='+JSON.stringify(frames)+';const seek=document.querySelector("#seek"),time=document.querySelector("#time"),poly=document.querySelector("polygon");let start=0,raf=0;seek.max=frames.length-1;function show(i){seek.value=i;const f=frames[i];poly.setAttribute("points",f.p.map(p=>p.join(",")).join(" "));time.textContent=f.t+" ms · input "+f.input+" ms"}function step(now){let i=Number(seek.value);while(i+1<frames.length&&frames[i+1].t<=now-start)i++;show(i);if(i+1<frames.length)raf=requestAnimationFrame(step)}seek.oninput=()=>{cancelAnimationFrame(raf);show(Number(seek.value))};document.querySelector("#play").onclick=()=>{cancelAnimationFrame(raf);show(0);start=performance.now()-frames[0].t;raf=requestAnimationFrame(step)};show(0)</script></html>';
 }
 return {begin,add,finish(){active=false;},get active(){return active;},items(dialog,translate){
  return [{label:translate(armed?'取消轮廓采样':'采样下次拖动轮廓'),click:()=>{armed=!armed;}},
   {label:translate('保存轮廓回放…'),enabled:frames.length>0,click:async()=>{
    if(!frames.length)return;const content=html();
    const result=await dialog.showSaveDialog({title:translate('保存轮廓回放…'),defaultPath:'MAI-outline-'+version+'.html',filters:[{name:'HTML',extensions:['html']}]});
    if(!result.canceled&&result.filePath)try{await writeFile(result.filePath,content);}catch{await dialog.showMessageBox({type:'error',message:translate('无法保存轮廓回放')});}
   }}];
 },html};
}
function phaseLog(){
 const rows=[],start=performance.now();
 return {record(phase,token,owner,scale){
  rows.push({ms:Math.round(performance.now()-start),phase,token,owner,scale:Number(scale?.toFixed(2))||1});
  if(rows.length>32)rows.shift();
 },text:()=>JSON.stringify({version,transitions:rows},null,2)};
}
module.exports={outlineRecording,phaseLog};
