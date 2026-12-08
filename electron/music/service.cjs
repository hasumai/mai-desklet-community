'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { Readable } = require('node:stream');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

const types = {'.mp3':'audio/mpeg','.wav':'audio/wav','.m4a':'audio/mp4','.aac':'audio/aac','.ogg':'audio/ogg','.flac':'audio/flac','.opus':'audio/ogg','.webm':'audio/webm'};
const extension = file => path.extname(file).toLowerCase();
const describe = ({id, file}) => ({id, name:path.basename(file), url:'island-audio://library/'+id});

class MediaBridge {
  constructor(){ this.child=null; this.pending=null; }
  close(){
    this.child?.kill(); this.child=null;
    this.pending?.({state:'unavailable'});
  }
  query(action, source){
    if(process.platform!=='win32') return Promise.resolve({state:'unavailable'});
    if(this.pending) return Promise.resolve({state:'busy'});
    if(!['read','play','pause','prev','next'].includes(action) ||
       (action!=='read' && !(typeof source==='string' && /^[a-zA-Z0-9+/=]{1,2048}$/.test(source)))) return Promise.resolve({state:'unavailable'});
    if(!this.child){
      const exe=path.join(__dirname,'bin','MediaSession.exe').replace(/app\.asar([\\/])/,'app.asar.unpacked$1');
      const child=spawn(exe,[],{windowsHide:true,stdio:['pipe','pipe','ignore']});
      this.child=child;
      const end=()=>{if(this.child===child)this.close();};
      child.once('exit',end); child.once('error',end); child.stdin.on('error',end);
      createInterface({input:child.stdout}).on('line',line=>{
        if(this.child!==child)return;
        try { this.pending?.(JSON.parse(line)); } catch { end(); }
      });
    }
    return new Promise(resolve=>{
      const timeout=setTimeout(()=>this.close(),5000);
      this.pending=result=>{clearTimeout(timeout);this.pending=null;resolve(result);};
      this.child.stdin.write(action+(action==='read'?'':' '+source)+'\n');
    });
  }
}

function installMusic({app,protocol,dialog,ipcMain,trusted,window}){
  const libraryFile=path.join(app.getPath('userData'),'music-library.json');
  let library=[];
  try {
    const stored=JSON.parse(fs.readFileSync(libraryFile,'utf8'));
    if(Array.isArray(stored))library=stored.filter(t=>t && typeof t.id==='string' && typeof t.file==='string' && path.isAbsolute(t.file) && types[extension(t.file)]);
  } catch {}
  function save(next){
    fs.writeFileSync(libraryFile+'.tmp',JSON.stringify(next),{encoding:'utf8',flush:true});
    fs.renameSync(libraryFile+'.tmp',libraryFile);library=next;
  }
  const bridge=new MediaBridge();
  async function serve(request){
    const url=new URL(request.url);
    const track=url.hostname==='library' && library.find(t=>t.id===url.pathname.slice(1));
    if(!track)return new Response(null,{status:404});
    let handle;
    try {
      handle=await fs.promises.open(track.file,'r');
      const {size}=await handle.stat();
      const range=request.headers.get('range');
      let start=0,end=size-1;
      if(range){
        const parts=/^bytes=(\d*)-(\d*)$/.exec(range);
        if(!parts || (!parts[1]&&!parts[2])){await handle.close();return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});}
        start=parts[1]?Number(parts[1]):Math.max(0,size-Number(parts[2]));
        end=parts[1]&&parts[2]?Math.min(Number(parts[2]),end):end;
        if(start>end || start>=size){await handle.close();return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});}
      }
      const headers={'Content-Type':types[extension(track.file)],'Accept-Ranges':'bytes','Content-Length':String(end-start+1)};
      if(range)headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
      if(request.method==='HEAD'||!size){await handle.close();return new Response(null,{headers,status:range?206:200});}
      const stream=handle.createReadStream({start,end});
      const abort=()=>stream.destroy();
      request.signal?.addEventListener('abort',abort,{once:true});
      stream.once('close',()=>request.signal?.removeEventListener('abort',abort));
      if(request.signal?.aborted)abort();
      return new Response(Readable.toWeb(stream),{headers,status:range?206:200});
    } catch { await handle?.close().catch(()=>{});return new Response(null,{status:404}); }
  }
  protocol.handle('island-audio',serve);
  ipcMain.handle('island:music',async(event,action,value,source)=>{
    if(!trusted(event))return null;
    if(action==='list')return library.map(describe);
    if(action==='system')return bridge.query(value,source);
    if(action==='idle'){bridge.close();return true;}
    if(action==='remove'){
      const next=library.filter(t=>t.id!==value);
      if(next.length!==library.length)save(next);
      return true;
    }
    if(action!=='pick')return null;
    const result=await dialog.showOpenDialog(window(),{properties:['openFile','multiSelections'],filters:[{name:'音频',extensions:Object.keys(types).map(ext=>ext.slice(1))}]});
    if(result.canceled)return [];
    const next=[...library],picked=[];
    for(const file of result.filePaths){
      if(!types[extension(file)])continue;
      let entry=next.find(t=>t.file===file);
      if(!entry){entry={id:randomUUID(),file};next.push(entry);}
      picked.push(describe(entry));
    }
    if(next.length!==library.length)save(next);
    return picked;
  });
  app.once('before-quit',()=>bridge.close());
}
module.exports={installMusic};
