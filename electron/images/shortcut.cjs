'use strict';
function normalizeShortcut(value){
 if(typeof value!=='string'||value.length>80)throw Error('请使用 Ctrl 或 Alt 加字母、数字或功能键');
 const parts=value.split('+').map(p=>p.trim().toUpperCase()),key=parts.pop(),mods=new Set(parts.map(p=>p==='CTRL'?'CONTROL':p));
 if(!/^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4]))$/.test(key)||parts.length!==mods.size||[...mods].some(p=>!['CONTROL','ALT','SHIFT'].includes(p))||!mods.has('CONTROL')&&!mods.has('ALT'))throw Error('请使用 Ctrl 或 Alt 加字母、数字或功能键');
 return [...['CONTROL','ALT','SHIFT'].filter(p=>mods.has(p)).map(p=>({CONTROL:'Control',ALT:'Alt',SHIFT:'Shift'})[p]),key].join('+');
}
module.exports={normalizeShortcut};
