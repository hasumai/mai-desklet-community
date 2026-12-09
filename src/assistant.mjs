import { uiText } from './locale.mjs';
import { CHAT_LIMITS, chatUsage, validateChatRequest } from './chat-model.mjs';
import { appendDraftSchedule } from './draft-schedule.mjs';
import { parseImageResult } from './vision-model.mjs';

export function createAssistant({document,core,api,attachments,storeFile,onAdded,canSend=()=>true,onConfigure}){
 let messages=[],summary='',summaryDraft=null,summaryOpen=false,drafts=[],added=[],question='',attachment='',mode='chat',project='',busy=false,uploading=false,serial=0,root=null,error='';
 const win=document.defaultView;
 const draftKey='island-assistant-local-draft';
 let otherTopic=null,topic=1,share='',failedCopy='',chain=false;
 function switchTopic(){
  if(busy||uploading)return;
  const here={messages,summary,summaryDraft,summaryOpen,drafts,added,question,attachment,mode,project,draftSource,selectedPin,share,failedCopy,chain,error,previousChat};
  ({messages,summary,summaryDraft,summaryOpen,drafts,added,question,attachment,mode,project,draftSource,selectedPin,share,failedCopy,chain,error,previousChat}=otherTopic||{messages:[],summary:'',summaryDraft:null,summaryOpen:false,drafts:[],added:[],question:'',attachment:'',mode:'chat',project:'',draftSource:null,selectedPin:null,share:'',failedCopy:'',chain:false,error:'',previousChat:null});
  otherTopic=here;topic=3-topic;saveDraft(question);draw();
 }
 let selectedPin=null,draftStorageFailed=false,previousChat=null,draftSource=null,scrollObserver=null;
 const taskReceipts=new WeakSet();
 function forgetPrevious(){
  previousChat=null;root?.querySelector('.ow-restore-chat')?.remove();
 }
 try{question=(win.localStorage.getItem(draftKey)||'').slice(0,CHAT_LIMITS.message);}catch{}
 function saveDraft(value){
  try{if(value)win.localStorage.setItem(draftKey,value);else win.localStorage.removeItem(draftKey);return true;}catch{return false;}
 }
 function removePin(){if(selectedPin)win.URL.revokeObjectURL(selectedPin.url);selectedPin=null;}
 function attachPin(pin){
  if(busy||!pin?.bytes?.length||pin.bytes.length>8*1024*1024)return false;
  const file=new win.File([new Uint8Array(pin.bytes)],pin.name||'贴图.png',{type:['image/jpeg','image/webp'].includes(pin.type)?pin.type:'image/png'});
  previewImage(file);return true;
 }
 function previewImage(file){
  const url=win.URL.createObjectURL(file);forgetPrevious();
  removePin();attachment='';selectedPin={file,url};error='';draw();
 }
 function pasteImage(event){
  const data=event.clipboardData;
  if(busy||!data||data.getData('text/plain'))return;
  const image=file=>file&&/^image\/(png|jpeg|webp)$/i.test(file.type);
  const file=Array.from(data.files||[]).find(image)||
   Array.from(data.items||[]).find(item=>item.kind==='file'&&image(item))?.getAsFile();
  if(!file)return;
  event.preventDefault();
  if(!file.size||file.size>8*1024*1024){error='图片需为非空文件，最大 8 MB';draw();return;}
  previewImage(file);
 }
 function messageText(){
  if(!question.trim()&&mode==='tasks'&&(attachment||selectedPin))return '请从图片中整理待办';
  return question;
 }
 const feedback=kind=>win.dispatchEvent(new win.CustomEvent('island-workspace-feedback',{detail:{kind,source:'assistant'}}));
 const node=(tag,cls='',text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const execute=fn=>async()=>{try{await fn();}catch(e){error=String(e?.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');draw();}};
 const button=(text,fn,primary=false)=>{const b=node('button',primary?'ow-button ow-primary':'ow-button',text);b.type='button';b.disabled=busy;b.onclick=execute(fn);return b;};
 const input=(type,label,value='',max)=>{const e=node('input');e.type=type;e.value=value;e.setAttribute('aria-label',label);if(max)e.maxLength=max;return e;};
 const select=(items,value,label,fn)=>{const e=node('select');e.setAttribute('aria-label',label);for(const [id,text]of items){const o=node('option','',text);o.value=id;e.append(o);}e.value=value;e.disabled=busy;e.onchange=()=>fn(e.value);return e;};
 function clear(remember=false){
  if(uploading)return;
  previousChat=remember?{messages,summary,summaryDraft,summaryOpen,drafts,added,question,attachment,mode,project,draftSource,
   pin:selectedPin&&{file:selectedPin.file,staged:selectedPin.staged}}:null;
  share='';failedCopy='';chain=false;if(!remember){if(otherTopic?.selectedPin)win.URL.revokeObjectURL(otherTopic.selectedPin.url);otherTopic=null;topic=1;}
  serial++;void Promise.resolve(api?.cancel()).catch(()=>{});busy=false;removePin();saveDraft('');
  messages=[];summary='';summaryDraft=null;summaryOpen=false;drafts=[];added=[];question='';attachment='';error='';draftSource=null;
  draw();if(remember)root?.querySelector('.ow-restore-chat')?.focus({preventScroll:true});
 }
 function restoreChat(){
  if(!previousChat||busy)return;
  const old=previousChat;
  const pin=old.pin&&{...old.pin,url:win.URL.createObjectURL(old.pin.file)};
  ({messages,summary,summaryDraft,summaryOpen,drafts,added,question,attachment,mode,project,draftSource}=old);
  selectedPin=pin;previousChat=null;
  if(!saveDraft(question))core.toast(uiText('恢复的草稿暂时仅保存在当前窗口'));
  draw();root?.querySelector('[data-question-input]')?.focus({preventScroll:true});
 }
 async function request(summarize=false,answer=null){
  if(busy||!canSend())return;if(!summarize&&drafts.length)throw Error('请先添加或放弃当前草稿');
  const text=answer?answer.text:messageText(),pin=answer?null:selectedPin;
  const consent=!answer&&!summarize?share:'';const promptText=consent?text+'\n\n'+consent:text;let source=answer?'':attachment;
  const responseMode=summarize?'summary':answer?'tasks':mode;
  const outgoing=answer?[{role:'user',content:text}]:summarize?messages:[...messages,{role:'user',content:promptText}];
  const p={messages:outgoing,summary:answer?'':summary,mode:responseMode,...(!summarize&&source?{attachment:source}:{})};
  validateChatRequest(p);forgetPrevious();
  const focusOnReply=root?.contains(document.activeElement);const id=++serial;busy=true;error='';draw();
  try{if(!answer&&!summarize)share='';if(!summarize&&pin){if(!pin.staged)pin.staged=(await storeFile(pin.file)).id;if(id!==serial)return;source=p.attachment=pin.staged;}const r=await api.ask(p);if(id!==serial)return;
   failedCopy='';
   if(summarize){if(typeof r.text!=='string'||!r.text.trim()||r.text.length>CHAT_LIMITS.summary)throw Error('摘要过长或无效，可重试或手动整理');summaryDraft=r.text;summaryOpen=true;}
   else{
    if(typeof r.text!=='string'||r.text.length>CHAT_LIMITS.message)throw Error('回复过长，请缩小问题');
    if(responseMode==='tasks'){
     const next=parseImageResult(r.text,'tasks');if(!next.length)throw Error('没有识别到待办，可重试');
     drafts=next.map(d=>({...d,attachment:source}));draftSource=answer;
    }
    if(!answer){
     const reply={role:'assistant',content:responseMode==='tasks'?'已整理 '+drafts.length+' 条草稿，请检查后添加。':r.text};
     if(responseMode==='tasks')taskReceipts.add(reply);
     messages.push({role:'user',content:text},reply);question='';attachment='';removePin();saveDraft('');
    }
   }
   }catch(e){if(id===serial){error=String(e.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');const material=pin?.file.name||attachments().find(a=>a.id===source)?.name;failedCopy=[promptText,material&&String(material).split(/[\\/]/).pop()].filter(Boolean).join('\n');}}
  finally{if(id===serial){busy=false;feedback(error?'error':'success');draw();
   if(answer&&!error&&root?.isConnected&&root.getClientRects().length){
    const list=root.querySelector('.ow-drafts');list?.scrollIntoView?.({block:'nearest'});
   }
   if(!answer&&focusOnReply&&root?.isConnected&&root.getClientRects().length&&document.hasFocus()&&document.activeElement===document.body)root.querySelector('[data-question-input]')?.focus({preventScroll:true});}}
 }
 function draftList(expanded){
  const list=node('section','ow-drafts'),toolbar=node('div','ow-draft-tools');
  const options=[['','日常待办'],...core.snapshot().projects.filter(p=>!p.archived).map(p=>[p.id,p.name])];
  const checks=[],titles=[],hints=[];
  const count=node('span','ow-muted');count.setAttribute('role','status');
  const toggle=button('',()=>{
   const selectAll=drafts.some(d=>!d.selected);
   drafts.forEach((d,i)=>{d.selected=selectAll;checks[i].checked=selectAll;});
   syncSelection();
  });
  const submit=button(uiText('添加选中待办'),()=>{
   const invalid=drafts.findIndex(d=>d.selected&&!d.text.trim());
   if(invalid>=0){
    drafts[invalid].invalid=true;markTitle(invalid);
    titles[invalid].focus();return;
   }
   const items=drafts.filter(d=>d.selected).map(d=>({text:d.text.trim(),dueDate:d.dueDate,dueTime:d.dueTime,notes:d.notes,
    projectId:d.projectOverride??project,attachments:d.attachment?[d.attachment]:[]}));
   if(items.some(d=>d.dueTime&&!d.dueDate))throw Error(uiText('请为带时间的草稿选择日期'));
   const available=new Set(core.snapshot().projects.filter(p=>!p.archived).map(p=>p.id));
   if(items.some(item=>item.projectId&&!available.has(item.projectId)))throw Error('草稿所属项目已不可用，请重新选择归属');
   const r=core.action('task-batch',{items,chain});if(!r.ok)throw Error(r.error);
   added=r.todos.map(t=>t.id);drafts=[];draftSource=null;error='';core.toast(uiText('已添加 ')+added.length+uiText(' 条待办'));feedback('success');draw();
  },true);
  function markTitle(i){
   const show=!!drafts[i].invalid&&drafts[i].selected&&!drafts[i].text.trim();
   titles[i].setAttribute('aria-invalid',String(show));hints[i].hidden=!show;
   if(show)titles[i].setAttribute('aria-describedby',hints[i].id);else titles[i].removeAttribute('aria-describedby');
  }
  function syncSelection(){
   const n=drafts.filter(d=>d.selected).length;
   count.textContent=uiText('已选 ')+n+' / '+drafts.length;
   toggle.textContent=n===drafts.length?uiText('清空选择'):uiText('全选');
   submit.disabled=busy||n===0;drafts.forEach((_,i)=>markTitle(i));
  }
  if(draftSource){
   const source=node('details','ow-draft-source');
   source.append(node('summary','',uiText('来源 · 第 ')+draftSource.number+uiText(' 条回答')),node('p','',draftSource.text));
   source.open=root.hasAttribute('data-source-open');
   source.ontoggle=()=>{if(source.isConnected)root.toggleAttribute('data-source-open',source.open);};
   list.append(source);
  }
  const seq=input('checkbox',uiText('按顺序建立前置关系'));seq.checked=chain;seq.onchange=()=>chain=seq.checked;const lbl=node('label','',uiText('依次执行'));lbl.prepend(seq);toolbar.append(count,toggle,lbl);list.append(toolbar);
  const inherited='__default__';
  for(const [i,d] of drafts.entries()){
   const row=node('div','ow-fields'),check=input('checkbox',uiText('选择草稿 ')+(i+1));checks.push(check);
   check.checked=d.selected;check.onchange=()=>{d.selected=check.checked;syncSelection();};
   const title=input('text',uiText('草稿名称'),d.text,140);
   const hint=node('small','ow-draft-error',uiText('请填写待办名称'));hint.id='ow-draft-error-'+i;hint.hidden=true;
   titles.push(title);hints.push(hint);
   title.oninput=()=>{d.text=title.value;if(d.text.trim())d.invalid=false;markTitle(i);};
   row.append(check,title);appendDraftSchedule(row,d,i,{dateLabel:'草稿日期'});if(d.quote)row.append(node('small','',d.quote));
   const detail=node('details','ow-details'),notes=node('textarea');
   notes.value=d.notes;notes.maxLength=2000;notes.setAttribute('aria-label',uiText('草稿备注 ')+(i+1));notes.oninput=()=>d.notes=notes.value;
   const caption=node('summary');
   function updateCaption(){
    const assigned=options.find(([id])=>id===d.projectOverride);
    caption.textContent=d.projectOverride!==undefined?uiText('备注 · ')+(assigned?.[1]||uiText('项目已不可用')):(options.length>1?uiText('备注与归属'):uiText('备注'));
   }
   updateCaption();detail.append(caption,notes);
   if(options.length>1||d.projectOverride!==undefined){
    const choices=[[inherited,'跟随整批'],...options];
    if(d.projectOverride&&!options.some(([id])=>id===d.projectOverride))choices.push([d.projectOverride,'项目已不可用']);
    detail.append(select(choices,d.projectOverride??inherited,'第 '+(i+1)+' 条草稿归属',v=>{
     if(v===inherited)delete d.projectOverride;else d.projectOverride=v;
     updateCaption();
    }));
   }
   detail.open=expanded.has(notes.getAttribute('aria-label'));list.append(row,hint,detail);
  }
  syncSelection();
  if(project&&!options.some(([id])=>id===project))options.push([project,'项目已不可用']);
  if(options.length>1)list.append(select(options,project,'草稿归属',v=>project=v));
  list.append(submit,button(uiText('放弃草稿'),()=>{drafts=[];draftSource=null;draw();}));
  return list;
 }
 function draw(){if(!root)return;
  scrollObserver?.disconnect();
  if(!draftSource)root.removeAttribute('data-source-open');
  const active=document.activeElement,inside=root.contains(active),label=inside?active.getAttribute('aria-label'):null,index=label?[...root.querySelectorAll('[aria-label]')].filter(e=>e.getAttribute('aria-label')===label).indexOf(active):-1,buttonText=inside&&active.tagName==='BUTTON'?active.textContent:null;
  const selection=inside&&typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd]:null,scroller=root.closest('.ow-body'),scroll=scroller?.scrollTop;
  const oldChat=root.querySelector('.ow-chat-scroll'),chatScroll=oldChat?.scrollTop||0,followLatest=!oldChat||oldChat.scrollHeight-oldChat.scrollTop-oldChat.clientHeight<48;
  const expanded=new Set([...root.querySelectorAll('details[open]')].map(e=>e.querySelector('textarea')?.getAttribute('aria-label')));
  root.replaceChildren();const usage=chatUsage(messages,summary,question),toolbar=node('div','ow-toolbar ow-chat-toolbar'),meter=node('span','ow-muted',uiText("{0} / 6 轮", usage.rounds));meter.title=uiText("{0} / 16,000 字；图片仅随当前问题发送。", usage.characters.toLocaleString());
  toolbar.append(button(uiText('话题 ')+(topic===1?'A ⇄ B':'B ⇄ A'),switchTopic));if(messages.length||summary){
   const menu=node('details','ow-chat-menu'),trigger=node('summary','ow-button',uiText('会话'));menu.append(trigger,button(uiText('新对话'),()=>clear(true)),button(uiText('上下文'),()=>{summaryOpen=!summaryOpen;draw();}));toolbar.append(menu);
   if(messages.length){
    const nearLimit=usage.rounds>=CHAT_LIMITS.rounds-1||usage.characters>=CHAT_LIMITS.input*.8;
    const summarize=button(uiText('整理上下文'),()=>request(true),nearLimit);
    if(nearLimit)toolbar.append(meter,summarize);else menu.append(summarize);
   }
  }
  if(previousChat){const undo=button(uiText('恢复上次对话'),restoreChat);undo.classList.add('ow-restore-chat');toolbar.append(undo);}
  if(busy&&!uploading){const stop=button(uiText('停止'),()=>{serial++;void Promise.resolve(api.cancel()).catch(()=>{});busy=false;draw();});stop.disabled=false;toolbar.append(stop);}root.append(toolbar);
  if(error){const e=node('p','ow-vision-error',error);e.setAttribute('role','alert');root.append(e);if(failedCopy)root.append(button(uiText('复制本次提问'),()=>api.copyText(failedCopy)));}
  if(summaryOpen||summaryDraft!==null){const box=node('section','ow-context'),text=node('textarea');text.value=summaryDraft??summary;text.maxLength=CHAT_LIMITS.summary;text.disabled=busy;text.setAttribute('aria-label',uiText('可编辑上下文摘要'));text.placeholder=uiText('保留目标、约束、结论和下一步');text.oninput=()=>summaryDraft=text.value;
   box.append(node('span','ow-muted',summaryDraft!==null?uiText('检查摘要后继续'):uiText('仅本次会话；只发送这里的摘要与当前对话')),text,button(uiText('采用摘要继续'),()=>{const next=(summaryDraft??text.value).trim();if(!next&&messages.length)throw Error('请填写需要保留的摘要，或使用新对话');summary=next;messages=[];summaryDraft=null;summaryOpen=false;error='';draw();},true),button(uiText('取消编辑'),()=>{summaryDraft=null;summaryOpen=false;draw();}));root.append(box);}
  const history=node('div','ow-chat');history.setAttribute('role','log');history.setAttribute('aria-label',uiText('本次对话'));let answerNumber=0,latest=null;
  for(const m of messages){
   const bubble=node('div','ow-bubble '+m.role,m.content);history.append(bubble);
   if(m.role==='assistant'){
    const copy=button(uiText('复制回答'),async()=>{if(api?.copyText)await api.copyText(m.content);else await win.navigator.clipboard.writeText(m.content);core.toast(uiText('回答已复制'));});
    latest=bubble;latest.tabIndex=-1;const number=++answerNumber;
    const actions=node('div','ow-answer-actions');
    copy.className='ow-text-button ow-copy-answer';copy.setAttribute('aria-label',uiText('复制第 ')+number+uiText(' 条回答'));actions.append(copy);
    const quote=button(uiText('摘入专注小结'),()=>{
     const selection=win.getSelection();if(!selection?.rangeCount||!bubble.contains(selection.anchorNode)||!bubble.contains(selection.focusNode)||!selection.toString().trim())throw Error('请先选中这条回答中的文字');
     const s=core.snapshot(),record=s.activeFocus||s.focusRecords?.at(-1);if(!record)throw Error('请先开始一轮专注');
     const expected=record.reflection||'',field=node('textarea');field.value=[expected,selection.toString().trim()].filter(Boolean).join('\n');field.maxLength=800;
     const editor=node('div','ow-form');editor.append(field,button(uiText('保存小结'),()=>{const result=core.action('focus-reflection',{id:record.id,expected,text:field.value});if(!result.ok)throw Error(result.error);editor.remove();}),button(uiText('取消'),()=>editor.remove()));actions.after(editor);field.focus();
    });quote.onmousedown=e=>e.preventDefault();actions.append(quote);
    if(!taskReceipts.has(m)){
     const extract=button(uiText('转为待办'),()=>request(false,{number,text:m.content}));
     extract.className='ow-text-button';extract.disabled=busy||!canSend()||!!drafts.length;
     extract.setAttribute('aria-label',uiText('从第 ')+number+uiText(' 条回答提取待办'));actions.append(extract);
    }
    history.append(actions);
   }
  }root.append(history);
  if(busy&&!uploading){const pending=node('p','ow-muted',uiText('正在思考…'));pending.setAttribute('role','status');root.append(pending);}
  if(added.length&&onAdded)root.append(button(uiText('查看已添加待办'),()=>onAdded(added)));
  if(added.length)root.append(button(uiText('撤销上次添加'),()=>{const r=core.action('delete-batch',{ids:added});if(!r.ok)throw Error(r.error);added=[];draw();}));
  if(drafts.length)root.append(draftList(expanded));
  const composer=node('form','ow-form');
  composer.dataset.fileReceiver='assistant';
  composer.addEventListener('island-receive-files',event=>{
   if(busy){core.toast(uiText('请等本次处理结束后再附图'));return;}
   const files=event.detail;
   if(files.length!==1){core.toast(uiText('每次提问可附一张图片'));return;}
   const file=files[0];
   if(!file||file.isDirectory||!/^image\/(png|jpeg|webp)$/i.test(file.type)){core.toast(uiText('可拖入 PNG、JPEG 或 WebP 图片'));return;}
   if(!file.size||file.size>8*1024*1024){core.toast(uiText('图片需为非空文件，最大 8 MB'));return;}
   previewImage(file);
   root.querySelector('textarea[data-question-input]')?.focus({preventScroll:true});
  });
  composer.onsubmit=e=>e.preventDefault();const text=node('textarea');text.value=question;text.maxLength=CHAT_LIMITS.message;text.disabled=busy;text.onpaste=pasteImage;text.placeholder=uiText('问个小问题，或整理一组待办');text.dataset.questionInput='';text.setAttribute('aria-label',uiText('输入问题'));const send=button(uiText('发送'),()=>request(),true);const budgetHint=node('small','ow-muted');budgetHint.setAttribute('role','status');
  const updateBudget=()=>{const u=chatUsage(messages,summary,messageText());
   const excess=Math.max(0,u.characters-CHAT_LIMITS.input);
   budgetHint.hidden=!excess;
   budgetHint.textContent=excess?(excess>=question.length?uiText('请整理上下文，至少减少 '):uiText('还需减少 '))+excess+uiText(' 字'):'';meter.textContent=uiText("{0} / 6 轮", u.rounds);meter.title=uiText("{0} / 16,000 字；图片仅随当前问题发送。", u.characters.toLocaleString());send.disabled=!canSend()||busy||!!drafts.length||u.rounds>=6||u.characters>CHAT_LIMITS.input||!messageText().trim();};text.oninput=()=>{forgetPrevious();question=text.value;const stored=saveDraft(question);if(!stored&&!draftStorageFailed)core.toast(uiText('草稿暂时仅保存在当前窗口'));draftStorageFailed=!stored;updateBudget();};text.title=uiText('Ctrl + Enter 发送');text.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&!send.disabled){e.preventDefault();send.click();}};updateBudget();
  const row=node('div','ow-toolbar'),modes=node('div','ow-answer-modes');modes.setAttribute('role','radiogroup');modes.setAttribute('aria-label',uiText('回答方式'));
  for(const [value,label,hint]of [['chat','对话','简短回答'],['tasks','待办','整理为待办草稿，确认后保存']]){const choice=button(label,()=>{mode=value;draw();});choice.setAttribute('role','radio');choice.setAttribute('aria-checked',String(mode===value));choice.tabIndex=mode===value?0:-1;choice.title=hint;choice.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||busy)return;e.preventDefault();mode=e.key==='Home'?'chat':e.key==='End'?'tasks':mode==='chat'?'tasks':'chat';draw();root.querySelector('.ow-answer-modes [aria-checked="true"]')?.focus({preventScroll:true});};modes.append(choice);}row.append(modes,canSend()?send:button(uiText('配置 AI'),()=>onConfigure?.(),true));if(!canSend()){text.placeholder=uiText('先写下问题，草稿保存在本机');}
  const attachmentBox=node('details','ow-details ow-chat-attachments');attachmentBox.open=!!(attachment||selectedPin);attachmentBox.append(node('summary','',(attachment||selectedPin)?uiText('已附图片'):uiText('附图')),select([['','不附带图片'],...attachments().filter(a=>/^image\/(png|jpeg|webp)$/.test(a.type)).map(a=>[a.id,a.name])],attachment,'发送给模型的图片',v=>{forgetPrevious();removePin();attachment=v;draw();}));
  if(selectedPin){const preview=node('img','ow-chat-image-preview');preview.src=selectedPin.url;preview.alt=uiText('待发送的贴图');preview.width=96;preview.height=64;preview.style.objectFit='contain';const strip=node('div','ow-chat-image-strip');strip.append(preview,button(uiText('移除贴图'),()=>{removePin();draw();}));attachmentBox.querySelector('summary').after(strip);}
  const file=input('file',uiText('选择图片'));file.accept='image/png,image/jpeg,image/webp';file.disabled=busy;file.onchange=execute(async()=>{
   const f=file.files?.[0];if(!f||busy)return;if(f.size>8*1024*1024)throw Error('请选择小于 8 MB 的图片');const requestSerial=serial;busy=true;uploading=true;win.officeInteractionBusy=true;error='';draw();
   try{const a=await storeFile(f);if(serial===requestSerial){forgetPrevious();removePin();attachment=a.id;}}finally{busy=false;uploading=false;win.officeInteractionBusy=false;draw();}
  });const picker=node('label','ow-attachment-picker');picker.append(node('span','',uploading?uiText('正在保存图片…'):uiText('选择图片')),file);attachmentBox.append(picker);
  const ctx=node('details','ow-details'),preview=node('pre','ow-muted',share);ctx.append(node('summary','',share?uiText('本次附带资料'):uiText('附加本地资料')));
  const state=core.snapshot(),task=select([['','选任务'],...(state.todos||[]).filter(t=>!t.done).map(t=>[t.id,t.text])],state.activeFocus?.taskId||'','当前任务',()=>{}),notes=input('checkbox',uiText('附带备注'));
  const hm=m=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':');
  const noteLabel=node('label','',uiText('备注'));noteLabel.prepend(notes);
  ctx.append(task,noteLabel,button(uiText('预览任务'),()=>{const t=state.todos.find(t=>t.id===task.value);if(!t)return;
   const deadline=t.dueDate?uiText('截止：{0}',[t.dueDate,t.dueTime].filter(Boolean).join(' ')):'';
   const blocks=(t.timeBlocks||[]).map(b=>b.date+' '+hm(b.start)+'–'+hm(b.end));
   preview.textContent=share=[t.text,deadline,...blocks,notes.checked?t.notes:''].filter(Boolean).join('\n');}));
  const day=input('date',uiText('忙闲日期')),start=input('time',uiText('起始'),'13:00'),end=input('time',uiText('截止'),'18:00');
  ctx.append(day,start,end,button(uiText('预览忙闲'),()=>{if(!day.value||!start.value||!end.value||start.value>=end.value)throw Error('请选择日期与有效时段');const min=v=>Number(v.slice(0,2))*60+Number(v.slice(3)),lo=min(start.value),hi=min(end.value);
   const busy=(state.todos||[]).flatMap(t=>t.timeBlocks||[]).filter(b=>b.date===day.value&&b.end>lo&&b.start<hi).sort((a,b)=>a.start-b.start);
   const intervals=[];let at=lo;for(const b of busy){if(b.start>at)intervals.push('空闲 '+hm(at)+'–'+hm(b.start));if(b.end>at){intervals.push('忙 '+hm(Math.max(at,b.start))+'–'+hm(Math.min(hi,b.end)));at=Math.min(hi,b.end);}}
   if(at<hi)intervals.push('空闲 '+hm(at)+'–'+hm(hi));preview.textContent=share=day.value+' '+intervals.join('、');
  }),preview,button(uiText('取消附带'),()=>{share='';preview.textContent='';}));const invalidate=()=>{share='';preview.textContent='';};for(const control of [task,notes,day,start,end]){control.addEventListener('input',invalidate);control.addEventListener('change',invalidate);}composer.append(ctx);composer.append(text,budgetHint,row,attachmentBox);root.append(composer);
  const chatBody=node('div','ow-chat-scroll');for(const child of [...root.childNodes])if(child!==composer&&child!==toolbar)chatBody.append(child);root.insertBefore(chatBody,composer);
  const updateReading=()=>{
   if(!latest)return;
   const rect=chatBody.getBoundingClientRect();
   jump.hidden=!rect.height||latest.getBoundingClientRect().top<rect.bottom-8;
  };
  let jump;
  if(latest){
   jump=button(uiText('↓ 最新回答'),()=>{
    latest.scrollIntoView?.({block:'start',inline:'nearest'});latest.focus({preventScroll:true});updateReading();
   });
   jump.disabled=false;jump.hidden=true;jump.classList.add('ow-latest-answer');toolbar.append(jump);
   chatBody.addEventListener('scroll',updateReading,{passive:true});
   if(win.ResizeObserver){scrollObserver=new win.ResizeObserver(updateReading);scrollObserver.observe(chatBody);}
  }
  const restoreReading=()=>{chatBody.scrollTop=followLatest?chatBody.scrollHeight:chatScroll;updateReading();};
  restoreReading();win.queueMicrotask(()=>{if(root.isConnected&&chatBody.parentElement===root)restoreReading();});
  if(inside){const next=label?[...root.querySelectorAll('[aria-label]')].filter(e=>e.getAttribute('aria-label')===label)[index]:buttonText?[...root.querySelectorAll('button')].find(b=>b.textContent===buttonText):null;if(next&&!next.disabled){next.focus({preventScroll:true});if(selection&&next.setSelectionRange)try{next.setSelectionRange(...selection);}catch{}}}
  if(scroller&&scroll!==undefined)scroller.scrollTop=scroll;

 }
 return {attachPin,render(){root??=node('section','ow-assistant');draw();return root;},clear,get interactionBusy(){return uploading;}};
}
