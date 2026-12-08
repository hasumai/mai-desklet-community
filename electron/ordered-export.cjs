'use strict';
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const path=require('node:path');

class OrderedExport{
 constructor(){this.worker=null;this.pending=null;}
 warm(){
  if(this.worker)return;
  const exe=path.join(__dirname,'compact','bin','ShelfExport.exe').replace(/([\\/])app\.asar([\\/])/,'$1app.asar.unpacked$2');
  const child=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','ignore']});
  this.worker=child;
  const lines=createInterface({input:child.stdout});
  const end=()=>{
   if(this.worker!==child)return;
   this.worker=null;
   const pending=this.pending;this.pending=null;pending?.reject(Error('拖出服务已关闭，请重试'));
  };
  child.on('error',end);child.once('exit',end);child.stdin.on('error',end);
  lines.on('line',line=>{
   if(this.worker!==child||!this.pending||line==='ready')return;
   const pending=this.pending;this.pending=null;
   if(line==='copied'||line==='cancelled')pending.resolve(line);
   else pending.reject(Error('系统未能拖出这份清单'));
  });
 }
 drag(paths){
  if(this.pending)return Promise.reject(Error('已有文件正在拖出'));
  this.warm();
  return new Promise((resolve,reject)=>{
   this.pending={resolve,reject};
   this.worker.stdin.write(paths.map(p=>Buffer.from(p).toString('base64')).join('|')+'\n');
  });
 }
 close(){const child=this.worker;this.worker=null;this.pending?.reject(Error('拖出已结束'));this.pending=null;child?.kill();}
}
module.exports={OrderedExport};
