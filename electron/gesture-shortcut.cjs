'use strict';
const path=require('node:path'),{spawn}=require('node:child_process');
function gestureShortcut({external,blocked,hold=()=>{},launch=()=>spawn(path.join(__dirname.replace(/app\.asar(?=[\\/])/,'app.asar.unpacked'),'compact','bin','ShortcutGesture.exe'),[],{windowsHide:true,stdio:['ignore','ignore','ignore']})}){
 let current=null;
 function cancel(){const child=current;current=null;if(child){child.kill();hold(false);}}
 function run(action){
  if(current){cancel();return;}
  if(blocked())return;
  if(!external()||process.platform!=='win32'){action();return;}
  const child=launch();current=child;hold(true);
  child.once('error',()=>{if(current===child){current=null;hold(false);}});
  child.once('exit',code=>{if(current!==child)return;current=null;hold(false);if(code===0&&!blocked())action();});
 }
 return {run,cancel};
}
module.exports={gestureShortcut};
