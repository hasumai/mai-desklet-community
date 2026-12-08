'use strict';
const path=require('node:path');
async function selectRegion(BrowserWindow,bounds){
 const overlay=new BrowserWindow({...bounds,frame:false,transparent:true,alwaysOnTop:true,skipTaskbar:true,resizable:false,show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true}});
 overlay.setMenu(null);overlay.webContents.setWindowOpenHandler(()=>({action:'deny'}));
 try{await overlay.loadFile(path.join(__dirname,'../src/pet-region.html'));overlay.show();overlay.focus();
  return await Promise.race([overlay.webContents.executeJavaScript('window.selectionResult'),new Promise(resolve=>overlay.once('closed',()=>resolve(null)))]);
 }finally{if(!overlay.isDestroyed())overlay.close();}
}
module.exports={selectRegion};
