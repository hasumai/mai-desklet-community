'use strict';
const path=require('node:path');
const {execFile}=require('node:child_process');
// Shell auto-hide appbars are reported per monitor; workArea alone cannot
// distinguish an auto-hidden taskbar from a monitor without any taskbar.
function taskbarEdges(win,display,callback){
 if(process.platform!=='win32'||!win.getNativeWindowHandle)return;
 const hwnd=win.getNativeWindowHandle().readBigUInt64LE().toString(16);
 const exe=path.join(__dirname.replace(/app\.asar(?=[\\/])/,'app.asar.unpacked'),'compact/bin/TaskbarProbe.exe');
 execFile(exe,[hwnd],{windowsHide:true,timeout:2200,maxBuffer:1024},(err,out)=>{
  if(!err&&/^\d+\s*$/.test(out))callback(Number(out)&15);
 });
}
function hotEdges(mask,bounds,point,size){
 if(!bounds||!mask)return 0;
 return mask&((point.x<=bounds.x?1:0)|(point.y<=bounds.y?2:0)|
  (point.x+size>=bounds.x+bounds.width?4:0)|(point.y+size>=bounds.y+bounds.height?8:0));
}
module.exports={taskbarEdges,hotEdges};

