'use strict';
const {execFile}=require('node:child_process');
const path=require('node:path');

// Windows stores the user's drag rectangle in these two desktop preferences.
async function readDragTolerance(){
 if(process.platform!=='win32'||!process.env.SystemRoot)return {x:4,y:4};
 const reg=path.join(process.env.SystemRoot,'System32','reg.exe');
 const read=name=>new Promise(resolve=>{
  execFile(reg,['query','HKCU\\Control Panel\\Desktop','/v',name],{windowsHide:true,timeout:2500},(err,out)=>{
   const value=err?NaN:Number(out.match(/REG_SZ\s+(\d+)\s*$/m)?.[1]);
   resolve(Number.isSafeInteger(value)&&value>0?value:4);
  });
 });
 const [x,y]=await Promise.all([read('DragWidth'),read('DragHeight')]);return {x,y};
}
module.exports={readDragTolerance};
