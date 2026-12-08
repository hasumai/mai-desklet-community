'use strict';
const path=require('node:path');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');

// Hit-test in logical island units. The existing pointer helper reports both
// axes in units of 270 per window width, including on mixed-DPI monitors.
function intentTracker() {
  // Keep each held click with the window that received its press.
  let heldMode = null;
  return (point, eyes, width=270) => {
    if (!point) { heldMode = null; return 'active'; }
    const {x, y, down, alt} = point;
    if (down && heldMode) return heldMode;
    const inside = x >= 0 && x < width && y >= 0 && y < 42;
    const overEyes = eyes.available!==false && x >= eyes.left && x < eyes.right && y >= eyes.top && y < eyes.bottom;
    const dx = Math.max(0, 23 - x, x - (width-23)), dy = Math.max(0, y - 17);
    let mode = 'active';
    if (inside) {
      if (alt) mode = 'bypass';
      else if (overEyes) mode = 'eye';
      else if (eyes.slime) mode = 'pass';
      else if (y <= 3 || x < 10 || x > width-10 || y > 30 || dx * dx + dy * dy > 169) mode = 'pass';
      else mode = 'body';
    }
    heldMode = down ? mode : null;
    return mode;
  };
}

function compactGestureTracker(){
  const hit=intentTracker();
  let previous=null,heldOutside=false,passage=null;
  // Let successive clicks reach the same control until the pointer moves away.
  const now=()=>Date.now();
  return (point,eyes,width)=>{
    if(!point?.down)heldOutside=false;
    else if(!previous?.down)heldOutside=!previous||!['body','eye'].includes(previous.mode);
    let mode=hit(point,eyes,width);
    if(!point)passage=null;
    if(point?.down&&!previous?.down&&['pass','bypass'].includes(mode))
      passage={x:point.x,y:point.y,until:now()+800};
    if(passage&&point){
      if(now()>passage.until||Math.hypot(point.x-passage.x,point.y-passage.y)>9)passage=null;
      else{mode='pass';if(point.down)passage.until=now()+800;}
    }
    // Keep OLE drops enabled; the renderer suppresses ordinary drag hover using heldOutside.
    previous=point?{mode,down:point.down}:null;
    return {mode,heldOutside};
  };
}

function compactAvoidance(win) {
  let child=null,generation=0,active=false,mode='active',track=compactGestureTracker();
  let reportedOutside=false,passTimer=null;
  let width=120,eyes={left:14,right:49,top:5,bottom:26},lastPoint=null;
  function classify(){
    if(!active||!lastPoint)return;
    const scale=width/270;
    apply(track({...lastPoint,x:lastPoint.x*scale,y:lastPoint.y*scale},eyes,width));
  }
  function apply({mode:value,heldOutside}){
    if((mode===value&&reportedOutside===heldOutside)||win.isDestroyed())return;
    reportedOutside=heldOutside;
    mode=value;
    win.setIgnoreMouseEvents(value === 'pass' || value === 'bypass');
    win.webContents.send('island:compact-hit',value,heldOutside);
  }
  function line(input){
    const [id,x,y,down,alt]=input.split(' ');
    if(!active||Number(id)!==generation)return;
    if(x==='out'){lastPoint=null;apply(track(null,eyes));return;}
    const point={x:Number(x),y:Number(y),down:down==='1',alt:alt==='1'};
    if(Number.isFinite(point.x)&&Number.isFinite(point.y)){
      lastPoint=point;classify();clearTimeout(passTimer);
      if(!point.down&&mode==='pass')passTimer=setTimeout(classify,820);
    }
  }
  function start(){
    const hwnd=win.getNativeWindowHandle().readBigUInt64LE().toString(16);
    const exe=path.join(__dirname.replace(/app\.asar(?=[\\/])/,'app.asar.unpacked'),'bin/PointerProbe.exe');
    const probe=spawn(exe,[hwnd],{windowsHide:true,stdio:['pipe','pipe','ignore']});child=probe;
    const reader=createInterface({input:probe.stdout});reader.on('line',line);
    const fail=()=>{if(probe!==child)return;child=null;reader.close();apply(track(null,eyes));active=false;probe.kill();};
    probe.once('error',fail);probe.once('exit',fail);probe.stdin.on('error',fail);
  }
  function enable(wanted){
    if(wanted===active)return;
    clearTimeout(passTimer);active=wanted;generation++;lastPoint=null;track=compactGestureTracker();apply(track(null,eyes));
    if(wanted&&!child)start();
    child?.stdin.write((wanted?generation:0)+'\n');
  }
  return {enable,isPassing:()=>active&&['pass','bypass'].includes(mode),setWidth(value){if(Number.isFinite(value)&&value!==width){width=value;classify();}},eyesAvailable(value){
    eyes.available=value;
    classify();
  },geometry(bounds){
    if(bounds&&['left','right','top','bottom'].every(k=>Number.isFinite(bounds[k]))&&bounds.left>=0&&bounds.right<=width&&bounds.right>bounds.left&&bounds.top>=0&&bounds.bottom<=42&&bounds.bottom>bounds.top){
      eyes={...bounds,slime:bounds.slime===true,available:eyes.available};
      classify();
    }
  },close(){enable(false);const probe=child;child=null;probe?.stdin.end();}};
}
module.exports={compactAvoidance,intentTracker,compactGestureTracker};

