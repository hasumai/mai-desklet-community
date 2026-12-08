'use strict';
const path=require('node:path'),fs=require('node:fs'),{randomUUID}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {cropRect,fitBounds,frameImage,boundViewport}=require('./geometry.cjs');
const {normalizeShortcut}=require('./shortcut.cjs');
const THEMES=['classic','paper','graphite'];
class ImageService {
  constructor({electron,getWindow,entryURL,directory,onImage,onCaptureChange}) {
    Object.assign(this,{electron,getWindow,entryURL,directory,onImage,onCaptureChange});this.notes=new Map();this.savedNotes=new Map();this.choices=new Map();this.captureJob=null;this.theme='classic';this.quitting=false;this.timer=null;
    this.viewFile=path.join(__dirname,'view.html');this.viewURL=pathToFileURL(this.viewFile).href;this.choiceFile=path.join(__dirname,'choice.html');this.choiceURL=pathToFileURL(this.choiceFile).href;
    fs.mkdirSync(directory,{recursive:true});this.loadSavedNotes();this.register();this.shortcut='Control+Alt+A';this.registeredShortcut=null;
    try{this.shortcut=normalizeShortcut(JSON.parse(fs.readFileSync(path.join(directory,'preferences.json'),'utf8')).shortcut);}catch{}
    this.configureShortcut(this.shortcut,false);
  }
  image(value) {
    if(typeof value!=='string'||value.length>28*1024*1024||!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value))throw Error('请选择 PNG、JPG 或 WebP 图片');
    const image=this.electron.nativeImage.createFromDataURL(value),size=image.getSize();
    if(image.isEmpty()||size.width*size.height>40000000)throw Error('图片无法打开或尺寸过大');
    return image;
  }
  trusted(event,win,url) {return win&&!win.isDestroyed()&&event.sender===win.webContents&&event.senderFrame===win.webContents.mainFrame&&event.senderFrame?.url===url;}
  register() {
    const {ipcMain}=this.electron;this.channels=[];
    const handle=(name,fn)=>{this.channels.push(name);ipcMain.handle(name,fn);};
    handle('island:images',(event,action,payload,...extra)=>{
      if(!this.trusted(event,this.getWindow(),this.entryURL)||extra.length)throw Error('Image request rejected');
      if(action==='recover-picker'&&payload===undefined)return this.chooseArchived();
      if(action==='recover'&&payload===undefined)return this.recoverLast();
      if(action==='capture'&&payload===undefined)return this.capture();
      if(action==='settings'&&payload===undefined)return this.shortcutState();
      if(action==='shortcut'&&typeof payload==='string')return this.configureShortcut(payload);
      if(action==='paste'&&payload===undefined){const image=this.electron.clipboard.readImage();if(image.isEmpty())return null;return {dataUrl:image.toDataURL(),name:'粘贴图片.png'};}
      if(action==='pin'&&payload&&typeof payload.title==='string'&&typeof payload.atCursor==='boolean')return this.pin(payload);
      if(action==='theme'&&THEMES.includes(payload)){this.theme=payload;for(const note of this.notes.values()){note.theme=payload;note.win.webContents.send('image:view',this.noteView(note));}this.saveSoon();return true;}
      throw Error('Image request rejected');
    });
    handle('image:action',async(event,action,payload,...extra)=>{
      if(extra.length)throw Error('Image action rejected');
      for(const choice of this.choices.values())if(this.trusted(event,choice.win,this.choiceURL))return this.choiceAction(choice,action,payload);
      const job=this.captureJob;
      if(job&&this.trusted(event,job.win,this.viewURL)){
        if(action==='ready'&&payload===undefined)return {kind:'capture',image:job.image.toDataURL(),imageSize:job.image.getSize(),theme:this.theme};
        if(action==='cancel'&&payload===undefined){this.finishCapture(null);return true;}
        if(action==='select'){
          const image=job.image.crop(cropRect(payload,job.image.getSize())),result={dataUrl:image.toDataURL(),name:`截图-${new Date().toISOString().replace(/[:.]/g,'-')}.png`},d=job.display.bounds;
          const pinned=this.pin({dataUrl:result.dataUrl,title:result.name,atCursor:false},{x:d.x+payload.x*d.width,y:d.y+payload.y*d.height,width:payload.width*d.width,height:payload.height*d.height});
          this.finishCapture({...result,pinned:true,noteId:pinned.id});return true;
        }
      }
      const note=[...this.notes.values()].find(n=>this.trusted(event,n.win,this.viewURL));
      if(!note)throw Error('Image action rejected');
      if(action==='viewport'){
        if(!payload||!['zoom','x','y'].every(k=>Number.isFinite(payload[k]))||payload.zoom<.1||payload.zoom>20||Math.abs(payload.x)>50||Math.abs(payload.y)>50)throw Error('Image viewport rejected');
        note.viewport={zoom:payload.zoom,x:payload.x,y:payload.y};this.fitNote(note);this.saveSoon();return this.noteGeometry(note);
      }
      if(action==='gesture-start'&&['move','n','s','w','e','nw','ne','sw','se'].includes(payload)){note.gesture={kind:payload,point:this.electron.screen.getCursorScreenPoint(),bounds:note.win.getContentBounds(),viewport:{...note.viewport}};return true;}
      if(action==='copy-visible'){
        const rect=cropRect(payload,note.image.getSize(),1);
        this.electron.clipboard.writeImage(note.image.crop(rect));return {message:'已复制可见区域'};
      }
      if(['attach-visible','translate-region','tasks-region'].includes(action)){
        const original=note.image,size=original.getSize(),rect=cropRect(payload,size,1),cropRegion=[rect.x/size.width,rect.y/size.height,rect.width/size.width,rect.height/size.height];
        if(action==='attach-visible'){await this.onImage({mode:'attach',bytes:new Uint8Array(original.toPNG()),name:note.title,cropRegion});return {message:'请在岛内确认任务'};}
        const crop=original.crop(rect),tasks=action==='tasks-region';
        await this.onImage({mode:tasks?'tasks':'translate',name:note.title,bytes:new Uint8Array(crop.toPNG()),original:new Uint8Array(original.toPNG()),cropRegion,automatic:false});
        return {message:'已递交选区'};
      }
      if(action==='export-cover'){
        const copy=this.image(payload),size=copy.getSize(),source=note.image.getSize();if(size.width!==source.width||size.height!==source.height)throw Error('副本尺寸无效');
        if(!await this.choose(note.win,{kind:'ask',heading:'检查遮盖后的副本',title:note.title,preview:this.preview(copy),confirm:'另存副本'}))return {message:'已取消'};
        const out=await this.electron.dialog.showSaveDialog(note.win,{title:'保存遮盖副本',defaultPath:path.parse(note.title).name+'-遮盖.png',filters:[{name:'PNG',extensions:['png']}]});if(out.canceled||!out.filePath)return {message:'已取消'};
        await fs.promises.writeFile(out.filePath,copy.toPNG());return {message:'已保存副本'};
      }
      if(action==='apply-mark')return this.applyMark(note,payload);
      if(payload!==undefined)throw Error('Image action rejected');
      if(action==='gesture-update'||action==='gesture-end'){this.updateGesture(note);if(action==='gesture-end'){note.gesture=null;this.saveSoon();}return this.noteGeometry(note);}
      if(action==='gesture-cancel'){if(note.gesture){note.win.setContentBounds(note.gesture.bounds);note.viewport=note.gesture.viewport;}note.bounds=note.win.getContentBounds();note.gesture=null;return this.noteGeometry(note);}
      if(action==='menu'){this.contextMenu(note);return true;}
      if(action==='ready'){const value={...this.noteView(note),initialTool:note.initialTool};note.initialTool=null;return value;}
      return this.noteAction(note,action);
    });
  }
  applyMark(note,data){
    const image=this.image(data),size=image.getSize(),old=note.image.getSize();
    if(size.width!==old.width||size.height!==old.height)throw Error('图片尺寸已变化');
    const original=note.image.toPNG();
    this.replacePixels(note,image);note.undoPng=original;
    return this.noteView(note);
  }
  replacePixels(note,image){
    const file=path.join(this.directory,note.id+'.png'),temp=file+'.tmp';
    fs.writeFileSync(temp,image.toPNG());fs.renameSync(temp,file);note.image=image;
  }
  choose(parent,model){
    if(this.quitting||!parent||parent.isDestroyed())return Promise.resolve(null);
    const active=this.choices.get(parent);
    if(active){active.win.focus();return Promise.resolve(null);}
    const area=this.electron.screen.getDisplayMatching(parent.getBounds()).workArea;
    const win=this.createWindow({parent,modal:true,width:Math.min(420,area.width),height:Math.min(model.kind==='history'?340:300,area.height),resizable:true,minWidth:220,minHeight:160,title:model.heading,backgroundColor:'#202126'},this.choiceFile);
    return new Promise(resolve=>{
      const choice={win,model:{...model,theme:this.theme},answer:null};
      this.choices.set(parent,choice);
      win.once('ready-to-show',()=>{if(!win.isDestroyed()){win.show();win.focus();}});
      win.once('closed',()=>{this.choices.delete(parent);resolve(choice.answer);});
    });
  }
  async choiceAction(choice,action,payload){
    if(action==='ready'&&payload===undefined)return choice.model;
    const history=choice.model.kind==='history',rows=choice.model.rows||[];
    if(action==='thumbnail'&&history&&rows.some(r=>r.id===payload)){
      try{
        const image=await this.electron.nativeImage.createThumbnailFromPath(path.join(this.directory,payload+'.png'),{width:160,height:96});
        return image.isEmpty()?null:image.toDataURL();
      }catch{return null;}
    }
    if(action==='cancel'&&payload===undefined){choice.win.close();return;}
    if(action==='choose'&&(history?rows.some(r=>r.id===payload):payload==='confirm')){
      choice.answer=payload;choice.win.close();return;
    }
    throw Error('选择无效');
  }
  archived(){
    return [...this.savedNotes.values()].filter(r=>!this.notes.has(r.id)).reverse().sort((a,b)=>(b.closedAt||0)-(a.closedAt||0));
  }
  async chooseArchived(){
    const rows=this.archived().filter(r=>fs.existsSync(path.join(this.directory,r.id+'.png'))).map(({id,title,closedAt})=>({id,title,closedAt}));
    if(!rows.length)return 'empty';
    const id=await this.choose(this.getWindow(),{kind:'history',heading:'最近关闭的贴图',rows});
    if(!id||this.quitting)return 'cancelled';
    if(!this.recoverLast(id))throw Error('这张贴图已打开或已移除');
    return 'restored';
  }
  preview(image){
    const {width,height}=image.getSize(),scale=Math.min(1,450/width,250/height);
    return image.resize({width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))}).toDataURL();
  }
  async askWithPicture(note){
    if(!this.onImage)throw Error('问一问暂不可用');
    const original=note.image,limit=8*1024*1024;
    let png=original.toPNG();
    if(png.length>limit){
      let size=original.getSize(),copy;
      do{
        const scale=Math.min(.8,Math.sqrt(limit/png.length)*.93);
        size={width:Math.max(1,Math.floor(size.width*scale)),height:Math.max(1,Math.floor(size.height*scale))};
        copy=original.resize({...size,quality:'best'});png=copy.toPNG();
      }while(png.length>limit&&(size.width>1||size.height>1));
      if(png.length>limit)throw Error('图片副本仍超过 8 MB');
      const ok=await this.choose(note.win,{kind:'ask',heading:'使用缩小副本',title:note.title,preview:this.preview(copy),detail:size.width+' × '+size.height+' px · '+(png.length/1024/1024).toFixed(1)+' MB',confirm:'放入对话'});
      if(!ok||this.quitting||note.win.isDestroyed())return;
      if(original!==note.image)throw Error('贴图已更改，请重新选择');
    }
    await this.onImage({mode:'ask',name:note.title,bytes:new Uint8Array(png)});
    return {message:'已放入待发送区'};
  }

  recoverLast(selectedId){
    if(this.notes.size>=12)throw Error('请先关闭一张贴图');
    const rows=this.archived().filter(r=>!selectedId||r.id===selectedId);
    for(const row of rows){
      const file=path.join(this.directory,row.id+'.png');if(!fs.existsSync(file))continue;
      const image=this.image('data:image/png;base64,'+fs.readFileSync(file).toString('base64'));
      this.openNote({...row,image});this.save();return true;
    }
    return false;
  }
  async noteAction(note,action){
      if(note.win.isDestroyed())return;
      if(action==='ask')return this.askWithPicture(note);
      if(action==='translate'||action==='tasks'){if(!this.onImage)throw Error('截图助手暂不可用');await this.onImage({bytes:new Uint8Array(note.image.toPNG()),name:note.title,noteId:note.id,mode:action,automatic:false});return {message:'已发送到灵动岛'};}
      if(action==='discard'){
        const original=note.image;
        const ok=await this.choose(note.win,{kind:'discard',heading:'永久移除这张贴图？',title:note.title,preview:this.preview(original),confirm:'永久移除'});
        if(!ok||this.quitting||note.win.isDestroyed())return;
        if(original!==note.image)throw Error('贴图已更改，请重新确认');
        fs.rmSync(path.join(this.directory,note.id+'.png'),{force:true});note.discard=true;
      }
      if(action==='close'||action==='discard'){note.win.close();return true;}
      if(action==='undo-mark'){
        if(!note.undoPng)return {message:'没有可撤销的标注'};
        this.replacePixels(note,this.electron.nativeImage.createFromBuffer(note.undoPng));note.undoPng=null;
        return this.noteView(note);
      }
      if(action==='copy'){this.electron.clipboard.writeImage(note.image);return {message:'已复制图片'};}
      if(action==='pin'){note.pinned=!note.pinned;note.win.setAlwaysOnTop(note.pinned,'floating');this.save();return this.noteView(note);}
      if(action==='save'){
        const result=await this.electron.dialog.showSaveDialog(note.win,{title:'保存贴图',defaultPath:note.title.replace(/\.[^.]+$/,'')+'.png',filters:[{name:'PNG 图片',extensions:['png']}]});
        if(result.canceled||!result.filePath)return {message:'已取消保存'};
        await fs.promises.writeFile(result.filePath,note.image.toPNG());return {message:'已保存图片'};
      }
      if(action==='reset'){note.viewport={zoom:1,x:0,y:0};const b=note.win.getContentBounds(),s=note.image.getSize();note.fitScale=Math.min(b.width/s.width,b.height/s.height);this.fitNote(note);this.save();return {...this.noteView(note),resetView:true};}
      throw Error('Image action rejected');
  }
  contextMenu(note){
    const markOptions=()=>({width:note.penWidth??3,palette:note.markPalette??'classic',continuous:!!note.continuousMark});
    const updateMark=()=>note.win.webContents.send('image:view',{markOptions:markOptions()});
    const run=action=>{void this.noteAction(note,action).then(value=>{if(value&&typeof value==='object'&&!note.win.isDestroyed())note.win.webContents.send('image:view',value);}).catch(()=>{if(!note.win.isDestroyed())note.win.webContents.send('image:view',{message:'操作未完成，请重试'});});};
    this.electron.Menu.buildFromTemplate([
      {label:'附到当前任务 · 标记阅读位置',click:()=>note.win.webContents.send('image:view',{attachVisible:true})},{label:'选区操作',submenu:[['翻译选区','translate-region'],['从选区生成待办','tasks-region'],['遮盖并导出副本','cover-export']].map(([label,tool])=>({label,click:()=>note.win.webContents.send('image:view',{tool})}))},{label:'用这张图问一问',click:()=>run('ask')},{label:'翻译',click:()=>run('translate')},{label:'生成待办',click:()=>run('tasks')},{type:'separator'},
      {label:'标注',submenu:[
        ...[['圈重点','outline'],['高亮','highlight'],['箭头','arrow'],['遮挡','cover']].map(([label,tool])=>({label,click:()=>note.win.webContents.send('image:view',{tool,...markOptions()})})),
        {label:'撤销上一笔',accelerator:'Ctrl+Z',enabled:!!note.undoPng,click:()=>run('undo-mark')},{type:'separator'},{label:'连续标注',type:'checkbox',checked:!!note.continuousMark,click:item=>{note.continuousMark=item.checked;updateMark();}},
        {label:'配色',submenu:[['经典','classic'],['深色','dark'],['浅色','light']].map(([label,palette])=>({
          label,type:'radio',checked:palette===markOptions().palette,click:()=>{note.markPalette=palette;updateMark();}
        }))},
        {label:'框与箭头线宽',submenu:[['细',1.5],['标准',3],['粗',6]].map(([label,width])=>({
          label,type:'radio',checked:width===markOptions().width,click:()=>{note.penWidth=width;updateMark();}
        }))}
      ]},
      {label:'复制图片',click:()=>run('copy')},{label:'复制可见区域',click:()=>note.win.webContents.send('image:view',{copyVisible:true})},{label:'下载图片…',click:()=>run('save')},{type:'separator'},
      {label:'始终置顶',type:'checkbox',checked:note.pinned,click:()=>run('pin')},{label:'图片复位',click:()=>run('reset')},
      {type:'separator'},{label:'直接拖动窗口 · 双击后拖动图片',enabled:false},{label:'滚轮缩放 · Ctrl 左右 · Shift 上下',enabled:false},
      {type:'separator'},{label:'关闭贴图',click:()=>run('close')},{label:'移除且不留历史',click:()=>run('discard')}
    ]).popup({window:note.win});
  }
  updateGesture(note){
    const g=note.gesture;if(!g)return;const p=this.electron.screen.getCursorScreenPoint(),dx=p.x-g.point.x,dy=p.y-g.point.y,b={...g.bounds};
    if((g.dx??0)===dx&&(g.dy??0)===dy)return;g.dx=dx;g.dy=dy;
    const size=note.image.getSize(),maxWidth=Math.max(32,Math.floor(size.width*note.fitScale*note.viewport.zoom)),maxHeight=Math.max(24,Math.floor(size.height*note.fitScale*note.viewport.zoom));
    if(g.kind==='move'){b.x+=dx;b.y+=dy;}else{
      if(g.kind.includes('e'))b.width=Math.min(maxWidth,Math.max(32,b.width+dx));
      if(g.kind.includes('s'))b.height=Math.min(maxHeight,Math.max(24,b.height+dy));
      if(g.kind.includes('w')){b.width=Math.min(maxWidth,Math.max(32,g.bounds.width-dx));b.x=g.bounds.x+g.bounds.width-b.width;}
      if(g.kind.includes('n')){b.height=Math.min(maxHeight,Math.max(24,g.bounds.height-dy));b.y=g.bounds.y+g.bounds.height-b.height;}
    }
    const area=this.electron.screen.getDisplayMatching(b).workArea;note.win.setContentBounds(fitBounds(b,area));note.bounds=note.win.getContentBounds();
    note.viewport=boundViewport(note.viewport,size,note.fitScale,note.bounds);
  }
  noteGeometry(note){return{viewport:{...note.viewport},bounds:{...note.bounds}};}
  fitNote(note){
    const bounds=note.win.getContentBounds(),size=note.image.getSize(),result=frameImage(bounds,size,note.fitScale,note.viewport,this.electron.screen.getDisplayMatching(bounds).workArea);
    if(['width','height','x','y'].some(k=>bounds[k]!==result.bounds[k]))note.win.setContentBounds(result.bounds);
    note.bounds=note.win.getContentBounds();note.viewport=boundViewport(result.viewport,size,note.fitScale,note.bounds);
  }
  shortcutState(){return{shortcut:this.shortcut,active:this.registeredShortcut===this.shortcut,message:this.registeredShortcut===this.shortcut?'快捷键已启用':'快捷键被占用或不可用，请换一个组合'};}
  configureShortcut(value,persist=true){
    let next;try{next=normalizeShortcut(value);}catch(error){return{...this.shortcutState(),ok:false,message:error.message};}
    if(this.registeredShortcut===next)return{...this.shortcutState(),ok:true};
    let registered=false;try{registered=this.electron.globalShortcut?.register(next,()=>{if(this.captureJob)return;void this.capture().then(result=>{const win=this.getWindow();if(result&&win&&!win.isDestroyed())win.webContents.send('island:image-captured',result);}).catch(()=>{if(this.electron.Notification?.isSupported())new this.electron.Notification({title:'截图未完成',body:this.notes.size>=12?'请先关闭一张桌面贴图。':'请在临时文件架重试截图。',silent:true}).show();});});}catch{}
    if(!registered)return{...this.shortcutState(),ok:false,message:'这个快捷键被占用，请换一个组合'};
    const previous=this.registeredShortcut;
    if(persist)try{const temp=path.join(this.directory,'preferences.tmp');fs.writeFileSync(temp,JSON.stringify({shortcut:next}),'utf8');fs.renameSync(temp,path.join(this.directory,'preferences.json'));}catch{this.electron.globalShortcut.unregister(next);return{...this.shortcutState(),ok:false,message:'快捷键未能保存，请重试'};}
    if(previous)this.electron.globalShortcut.unregister(previous);this.registeredShortcut=next;this.shortcut=next;return{...this.shortcutState(),ok:true};
  }
  createWindow(options,file=this.viewFile) {
    const win=new this.electron.BrowserWindow({...options,frame:false,show:false,skipTaskbar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false}});
    win.setMenu(null);win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    win.webContents.on('will-navigate',(e,url)=>{if(url!==pathToFileURL(file).href)e.preventDefault();});
    win.webContents.session.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
    win.loadFile(file);return win;
  }
  keepHidden(win) {
    if(this.captureJob)this.captureJob.visible=this.captureJob.visible.filter(item=>item!==win);
  }
  async capture() {
    if(this.captureJob)throw Error('请先完成当前截图');
    if(this.notes.size>=12)throw Error('桌面贴图较多，请先关闭一张');
    const job={win:null,image:null,visible:[],resolve:null};this.captureJob=job;
    const {screen,desktopCapturer}=this.electron;
    try{
      const display=screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
      job.display=display;
      this.onCaptureChange?.();
      for(const win of [this.getWindow(),...[...this.notes.values()].map(n=>n.win),...[...this.choices.values()].map(c=>c.win)])if(win&&!win.isDestroyed()&&win.isVisible()){job.visible.push(win);win.hide();}
      await new Promise(r=>setTimeout(r,180));
      if(this.quitting||this.captureJob!==job)throw Error('截图已结束');
      const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:Math.min(8192,Math.round(display.bounds.width*display.scaleFactor)),height:Math.min(8192,Math.round(display.bounds.height*display.scaleFactor))},fetchWindowIcons:false});
      if(this.quitting||this.captureJob!==job)throw Error('截图已结束');
      const source=sources.find(s=>s.display_id===String(display.id))||(sources.length===1?sources[0]:null);
      if(!source||source.thumbnail.isEmpty())throw Error('无法截取当前显示器，请稍后重试');
      // NativeImage can carry multiple DPI representations. Crop the same pixel grid the overlay displays.
      const reps=source.thumbnail.getScaleFactors?.()||[1],factor=Math.max(1,...reps);
      job.image=factor===1?source.thumbnail:this.electron.nativeImage.createFromBuffer(source.thumbnail.toPNG({scaleFactor:factor}));
      const result=new Promise(resolve=>job.resolve=resolve);
      job.win=this.createWindow({...display.bounds,alwaysOnTop:true,resizable:false,movable:false,thickFrame:false,fullscreenable:false,backgroundColor:'#111111',title:'框选截图'});
      job.win.setContentBounds(display.bounds);
      job.win.setAlwaysOnTop(true,'screen-saver');job.win.once('ready-to-show',()=>{if(!job.win.isDestroyed()){job.win.show();job.win.focus();}});
      job.win.on('closed',()=>{if(this.captureJob===job)this.finishCapture(null);});
      return await result;
    }catch(error){if(this.captureJob===job)this.finishCapture(null);throw error;}
  }
  finishCapture(result) {
    const job=this.captureJob;if(!job)return;this.captureJob=null;
    if(job.win&&!job.win.isDestroyed())job.win.destroy();
    if(!this.quitting)for(const win of job.visible)if(!win.isDestroyed())win.showInactive();
    if(!this.quitting)this.onCaptureChange?.();
    // Restore the old windows first. A newly loaded note must not appear behind
    // them, or become part of another screen capture while it is in progress.
    if(!this.quitting)for(const note of this.notes.values())if(note.revealPending)this.revealNote(note);
    job.resolve?.(result);
    if(result?.noteId&&!this.quitting&&this.onImage){const note=this.notes.get(result.noteId);if(note)Promise.resolve().then(()=>this.onImage({bytes:new Uint8Array(note.image.toPNG()),name:note.title,noteId:note.id,mode:'tasks',automatic:true})).catch(error=>{if(!note.win.isDestroyed())note.win.webContents.send('image:view',{message:error.message||'待办草稿未能生成，可从右键重试'});});}
  }
  pin(payload,preferredBounds) {
    if(this.notes.size>=12)throw Error('桌面贴图较多，请先关闭一张');
    const {screen}=this.electron,point=screen.getCursorScreenPoint(),main=this.getWindow(),bounds=main?.getBounds();
    if(payload.atCursor&&bounds&&point.x>=bounds.x&&point.x<=bounds.x+bounds.width&&point.y>=bounds.y&&point.y<=bounds.y+bounds.height)return {cancelled:true};
    const image=this.image(payload.dataUrl),size=image.getSize(),area=preferredBounds?screen.getDisplayMatching(preferredBounds).workArea:screen.getDisplayNearestPoint(point).workArea;
    const width=Math.min(420,area.width*.6),height=Math.min(area.height*.7,width*size.height/size.width);
    const note={initialTool:['translate-region','tasks-region'].includes(payload.tool)?payload.tool:null,id:randomUUID(),title:payload.title.replace(/[\x00-\x1f\x7f]/g,'').slice(0,100)||'图片便签',image,pinned:true,theme:this.theme,viewport:{zoom:1,x:0,y:0},bounds:fitBounds(preferredBounds||{width,height,...(payload.atCursor?{x:point.x-40,y:point.y-20}:{})},area)};
    fs.writeFileSync(path.join(this.directory,note.id+'.png'),image.toPNG());
    try{this.openNote(note);this.save();}catch(error){note.win?.destroy();this.notes.delete(note.id);try{fs.unlinkSync(path.join(this.directory,note.id+'.png'));}catch{}throw error;}
    return {id:note.id};
  }
  noteView(note){return {kind:'note',canUndo:!!note.undoPng,image:note.image.toDataURL(),imageSize:note.image.getSize(),fitScale:note.fitScale,title:note.title,pinned:note.pinned,theme:note.theme,viewport:note.viewport};}
  revealNote(note){
    if(this.quitting||this.captureJob||!note.ready||note.win.isDestroyed())return;
    note.win.setAlwaysOnTop(note.pinned,'floating');
    note.win.showInactive();note.win.moveTop();note.revealPending=false;
  }
  openNote(note) {
    const area=this.electron.screen.getDisplayMatching(note.bounds).workArea;note.bounds=fitBounds(note.bounds,area);
    const size=note.image.getSize();if(!Number.isFinite(note.fitScale)||note.fitScale<=0||note.fitScale>100)note.fitScale=Math.min(note.bounds.width/size.width,note.bounds.height/size.height);
    note.fitScale=Math.max(note.fitScale,33/(size.width*20),25/(size.height*20));
    const fitted=frameImage(note.bounds,size,note.fitScale,note.viewport,area);note.bounds=fitted.bounds;note.viewport=fitted.viewport;
    const win=this.createWindow({...note.bounds,minWidth:32,minHeight:24,alwaysOnTop:note.pinned,resizable:true,thickFrame:false,hasShadow:false,backgroundColor:'#17171c',title:note.title});win.setContentBounds(note.bounds);note.win=win;note.bounds=win.getContentBounds();note.viewport=boundViewport(note.viewport,size,note.fitScale,note.bounds);this.notes.set(note.id,note);
    note.ready=false;note.revealPending=true;
    win.setAlwaysOnTop(note.pinned,'floating');win.once('ready-to-show',()=>{note.ready=true;this.revealNote(note);});
    const remember=()=>{note.bounds=win.getContentBounds();this.saveSoon();};win.on('move',remember);win.on('resize',remember);
    win.on('closed',()=>{if(this.quitting)return;this.notes.delete(note.id);
      if(note.discard){this.savedNotes.delete(note.id);try{this.save();}catch{console.warn('Picture history could not be saved.');}return;}
      const {id,title,bounds,pinned,theme,viewport,fitScale}=note;
      this.savedNotes.set(id,{id,title,bounds,pinned,theme,viewport,fitScale,closedAt:Date.now()});
      try{this.save();}catch{console.warn('Picture history could not be saved.');}});
  }
  saveSoon(){clearTimeout(this.timer);this.timer=setTimeout(()=>{try{this.save();}catch{console.warn('Picture note positions could not be saved.');}},250);this.timer.unref?.();}
  save(){
    clearTimeout(this.timer);
    // Archived images stay on disk, but only this session's notes own windows.
    const saved=new Map(this.savedNotes);
    for(const {id,title,bounds,pinned,theme,viewport,fitScale} of this.notes.values())saved.set(id,{id,title,bounds,pinned,theme,viewport,fitScale,...(this.quitting?{closedAt:Date.now()}:{})});
    const expired=[...saved.values()].reverse().filter(n=>Number.isFinite(n.closedAt)&&(this.quitting||!this.notes.has(n.id))).sort((a,b)=>b.closedAt-a.closedAt).slice(20);
    for(const n of expired)saved.delete(n.id);
    const rows=[...saved.values()];
    const temp=path.join(this.directory,'notes.tmp');fs.writeFileSync(temp,JSON.stringify(rows),'utf8');fs.renameSync(temp,path.join(this.directory,'notes.json'));this.savedNotes=saved;
    for(const n of expired){try{fs.unlinkSync(path.join(this.directory,n.id+'.png'));}catch{}}
  }
  loadSavedNotes(){
    let rows;try{rows=JSON.parse(fs.readFileSync(path.join(this.directory,'notes.json'),'utf8'));}catch{return;}
    if(!Array.isArray(rows))return;
    // Never decode archived screenshots or open windows during application startup.
    let migrated=false;
    for(const row of rows){
      if(!row||typeof row.id!=='string'||!/^[-0-9a-f]{36}$/.test(row.id)||typeof row.title!=='string')continue;
      const {id,title,bounds,pinned,theme,viewport,fitScale}=row;
      let closedAt=row.closedAt;
      if(!Number.isFinite(closedAt)){
        migrated=true;
        try{closedAt=fs.statSync(path.join(this.directory,id+'.png')).mtimeMs;}catch{continue;}
      }
      this.savedNotes.set(id,{id,title,bounds,pinned,theme,viewport,fitScale,closedAt});
    }
    if(migrated)try{this.save();}catch{console.warn('Picture history migration could not be saved.');}
  }
  close(){this.quitting=true;for(const c of this.choices.values())if(!c.win.isDestroyed())c.win.destroy();this.finishCapture(null);if(this.registeredShortcut)this.electron.globalShortcut.unregister(this.registeredShortcut);clearTimeout(this.timer);try{this.save();}catch{}for(const note of this.notes.values())note.win.destroy();for(const name of this.channels)this.electron.ipcMain.removeHandler(name);}
}
module.exports={ImageService};
