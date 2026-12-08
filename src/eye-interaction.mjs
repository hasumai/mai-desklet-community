// Small, local reactions. No cursor history, storage, network or affection scoring.
export function createEyeInteraction({element,surface,look,enabled,protectedState=()=>false,reduced=()=>false,onPose=()=>{},onInteraction=()=>{},onStroke=()=>{},now=()=>Date.now()}){
 const win=element.ownerDocument.defaultView,doc=element.ownerDocument;
 let disposed=false,hover=false,pressed=false,focused=false,pose='',affinity=0,frame=0,lastFrame=0,x=0,y=0,tx=0,ty=0,settleTimer=0,dwellTimer=0,releaseTimer=0;
 let credited=false,lastBrushMove=-Infinity;
 let strokeStart=null,strokeDirection=0,strokeTurns=0,strokeTime=0,lastStroke=-Infinity;
 function clearStroke(){strokeStart=null;strokeDirection=strokeTurns=0;delete element.dataset.eyeStroke;}
 const emitted=new Map(),listeners=[];
 const listen=(target,type,fn,options)=>{target.addEventListener(type,fn,options);listeners.push(()=>target.removeEventListener(type,fn,options));};
 const allowed=()=>!disposed&&enabled()&&!protectedState()&&!doc.hidden;
 const setPose=value=>{if(value===pose)return;pose=value;element.dataset.eyeReaction=value;onPose(value);};
 const paint=()=>{look.style.setProperty('--eye-look-x',x.toFixed(3)+'px');look.style.setProperty('--eye-look-y',y.toFixed(3)+'px');};
 function stop(){if(frame)win.cancelAnimationFrame(frame);frame=0;lastFrame=0;}
 function step(time){frame=0;if(!allowed()||reduced()){reset(true);return;}const dt=lastFrame?Math.min(40,Math.max(1,time-lastFrame)):16;lastFrame=time;const blend=1-Math.exp(-dt/65);x+=(tx-x)*blend;y+=(ty-y)*blend;if(Math.abs(tx-x)+Math.abs(ty-y)<.025){x=tx;y=ty;lastFrame=0;}else frame=win.requestAnimationFrame(step);paint();if(!frame&&!hover&&!focused&&x===0&&y===0)delete element.dataset.eyeTracking;}
 function target(a,b){tx=a;ty=b;if(reduced()){stop();x=y=tx=ty=0;paint();delete element.dataset.eyeTracking;return;}element.dataset.eyeTracking='true';if(!frame)frame=win.requestAnimationFrame(step);}
 function clearTimers(){for(const timer of [settleTimer,dwellTimer,releaseTimer])win.clearTimeout(timer);settleTimer=dwellTimer=releaseTimer=0;}
 function reset(immediate=false){clearTimers();clearStroke();hover=pressed=focused=false;delete element.dataset.eyeHover;setPose('');if(immediate){stop();x=y=tx=ty=0;paint();delete element.dataset.eyeTracking;}else target(0,0);}
 function emit(type){const at=now(),gap=type==='attention'?30000:3000;if(emitted.has(type)&&at-emitted.get(type)<gap)return;emitted.set(type,at);onInteraction(Object.freeze({version:1,type,at}));}
 function greet(){if(!allowed())return;clearTimers();clearStroke();element.dataset.eyeHover='true';setPose('curious');settleTimer=win.setTimeout(()=>{if(allowed()&&(hover||focused)&&!pressed)setPose('smile');},650-affinity*180);dwellTimer=win.setTimeout(()=>{if(allowed()&&(hover||focused))emit('attention');},1000);}
 function glance(clientX,clientY){
  const rect=element.getBoundingClientRect(),bounds=surface.getBoundingClientRect();
  if(!rect.width||!rect.height||!bounds.width)return;
  const dx=(clientX-rect.left-rect.width/2)/Math.max(60,bounds.width*.45);
  const dy=(clientY-rect.top-rect.height/2)/Math.max(60,bounds.height*.65);
  const gain=1+affinity*.12;
  target(Math.tanh(dx)*3*gain,Math.tanh(dy)*1.8*gain);
 }
 function brush(event){
  const at=now();
  if(at-lastBrushMove>650)credited=false;lastBrushMove=at;
  if(at-lastStroke<1800)return;
  if(strokeStart===null||at-strokeTime>550){strokeStart=event.clientX;strokeTime=at;strokeTurns=strokeDirection=0;}
  const distance=event.clientX-strokeStart;
  if(Math.abs(distance)<Math.max(4,element.getBoundingClientRect().width*.18))return;
  const direction=Math.sign(distance);
  strokeStart=event.clientX;strokeTime=at;
  if(strokeDirection && direction!==strokeDirection)strokeTurns++;
  strokeDirection=direction;
  if(strokeTurns<2)return;
  if(!credited){credited=true;onStroke();}
  clearTimers();clearStroke();lastStroke=at;element.dataset.eyeStroke='true';setPose('cozy');
  releaseTimer=win.setTimeout(()=>{clearStroke();setPose(allowed()&&(hover||focused)?'smile':'');},420);
 }
 function move(event){
  if(event.pointerType==='touch'||!allowed())return;
  if(event.buttons&&!pressed){reset(true);return;}
  if(reduced())return;
  if(hover&&!pressed&&element.contains(event.target))brush(event);
  glance(event.clientX,event.clientY);
 }
 listen(surface,'focusin',e=>{
  if(!allowed()||reduced()||element.contains(e.target)||!e.target.matches(':focus-visible'))return;
  const r=e.target.getBoundingClientRect();if(r.width&&r.height)glance(r.left+r.width/2,r.top+r.height/2);
 });
 listen(surface,'focusout',e=>{if(!surface.contains(e.relatedTarget)&&!hover)reset();});
 listen(surface,'pointermove',move,{passive:true});
 listen(surface,'pointerleave',()=>reset());
 listen(element,'pointerenter',e=>{credited=false;if(e.pointerType==='touch'||e.buttons||!allowed())return;hover=true;greet();});
 listen(element,'pointerleave',()=>{clearStroke();hover=false;pressed=false;delete element.dataset.eyeHover;if(!focused){clearTimers();setPose('');}});
 listen(element,'pointerdown',e=>{if(e.button!==0||!allowed())return;pressed=true;clearTimers();clearStroke();setPose('happy');});
 listen(win,'pointerup',()=>{if(!pressed)return;pressed=false;if(!allowed())reset(true);else if(hover||focused)greet();else setPose('');});
 listen(win,'pointercancel',()=>reset(true));
 listen(element,'focus',()=>{if(!allowed()||!element.matches(':focus-visible'))return;focused=true;greet();});
 listen(element,'blur',()=>{focused=false;if(!hover)reset();});
 listen(element,'click',()=>{if(!allowed())return;emit('activate');clearTimers();clearStroke();setPose('happy');releaseTimer=win.setTimeout(()=>{if(!allowed())reset(true);else setPose(hover||focused?'smile':'');},320);});
 listen(win,'blur',()=>reset(true));listen(doc,'visibilitychange',()=>{if(doc.hidden)reset(true);});listen(doc,'dragstart',()=>reset(true));
 const sync=()=>{if(!allowed())reset(true);else if(reduced()){stop();x=y=tx=ty=0;paint();delete element.dataset.eyeTracking;}};
 const observer=new win.MutationObserver(sync);observer.observe(surface,{attributes:true,attributeFilter:['class']});
 function compactHover(over){
  if(!over||!allowed()){reset(true);return;}
  if(!hover){hover=true;greet();}
 }
 return {sync,compactHover,setAffinity(value){if(!Number.isFinite(value)||value<0||value>1)return false;affinity=value;return true;},dispose(){reset(true);disposed=true;observer.disconnect();listeners.forEach(fn=>fn());}};
}
