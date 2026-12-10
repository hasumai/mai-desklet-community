'use strict';
const fs=require('node:fs'),path=require('node:path');
const {edgePosition}=require('./companion-keyboard.cjs');
const {routePoint}=require('./companion-route.cjs');
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
function wallSpan(area,distance,size,quarter=false){
 const {width:w,height:h}=area,{edge,fraction}=edgePosition(area,distance);
 const i=['top','right','bottom','left'].indexOf(edge),length=i%2?h:w,base=[0,w,w+h,2*w+h][i];
 const at=i>1?1-fraction:fraction,part=quarter?clamp(Math.floor(at*4),0,3):0;
 return [base+(quarter?length*part/4:0)+size/2,base+(quarter?length*(part+1)/4:length)-size/2];
}
function touches(p,s,r){return r&&p.x<r.x+r.width&&p.x+s>r.x&&p.y<r.y+r.height&&p.y+s>r.y;}
// Reserve the actual caption buttons whenever Windows provides their bounds.
function captionSafeBounds(bounds,caption,area){
 if(!caption||bounds.x>=caption.x+caption.width||bounds.x+bounds.width<=caption.x||
    bounds.y>=caption.y+caption.height||bounds.y+bounds.height<=caption.y)return bounds;
 const left=caption.x-bounds.width,right=caption.x+caption.width;
 if(left>=area.x)return {...bounds,x:left};
 if(right+bounds.width<=area.x+area.width)return {...bounds,x:right};
 return {...bounds,y:clamp(caption.y+caption.height,area.y,area.y+area.height-bounds.height)};
}
function createSpace({directory,sample,displayList,selectedDisplay,selectDisplay,redraw,selectRegion,requestPlaceName=()=>{},translate=s=>s,now=Date.now}){
 const file=path.join(directory,'companion-space.json');
 let saved={};try{saved=JSON.parse(fs.readFileSync(file,'utf8'))||{};}catch{}
 let apps=new Set(Array.isArray(saved.apps)?saved.apps.filter(a=>typeof a==='string'):[]),preferred=Number.isSafeInteger(saved.display)?saved.display:null;
 let simple=Boolean(saved.simple),hiddenUntil=0,presentation=false,quietUntil=0,context={},foregroundApp="",recent=null,region=null,restricted=null,pushes=[],warmAt=0,blocked=false,suspended=false,busy=false;
 const validLocation=p=>p&&Number.isSafeInteger(p.display)&&['top','right','bottom','left'].includes(p.edge)&&Number.isFinite(p.fraction)&&p.fraction>=0&&p.fraction<=1;
 const validName=name=>typeof name==='string'&&name.trim().length>0&&name.length<=48&&!/[\x00-\x1f\x7f]/.test(name);
 let places=Array.isArray(saved.places)?saved.places.filter(p=>validLocation(p)&&validName(p.name)):[];
 let gaps=Array.isArray(saved.gaps)?saved.gaps.filter(validLocation):[];
 let naming=null,nameRequest=0;
 function location(a,distance){return {display:selectedDisplay()?.id,...edgePosition(a,distance)};}
 function distanceFor(a,p){
  const {width:w,height:h}=a,f=p.fraction;
  return {top:f*w,right:w+f*h,bottom:w+h+(1-f)*w,left:2*w+h+(1-f)*h}[p.edge];
 }
 function saveName(value){
  if(!naming||naming.id!==value?.id)return false;
  if(value.name===null){naming=null;return true;}
  if(!validName(value.name)||places.some(p=>p.name===value.name.trim()))return false;
  const next={...naming.place,name:value.name.trim()};places.push(next);
  try{persist();}catch{places.pop();return false;}
  naming=null;return true;
 }
 function outsideGaps(a,s,distance,dir=0){
  const total=2*(a.width+a.height),radius=Math.min(s*1.5,total/12),id=selectedDisplay()?.id;
  const centers=gaps.filter(p=>p.display===id).map(p=>distanceFor(a,p));
  const diff=(x,y)=>((x-y+total/2)%total+total)%total-total/2;
  if(!centers.some(c=>Math.abs(diff(distance,c))<radius))return distance;
  const exits=centers.flatMap(c=>[c-radius-1,c+radius+1]).filter(x=>centers.every(c=>Math.abs(diff(x,c))>=radius));
  const directed=dir?exits.filter(x=>diff(x,distance)*dir>=0):exits;
  const options=directed.length?directed:exits;
  return options.reduce((best,x)=>best===null||Math.abs(diff(x,distance))<Math.abs(diff(best,distance))?x:best,null)??distance;
 }
 function persist(){const temp=file+'.tmp';fs.writeFileSync(temp,JSON.stringify({apps:[...apps],display:preferred,simple,places,gaps}));fs.renameSync(temp,file);}
 function state(){
  const full=!!context.fullscreen||context.presenting===true;
  if(hiddenUntil&&now()>=hiddenUntil&&!full&&context.onDesktop!==false){hiddenUntil=0;warmAt=now();}
  const app=foregroundApp;
  return {fullscreen:!!context.fullscreen,hidden:!!hiddenUntil||!!app&&apps.has(app),quiet:full||presentation||quietUntil>now(),simple,warming:warmAt>0&&now()-warmAt<10000,restricted};
 }
 function decode(s){return typeof s.application==='string'?Buffer.from(s.application,'base64').toString('utf8').slice(0,256).toLowerCase():'';}
 async function refresh(){if(busy)return;busy=true;try{
  const next=await sample();if(!next||next.onDesktop===false)return;
  context=next;const app=foregroundApp=decode(context);if(app&&next.window)recent={app,id:next.windowId,rect:next.window};
  const x=state();if(x.hidden!==blocked||x.quiet!==suspended){if((blocked&&!x.hidden)||(suspended&&!x.quiet))warmAt=now();blocked=x.hidden;suspended=x.quiet;redraw();}
 }finally{busy=false;}}
 function action(key,value){
  if(key==='save-place-name')return saveName(value);
  if(key==='privacy'){presentation=value?.presentation===true;quietUntil=Number.isFinite(value?.quietUntil)?value.quietUntil:0;}
  else if(key==='hide'){hiddenUntil=now()+900000;}
  else if(key==='wake'){hiddenUntil=0;warmAt=now();}
  else if(key==='simple'){simple=!simple;persist();}
  else if(key==='avoid-active'||key==='remove-active'){if(!recent)return false;if(key==='avoid-active')apps.add(recent.app);else apps.delete(recent.app);persist();}
  else if(key==='clear-apps'){apps.clear();persist();}
  else if(key==='display'){if(value!==null&&!displayList().some(d=>d.id===value))return false;preferred=value;persist();returnDisplay();}
  else if(key==='region'){if(!recent)return false;const source={...recent};selectRegion(source.rect).then(unit=>{if(unit){region={id:source.id,app:source.app,unit};redraw();}}).catch(()=>{});}
  else if(key==='clear-region')region=null;
  else if(key==='release-range')restricted=null;
  else return false;
  redraw();return true;
 }
 function returnDisplay(){if(preferred!==null&&selectedDisplay()?.id!==preferred&&displayList().some(d=>d.id===preferred))selectDisplay(preferred);}
 function protect(a,s,distance,canNudge=true){
  if(canNudge)distance=outsideGaps(a,s,distance);
  const w=context.window;
  if(canNudge&&context.maximized&&w){
   const caption=context.caption||{x:w.x+w.width-150,y:w.y,width:150,height:42};
   if(touches(routePoint(a,s,distance),s,caption)){
    const before=caption.x-a.x-s/2-1,after=caption.x+caption.width-a.x+s/2+1;
    distance=clamp(before>=s/2?before:after,s/2,a.width-s/2);
   }
  }
  if(!canNudge||!region||!w||region.id!==context.windowId||foregroundApp!==region.app)return distance;
  const u=region.unit,r={x:w.x+u.x*w.width,y:w.y+u.y*w.height,width:u.width*w.width,height:u.height*w.height};
  if(!touches(routePoint(a,s,distance),s,r))return distance;
  const perimeter=2*(a.width+a.height),step=Math.max(8,s/2);
  for(let offset=step;offset<perimeter;offset+=step)for(const dir of [-1,1]){const at=distance+dir*offset;if(!touches(routePoint(a,s,at),s,r))return at;}
  return distance;
 }
 function relocate(){restricted=null;}
 function nudge(a,s,distance){
  const [lo,hi]=wallSpan(a,distance,s),total=2*(a.width+a.height),at=(distance%total+total)%total;
  const display=selectedDisplay()?.id;
  pushes=pushes.filter(r=>r.until>now()&&r.display===display).slice(-5);
  const options=[clamp(at+s,lo,hi),clamp(at-s,lo,hi)];
  const penalty=option=>Math.abs(Math.abs(option-at)-s)+pushes.reduce((sum,r)=>sum+Math.max(0,r.radius-Math.abs(option-r.origin)),0);
  const next=penalty(options[0])<=penalty(options[1])?options[0]:options[1];
  pushes.push({origin:at,until:now()+30000,radius:Math.min(s*.8,Math.abs(next-at)*.8),display});return next;
 }
 function move(a,s,from,to){
  const total=2*(a.width+a.height),base=(from%total+total)%total,step=to-from;
  let value=base+step,turn=false;
  if(restricted&&restricted.display===selectedDisplay()?.id){const [lo,hi]=restricted.span;value=clamp(value,lo,hi);turn=value!==base+step;}
  if(pushes.some(push=>push.display===selectedDisplay()?.id&&now()<push.until&&Math.abs(value-push.origin)<push.radius&&Math.abs(base-push.origin)>Math.abs(value-push.origin))){value=base;turn=true;}
  return {at:protect(a,s,outsideGaps(a,s,value,Math.sign(step))),turn};
 }
 function menu(a,s,distance,onMove){
  const act=(label,key,value)=>({label,click:()=>action(key,value)}),list=displayList();
  const here=location(a,distance),inGap=outsideGaps(a,s,distance)!==distance;
  const locations=[{label:translate('命名当前停靠点…'),enabled:validLocation(here),click:()=>{
   naming={id:++nameRequest,place:here};requestPlaceName(naming.id);
  }},{label:translate(inGap?'清除此屏的避让段':'避让这段边缘'),click:()=>{
   if(inGap)gaps=gaps.filter(p=>p.display!==here.display);
   else if(validLocation(here))gaps.push(here);
   persist();onMove(outsideGaps(a,s,distance));redraw();
  }}];
  if(!inGap&&gaps.some(p=>p.display===here.display))locations.push({label:translate('清除此屏的避让段'),click:()=>{
   gaps=gaps.filter(p=>p.display!==here.display);persist();redraw();
  }});
  for(const p of places)locations.push({label:p.name.replaceAll('&','&&'),submenu:[
   {label:translate(list.some(d=>d.id===p.display)?'前往停靠点':'临时停靠在当前屏'),click:()=>{
    const destination=displayList().find(d=>d.id===p.display)||selectedDisplay();
    if(!destination?.workArea)return;
    if(selectedDisplay()?.id!==destination.id)selectDisplay(destination.id);
    onMove(distanceFor(destination.workArea,p),true);
   }},
   {label:translate('移除停靠点'),click:()=>{places=places.filter(item=>item!==p);persist();redraw();}}
  ]});
  return [{label:translate('停靠点与避让'),submenu:locations},{label:'让出位置',submenu:[{label:'挪开一个身位',click:()=>onMove(nudge(a,s,distance))},act('暂隐 15 分钟','hide'),{...act('避让当前应用','avoid-active'),enabled:!!recent},{...act('圈选当前窗口禁区','region'),enabled:!!recent},...(region?[act('取消窗口禁区','clear-region')]:[]),...(apps.size?[act('清空应用避让','clear-apps')]:[])]},
   {label:'巡视范围 · '+list.length+' 屏',submenu:[{...act('随拖动位置','display',null),type:'radio',checked:preferred===null},...list.map((d,i)=>({...act(d.label||'显示器 '+(i+1),'display',d.id),type:'radio',checked:d.id===preferred})),{type:'separator'},
   {label:'停留在这段边缘',type:'checkbox',checked:!!restricted,click:()=>{restricted=restricted?null:{display:selectedDisplay()?.id,span:wallSpan(a,distance,s,true)};if(restricted)onMove(clamp((distance%(2*(a.width+a.height))+2*(a.width+a.height))%(2*(a.width+a.height)),...restricted.span));redraw();}}]},
   {...act('低干扰动作','simple'),type:'checkbox',checked:simple}];
 }
 return {state,refresh,action,relocate,nudge,move,protect,menu,returnDisplay};
}
module.exports={createSpace,wallSpan,captionSafeBounds};
