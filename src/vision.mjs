import { uiText } from './locale.mjs';
import { appendDraftSchedule } from './draft-schedule.mjs';
import { IMAGE_LANGUAGES, parseImageResult } from './vision-model.mjs';

export function createVision({document,core,api,onChange,onOpen,onConfigure,onAdded}){
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(text,fn,cls='ow-button')=>{const b=el('button',cls,text);b.type='button';b.onclick=()=>Promise.resolve().then(fn).catch(e=>core.toast(e.message));return b;};
 const field=(name,input)=>{const label=el('label','ow-field');label.append(el('span','',name),input);return label;};
 const select=(pairs,value,label)=>{const s=el('select');s.setAttribute('aria-label',label);for(const [v,t]of pairs){const o=el('option','',t);o.value=v;s.append(o);}s.value=value;return s;};
 const languageKey='island-vision-target-language';
 const validLanguage=value=>IMAGE_LANGUAGES.some(([code])=>code===value);
 let preferredLanguage='zh-CN';
 try{const stored=document.defaultView.localStorage.getItem(languageKey);if(validLanguage(stored))preferredLanguage=stored;}catch{}
 let jobs=[],selected='',priorityId='',config={},running=null,disposed=false,revision=0;
 const changed=()=>{if(disposed)return;const carry=jobs.some(j=>!j.closing&&j.cropRegion&&!j.halted&&!j.added.length&&j.status!=='error'&&(j.mode==='tasks'||!j.translation));document.defaultView.islandDesktop?.shelf?.setParcelHint?.('vision',carry?'截图选区待确认':'');onChange?.();};
 async function refresh(event={}){
  if(!api?.imageList)return;const rev=++revision;
  const [items,c]=await Promise.all([api.imageList(),api.config()]);if(disposed||rev!==revision)return;config=c;
  const previous=new Map(jobs.map(j=>[j.id,j]));jobs=items.map(info=>{
   if(previous.has(info.id))return previous.get(info.id);
   const language=info.result?.mode==='translate'&&validLanguage(info.result.language)?info.result.language:preferredLanguage;
   const job={...info,language,halted:info.cancelled===true,status:info.cancelled?'cancelled':info.attempted?'error':info.cropRegion?'idle':'queued',error:info.error||'上次处理未完成，可重试',drafts:[],translation:null,translations:new Map(),corrected:info.result?.sourceText??null,added:[],projectId:'',retry:false};
   if(info.result&&!info.cancelled){try{accept(job,info.result.text);job.status='ready';}catch(e){job.error=e.message;}}
   const added=core.snapshot().todos.filter(t=>t.sourceImageId===job.id).map(t=>t.id);if(added.length){job.added=added;job.drafts=[];job.status='ready';}
   return job;
  });
  for(const old of previous.values())if(!jobs.includes(old)&&old.url)document.defaultView.URL.revokeObjectURL(old.url);
  if(!jobs.some(j=>j.id===priorityId&&j.status==='queued'))priorityId='';
  if(event.id&&!event.automatic&&jobs.some(j=>j.id===event.id))selected=event.id;if(!jobs.some(j=>j.id===selected))selected=jobs[0]?.id||'';
  changed();if(event.id&&!event.automatic)onOpen?.();pump();
 }
 function accept(job,text){const result=parseImageResult(text,job.mode);if(job.mode==='translate'){if(job.corrected!==null)result.original=job.corrected;result.translatedFrom=result.original;job.translation=result;job.translations.set(job.language,result);}else if(job.edited&&job.drafts.length)job.proposed=result;else job.drafts=result;job.error='';}
 function isRunnable(job){return !job.closing&&job.status==='queued'&&config.enabled&&(!job.automatic||config.autoCaptureTasks||job.retry);}
 function pump(){
  if(running||disposed)return running;
  running=(async()=>{while(!disposed){
   const job=jobs.find(j=>j.id===priorityId&&isRunnable(j))||jobs.find(isRunnable);if(!job)break;
   if(job.id===priorityId)priorityId='';
   job.status='processing';job.halted=false;changed();
   try{const result=await api.vision({id:job.id,mode:job.mode,language:job.mode==='translate'?job.language:'zh-CN',retry:job.retry,...(job.mode==='translate'&&job.corrected!==null?{sourceText:job.corrected}:{})});if(disposed||!jobs.includes(job)||job.halted)continue;accept(job,result.text);job.status='ready';core.toast(job.mode==='translate'?uiText('翻译已完成'):uiText('待办草稿已就绪'));}
   catch(e){if(jobs.includes(job)&&!(job.halted&&job.status==='queued')){job.status=job.halted?'cancelled':'error';job.error=e.message||'处理失败，请重试';}}
   finally{changed();}
  }})().finally(()=>{running=null;});return running;
 }
 async function close(job){job.halted=true;job.closing=true;changed();try{await api.imageDismiss(job.id);}catch(e){job.closing=false;job.status='error';job.error='关闭未成功，请重试';changed();throw e;}if(job.url)document.defaultView.URL.revokeObjectURL(job.url);jobs=jobs.filter(j=>j!==job);if(priorityId===job.id)priorityId='';if(selected===job.id)selected=jobs[0]?.id||'';changed();}
 async function preview(job){if(job.url||job.previewPending||job.previewFailed)return;job.previewPending=true;
  try{const image=await api.imageRead(job.id);if(!jobs.includes(job)||disposed)return;job.url=document.defaultView.URL.createObjectURL(new document.defaultView.Blob([image.bytes],{type:image.type}));}
  catch{job.previewFailed=true;}finally{job.previewPending=false;changed();}
 }
 async function retry(job){
  if(job.cropRegion){
   const img=document.querySelector('.ow-vision-preview img');
   if(!job.url||img?.src!==job.url)throw Error(uiText('请先检查选区预览'));
   await img.decode?.();
   if(disposed||job.id!==selected||job.closing)return;
  }
  if(job.checking||job.status==='processing'||isRunnable(job))return;
  if(job.mode==='translate'&&job.corrected!==null&&!job.corrected.trim())throw Error('请填写原文再重译');
  job.checking=true;
  try{config=await api.config();if(disposed||job.closing||!jobs.includes(job)||job.status==='processing')return;if(!config.enabled){onConfigure();return;}job.retry=true;job.status='queued';job.error='';changed();pump();}
  finally{job.checking=false;}
 }
 async function add(job){
  if(job.saving||job.added.length||job.proposed||['processing','queued'].includes(job.status)||job.closing)return;job.saving=true;document.defaultView.officeInteractionBusy=true;changed();try{
  const selectedDrafts=job.drafts.filter(d=>d.selected).map(d=>({...d}));if(!selectedDrafts.length)throw Error('请选择待办');
  if(selectedDrafts.some(d=>!d.text.trim()))throw Error('请填写待办名称');
  if(selectedDrafts.some(d=>d.dueTime&&!d.dueDate))throw Error(uiText('请为带时间的草稿选择日期'));
  const source=await api.imageRetain(job.id);
  const result=core.action('task-batch',{chain:job.chain===true,items:selectedDrafts.map(d=>({text:d.text,dueDate:d.dueDate,dueTime:d.dueTime,notes:d.notes,sourceQuote:d.quote,projectId:job.projectId,sourceImageId:job.id,sourceAttachmentId:source.id,sourceRegion:mapRegion(job.cropRegion,d.sourceRegion),readingRegions:job.cropRegion?{[source.id]:job.cropRegion}:undefined,attachments:[source.id]}))});
  if(!result.ok)throw Error(result.error);job.added=result.todos.map(t=>t.id);job.confirmedDrafts=new Map(job.added.map((id,i)=>[id,selectedDrafts[i]]));job.drafts=[];changed();core.toast(uiText("已添加 {0} 条待办", result.todos.length));
  }finally{job.saving=false;document.defaultView.officeInteractionBusy=false;changed();}
 }
 let viewer=null;
 function mapRegion(outer,inner){if(!outer||!inner)return inner;const [x,y,w,h]=outer;return [x+w*inner[0],y+h*inner[1],w*inner[2],h*inner[3]];}
 function unmapRegion(outer,region){
  if(!outer||!region)return region;
  const [x,y,w,h]=outer;return [(region[0]-x)/w,(region[1]-y)/h,region[2]/w,region[3]/h].map(n=>Math.max(0,Math.min(1,n)));
 }
 function openOriginal(job,opener,draft){
  if(viewer||!job.url)return;
  const dialog=el('dialog','ow-image-reader'),bar=el('div','ow-reader-bar'),pane=el('div','ow-reader-pane'),image=el('img');
  const scrollHost=opener.closest('.ow-body')||opener.closest('#office-body'),position=scrollHost?.scrollTop;
  const closeButton=button('×',()=>dialog.close());closeButton.title=uiText('关闭原图');closeButton.setAttribute('aria-label',uiText('关闭原图'));
  const fit=button(uiText('适应窗口'),()=>{const fitted=pane.classList.toggle('fit');fit.textContent=fitted?uiText('原图大小'):uiText('适应窗口');fit.setAttribute('aria-pressed',String(fitted));});
  fit.setAttribute('aria-pressed','false');pane.tabIndex=0;pane.setAttribute('aria-label',uiText('滚动查看原图'));
  image.alt=job.name;image.src=job.url;bar.append(el('strong','',job.name),fit,closeButton);if(draft?.sourceRegion){const frame=el('div','ow-source-frame'),marker=el('span','ow-source-region');const [x,y,w,h]=draft.sourceRegion;Object.assign(marker.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});frame.append(image,marker);pane.classList.add('fit');pane.append(frame);}else pane.append(image);dialog.append(bar,pane);if(draft)dialog.append(el('p','ow-muted',(draft.quote||uiText('无可核对原句'))+(draft.sourceRegion?'':uiText(' · 未定位'))));
  viewer=dialog;dialog.setAttribute('aria-label',uiText('查看截图原图'));document.body.append(dialog);
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();dialog.close();}});
  dialog.addEventListener('close',()=>{viewer=null;dialog.remove();const target=opener.isConnected?opener:document.querySelector('.ow-vision-enlarge');target?.focus({preventScroll:true});if(scrollHost?.isConnected)scrollHost.scrollTop=position;},{once:true});
  dialog.showModal();pane.focus({preventScroll:true});
 }
 function sourcePicker(toolbar,job){
  if(jobs.length===1){toolbar.append(el('strong','ow-vision-name',job.name));return;}
  const group=el('div','ow-vision-sources'),labels={queued:uiText('待处理'),processing:uiText('处理中'),ready:uiText('已完成'),error:uiText('需重试'),cancelled:uiText('已停止'),idle:uiText('待处理')};
  group.setAttribute('role','group');group.setAttribute('aria-label',uiText('当前截图'));
  jobs.forEach((item,i)=>{
   const state=labels[item.status]||'待处理',tile=button('',()=>{if(selected===item.id)return;selected=item.id;changed();},'ow-vision-source');
   tile.dataset.imageId=item.id;tile.setAttribute('aria-pressed',String(item.id===selected));tile.setAttribute('aria-label',item.name+uiText('，第 ')+(i+1)+uiText(' 张，')+state);tile.title=item.name+' · '+state;
   if(item.url){const img=el('img');img.alt='';img.src=item.url;tile.append(img);}else{tile.append(el('span','ow-vision-fallback',String(i+1)));void preview(item);}
   tile.append(el('small','',state));group.append(tile);
  });
  toolbar.append(group);
 }

 function render(){
  const root=el('section','ow-vision');root.setAttribute('aria-label',uiText('截图处理'));const toolbar=el('div','ow-toolbar');
  if(!jobs.length){root.append(el('p','ow-empty',uiText('暂无待处理截图')));return root;}
  const job=jobs.find(j=>j.id===selected)||jobs[0];sourcePicker(toolbar,job);
  const closeButton=button(uiText('关闭'),()=>close(job));closeButton.title=uiText('关闭本次结果；已添加的待办保留。未添加的结果仅保留在本次会话。');toolbar.append(closeButton);root.append(toolbar);
  const layout=el('div','ow-vision-layout'),previewBox=el('div','ow-vision-preview');if(job.url){
   const image=el('img'),url=job.url;image.alt=job.name;
   image.onerror=()=>{if(!disposed&&jobs.includes(job)&&job.url===url){document.defaultView.URL.revokeObjectURL(url);job.url=null;job.previewFailed=true;changed();}};
   const enlarge=button('',()=>openOriginal(job,enlarge),'ow-vision-enlarge');enlarge.title=uiText('查看原图');enlarge.setAttribute('aria-label',uiText('查看原图'));image.src=url;enlarge.append(image);previewBox.append(enlarge);
  }else if(job.previewFailed){
   previewBox.append(button(uiText('重新加载预览'),()=>{if(!jobs.includes(job)||disposed)return;job.previewFailed=false;void preview(job);changed();}));
  }else{previewBox.append(el('span','ow-muted',uiText('加载图片…')));void preview(job);}
  const content=el('div','ow-vision-content'),actions=el('div','ow-toolbar');
  for(const [mode,label]of [['translate','翻译'],['tasks','待办']]){const b=button(label,()=>{if(job.mode===mode||job.status==='processing')return;job.mode=mode;if(job.status!=='queued')job.status=(mode==='translate'?job.translation:job.drafts.length)?'ready':'idle';job.error='';changed();});b.setAttribute('aria-pressed',String(job.mode===mode));b.disabled=job.status==='processing';actions.append(b);}content.append(actions);
  if(job.cropRegion&&job.status==='idle')content.append(el('p','ow-muted',uiText('仅发送左侧选区')));
  if(!config.enabled){content.append(el('p','ow-muted',uiText('需要配置支持识图的模型')),button(uiText('配置 AI'),onConfigure,'ow-primary'));}
  else{
   if(job.mode==='translate'){const language=select(IMAGE_LANGUAGES,job.language,'翻译为');language.disabled=job.status==='processing';language.onchange=()=>{
    if(!validLanguage(language.value)||job.status==='processing'||language.value===job.language)return;
    job.language=preferredLanguage=language.value;
    try{document.defaultView.localStorage.setItem(languageKey,preferredLanguage);}catch{}
    job.translation=job.translations.get(job.language)||null;if(job.translation)job.status='ready';else if(job.status!=='queued')job.status='idle';job.error='';changed();
   };language.title=uiText('翻译为');language.className='ow-vision-language';actions.append(language);}
   if(job.status==='processing'){const status=el('div','ow-vision-progress');status.setAttribute('role','status');status.append(el('i','ow-vision-pulse'),el('span','',job.mode==='translate'?uiText('正在翻译…'):uiText('正在整理…')),button(uiText('停止'),async()=>{job.halted=true;job.status='cancelled';changed();job.proposed=null;await api.cancelVision(job.id);}));content.append(status);}
   else if(isRunnable(job)){
    const chosen=job.id===priorityId;
    const next=button(chosen?uiText('已排下一张'):uiText('下一张处理'),()=>{if(isRunnable(job)&&jobs.includes(job)){priorityId=job.id;changed();pump();}});
    next.disabled=chosen;actions.append(next);
   }else if(!job.added.length||job.mode==='translate'){actions.append(button(job.mode==='translate'&&job.corrected!==null?uiText('按原文重译'):job.status==='ready'?uiText('重新生成'):job.status==='error'||job.status==='cancelled'?uiText('重试'):job.mode==='translate'?uiText('开始翻译'):uiText('生成草稿'),()=>retry(job),'ow-primary'));if(job.error&&job.status==='error')content.append(el('p','ow-vision-error',job.error));}
  }
  if(job.mode==='translate'&&(job.translation||job.corrected!==null)){
   const pair=el('div','ow-translation-pair');
   let bilingual;
   const syncCopy=()=>{if(!bilingual)return;bilingual.disabled=job.translation.translatedFrom!==(job.corrected??job.translation.original);bilingual.title=bilingual.disabled?uiText('原文已修改，请先更新译文'):uiText('复制原文和译文');};
   for(const [key,label] of [['original','原文'],['translated','译文']]){
    const box=el('div','ow-translation-block'),head=el('div','ow-settings-heading'),text=el('textarea');
    text.value=(key==='original'?job.corrected:null)??job.translation?.[key]??'';
    text.maxLength=12000;text.setAttribute('aria-label',label);text.readOnly=job.status==='processing'||(key==='translated'&&!job.translation);
    text.oninput=()=>{
     if(key==='original'){
      job.corrected=text.value;
      for(const code of job.translations.keys())if(code!==job.language)job.translations.delete(code);
      const retry=actions.querySelector('.ow-primary');if(retry)retry.textContent=uiText('按原文重译');
     }
     if(job.translation){
      job.translation[key]=text.value;
      if(key==='translated')job.translation.translatedFrom=job.corrected??job.translation.original;
      syncCopy();
     }
    };
    head.append(el('strong','',label),button(uiText('复制'),async()=>{await api.copyText(text.value);core.toast(uiText('已复制'));},'ow-text-button'));
    box.append(head,text);pair.append(box);
   }
   content.append(pair);
   if(job.translation){bilingual=button(uiText('复制双语'),async()=>{
    const language=IMAGE_LANGUAGES.find(([code])=>code===job.language)[1];
    await api.copyText('原文\n'+(job.corrected??job.translation.original)+'\n\n译文（'+language+'）\n'+job.translation.translated);core.toast(uiText('已复制双语'));
   },'ow-text-button');content.append(bilingual);syncCopy();}
  }

  if(job.mode==='tasks'&&job.proposed){const pair=el('div','ow-translation-pair');
   for(const [title,rows,adopt] of [['我的草稿',job.drafts,false],['新识别结果',job.proposed,true]]){const col=el('section','ow-translation-block');col.append(el('strong','',title));for(const d of rows)col.append(el('p','',[d.text,d.dueDate,d.dueTime,d.notes].filter(Boolean).join(' · ')));col.append(button(adopt?uiText('采用新结果'):uiText('保留我的草稿'),()=>{if(adopt){job.drafts=job.proposed;job.edited=false;}job.proposed=null;changed();}));pair.append(col);}content.append(pair);}
  if(job.mode==='tasks'&&!job.proposed&&job.drafts.length){const list=el('div','ow-vision-drafts');for(const [index,draft]of job.drafts.entries()){
   const row=el('div','ow-vision-draft'),head=el('div','ow-fields'),check=el('input');check.type='checkbox';check.checked=draft.selected;check.setAttribute('aria-label',uiText('选择草稿 ')+(index+1));check.onchange=()=>{job.edited=true;draft.selected=check.checked;};
   const title=el('input');title.type='text';title.value=draft.text;title.maxLength=140;title.setAttribute('aria-label',uiText('截图待办名称 ')+(index+1));title.oninput=()=>{job.edited=true;draft.text=title.value;};
   head.append(check,title);appendDraftSchedule(head,draft,index,{dateLabel:'截图待办日期',onEdit:()=>{job.edited=true;}});
   const details=el('details');details.open=draft.expanded===true;details.ontoggle=()=>draft.expanded=details.open;const summary=el('summary','',uiText('备注')),notes=el('textarea');notes.value=draft.notes;notes.maxLength=2000;notes.setAttribute('aria-label',uiText('截图待办备注 ')+(index+1));notes.oninput=()=>{job.edited=true;draft.notes=notes.value;};details.append(summary,notes);const source=button(draft.sourceRegion?uiText('核对原文'):uiText('原文未定位'),()=>openOriginal(job,source,draft));source.disabled=!job.url;details.append(el('p','ow-muted',draft.quote||uiText('无可核对原句')),source);row.append(head,details);list.append(row);
  }content.append(list);const project=select([['','日常待办'],...core.snapshot().projects.filter(p=>!p.archived).map(p=>[p.id,p.name])],job.projectId,'截图待办归属');project.onchange=()=>job.projectId=project.value;const row=el('div','ow-toolbar');const chain=el('input');chain.type='checkbox';chain.checked=!!job.chain;chain.onchange=()=>job.chain=chain.checked;row.append(project,field(uiText('依次执行'),chain),button(uiText('添加选中待办'),()=>add(job),'ow-primary'));content.append(row);}
  else if(job.mode==='tasks'&&job.status==='ready'&&!job.added.length&&!job.proposed)content.append(el('p','ow-muted',uiText('没有识别到可执行的待办')));
  if(job.added.length){if(onAdded)content.append(button(uiText('查看已添加待办'),()=>onAdded(job.added)));content.append(el('p','ow-muted',uiText("已添加 {0} 条待办", job.added.length)));content.append(button(uiText('撤销添加'),()=>{const drafts=core.snapshot().todos.filter(t=>job.added.includes(t.id)).map(t=>({...job.confirmedDrafts?.get(t.id),text:t.text,dueDate:t.dueDate||'',dueTime:t.dueTime||'',notes:t.notes||'',quote:t.sourceQuote||'',sourceRegion:unmapRegion(job.cropRegion,t.sourceRegion),selected:true}));const result=core.action('delete-batch',{ids:job.added});if(!result.ok)throw Error(result.error);job.added=[];job.drafts=drafts;job.mode='tasks';changed();core.toast(uiText('已撤销'));}));}
  layout.append(previewBox,content);root.append(layout);if(job.saving)for(const e of root.querySelectorAll('button,input,select,textarea'))e.disabled=true;return root;
 }
 const unsubscribe=api?.onImage?.(event=>void refresh(event).catch(e=>core.toast(e.message)));
 return {render,refresh,pump,get interactionBusy(){return !!viewer||jobs.some(j=>j.saving);},get count(){return jobs.length;},get idle(){return running||Promise.resolve();},dispose(){disposed=true;document.defaultView.islandDesktop?.shelf?.setParcelHint?.('vision','');viewer?.close();unsubscribe?.();for(const j of jobs)if(j.url)document.defaultView.URL.revokeObjectURL(j.url);void api?.cancelVision?.();}};
}
