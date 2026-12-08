'use strict';
const fs=require('node:fs'),path=require('node:path');
const DEFAULT_SHORTCUT='Control+Alt+Space';
function normalizeShortcut(value){
 if(typeof value!=='string'||value.length>80)throw Error('请输入 Ctrl + Alt 或 Ctrl + Shift 加一个按键');
 if(!value.trim())return '';
 const bits=value.trim().split('+').map(s=>s.trim().toLowerCase()),key=bits.pop(),mods=bits.map(s=>({ctrl:'Control',control:'Control',alt:'Alt',shift:'Shift'})[s]);
 if(mods.some(s=>!s)||new Set(mods).size!==mods.length||!mods.includes('Control')||(!mods.includes('Alt')&&!mods.includes('Shift'))||!/^([a-z0-9]|space|f(?:[1-9]|1[0-2]))$/.test(key))throw Error('使用 Ctrl + Alt 或 Ctrl + Shift，再加字母、数字、空格或 F1–F12');
 const last=key==='space'?'Space':key.toUpperCase();return ['Control','Alt','Shift'].filter(s=>mods.includes(s)).concat(last).join('+');
}
class AssistantShortcut{
 constructor({directory,globalShortcut,ipcMain,trusted,onOpen,storage=fs}){
  this.file=path.join(directory,'assistant-shortcut.json');this.shortcuts=globalShortcut;this.ipc=ipcMain;this.trusted=trusted;this.onOpen=onOpen;this.storage=storage;this.active=false;this.value=DEFAULT_SHORTCUT;
  try{this.value=normalizeShortcut(JSON.parse(storage.readFileSync(this.file,'utf8')).shortcut);}catch{}
  if(this.value)this.active=this.register(this.value);
  ipcMain.handle('island:assistant-shortcut-get',event=>{if(!trusted(event))throw Error('不可用的调用来源');return this.snapshot();});
  ipcMain.handle('island:assistant-shortcut-set',(event,value,...extra)=>{if(!trusted(event)||extra.length)throw Error('不可用的调用来源');return this.configure(value);});
 }
 register(value){try{return this.shortcuts.register(value,this.onOpen)===true;}catch{return false;}}
 snapshot(){return {shortcut:this.value,active:this.active};}
 configure(input){
  const value=normalizeShortcut(input);if(value===this.value&&this.active)return this.snapshot();
  const registered=!!value&&this.register(value);if(value&&!registered)throw Error('快捷键已被占用，请换一组按键');
  try{this.storage.mkdirSync(path.dirname(this.file),{recursive:true});this.storage.writeFileSync(this.file+'.tmp',JSON.stringify({shortcut:value}),'utf8');this.storage.renameSync(this.file+'.tmp',this.file);}catch{if(registered)this.shortcuts.unregister(value);throw Error('快捷键未保存，已保留原设置');}
  if(this.active&&this.value&&this.value!==value)this.shortcuts.unregister(this.value);this.value=value;this.active=registered;return this.snapshot();
 }
 close(){if(this.active)this.shortcuts.unregister(this.value);this.active=false;this.ipc.removeHandler?.('island:assistant-shortcut-get');this.ipc.removeHandler?.('island:assistant-shortcut-set');}
}
module.exports={AssistantShortcut,normalizeShortcut,DEFAULT_SHORTCUT};
