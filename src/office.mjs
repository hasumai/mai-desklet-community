import { uiText } from './locale.mjs';
import {createWorkWrap} from './work-wrap.mjs';
import { jumpNavigation } from './jump-navigation.mjs';
import { PAGE_TITLES, taskSearchKey, duplicateTaskPaths, STAGES, projectReport, projectProgress, SHORTCUTS, PRIMARY_REQUIRED, primaryPins, projectTree, descendantIds, taskIndex } from './office-model.mjs';

import { attachmentFormat, renderTextPreview } from './attachment-preview.mjs';
import { dateKey, formatBytes } from './model.mjs';
import { preferencePanel } from './preferences.mjs';
import { petSettingsPage } from './pet-display.mjs';
import { onboardingPanel, readSetupDraft } from './onboarding.mjs';
import { createVision } from './vision.mjs';
import { createWeather } from './weather.mjs';
import { createRitual } from './ritual.mjs';
import { createPager } from './pagination.mjs';
import { createBackup } from './backup.mjs';
import { createAssistant } from './assistant.mjs';
import { createWeeklyAI } from './weekly-ai.mjs';
import { createAgenda } from './agenda.mjs';

function boot(){
 const core=window.islandCore;if(!core)return;
 const api=window.islandDesktop?.office, $=id=>document.getElementById(id);
 const labels=Object.fromEntries(['todos','focus','files','projects','work','ledger','usage','water','calendar','music','ai','assistant','settings','ritual','more'].map(key=>[
  key,uiText(PAGE_TITLES[key]?.join('')||({projects:'项目工作台',assistant:'问一问',settings:'设置',ritual:'塔罗',more:'更多'})[key])
 ]));
 const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const button=(text,fn,cls='ow-button')=>{const b=node('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
 const input=(type,value='',placeholder='')=>{const e=node('input');e.type=type;e.value=value;e.placeholder=placeholder;return e;};
 const field=(name,e)=>{if(e.matches('input,select,textarea')&&!e.hasAttribute('aria-label'))e.setAttribute('aria-label',name);const label=node('label','ow-field');label.append(node('span','',name),e);return label;};
 const select=(pairs,value)=>{const e=node('select');for(const [id,name]of pairs){const o=node('option','',name);o.value=id;e.append(o);}e.value=value;return e;};
 const message=error=>core.toast(String(error?.message||error).replace(/^Error invoking remote method '[^']+': Error: /,''),5500);
 const run=fn=>async()=>{try{await fn();}catch(e){message(e);}};
 const act=(type,p)=>{const r=core.action(type,p);if(!r.ok)throw Error(r.error);return r;};
 let editorOrigin='',shortcutPanel=null,assistantShortcutState=null;
 let projectInsight=null;
 let projectView='tree',collapsed=new Set(),canvasZoom=1;
 const layoutUndo=new Map(),canvasScroll=new Map(),pager=createPager(document);let taskPageTarget='';
 let workspaceSuspended=false,suspendedTasks='';
 let view='home',projectId='',query='',attachmentItems=[],editor=null,draggedTask='',linkFrom='';
 let config={enabled:false,autoCaptureTasks:false,endpoint:'',model:'',hasKey:false};let configReady=!api,vision,weather,ritual;
 createWeeklyAI({document,core,api});
 const agenda=createAgenda({document,core,onTask:task=>editTask(task)});
 const wrap=createWorkWrap({document,core,node,button,field,input,select,openTask:t=>editTask(t),openReview:()=>open('wrap',{child:true,preserveCard:true}),openProject:id=>{
  open('projects',{child:true,preserveCard:true});projectId=id;editor=null;projectDraft=null;query='';surfaceTitle='';render();
 }});
 const assistant=createAssistant({document,core,api,attachments:()=>attachmentItems,storeFile,onAdded:openAddedTasks,canSend:()=>config.enabled,onConfigure:()=>open('connections',{child:true})});
 const backupPanel=createBackup({document,core,api,onRestored:async()=>{attachmentItems=await api.list();editor=null;settingsPanel=null;projectDraft=null;projectDrafts.clear();taskDrafts.clear();tabFrames.clear();backFrames=[];suspendedFrame=null;renderShortcuts();}});
 const panel=node('section','office-workspace hidden');panel.id='office-workspace';panel.setAttribute('aria-label',uiText('工作空间'));
 const nav=node('nav','ow-nav'),body=node('div','ow-body');body.id='office-workspace-body';panel.append(nav,body);$('expanded').append(panel);
 const viewScroll=new Map();let renderedView='',viewMotion=null,attachmentBusy=false,connectionBusy=false,settingsPanel=null,connectionPanel=null,projectDraft=null;
 const projectDrafts=new Map(),taskDrafts=new Map(),tabFrames=new Map();
 let backFrames=[],suspendedFrame=null,surfaceTitle='',navigationEpoch=0,navigationIntent=0,renderedDataKey='',scrollRestore=null;
 let petPage=null,petObserver=null;
 function syncPetPage(){
  if(!petPage)return;
  const cls=$('island').classList;
  const attached=petPage.root.isConnected;
  petPage.setActive(attached&&cls.contains('open')&&!cls.contains('closing')&&cls.contains('office-mode')&&!panel.classList.contains('hidden')&&!document.hidden);
  if(!attached){petObserver?.disconnect();petObserver=null;petPage=null;}
 }
 function renderPetPage(){
  if(!petPage){
   petPage?.setActive(false);petObserver?.disconnect();
   petPage=petSettingsPage({document,desktop:window.islandDesktop,core,onBackup:()=>{backupPanel.selectGrowthOnly();open('backup',{child:true});}});
   petObserver=new MutationObserver(syncPetPage);
   for(const target of [$('island'),panel])petObserver.observe(target,{attributes:true,attributeFilter:['class']});
   petObserver.observe(body,{childList:true});
  }
  body.append(petPage.root);syncPetPage();core.mountPetTransfer?.();
 }
 document.addEventListener('visibilitychange',syncPetPage);
 window.addEventListener('beforeunload',()=>{petObserver?.disconnect();petPage?.setActive(false);});
 const viewTitles={wrap:uiText('工作日结'),pet:uiText('桌宠显示'),home:uiText('工作空间'),agenda:uiText('每日时间轴'),tasks:uiText('待办工作台'),projects:uiText('项目工作台'),settings:uiText('设置'),connections:uiText('连接与数据'),assistant:uiText('问一问'),ritual:uiText('塔罗'),weather:uiText('通勤天气'),backup:uiText('备份与恢复'),vision:uiText('截图结果'),setup:uiText('欢迎使用')};
 const navigationBusy=()=>attachmentBusy||connectionBusy||vision?.interactionBusy||assistant.interactionBusy||backupPanel.interactionBusy||weather?.interactionBusy;
 window.islandOfficeNavigationBusy=navigationBusy;
 const shortcuts=node('nav','office-shortcuts');shortcuts.setAttribute('aria-label',uiText('快捷功能'));$('expanded').append(shortcuts);
 function route(key){
  if(navigationBusy()){core.toast(uiText('正在保存，请稍候'));return;}
  if(key==='settings'){open('settings');return;}
  if(key==='projects'){selectView('projects');return;}
  if(['assistant','ritual','more'].includes(key)){open(key==='more'?'home':key,{child:key==='ritual'});return;}
  if(key==='todos'){core.page('todos');return;}
  core.page(key);
 }
 function iconButton(key,fn){const b=button('',fn,'ow-icon');b.title=labels[key];b.setAttribute('aria-label',labels[key]);let icon=document.querySelector(`.tabs [data-page="${key}"] svg`)?.cloneNode(true);if(!icon){icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.innerHTML=key==='projects'?'<rect x="3" y="7" width="18" height="14" rx="3"/><path d="M8 7V3h8v4M3 12h18M10 12v3h4v-3"/>':key==='ritual'?'<rect x="5" y="3" width="14" height="18" rx="3"/><path d="m12 7 1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z"/>':key==='assistant'?'<path d="M4 4h16v12H9l-5 4Z"/><path d="M8 9h8M8 12h5"/>':'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'; }b.append(icon);return b;}
 let shortcutLayout='';
 function renderShortcuts(){
  const eyes=$('island-character'),eyeLabel='与眼睛对话';eyes.dataset.actionLabel=eyeLabel;eyes.dataset.actionTitle=eyeLabel+(config.enabled?'':' · 本地草稿')+(assistantShortcutState?.active?' · '+assistantShortcutState.shortcut.replace('Control','Ctrl'):'');if(!$('island').classList.contains('alarming')){eyes.title=eyes.dataset.actionTitle;eyes.setAttribute('aria-label',eyeLabel);}
  settingsPanel?.sync?.();
  const prefs=core.navigationPreferences();
  const pins=primaryPins(prefs.pins,prefs.navigationVersion===2).filter(p=>p!=='assistant'||config.enabled);
  const layout=JSON.stringify([pins,vision?.count||0]);
  if(shortcutLayout===layout){
    for(const [i,pin] of pins.entries())shortcuts.children[i].setAttribute('aria-current',$('island').dataset.activePage===pin?'page':'false');
    return;
  }
  shortcutLayout=layout;shortcuts.replaceChildren();
  for(const p of pins){const b=iconButton(p,()=>route(p));b.dataset.primaryPage=p;b.setAttribute('aria-current',$('island').dataset.activePage===p?'page':'false');shortcuts.append(b);}const more=iconButton('more',()=>route('more'));if(vision?.count){more.classList.add('has-vision');more.title=uiText("更多 · {0} 张截图待处理", vision.count);}shortcuts.append(more);
  window.dispatchEvent(new Event('island-shortcuts-changed'));
 }
 function workspaceTaskKey(){const s=core.snapshot();return JSON.stringify([s.todos,s.projects]);}
 function pageTitle(){return surfaceTitle||(projectDraft?uiText('项目详情'):editor?uiText('编辑待办'):viewTitles[view]||uiText('工作空间'));}
 function syncHeader(){
  $('panel-title').textContent=pageTitle();const back=backFrames.at(-1);$('back-settings').title=(view==='ritual'&&!editor?ritual?.backLabel:null)||(back?uiText('返回')+back.title:uiText('返回卡片'));$('back-settings').setAttribute('aria-label',$('back-settings').title);
 }
 let lastBodyFocus=null;
 body.addEventListener('focusin',e=>{lastBodyFocus=e.target;});
 function captureFrame(){
  const active=document.activeElement;
  const focus=body.contains(active)?active:body.contains(lastBodyFocus)?lastBodyFocus:panel.contains(active)?active:null;
  return {view,editor,editorOrigin,projectDraft,projectId,query,projectView,canvasZoom,canvasFocusId:focus?.closest('.ow-canvas-node')?.dataset.taskId,surfaceTitle,title:pageTitle(),nodes:[...body.childNodes],expanded:[...body.querySelectorAll('details')].map(e=>e.open),scroll:body.scrollTop,scrolls:[...body.querySelectorAll('*')].filter(e=>e.scrollTop||e.scrollLeft).map(e=>({node:e,top:e.scrollTop,left:e.scrollLeft})),history:[...backFrames],dataKey:renderedDataKey,focus,focusId:focus?.id,focusLabel:focus?.getAttribute('aria-label'),selection:typeof focus?.selectionStart==='number'?[focus.selectionStart,focus.selectionEnd]:null};
 }
 function restoreScroll(frame){for(const s of frame.scrolls||[])if(s.node.isConnected){s.node.scrollLeft=s.left;s.node.scrollTop=s.top;}body.scrollTop=frame.scroll;}
 const scrollObserver=window.ResizeObserver?new window.ResizeObserver(()=>{if(scrollRestore)restoreScroll(scrollRestore);}):null;scrollObserver?.observe(body);
 for(const type of ['pointerdown','wheel','keydown'])panel.addEventListener(type,()=>{scrollRestore=null;},{capture:true,passive:true});
 function restoreFocus(frame){
  const canvasNode=frame.canvasFocusId&&[...body.querySelectorAll('.ow-canvas-node')].find(card=>card.dataset.taskId===frame.canvasFocusId);
  const target=frame.focus?.isConnected?frame.focus:canvasNode?canvasNode.querySelector('.ow-canvas-handle'):frame.focusId?$(frame.focusId):frame.focusLabel?[...body.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===frame.focusLabel):null;
  if(target&&!target.disabled){target.focus({preventScroll:true});if(frame.selection&&target.setSelectionRange)try{target.setSelectionRange(...frame.selection);}catch{}}
  scrollRestore=frame;restoreScroll(frame);
 }
 function transition(direction=1,animate=true){
  viewMotion?.cancel();viewMotion=null;core.workspaceView?.(view,{direction,animate,force:animate,detail:surfaceTitle||(projectDraft?'project-editor':editor?'task-editor':'')});
  if(animate&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&body.animate){viewMotion=body.animate([{opacity:.82,transform:`translateX(${direction*12}px)`},{opacity:1,transform:'translateX(0)'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'});const current=viewMotion;current.onfinish=()=>{if(viewMotion===current){current.cancel();viewMotion=null;}};}
 }
 function restoreFrame(frame,{direction=-1,animate=true}={}){
  navigationEpoch++;view=frame.view;editor=frame.editor;editorOrigin=frame.editorOrigin;projectDraft=frame.projectDraft;projectId=frame.projectId;query=frame.query;projectView=frame.projectView;canvasZoom=frame.canvasZoom;surfaceTitle=frame.surfaceTitle;backFrames=[...frame.history];
  body.replaceChildren(...frame.nodes);renderNavigation();window.islandSetupActive=view==='setup';$('page-jump').disabled=window.islandSetupActive;panel.classList.toggle('setup-mode',view==='setup');nav.classList.toggle('hidden',view==='setup');panel.dataset.workspaceView=view;
  const changed=frame.dataKey!==workspaceTaskKey();
  if(!editor&&!projectDraft&&!surfaceTitle&&(['wrap','agenda','vision','weather','backup','assistant','settings','connections','pet'].includes(view)||(changed&&['tasks','projects'].includes(view)&&!body.querySelector('.ow-canvas-compose')))){navigationIntent=direction;render();}else{renderedView=projectDraft?'project-editor:'+projectDraft.key:editor?view+':editor':surfaceTitle?view+':'+surfaceTitle:view;renderedDataKey=frame.dataKey;refreshCanvasPriorities();syncHeader();transition(direction,animate);}
  [...body.querySelectorAll('details')].forEach((e,i)=>{if(frame.expanded[i]!==undefined)e.open=frame.expanded[i];});restoreFocus(frame);renderShortcuts();
 }
 function allowed(){if(!navigationBusy())return true;core.toast(uiText('正在保存，请稍候'));core.expression?.('curious');return false;}
 function open(next='home',{child=false,preserveCard=false}={}){
  if(!allowed())return;scrollRestore=null;navigationEpoch++;const entering=!$('island').classList.contains('office-mode')||panel.classList.contains('hidden');
  if(next===view&&!child&&!entering)return;
  const previous=captureFrame();if(renderedView){
   // A settings detour belongs to the current visit. A later visit via its tab starts at settings.
   const detour=view==='settings'&&previous.history.some(frame=>frame.view==='projects'||frame.view==='tasks');
   tabFrames.set(view,detour?{...previous,history:[]}:previous);
  }
  workspaceSuspended=false;suspendedFrame=null;
  if(entering)core.workspace({preserveCard});panel.classList.remove('hidden');
  if(!child&&tabFrames.has(next)){const frame=tabFrames.get(next);restoreFrame(entering&&['weather','backup','connections','vision'].includes(next)?{...frame,history:[]}:frame,{direction:1});return;}
  backFrames=child&&!entering?[...backFrames,previous]:[];
  if(next!==view||child){editor=null;projectDraft=null;surfaceTitle='';}view=next;navigationIntent=1;render();
 }
 function selectView(next){
  const detailSettings=next==='settings'&&['projects','tasks'].includes(view)&&Boolean(editor||projectDraft||surfaceTitle);
  open(next,{child:detailSettings});if(next==='projects'&&!editor&&!projectDraft&&recent?.projectId!==projectId)rememberProject(projectId);}
 // Keep only local identifiers. Every recall resolves them against current records.
 const recentKey='island-recent-project-v1';
 let recent=null;
 try{recent=JSON.parse(localStorage.getItem(recentKey));}catch{}
 function rememberProject(id,taskId=''){
  if(!id)return;
  recent={projectId:id,taskId};
  try{localStorage.setItem(recentKey,JSON.stringify(recent));}catch{}
 }
 function recentProject(){
  const s=core.snapshot(),project=s.projects.find(p=>p.id===recent?.projectId);
  return project?{project,node:s.todos.find(t=>t.id===recent.taskId&&t.projectId===project.id)}:null;
 }
 window.islandPetProjectAvailable=()=>Boolean(recentProject());
 function openPetOffice(e){
  const action=e.detail?.action;
  if(!['agenda','project'].includes(action)||!allowed()||window.islandSetupActive)return;
  if(action==='project'){
   const last=recentProject();if(!last){core.toast(uiText('项目已移除'));return;}
   open('projects',{child:true,preserveCard:true});projectId=last.project.id;query='';editor=null;projectDraft=null;surfaceTitle='';
   if(last.node)taskPageTarget=last.node.id;
   render();
   if(last.node)editTask(last.node);
   return;
  }
  const current=agenda.currentPlans();
  open('agenda',{child:true,preserveCard:true});agenda.setDate(current.date);
  if(!current.blocks.length)return;
  function show(id){const task=core.snapshot().todos.find(t=>t.id===id);if(task)editTask(task);else core.toast(uiText('任务已移除'));}
  if(current.blocks.length===1){show(current.blocks[0].taskId);return;}
  if(!enterDetail())return;
  const list=node('div','ow-insight-list');
  for(const b of current.blocks)list.append(button(b.title,()=>show(b.taskId),'ow-insight-row'));
  showSurface(uiText('选择当前安排'),[list]);
 }
 window.addEventListener('island-pet-office',openPetOffice);
 window.addEventListener('island-meeting-draft',e=>{if(!allowed())return;open('tasks',{child:true,preserveCard:true});editTask(e.detail,undefined,'meeting-reuse');});
 window.addEventListener('island-relay-task-detail',e=>{
  const {id,project}=e.detail,t=core.snapshot().todos.find(t=>t.id===id&&t.projectId===project);
  if(!allowed()||!t)return;
  open(project?'projects':'tasks',{child:true,preserveCard:true});projectId=project;query='';editor=null;projectDraft=null;surfaceTitle='';
  if(project)rememberProject(project,t.id);render();editTask(t);
 });
 function goBack(){
  if(!allowed())return;
  const parent=backFrames.at(-1);
  if(view==='agenda'&&!editor&&!(parent?.view==='projects'&&parent.editor)&&agenda.closeDetail())return;
  if(view==='setup'){panel.querySelector('.ow-onboarding')?.cancel();return;}
  if(view==='ritual'&&!editor&&!surfaceTitle&&ritual?.back()){syncHeader();transition(-1);return;}
  if(backFrames.length){const frame=backFrames.pop();restoreFrame(frame);return;}
  core.contract?.();
 }
 function enterDetail(){if(!allowed())return false;navigationEpoch++;backFrames.push(captureFrame());surfaceTitle='';navigationIntent=1;return true;}
 function showSurface(title,nodes){surfaceTitle=title;body.replaceChildren(...nodes);renderedView=view+':'+title;renderedDataKey=workspaceTaskKey();body.scrollTop=0;syncHeader();transition(1);}
 function suspendWorkspace(){workspaceSuspended=true;suspendedTasks=workspaceTaskKey();suspendedFrame=captureFrame();tabFrames.set(view,suspendedFrame);viewMotion?.cancel();viewMotion=null;}
 function resumeWorkspace(){
  const frame=suspendedFrame||captureFrame();workspaceSuspended=false;suspendedFrame=null;core.workspace();panel.classList.remove('hidden');restoreFrame(frame,{direction:-1});
 }
 function render(){
  const key=projectDraft?'project-editor:'+projectDraft.key:editor?view+':editor':surfaceTitle?view+':'+surfaceTitle:view,changed=renderedView!==key,prior=renderedView;
  if(changed&&renderedView)viewScroll.set(renderedView,body.scrollTop);
  const scroll=changed?(viewScroll.get(key)||0):body.scrollTop;
  renderedView=key;renderContent();syncHeader();renderedDataKey=workspaceTaskKey();body.scrollTop=scroll;panel.dataset.workspaceView=view;
  if(!changed&&!navigationIntent){core.workspaceView?.(view,{animate:false,detail:surfaceTitle||(projectDraft?'project-editor':editor?'task-editor':'')});return;}
  const order=['home','tasks','agenda','projects','assistant','vision','ritual','settings','connections','weather','backup','setup'];
  const direction=navigationIntent||(order.indexOf(view)>=order.indexOf(prior.split(':')[0])?1:-1);navigationIntent=0;transition(direction,!!prior);
 }
 function renderNavigation(){
  nav.replaceChildren();for(const [key,label]of [['home','全部'],['tasks','待办'],['agenda','日程'],['projects','项目'],...(config.enabled?[['assistant','问一问']]:[]),...(vision?.count?[['vision','截图 '+vision.count]]:[]),['settings','设置']]){
   const b=button(label,()=>selectView(key));const parentView=['weather','backup','connections','pet'].includes(view)?'settings':view==='ritual'?'home':view;b.setAttribute('aria-current',parentView===key?'page':'false');if(key==='vision')b.dataset.visionEntry='true';nav.append(b);
  }
  const priority=button(uiText('优先级'),()=>{if(!navigationBusy())core.dashboard();});priority.id='office-priority-open';priority.title=uiText('打开待办优先级看板');nav.append(priority);
 }
 function renderContent(){
  window.islandSetupActive=view==='setup';$('page-jump').disabled=window.islandSetupActive;panel.classList.toggle('setup-mode',view==='setup');nav.classList.toggle('hidden',view==='setup');
  if(view==='setup'){const first=core.snapshot().setup?.status==='pending';body.replaceChildren(onboardingPanel({document,core,labels,keys:SHORTCUTS,iconButton,aiEnabled:config.enabled,onClose:()=>{settingsPanel=null;window.islandSetupActive=false;panel.classList.remove('setup-mode');nav.classList.remove('hidden');if(first){view='home';backFrames=[];render();core.page('todos');}else if(backFrames.length){const frame=backFrames.pop();if(frame.view==='settings'){frame.nodes=[];restoreFrame(frame);render();}else restoreFrame(frame);}else{view='settings';render();}}}));$('panel-title').textContent=uiText('欢迎使用');return;}
  $('panel-title').textContent=({projects:'项目工作台',tasks:'待办',settings:'设置',connections:'连接与数据',assistant:'问一问',ritual:'塔罗',weather:'通勤天气',backup:'备份与恢复',vision:'截图结果'})[view]||uiText('工作空间');
  renderNavigation();
  body.replaceChildren();if(projectDraft){$('panel-title').textContent=uiText('项目详情');projectEditor(projectDraft.data,true);return;}if(editor){$('panel-title').textContent=uiText('编辑待办');renderEditor();return;}
  if(view==='wrap')body.append(wrap.render());else if(view==='home')renderHome();else if(view==='tasks'||view==='projects')renderTasks();else if(view==='settings')renderSettings();else if(view==='pet')renderPetPage();else if(view==='connections'){renderConnections();}else if(view==='agenda')body.append(agenda.render());else if(view==='backup')body.append(backupPanel.render());else if(view==='ritual')body.append(ritual.render());else if(view==='weather')body.append(weather.render());else if(view==='vision')body.append(vision.render());else renderAssistant();
 }
 // The title is the same switch in cards, boards and workspace detail pages.
 const jumpButton=$('page-jump'),destinations=$('page-destinations');
 const jumpRows=[
  [['todos','待办清单'],['newTask','记待办'],['agenda','日程'],['focus','番茄专注'],['focusHistory','专注记录'],['weekly','每周回顾'],['wrap','工作日结']],
  [['tasks','待办工作台'],['recurring','周期任务'],['projects','项目工作台'],['priority','优先级'],['calendar','日历'],['summary','今日看板']],
  [['work','工作倒计时'],['water','喝水'],['ledger','收支记账'],['newExpense','记一笔'],['weather','天气'],['music','音乐']],
  [['assistant','问一问'],['files','临时文件'],['vision','截图结果'],['usage','使用时长'],['ai','AI 额度'],['ritual','塔罗']],
  [['home','工作空间'],['pet','桌宠'],['settings','偏好设置'],['appearance','外观与计时'],['connections','AI 连接'],['backup','备份恢复']],
  [['usageBoard','使用看板'],['schedule','每周作息'],['salary','底薪设置'],['monthly','当月收支'],['setup','基础配置'],['capture','截图贴图']]
 ];
 function jump(key){
  const inWorkspace=$('island').classList.contains('office-mode');
  if(key==='agenda'&&inWorkspace&&editor?.id){
   const task=core.snapshot().todos.find(t=>t.id===editor.id);
   if(task){const plan=task.timeBlocks?.find(b=>b.date===dateKey())||task.timeBlocks?.at(0);
    window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:plan?.date||task.dueDate||dateKey(),taskId:task.id,projectId:task.projectId,blockId:plan?.id}}));return;}
  }
  if(key==='newTask'){core.quickTask();return;}
  if(key==='capture'){core.capture();return;}
  core.rememberLedgerDraft();
  if(key==='usageBoard'){core.dashboard('usage');return;}
  if(key==='schedule'){window.dispatchEvent(new Event('island-weekly-schedule'));return;}
  if(key==='appearance'){core.settings();return;}
  if(['priority','summary','weekly'].includes(key)){core.dashboard(key);return;}
  if(key==='assistant'){requestAssistant();return;}
  if(Object.hasOwn(viewTitles,key)){
   open(key,{preserveCard:true});
   return;
  }
  if(inWorkspace)suspendWorkspace();
  if(key==='recurring')core.recurring();else core.jumpCard(key);
 }
 // Native window bounds and the animated shell can settle on different frames.
 let jumpFrame=0,fitUntil=0,lastJumpBounds='';
 function fitJump(){
  if(!destinations.open)return;
  const box=$('island').getBoundingClientRect();
  const left=Math.max(0,box.left),right=Math.min(innerWidth,box.right);
  const top=Math.max(0,box.top),bottom=Math.min(innerHeight,box.bottom);
  const width=Math.min(620,Math.max(0,right-left-12)),height=Math.min(224,Math.max(0,bottom-top-4));
  const geometry=[Math.round((left+right-width)/2),Math.round((top+bottom-height)/2),Math.floor(width),Math.floor(height)];
  const signature=geometry.join(',');
  if(signature!==lastJumpBounds){
   ['left','top','width','height'].forEach((key,i)=>destinations.style[key]=geometry[i]+'px');
   lastJumpBounds=signature;
  }
  if(performance.now()<fitUntil)jumpFrame=requestAnimationFrame(fitJump);
 }
 function settleJump(){
  if(!destinations.open)return;
  cancelAnimationFrame(jumpFrame);fitUntil=performance.now()+750;fitJump();
 }
 window.addEventListener('resize',settleJump);
 function currentJumpPage(){
  const shell=$('island');
  if(shell.classList.contains('office-mode')){
   if(view==='settings'&&body.querySelector('[data-section=schedule][aria-pressed=true]'))return 'schedule';
   return view;
  }
  if(!$('today-dashboard').inert){
   for(const [tab,key] of [['priority','priority'],['summary','summary'],['weekly','weekly'],['usage','usageBoard']]){
    if($('dashboard-'+tab+'-tab').getAttribute('aria-pressed')==='true')return key;
   }
  }
  if(!$('panel-settings').inert)return 'appearance';
  const page=shell.dataset.activePage;
  if(page==='focus'&&!$('focus-history').classList.contains('hidden'))return 'focusHistory';
  if(page==='ledger'&&!$('monthly-detail').inert)return 'monthly';
  if(page==='work'&&!$('salary-form').inert)return 'salary';
  if(page==='todos'&&document.querySelector('#panel-todos .daily-template-row')&&$('panel-title').textContent===uiText('周期任务'))return 'recurring';
  return page;
 }
 const relatedJumps={
  todos:['newTask','agenda'],tasks:['agenda','priority'],projects:['tasks','priority'],priority:['agenda','focus'],
  calendar:['agenda','newTask'],agenda:['todos','focus'],focus:['agenda','focusHistory'],weekly:['focusHistory','agenda'],
  work:['newExpense','schedule'],ledger:['newExpense','monthly'],usage:['usageBoard','focusHistory'],
  files:['capture','vision'],vision:['assistant','tasks'],assistant:['newTask','connections'],
  water:['schedule','weather'],weather:['work','schedule'],settings:['connections','appearance']
 };
 const jumpNav=jumpNavigation({dialog:destinations,trigger:jumpButton,current:currentJumpPage,visit:visitJump,
  available:()=>$('island').classList.contains('open')&&!window.islandSetupActive,names:new Map(jumpRows.flat())});
 function visitJump(key,keyboard=false){
  if(!allowed())return;
  if(jumpNav.intercept(key))return;
  jumpNav.selected(key);destinations.close();jump(key);jumpNav.arrived(key,keyboard);
 }
 function openJump(){
  if(destinations.open||document.querySelector('dialog[open]')||window.islandSetupActive||!allowed())return;
  const nav=destinations.querySelector('nav');nav.replaceChildren();
  const here=currentJumpPage(),related=$('jump-related');related.replaceChildren();
  const names=new Map(jumpRows.flat());
  for(const key of relatedJumps[here]||[]){
   const b=button(names.get(key),()=>visitJump(key),'jump-related-link');
   related.append(b);
  }
  for(const [index,row] of jumpRows.entries()){
   const band=node('div','jump-row');
   band.setAttribute('role','group');
   const label=['执行','规划','日常','工具','设置','常用操作'][index];
   band.setAttribute('aria-label',label);band.append(node('small','jump-group',label));
   for(const [key,name] of row){
    const b=button(name,e=>visitJump(key,e.detail===0),'jump-target');
    if(key===here)b.setAttribute('aria-current','page');
    b.dataset.destination=key;
    if((key==='pet'&&!window.islandDesktop?.petPreference)||(key==='capture'&&!window.islandDesktop?.shelf?.capture)){
      b.dataset.unavailable='此功能需要 Windows 桌面版';b.title=b.dataset.unavailable;b.setAttribute('aria-disabled','true');
      b.addEventListener('click',e=>{e.stopImmediatePropagation();$('jump-preview').textContent=b.title;},true);
    }
    if(key==='assistant'&&!config.enabled)b.title=b.dataset.setupHint='本地草稿可用；配置模型后可以提问';
    band.append(b);
   }
   nav.append(band);
  }
  jumpNav.decorate();
  const snapshot=recentRecords.length?core.snapshot():null;
  const records=recentRecords.map(r=>({...r,task:snapshot.todos.find(t=>t.id===r.id)})).filter(r=>r.task);
  if(records.length&&!window.islandMeetingPrivacy?.()?.guest){const chooser=document.createElement('select');chooser.setAttribute('aria-label',uiText('最近查看的任务'));chooser.append(new Option('最近任务',''));
   for(const [index,r] of records.entries()){const project=snapshot.projects.find(p=>p.id===r.task.projectId);
    chooser.append(new Option([String(index+1)+'. '+r.task.text,project?.name||r.task.dueDate,r.query].filter(Boolean).join(' · '),r.id));}
   chooser.onchange=()=>{const r=records.find(row=>row.id===chooser.value);if(!r)return;destinations.close();
    open(r.view==='projects'?'projects':'tasks',{child:true,preserveCard:true});projectId=r.projectId;query=r.query;editor=null;surfaceTitle='';render();editTask(r.task);};
   $('jump-recent').append(chooser);
  }
  jumpButton.setAttribute('aria-expanded','true');destinations.showModal();settleJump();
  $('jump-filter').focus({preventScroll:true});
 }
 $('jump-cancel').onclick=()=>destinations.close();
 jumpButton.onclick=openJump;
 destinations.addEventListener('close',()=>{if(!destinations.open){cancelAnimationFrame(jumpFrame);jumpButton.setAttribute('aria-expanded','false');}});
 destinations.addEventListener('click',e=>{if(e.target===destinations)destinations.close();});
 window.addEventListener('keydown',e=>{
  if(e.isComposing||e.repeat)return;
  if(destinations.open&&e.key==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();destinations.close();return;
  }
  if(e.ctrlKey&&!e.altKey&&!e.shiftKey&&!e.metaKey&&e.key.toLowerCase()==='k'&&$('island').classList.contains('open')){
   e.preventDefault();e.stopImmediatePropagation();
   if(destinations.open)destinations.close();else openJump();
  }
 },true);
 function renderHome(){
  if(vision?.count)body.append(button(uiText('截图结果 · ')+vision.count,()=>open('vision'),'ow-primary'));
  const grid=node('div','ow-modules');for(const key of Object.keys(labels).filter(k=>!['more','settings'].includes(k)&&(k!=='assistant'||config.enabled))){const b=iconButton(key,()=>key==='todos'?open('tasks'):route(key));const name=key==='todos'?'待办工作台':labels[key];b.title=name;b.setAttribute('aria-label',name);b.append(node('span','',name));grid.append(b);}const repeat=iconButton('recurring',()=>core.recurring());repeat.id='todo-view-daily';repeat.setAttribute('aria-label',uiText('周期任务'));repeat.title=uiText('周期任务');
  repeat.querySelector('svg').innerHTML='<path d="M4 10a8 8 0 0 1 13-5l3 2m0-4v4h-4M20 14a8 8 0 0 1-13 5l-3-2m0 4v-4h4"/>';repeat.append(node('span','',uiText('周期任务')));grid.append(repeat);
  const wrapEntry=iconButton('calendar',()=>open('wrap',{child:true}));wrapEntry.setAttribute('aria-label',uiText('工作日结'));wrapEntry.title=uiText('工作日结');wrapEntry.append(node('span','',uiText('工作日结')));grid.append(wrapEntry);
  const relay=iconButton('todos',()=>window.dispatchEvent(new CustomEvent('island-task-relay',{detail:{action:'menu'}})));
  relay.title=uiText('任务接力');relay.setAttribute('aria-label',relay.title);relay.append(node('span','',relay.title));grid.append(relay);body.append(grid);
 }

 function taskList(s,term){
  return s.todos.filter(t=>(view!=='projects'||t.projectId===projectId)&&
   (!term||[t.text,t.requester,t.notes,t.background,t.definition].some(field=>taskSearchKey(field).includes(term))));
 }
 function appendSearchPath(parent,path){
  if(!path)return;
  const label=node('small','ow-search-path',path);label.title=path;parent.append(label);
 }
 function newCanvas(){
  const names=new Set(core.snapshot().projects.map(p=>p.name));let name='未命名项目',n=2;while(names.has(name))name='未命名项目 '+n++;
  const r=act('project',{name,view:'canvas'});projectId=r.project.id;rememberProject(projectId);projectView='canvas';view='projects';query='';linkFrom='';editor=null;canvasZoom=1;render();
 }
 function renderTasks(){
  const s=core.snapshot(),toolbar=node('div','ow-toolbar');
  if(view==='projects'){
   if(!s.projects.some(p=>p.id===projectId))projectId=s.projects.find(p=>!p.archived)?.id||'';
   projectView=s.projects.find(p=>p.id===projectId)?.view||'tree';
   const project=select([['','选择项目'],...s.projects.map(p=>[p.id,p.name+(p.archived?' · 已归档':'')])],projectId);project.setAttribute('aria-label',uiText('当前项目'));project.onchange=()=>{projectId=project.value;rememberProject(projectId);linkFrom='';query='';render();};let actions=toolbar;
   if(projectId){
    const menu=node('details','ow-project-menu'),current=s.projects.find(p=>p.id===projectId);
    menu.append(node('summary','ow-button',current.name));
    actions=node('div','ow-toolbar');menu.append(actions);toolbar.append(menu);
   }
   actions.append(project,button(uiText('新建空白画布'),run(newCanvas),'ow-primary'),button(uiText('新项目'),()=>projectEditor()));
   if(projectId)actions.append(button(uiText('项目附件'),()=>{
    if(!enterDetail())return;
    const ids=new Set(s.todos.filter(t=>t.projectId===projectId).flatMap(t=>t.attachments||[])),list=node('div','ow-insight-list');
    for(const id of ids)list.append(button(attachmentItems.find(a=>a.id===id)?.name||uiText('查看附件'),run(()=>previewAttachment(id)),'ow-insight-row'));
    if(!ids.size)list.append(node('p','ow-empty',uiText('暂无附件')));showSurface(uiText('项目附件'),[list]);
   }));
   if(projectId)actions.append(button(uiText('会议确认单'),()=>window.dispatchEvent(new CustomEvent('island-meeting-inbox',{detail:{kind:'confirmation',id:projectId}}))));
   if(projectId)actions.append(button(uiText('项目收支'),()=>{
    if(!enterDetail())return;
    const list=node('div','ow-insight-list'),entries=core.projectLedger(projectId);
    for(const entry of entries)list.append(button(entry.label,()=>core.openLedgerRecord(entry.id),'ow-insight-row'));
    if(!entries.length)list.append(node('p','ow-empty',uiText('暂无关联流水')));
    showSurface(uiText('项目收支'),[list]);
   }));
   if(projectId)actions.append(button(uiText('项目详情'),()=>projectEditor(s.projects.find(p=>p.id===projectId))),button(uiText('进展'),()=>{if(!enterDetail())return;const text=projectReport(core.snapshot(),projectId);const report=node('textarea','ow-report');report.value=text;report.readOnly=true;report.setAttribute('aria-label',uiText('项目进展'));showSurface(uiText('项目进展'),[report,button(uiText('复制'),run(async()=>{await navigator.clipboard.writeText(text);core.toast(uiText('已复制'));}))]);}));
  }
  const search=input('search',query,uiText('搜索任务'));search.setAttribute('aria-label',uiText('搜索任务'));search.oninput=()=>{query=search.value;renderCards();};
  toolbar.append(search);if(!(view==='projects'&&projectId&&projectView==='canvas'))toolbar.append(button(uiText('＋ 任务'),()=>editTask()));
  if(view==='projects'&&projectId){const views=node('div','ow-view-switch');for(const [key,label] of [['tree','项目树'],['canvas','画布'],['board','阶段']]){const b=button(label,()=>{act('project',{...s.projects.find(p=>p.id===projectId),view:key});projectView=key;render();});b.setAttribute('aria-pressed',String(projectView===key));views.append(b);}toolbar.append(views);}
  body.append(toolbar);
  if(view==='projects'&&projectId)body.append(node('div','ow-project-summary'));
  const cards=node('div','ow-cards');cards.id='office-cards';body.append(cards);renderCards();
 }
 function renderCards(){
  const s=core.snapshot(),term=taskSearchKey(query),summary=body.querySelector('.ow-project-summary');
  if(summary){
   const progress=projectProgress(s,projectId);summary.replaceChildren(node('span','ow-muted',progress.done+' / '+progress.total+uiText(' 完成')));
   for(const [kind,label,rows] of [['overdue','逾期',progress.overdue],['blocked','等待前置',progress.blocked]]){
    const selected=projectInsight?.id===projectId&&projectInsight.kind===kind;
    const chip=button(rows.length+' '+label,()=>{projectInsight=selected?null:{id:projectId,kind};renderCards();body.querySelector('[data-insight='+kind+']')?.focus({preventScroll:true});},'ow-insight');
    chip.dataset.insight=kind;chip.disabled=!rows.length;chip.setAttribute('aria-expanded',String(selected&&rows.length>0));summary.append(chip);
   }
   if(progress.project?.dueDate)summary.append(node('span','ow-muted',uiText('交付 ')+progress.project.dueDate));
   if(projectInsight?.id===projectId){
    const list=node('div','ow-insight-list'),blocked=projectInsight.kind==='blocked';
    for(const r of blocked?progress.blocked:progress.overdue){
     const t=blocked?r.task:r;const link=button(t.text,()=>editTask(t),'ow-insight-row');
     link.append(node('small','ow-muted',blocked?uiText('等待 ')+r.waiting.join('、'):t.dueDate));list.append(link);
    }
    if(list.childElementCount)summary.append(list);
   }
  }
  const cards=$('office-cards');if(!cards)return;cards.replaceChildren();const tasks=taskList(s,term),paths=term?duplicateTaskPaths(s,tasks):new Map();
  if(view==='projects'&&projectId&&projectView!=='board'){renderProjectTree(cards,s,tasks,paths,term);return;}cards.classList.toggle('ow-board',view==='projects'&&!!projectId);
  if(view==='projects'&&!projectId){cards.append(node('p','ow-empty',s.projects.length?uiText('请选择项目'):uiText('暂无项目')));return;}
  const groups=view==='projects'?STAGES:['全部任务'];
  for(const stage of groups){const column=node('section','ow-column');const list=tasks.filter(t=>view!=='projects'||t.stage===stage);column.append(node('h3','',`${stage} · ${list.length}`));
   if(view==='projects'){
    column.addEventListener('dragover',e=>{if(draggedTask){e.preventDefault();column.classList.add('ow-drop');}});
    column.addEventListener('dragleave',()=>column.classList.remove('ow-drop'));
    column.addEventListener('drop',e=>{if(!draggedTask)return;e.preventDefault();column.classList.remove('ow-drop');try{act('task',{id:draggedTask,stage});render();}catch(err){message(err);}draggedTask='';window.officeInteractionBusy=false;});
   }
   const paged=pager.page(list,[view,projectId,stage,term].join('|'),50,renderCards);if(paged.controls)column.append(paged.controls);
   for(const t of paged.items){
    const card=node('article','ow-task'+(t.done?' ow-done':''));card.dataset.taskId=t.id;card.draggable=true;
    card.ondragstart=e=>{if(e.target.closest('button,input,select')){e.preventDefault();return;}draggedTask=t.id;window.officeInteractionBusy=true;e.dataTransfer.setData('application/x-island-task',t.id);e.dataTransfer.effectAllowed='move';};
    card.ondragend=()=>{draggedTask='';window.officeInteractionBusy=false;};
    const line=node('div','ow-task-line'),done=input('checkbox');done.checked=t.done;done.setAttribute('aria-label',uiText('完成 ')+t.text);done.onchange=()=>{act('done',{id:t.id,done:done.checked});renderCards();};
    line.append(done,button(t.text,()=>editTask(t),'ow-task-title'),button('▶',()=>core.focus(t.id),'ow-play'));line.lastChild.title=uiText('关联任务并开始专注');card.append(line);
    const meta=node('div','ow-meta');const project=s.projects.find(p=>p.id===t.projectId);if(paths.has(t.id))appendSearchPath(meta,paths.get(t.id));else if(project&&view!=='projects')meta.append(node('span','',project.name));if(t.dueDate)meta.append(node('span','',t.dueDate));if(t.requester)meta.append(node('span','',t.requester));if(t.attachments?.length)meta.append(node('span','',uiText("附件 {0}", t.attachments.length)));if(t.sourceImageId&&(t.attachments?.length)){
     const source=button(uiText('原图'),run(()=>previewTaskAttachment(t,sourceId(t))),'ow-chip');source.title=uiText('查看任务原图');meta.append(source);
    }card.append(meta);
    if(t.dependencies?.length){const deps=node('div','ow-deps');for(const id of t.dependencies.slice(0,3)){const prior=s.todos.find(t=>t.id===id);if(prior)deps.append(button((prior.done?'✓ ':'← ')+prior.text,()=>editTask(prior),'ow-chip'));}if(t.dependencies.length>3)deps.append(button(uiText('全部 ')+t.dependencies.length+uiText(' 项'),()=>editTask(t),'ow-chip'));card.append(deps);}
    if(view==='projects'){const row=node('div','ow-connect');const b=button(linkFrom===t.id?uiText('取消连接'):uiText('连接'),()=>{linkFrom=linkFrom===t.id?'':t.id;renderCards();},'ow-chip');b.title=uiText('选择前置任务，再选择后续任务');row.append(b);
     if(linkFrom&&linkFrom!==t.id)row.append(button(uiText('设为后续'),run(()=>{act('task',{id:t.id,dependencies:[...new Set([...(t.dependencies||[]),linkFrom])]});linkFrom='';renderCards();}),'ow-chip'));
     const target=button(uiText('＋ 前置'),()=>editTask(t),'ow-chip');target.title=uiText('将前置任务拖到这里关联');target.ondragover=e=>{if(draggedTask&&draggedTask!==t.id){e.preventDefault();e.stopPropagation();}};target.ondrop=e=>{if(!draggedTask)return;e.preventDefault();e.stopPropagation();try{act('task',{id:t.id,dependencies:[...new Set([...(t.dependencies||[]),draggedTask])]});render();}catch(err){message(err);}draggedTask='';window.officeInteractionBusy=false;};row.append(target);card.append(row);
    }column.append(card);
   }if(!list.length)column.append(node('p','ow-empty',uiText('暂无任务')));cards.append(column);
  }
 }
 function renderProjectTree(cards,s,tasks,paths,term){
  cards.classList.remove('ow-board');cards.classList.add('ow-project-tree');
  const all=projectTree(s.todos,projectId),{byId,children}=taskIndex(s.todos),matches=new Set(tasks.map(t=>t.id));
  if(term)for(const t of tasks){let p=t.parentId;while(p&&!matches.has(p)){matches.add(p);p=byId.get(p)?.parentId;}}
  const hiddenDepth=[],rows=all.filter(({task:t,depth})=>{if(term)return matches.has(t.id);if(projectView==='canvas')return true;while(hiddenDepth.length&&hiddenDepth.at(-1)>=depth)hiddenDepth.pop();const hidden=hiddenDepth.length>0;if(collapsed.has(t.id))hiddenDepth.push(depth);return !hidden;});
  const key=[projectId,projectView,term].join('|'),size=projectView==='canvas'?50:100;
  if(taskPageTarget){const i=rows.findIndex(r=>r.task.id===taskPageTarget);if(i>=0)pager.at(key,i,size);taskPageTarget='';}
  const paged=pager.page(rows,key,size,()=>{canvasScroll.delete(projectId);renderCards();});if(paged.controls)cards.append(paged.controls);
  const root=node('div','ow-tree-root');root.append(node('strong','',s.projects.find(p=>p.id===projectId)?.name||uiText('项目')),node('span','ow-muted',`${all.filter(r=>r.task.done).length} / ${all.length}`));root.title=uiText('将任务拖到这里，移回项目根节点');root.dataset.parentId='';dropParent(root,'');if(projectView!=='canvas')cards.append(root);
  if(projectView==='canvas'){renderCanvas(cards,paged.items,s,paths,term,all,size);return;}
  const unfinished=new Map();
  for(let i=all.length-1;i>=0;i--){
   const t=all[i].task;
   if(t.parentId)unfinished.set(t.parentId,(unfinished.get(t.parentId)||0)+(unfinished.get(t.id)||0)+(t.done?0:1));
  }
  const tree=node('div','ow-tree-list');tree.setAttribute('role','list');tree.setAttribute('aria-label',uiText('项目任务树'));
  for(const {task:t,depth} of paged.items){
   const row=node('article','ow-tree-row'+(t.done?' ow-done':''));row.dataset.taskId=t.id;row.style.setProperty('--depth',Math.min(depth,8));row.setAttribute('role','listitem');row.draggable=true;taskDrag(row,t);dropParent(row,t.id);
   const hasChildren=children.has(t.id),fold=button(hasChildren?(collapsed.has(t.id)?'›':'⌄'):'·',()=>{if(collapsed.has(t.id))collapsed.delete(t.id);else collapsed.add(t.id);renderCards();},'ow-fold');fold.disabled=!hasChildren;fold.setAttribute('aria-label',(collapsed.has(t.id)?uiText('展开'):uiText('折叠'))+' '+t.text);if(hasChildren)fold.setAttribute('aria-expanded',String(!collapsed.has(t.id)));
   const done=input('checkbox');done.checked=t.done;done.setAttribute('aria-label',uiText('完成 ')+t.text);done.onchange=()=>{act('done',{id:t.id,done:done.checked});renderCards();};
   const copy=node('div','ow-tree-copy');copy.append(button(t.text,()=>editTask(t),'ow-task-title'));const meta=node('span','ow-muted',[t.stage,t.dueDate,t.requester].filter(Boolean).join(' · '));if(hasChildren){
    const count=node('span','ow-branch-count',uiText('子项待办 ')+(unfinished.get(t.id)||0));count.title=uiText('本分支所有层级的未完成子任务数');meta.append(' · ',count);
   }
   appendSearchPath(copy,paths.get(t.id));copy.append(meta);
   const add=button('＋',()=>editTask({text:'',projectId,parentId:t.id,stage:t.stage,dependencies:[],attachments:[]}),'ow-chip');add.title=uiText('添加子任务');add.setAttribute('aria-label',uiText('添加子任务：')+t.text);
   const focus=button('▶',()=>core.focus(t.id),'ow-play');focus.title=uiText('开始专注');focus.setAttribute('aria-label',uiText('专注 ')+t.text);
   const grip=node('span','ow-tree-grip','⠿');grip.title=uiText('拖动调整归属');grip.setAttribute('aria-hidden','true');row.append(grip,fold,done,copy,add,focus);tree.append(row);
  }
  if(!rows.length)tree.append(node('p','ow-empty',term?uiText('没有匹配任务'):uiText('添加任务，逐步拆分项目。')));cards.append(tree);
 }
 function taskDrag(element,t){
  element.ondragstart=e=>{if(e.target.closest('button,input,select')){e.preventDefault();return;}draggedTask=t.id;window.officeInteractionBusy=true;e.dataTransfer.setData('application/x-island-task',t.id);e.dataTransfer.effectAllowed='move';};
  element.ondragend=()=>{draggedTask='';window.officeInteractionBusy=false;document.querySelectorAll('.ow-drop').forEach(e=>e.classList.remove('ow-drop'));};
 }
 function dropParent(element,parentId){
  element.ondragover=e=>{if(draggedTask&&draggedTask!==parentId){e.preventDefault();e.stopPropagation();element.classList.add('ow-drop');}};
  element.ondragleave=()=>element.classList.remove('ow-drop');
  element.ondrop=e=>{if(!draggedTask)return;e.preventDefault();e.stopPropagation();element.classList.remove('ow-drop');try{act('task',{id:draggedTask,parentId,position:null});collapsed.delete(parentId);renderCards();}catch(err){message(err);}finally{draggedTask='';window.officeInteractionBusy=false;}};
 }
 function renderCanvas(cards,rows,s,paths,term,all,pageSize){
  const controls=node('div','ow-canvas-tools');
  controls.append(button(uiText('＋ 任务'),()=>compose(),'ow-primary'));
  const zoomLabel=node('span','ow-muted');
  const smaller=button('−',()=>setZoom(Math.max(.5,canvasZoom-.25)),'ow-chip');
  const larger=button('＋',()=>setZoom(Math.min(1.5,Math.max(.5,canvasZoom+.25))),'ow-chip');
  for(const [b,label] of [[smaller,'缩小画布'],[larger,'放大画布']]){b.title=label;b.setAttribute('aria-label',label);}
  function setZoom(value){
   canvasZoom=value;world.style.zoom=String(value);zoomLabel.textContent=Math.round(value*100)+'%';
   smaller.disabled=value<=.5;larger.disabled=value>=1.5;
  }
  const fit=button('⛶',fitNodes,'ow-chip');fit.title=uiText('适合全部节点');fit.setAttribute('aria-label',fit.title);fit.disabled=!rows.length;
  const layout=button(uiText('自动布局'),run(()=>{
   const result=act('project-layout',{projectId:ownerProject});
   if(result.previous.length)layoutUndo.set(ownerProject,result.previous);
   renderCards();
  }),'ow-chip');
  controls.append(smaller,larger,zoomLabel,fit,layout);
  if(layoutUndo.has(projectId)){
   const undo=button('↶',run(()=>{
    const positions=layoutUndo.get(ownerProject);if(!positions)return;
    const result=act('project-layout-undo',{projectId:ownerProject,positions});
    layoutUndo.delete(ownerProject);renderCards();
    if(result.restored<positions.length)core.toast(uiText('已保留之后的任务变动'));
   }),'ow-chip');
   undo.title=uiText('撤销自动布局');undo.setAttribute('aria-label',undo.title);controls.append(undo);
  }
  cards.append(controls);
  const viewport=node('div','ow-canvas'),world=node('div','ow-canvas-world');viewport.tabIndex=0;viewport.setAttribute('aria-label',uiText('项目画布，可滚动查看'));viewport.title=uiText('双击空白处添加任务');setZoom(canvasZoom);
  const defaultPoint=(depth,index)=>({x:28+Math.min(depth,8)*350,y:28+index*150});
  const points=new Map(rows.map(({task:t,depth},i)=>[t.id,t.position?{...t.position}:defaultPoint(depth,i)]));
  let width=Math.max(1050,...[...points.values()].map(p=>p.x+340)),height=Math.max(440,...[...points.values()].map(p=>p.y+150));world.style.width=width+'px';world.style.height=height+'px';
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('ow-tree-lines');svg.setAttribute('width',width);svg.setAttribute('height',height);world.append(svg);
  const ownerProject=projectId;const byId=new Map(s.todos.map(t=>[t.id,t]));
  function fitNodes(){
   if(!viewport.clientWidth||!viewport.clientHeight||!points.size)return;
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const card of world.querySelectorAll('.ow-canvas-node')){
    const p=points.get(card.dataset.taskId);
    left=Math.min(left,p.x);top=Math.min(top,p.y);
    right=Math.max(right,p.x+card.offsetWidth);bottom=Math.max(bottom,p.y+card.offsetHeight);
   }
   const padding=12;
   setZoom(Math.min(1.5,Math.max(1,viewport.clientWidth-2*padding)/(right-left||1),Math.max(1,viewport.clientHeight-2*padding)/(bottom-top||1)));
   viewport.scrollLeft=Math.max(0,(left+right)*canvasZoom/2-viewport.clientWidth/2);
   viewport.scrollTop=Math.max(0,(top+bottom)*canvasZoom/2-viewport.clientHeight/2);
   canvasScroll.set(ownerProject,{x:viewport.scrollLeft,y:viewport.scrollTop});
  }
  function locate(id){
   if(!byId.has(id))return;
   query='';taskPageTarget=id;canvasScroll.delete(projectId);render();
   focusNode(id);
  }
  function focusNode(id){
   const target=Array.from(body.querySelectorAll('.ow-canvas-node')).find(card=>card.dataset.taskId===id);
   target?.querySelector('.ow-canvas-handle')?.focus({preventScroll:true});
   target?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }

  function composeChild(parent){
   const origin=points.get(parent.id),occupied=[];
   // A new child is appended after existing siblings. Include stored positions on other pages.
   for(const task of s.todos)if(task.projectId===ownerProject&&task.position)occupied.push({...task.position,height:150});
   // Saving clears the search and opens the page containing the appended child.
   const parentIndex=all.findIndex(row=>row.task.id===parent.id);
   let insertion=parentIndex+1;
   while(insertion<all.length&&all[insertion].depth>all[parentIndex].depth)insertion++;
   const pageStart=Math.floor(insertion/pageSize)*pageSize;
   for(let i=pageStart;i<Math.min(all.length+1,pageStart+pageSize);i++){
    if(i===insertion)continue;
    const row=all[i<insertion?i:i-1];
    if(!row.task.position)occupied.push({...defaultPoint(row.depth,i-pageStart),height:150});
   }
   for(const card of world.querySelectorAll('.ow-canvas-node')){
    occupied.push({...points.get(card.dataset.taskId),height:Math.max(150,card.offsetHeight+12)});
   }
   const firstX=Math.min(10000,origin.x+350),columns=[firstX];
   for(let x=firstX+350;x<=10000;x+=350)columns.push(x);
   for(let x=firstX-350;x>=0;x-=350)columns.push(x);
   for(const x of columns){
    const column=occupied.filter(p=>Math.abs(p.x-x)<320).sort((a,b)=>a.y-b.y);
    for(const start of [Math.min(10000,origin.y),0]){
     let y=start;
     for(const p of column){
      if(y+150<=p.y)break;
      if(y<p.y+p.height)y=p.y+p.height;
     }
     if(y<=10000){compose({x,y},parent);return;}
    }
   }
   core.toast(uiText('附近没有空位，可先移动节点'));
  }

  function compose(position,parent){
   const existing=world.querySelector('.ow-canvas-compose input');if(existing){existing.focus();return;}
   const scale=world.getBoundingClientRect().width/width||1;
   const point=position||{x:(viewport.scrollLeft+viewport.clientWidth/2)/scale-150,y:(viewport.scrollTop+viewport.clientHeight/2)/scale-45};
   point.x=Math.max(0,Math.min(10000,point.x));point.y=Math.max(0,Math.min(10000,point.y));
   width=Math.max(width,point.x+340);height=Math.max(height,point.y+150);world.style.width=width+'px';world.style.height=height+'px';svg.setAttribute('width',width);svg.setAttribute('height',height);
   const form=node('form','ow-canvas-compose'),title=input('text','',uiText('任务名称'));title.maxLength=140;title.required=true;title.setAttribute('aria-label',uiText('画布任务名称'));form.style.left=point.x+'px';form.style.top=point.y+'px';
   const locked=[...cards.querySelectorAll('.task-pagination button,.task-pagination input,.ow-canvas-tools button')].map(el=>[el,el.disabled]);for(const [el]of locked)el.disabled=true;
   const close=()=>{form.remove();for(const [el,disabled]of locked)el.disabled=disabled;viewport.focus();},save=button('✓',()=>{},'ow-chip'),cancel=button('×',close,'ow-chip');save.type='submit';save.title=uiText('添加任务');save.setAttribute('aria-label',uiText('添加画布任务'));cancel.title=uiText('取消');cancel.setAttribute('aria-label',uiText('取消添加任务'));form.append(title,save,cancel);
   form.onsubmit=e=>{e.preventDefault();if(!title.value.trim()){title.focus();return;}try{const added=act('task',{text:title.value,projectId:ownerProject,parentId:parent?.id||'',stage:parent?.stage||STAGES[0],position:point});taskPageTarget=added.todo.id;rememberProject(ownerProject,added.todo.id);form.remove();query='';render();focusNode(added.todo.id);}catch(err){message(err);}};
   form.onkeydown=e=>{if(e.isComposing){if(e.key==='Enter')e.preventDefault();return;}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}};
   world.append(form);title.focus();form.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  world.addEventListener('dblclick',e=>{if(e.target.closest('.ow-canvas-node,.ow-canvas-compose'))return;const rect=world.getBoundingClientRect(),scale=rect.width/width||1;compose({x:(e.clientX-rect.left)/scale,y:(e.clientY-rect.top)/scale});});
  viewport.addEventListener('keydown',e=>{if(e.target===viewport&&e.key==='Enter'){e.preventDefault();compose();}});
  const attached=new Map(rows.map(({task})=>[task.id,[]]));
  function drawLink({path,from,to,kind}){
   const a=points.get(from),b=points.get(to),x=a.x+300,y=a.y+50;
   const targetY=b.y+50,sign=Math.sign(targetY-y);
   path.setAttribute('d',kind==='parent'&&b.x>x+40&&Math.abs(targetY-y)>32?`M ${x} ${y} Q ${x+24} ${y} ${x+24} ${y+sign*16} L ${x+24} ${targetY-sign*16} Q ${x+24} ${targetY} ${x+40} ${targetY} L ${b.x} ${targetY}`:`M ${x} ${y} C ${x+50} ${y} ${b.x-50} ${targetY} ${b.x} ${targetY}`);
  }
  for(const {task} of rows){
   for(const [from,kind] of [[task.parentId,'parent'],...(task.dependencies||[]).map(id=>[id,'dependency'])]){
    if(!points.has(from))continue;
    const path=document.createElementNS(svg.namespaceURI,'path'),link={path,from,to:task.id,kind};
    path.setAttribute('class',kind);drawLink(link);svg.append(path);
    attached.get(from).push(link);attached.get(task.id).push(link);
   }
  }
  for(const {task:t}of rows){
   const card=node('article','ow-canvas-node'+(t.done?' ow-done':''));card.dataset.taskId=t.id;const point=points.get(t.id);card.style.left=point.x+'px';card.style.top=point.y+'px';
   const handle=button(t.text,()=>editTask(t),'ow-canvas-handle');handle.title=uiText('拖动调整位置，点击编辑');const meta=node('div','ow-meta',t.stage+(t.done?uiText(' · 已完成'):''));
   const child=button('＋',()=>composeChild(t),'ow-chip');child.title=uiText('添加子任务');child.setAttribute('aria-label',uiText('添加子任务：')+t.text);meta.append(child);
   const outside=[...new Set([t.parentId,...(t.dependencies||[])])].filter(id=>id&&byId.has(id)&&!points.has(id));
   function reference(id,full){
    const other=byId.get(id),role=id===t.parentId?'父任务':'前置';
    const link=button(full?role+' · '+other.text:role+' ↗',()=>locate(id),'ow-chip');link.title=other.text;link.setAttribute('aria-label',uiText('定位任务：')+other.text);return link;
   }
   for(const id of outside.slice(0,2))meta.append(reference(id,false));
   if(outside.length>2){
    const more=node('details','ow-extra-links'),summary=node('summary','ow-chip','+'+(outside.length-2));
    summary.setAttribute('aria-label',uiText('其余 ')+(outside.length-2)+uiText(' 个跨页关联'));more.append(summary);
    const links=node('div','ow-link-options');more.ontoggle=()=>{
     if(more.open&&!links.childElementCount)for(const id of outside.slice(2))links.append(reference(id,true));
    };
    more.append(links);meta.append(more);
   }
   card.append(handle);appendSearchPath(card,paths.get(t.id));card.append(meta,node('span','ow-canvas-priority hidden'));world.append(card);
   let drag=null,suppress=false,frame=null;
   const place=()=>{
    if(frame!==null){window.cancelAnimationFrame(frame);frame=null;}
    const p=points.get(t.id);card.style.left=p.x+'px';card.style.top=p.y+'px';
    for(const link of attached.get(t.id))drawLink(link);
   };
   const cancel=()=>{if(!drag)return;points.set(t.id,drag.start);drag=null;window.officeInteractionBusy=false;suppress=true;place();};
   let keyboardStart=null;
   handle.title+=uiText('；空格开始移动，方向键微调，回车保存，Esc 取消');
   handle.setAttribute('aria-keyshortcuts','Space');
   const stopKeyboard=save=>{
    if(!keyboardStart)return;
    const start=keyboardStart;keyboardStart=null;card.classList.remove('ow-keyboard-moving');
    const current=points.get(t.id);
    try{
     if(save&&(current.x!==start.x||current.y!==start.y)){act('task',{id:t.id,position:current});rememberProject(ownerProject,t.id);}
     else if(!save){points.set(t.id,start);place();}
    }catch(err){points.set(t.id,start);place();message(err);}
   };
   handle.addEventListener('keydown',e=>{
    if(e.isComposing||drag||e.altKey||e.ctrlKey||e.metaKey)return;
    if(!keyboardStart){
     if(e.key!==' '||e.repeat)return;
     e.preventDefault();keyboardStart={...points.get(t.id)};card.classList.add('ow-keyboard-moving');return;
    }
    const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if(!delta&&!['Enter','Escape',' '].includes(e.key))return;
    e.preventDefault();e.stopPropagation();
    if(delta){const p=points.get(t.id),step=e.shiftKey?10:1;points.set(t.id,{x:Math.max(0,Math.min(width-320,p.x+delta[0]*step)),y:Math.max(0,Math.min(height-130,p.y+delta[1]*step))});place();card.scrollIntoView?.({block:'nearest',inline:'nearest'});}
    else if(e.key!==' ')stopKeyboard(e.key==='Enter');
   });
   handle.addEventListener('blur',()=>stopKeyboard(false));
   handle.addEventListener('pointerdown',e=>{if(e.button!==0||e.isPrimary===false)return;stopKeyboard(false);drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:{...points.get(t.id)},moved:false,scale:world.getBoundingClientRect().width/width||1};suppress=false;window.officeInteractionBusy=true;try{handle.setPointerCapture?.(e.pointerId);}catch{}});
   handle.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(!(e.buttons&1)){cancel();return;}const dx=(e.clientX-drag.x)/drag.scale,dy=(e.clientY-drag.y)/drag.scale;drag.moved=drag.moved||Math.abs(dx)+Math.abs(dy)>5;if(!drag.moved)return;points.set(t.id,{x:Math.max(0,Math.min(width-320,drag.start.x+dx)),y:Math.max(0,Math.min(height-130,drag.start.y+dy))});if(frame===null)frame=window.requestAnimationFrame(place);});
   handle.addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const current=drag;drag=null;suppress=current.moved;try{if(current.moved){if(frame!==null)place();act('task',{id:t.id,position:points.get(t.id)});rememberProject(ownerProject,t.id);}}catch(err){points.set(t.id,current.start);place();message(err);}finally{window.officeInteractionBusy=false;}});
   handle.addEventListener('pointercancel',cancel);handle.addEventListener('lostpointercapture',cancel);
   handle.addEventListener('click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();suppress=false;}},true);
  }
  viewport.append(world);cards.append(viewport);const scroll=canvasScroll.get(ownerProject);if(scroll){viewport.scrollLeft=scroll.x;viewport.scrollTop=scroll.y;}viewport.addEventListener('scroll',()=>canvasScroll.set(ownerProject,{x:viewport.scrollLeft,y:viewport.scrollTop}));
  if(!rows.length){const hint=node('div','ow-canvas-hint',term?uiText('没有匹配任务'):uiText('双击添加任务'));viewport.append(hint);}refreshCanvasPriorities();
 }
 function refreshCanvasPriorities(){
  const placements=core.snapshot().taskPlan?.placements||[],labels={do:uiText('重要 · 紧急'),schedule:uiText('重要 · 不紧急'),delegate:uiText('不重要 · 紧急'),later:uiText('不重要 · 不紧急')};
  for(const card of panel.querySelectorAll('.ow-canvas-node')){const badge=card.querySelector('.ow-canvas-priority'),label=labels[placements.find(p=>p.taskId===card.dataset.taskId)?.quadrant];if(badge){badge.textContent=label||'';badge.classList.toggle('hidden',!label);badge.title=label?uiText('优先级：')+label:'';}}
 }

 function projectEditor(p,resume=false){
  if(!resume){if(!enterDetail())return;const key=p?.id||'new';projectDraft={key,data:projectDrafts.get(key)||{...p}};projectDrafts.set(key,projectDraft.data);render();return;}
  const form=node('form','ow-form');form.id='office-project-editor';const controls={};
  for(const [key,label,type,max]of [['name','项目名称','text',80],['owner','负责人','text',120],['requester','需求方','text',120],['startDate','开始日期','date'],['dueDate','交付日期','date'],['goal','交付目标','textarea',2000],['acceptance','验收要求','textarea',2000],['background','业务背景','textarea',2000]]){
   const e=type==='textarea'?node('textarea'):input(type);e.value=p?.[key]||'';if(max)e.maxLength=max;e.setAttribute('aria-label',label);controls[key]=e;e.oninput=()=>projectDraft.data[key]=e.value;form.append(field(label,e));
  }
  const archived=input('checkbox');archived.checked=p?.archived||false;archived.onchange=()=>projectDraft.data.archived=archived.checked;form.append(field(uiText('归档'),archived),button(uiText('保存'),run(()=>{const values=Object.fromEntries(Object.entries(controls).map(([k,e])=>[k,e.value]));const r=act('project',{...p,...values,archived:archived.checked});projectId=r.project.id;rememberProject(projectId);projectDrafts.delete(projectDraft.key);projectDraft=null;goBack();core.expression?.('happy');}),'ow-primary'));form.onsubmit=e=>e.preventDefault();body.replaceChildren(form);controls.name.focus();
 }
 function openAddedTasks(ids){
  const added=new Set(ids),tasks=core.snapshot().todos.filter(t=>added.has(t.id));
  if(!tasks.length){core.toast(uiText('这些待办已移除'));return;}
  if(tasks.length===1){editTask(tasks[0]);return;}
  if(!enterDetail())return;
  const list=node('div','ow-insight-list');
  for(const t of tasks)list.append(button(t.text,()=>{const latest=core.snapshot().todos.find(item=>item.id===t.id);if(latest)editTask(latest);else core.toast(uiText('这条待办已移除'));},'ow-insight-row'));
  showSurface(uiText('已添加待办'),[list]);
 }
 let recentRecords=[];
 function editTask(task,attachment,origin=''){
  if(!enterDetail())return;editorOrigin=origin;
  if(task?.id)recentRecords=[{id:task.id,query,projectId,view},...recentRecords.filter(r=>r.id!==task.id)].slice(0,5);
  if(view==='projects'&&task?.projectId&&task.id)rememberProject(task.projectId,task.id);
  const draftKey=task?.id||origin+':'+(task?.text||'new')+':'+view+':'+projectId;
  editor=taskDrafts.get(draftKey)||{...(task||{text:'',dueDate:'',projectId:view==='projects'?projectId:'',stage:STAGES[0],dependencies:[],attachments:[]})};editor._draftKey=draftKey;taskDrafts.set(draftKey,editor);editor.attachments=[...(editor.attachments||[])];for(const id of Array.isArray(attachment)?attachment:[attachment])if(id&&!editor.attachments.includes(id))editor.attachments.push(id);render();
 }
 function projectBranchTools(form,head,s,task){
  const {byId}=taskIndex(s.todos),ancestors=[],seen=new Set([task.id]);
  let parent=byId.get(task.parentId);
  while(parent&&parent.projectId===task.projectId&&!seen.has(parent.id)){
   ancestors.push(parent);seen.add(parent.id);parent=byId.get(parent.parentId);
  }
  if(ancestors.length){
   const path=node('nav','ow-ancestor-path');path.setAttribute('aria-label',uiText('上级任务'));
   for(const ancestor of ancestors.reverse()){
    const jump=button(ancestor.text,()=>editTask(ancestor),'ow-chip');
    jump.title=uiText('打开上级任务：')+ancestor.text;path.append(jump);
   }
   form.append(path);
  }
  const copy=button(uiText('复制分支'),run(async()=>{
   const latest=core.snapshot(),rows=projectTree(latest.todos,task.projectId);
   const start=rows.findIndex(r=>r.task.id===task.id);
   if(start<0){core.toast(uiText('任务已移除'));return;}
   const depth=rows[start].depth,lines=[];
   for(let i=start;i<rows.length&&(i===start||rows[i].depth>depth);i++){
    const row=rows[i];lines.push('  '.repeat(row.depth-depth)+(row.task.done?'- [x] ':'- [ ] ')+row.task.text.replace(/[\r\n]+/g,' '));
   }
   await navigator.clipboard.writeText(lines.join('\n'));core.toast(uiText('已复制 ')+lines.length+uiText(' 项'));
  }),'ow-chip');head.append(copy);
 }

 function renderEditor(){
  const s=core.snapshot(),form=node('form','ow-form');form.id='office-task-editor';if(editor.id)form.dataset.taskId=editor.id;form.onsubmit=e=>e.preventDefault();
  const title=input('text',editor.text,uiText('任务名称'));title.maxLength=140;title.required=true;title.oninput=()=>editor.text=title.value;
  const due=input('date',editor.dueDate||'');due.onchange=()=>editor.dueDate=due.value;
  const project=select([['','日常待办'],...s.projects.map(p=>[p.id,p.name])],editor.projectId||'');project.onchange=()=>{editor.projectId=project.value;editor.dependencies=[];editor.parentId='';render();};
  const stage=select(STAGES.map(x=>[x,x]),editor.stage||STAGES[0]);stage.onchange=()=>editor.stage=stage.value;
  const finish=()=>goBack();
  const head=node('div','ow-toolbar');head.append(button(uiText('保存'),run(()=>{if(navigationBusy())return;act('task',editor);taskDrafts.delete(editor._draftKey);finish();core.expression?.('happy');}),'ow-primary'));if(editor.id)head.append(button(uiText('删除'),()=>{if(confirm(uiText('删除这条任务？专注记录会保留。'))){act('delete',{id:editor.id});taskDrafts.delete(editor._draftKey);finish();}}));form.append(head);
  if(editor.id){const task=s.todos.find(t=>t.id===editor.id);
   head.append(button(uiText('日程'),()=>jump('agenda'),'ow-chip'));
   if(task?.sourceImageId&&(task.attachments?.length))head.append(button(uiText('原图'),run(()=>previewAttachment(sourceId(task),task.sourceRegion,task.sourceQuote)),'ow-chip'));
  }
  const savedTask=editor.id&&s.todos.find(t=>t.id===editor.id);
  if(savedTask)wrap.extras(form,savedTask);
  if(savedTask?.projectId&&view==='projects'){
   const today=iconButton('calendar',()=>{
    if(!allowed())return;
    if(!core.snapshot().todos.some(t=>t.id===savedTask.id)){core.toast(uiText('任务已移除'));return;}
    open('agenda',{child:true,preserveCard:true});agenda.openTaskToday(savedTask.id);
   });
   today.title=uiText('查看今日安排');today.setAttribute('aria-label',today.title);head.append(today);
  }
  if(savedTask?.projectId&&savedTask.projectId===editor.projectId)projectBranchTools(form,head,s,savedTask);
  form.append(field(uiText('任务'),title));
  const row=node('div','ow-fields');row.append(field(uiText('日期'),due),field(uiText('项目'),project));if(editor.projectId){row.append(field(uiText('阶段'),stage));const excluded=descendantIds(s.todos,editor.id),choices=projectTree(s.todos,editor.projectId).filter(({task:t})=>t.id!==editor.id&&!excluded.has(t.id));
   const parentWrap=node('div','ow-reference-picker'),find=input('search','',uiText('搜索父任务')),parentList=node('div');find.setAttribute('aria-label',uiText('搜索父任务'));let parentQuery='';
   const drawParent=()=>{const filtered=choices.filter(r=>r.task.text.toLowerCase().includes(parentQuery.toLowerCase())),page=pager.page(filtered,'parent|'+(editor.id||'new')+'|'+parentQuery,80,drawParent);const pairs=page.items.map(({task:t,depth})=>[t.id,'　'.repeat(Math.min(depth,8))+t.text]);const selected=s.todos.find(t=>t.id===editor.parentId);if(selected&&!pairs.some(p=>p[0]===selected.id))pairs.unshift([selected.id,selected.text]);const parent=select([['','项目根节点'],...pairs],editor.parentId||'');parent.setAttribute('aria-label',uiText('父任务'));parent.onchange=()=>editor.parentId=parent.value;parentList.replaceChildren(parent,...(page.controls?[page.controls]:[]));};find.oninput=()=>{parentQuery=find.value;drawParent();};parentWrap.append(find,parentList);drawParent();row.append(field(uiText('归属'),parentWrap));}form.append(row);
  const details=node('details','ow-details');details.open=editor._detailsOpen??!!(editor.id||editor.attachments.length);details.ontoggle=()=>{if(details.isConnected&&editor)editor._detailsOpen=details.open;};details.append(node('summary','',uiText('更多信息')));
  const estimate=input('number');estimate.min='5';estimate.max='480';estimate.step='1';estimate.value=editor.estimateMinutes??'';estimate.oninput=()=>editor.estimateMinutes=estimate.value===''?null:estimate.valueAsNumber;
  const deadline=input('time');deadline.value=editor.dueTime||'';deadline.oninput=()=>editor.dueTime=deadline.value;
  details.append(field(uiText('预计分钟'),estimate),field(uiText('截止时刻'),deadline));
  if(savedTask)details.append(button(uiText('设为下次续做'),run(()=>{const upcoming=(savedTask.timeBlocks||[]).filter(b=>b.date>=new Date().toLocaleDateString('sv-SE')).sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start)[0];act('wrap-resume',{taskId:savedTask.id,blockId:upcoming?.id});core.toast(uiText('已记住下次工作'));}),'ow-chip'));
  for(const [key,label,type]of [['contact','对接人','text'],['requester','需求方','text'],['meetingAt','对接时间','datetime-local'],['definition','数据口径','textarea'],['background','业务背景','textarea'],['notes','备注','textarea'],['acceptance','验收要求','textarea']]){
   const e=type==='textarea'?node('textarea'):input(type);e.value=editor[key]||'';e.maxLength=['contact','requester'].includes(key)?120:2000;e.oninput=()=>editor[key]=e.value;details.append(field(label,e));
  }
  if(savedTask){
   for(const w of savedTask.waitHistory||[])details.append(node('small','ow-muted',uiText('等待 ')+w.start+' → '+(w.end||uiText('复查 ')+w.review)));
   for(const r of savedTask.noteSources||[]){const item=node('details','ow-details');item.append(node('summary','',r.title+' · '+r.date+' · '+r.id.slice(-6)),node('p','',r.notes));details.append(item);}
   if(savedTask.done)details.append(button(uiText('复用字段'),()=>window.dispatchEvent(new CustomEvent('island-meeting-reuse',{detail:{id:savedTask.id}}))));
   if(s.todos.some(t=>t.id!==savedTask.id&&taskSearchKey(t.text)===taskSearchKey(savedTask.text)))details.append(button(uiText('合并同名待办'),()=>window.dispatchEvent(new CustomEvent('island-meeting-inbox',{detail:{kind:'merge',id:savedTask.id}}))));
  }
  if(editor.projectId){const deps=node('div','ow-dependency-editor'),title=node('h3','',uiText('前置任务')),find=input('search','',uiText('搜索前置任务')),list=node('div');find.setAttribute('aria-label',uiText('搜索前置任务'));const choices=s.todos.filter(t=>t.projectId===editor.projectId&&t.id!==editor.id);let text='';
   const count=()=>title.textContent=uiText('前置任务 · ')+(editor.dependencies||[]).length;
   const draw=()=>{const page=pager.page(choices.filter(t=>t.text.toLowerCase().includes(text.toLowerCase())),'deps|'+(editor.id||'new')+'|'+text,50,draw);list.replaceChildren(...(page.controls?[page.controls]:[]));const selected=new Set(editor.dependencies||[]);for(const t of page.items){const c=input('checkbox');c.checked=selected.has(t.id);c.onchange=()=>{editor.dependencies=c.checked?[...new Set([...(editor.dependencies||[]),t.id])]:(editor.dependencies||[]).filter(id=>id!==t.id);count();};list.append(field(t.text,c));}};find.oninput=()=>{text=find.value;draw();};deps.append(title,find,list);count();draw();details.append(deps);}
  const attachments=node('div','ow-attachments');for(const id of editor.attachments){const a=attachmentItems.find(a=>a.id===id);const row=node('div','ow-toolbar');row.append(button(a?.name||uiText('附件'),run(()=>previewTaskAttachment(editor,id))),Object.assign(button('×',()=>{editor.attachments=editor.attachments.filter(x=>x!==id);render();}),{ariaLabel:uiText('移除附件 ')+(a?.name||uiText('附件'))}));
   const target=editor,picker=input('file'),references=s.todos.filter(t=>t.attachments?.includes(id)).length;picker.hidden=true;
   picker.onchange=run(async()=>{const replacement=picker.files?.[0];if(!replacement||!confirm(uiText('该附件已被 ')+references+uiText(' 项任务引用。仅替换当前任务中的附件？')))return;
    const fresh=await storeFile(replacement);if(editor!==target||!target.attachments.includes(id))return;
    target.attachments=target.attachments.map(old=>old===id?fresh.id:old);
    if(target.sourceAttachmentId===id){target.sourceAttachmentId=/^image\//.test(fresh.type)?fresh.id:'';target.sourceRegion=null;target.sourceQuote='';if(!target.sourceAttachmentId)target.sourceImageId='';}
    render();});row.append(picker,button(uiText('替换'),()=>picker.click(),'ow-chip'));attachments.append(row);}
  const file=input('file');file.multiple=true;file.setAttribute('aria-label',uiText('添加任务附件'));
  async function addAttachments(files){
   if(!files.length)return;
   if(attachmentBusy){core.toast(uiText('正在保存附件，请稍候'));return;}
   const target=editor,failures=[];
   attachmentBusy=true;window.officeInteractionBusy=true;
   for(const control of form.querySelectorAll('button,input,select,textarea'))control.disabled=true;
   try{
    for(const f of files){
     if(!f||f.isDirectory){failures.push('请选择文件');continue;}
     if(target.attachments.length>=30){failures.push('每条任务最多 30 个附件');continue;}
     try{const item=await storeFile(f);target.attachments.push(item.id);target._detailsOpen=true;}
     catch(error){failures.push(String(error?.message||error));}
    }
   }finally{
    attachmentBusy=false;window.officeInteractionBusy=false;
    if(editor===target)render();
   }
   if(failures.length)message(new Error(failures.length+' 个附件未加入 · '+failures[0]));
  }
  form.dataset.fileReceiver='task';
  form.addEventListener('island-receive-files',event=>void addAttachments(event.detail));
  file.onchange=()=>void addAttachments(Array.from(file.files));
  attachments.append(field(uiText('附件'),file));details.append(attachments);form.append(details);body.append(form);
 }
 async function storeFile(file){if(!api)throw Error('附件保存需要桌面版');if(file.size>20*1024*1024)throw Error('附件需小于 20 MB');const item=await api.stage({name:file.name,type:file.type,bytes:new Uint8Array(await file.arrayBuffer())});attachmentItems.push(item);return item;}
 window.islandDesktop?.onAttachCurrent?.(async payload=>{
  const s=core.snapshot(),draft=!panel.classList.contains('hidden')?editor:null,target=draft||s.todos.find(t=>t.id===s.activeFocus?.taskId);
  if(!target){core.toast(uiText('请先打开任务或开始任务专注'));return;}if(!allowed())return;
  const title=target.text||'未命名任务',owner=s.projects.find(p=>p.id===target.projectId)?.name||'日常待办';
  if(!confirm(uiText('把截图和阅读位置附到「')+owner+' / '+title+'」？'))return;
  let staged=null,linked=false;try{if((target.attachments||[]).length>=30)throw Error('每条任务最多 30 个附件');
   const a=staged=await api.stageDelivery({bytes:payload.bytes,name:payload.name,type:'image/png'});
   const current=draft?editor:core.snapshot().todos.find(t=>t.id===target.id);
   if(!current||(draft&&current!==draft)||(!draft&&core.snapshot().activeFocus?.taskId!==target.id))throw Error('当前任务已切换，请重新选择');
   if((current.attachments||[]).length>=30)throw Error('每条任务最多 30 个附件');
   const fields={attachments:[...(current.attachments||[]),a.id],sourceAttachmentId:a.id,sourceImageId:current.sourceImageId||a.id,sourceRegion:payload.region,sourceQuote:'',readingRegions:{...current.readingRegions,[a.id]:payload.region}};
   if(draft){Object.assign(draft,fields,{_detailsOpen:true});}else act('task',{id:current.id,...fields});linked=true;attachmentItems.push(a);if(draft)render();core.toast(draft?uiText('截图已加入草稿，保存后生效'):uiText('截图已关联'));
  }catch(e){message(e);}finally{if(staged)await api.finishDelivery({token:staged.token,discard:!linked}).catch(message);}
 });
 window.addEventListener('island-task-source',e=>{
  const t=core.snapshot().todos.find(t=>t.id===e.detail);
  if(!t?.sourceImageId||!t.attachments?.length||!allowed())return;
  open('tasks',{preserveCard:true});previewTaskAttachment(t,sourceId(t)).catch(message);
 });
 function sourceId(t){return t.attachments.includes(t.sourceAttachmentId)?t.sourceAttachmentId:t.attachments[0];}
 function previewTaskAttachment(task,id){
  const isSource=!!task.sourceImageId&&id===sourceId(task);
  return previewAttachment(id,isSource?task.sourceRegion:null,isSource?(task.sourceQuote||''):undefined,task.readingRegions?.[id]);
 }
 async function previewAttachment(id,region,quote,bookmark){
  if(!allowed())return;
  const epoch=navigationEpoch,parent=captureFrame();
  const item=attachmentItems.find(a=>a.id===id)||await api.read(id);
  const format=attachmentFormat(item);
  const content=format==='image'?(item.bytes?item:await api.read(id)):
   format==='file'?null:await (api.readTextPreview?api.readTextPreview(id):api.read(id));
  if(epoch!==navigationEpoch)return;
  const section=node('div','ow-preview'),actions=node('div','ow-toolbar');
  const save=button(uiText('另存为'),run(async()=>{
   if(!allowed())return;
   attachmentBusy=true;window.officeInteractionBusy=true;save.disabled=true;
   try{const result=await api.save(id);if(result?.ok)core.toast(uiText('原文件已另存'));}
   finally{attachmentBusy=false;window.officeInteractionBusy=false;save.disabled=false;}
  }));
  actions.append(save);
  if(format==='image'){
   const blob=new Blob([content.bytes],{type:item.type}),url=URL.createObjectURL(blob),img=node('img');
   img.src=url;img.alt=item.name;
   const area=region||bookmark;
   if(area){const frame=node('div','ow-source-frame'),marker=node('span','ow-source-region');
    marker.setAttribute('aria-label',region?uiText('原文提取范围'):uiText('截图选区'));
    const [x,y,w,h]=area;Object.assign(marker.style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'});frame.append(img,marker);section.append(frame);
    const focus=node('canvas');focus.style.maxWidth='100%';focus.hidden=true;focus.setAttribute('aria-label',uiText('标记区域'));section.append(focus);
    const zoom=button(uiText('查看标记区域'),()=>{if(!img.naturalWidth)return;const show=focus.hidden;
     if(show){const sw=img.naturalWidth*w,sh=img.naturalHeight*h,scale=Math.min(1,1600/sw,1200/sh);focus.width=Math.max(1,Math.round(sw*scale));focus.height=Math.max(1,Math.round(sh*scale));focus.getContext('2d').drawImage(img,x*img.naturalWidth,y*img.naturalHeight,sw,sh,0,0,focus.width,focus.height);}
     focus.hidden=!show;frame.hidden=show;zoom.textContent=show?uiText('查看全图'):uiText('查看标记区域');});actions.append(zoom);
   }else section.append(img);
   if(quote!==undefined&&!region)section.append(node('p','ow-muted',bookmark?uiText('仅标出截图选区，原文未定位'):uiText('原文未定位')));
   if(quote)section.append(node('blockquote','',quote));
   img.onload=img.onerror=()=>URL.revokeObjectURL(url);
   actions.append(button(uiText('贴到桌面'),run(async()=>{
    const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});
    await window.islandDesktop.shelf.pinImage({dataUrl,title:item.name,atCursor:false});
   })));
  }else if(content){
   const preview=renderTextPreview(document,section,content,format);
   if(preview?.text)actions.append(button(preview.partial?uiText('复制可见内容'):uiText('复制内容'),run(async()=>{
    await api.copyText(preview.text);core.toast(uiText('已复制'));
   })));
  }else section.append(node('p','ow-muted',formatBytes(item.size)+uiText(' · 另存后可在本机打开')));
  navigationEpoch++;backFrames.push(parent);
  showSurface(item.name,[actions,section]);
 }
 // One visible chooser owns each delivery. A detached button cannot commit its old file.
 let deliveryRound=0, hideDeliveryNames=false,activeDelivery=null;
 const relay=window.islandDesktop?.relay,privacyKey='island-delivery-private';
 const parcelHint=text=>window.islandDesktop?.shelf?.setParcelHint?.('delivery',text);
 try{hideDeliveryNames=localStorage.getItem(privacyKey)==='true';}catch{}
 function setDeliveryPrivacy(value){
  hideDeliveryNames=value;
  $('delivery-privacy').setAttribute('aria-pressed',String(value));
  $('delivery-privacy').textContent=value?uiText('显示递交名称'):uiText('隐去递交名称');
  try{localStorage.setItem(privacyKey,String(value));}catch{}
 }
 setDeliveryPrivacy(hideDeliveryNames);
 $('delivery-privacy').onclick=()=>setDeliveryPrivacy(!hideDeliveryNames);
 const fileMenu=$('delivery-privacy').parentElement;
 const lastReceipt=()=>(core.snapshot().deliveryReceipts||[]).filter(r=>!r.undone).at(-1);
 const undo=button(uiText('撤销本次关联'),run(()=>{
  const r=lastReceipt();if(!r)return;
  act('delivery-undo',{id:r.id});parcelHint('');core.toast(uiText('已撤销本次关联'));refreshReceipt();
 }));
 const reuse=button(uiText('关联到另一任务'),run(async()=>{
  const r=lastReceipt();if(!r)return;
  const files=[];for(const id of r.assets){
   const data=await api.read(id);
   files.push(new File([data.bytes],data.name,{type:data.type}));
  }
  attachToTask({files,assetIds:r.assets});
 }));
 fileMenu.append(reuse,undo);
 function refreshReceipt(){const receipt=lastReceipt();reuse.hidden=!receipt;undo.hidden=!receipt;}
 refreshReceipt();fileMenu.parentElement.addEventListener('toggle',refreshReceipt);
 function attachToTask(detail){
  if(!allowed()||!detail)return;
  if(!api){core.toast(uiText('附件保存需要桌面版'));return;}
  const files=Array.isArray(detail.files)?detail.files:[detail];
  if(!files.length||files.length>10)return;
  if(files.some(f=>!f.missing&&(!f.size||f.size>20*1024*1024))){core.toast(uiText('请选择非空且不超过 20 MB 的附件'));return;}
  const previous=activeDelivery;if(previous)previous.retire();
  open('tasks');if(!body.querySelector('.ow-delivery')&&!enterDetail())return;
  const ticket=++deliveryRound,wrap=node('section','ow-delivery'),head=node('div','ow-toolbar');
  const fileLabel=node('strong'),list=node('div','ow-delivery-list'),bar=node('div','ow-toolbar'),items=node('div','ow-delivery-files');
  const selected=Array.isArray(detail.selected)?new Set(detail.selected):null;
  const entries=files.map((file,i)=>({file,enabled:!selected||selected.has(i),assetId:detail.assetIds?.[i],missing:!!file.missing}));
  let chosen=detail.targetIds?.[0]||'',projectAtChoice=null,saving=false,finished=false,paused=false;
  let id=detail.id||crypto.randomUUID(),nativeReady=!!detail.id,packet=[],pending=Promise.resolve(),syncError=null;
  const current=()=>ticket===deliveryRound&&body.contains(wrap)&&!workspaceSuspended&&!paused&&!finished;
  const sequence=new Map();
  const privacy=button('',()=>{setDeliveryPrivacy(!hideDeliveryNames);search.value='';paint();hint();}),search=input('search','',uiText('查找任务或项目'));
  search.setAttribute('aria-label',uiText('查找任务或项目'));
  const confirm=button(uiText('确认关联'),run(()=>commit(false)),'ow-primary'),create=button(uiText('新建任务'),run(()=>commit(true)));
  const saveDraft=button(uiText('保存草稿'),run(async()=>{
   if(!current()||saving)return;await ready();const result=await relay.save({id,...metadata()});
   if(result?.ok===false)throw Error(result.error||'草稿未保存');core.toast(uiText('草稿已保存'));
  }));
  saveDraft.hidden=!relay;
  const metadata=()=>({targetIds:chosen?[chosen]:[],selected:entries.flatMap((v,i)=>v.enabled?[i]:[])});
  async function readEntry(entry){
   if(!entry.missing){
    try{const bytes=new Uint8Array(await entry.file.arrayBuffer());if(bytes.length!==entry.file.size)throw Error();
     return {name:entry.file.name,type:entry.file.type||'',lastModified:entry.file.lastModified,bytes};
    }catch{entry.missing=true;}
   }
   return {name:entry.file.name,missing:true};
  }
  function enqueue(fn){pending=pending.then(fn).catch(e=>{syncError=e;});}
  if(relay)enqueue(async()=>{
   packet=await Promise.all(entries.map(readEntry));
   if(!nativeReady){
    if(finished)return;
    const result=await relay.begin({files:packet,...metadata()});
    if(!result?.id)throw Error(result?.error||'递交未开始');
    id=result.id;nativeReady=true;if(finished)await relay.cancel(id);
   }
   if(current())paint();
  });
  async function ready(){await pending;if(syncError){const error=syncError;syncError=null;throw error;}}
  function sync(replaceIndex=-1){if(relay)enqueue(async()=>{
   if(finished||paused||!nativeReady)return;
   if(replaceIndex>=0)packet[replaceIndex]=await readEntry(entries[replaceIndex]);
   const result=await relay.update({id,...metadata(),...(replaceIndex>=0?{files:packet}:{})});
   if(result?.ok===false)throw Error(result.error||'递交未更新');
  });}
  function retire(cancel=true){
   finished=true;if(activeDelivery?.ticket===ticket)activeDelivery=null;
   if(cancel&&nativeReady)void relay?.cancel(id)?.catch?.(()=>{});
   parcelHint('');
  }
  activeDelivery={ticket,get id(){return id;},retire,revalidate(){
   if(!chosen||finished||paused||saving)return;
   const state=core.snapshot(),t=state.todos.find(t=>t.id===chosen&&!t.done);
   if(t&&(t.projectId||'')===projectAtChoice&&(!t.projectId||state.projects.some(p=>p.id===t.projectId&&!p.archived)))return;
   chosen='';projectAtChoice=null;sync();if(current())paint();parcelHint('');
  },pause(){paused=true;wrap.replaceChildren(node('span','ow-muted',uiText('递交已暂停')));parcelHint('');}};
  function hint(){
   if(!current())return;const p=core.snapshot().projects.find(p=>p.id===projectAtChoice);
   parcelHint(hideDeliveryNames||!p?'待递交':'待递交 · '+p.name);
  }
  function target(){
   const snapshot=core.snapshot(),t=snapshot.todos.find(t=>t.id===chosen&&!t.done);
   if(!t||t.projectId&&!snapshot.projects.some(p=>p.id===t.projectId&&!p.archived)||(t.projectId||'')!==projectAtChoice){
    chosen='';projectAtChoice=null;sync();paint();hint();throw Error('目标已移除、归档或变更，请重新选择');
   }return t;
  }
  function imageType(f){
   if(f.size>8*1024*1024)return '';
   return ['image/png','image/jpeg','image/webp'].includes(f.type)?f.type:'';
  }
  function paintFiles(){
   items.replaceChildren();
   entries.forEach((v,i)=>{
    const row=node('label','ow-toolbar'),check=input('checkbox');check.checked=v.enabled;
    check.onchange=()=>{v.enabled=check.checked;sync();buttons();};
    const name=hideDeliveryNames?'附件 '+(i+1):v.file.name;row.append(check,node('span','',name));
    if(v.missing){
     const picker=input('file');picker.setAttribute('aria-label',uiText('补选 ')+name);picker.onchange=()=>{
      const file=picker.files[0];if(!file)return;
      if(!file.size||file.size>20*1024*1024){message(uiText('文件大小无效'));return;}
      v.file=file;v.missing=false;v.assetId=null;sync(i);paint();
     };row.append(node('small','ow-muted',uiText('需补选')),picker);
    }
    const type=imageType(v.file);
    if(type&&!v.missing){const ask=button(uiText('附到提问'),run(async()=>{
     if(!current())return;
     const bytes=new Uint8Array(await v.file.arrayBuffer());
     if(!current())return;
     requestAssistant({name:v.file.name,type,bytes});
    }),'ow-chip');ask.title=uiText('先预览图片，确认发送时才访问模型');row.append(ask);for(const [label,tool] of [['选区翻译','translate-region'],['选区待办','tasks-region']])row.append(button(label,run(async()=>{const dataUrl=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(v.file);});if(current())await window.islandDesktop.shelf.pinImage({dataUrl,title:v.file.name,atCursor:false,tool});}),'ow-chip'));}
    items.append(row);
   });
   items.hidden=entries.length===1&&!entries[0].missing&&!imageType(entries[0].file);
  }
  function buttons(){
   const selected=entries.filter(x=>x.enabled),invalid=!selected.length||selected.some(x=>x.missing);
   confirm.disabled=invalid||!chosen;create.disabled=invalid;
  }
  function paint(){
   const snapshot=core.snapshot(),writable=new Set(snapshot.projects.filter(p=>!p.archived).map(p=>p.id));
   const tasks=snapshot.todos.filter(t=>!t.done&&(!t.projectId||writable.has(t.projectId))).sort((a,b)=>(b.createdAt||0)-(a.createdAt||0));
   const byId=new Map(tasks.map(t=>[t.id,t])),paths=duplicateTaskPaths(snapshot,tasks),projects=new Map(snapshot.projects.map(p=>[p.id,p.name]));
   if(chosen&&!byId.has(chosen)){chosen='';projectAtChoice=null;}
   if(chosen&&projectAtChoice===null)projectAtChoice=byId.get(chosen)?.projectId||'';
   fileLabel.textContent=hideDeliveryNames||entries.length!==1?entries.length+uiText(' 个附件'):entries[0].file.name;
   privacy.textContent=hideDeliveryNames?uiText('显示名称'):uiText('隐去名称');privacy.setAttribute('aria-pressed',String(hideDeliveryNames));search.hidden=hideDeliveryNames||tasks.length<6;
   list.replaceChildren();const query=taskSearchKey(search.value);
   const matches=[];
   for(const t of tasks){
    if(!sequence.has(t.id))sequence.set(t.id,sequence.size+1);
    const path=paths.get(t.id)||projects.get(t.projectId)||'独立待办';
    if(hideDeliveryNames||!query||taskSearchKey(t.text+' '+path).includes(query))matches.push({t,path});
   }
   const page=pager.page(matches,'delivery|'+ticket+'|'+query,30,paint);
   page.items.forEach(({t,path})=>{
    const choice=button('',()=>{
     if(!current())return;chosen=t.id;projectAtChoice=t.projectId||'';
     for(const row of list.children)row.setAttribute('aria-pressed',String(row===choice));
     sync();buttons();hint();
     if(!confirm.disabled){confirm.focus({preventScroll:true});confirm.scrollIntoView?.({block:'nearest'});}
    },'ow-delivery-target');
    choice.setAttribute('aria-pressed',String(chosen===t.id));choice.append(node('strong','',hideDeliveryNames?uiText('任务 ')+sequence.get(t.id):t.text));
    if(!hideDeliveryNames)choice.append(node('small','ow-muted',path));list.append(choice);
   });
   if(page.controls)list.append(page.controls);
   if(!list.children.length)list.append(node('span','ow-muted',tasks.length?uiText('没有匹配的任务'):uiText('还没有可关联的待办')));
   paintFiles();buttons();
  }
  async function commit(makeTask){
   if(saving||!current()||!allowed())return;
   saving=attachmentBusy=window.officeInteractionBusy=true;wrap.inert=true;
   const staged=[],assets=[];let claimed=false,committed=false;
   try{
    await ready();if(!current())return;
    if(relay&&!nativeReady){
     const fresh=await relay.begin({files:packet,...metadata()});
     if(!fresh?.id)throw Error(fresh?.error||'请重新开启递交');
     id=fresh.id;nativeReady=true;
    }
    const done=core.snapshot().deliveryReceipts?.find(r=>r.id===id);
    if(done){
     await core.petGrowth?.delivery(id);
     if(relay&&(await relay.claim(id))?.ok)await relay.finish({id,success:true});
     // Remove only this chooser; a newer document can own the active surface.
     if(current()){saving=attachmentBusy=window.officeInteractionBusy=false;retire(false);goBack();}
     return;
    }
    if(!makeTask)target();
    if(relay){const claim=await relay.claim(id);if(!claim?.ok)throw Error(claim?.error||'递交已暂停');claimed=true;}
    for(const [index,entry] of entries.entries()){
     if(!entry.enabled)continue;
     if(entry.assetId){await api.read(entry.assetId);assets.push(entry.assetId);continue;}
     const file=packet[index]||await readEntry(entry);
     if(file.missing){paint();throw Error('请补选缺失文件');}
     const item=await (api.stageDelivery||api.stage)({...file,round:id,index});
     staged.push(item);assets.push(item.id);
    }
    if(!assets.length)throw Error('请勾选文件');
    if(relay&&!(await relay.status(id))?.ok)throw Error('递交已暂停');
    if(!current())throw Error('递交现场已变化');
    if(!makeTask){const t=target();act('delivery-link',{id,taskId:t.id,projectId:projectAtChoice,assets});}
    committed=true;
    if(!makeTask)await core.petGrowth?.delivery(id);
    for(const item of staged)if(!attachmentItems.some(a=>a.id===item.id))attachmentItems.push(item);
   }finally{
    try{
     for(const item of staged)if(item.token)await api.finishDelivery({token:item.token,discard:!committed});
    }finally{
     try{if(claimed)await relay.finish({id,success:committed});}
     finally{saving=attachmentBusy=window.officeInteractionBusy=false;wrap.inert=false;}
    }
   }
   if(!current())return;
   if(makeTask){
    nativeReady=false;id=crypto.randomUUID();
    entries.filter(x=>x.enabled).forEach((entry,i)=>{entry.assetId=assets[i];});
    editTask(null,assets);return;
   }
   retire(false);goBack();if(hideDeliveryNames)core.page('files');
   refreshReceipt();parcelHint('已递交');core.toast(uiText('附件已关联'));core.expression?.('happy');
  }
  let focusSignalled=false;
  confirm.addEventListener('focus',()=>{if(!focusSignalled){focusSignalled=true;confirm.classList.add('relay-focused');window.islandDesktop?.relayFocus?.();}});
  search.oninput=()=>{chosen='';projectAtChoice=null;sync();paint();hint();};
  head.append(fileLabel,privacy);bar.append(button(uiText('取消'),()=>{if(current()&&!saving){retire();goBack();if(hideDeliveryNames)core.page('files');}}),saveDraft,create,confirm);
  wrap.append(head,items,search,list,bar);paint();showSurface(uiText('关联任务'),[wrap]);hint();
  (list.querySelector('button')||create).focus({preventScroll:true});
 }
 window.addEventListener('island-state',()=>activeDelivery?.revalidate());
 relay?.onChange?.(event=>{if(event.kind==='paused'&&activeDelivery?.id===event.id)activeDelivery.pause();});
 window.addEventListener('island-relay-resume',e=>{activeDelivery?.retire(false);attachToTask(e.detail);});
 function shortcutGuide(native){
  const box=node('details','ow-shortcut-guide'),summary=node('summary','',uiText('本机快捷键')),list=node('dl'),status=node('span','ow-muted');
  status.setAttribute('role','status');box.append(summary,list,status);
  let revision=0;
  async function refresh(){
   const current=++revision;
   if(!box.open)return;
   try{
    const values=await native.shortcutGuide();
    if(current!==revision||!box.open||!box.isConnected)return;
    const rows=[];
    for(const [key,label] of [['island','灵动岛 · 显示或隐藏'],['todo','待办 · 快速新增'],['capture','截图 · 框选并贴图'],['assistant','问一问 · 唤起']]){
     const binding=values[key],term=node('dt','',label),value=node('dd');
     if(binding?.shortcut){
      value.append(node('kbd','',binding.shortcut.replace(/CommandOrControl|Control/g,'Ctrl').replace('Space','空格')));
      if(!binding.active)value.append(node('span','ow-muted',uiText('未生效')));
     }else value.textContent=binding?uiText('已关闭'):uiText('不可用');
     rows.push(term,value);
    }
    list.replaceChildren(...rows);status.textContent='';
   }catch{if(current===revision&&box.open){list.replaceChildren();status.textContent=uiText('快捷键读取失败，重新展开可重试');}}
  }
  box.addEventListener('toggle',refresh);
  box.addEventListener('focusin',()=>{if(box.open)void refresh();});
  return box;
 }
 function renderSettings(){
  const native=window.islandDesktop;
  const petLink=native?.petPreference?[['桌宠显示','pet','M3 6h18v12H3ZM8 10v3m6-3v3']]:[];
  const links=node('div','ow-settings-links');for(const [title,key,path]of [['通勤天气','weather','M7 17a4 4 0 1 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 0 9Z'],...petLink,[core.snapshot().setup?.status==='skipped'&&readSetupDraft(document)?'继续基础配置':'基础配置','setup','M4 7h16M4 17h16M9 4v6M15 14v6'],['备份与恢复','backup','M4 9V5h16v4M4 9h16v11H4ZM9 13h6']]){const link=button(title,()=>open(key,{child:true}),'ow-setting-link'),graphic=document.createElementNS('http://www.w3.org/2000/svg','svg'),line=document.createElementNS('http://www.w3.org/2000/svg','path');graphic.setAttribute('viewBox','0 0 24 24');graphic.setAttribute('aria-hidden','true');line.setAttribute('d',path);if(key==='pet'){link.id='pet-settings-index';link.setAttribute('aria-label',title);}graphic.append(line);link.prepend(graphic);links.append(link);}
  if(!settingsPanel)settingsPanel=preferencePanel({document,core,labels,keys:SHORTCUTS,iconButton,aiEnabled:config.enabled,onConnections:()=>open('connections',{child:true})});if(native?.shortcutGuide)body.append(shortcutGuide(native));body.append(settingsPanel,links);const screenPreview=core.displayPreview?.();if(screenPreview)body.append(screenPreview);
  if(native?.petPreference&&core.snapshot().setup?.status!=='pending'){
   native.petPreference('get').then(pref=>{
    if(!links.isConnected||pref.chosen||pref.invitationDismissed||pref.temporary)return;
    const invite=node('div','pet-invite');
    const accept=button(uiText('试试桌宠'),run(async()=>{await native.petPreference('dismiss');if(invite.isConnected){$('pet-settings-index').focus({preventScroll:true});open('pet',{child:true});}}));
    const dismiss=button(uiText('忽略'),run(async()=>{await native.petPreference('dismiss');invite.remove();$('pet-settings-index')?.focus({preventScroll:true});}),'ow-text-button');
    dismiss.setAttribute('aria-label',uiText('忽略桌宠邀请'));invite.append(accept,dismiss);links.after(invite);
   }).catch(message);
  }
 }
 function assistantShortcutPanel(){
  if(shortcutPanel)return shortcutPanel;
  const service=window.islandDesktop.assistantShortcut,box=node('section','ow-preferences ow-shortcut-settings'),keys=input('text','',uiText('按下组合键')),status=node('span','ow-muted'),actions=node('div','ow-toolbar');let dirty=false,pending=false;
  keys.readOnly=true;keys.setAttribute('aria-label',uiText('AI 唤起快捷键'));keys.title=uiText('Ctrl + Alt 或 Ctrl + Shift，加字母、数字、空格或 F1–F12');status.setAttribute('role','status');
  const show=s=>{keys.value=s.shortcut.replace('Control','Ctrl');save.classList.toggle('hidden',!s.shortcut||s.active);off.classList.toggle('hidden',!s.shortcut);status.textContent=s.shortcut?(s.active?uiText('已启用'):uiText('已被占用，请更换')):uiText('已关闭');};
  const save=button(uiText('保存快捷键'),()=>void update(keys.value),'ow-primary'),off=button(uiText('关闭快捷唤起'),()=>void update(''));save.classList.add('hidden');actions.append(save,off);box.append(field(uiText('AI 唤起快捷键'),keys),actions,status);
  keys.onkeydown=e=>{if(['Tab','Escape'].includes(e.key))return;e.preventDefault();if(e.repeat||e.isComposing||['Control','Alt','Shift','Meta'].includes(e.key))return;if(!e.ctrlKey||(!e.altKey&&!e.shiftKey)||e.metaKey){status.textContent=uiText('请加上 Ctrl + Alt 或 Ctrl + Shift');return;}const key=e.code==='Space'?'Space':/^Key[A-Z]$/.test(e.code)?e.code.slice(3):/^Digit\d$/.test(e.code)?e.code.slice(5):e.key;keys.value=['Ctrl',e.altKey?'Alt':'',e.shiftKey?'Shift':'',key].filter(Boolean).join('+');dirty=true;save.classList.remove('hidden');status.textContent=uiText('尚未保存');};
  async function update(value){if(pending)return;pending=true;save.disabled=off.disabled=keys.disabled=true;try{assistantShortcutState=await service.set(value);show(assistantShortcutState);dirty=false;renderShortcuts();}catch(e){status.textContent=String(e.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');}finally{pending=false;save.disabled=off.disabled=keys.disabled=false;}}
  void service.get().then(s=>{if(!dirty&&!pending)show(s);}).catch(()=>{status.textContent=uiText('暂时无法读取快捷键');});shortcutPanel=box;return box;
 }
 function renderConnections(){
  if(window.islandDesktop?.assistantShortcut)body.append(assistantShortcutPanel());
  if(connectionPanel){body.insertBefore(connectionPanel,shortcutPanel?.parentNode===body?shortcutPanel:null);return;}
  const form=node('div','ow-form ow-connections');
  form.append(button(uiText('备份与恢复'),()=>open('backup',{child:true})),button(uiText('外观与计时'),()=>core.settings()));
  form.append(node('h3','',uiText('个人 API')));const enabled=input('checkbox');enabled.checked=config.enabled;const url=input('url',config.endpoint,'https://…/v1'),model=input('text',config.model,uiText('模型名称')),key=input('password','',uiText('已保存时留空即可'));key.autocomplete='off';
  const presets=[['custom','自定义',''],['deepseek','DeepSeek','https://api.deepseek.com'],['siliconflow','硅基流动','https://api.siliconflow.cn/v1'],['openai','OpenAI','https://api.openai.com/v1']];
  function base(value){
   try{
    const u=new URL(value);
    if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash)return '';
    return u.origin+u.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'');
   }catch{return '';}
  }
  const provider=select(presets.map(([id,label])=>[id,label]),presets.find(p=>p[2]&&p[2]===base(url.value))?.[0]||'custom');
  const status=node('p','ow-provider-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  const picker=node('div','ow-model-picker hidden'),search=input('search','',uiText('搜索模型')),choices=node('select');search.setAttribute('aria-label',uiText('搜索模型'));choices.setAttribute('aria-label',uiText('可用模型'));choices.size=5;
  const count=node('div','ow-model-pages');picker.append(search,choices,count);
  let models=[],checking=false,checkEpoch=0,previousPreset=null,presetId=provider.value,address=url.value;
  const historyKey='island-provider-tested-models-v1',pageKey='provider-models';
  function readHistory(){
   try{
    const rows=JSON.parse(window.localStorage.getItem(historyKey)||'[]');
    return Array.isArray(rows)?rows.filter(row=>row&&typeof row.service==='string'&&Array.isArray(row.models)).slice(0,12):[];
   }catch{return [];}
  }
  function writeHistory(service,id){
   if(!service)return;
   const rows=readHistory(),prior=rows.find(row=>row.service===service)?.models||[];
   const next=rows.filter(row=>row.service!==service);
   if(id)next.unshift({service,models:[id,...prior.filter(name=>name!==id)].slice(0,5)});
   try{window.localStorage.setItem(historyKey,JSON.stringify(next.slice(0,12)));}catch{}
  }
  const statusText=(text,kind='')=>{status.textContent=text;status.dataset.kind=kind;};
  const resetResult=()=>{statusText('');models=[];pager.reset(pageKey);search.value='';picker.classList.add('hidden');choices.replaceChildren();count.replaceChildren();};
  function keyHint(){const service=base(url.value);const usable=service&&config.hasKey&&service===base(config.endpoint);key.placeholder=usable?uiText('已保存时留空即可'):uiText('填写当前服务的密钥');}
  function showModels(){
   const service=base(url.value),recent=readHistory().find(row=>row.service===service)?.models||[];
   const current=service&&service===base(config.endpoint)?config.model:'';
   const query=search.value.trim().toLowerCase(),matched=models.filter(id=>id.toLowerCase().includes(query));
   const available=new Set(matched),ranked=[...new Set([current,...recent].filter(id=>available.has(id)))];
   const pinned=new Set(ranked),sorted=[...ranked,...matched.filter(id=>!pinned.has(id))];
   const result=pager.page(sorted,pageKey,100,showModels,'模型');
   const first=node('option','',sorted.length?uiText('选择模型…'):uiText('没有匹配模型'));first.value='';choices.replaceChildren(first);
   for(const id of result.items){
    const tag=id===current?' · 当前':recent.includes(id)?' · 已测试':'';
    const option=node('option','',id+tag);option.value=id;choices.append(option);
   }
   choices.value=result.items.includes(model.value)?model.value:'';
   choices.size=Math.min(5,Math.max(2,result.items.length+1));
   count.replaceChildren(result.controls||node('span','ow-muted',sorted.length+uiText(' 个模型')));
  }
  function forgetPreset(){previousPreset=null;undo.classList.add('hidden');}
  const undo=button(uiText('撤销切换'),()=>{
   if(checking||!previousPreset)return;
   const previous=previousPreset;forgetPreset();
   provider.value=presetId=previous.provider;url.value=address=previous.address;
   model.value=previous.model;key.value=previous.key;resetResult();keyHint();provider.focus();
  },'ow-text-button');undo.classList.add('hidden');
  search.oninput=()=>{pager.reset(pageKey);showModels();};
  function focusProviderControl(el){
   if(!el?.isConnected)return;
   el.focus({preventScroll:true});el.scrollIntoView?.({block:'nearest',inline:'nearest'});
  }
  choices.onchange=()=>{if(!choices.value)return;forgetPreset();model.value=choices.value;statusText(uiText('已选择，尚未保存'));focusProviderControl(test);};
  provider.onchange=()=>{
   if(provider.value===presetId)return;
   previousPreset={provider:presetId,address:url.value,model:model.value,key:key.value};
   const preset=presets.find(p=>p[0]===provider.value);
   if(preset?.[2]&&base(url.value)!==preset[2]){url.value=preset[2];key.value='';model.value='';}
   address=url.value;presetId=provider.value;resetResult();keyHint();undo.classList.remove('hidden');
  };
  url.addEventListener('input',()=>{
   if((base(address)||address.trim())!==(base(url.value)||url.value.trim()))key.value='';
   address=url.value;forgetPreset();provider.value=presetId=presets.find(p=>p[2]&&p[2]===base(address))?.[0]||'custom';
   resetResult();keyHint();
  });
  key.addEventListener('input',()=>{forgetPreset();resetResult();});
  model.addEventListener('input',()=>{forgetPreset();statusText('');});
  const actions=node('div','ow-toolbar ow-provider-actions');
  const getModels=button(uiText('获取模型'),()=>void checkProvider('models')),test=button(uiText('测试连接'),()=>void checkProvider('test')),cancel=button(uiText('取消检查'),async()=>{if(!checking)return;cancel.disabled=true;statusText(uiText('正在取消…'));try{await api?.cancelProviderCheck?.();}catch{statusText(uiText('取消未完成，请等待检查结束'),'error');}finally{cancel.disabled=false;}});cancel.classList.add('hidden');
  test.title=uiText('未选模型时先查找可用模型；已选模型时发送简短测试消息，可能产生少量 API 费用。');getModels.title=uiText('从当前服务读取模型列表；可搜索选择，也可直接填写。列表不代表已验证对话或识图能力。');actions.append(getModels,test,cancel,undo);
  const auto=input('checkbox');auto.checked=config.autoCaptureTasks;auto.setAttribute('aria-label',uiText('截图后自动生成待办草稿'));const autoField=field(uiText('截图后生成待办草稿'),auto);autoField.title=uiText('开启后，新截图会自动发送给此 API；生成草稿后由你确认添加。需要支持识图的模型。');
  form.append(field(uiText('开启 AI'),enabled),field(uiText('服务商'),provider),field(uiText('API 地址'),url),field(uiText('API 密钥'),key),field(uiText('模型'),model),actions,status,picker,autoField);keyHint();
  const info=node('p','ow-muted',uiText('图片处理需要支持识图的模型。开启自动草稿后，会发送每张新截图；否则只发送主动选择的内容。'));form.append(info);
  async function checkProvider(kind){
   if(!allowed())return;if(!api?.listModels||!api?.testConnection){statusText(uiText('请使用更新后的桌面版本'),'error');return;}
   const discover=kind==='test'&&!model.value.trim();
   if(discover&&models.length){statusText(uiText('选择模型后即可测试'));focusProviderControl(search);return;}
   if(discover)kind='models';
   const epoch=++checkEpoch,controls=[...form.querySelectorAll('button,input,select,textarea')].filter(e=>!e.disabled);
   let nextFocus=null;checking=true;connectionBusy=true;window.officeInteractionBusy=true;
   for(const e of controls)e.disabled=true;cancel.disabled=false;cancel.classList.remove('hidden');statusText(kind==='models'?uiText('正在获取模型…'):uiText('正在测试连接…'));
   try{
    const result=await api[kind==='models'?'listModels':'testConnection']({endpoint:url.value.trim(),key:key.value,model:model.value.trim()});if(epoch!==checkEpoch)return;
    if(kind==='models'){
     models=result.models;search.value='';pager.reset(pageKey);showModels();picker.classList.toggle('hidden',!models.length);
     if(!models.length){statusText(uiText('未返回可选模型，可手动填写'));nextFocus=model;}
     else{
      const single=models.length===1&&!model.value.trim();
      if(single){model.value=models[0];choices.value=model.value;}
      statusText(discover?(single?uiText('已选好模型，可以测试连接'):uiText('请选择要测试的模型')):uiText('已获取 ')+models.length+uiText(' 个模型'));
      nextFocus=single?test:search;
     }
    }else{
     writeHistory(base(url.value),result.model||model.value.trim());
     if(models.length){pager.reset(pageKey);showModels();}
     statusText(uiText('连接成功')+(result.responseKind==='reasoning'?uiText('（推理响应）'):'')+' · '+result.elapsedMs+uiText(' ms · 尚未保存'),'success');
     core.expression?.('happy');
    }
   }catch(e){statusText(String(e?.message||e).replace(/^Error invoking remote method '[^']+': Error: /,''),'error');core.expression?.('curious');}
   finally{checking=false;connectionBusy=false;window.officeInteractionBusy=false;cancel.classList.add('hidden');for(const e of controls)e.disabled=false;focusProviderControl(nextFocus);}
  }
  async function saveConnection(clear=false){
   if(!allowed())return;if(!api)throw Error('请使用桌面版');connectionBusy=true;window.officeInteractionBusy=true;
   const controls=[...form.querySelectorAll('button,input,select,textarea')].filter(e=>!e.disabled);for(const e of controls)e.disabled=true;
   try{
    const next=await api.configure(clear?{enabled:false,clearKey:true}:{enabled:enabled.checked,endpoint:url.value,model:model.value,key:key.value,autoCaptureTasks:auto.checked});
    if(clear)writeHistory(base(config.endpoint),null);forgetPreset();config=next;ritual?.syncAI();key.value='';settingsPanel=null;connectionPanel=null;act('preferences',{aiEnabled:config.enabled});if(clear)assistant.clear();void vision?.refresh();if(!clear&&config.enabled&&backFrames.at(-1)?.view==='assistant'){const frame=backFrames.pop();restoreFrame(frame);body.querySelector('[data-question-input]')?.focus();}else render();core.toast(clear?uiText('密钥已清除'):uiText('已保存'));core.expression?.('happy');
   }finally{connectionBusy=false;window.officeInteractionBusy=false;for(const e of controls)e.disabled=false;}
  }
  form.append(button(uiText('保存 API 设置'),run(()=>saveConnection()),'ow-primary'),button(uiText('清除密钥'),run(()=>saveConnection(true))));connectionPanel=form;body.insertBefore(form,shortcutPanel?.parentNode===body?shortcutPanel:null);
 }
 function renderAssistant(){body.append(assistant.render());}
 let pendingAssistantOpen=false,pendingAssistantPin=null;
 function requestAssistant(pin){
  window.dispatchEvent(new Event('island-take-over-peek'));
  if(window.islandSetupActive||!allowed())return;
  if($('island').classList.contains('alarming')){core.toast(uiText('请先停止当前提醒'));return;}
  if(!configReady){pendingAssistantOpen=true;pendingAssistantPin=pin?.bytes?pin:null;core.toast(uiText('正在读取 AI 设置'));return;}
  pendingAssistantOpen=false;
  const target='assistant';if(pin?.bytes&&!assistant.attachPin(pin)){core.toast(uiText('当前问题正在处理，请稍后再附图'));return;}
  if(!$('island').classList.contains('open'))core.reveal?.();
  open(target,{child:view!==target,preserveCard:true});core.expression?.('curious');
  body.querySelector('[data-question-input]')?.focus({preventScroll:true});
 }
 window.addEventListener('island-pet-settings',()=>{
  open('settings');const link=$('pet-settings-index');if(link){link.focus({preventScroll:true});link.click();}
 });
 window.addEventListener('island-assistant-open',requestAssistant);
 window.addEventListener('island-recurring-back',()=>{open('home');$('todo-view-daily')?.focus();});
 window.addEventListener('island-weekly-schedule',()=>{
  if(!allowed())return;open('settings',{child:view!=='settings',preserveCard:true});
  settingsPanel?.querySelector('[data-section="schedule"]')?.click();
 });
 window.addEventListener('island-agenda-open',e=>{
  if(!allowed())return;
  open('agenda',{child:view!=='agenda',preserveCard:true});
  if(!e.detail?.date)return;
  // An explicit day or record takes precedence over the restored tab position.
  scrollRestore=null;
  if(editor||surfaceTitle){editor=null;surfaceTitle='';render();}
  agenda.setDate(e.detail.date,e.detail.taskId,e.detail.recordId,e.detail.blockId,e.detail.projectId);
 });
 const removeAssistantShortcut=window.islandDesktop?.onAssistantOpen?.(requestAssistant);
 window.addEventListener('beforeunload',()=>removeAssistantShortcut?.(),{once:true});
 window.addEventListener('island-workspace-open',()=>{if(workspaceSuspended)resumeWorkspace();else open('projects');if(view==='projects'&&recent?.projectId!==projectId)rememberProject(projectId);});
 window.addEventListener('island-workspace-return',resumeWorkspace);
 window.addEventListener('island-workspace-suspend',suspendWorkspace);
 window.addEventListener('island-clock',()=>{if(view==='settings'&&settingsPanel?.isConnected)settingsPanel.tickQuiet?.();});
 window.addEventListener('island-state',renderShortcuts);
 window.addEventListener('island-workspace-feedback',e=>{if(!panel.classList.contains('hidden')&&$('island').classList.contains('office-mode')&&e.detail?.source===view)core.expression?.(e.detail.kind==='success'?'happy':'curious');});
 window.addEventListener('island-route',()=>queueMicrotask(()=>{if(!$('island').classList.contains('office-mode')){window.islandSetupActive=false;$('page-jump').disabled=false;}renderShortcuts();}));
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.repeat&&!e.defaultPrevented&&!e.isComposing&&!e.target.closest?.('.ow-canvas-compose,.ow-keyboard-moving,.ow-pin-reset,.ow-quiet-editor,.ow-image-reader,.ow-weather-city,.ow-weather-form input[data-city-escape]')&&$('island').classList.contains('office-mode')&&!panel.classList.contains('hidden')){e.preventDefault();e.stopImmediatePropagation();goBack();}},true);
 $('back-settings').addEventListener('click',e=>{if($('island').classList.contains('office-mode')&&!panel.classList.contains('hidden')){e.preventDefault();e.stopImmediatePropagation();goBack();}},true);
 window.addEventListener('island-attach',e=>void attachToTask(e.detail));
 document.addEventListener('dragend',()=>{window.officeInteractionBusy=false;draggedTask='';});
 window.addEventListener('beforeunload',()=>void api?.cancel());
 const workspaceButton=button('',()=>open('tasks'),'todo-workspace-entry');workspaceButton.id='open-office-tasks';workspaceButton.title=uiText('工作空间');workspaceButton.setAttribute('aria-label',uiText('打开工作空间'));
 const workspaceIcon=document.createElementNS('http://www.w3.org/2000/svg','svg');workspaceIcon.setAttribute('viewBox','0 0 24 24');workspaceIcon.setAttribute('aria-hidden','true');workspaceIcon.innerHTML='<path d="M14 4h6v6m0-6-9 9M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4"/>';workspaceButton.append(workspaceIcon);document.querySelector('.todo-view-switch').append(workspaceButton);
 ritual=createRitual({document,api,getConfig:()=>config,onConfig:next=>{config=next;renderShortcuts();},onConfigure:()=>open('connections',{child:true}),onFeedback:kind=>{if(view==='ritual'&&!panel.classList.contains('hidden'))core.expression?.(kind==='success'?'happy':'curious');},onNavigate:()=>syncHeader(),onShuffle:()=>core.expression?.('curious'),onReveal:()=>core.expression?.('happy'),onTask:task=>{editTask({...task,dueDate:'',projectId:'',stage:STAGES[0],dependencies:[],attachments:[]},undefined,'ritual');}});
 weather=createWeather({document,core,api:window.islandDesktop?.weather,onOpen:()=>open('weather',{preserveCard:true})});
 window.addEventListener('island-vision-open',()=>{if(vision?.count)open('vision');});
 vision=createVision({document,core,api,onAdded:openAddedTasks,onOpen:()=>{if(window.islandSetupActive){core.toast(uiText('配置后可从更多查看截图'));return;}open('vision');},onConfigure:()=>{open('connections',{child:true});},onChange:()=>{renderShortcuts();let badge=nav.querySelector('[data-vision-entry]');if(vision?.count){if(!badge){badge=button('',()=>open('vision'));badge.dataset.visionEntry='true';nav.append(badge);}badge.textContent=uiText('截图 ')+vision.count;}else badge?.remove();if(['vision','home'].includes(view)&&!panel.classList.contains('hidden')){const expanded=[...body.querySelectorAll('details')].map(d=>d.open),scroll=body.scrollTop,active=document.activeElement,label=active?.getAttribute('aria-label'),start=active?.selectionStart,end=active?.selectionEnd;render();body.scrollTop=scroll;[...body.querySelectorAll('details')].forEach((d,i)=>{if(expanded[i]!==undefined)d.open=expanded[i];});if(label){const next=[...body.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===label);next?.focus({preventScroll:true});if(next?.setSelectionRange&&start!==null)try{next.setSelectionRange(start,end);}catch{}}}}});
 window.addEventListener('beforeunload',()=>{vision.dispose();weather.dispose();ritual.dispose();},{once:true});
 window.islandOfficeReady=true;document.documentElement.classList.add('office-ready');renderShortcuts();
 if(window.islandDesktop?.assistantShortcut)void window.islandDesktop.assistantShortcut.get().then(s=>{assistantShortcutState=s;renderShortcuts();}).catch(()=>{});
 if(core.snapshot().setup?.status==='pending')open('setup');
 if(api)void Promise.all([api.config(),api.list()]).then(([c,a])=>{config=c;ritual?.syncAI();attachmentItems=a;configReady=true;renderShortcuts();void vision.refresh();if(pendingAssistantOpen){requestAssistant(pendingAssistantPin);pendingAssistantPin=null;}}).catch(e=>{configReady=true;message(e);if(pendingAssistantOpen){requestAssistant(pendingAssistantPin);pendingAssistantPin=null;}});
}
if(window.islandCore)boot();else window.addEventListener('island-core-ready',boot,{once:true});
