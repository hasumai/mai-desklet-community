'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pictureNote',Object.freeze({
  action:(name,payload)=>ipcRenderer.invoke('image:action',name,payload),
  onUpdate:callback=>{if(typeof callback!=='function')return;ipcRenderer.on('image:view',(_e,value)=>callback(value));}
}));
