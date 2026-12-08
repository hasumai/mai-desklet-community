// Embedded in the offline guide. No file or clipboard access occurs before a user action.
const catalogue=new Map(Object.entries(book.data).flatMap(([g,items])=>
 items.map((action,i)=>[action.id,{g,i,action}])));
const triggers={
 idle:['停驻','停在边上时，从歇息动作中抽取。','idle'],
 walk:['起步','沿屏幕边移动时，从挪动动作中抽取。','depart'],
 corner:['进入弯道','沿边走进转角时，从过角动作中抽取。','walk'],
 look:['注意到鼠标','巡视时偶尔张望，鼠标靠近也会引起注意。','idle'],
 touch:['手指靠近','轻拍或抚摸触发，具体动作受速度和方向影响。','look'],
 dock:['接近边缘','松手后贴边，从适合当前朝向的落地动作中抽取。','walk'],
 depart:['离开时钟','从岛进入巡视时，从出发动作中抽取。','idle'],
 return:['准备回岛','打开主岛时，从适合当前朝向的回岛动作中抽取。','idle']
};
let frameIndex=0,playing=false,raf=0,sequenceTimer=0,sequenceToken=0,importToken=0,imported=null;
const currentAction=()=>book.data[group][choice];
function cancelGuide(){
 cancelAnimationFrame(raf);clearTimeout(sequenceTimer);sequenceToken++;importToken++;playing=false;
 $('pause').textContent='继续';$('single').firstElementChild.style.transform='';delete $('single').dataset.cue;
}
function drawFrame(index){
 const frames=currentAction().render;
 frameIndex=Math.max(0,Math.min(index,frames.length-1));
 paint(targets[0],frames[frameIndex]);$('seek').value=frameIndex;
 $('frameout').textContent=(frameIndex+1)+' / '+frames.length;
 $('prevframe').disabled=frameIndex===0;$('nextframe').disabled=frameIndex===frames.length-1;
}
function anchor(frame){
 const p=new URLSearchParams({action:currentAction().id});
 if(frame!==undefined)p.set('frame',frame);
 return '#'+p.toString();
}
function setHash(fragment){history.replaceState(null,'',fragment);}
function selectItem(g,i){
 group=g;choice=i;const action=currentAction();
 $('name').textContent=action.name;$('trigger').textContent=triggers[group][1];$('seek').max=action.render.length-1;
 $('groups').replaceChildren();for(const [key,label] of Object.entries(groups))button($('groups'),label,()=>{group=key;choice=0;browse(true);},key===group);
 $('actions').replaceChildren();book.data[group].forEach((v,n)=>button($('actions'),v.name,()=>{choice=n;browse(true);},n===choice));
 $('framelink').hidden=true;
}
function animateSingle(start=0,speed=+$('speed').value){
 const a=currentAction(),end=a.render.length-1;
 const offset=start/end*a.duration,t0=performance.now();playing=true;$('pause').textContent='暂停';
 const tick=now=>{drawFrame(Math.round(Math.min(1,(offset+(now-t0)*speed)/a.duration)*end));
  if(frameIndex<end)raf=requestAnimationFrame(tick);else{playing=false;$('pause').textContent='重播';}
 };tick(t0);
}
function startSingle(start){stop();$('replaystatus').textContent='';animateSingle(start);}
function browse(auto){
 stop();selectItem(group,choice);setHash(anchor());$('replaystatus').textContent='';
 if(auto&&!motion.matches)animateSingle();else drawFrame(Math.round(currentAction().peak*(currentAction().render.length-1)));
}
function seek(index){stop();drawFrame(index);setHash(anchor(frameIndex));$('replaystatus').textContent='';}
$('pause').onclick=()=>{if(playing)seek(frameIndex);else startSingle(frameIndex===currentAction().render.length-1?0:frameIndex);};
$('prevframe').onclick=()=>seek(frameIndex-1);$('nextframe').onclick=()=>seek(frameIndex+1);
$('seek').oninput=()=>seek(Number($('seek').value));
$('shareframe').onclick=async()=>{
 const link='./'+location.pathname.split('/').pop()+anchor(frameIndex);
 const fallback=$('framelink');fallback.value=link;
 try{await navigator.clipboard.writeText(link);$('replaystatus').textContent='已复制同版手册的相对链接。';}
 catch{fallback.hidden=false;fallback.select();$('replaystatus').textContent='按 Ctrl+C 复制当前帧链接。';}
};
function demo(){
 stop();setHash('#action='+currentAction().id+'&demo=1');
 const [label,,prior]=triggers[group],precursor=book.data[prior][0],stage=$('single'),svg=stage.firstElementChild;
 $('replaystatus').textContent=label+' → '+currentAction().name;stage.dataset.cue=group;
 const t0=performance.now();playing=true;$('pause').textContent='暂停';
 function approach(now){
  const t=Math.max(0,Math.min(1,(now-t0)/700));
  const index=Math.round(t*(precursor.render.length-1));let f=precursor.render[index],dx=0,dy=0;
  if(group==='corner'){const sample=book.cornerApproach[Math.round(t*(book.cornerApproach.length-1))];dx=sample[0];dy=sample[1];f=sample[2];}
  else if(group==='walk'||group==='depart')dx=-35*(1-t);
  else if(group==='dock')dy=28*(1-t);
  paint(targets[0],f);svg.style.transform='translate('+dx+'px,'+dy+'px)';
  if(t<1)raf=requestAnimationFrame(approach);else{svg.style.transform='';delete stage.dataset.cue;animateSingle();}
 }
 approach(t0);
}
$('demo').onclick=demo;
function openAnchor(){
 const raw=location.hash,params=new URLSearchParams(raw.slice(1)),found=catalogue.get(params.get('action'));
 if($('browse').hidden){mode(false);if(raw)setHash(raw);}
 stop();selectItem(found?.g||'idle',found?.i??0);$('replaystatus').textContent='';
 if(raw&&!found){setHash(anchor());drawFrame(0);$('replaystatus').textContent='动作编号无效，请从目录选择。';return;}
 if(params.has('frame')&&/^\d+$/.test(params.get('frame'))){drawFrame(Number(params.get('frame')));return;}
 if(found&&params.get('demo')==='1'&&!motion.matches){demo();return;}
 if(motion.matches)drawFrame(Math.round(currentAction().peak*(currentAction().render.length-1)));else animateSingle();
}
addEventListener('hashchange',openAnchor);
function parseReplay(text){
 const obj=JSON.parse(text);
 if(!obj||typeof obj.version!=='string'||!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(obj.version)||!Array.isArray(obj.actions)||!obj.actions.length||obj.actions.length>32)throw Error('请选择有效的动作重播清单。');
 return {version:obj.version,actions:obj.actions.map((row,i)=>{
  if(!row||!catalogue.has(row.id))throw Error('第 '+(i+1)+' 段的动作编号无效。');
  if(!Number.isSafeInteger(row.delayMs)||row.delayMs<0||row.delayMs>300000||(i===0&&row.delayMs!==0))throw Error('第 '+(i+1)+' 段的间隔无效。');
  return {id:row.id,delayMs:row.delayMs};
 })};
}
$('filepick').onchange=async e=>{
 stop();const token=importToken;imported=null;$('sequence').disabled=true;
 const file=e.target.files[0];if(!file)return;
 try{
  if(file.size>65536)throw Error('清单文件过大。');
  const value=parseReplay(await file.text());if(token!==importToken)return;
  imported=value;$('sequence').disabled=false;$('replaystatus').textContent=value.actions.length+' 段 · '+value.version;
 }catch(error){if(token===importToken)$('replaystatus').textContent=error instanceof SyntaxError?'JSON 格式有误。':error.message;}
};
$('sequence').onclick=()=>{
 if(!imported)return;stop();const token=sequenceToken,start=performance.now(),entries=imported.actions;let elapsed=0;
 function next(i){
  if(token!==sequenceToken)return;
  const entry=entries[i],item=catalogue.get(entry.id);cancelAnimationFrame(raf);selectItem(item.g,item.i);setHash(anchor());animateSingle(0,1);
  $('replaystatus').textContent='重播 '+(i+1)+' / '+entries.length+' · '+entry.id;
  if(i+1<entries.length){elapsed+=entries[i+1].delayMs;sequenceTimer=setTimeout(()=>next(i+1),Math.max(0,start+elapsed-performance.now()));}
 }
 next(0);
};
