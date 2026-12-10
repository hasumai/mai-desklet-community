'use strict';
const path=require('node:path');
// This window is input-transparent throughout its lifetime, including while loading.
function placementPreview(BrowserWindow,owner,pinned){
 let ghost=null,ready=false,latest=null,previous='';
 function paint(){
  if(!ready||!latest||!ghost||ghost.isDestroyed())return;
  const {x,y,size,shape}=latest,key=[x,y,size,shape.path].join('/');
  if(key!==previous){
   ghost.setBounds({x:Math.round(x),y:Math.round(y),width:size,height:size});ghost.webContents.send('pet:pose',{path:shape.path});previous=key;
  }
  if(!ghost.isVisible()){ghost.setAlwaysOnTop(pinned(),'floating');ghost.showInactive();}
 }
 function update(pose){
  latest=pose;
  if(!pose){if(ghost&&!ghost.isDestroyed())ghost.hide();return;}
  if(!ghost){
   const w=ghost=new BrowserWindow({parent:owner,show:false,focusable:false,frame:false,transparent:true,hasShadow:false,skipTaskbar:true,resizable:false,webPreferences:{
    preload:path.join(__dirname,'companion-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true}});
   w.setIgnoreMouseEvents(true);w.setMenu(null);
   w.webContents.setWindowOpenHandler(()=>({action:'deny'}));w.webContents.on('will-navigate',event=>event.preventDefault());
   w.once('closed',()=>{if(w===ghost){ghost=null;ready=false;previous='';}});
   w.webContents.once('did-finish-load',()=>{if(w===ghost){ready=true;paint();}});
   w.loadFile(path.join(__dirname,'../src/companion-preview.html')).catch(()=>{if(!w.isDestroyed())w.destroy();});
  }else paint();
 }
 return {update,close(){latest=null;if(ghost&&!ghost.isDestroyed())ghost.destroy();}};
}
module.exports={placementPreview};
