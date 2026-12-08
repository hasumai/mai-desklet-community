'use strict';
const fs=require('node:fs');
const path=require('node:path');
// Enabled only for an explicit diagnostic launch; never include application payloads.
function openCompanionTrace(directory){
 const started=Date.now(),rows=[];
 let active=true;
 const file=path.join(directory,'pet-diagnostics.json');
 function finish(){
  if(!active)return;
  active=false;clearTimeout(deadline);
  try{fs.writeFileSync(file,JSON.stringify({version:1,rows},null,2));}
  catch{console.warn('Unable to save pet diagnostics.');}
 }
 const deadline=setTimeout(finish,10*60000);deadline.unref();
 return {record(state){
  if(!active)return;
  if(rows.length>=8192){finish();return;}
  rows.push({ms:Date.now()-started,...state});
 },finish};
}
module.exports={openCompanionTrace};
