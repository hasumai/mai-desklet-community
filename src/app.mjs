import { uiText, uiLocale, regionLocale, firstWeekday, timeOptions, volumeNumber, millilitres } from './locale.mjs';
import { createEditorPeek } from './editor-peek.mjs';
import { createPager } from './pagination.mjs';
import { PAGE_TITLES, isScheduledWorkTime, PET_RECALL_TARGETS } from './model.mjs';
import { createPetGrowth } from './pet-growth.mjs';
import {duetPlayer} from './joint-play-ui.mjs';
import { createPetBrief } from './pet-office-brief.mjs';
import { mountPetTransfer } from './companion-transfer.mjs';
import { createHoverIntent } from './companion-intent.mjs';
import { createEyeInteraction } from './eye-interaction.mjs';
import { createIslandSeam, playCompactFusion, sampleClockOutline, pairedFrame } from './compact-fusion.mjs';
import { shellGeometry, shellPath, contourDelta } from './shell-outline.mjs';
import {previewDayChange,dayPreview,formatSlots,reconciliation} from './finance-preview.mjs';
import {ledgerAmount} from './model.mjs';
import { estimateComparison, captureQuickTasks, activeWait, lastFocusRound, SHELF_LIMITS, queueClaimPreview, validateQueueClaim, duplicateTaskPaths, currentPlanBlocks, nextWorkDate, officeAction, usageRange, usageIdentity, filteredUsageRecords, usagePreferences, normalizeUsageSnapshot, summarizeUsage, usageDuration, usageLiveDuration, usageAppLabel, usageDashboard, demoUsage, monthlySavings, salaryForMonth, setMonthlySalary, scheduleForDate, slotTime, setWorkSchedule, financeBackup, parseFinanceBackup, salaryMonthBasis, dailySavings, moneyCents, putLedgerEntry, beijingDate, workCountdown, formatWorkTime, STORAGE_KEY, RETENTION_POLICY, initialState, normalizeState, parseQuickTask, beginInsertedTask, resumeEarlierFocus, isCountUp, configureFocus, endFocusSession, remainingSeconds, toggleTimer, resetTimer, selectMode, setWaterEnabled, waterReminderAt, addWater, tick, formatTime, shelfDropEntries, validateShelfFile, formatBytes, monthDays, dateKey, addTodo, generateDailyTodos, saveDailyTemplate, recurrenceDue, prepareHistoryImport, recurrencePreview, suggestionKey, ruleLabel, ruleWeekdays, historySuggestions, taskOccurrenceId, updateTaskDate, removeTodo, removeTodos, assignFocusTask, dailySummary, taskFocusSummary, todosForDate, focusReviewRange, setTodoDone, todayDashboard, priorityPlan, placeTask, queueTask, unqueueTask, weeklyReview, weeklyReviewText } from './model.mjs';
const $ = id => document.getElementById(id);
import {createMeetingDesk} from './meeting-privacy.mjs';
let meetingDesk=null,petBrief=null;
let focusRowsKey='', historyDays=1, historyAnchor='', draftTiming='down';
let periodCache=null;
const taskPager=createPager(document);
let tooltip = null, tooltipTarget = null, tooltipTimer = null, tooltipDescription = null, tooltipObserver = null;

function dismissTooltip() {
  clearTimeout(tooltipTimer);
  tooltipObserver?.disconnect();
  if (tooltipTarget && tooltipDescription !== null) {
    if (tooltipDescription) tooltipTarget.setAttribute('aria-describedby', tooltipDescription);
    else tooltipTarget.removeAttribute('aria-describedby');
  }
  tooltipTarget = null; tooltipDescription = null;
  tooltip?.classList.remove('visible');
  tooltip?.setAttribute('aria-hidden', 'true');
}
function setupContextHelp() {
  // Keep live explanations at their source; only their presentation moves to a hint.
  function help(sourceSelector, anchorSelector, label) {
    const source = document.querySelector(sourceSelector), anchor = document.querySelector(anchorSelector);
    if (!source || !anchor) return;
    if (!source.id) source.id = `help-copy-${document.querySelectorAll('.context-help').length}`;
    source.classList.add('context-note');
    const button = document.createElement('button'); button.type = 'button'; button.className = 'context-help';
    button.setAttribute('aria-label', label); button.dataset.helpSource = source.id;
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M12 11v6m0-10v.2"/></svg>';
    anchor.append(button);
  }
  help('#shelf-storage-hint', '.files-summary', uiText('暂存与贴图保存规则'));
  help('#salary-form > p', '#salary-form .finance-editor-head', uiText('工资计算规则'));
  help('#schedule-form > .finance-note', '#schedule-form .finance-editor-head', uiText('排班填写规则'));
  help('#usage-settings-note', '#usage-settings .finance-editor-head', uiText('记录规则'));
  help('#week-note', '.weekly-draft-heading', uiText('周报统计口径'));
  help('.settings-footer > p', '.settings-footer', uiText('设置说明'));
  for (const id of ['shelf-hint','work-hint','ledger-save-note','todo-filter-hint','dashboard-chart-detail']) $(id).classList.add('context-note');
  $('open-work-schedule').dataset.helpSource='work-hint';
  $('usage-total').dataset.helpSource='usage-footnote'; $('usage-total').tabIndex=0;
  $('usage-footnote').classList.add('context-note');
  $('todo-show-all').dataset.helpSource='todo-filter-hint';
  $('shelf-shortcut-input').title=uiText('组合键，例如 Ctrl+Alt+A');
  $('usage-excluded').title=uiText('填写进程名，多个软件用逗号分隔');
  $('week-range').title=uiText('按所选周起始日和任务完成日期统计');
  document.querySelector('.priority-inbox h3').title=uiText('未分配任务，可拖到四象限');
  document.querySelector('.priority-queue h3').title=uiText('从上到下执行，可拖动排序');
  document.querySelector('.usage-board-ranking strong').title=uiText('按前台使用时长排名');
  const storage = document.querySelector('.local-label'); storage.tabIndex=0; storage.setAttribute('role','button'); storage.setAttribute('aria-label',uiText('保存状态'));
  tooltip=document.createElement('div'); tooltip.id='context-tooltip'; tooltip.className='context-tooltip'; tooltip.setAttribute('role','tooltip'); tooltip.setAttribute('aria-hidden','true'); document.body.append(tooltip);
  const selector='[data-help-source],[data-tooltip],[title],button[aria-label],.local-label';
  function unavailable(target) { for(let el=target;el;el=el.parentElement)if(el.inert||el.classList.contains('hidden'))return true;return false; }
  function positionTip(){
    if(!tooltipTarget?.isConnected||unavailable(tooltipTarget)||!opened){dismissTooltip();return;}
    const rect=tooltipTarget.getBoundingClientRect(),shell=island.getBoundingClientRect();
    const left=Math.max(6,Math.min(innerWidth-6,shell.left+6)),right=Math.max(left+1,Math.min(innerWidth-6,shell.right-6));
    tooltip.style.maxWidth=Math.min(240,right-left)+'px';
    const size=tooltip.getBoundingClientRect(),below=rect.bottom+7;
    tooltip.style.left=Math.max(left,Math.min(rect.left+rect.width/2-size.width/2,right-size.width))+'px';
    tooltip.style.top=Math.max(6,Math.min(below+size.height<=Math.min(innerHeight,shell.bottom)-6?below:rect.top-size.height-7,innerHeight-size.height-6))+'px';
  }

  function request(target, immediate=false) {
    if (!target || unavailable(target) || !opened) return;
    if (tooltipTarget===target) return;
    dismissTooltip(); tooltipTarget=target;
    if(target.title){target.dataset.tooltip=target.title;target.removeAttribute('title');}
    const copy=()=>target.dataset.helpSource?$(target.dataset.helpSource)?.textContent.trim():target.dataset.tooltip||target.getAttribute('aria-label');
    if (!copy()) { dismissTooltip(); return; }
    const source=target.dataset.helpSource?$(target.dataset.helpSource):null;
    tooltipObserver=new MutationObserver(()=>{
      if(tooltipTarget!==target)return;
      if(target.title){target.dataset.tooltip=target.title;target.removeAttribute('title');}
      if(!tooltip.classList.contains('visible'))return;
      const text=copy();
      if(!text){dismissTooltip();return;}
      if(tooltip.textContent!==text){tooltip.textContent=text;positionTip();}
    });
    tooltipObserver.observe(target,{attributes:true,attributeFilter:['title','data-tooltip','aria-label']});
    if(source)tooltipObserver.observe(source,{childList:true,subtree:true,characterData:true});

    tooltipTimer=setTimeout(()=>{
      if(tooltipTarget!==target)return;
      if (!target.isConnected || unavailable(target) || !opened) { dismissTooltip(); return; }
      tooltip.textContent=copy();
      tooltipDescription=target.getAttribute('aria-describedby')||'';
      target.setAttribute('aria-describedby',[tooltipDescription,tooltip.id].filter(Boolean).join(' '));
      positionTip();
      tooltip.setAttribute('aria-hidden','false');tooltip.classList.add('visible');
    },immediate?0:450);
  }
  document.addEventListener('pointerover',event=>{if(event.pointerType==='touch'||tooltip.contains(event.target))return;request(event.target.closest?.(selector));});
  document.addEventListener('pointerout',event=>{if(tooltipTarget?.contains(event.target)&&!tooltipTarget.contains(event.relatedTarget)&&!tooltip.contains(event.relatedTarget))dismissTooltip();});
  document.addEventListener('focusin',event=>{if(event.target.matches(':focus-visible'))request(event.target.closest(selector),true);});
  document.addEventListener('focusout',()=>dismissTooltip());
  document.addEventListener('pointerdown',dismissTooltip,true);
  document.addEventListener('click',event=>{const target=event.target.closest('.context-help,.local-label');if(target)request(target,true);});
  storage.addEventListener('keydown',event=>{if(['Enter',' '].includes(event.key)){event.preventDefault();request(storage,true);}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&tooltip?.classList.contains('visible')){dismissTooltip();if(!event.target.closest?.('dialog[open],.ow-keyboard-moving,.ow-image-reader,.ow-weather-city,.ow-weather-form input[data-city-escape]')){event.preventDefault();event.stopImmediatePropagation();}}},true);
  document.addEventListener('dragstart',dismissTooltip,true);
  document.addEventListener('scroll',dismissTooltip,true);
  window.addEventListener('resize',()=>{if(tooltip.classList.contains('visible'))positionTip();});window.addEventListener('blur',dismissTooltip);
}
const desktop = window.islandDesktop;
if (desktop) document.body.classList.add('desktop');
if (!desktop) {
  document.body.classList.add('preview');
  $('hide').title = uiText('收起网页预览');
  $('hide').setAttribute('aria-label', uiText('收起网页预览'));
  $('setting-notifications').disabled = true;
  $('setting-notifications').parentNode.lastChild.textContent = uiText(' 仅桌面版');
}
let state, storageIssue = false, legacyBackup = null, completionBackup = null;
try { const raw = localStorage.getItem(STORAGE_KEY); const parsed = JSON.parse(raw); state = normalizeState(parsed); if(raw===null&&desktop)state.settings.notifications=true; if (parsed?.version === 1) legacyBackup = raw; if (state.taskCompletions.some(r => r.completedAt === null && !(Array.isArray(parsed?.taskCompletions) ? parsed.taskCompletions : []).some(old => old?.id === r.id))) completionBackup = raw; } catch { state = initialState(); storageIssue = true; }
let usageSnapshot = normalizeUsageSnapshot(null), usagePreview = false, usagePeriod = 'today', usageTimeline = false, usageBusy = false, usageRevision = 0, usageRenderKey = '';
let usagePreferencesSync = null;
let lastExcludedApp='';
let usageOffset=0,usageHistoric=null,usageSortByCount=false,usageExportScope=null;
let usageBoardBucket = null, usageBoardFilter = '', usageBoardPage = 0, usageBoardRecordKey = '', usageBoardRankKey = '', usageBoardOptionsKey = '', usageBoardBarsKey = '';
let panelAnimations = [];
const subviewAnimations = new Map();
const motionPreference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const reducedMotion = () => motionPreference?.matches === true;
let islandContact=0,contactSnapshot=null,clockRevision=null,clockSampleKey='';
let clockRect=null,clockRectFrame=0;
let shellGeometryCache, renderedGeometry, renderedDepth, renderedCenter, depthMotion, shellLastFrame, openFocusTimer;
let backgroundAnimation,shellPressFrame,shellPressActive=false,shellPressDepth=0,shellPressCenter=.5,shellPressTarget=.5,shellPressPointer=null,perimeterGesture=null,suppressPerimeterClick=false;
let workspacePull=null,workspacePullHold=false;
let priorityDragActive=false;
function cancelPanelAnimations() {
  for (const animation of panelAnimations) { animation.onfinish = null; animation.cancel(); }
  panelAnimations = [];
  document.querySelectorAll('.panel.leaving').forEach(panel => panel.classList.remove('leaving'));
}
function cancelContentAnimations() {
  backgroundAnimation?.cancel(); backgroundAnimation = null;
  resetShellPress();
  cancelPanelAnimations();
  for (const animation of subviewAnimations.values()) { animation.onfinish = null; animation.cancel(); }
  subviewAnimations.clear();
}
motionPreference?.addEventListener?.('change', event => { if (event.matches) { cancelContentAnimations(); cancelCharacterMotion(); settleDock(); } });
let hoverOpenTimer, hoverCloseTimer, fileReturnTimer;
let pageArrivalGraceUntil=0;
let pointerInside = false, pointerHolding = false, filePickerOpen = false, assistantCardOrigin=null;
let nativeFileDrag=false,outgoingFileDrag=false,fileDragLeaveTimer,fileDropFeedbackTimer,fileDropUntil=0;
let inputModality = 'pointer', lastPointerType = 'mouse';
const island = $('island');
const islandSeam=createIslandSeam(island,reducedMotion);
renderVectorShell();
const shellObserver = window.ResizeObserver ? new ResizeObserver(()=>renderVectorShell()) : null;
shellObserver?.observe(island);
const shellClassObserver = new MutationObserver(()=>{renderVectorShell();syncWorkspacePullControl();});
shellClassObserver.observe(island,{attributes:true,attributeFilter:['class']});
island.addEventListener('transitionend',event=>{
  if(event.target===island && event.propertyName.includes('radius')) renderVectorShell();
});
window.addEventListener('beforeunload',()=>{shellObserver?.disconnect();shellClassObserver.disconnect();cancelAnimationFrame(shellPressFrame);clearTimeout(openFocusTimer);},{once:true});
const pendingAlarms = new Set();
const readingReminders = new Set();
let characterAnimation = null, themeAnimation = null;
function cancelCharacterMotion() {
  characterAnimation?.cancel(); characterAnimation = null;
  themeAnimation?.cancel(); themeAnimation = null;
  delete island.dataset.characterMotion;
}
function reactCharacter(kind, direction = 1) {
  characterAnimation?.cancel(); characterAnimation = null;
  delete island.dataset.characterMotion;
  const actor = $('character-motion');
  if (pendingAlarms.size || reducedMotion() || !actor.animate) return;
  const frames = kind === 'theme'
    ? [{transform:'scaleY(1)'},{transform:'scaleY(.08)',offset:.4},{transform:'scaleY(1.1)',offset:.72},{transform:'none'}]
    : kind === 'page'
    ? [{transform:'translateX(0)'},{transform:`translateX(${10*direction}px) rotate(${3*direction}deg)`,offset:.32},{transform:`translateX(${-2*direction}px)`,offset:.8},{transform:'none'}]
    : [{transform:'translateY(0) scale(1)'},{transform:`translateY(${kind==='close'?3:-4}px) scale(1.08,.88)`,offset:.28},{transform:'translateY(-2px) scale(.97,1.05)',offset:.7},{transform:'none'}];
  island.dataset.characterMotion = kind;
  const animation = actor.animate(frames,{duration:kind==='theme'?440:kind==='page'?320:420,easing:'cubic-bezier(.2,.8,.2,1)'});
  characterAnimation = animation;
  animation.onfinish = () => { if (characterAnimation === animation) { characterAnimation = null; delete island.dataset.characterMotion; } };
}
// Every pose uses the same two paths and six cubic segments for a soft shape morph.
const eyeShapes = {
  pill:'M4 0 C6.2 0 8 1.8 8 4 C8 7 8 11 8 14 C8 16.2 6.2 18 4 18 C1.8 18 0 16.2 0 14 C0 11 0 7 0 4 C0 1.8 1.8 0 4 0 Z',
  smile:'M-2 13 C-2 3 10 3 10 13 C10 14 9 15 8 15 C7 15 6 14 6 13 C6 8 2 8 2 13 C2 14 1 15 0 15 C-1 15 -2 14 -2 13 Z',
  rest:'M-2 5 C-2 15 10 15 10 5 C10 4 9 3 8 3 C7 3 6 4 6 5 C6 10 2 10 2 5 C2 4 1 3 0 3 C-1 3 -2 4 -2 5 Z',
  wink:'M0 9 C0 8 1 7 2 7 C4 7 6 7 8 7 C9 7 10 8 10 9 C10 10 9 11 8 11 C6 11 4 11 2 11 C1 11 0 10 0 9 Z',
  intent:'M4 3 C6.2 3 8 4.8 8 7 C8 8 8 10 8 11 C8 13.2 6.2 15 4 15 C1.8 15 0 13.2 0 11 C0 10 0 8 0 7 C0 4.8 1.8 3 4 3 Z',
  round:'M4 -1 C8 -1 10 2 10 5 C10 8 10 10 10 13 C10 17 8 20 4 20 C0 20 -2 17 -2 13 C-2 10 -2 8 -2 5 C-2 2 0 -1 4 -1 Z'
};
const eyePoses = {ciallo:['pill','wink'],smile:['smile','smile'],curious:['pill','round'],wink:['smile','wink'],cozy:['rest','rest'],focus:['intent','intent'],happy:['smile','smile'],complete:['smile','smile'],wake:['pill','pill'],water:['rest','pill'],surprise:['round','round']};
const faceEpoch = Date.now();
let faceFlash = {name:'ciallo',until:faceEpoch+320}, faceKey = null, faceTimer;
let composingField=null,externalSelection=false,nativeSelection=false;
let compactHit='active',eyeSocialPose='';
let compactIdleSince=Date.now();
let petReady=false,petAffinity=0,petGrowth=0,strollEnabled=false;
let patrolWorking,petTemporary=false;
let dockPoint=null,dockMotion=null,returnPetOnFold=false,pendingPetReturn=false;
window.addEventListener('island-take-over-peek',()=>takeOverPeek());
let eyeHandoffFrame=0,peekCloseTimer,peekOrigin,awayPeekToken;
window.addEventListener('island-meeting-privacy',()=>{const value=window.islandMeetingPrivacy?.();if(value)desktop?.petQuietAction?.('privacy',{presentation:value.presentation,quietUntil:value.quietUntil});});
let previousPetQuiet,patrolAfterFocus=false;
function petFocusQuiet(){
 return state.settings.petFocusQuiet!==false && state.focus.running && state.focus.mode==='focus';
}
function openPetFocus(){
 processTick();
 if(!state.focus.running||state.focus.mode!=='focus')return false;
 showPage('focus');return true;
}
const editorPeek=createEditorPeek();
function tickPeekOpportunity(){
 if(!strollEnabled||document.hidden){editorPeek.reset();return;}
 const editing=island.classList.contains('office-mode')&&island.dataset.workspaceView==='agenda'&&
   Boolean(document.querySelector('#office-workspace:not(.hidden) .ag-editor[data-editing]'));
 const eligible=awayPeekToken!=null&&!opened&&petReady&&!petFocusQuiet()&&!pendingAlarms.size&&!officeBusy()&&!pointerInside;
 if(editorPeek.tick(performance.now(),{editing,away:awayPeekToken!=null,eligible,
  resumePage:settingsOpen||dashboardOpen}))desktop?.petPeek?.(awayPeekToken);
}
function takeOverPeek(event){
 if(event?.type==='pointermove'&&peekCloseTimer){
   if(!peekOrigin){peekOrigin={x:event.screenX,y:event.screenY};return;}
   if(Math.hypot(event.screenX-peekOrigin.x,event.screenY-peekOrigin.y)<=4)return;
 }
 clearTimeout(peekCloseTimer);peekCloseTimer=0;peekOrigin=null;
}
for(const type of ['pointermove','pointerdown','keydown','wheel','dragenter','focusin'])
 island.addEventListener(type,takeOverPeek,{capture:true,passive:true});
function restoreIslandControl(source){
 const usable=element=>element&&element!==document.body&&element.isConnected&&!element.disabled&&!element.closest('[inert],[hidden]')&&element.getClientRects().length;
 let target=source;
 if(!usable(target)){
  if(!opened)target=$('expand');
  else if(dashboardOpen)target=$('back-settings');
  else if(settingsOpen)target=$('setting-focus');
  else{
   const buttons=primaryButtons();
   target=buttons.find(b=>(b.dataset.primaryPage||b.dataset.page)===page)||buttons[0];
  }
 }
 if(!usable(target))target=opened?$('collapse'):$('expand');
 if(usable(target))target.focus({preventScroll:true});
}
let petKeyboardSource=null;
window.addEventListener('keydown',async event=>{
 if(event.key!=='F6'||event.repeat||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
 if(!strollEnabled||pendingAlarms.size||window.islandSetupActive||!desktop?.focusCompanion||petKeyboardSource)return;
 event.preventDefault();
 const source=document.activeElement||document.body;
 petKeyboardSource=source;
 try{if(await desktop.focusCompanion())return;}catch{/* Window or session ended during the handoff. */}
 if(petKeyboardSource===source)petKeyboardSource=null;
},true);
desktop?.onPetKeyboardEnd?.(restore=>{
 const source=petKeyboardSource;petKeyboardSource=null;
 if(restore)requestAnimationFrame(()=>{if(document.hasFocus())restoreIslandControl(source);});
});
let carryingPet=false,lastPetDrop=-Infinity;
desktop?.onPetCarryState?.(state=>{
 carryingPet=state==='drag'||state==='over';
 island.classList.toggle('pet-drop-target',state==='over');
 clearTimeout(hoverOpenTimer);
 if(state==='home'){
  petReady=false;compactIdleSince=Date.now();lastPetDrop=compactIdleSince;
 }
});
const clockContactFrames=pairedFrame(window,value=>{
 if(Number.isSafeInteger(value?.token)&&(value.generation!==lastPetGeneration||value.token!==lastPetToken||(value.contact!==0&&value.revision!==clockRevision)))return;
 contactSnapshot=value&&typeof value.path==='string'?value:null;
 const amount=contactSnapshot?.contact??value;
 islandContact=Number.isInteger(amount)?Math.max(-16,Math.min(16,amount)):0;
 const marker=$('clock-hit-point'),arc=value?.arc;
 marker.hidden=!(islandContact&&Array.isArray(arc));
 if(!marker.hidden){marker.style.left=100*Math.max(0,Math.min(1,arc[0]))+'%';marker.style.top=100*Math.max(0,Math.min(1,arc[1]))+'%';}
 islandSeam.contact(islandContact,petFocusQuiet(),value?.band,arc);
 // ResizeObserver handles geometry changes independently of pressure updates.
 renderVectorShell(renderedGeometry||currentShellGeometry());
});
desktop?.onPetContact?.(value=>clockContactFrames.submit(value));
let lastPetGeneration=-1,lastPetToken=-1;
let coveredByWindow=false,batteryMode=false,ownerAnnouncement,beaconTimer,peerAvailable=true;
let compactHandoff=null,compactPainted=false,resumeAtPetUntil=0,quietSeatArrival=null;
function finishMaterial(){
 const current=compactHandoff;if(!current)return;
 current.finish();current.cancel();compactHandoff=null;
}
function updateOwnerStatus(away){
 const status=$('pet-owner-status');status.setAttribute('aria-live',state.settings.petAnnounce?'polite':'off');
 clearTimeout(ownerAnnouncement);ownerAnnouncement=setTimeout(()=>{status.textContent=uiText(away?'桌宠在屏幕边缘':'桌宠在岛内');},420);
}
const compass=['→','↘','↓','↙','←','↖','↑','↗'];
desktop?.onPeerBearing?.(i=>{if(Number.isInteger(i)&&i>=0&&i<8&&$('peer-locate').textContent!==compass[i])$('peer-locate').textContent=compass[i];});
$('peer-locate').onclick=e=>{e.stopPropagation();desktop?.locatePeer?.();};
desktop?.onPeerSignal?.(p=>{
 clearTimeout(beaconTimer);const badge=$('peer-beacon');badge.hidden=false;
 const a=Math.atan2(p.dy,p.dx),direction=compass[(Math.round(a/(Math.PI/4))+8)%8];
 badge.textContent=p.mode==='focus'?(state.activeFocus?formatTime(remainingSeconds(state,Date.now())):uiText('暂无专注')):p.mode==='island'?'◎':direction;
 badge.setAttribute('aria-label',p.mode==='focus'?uiText('查看剩余专注时间')+' '+badge.textContent:uiText(p.mode==='island'?'定位岛':'定位桌宠')+' '+direction);
 beaconTimer=setTimeout(()=>{badge.hidden=true;},3100);
});
desktop?.onPeerStatus?.(p=>{
 peerAvailable=!!p.available;const button=$('peer-locate'),label=uiText(peerAvailable?'定位桌宠':'接收端在其他桌面');
 button.disabled=!peerAvailable;button.title=label;button.setAttribute('aria-label',label);
 if(!peerAvailable){clearTimeout(beaconTimer);const badge=$('peer-beacon');badge.hidden=false;badge.textContent=label;badge.dataset.unavailable='';}
 else if($('peer-beacon').hasAttribute('data-unavailable')){delete $('peer-beacon').dataset.unavailable;$('peer-beacon').hidden=true;}
});
desktop?.onRenderPolicy?.(p=>{batteryMode=p.onBattery===true;coveredByWindow=p.covered===true;island.classList.toggle('low-power',batteryMode);if(coveredByWindow)finishMaterial();else compactHandoff?.setBattery?.(batteryMode);});
motionPreference?.addEventListener?.('change',e=>{if(e.matches)finishMaterial();});
function rebuildSurface(){
 finishMaterial();clockSampleKey='';clockRect=null;contactSnapshot=null;islandContact=0;islandSeam.clear();renderedGeometry=null;renderVectorShell();
}
desktop?.onSurfaceReset?.(rebuildSurface);
window.addEventListener('contextrestored',rebuildSurface,true);
window.addEventListener('focus',()=>{if(window.matchMedia?.('(forced-colors: active)').matches){islandSeam.clear();renderVectorShell();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishMaterial();});
desktop?.onPetSeatReturn?.(edge=>{quietSeatArrival=edge;petReady=false;lastPetDrop=compactIdleSince=Date.now();});
desktop?.onPetAway?.((away,token,fusion,generation,reset=false)=>{
 if(Number.isSafeInteger(generation)){
  if(generation<lastPetGeneration)return;
  if(generation!==lastPetGeneration){lastPetGeneration=generation;lastPetToken=-1;}
  if(Number.isSafeInteger(token)){
   if(token<=lastPetToken)return;
   lastPetToken=token;
  }
 }
 if(reset){
  petReady=false;lastPetDrop=Date.now();compactIdleSince=lastPetDrop;resumeAtPetUntil=0;
  compactHandoff?.cancel();compactHandoff=null;compactPainted=false;
 }
 clockContactFrames.clear();$('clock-hit-point').hidden=true;
 const reversing=compactHandoff&&!compactPainted&&compactHandoff.away!==away;
 const startPhase=reversing?1-compactHandoff.phase():0;
 const residue=reversing?compactHandoff.residue():0;
 compactHandoff?.cancel();compactHandoff=null;compactPainted=false;
 islandContact=0;contactSnapshot=null;islandSeam.clear();
 if(!away&&quietSeatArrival){const edge=quietSeatArrival;quietSeatArrival=null;islandSeam.dock(edge);}
 const eyes=$('island-character');updateOwnerStatus(away);
 cancelAnimationFrame(eyeHandoffFrame);
 if(away&&document.activeElement===eyes)$('expand').focus({preventScroll:true});
 eyes.hidden=away;island.classList.toggle('clock-only',away);
 awayPeekToken=away?token:null;
 const painted=()=>{eyeHandoffFrame=requestAnimationFrame(()=>{eyeHandoffFrame=requestAnimationFrame(()=>desktop.petAwayPainted(token,generation));});};
 const justFolded=away&&performance.now()<resumeAtPetUntil;resumeAtPetUntil=0;
 if(fusion&&!coveredByWindow&&!nativeFileDrag&&!outgoingFileDrag&&!justFolded&&!opened&&!pendingAlarms.size&&!document.hidden&&!reducedMotion()){
  try{compactHandoff=playCompactFusion(island,away,{...fusion,onBattery:batteryMode||fusion.onBattery},()=>{
   compactPainted=true;desktop.petAwayPainted(token,generation);
   // The native watchdog may already have retired its staging bounds while
   // this renderer was stalled. Nothing else will send a layout to clear it.
   if(compactHandoff?.late()){compactHandoff.cancel();compactHandoff=null;}
  },{quiet:petFocusQuiet(),startPhase});}catch{
   document.querySelector('.compact-fusion-skin')?.remove();
   island.classList.remove('compact-fusing');island.style.removeProperty('--fusion-clock');
   painted();
  }
 }else{
  if(!opened&&!pendingAlarms.size&&!document.hidden&&!coveredByWindow&&!batteryMode){
   if(reducedMotion())islandSeam.cue(away);
   else if(residue)islandSeam.release(residue);
  }
  if(away||fusion){if(coveredByWindow||document.hidden)desktop?.petAwayPainted?.(token,generation);else painted();}
 }
});
window.addEventListener('blur',()=>{
 islandSeam.clear();
 const handoff=compactHandoff;
 if(handoff){handoff.finish();handoff.cancel();compactHandoff=null;}

});
function leaveSlime(){
 compactIdleSince=Date.now();
 if(petReady){petReady=false;desktop?.petReady?.(false);}
}
function updateSlime(){
 if(desktop?.setPetWorkActive){
  const working=isScheduledWorkTime(state.finance);
  if(working!==patrolWorking){patrolWorking=working;desktop.setPetWorkActive(working);}
 }
 if(!strollEnabled&&!petTemporary)return;
 if(opened||pendingAlarms.size||nativeFileDrag||outgoingFileDrag||pointerHolding||window.islandSetupActive){leaveSlime();return;}
 if(petFocusQuiet()&&!petReady&&!petTemporary){patrolAfterFocus=true;return;}
 if(patrolAfterFocus&&!petTemporary){
  if(state.focus.mode==='focus'&&state.focus.remaining===0)return;
  if(state.focus.mode==='rest')compactIdleSince=Math.min(compactIdleSince,Date.now()-8000);
  patrolAfterFocus=false;
 }
 if(petReady||carryingPet||Date.now()-lastPetDrop<8000)return;
 if(!petTemporary&&(compactHit==='body'||compactHit==='eye'||(compactHit==='active'&&pointerInside))){compactIdleSince=Date.now();return;}
 if(petTemporary||Date.now()-compactIdleSince>=8000){petReady=true;syncPetTraits();desktop?.petReady?.(true);}
}
function syncPetTraits(){
 const {theme,petLongPress,petClickPlace,petThrowAssist,petHoverOpen,petHoverDelay,petHoldDelay,petSteady,petClickHint,petSideButton,petRecallTarget}=state.settings;
 desktop?.petTraits?.({focusQuiet:petFocusQuiet(),growth:petGrowth,affinity:petAffinity,theme,petLongPress,petClickPlace,petThrowAssist,petHoverOpen,petHoverDelay,petHoldDelay,petSteady,petClickHint,petSideButton,petRecallTarget});
}
function setCompanionGrowth(value){
 if(!Number.isFinite(value)||value<0||value>1)return false;
 petGrowth=value;syncPetTraits();return true;
}
const eyeInteraction=createEyeInteraction({onStroke:()=>creditPetInteraction('stroke'),element:$('island-character'),surface:island,look:$('character-look'),enabled:()=>opened||compactHit==='eye',protectedState:()=>pendingAlarms.size>0||window.islandSetupActive===true||priorityDragActive||nativeFileDrag||outgoingFileDrag||!!workspacePull||!!perimeterGesture,reduced:reducedMotion,onPose:name=>{eyeSocialPose=name;renderFace({quiet:true});},onInteraction:detail=>window.dispatchEvent(new CustomEvent('island-companion-interaction',{detail}))});
motionPreference?.addEventListener?.('change',()=>eyeInteraction.sync());

let growthPolicyEpoch=0;
const growthStore=createPetGrowth({batch:true,now:()=>Date.now(),onSaveError:()=>toast(uiText('成长进度未能保存，稍后自动重试')),storage:{
 getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)
},onChange:progress=>{
 applyPetProgress(progress);
 window.dispatchEvent(new CustomEvent('island-pet-growth',{detail:progress}));
}});
function flushGrowth(){
 try{growthStore.flush();}catch{toast(uiText('成长进度未能保存'));}
}
window.addEventListener('beforeunload',flushGrowth);
window.addEventListener('pagehide',flushGrowth);
function applyPetProgress(progress){
 petGrowth=progress.growth;petAffinity=progress.affinity;
 eyeInteraction.setAffinity(petAffinity);syncPetTraits();
}
function creditPetInteraction(kind){
 if(meetingDesk?.policy.guest)return;
 try{growthStore.record(kind);}catch{toast(uiText('互动已完成，成长进度未能保存'));}
}
async function creditCompletedFocus(record){
 if(!record||lastFocusRound(state)!==record||record.status!=='completed'||record.elapsedMs<60000)return;
 try{
  if(meetingDesk?.policy.guest)return;
  const prefs=growthStore.snapshot();
  if(!prefs.enabled||!prefs.focusEnabled)return;
  const epoch=growthPolicyEpoch;
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(record.id));
  if(epoch!==growthPolicyEpoch)return;
  growthStore.record('focus',Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join(''));
 }catch{toast(uiText('专注已完成，成长进度未能保存'));}
}
async function creditFileDelivery(id){
 if(meetingDesk?.policy.guest)return;
 if(!state.deliveryReceipts?.some(r=>r.id===id&&!r.undone)||!growthStore.snapshot().enabled)return;
 const epoch=growthPolicyEpoch;
 try{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('delivery/'+id));
  if(epoch===growthPolicyEpoch)growthStore.record('play',Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));
 }catch{toast(uiText('附件已关联，成长进度未能保存'));}
}
desktop?.onDuet?.(duetPlayer(document,'island'));
$('expand').addEventListener('contextmenu',event=>{
 if(!desktop?.duet||pendingAlarms.size||opened)return;
 event.preventDefault();desktop.duet('menu');
});
desktop?.onPetInteraction?.(kind=>{if(kind==='stroke'||kind==='play')creditPetInteraction(kind);});
window.addEventListener('beforeunload',()=>eyeInteraction.dispose(),{once:true});
const winkDuration = 320;
const isWink = name => name === 'wink' || name === 'ciallo';
window.addEventListener('beforeunload', () => clearTimeout(faceTimer), {once:true});
function flashFace(name, duration = 6500) {
  faceFlash = {name,until:Date.now()+(isWink(name)?Math.min(duration,winkDuration):duration)}; renderFace({explicit:true});
}
function renderFace({quiet=false,explicit=false}={}) {
  const now = Date.now(), elapsed = Math.max(0, now-faceEpoch);
  const eyes=$('island-character'),label=pendingAlarms.size?'停止提醒':eyes.dataset.actionLabel||'展开灵动岛';const title=pendingAlarms.size?label:eyes.dataset.actionTitle||label;
  if(tooltipTarget===eyes)eyes.dataset.tooltip=title;else if(eyes.title!==title)eyes.title=title;
  if(eyes.getAttribute('aria-label')!==label)eyes.setAttribute('aria-label',label);
  clearTimeout(faceTimer);
  let name = '', nextFaceAt = null;
  if (pendingAlarms.size) name = pendingAlarms.size > 1 ? 'surprise' : pendingAlarms.has('focus-complete') ? 'complete' : pendingAlarms.has('rest-complete') ? 'wake' : pendingAlarms.has('weather-due') ? 'curious' : 'water';
  else if (faceFlash && now < faceFlash.until) { name = faceFlash.name; nextFaceAt = faceFlash.until; }
  else if (eyeSocialPose) name=eyeSocialPose;
  else if (state.focus.running) name = state.focus.mode === 'focus' ? 'focus' : 'cozy';
  else if (!reducedMotion()) {
    const cycle = Math.floor(elapsed/45000), candidate = ['smile','curious','wink','cozy','ciallo'][cycle%5];
    const duration = isWink(candidate) ? winkDuration : 2200;
    if (cycle > 0 && elapsed%45000 < duration) { name = candidate; nextFaceAt = faceEpoch+cycle*45000+duration; }
    else nextFaceAt = faceEpoch+(cycle+1)*45000;
  }
  // Expression deadlines have their own clock, independent of the one-second business tick.
  if (nextFaceAt !== null) faceTimer = setTimeout(renderFace, Math.max(1,nextFaceAt-now));
  // Keep the same eyes mounted; ticking must not restart their shape transition.
  if (name === faceKey) return;
  faceKey = name;
  island.dataset.expression = name;
  island.classList.toggle('face-mode', Boolean(name));
  const pose = eyePoses[name] || ['pill','pill'];
  ['eye-left','eye-right'].forEach((id,index) => { $(id).style.setProperty('d', `path("${eyeShapes[pose[index]]}")`); $(id).dataset.shape = pose[index]; });
  if (opened&&!quiet&&!eyeSocialPose&&(explicit||!characterAnimation)) reactCharacter('reply');
}
let alarmReturnFocus = null, alarmReleaseTimer,resumeAlarmPatrol=false;
const alarmLabels = {'task-due':uiText('任务到期'),'habit-due':uiText('习惯提醒'),'focus-complete':uiText('专注完成'), 'rest-complete':uiText('休息结束'), 'water-due':uiText('喝水时间'), 'weather-due':uiText('下班了，记得带伞'),'schedule-due':uiText('日程开始')};
const deferredAlarms=new Set(),deferredRows=new Map();let deferredWeatherDeadline=0,weatherTripLabel='';
function taskDialogOpen(){
 if(document.getElementById('meeting-desk')?.open)return true;
 return Boolean(document.querySelector('#meeting-desk[open], #task-trash-dialog[open], #shelf-materials[open], #meeting-inbox[open], #focus-edit-dialog[open], #task-relay-dialog[open], #relay-recovery[open], #page-destinations[open], #quick-task-dialog[open], #reschedule-dialog[open], #claim-dialog[open], #export-dialog[open]'));
}
function officeBusy(){if(composingInIsland()||taskDialogOpen()||island.querySelector('#office-workspace:not(.hidden) .ow-delivery'))return true;const el=document.activeElement;return state.office?.quietUntil>Date.now()||window.islandSetupActive===true||window.officeInteractionBusy===true||priorityDragActive||nativeFileDrag||outgoingFileDrag||pointerHolding||filePickerOpen||el?.matches('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');}
function alarmCaption(events){
  const first=events.values().next().value;
  if(!first)return '';
  return alarmLabels[first]+(events.size>1?' · 另有 '+(events.size-1)+' 条':'');
}
const dueTimes=new Map(),recentReminders=[];
const recentLifetime=2*60000;
let notificationRoute=null;
const reminderClock=time=>new Date(time).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)});
function reminderTime(time){
 const today=dateKey(),day=dateKey(time);
 return (day===today?'':day.slice(5)+' ')+reminderClock(time);
}
function rememberReminder(type){
 meetingDesk?.mark(type,dueTimes.get(type));
 recentReminders.unshift({type,label:alarmLabels[type],at:dueTimes.get(type)??Date.now(),closed:Date.now()});
 recentReminders.length=Math.min(recentReminders.length,8);dueTimes.delete(type);
}
function trimRecent(){
 while(recentReminders.length&&Date.now()-recentReminders.at(-1).closed>=recentLifetime)recentReminders.pop();
}
let reminderEditor=null;
function captureReminderEditor(el){
 if(!el||!island.contains(el)||!el.matches('input,textarea,[contenteditable=true]'))return;
 const range=el.isContentEditable&&getSelection()?.rangeCount?getSelection().getRangeAt(0).cloneRange():null;
 reminderEditor={el,start:el.selectionStart,end:el.selectionEnd,direction:el.selectionDirection,range};
}
for(const id of ['reading-reminder','recent-reminder']){
 $(id).addEventListener('pointerdown',()=>captureReminderEditor(document.activeElement));
 $(id).addEventListener('focus',e=>captureReminderEditor(e.relatedTarget));
}
function closeReminderList(focus=false){
 const list=$('reminder-inbox');if(list.hidden)return;
 list.hidden=true;
 for(const id of ['reading-reminder','recent-reminder'])$(id).setAttribute('aria-expanded','false');
 const previous=reminderEditor;reminderEditor=null;
 if(focus&&previous?.el.isConnected&&previous.el.getClientRects().length&&!previous.el.disabled&&!previous.el.closest('[hidden],[inert],.hidden')){
  previous.el.focus({preventScroll:true});
  if(Number.isInteger(previous.start))previous.el.setSelectionRange(previous.start,previous.end,previous.direction);
  if(previous.range&&previous.el.contains(previous.range.commonAncestorContainer)){const selection=getSelection();selection.removeAllRanges();selection.addRange(previous.range);}
  return;
 }
 if(focus)(!$('reading-reminder').hidden?$('reading-reminder'):!$('recent-reminder').hidden?$('recent-reminder'):$('island-character')).focus({preventScroll:true});
}
function paintReminderList(){
 const body=$('reminder-items'),focused=document.activeElement?.dataset.ack;
 body.replaceChildren();
 function row(label,at,type){
  const line=document.createElement('div'),clock=document.createElement('time'),name=document.createElement('span');
  clock.dateTime=new Date(at).toISOString();clock.textContent=reminderTime(at);name.textContent=label;line.append(clock,name);
  if(type){
   const ack=document.createElement('button');ack.type='button';ack.dataset.ack=type;ack.textContent='✓';ack.setAttribute('aria-label',uiText('知道了，')+label);ack.title=uiText('知道了');
   ack.onclick=()=>{rememberReminder(type);removeReadingReminder(type);if(!readingReminders.size)closeReminderList(true);else body.querySelector('button')?.focus({preventScroll:true});};line.append(ack);const more=document.createElement('button');more.textContent='···';more.title=uiText('处置与延后');more.onclick=()=>meetingDesk?.detail(type,at);line.append(more);
  }
  body.append(line);
 }
 for(const type of [...readingReminders].sort((a,b)=>dueTimes.get(a)-dueTimes.get(b)))row(alarmLabels[type],dueTimes.get(type)??Date.now(),type);
 if(recentReminders.length){
  const label=document.createElement('small');label.textContent=uiText('刚刚确认');body.append(label);
  for(const r of recentReminders)row(r.label,r.at);
 }
 if(focused)body.querySelector('[data-ack="'+focused+'"]')?.focus({preventScroll:true});
}
function updateReadingReminder(){
 trimRecent();
 const button=$('reading-reminder'),label=alarmCaption(readingReminders),recent=$('recent-reminder');
 button.hidden=!label;recent.hidden=!!label||!recentReminders.length;
 const first=readingReminders.values().next().value,time=dueTimes.get(first);
 const detail=first==='weather-due'&&!meetingDesk?.policy.hidePreview?weatherTripLabel:'';
 button.title=label?[label,time?reminderTime(time):'',detail].filter(Boolean).join(' · '):uiText('提醒');
 button.setAttribute('aria-label',uiText('查看提醒，')+button.title);
 $('reading-reminder-status').textContent=label;
 if(!$('reminder-inbox').hidden){
  if(!label&&!recentReminders.length)closeReminderList(true);
  else {paintReminderList();button.setAttribute('aria-expanded',String(!button.hidden));recent.setAttribute('aria-expanded',String(!recent.hidden));}
 }
}
function removeReadingReminder(event){
 if(readingReminders.delete(event))updateReadingReminder();
}
for(const id of ['reading-reminder','recent-reminder'])$(id).onclick=()=>{
 if(!$('reminder-inbox').hidden){closeReminderList(true);return;}
 $('reminder-inbox').hidden=false;updateReadingReminder();
 ($('reminder-items').querySelector('button')||$('reminder-inbox-close')).focus({preventScroll:true});
};
$('reminder-inbox-close').onclick=()=>closeReminderList(true);
document.addEventListener('pointerdown',e=>{if(!e.target.closest?.('#reminder-inbox,#reading-reminder,#recent-reminder'))closeReminderList();},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('reminder-inbox').hidden){e.preventDefault();e.stopImmediatePropagation();closeReminderList(true);}
},true);
function followNotification(){
 if(!notificationRoute||taskDialogOpen()||todoEditorOpen||window.islandOfficeNavigationBusy?.()||window.islandSetupActive||priorityDragActive||nativeFileDrag||outgoingFileDrag)return;
 const {type,at,id}=notificationRoute;notificationRoute=null;
 if(pendingAlarms.size)dismissAlarm({carryAll:true});
 if(readingReminders.has(type)&&dueTimes.get(type)===at){rememberReminder(type);removeReadingReminder(type);}
 closeReminderList();openIsland(true,false);
 if(['task-due','habit-due','schedule-due'].includes(type)){meetingDesk?.detail(type,at,id);return;}
 if(type==='weather-due')window.dispatchEvent(new Event('island-pet-commute'));
 else showPage(type==='water-due'?'water':'focus');
}
desktop?.onReminderOpen?.(route=>{
 if(!route||!Object.hasOwn(alarmLabels,route.type))return;
 notificationRoute=route;followNotification();
});
function raiseAlarm(event,at=Date.now(),existing=false,record=null){
  if(!existing&&meetingDesk&&!meetingDesk.offer(event,at,event==='weather-due'?{end:deferredWeatherDeadline-900000}:{}))return;
  if(!Object.hasOwn(alarmLabels,event))return;
  const stacked=pendingAlarms.has(event)||readingReminders.has(event);
  if(stacked&&!record)return;
  desktop?.duetControl?.('pause-reminder','island')?.catch?.(()=>{});
  if(!stacked&&!deferredAlarms.has(event))dueTimes.set(event,Number.isFinite(at)?at:Date.now());
  if(meetingDesk?.policy.presentation||meetingDesk?.policy.quietUntil>Date.now()){deferredAlarms.delete(event);readingReminders.add(event);updateReadingReminder();return;}
  if(state.office?.quietUntil>Date.now()||(window.islandOfficeReady&&officeBusy()&&!opened)){deferredAlarms.add(event);if(record)deferredRows.set(record.id,record);return;}
  deferredAlarms.delete(event);
  if(state.settings.notifications)desktop?.notify(alarmLabels[event],meetingDesk?.policy.hidePreview||meetingDesk?.policy.guest?uiText('有一条提醒'):{'task-due':state.todos.find(t=>t.id===record?.taskId)?.text||uiText('任务已到截止时间。'),'habit-due':record?.label||uiText('习惯提醒'),'schedule-due':uiText('计划时段已开始。'),'focus-complete':uiText('这一轮做得很好，起来活动一下吧。'),'rest-complete':uiText('准备好后，再开始下一轮专注。'),'water-due':uiText('有空喝一点水吧，按自己的需要就好。'),'weather-due':(weatherTripLabel||uiText('通勤时段'))+uiText('可能有雨雪，出门记得带伞。')}[event],event,record?.at??dueTimes.get(event),record?.id);
  if(stacked)return;
  if(opened||(readingReminders.size&&island.classList.contains('closing'))){
    readingReminders.add(event);updateReadingReminder();
    return;
  }
  showCompactAlarm(event);
}
function showCompactAlarm(event){
  compactHandoff?.cancel();compactHandoff=null;compactPainted=false;islandSeam.clear();
  const first=pendingAlarms.size===0;
  if(first)resumeAlarmPatrol=resumeAlarmPatrol||petReady;
  pendingAlarms.add(event);
  leaveSlime();
  cancelHoverTimers(); clearTimeout(resizeTimer); clearTimeout(alarmReleaseTimer);
  dismissTooltip(); clearTimeout(toastTimer); $('toast').classList.add('hidden');
  if (first) {
    clearDockMotion();
    cancelCharacterMotion();
    alarmReturnFocus = island.contains(document.activeElement) ? document.activeElement : null;
    cancelContentAnimations();
    // Keep the original page and editor DOM intact while the alarm covers it.
    desktop?.setExpanded(opened);
    desktop?.setAlarm?.(true);
    island.classList.add('alarming');
    $('expanded').inert = true; $('expand').inert = false;
    $('expand').setAttribute('aria-expanded', 'true');
    if (alarmReturnFocus) $('expand').focus({preventScroll:true});
  }
  paintCompactAlarm();
  if (!desktop) syncPreviewLayout();
}
function paintCompactAlarm(){
  const current=pendingAlarms.values().next().value,label=alarmCaption(pendingAlarms);
  $('alarm-water-open').hidden=current!=='water-due';
  $('alarm-weather-open').hidden=current!=='weather-due';
  const due=dueTimes.get(current),late=Number.isFinite(due)&&Date.now()-due>=60000;
  $('alarm-message').textContent=late?label+' · '+reminderTime(due):label;
  $('alarm-message').title=current==='weather-due'&&!meetingDesk?.policy.hidePreview?weatherTripLabel:'';
  $('expand').setAttribute('aria-label',label+uiText('，点击确认当前提醒'));
  renderFace();
}
function carryRemainingAlarms(){
  for(const event of pendingAlarms)readingReminders.add(event);
  pendingAlarms.clear();updateReadingReminder();
}
function dismissAlarm({openDetails=false,carryAll=false,expired=null}={}) {
  if (!pendingAlarms.size) return;
  if(!carryAll){const current=expired??pendingAlarms.values().next().value;if(!expired)rememberReminder(current);pendingAlarms.delete(current);updateReadingReminder();}
  if(openDetails||carryAll)carryRemainingAlarms();
  if(pendingAlarms.size){paintCompactAlarm();return;}
  cancelHoverTimers();
  $('alarm-water-open').hidden=$('alarm-weather-open').hidden=true;
  island.classList.remove('alarming');
  $('alarm-message').textContent = '';
  $('expand').setAttribute('aria-label', uiText('展开灵动岛'));
  $('expand').setAttribute('aria-expanded', String(opened));
  $('expand').inert = opened; $('expanded').inert = !opened;
  // Keep native bounds large enough until the shrinking shell has settled.
  const releaseAlarm=()=>{
    desktop?.setAlarm?.(false);
    if(resumeAlarmPatrol){resumeAlarmPatrol=false;compactIdleSince=Date.now()-8000;updateSlime();}
  };
  if (opened || reducedMotion()) releaseAlarm();
  else alarmReleaseTimer = setTimeout(releaseAlarm, 440);
  if (!desktop) syncPreviewLayout();
  if (alarmReturnFocus?.isConnected) alarmReturnFocus.focus({preventScroll:true});
  alarmReturnFocus = null;
  flashFace('smile', 4500);
}
island.addEventListener('click', event => {
  if (!pendingAlarms.size) return;
  const water=event.target.closest('#alarm-water-open')&&pendingAlarms.has('water-due');
  const weather=event.target.closest('#alarm-weather-open')&&pendingAlarms.has('weather-due');
  event.preventDefault(); event.stopImmediatePropagation(); dismissAlarm({openDetails:!!(water||weather)});
  if(water||weather){
    openIsland(true,false);
    if(water){showPage('water');$('reminder-cup').hidden=false;$('reminder-cup').focus({preventScroll:true});}
    else window.dispatchEvent(new Event('island-pet-commute'));
  }
}, true);
$('island-character').addEventListener('click',event=>{
  event.stopPropagation();
  if(window.islandOfficeReady)window.dispatchEvent(new CustomEvent('island-assistant-open'));
  else if(!opened)$('expand').click();
});
document.addEventListener('keydown', event => {
  if (!pendingAlarms.size) return;
  if(event.target.closest?.('.alarm-actions button')&&(event.key==='Enter'||event.key===' '))return;
  if (['Escape','Enter',' '].includes(event.key)) {
    event.preventDefault(); event.stopImmediatePropagation(); if(!event.repeat)dismissAlarm();
  } else if (event.key !== 'Tab') event.stopImmediatePropagation();
}, true);
function cancelHoverTimers() { clearTimeout(hoverOpenTimer); clearTimeout(hoverCloseTimer); }
let pinnedForReading=false;
function setReadingPin(value){
 pinnedForReading=value;$('reading-pin').setAttribute('aria-pressed',String(value));
 if(value)cancelHoverTimers();else scheduleHoverClose();
}
$('reading-pin').onclick=()=>setReadingPin(!pinnedForReading);
$('heading-collapse').onclick=foldByUser;
desktop?.onShowTitle?.(()=>{externalSelection=nativeSelection=false;openIsland(true,false);$('page-jump').focus({preventScroll:true});});
let readingPlace=null;
window.addEventListener('blur',()=>{
 if(!opened)return;
 const offsets=[...$('expanded').querySelectorAll('*')].filter(el=>el.scrollTop||el.scrollLeft).map(el=>[el,el.scrollTop,el.scrollLeft]);
 readingPlace={page,offsets};
});
window.addEventListener('focus',()=>{
 const saved=readingPlace;readingPlace=null;
 if(!saved||saved.page!==page)return;
 for(const [el,top,left] of saved.offsets)if(el.isConnected&&!el.closest('.hidden,[hidden]')){el.scrollTop=top;el.scrollLeft=left;}
});
function composingInIsland(){
 return Boolean(composingField?.isConnected&&!composingField.closest('.hidden,[inert],[hidden]'));
}
document.addEventListener('compositionstart',e=>{
 if(island.contains(e.target)){composingField=e.target;clearTimeout(hoverCloseTimer);}
},true);
document.addEventListener('compositionend',e=>{
 if(e.target===composingField){composingField=null;scheduleHoverClose();}
},true);
document.addEventListener('focusin',e=>{
 if(composingField&&e.target!==composingField&&island.contains(e.target))composingField=null;
},true);
function keepPanelOpen() {
  if(pinnedForReading||composingInIsland())return true;
  if(!$('reminder-inbox').hidden)return true;
  if(taskDialogOpen() || petKeyboardSource || priorityDragActive || document.activeElement?.closest?.('.ow-image-reader'))return true;
  if(todoEditorOpen && page==='todos' && !settingsOpen && !dashboardOpen && !island.classList.contains('office-mode'))return true;
  if(workspacePullHold)return true;
  if (pendingAlarms.size) return true;
  if (window.officeInteractionBusy === true || window.islandSetupActive === true) return true;
  const focused = document.activeElement;
  return nativeFileDrag || outgoingFileDrag || Date.now()<fileDropUntil || pointerInside || pointerHolding || filePickerOpen || (island.contains(focused) && (
    inputModality === 'keyboard' || ['TEXTAREA','SELECT'].includes(focused?.tagName) || (focused?.tagName === 'INPUT' && !['checkbox','radio','file','button','submit','reset'].includes(focused.type)) || focused?.isContentEditable
  ));
}
function scheduleHoverClose() {
  clearTimeout(hoverCloseTimer);
  if (!opened || (lastPointerType !== 'mouse' && inputModality !== 'keyboard') || keepPanelOpen()) return;
  const delay=Math.max(180,pageArrivalGraceUntil-Date.now());
  hoverCloseTimer = setTimeout(() => { if (opened && !keepPanelOpen()) openIsland(false, false); }, delay);
}

let focusPickerOpen = false, todoEditorOpen = false;
let todoEditorOrigin = null, dailyCalendarOrigin = false;
let historyOpen=false, historyDraft=false, ruleDraft={unit:'day'};
let todoView = 'today', editingTemplateId = null, checkedDailyDate = '', dailyAtCapacity = false;
let dashboardOpen = false, dashboardReturnToOffice = false;
let dashboardRequest = 0;
let amountsMasked=false,ledgerExpenseId='',ledgerSalaryMonth='';
let ledgerFollowCurrent=true,ledgerRenderedDay='';
let ledgerEditId=null, deletedEntry=null, pendingFinanceImport=null, financeImportRequest=0, financeReturnFocus=null, savingsDetailKey='',financeOrigin=null;
let pageTurnDirection=0;
let shelfPlaybackOrigin=null;
let page = 'focus', settingsOpen = false, opened = false, resizeTimer, toastTimer, undoWater = null;
const pages = ['focus', 'work', 'ledger', 'usage', 'music', 'calendar', 'ai', 'todos', 'files', 'water'];
const colors = { usage:['#85b6ed','#1d2c40'], ledger: ['#f0c780','#3d301a'], work: ['#6ed8b0','#19372e'], focus: ['#f25350','#3a1a1b'], water: ['#38aff5','#123049'], todos: ['#50c47a','#1b3328'], music: ['#d1a7ff','#30213e'], ai: ['#b2a5ff','#27213c'], calendar: ['#ffc980','#3b2c19'], files: ['#e7c58b','#352c1c'] };
const titles = PAGE_TITLES;
function cardTitleParts(key) {
  return uiLocale() === 'zh-CN' ? titles[key] : ['', uiText(titles[key].join(''))];
}
let stateRevision=0;
function save() {
  stateRevision++;
  try { if (legacyBackup && !localStorage.getItem(STORAGE_KEY + '-migration-backup')) localStorage.setItem(STORAGE_KEY + '-migration-backup', legacyBackup); if (completionBackup && !localStorage.getItem(STORAGE_KEY + '-completion-date-backup')) localStorage.setItem(STORAGE_KEY + '-completion-date-backup', completionBackup); localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); legacyBackup = null; completionBackup = null; storageIssue = false; }
  catch { storageIssue = true; toast(uiText('本机存储不可用，本次修改未能保存。'), 6000); }
  updateStorageLabel();
  window.dispatchEvent(new CustomEvent('island-state'));
  return !storageIssue;
}
function updateStorageLabel() {
  const label = document.querySelector('.local-label');
  label.classList.toggle('save-error',storageIssue);
  if ((page === 'usage' || dashboardOpen && $('today-dashboard').classList.contains('usage-view')) && !storageIssue) { label.lastChild.textContent = usagePreview ? uiText(' 示例不保存') : usageSnapshot.available ? uiText(' 本机记录') : uiText(' 记录未开启'); label.title = usagePreview ? uiText('当前展示的是演示数据，不会保存或计入真实使用记录。') : usageSnapshot.available ? uiText('软件名称与时长仅保存在本机，不读取窗口内容。') : uiText('请在 Windows 桌面版开启记录；网页仅保存偏好。'); return; }
  if (page === 'ai') { label.lastChild.textContent = uiText(' 额度不落盘'); label.title = uiText('账号与额度仅保存在本次运行的内存中，不写入本地记录或导出文件。'); return; }
  if (page === 'files') { label.lastChild.textContent = desktop?.shelf ? uiText(' 贴图本机保存') : uiText(' 仅本次会话'); label.title = uiText('临时文件刷新或退出后清空；截图后直接贴到桌面，重启不自动打开旧贴图。已保存的图片和原文件不受影响。'); return; }
  label.lastChild.textContent = storageIssue ? uiText(' 保存失败') : desktop ? uiText(' 本机保存') : uiText(' 浏览器保存');
  label.title = storageIssue ? uiText('请检查磁盘空间或存储权限；本次修改可能丢失。') : desktop ? uiText('不上传数据；关闭应用后记录仍保留。') : uiText('记录保存在此站点的当前浏览器 localStorage，不上传云端、不与 Windows 同步；清理站点数据会清除记录。可在番茄记录中导出。');
}
function toast(message, delay = 3500) {
  $('toast').textContent = message; $('toast').classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.add('hidden'), delay);
}
let collapsedFocus=null,lastExpandedFocus=null,resetBrowseOnOpen=false,cardArrivalTimer;
$('expanded').addEventListener('focusin',e=>{if(e.target!==$('collapse'))lastExpandedFocus=e.target;});
function cancelCardArrival(){
 clearTimeout(cardArrivalTimer);
 if($('card-arrival').textContent)$('card-arrival').textContent='';
}
function settleCardArrival(destination,origin){
 cardArrivalTimer=setTimeout(()=>{
  if(!opened||page!==destination||dashboardOpen||settingsOpen||taskDialogOpen()||!$('back-settings').classList.contains('hidden'))return;
  const active=document.activeElement;
  if(active!==origin&&active!==document.body)return;
  const lost=active===document.body||active.closest('[inert],[hidden],.hidden');
  const selected=primaryButtons().find(b=>(b.dataset.primaryPage||b.dataset.page)===destination);
  if((lost||(active!==selected&&primaryButtons().includes(active)))&&document.hasFocus()){
   (selected||$('panel-title')).focus({preventScroll:true});
  }else if(active!==selected){
   $('card-arrival').textContent=uiText(titles[destination].join(''));
  }
 },220);
}
function resetBrowseLevel(){
 resetBrowseOnOpen=false;
 if(island.classList.contains('office-mode'))window.dispatchEvent(new Event('island-workspace-suspend'));
 if(page==='focus'){
  if(!$('focus-history').classList.contains('hidden'))closeFocusRecords();
  if(focusPickerOpen)closeFocusPicker();
  if(!$('focus-config').classList.contains('hidden'))closeFocusConfig();
 }
 if(page==='calendar'){calendarAgendaOpen=false;dailyCalendarOrigin=false;}
 if(page==='todos'&&todoView==='daily'&&!todoEditorOpen){historyOpen=false;todoView='today';}
 // Primary editors retain unsaved input. A workspace draft stays reachable from its tab.
 showPage(page);
 collapsedFocus=null;
}
function foldByUser(){
 if(!opened)return;
 const reset=state.office.resumeSubview===false&&!window.islandSetupActive;
 openIsland(false);
 if(!opened)resetBrowseOnOpen=reset;
}
let settingsReturnToOffice=false;
function openIsland(value, moveFocus = true) {
  if(value&&meetingDesk?.policy.presentation)return;
  // The native modal lives outside the shell, including while its date picker has focus.
  if(!value && taskDialogOpen())return;
  if(!value)petBrief?.hide();
  takeOverPeek();
  if (pendingAlarms.size) return;
  if(!value&&window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}
  if(!value&&!opened&&(petReady||island.classList.contains('closing')))return;
  if(value && opened && !moveFocus){cancelHoverTimers();return;}
  clearTimeout(openFocusTimer);
  if(value&&resetBrowseOnOpen)resetBrowseLevel();
  if(!value){
   cancelCardArrival();
   if(island.contains(document.activeElement))collapsedFocus=document.activeElement===$('collapse')?lastExpandedFocus:document.activeElement;
  }
  if(!value){closeWaterHistory();closeCustomWater();$('reminder-cup').hidden=true;workspacePullHold=false;cancelWorkspacePull();}
  clearTimeout(alarmReleaseTimer); desktop?.setAlarm?.(false);
  dismissTooltip();
  cancelHoverTimers();
  const opening = value && !opened;
  const folding=!value&&opened&&beginDockFold();
  pendingPetReturn=Boolean(!value&&opened&&dockPoint&&strollEnabled&&returnPetOnFold);
  const resume=opening&&island.classList.contains('dock-fold')?{transform:getComputedStyle(island).transform,opacity:getComputedStyle(island).opacity}:null;
  if(opening&&resume)clearDockMotion();
  if(opening&&(resume||island.classList.contains('dock-opening')))cancelCharacterMotion();
  if(!value){pageArrivalGraceUntil=0;pinnedForReading=false;$('reading-pin').setAttribute('aria-pressed','false');}
  opened = value; clearTimeout(resizeTimer);
  if (!desktop) syncPreviewLayout();
  if (value) {
    desktop?.setExpanded(true);
    if (dashboardOpen) {
      const request = ++dashboardRequest;
      if (desktop?.setDashboard) desktop.setDashboard(true).then(size => {
        if (opened && dashboardOpen && request === dashboardRequest) { applyDashboardSize(size); island.classList.add('dashboard-mode'); }
      }).catch(() => { if (request === dashboardRequest) showPage(page); });
      else { syncPreviewLayout(); island.classList.add('dashboard-mode'); }
    }
  } else if (dashboardOpen) {
    dashboardRequest++;
    island.classList.remove('dashboard-mode');
    desktop?.setDashboard?.(false)?.catch?.(() => {});
  }
  leaveSlime();
  $('island').classList.toggle('closing', !value);
  $('island').classList.toggle('open', value||Boolean(dockStage&&folding));
  $('expand').setAttribute('aria-expanded', String(value));
  $('expand').inert = value; $('expanded').inert = !value;
  if (!value) {
    cancelContentAnimations();
    setQuotaPicker(false, false);
    if (moveFocus) { $('expand').focus(); }
    else if (island.contains(document.activeElement)) document.activeElement.blur();
    resizeTimer = setTimeout(finishCollapse, reducedMotion() ? 0 : folding || 420);
    reactCharacter('close');
  } else {
    if(resume&&dockPoint)animateDockOpen(dockPoint,resume);
    if (opening) { update(true); renderDashboard(); }
    if (opening&&!dashboardOpen&&!settingsOpen&&!island.classList.contains('dock-opening')&&!resume) animatePanels(null, page);
    if(moveFocus)openFocusTimer=setTimeout(()=>{
      if(!opened)return;
      if([document.body,$('expand')].includes(document.activeElement)||document.activeElement.closest('[inert],[hidden],.hidden'))restoreIslandControl(collapsedFocus);
    },reducedMotion()?0:380);
  }
}
// Only primary task lists participate. The calendar and rule editor own their return routes.
let todoListReturn=null;
function rememberTodoList(){
  if(!opened || page!=='todos' || todoView==='daily' || todoEditorOpen || $('panel-todos').classList.contains('hidden'))return;
  todoListReturn={view:todoView,scrollTop:$('todo-list').scrollTop};
}
function showPage(value, {keepDashboardBounds=false, keepTaskRoute=false} = {}) {
  if(window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}
  resetBrowseOnOpen=false;cancelCardArrival();
  const navigationFocus=document.activeElement;
  if(!keepTaskRoute)rememberTodoList();
  const returningToTasks=value==='todos' && !todoEditorOpen && !keepTaskRoute && $('panel-todos').classList.contains('hidden');
  petBrief?.hide();
  if(value!=='music')shelfPlaybackOrigin=null;
  if(value!=='files')$('shelf-rejections').open=false;
  if(value!=='water')$('reminder-cup').hidden=true;
  $('shelf-more').open=false;
  if (!keepTaskRoute && value !== page) {
    if (todoEditorOrigin) {
      todoEditorOpen = false;
      editingTemplateId = null;
      $('todo-editor').classList.add('hidden');$('panel-todos').classList.remove('repeat-edit');$('repeat-settings').classList.add('hidden');
      $('todo-list').inert = false;
    }
    todoEditorOrigin = null;
    dailyCalendarOrigin = false;
  }
  assistantCardOrigin=null;
  workspacePullHold=false;cancelWorkspacePull();
  dashboardReturnToOffice=false;settingsReturnToOffice=false;
  $('back-settings').title=uiText('返回');$('back-settings').setAttribute('aria-label',uiText('返回'));
  $('music-rhythm').title=uiText('今日看板');$('music-rhythm').setAttribute('aria-label',uiText('打开今日看板'));
  window.dispatchEvent(new CustomEvent('island-route'));
  island.classList.remove('office-mode');
  document.getElementById('office-workspace')?.classList.add('hidden');
  dismissTooltip();
  closeUsageSettings(false);
  closeFinanceEditors(false);
  setQuotaPicker(false, false);
  if (dashboardOpen) {
    dashboardRequest++;
    if(!keepDashboardBounds)desktop?.setDashboard?.(false)?.catch?.(() => {});
  }
  if(!keepDashboardBounds)$('island').classList.remove('dashboard-mode');
  dashboardOpen = false;
  if (!desktop) syncPreviewLayout();
  $('today-dashboard').classList.add('hidden'); $('today-dashboard').inert = true;
  $('music-rhythm').setAttribute('aria-expanded', 'false');
  document.querySelector('.tabs').inert = false;
  if(value!=='focus'&&!$('focus-config').classList.contains('hidden'))closeFocusConfig();
  const oldPage = settingsOpen ? 'settings' : page;
  const pins=primaryButtons().map(b=>b.dataset.primaryPage||b.dataset.page);
  const order=pins.includes(page)&&pins.includes(value)?pins:pages;
  const distance=(order.indexOf(value)-order.indexOf(page)+order.length)%order.length;
  const direction=pageTurnDirection||(distance<=order.length/2?1:-1);
  page = value; settingsOpen = false;
  syncPagingLabels();
  $('island').dataset.activePage = value;
  document.querySelector('.tabs').style.setProperty('--nav-index', String(Math.max(0, pages.indexOf(value))));
  $('island').classList.remove('settings-view');
  for (const id of [...pages,'settings']) { $(`panel-${id}`).classList.toggle('hidden', id !== page); $(`panel-${id}`).inert = id !== page; }
  
document.querySelectorAll('.tabs [data-page]').forEach(b => { b.classList.toggle('active', b.dataset.page === page); b.setAttribute('aria-current', b.dataset.page === page ? 'page' : 'false'); });
  const [base, accent] = cardTitleParts(page);
  $('panel-title').replaceChildren(document.createTextNode(base), Object.assign(document.createElement('span'), {className:'accent', textContent:accent}));
  document.documentElement.style.setProperty('--accent', colors[page][0]);
  document.documentElement.style.setProperty('--accent-soft', colors[page][1]);
  $('back-settings').classList.add('hidden'); $('previous').classList.remove('hidden'); $('next').classList.remove('hidden');
  $('open-settings').classList.remove('hidden');
  if (page === 'calendar') renderCalendar();
  if(page==='todos'){
    if(oldPage!=='todos' && !todoEditorOpen){todoView=todoListReturn?.view || 'today';historyOpen=false;}
    renderTodos();
    if(returningToTasks && todoView===todoListReturn?.view)$('todo-list').scrollTop=todoListReturn.scrollTop;
  }
  if (page === 'files') renderShelf();
  if (page === 'ledger') renderLedger();
  updateStorageLabel();
  update();
  syncSubviewHeader();
  animatePanels(oldPage, value, direction);
  if(opened&&oldPage!==value)settleCardArrival(value,navigationFocus);
}
function animatePanels(oldPage, nextPage, direction = 1) {
  cancelPanelAnimations();
  if (opened && oldPage !== nextPage) {
    backgroundAnimation?.cancel(); backgroundAnimation = null;
    if (!reducedMotion()) backgroundAnimation = $('ambient-pulse').animate?.([
      {opacity:0,transform:`translateX(${direction*30}%) scale(.8)`},
      {opacity:.2,transform:'translateX(0) scale(1.05)',offset:.35},
      {opacity:0,transform:`translateX(${-direction*15}%) scale(1.2)`}
    ],{duration:680,easing:'cubic-bezier(.2,.65,.3,1)'});
  }
  if (opened && oldPage !== nextPage) reactCharacter(oldPage === null ? 'open' : 'page', direction);
  const incoming = $('panel-' + nextPage);
  if (!opened || oldPage === nextPage || !incoming?.animate || reducedMotion()) return;
  const opening = oldPage === null;
  const x = opening ? 0 : 18 * direction;
  const y = opening ? 4 : 0;
  // Fade only the shared expanded layer. Nested opacity/stagger makes the
  // timer and controls disappear after the illustration is already visible.
  const enter = incoming.animate([
    {transform:`translate(${x}px,${y}px)`},
    {transform:'translate(0,0)'}
  ], {duration:opening?240:210,easing:'cubic-bezier(.2,.72,.25,1)',fill:'backwards'});
  const title = $('panel-title').animate([{transform:`translate(${x/2}px,${y/2}px)`},{transform:'translate(0,0)'}], {duration:210,easing:'cubic-bezier(.2,.72,.25,1)',fill:'backwards'});
  panelAnimations = [enter, title];
  for (const animation of panelAnimations) animation.onfinish = () => { animation.cancel(); panelAnimations = panelAnimations.filter(item => item !== animation); };
}
function samePrimaryCard(event){
 const button=event.target.closest?.('.office-shortcuts [data-primary-page],.tabs [data-page]');
 return button && opened && (button.dataset.primaryPage||button.dataset.page)===page &&
  !settingsOpen && !dashboardOpen && !island.classList.contains('office-mode') &&
  $('back-settings').classList.contains('hidden') && !$('panel-'+page).inert;
}
island.addEventListener('mousedown',e=>{if(e.button===0&&samePrimaryCard(e))e.preventDefault();},true);
island.addEventListener('click',e=>{if(samePrimaryCard(e)){e.preventDefault();e.stopPropagation();}},true);
function primaryButtons(){
 const nav=document.querySelector('.office-shortcuts');
 return Array.from(nav?nav.querySelectorAll('[data-primary-page]'):document.querySelectorAll('.tabs [data-page]'));
}
function pagingTarget(direction,buttons=primaryButtons()){
 if(!buttons.length)return null;
 const index=buttons.findIndex(b=>(b.dataset.primaryPage||b.dataset.page)===page);
 if(index===0&&buttons.length===1)return null;
 const next=index<0?(direction>0?0:buttons.length-1):(index+direction+buttons.length)%buttons.length;
 return buttons[next];
}
function syncPagingLabels(){
 const buttons=primaryButtons();
 for(const [id,direction,label] of [['previous',-1,'上一张'],['next',1,'下一张']]){
  const edge=$(id),name=pagingTarget(direction,buttons)?.getAttribute('aria-label');
  edge.disabled=!pagingTarget(direction,buttons);
  const text=name?label+' · '+name:buttons.length?'当前为唯一常用卡片':'暂无常用卡片';
  edge.setAttribute('aria-label',text);
  if(tooltipTarget===edge&&tooltip?.classList.contains('visible'))tooltip.textContent=text;
 }
}
window.addEventListener('island-shortcuts-changed',syncPagingLabels);
function navigate(direction){
 const target=pagingTarget(direction);if(!target)return;
 pageTurnDirection=direction;
 try{target.click();}finally{pageTurnDirection=0;}
}
let lastHeaderMinute='',salaryMonthKey='',salaryBasis;
const currencyFormat=new Intl.NumberFormat(uiLocale(),{minimumFractionDigits:2,maximumFractionDigits:2});
function update(visibleOnly=false) {
  const quiet=petFocusQuiet();
  if(previousPetQuiet!==quiet){previousPetQuiet=quiet;syncPetTraits();}
  renderFace();
  const now=new Date(), time=now.getTime();
  const cardVisible=opened&&!settingsOpen&&!dashboardOpen;
  if ((!visibleOnly || cardVisible) && page==='usage' && !dashboardOpen) renderUsage();
  if (!visibleOnly || (cardVisible && page==='work')) renderWorkCountdown(time);
  if ((!visibleOnly || cardVisible) && page==='ledger') {
    if(ledgerRenderedDay!==beijingDate(time))renderLedger(time);else renderMonthlySummary(time);
  }
  island.classList.toggle('clock-muted',state.settings.petClock===false);
  const minute=[Math.floor(time/60000),now.getTimezoneOffset(),regionLocale(),state.settings.timeFormat].join('/');
  if(minute!==lastHeaderMinute){
    lastHeaderMinute=minute;
    const formatter=new Intl.DateTimeFormat(regionLocale(),{hour:'numeric',minute:'2-digit',...timeOptions(state.settings.timeFormat)});
    const clock=formatter.format(now),compact=$('compact-clock');
    compact.setAttribute('datetime',now.toISOString());
    compact.setAttribute('aria-label',clock);
    compact.replaceChildren(...formatter.formatToParts(now).map(part=>{
     const node=document.createElement('span');node.className='clock-'+part.type;
     node.setAttribute('aria-hidden','true');node.textContent=part.value;return node;
    }));
    $('expand').setAttribute('aria-describedby','compact-clock compact-status pet-owner-status');
    $('header-clock').replaceChildren(document.createTextNode(now.toLocaleDateString(regionLocale(),{month:'short',day:'numeric',weekday:'short'})+' '),Object.assign(document.createElement('b'),{textContent:clock}));
  }
  const remaining=remainingSeconds(state,time);
  const status=state.focus.running?formatTime(remaining):state.water.enabled?uiText('饮水提醒开'):uiText('准备专注');
  if($('compact-status').textContent!==status)$('compact-status').replaceChildren(Object.assign(document.createElement('span'),{className:'status-dot'}),document.createTextNode(status));
  $('island').classList.toggle('running',state.focus.running);
  if (!visibleOnly || (cardVisible && page==='focus')) renderFocusControls(remaining);
  if (!visibleOnly || (cardVisible && page==='water')) renderWaterControls();
}
function renderFocusControls(remaining) {
  $('timer-value').textContent = formatTime(remaining);
  const up=isCountUp(state), caption=$('timer-caption');
  const active=Boolean(state.activeFocus);
  caption.disabled=state.focus.mode==='rest';
  if(active||caption.disabled)caption.removeAttribute('aria-haspopup');else caption.setAttribute('aria-haspopup','true');
  caption.title=active?uiText('结束本轮并保存实际专注用时'):uiText('选择计时方式与时长');
  caption.textContent=active?(state.focus.running?uiText('结束并记录 ■'):uiText('已暂停 · 结束本轮')):
    state.focus.mode==='rest'?(state.focus.running?uiText('正在休息'):uiText('休息时间')):
    up?(remaining>0?uiText('已记录 · 正计时 ⌄'):uiText('正计时 ⌄')):remaining===0?uiText('本轮已完成'):uiText('倒计时 ⌄');
  $('session-count').textContent = uiText("{0} 次", state.focus.sessions);
  const pause=state.activeFocus?.pauses?.at(-1), choices=$('focus-pause-options');
  choices.hidden=state.activeFocus?.status!=='paused'||pause?.endedAt!==null;
  if(!choices.hidden)for(const b of choices.children)b.setAttribute('aria-pressed',String((b.dataset.pauseReason||b.textContent)===pause.reason));
  $('focus-task').disabled = Boolean(state.activeFocus);
  $('focus-task').title = state.activeFocus ? uiText('本轮关联已锁定；重置结束本轮后可换任务') : uiText('选择要关联的本地待办');
  const linked=state.activeFocus?.planSlot;
  $('open-focus-tasks').disabled=Boolean(state.activeFocus&&!linked);
  $('open-focus-tasks').title=linked?uiText('查看本轮关联的日程时段'):$('focus-task').title;
  $('open-focus-tasks').setAttribute('aria-label',linked?uiText('查看关联时段 · ')+state.activeFocus.taskTitle:uiText('选择专注任务'));
  $('focus-task-label').textContent=state.activeFocus?.taskTitle || state.todos.find(t=>t.id===state.focusTaskId)?.text || uiText('自由专注');
  const back=state.focus.returnTo,earlier=back&&state.focusRecords.find(r=>r.id===back.recordId);
  $('focus-return').hidden=!earlier;
  if(earlier){$('focus-return').textContent=uiText('接回 ')+(earlier.taskTitle||uiText('自由专注'));$('focus-return').title=$('focus-return').textContent+' · '+durationText(earlier.elapsedMs);}
  $('focus-finish-task').hidden=!finishedFocusTask();
  $('focus-review-last').hidden=!completedPlanRecord();
  if (!$('focus-history').classList.contains('hidden')) renderFocusRecords();
  const fraction=up ? (remaining%60)/60 : Math.min(1,remaining/Math.max(1,state.activeFocus ? state.activeFocus.plannedMs/1000 : state.settings[state.focus.mode]*60));
  $('focus-ring').style.strokeDashoffset=String(370.71*(1-fraction));
  document.querySelectorAll('[data-mode]').forEach(b => {
    const selected = b.dataset.mode === state.focus.mode, label = b.dataset.mode === 'focus' ? '专注' : '休息';
    const action = !selected ? '切换至' : state.focus.running ? '暂停' : up ? (state.activeFocus?'继续':'开始') : remaining === 0 ? '重新开始' : state.focus.remainingMs < state.settings[state.focus.mode]*60000 ? '继续' : '开始';
    b.classList.toggle('active',selected); b.setAttribute('aria-pressed',String(selected));
    b.setAttribute('aria-label',action+label); b.title=action+label;
    const icon=b.querySelector('.mode-action-icon'), name=selected ? (state.focus.running ? 'pause' : 'play') : '';
    if(icon.dataset.icon!==name){icon.replaceChildren(...(name?[uiIcon(name)]:[]));icon.dataset.icon=name;}
  });
}
function renderWaterControls() {
  const ratio = Math.min(1, state.water.amount / state.settings.goal);
  const ounces=state.settings.waterUnit==='oz';
  const volume=ml=>(ounces?volumeNumber(ml,'oz'):ml/1000).toLocaleString(regionLocale(),{minimumFractionDigits:2,maximumFractionDigits:2});
  $('water-display-unit').textContent=$('water-goal-unit').textContent=ounces?'US fl oz':'L';
  $('water-liters').textContent=volume(state.water.amount);
  $('water-goal').textContent = volume(state.settings.goal);
  const nextRatio=Math.min(1,(state.water.amount+state.settings.cup)/state.settings.goal);
  $('add-water').style.setProperty('--water-rest',(100*(1-ratio))+'%');
  $('add-water').style.setProperty('--water-next',(100*(1-nextRatio))+'%');
  if(!$('water-history').hidden)renderWaterHistory();
  $('cup-label').textContent = uiText('每杯 {0}',waterAmount(state.settings.cup));
  $('water-enabled').checked = state.water.enabled;
  $('water-reminder-line').hidden = !state.water.enabled && ratio < 1;
  $('water-delay').hidden=!state.water.enabled||state.water.nextAt===null||ratio>=1;
  $('water-next').textContent = ratio >= 1 ? uiText('今日目标已完成') : state.water.enabled ? (state.water.nextAt===null?uiText('等待工作排班'):uiText("下次提醒 {0}{1}", state.water.workOnly&&beijingDate(state.water.nextAt)!==beijingDate(Date.now())?beijingDate(state.water.nextAt).slice(5)+' ':'', new Date(state.water.nextAt).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat),...(state.water.workOnly?{timeZone:'Asia/Shanghai'}:{})}))) : uiText('提醒已关闭');
  $('water-enabled').title=uiText("每 {0} 分钟提醒", state.settings.interval);
}
function waterAmount(ml) {
  const unit=state.settings.waterUnit;
  return volumeNumber(ml,unit).toLocaleString(regionLocale(),{useGrouping:false})+' '+(unit==='oz'?'US fl oz':'ml');
}
function localDate(key,options={year:'numeric',month:'short',day:'numeric'}) {
  return new Date(key+'T12:00:00').toLocaleDateString(regionLocale(),options);
}
function durationText(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds >= 60 ? uiText("{0}分{1}", Math.floor(seconds / 60), seconds % 60 ? uiText('{0}秒', seconds%60) : '') : uiText("{0}秒", seconds);
}
function displayDueTime(time){
  if(!time) return '';
  return new Date('2000-01-01T'+time).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)});
}
function dateCaption(key, empty='安排日期') {
  if(!key)return empty;
  if(key===dateKey())return uiText('今天');
  const d=new Date();d.setDate(d.getDate()+1);if(key===dateKey(d))return uiText('明天');
  return localDate(key,{month:'short',day:'numeric'});
}
function uiIcon(kind) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  svg.innerHTML=kind==='play'?'<path d="m9 5 9 7-9 7Z"/>':kind==='pause'?'<path d="M6 5h4v14H6ZM14 5h4v14h-4Z"/>':kind==='check'?'<path d="m5 12 4 4L19 6"/>':kind==='clock'?'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>':'<path d="M6 8h12M10 5h4M8 8l1 12h6l1-12"/>';
  return svg;
}
function revealSubview(el) {
  if (opened) reactCharacter('page');
  dismissTooltip();
  const previous = subviewAnimations.get(el);
  if (previous) { previous.onfinish = null; previous.cancel(); subviewAnimations.delete(el); }
  el.classList.remove('hidden');
  if (!el.animate || reducedMotion()) return;
  const animation = el.animate([{opacity:0,transform:'translateY(14px)'},{opacity:1,transform:'translateY(0)'}], {duration:300,delay:el.id==='today-dashboard'?110:0,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
  subviewAnimations.set(el, animation);
  animation.onfinish = () => { animation.cancel(); if (subviewAnimations.get(el) === animation) subviewAnimations.delete(el); };
}
function syncSubviewHeader() {
  if(dashboardOpen)return;
  if(settingsOpen)return;
  const finance=document.querySelector('.panel:not(.hidden) .finance-editor:not(.hidden)');
  let title=finance?({'work-options':'工作设置','salary-form':'底薪设置','schedule-form':'单日作息','savings-detail':'今日收支','ledger-form':'记一笔','day-preview':'预览排班','reconcile-form':'工资到账核对','monthly-detail':'当月收支','backup-panel':'账本备份'})[finance.id]||'':'';
  if(page==='todos' && todoView==='daily')title=historyOpen==='ignored'?'已忽略建议':historyOpen?'从历史添加':'周期任务';
  if(page==='focus'&&!$('focus-config').classList.contains('hidden'))title='计时方式';
  else if(page==='focus'&&focusPickerOpen)title='关联任务';
  else if(page==='focus'&&!$('focus-history').classList.contains('hidden'))title='专注记录';
  else if(page==='calendar'&&calendarAgendaOpen)title='当日待办';
  else if(page==='todos'&&todoEditorOpen)title=todoView==='daily'?(editingTemplateId?'编辑周期任务':'添加周期任务'):'添加待办';
  const fromShelf=page==='music'&&!!shelfPlaybackOrigin;
  $('back-settings').classList.toggle('hidden',!title&&!fromShelf);
  if(fromShelf){$('back-settings').title=uiText('返回临时文件夹');$('back-settings').setAttribute('aria-label',uiText('返回临时文件夹'));}
  if(title)$('panel-title').textContent=uiText(title);
  else {const [base,accent]=cardTitleParts(page);$('panel-title').replaceChildren(document.createTextNode(base),Object.assign(document.createElement('span'),{className:'accent',textContent:accent}));}
}
function setFocusInert(value){$('timer-dial').inert=value;document.querySelector('.focus-visual').inert=value;document.querySelector('.focus-content').inert=value;}
function closeFocusRecords(){ $('focus-export-menu').open=false;$('focus-history').classList.add('hidden');setFocusInert(false);syncSubviewHeader(); }
function closeFocusPicker(){focusPickerOpen=false;$('focus-task-picker').classList.add('hidden');setFocusInert(false);syncSubviewHeader();}
function renderFocusTasks() {
  const selected = state.focusTaskId || '';
  const options = [Object.assign(document.createElement('option'), {value:'', textContent:uiText('不关联任务')})];
  for (const todo of state.todos.filter((t,i)=>i<100||t.id===selected)) options.push(Object.assign(document.createElement('option'), {value:todo.id, textContent:`${todo.done ? '✓ ' : ''}${todo.text}`}));
  if (selected && !state.todos.some(t => t.id === selected)) options.push(Object.assign(document.createElement('option'), {value:selected, textContent:state.activeFocus?.taskTitle || uiText('原任务已删除')}));
  $('focus-task').replaceChildren(...options); $('focus-task').value = selected; $('focus-task').disabled = Boolean(state.activeFocus);
  if(focusPickerOpen)renderFocusTaskOptions();
}
function renderFocusTaskOptions(){
  const now=new Date(),minute=now.getHours()*60+now.getMinutes();
  const normalize=text=>text.normalize('NFKC').trim().toLowerCase();
  const term=normalize($('focus-task-search').value),projects=new Map(state.projects.map(p=>[p.id,p.name]));
  const active=currentPlanBlocks(state,dateKey(now),minute),scheduled=new Set(active.map(b=>b.taskId));
  const matches=(title,projectId)=>normalize(title).includes(term)||normalize(projects.get(projectId)||'').includes(term);
  const toggle=$('focus-show-completed'),showDone=toggle.getAttribute('aria-pressed')==='true';
  const pending=[],completed=[];
  for(const task of state.todos){
   if(scheduled.has(task.id)||!matches(task.text,task.projectId))continue;
   const note=[projects.get(task.projectId),task.done?'已完成':task.dueDate?dateCaption(task.dueDate):''].filter(Boolean).join(' · ');
   (task.done?completed:pending).push({id:task.id,text:task.text,note});
  }
  toggle.hidden=!completed.some(t=>t.id!==state.focusTaskId);
  const choices=[
    ...active.filter(b=>matches(b.title,b.projectId)).map(b=>({id:b.taskId,blockId:b.id,text:b.title,note:'当前计划 · '+slotTime(b.start*60)+'–'+slotTime(b.end*60)})),
    {id:null,text:'自由专注',note:''},...pending,...completed.filter(t=>showDone||t.id===state.focusTaskId)
  ];
  const paged=taskPager.page(choices,'focus|'+term+'|'+showDone,50,renderFocusTaskOptions);
  $('focus-task-options').replaceChildren(...paged.items.map(t=>{
    const button=document.createElement('button');button.className='task-option'+(t.id===state.focusTaskId?' selected':'');button.setAttribute('role','option');button.setAttribute('aria-selected',String(t.id===state.focusTaskId));
    const copy=document.createElement('span');copy.className='option-copy';copy.append(Object.assign(document.createElement('strong'),{textContent:t.text,title:t.text}),Object.assign(document.createElement('small'),{textContent:t.note}));button.append(copy,uiIcon('check'));
    button.addEventListener('click',()=>{const result=assignFocusTask(state,t.id,Date.now(),{blockId:t.blockId});if(!result.ok){toast(result.error);return;}save();renderFocusTasks();closeFocusPicker();update();$('open-focus-tasks').focus();});return button;
  }));if(paged.controls)$('focus-task-options').append(paged.controls);
}
$('focus-task-search').oninput=renderFocusTaskOptions;
$('focus-show-completed').onclick=()=>{
 const button=$('focus-show-completed');
 button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
 renderFocusTaskOptions();
};
function openTodoEditor(dueDate=dateKey(), template=null, candidate=null) {
  const daily = todoView === 'daily';
  editingTemplateId = template?.id ?? null;
  historyDraft=candidate||false;
  ruleDraft={...(candidate?.rule||template?.rule||{unit:'day'})};
  if(daily){
    $('repeat-preview-date').value=dateKey();renderRepeatRule();
    $('repeat-options').open=Boolean(ruleDraft.endDate||ruleDraft.interval===2);
    const info=$('repeat-evidence');
    info.textContent=candidate?candidate.projectName+uiText(' · 最近完成 ')+candidate.latest+' · '+candidate.evidence:'';
    info.classList.toggle('hidden',!candidate);
  }
  $('panel-todos').classList.toggle('repeat-edit',daily);
  $('repeat-settings').classList.toggle('hidden',!daily);
  todoEditorOpen = true;
  $('daily-open-calendar').disabled=true;
  $('todo-input').value = candidate?.text ?? template?.text ?? '';
  $('repeat-estimate').value=template?.estimateMinutes??'';
  $('todo-due-date').value = dueDate;
  $('todo-date-label').textContent = dateCaption(dueDate);
  $('todo-due-date').closest('label').classList.toggle('hidden', daily);
  $('todo-editor').querySelector('.editor-top span').textContent = daily ? uiText('周期任务') : uiText('下一件小事');
  const submit = $('todo-form').querySelector('[type=submit]');
  submit.textContent = template ? uiText('保存') : uiText('添加 ＋');
  submit.setAttribute('aria-label', template ? uiText('保存每日任务') : daily ? uiText('添加周期任务') : uiText('添加待办事项'));
  revealSubview($('todo-editor'));
  $('todo-list').inert=true;
  $('todo-empty').classList.add('hidden');
  syncSubviewHeader();
  $('todo-input').focus();
}
function closeTodoEditor(){
  $('panel-todos').classList.remove('repeat-edit');$('repeat-settings').classList.add('hidden');historyDraft=false;
  const origin = todoEditorOrigin, templateId = editingTemplateId;
  todoEditorOrigin = null;
  todoEditorOpen=false;
  editingTemplateId=null;
  $('todo-editor').classList.add('hidden');
  $('todo-list').inert=false;
  if (origin?.page==='todos') {
    todoView=origin.view;
    const visible=todoView==='all'?state.todos:state.todos.filter(task=>!task.done && !activeWait(task) && task.dueDate===dateKey());
    const index=visible.findIndex(task=>task.id===origin.taskId);
    if(index>=0)taskPager.at('todos|'+todoView,index,50);
    renderTodos();syncSubviewHeader();
    restoreTaskListPosition($('todo-list'),origin,$('todo-view-'+todoView));
  } else if(origin?.page==='calendar') {
    calendarSelected = origin.date;
    calendarView = new Date(origin.date.getFullYear(),origin.date.getMonth(),1);
    calendarAgendaOpen = origin.detail;
    showPage('calendar',{keepTaskRoute:true});
    restoreTaskListPosition($('calendar-task-list'),origin,origin.detail ? $('calendar-add-todo') : $('calendar-grid').querySelector('.selected'));
  } else {
    renderTodos();
    syncSubviewHeader();
    const edit = templateId && $('todo-list').querySelector('[data-template-id="'+templateId+'"] .daily-template-title');
    (edit || (historyOpen ? $('todo-list').querySelector('button') || $('back-settings') : $('add-todo-prompt'))).focus();
  }
}
function restoreTaskListPosition(list,origin,fallback){
  const row=Array.from(list.children).find(item=>item.dataset.todoId===origin.taskId);
  const control=row?.querySelector('.daily-origin') || row?.querySelector('input[type=checkbox]');
  list.scrollTop=origin.scrollTop;
  (control || fallback)?.focus({preventScroll:true});
  if(control){
    const visible=list.getBoundingClientRect(),bounds=control.getBoundingClientRect();
    if(bounds.top<visible.top || bounds.bottom>visible.bottom)control.scrollIntoView?.({block:'nearest'});
  }
}
function toggleIgnored(candidate,restore){
  const prior=state.ignoredRecurringSuggestions||[],key=suggestionKey(candidate.text,candidate.projectId);
  const other=prior.filter(c=>suggestionKey(c.text,c.projectId)!==key);
  state.ignoredRecurringSuggestions=restore?other:[...other,{text:candidate.text,projectId:candidate.projectId||''}];
  if(!save()){state.ignoredRecurringSuggestions=prior;return;}
  if(restore&&!other.length)historyOpen=true;
  renderTodos();syncSubviewHeader();
  ($('todo-list').querySelector('button')||($('repeat-ignored').classList.contains('hidden')?$('back-settings'):$('repeat-ignored'))).focus({preventScroll:true});
}
function historyRow(candidate){
  const wrap=document.createElement('div');wrap.className='repeat-history-row';
  const row=document.createElement('button');row.className='repeat-candidate';
  const name=document.createElement('span');name.textContent=candidate.text;
  const meta=document.createElement('small');meta.textContent=candidate.projectName+(candidate.days?' · '+candidate.days+uiText(' 天'):'');
  row.append(name,meta);row.title=candidate.text+' · '+meta.textContent;
  const restore=historyOpen==='ignored';
  row.onclick=()=>restore?toggleIgnored(candidate,true):openTodoEditor(dateKey(),null,candidate);
  const toggle=document.createElement('button');toggle.className='repeat-hide';
  toggle.title=(restore?uiText('恢复建议'):uiText('忽略建议'))+' · '+candidate.text+' · '+candidate.projectName;toggle.setAttribute('aria-label',toggle.title);
  toggle.textContent=restore?'↶':'−';toggle.onclick=()=>toggleIgnored(candidate,restore);wrap.append(row,toggle);return wrap;
}
function updateRepeatPreview(){
  const day=$('repeat-preview-date').value||dateKey(),result=recurrencePreview(ruleDraft,state.finance,day);
  $('repeat-preview-days').textContent=result.dates.length?result.dates.join(' · '):uiText('预览范围内暂无生成日期');
  const note=$('repeat-coverage');note.hidden=!result.uncovered;note.textContent=result.uncovered?result.uncovered+uiText(' 起缺少节假日数据，按个人周排班推算，单日调整优先。'):'';
}

function renderRepeatRule() {
  updateRepeatPreview();
  for(const b of document.querySelectorAll('#repeat-settings [data-unit]'))b.setAttribute('aria-pressed',String(b.dataset.unit===ruleDraft.unit));
  const weekly=ruleDraft.unit==='week',days=weekly?ruleWeekdays(ruleDraft):[];
  $('repeat-weekdays').classList.toggle('hidden',!weekly);
  for(const b of $('repeat-weekdays').children)b.setAttribute('aria-pressed',String(days.includes(+b.dataset.day)));
  $('repeat-biweekly-row').classList.toggle('hidden',!weekly);
  $('repeat-biweekly').checked=weekly&&ruleDraft.interval===2;
  $('repeat-anchor-row').classList.toggle('hidden',!$('repeat-biweekly').checked);
  $('repeat-anchor').value=ruleDraft.anchor||'';
  $('repeat-end').value=ruleDraft.endDate||'';
  $('repeat-month').classList.toggle('hidden',ruleDraft.unit!=='month');
  if(ruleDraft.unit==='month')$('repeat-month-day').value=String(ruleDraft.on);
}
for (const day of [1,2,3,4,5,6,0]){
  const b=document.createElement('button');b.type='button';b.dataset.day=day;b.textContent=uiText('日一二三四五六'[day]);b.setAttribute('aria-label',uiText('周'+'日一二三四五六'[day]));
  b.onclick=()=>{
    const days=ruleWeekdays(ruleDraft),next=days.includes(day)?days.filter(d=>d!==day):[...days,day];
    ruleDraft.on=next.length===1?next[0]:next.sort((a,b)=>(a+6)%7-(b+6)%7);
    renderRepeatRule();
  };$('repeat-weekdays').append(b);
}
for (const b of document.querySelectorAll('#repeat-settings [data-unit]'))b.onclick=()=>{
  if(ruleDraft.unit===b.dataset.unit)return;
  const {endDate}=ruleDraft,unit=b.dataset.unit;
  ruleDraft={unit,...(endDate?{endDate}:{} )};
  if(unit==='week')ruleDraft.on=new Date().getDay();
  if(unit==='month')ruleDraft.on=new Date().getDate();
  renderRepeatRule();
};
$('repeat-biweekly').onchange=()=>{
  if($('repeat-biweekly').checked){ruleDraft.interval=2;ruleDraft.anchor=dateKey();}
  else{delete ruleDraft.interval;delete ruleDraft.anchor;}
  renderRepeatRule();
};
$('repeat-anchor').oninput=e=>{ruleDraft.anchor=e.target.value;updateRepeatPreview();};
$('repeat-end').oninput=e=>{if(e.target.value)ruleDraft.endDate=e.target.value;else delete ruleDraft.endDate;updateRepeatPreview();};

$('repeat-month-day').oninput=()=>{ruleDraft.on=$('repeat-month-day').valueAsNumber;updateRepeatPreview();};
$('repeat-preview-date').oninput=updateRepeatPreview;
$('repeat-ignored').onclick=()=>{historyOpen=historyOpen==='ignored'?true:'ignored';renderTodos();syncSubviewHeader();};
$('repeat-history').onclick=()=>{historyOpen=true;renderTodos();syncSubviewHeader();$('todo-list').querySelector('button')?.focus();};
function dailyTemplateRow(template, occurrence, today, archived) {
  const row = document.createElement('div');
  row.className = 'todo-row daily-template-row';
  row.dataset.templateId = template.id;
  const scheduled = occurrence && (occurrence.dueDate === today || template.adopted?.date === today && occurrence.done && !occurrence.dueDate);
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.checked = !!occurrence?.done || archived;
  check.disabled = !scheduled;
  check.className = 'daily-check';
  check.setAttribute('aria-label',uiText('完成今日任务：') + template.text);
  check.onchange = () => {
    changeCompletion(occurrence, check.checked);
    if (inputModality === 'keyboard') $('todo-list').querySelector('[data-template-id="'+template.id+'"] input')?.focus();
  };
  const edit = document.createElement('button');
  edit.className = 'daily-template-title';
  if (archived || (scheduled && occurrence.done)) row.classList.add('daily-complete');
  edit.textContent = template.text;
  edit.setAttribute('aria-label', uiText('编辑周期任务：') + template.text);
  edit.title = uiText('编辑周期任务');
  edit.onclick = () => openTodoEditor(dateKey(), template);
  const remove = document.createElement('button');
  remove.className = 'delete-todo';
  remove.setAttribute('aria-label', uiText('移除每日任务：') + template.text);
  remove.title = uiText('停止每日生成，保留已有待办');
  remove.append(uiIcon('trash'));
  remove.onclick = () => {
    state.dailyTemplates = state.dailyTemplates.filter(t => t.id !== template.id);
    save(); renderTodos(); $('add-todo-prompt').focus();
  };
  const checkCell = document.createElement('label');
  checkCell.className = 'todo-body daily-check-cell';
  checkCell.append(check);
  row.append(checkCell, edit);
  edit.title=uiText('编辑 · ')+ruleLabel(template.rule);
  const cycle=document.createElement('small');cycle.className='muted repeat-caption';cycle.textContent=[template.projectId&&(state.projects.find(p=>p.id===template.projectId)?.name||'原项目已移除'),ruleLabel(template.rule)].filter(Boolean).join(' · ');cycle.title=cycle.textContent;row.append(cycle);
  if (!scheduled) {
    const status = document.createElement('small');
    status.className = 'muted daily-status';
    status.textContent = occurrence ? dateCaption(occurrence.dueDate,'未安排') : archived ? uiText('已归档') : template.lastDate === today ? uiText('已移除') : recurrenceDue(template,state.finance,today)?uiText('待生成'):uiText('休');
    row.append(status);
  }
  row.append(remove);
  return row;
}
function startTodoFocus(todo,blockId) {
  processTick();
  const previous=JSON.parse(JSON.stringify(state));
  const result=assignFocusTask(state,todo.id,Date.now(),{blockId});
  if (!result.ok) { toast(result.error, 5500); return; }
  if (state.focus.mode !== 'focus') selectMode(state, 'focus');
  if (!state.focus.running) toggleTimer(state);
  if(!save()){state=previous;update();return;}
  renderFocusTasks(); closeFocusPicker();closeFocusRecords();showPage('focus');document.querySelector('[data-mode=focus]').focus();return true;
}
function changeCompletion(todo, done) {
  const result = setTodoDone(state, todo.id, done);
  if (!result.ok) { toast(result.error); renderTodos(); return; }
  const saved = save();
  renderTodos();
  if (saved && done && !pendingAlarms.size && !reducedMotion()) flashFace('smile', 680);
}
function todoRow(todo, compact = false) {
  const row=document.createElement('div');row.className='todo-row linked-todo-row'+(todo.done?' done':'');row.dataset.todoId=todo.id;
  const body=document.createElement('div');body.className='todo-body';const label=document.createElement('label');
  const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=todo.done;checkbox.setAttribute('aria-label',uiText("完成待办：{0}", todo.text));
  checkbox.addEventListener('change',()=>{changeCompletion(todo,checkbox.checked);if(inputModality==='keyboard'){const list=page==='calendar'?$('calendar-task-list'):$('todo-list');([...list.children].find(r=>r.dataset.todoId===todo.id)?.querySelector('input[type=checkbox]') || $('todo-view-today')).focus();}if(state.activeFocus?.taskId===todo.id)toast(uiText('任务状态已更新；本轮计时保持不变。'));});
  label.append(checkbox,Object.assign(document.createElement('span'),{className:'todo-title',textContent:todo.text,title:todo.text}));
  const meta=document.createElement('div');meta.className='todo-meta';
  if(todo.sourceImageId&&todo.attachments?.length){
   const original=document.createElement('button');original.type='button';original.textContent=uiText('原图');original.title=uiText('查看任务来源截图');
   original.onclick=()=>window.dispatchEvent(new CustomEvent('island-task-source',{detail:todo.id}));meta.append(original);
  }
  const linkedTemplate=state.dailyTemplates.find(t=>t.id===todo.templateId || t.adopted?.id===todo.id);
  if (todo.templateId || linkedTemplate) {
    const badge = document.createElement(linkedTemplate ? 'button' : 'span');
    badge.textContent = linkedTemplate ? ruleLabel(linkedTemplate.rule) : uiText('周期');
    badge.title = uiText('生成日期 ')+(todo.occurrenceDate || linkedTemplate?.adopted?.date);
    if (linkedTemplate) {
      badge.type='button';badge.className='daily-origin';
      badge.title=uiText('编辑周期模板');
      badge.setAttribute('aria-label',uiText('编辑周期模板：')+todo.text);
      badge.onclick=()=>{
        if(compact){editFromCalendar(todo);return;}
        rememberTodoList();
        todoEditorOrigin={page:'todos',view:todoView,taskId:todo.id,scrollTop:$('todo-list').scrollTop};
        todoView='daily';historyOpen=false;renderTodos();openTodoEditor(dateKey(),linkedTemplate);
      };
    }
    meta.append(badge);
  }
  if(!compact){
    const menu=document.createElement('details');menu.className='task-date-menu';
    const caption=document.createElement('summary');caption.textContent=dateCaption(todo.dueDate,'未安排');caption.setAttribute('aria-label',uiText('更改日期：')+todo.text);
    const date=document.createElement('input');date.type='date';date.value=todo.dueDate||'';date.setAttribute('aria-label',uiText('日期：')+todo.text);
    const later=document.createElement('button');later.type='button';later.textContent=uiText('下个工作日');
    const apply=value=>{
      const result=updateTaskDate(state,todo.id,value);
      if(!result.ok){toast(result.error);return;}
      save();renderTodos();
      ([...$('todo-list').children].find(r=>r.dataset.todoId===todo.id)?.querySelector('.task-date-menu summary')||$('todo-view-today')).focus();
    };
    date.onchange=()=>apply(date.value||null);
    later.onclick=()=>{
      const today=dateKey(),next=nextWorkDate(state.finance,todo.dueDate>today?todo.dueDate:today);
      if(next)apply(next);else toast(uiText('暂无后续工作日，请手动选择日期'));
    };
    const follow=document.createElement('button');follow.type='button';follow.textContent=todo.done?uiText('复用字段'):activeWait(todo)?uiText('待跟进'):uiText('等待答复');
    follow.onclick=()=>{menu.open=false;window.dispatchEvent(new CustomEvent(todo.done?'island-meeting-reuse':'island-meeting-inbox',{detail:{kind:'wait',id:todo.id}}));};
    const actions=document.createElement('div');actions.append(date,later,follow);const show=document.createElement('button');show.type='button';show.className='meeting-show-task';show.textContent=uiText('本次递给桌宠展示');show.onclick=()=>{menu.open=false;meetingDesk?.revealTask(todo.id);};actions.append(show);menu.append(caption,actions);meta.append(menu);
  }
  const ordered=(todo.timeBlocks||[]).slice().sort((a,b)=>a.date.localeCompare(b.date)||a.start-b.start);
  const today=dateKey(), upcoming=ordered.find(b=>b.date>=today)||ordered.at(-1);
  const agendaDay=compact?dateKey(calendarSelected):upcoming?.date||todo.dueDate||today;
  const blocks=ordered.filter(b=>b.date===agendaDay);
  if(blocks.length||!todo.done){
    const schedule=document.createElement('button');schedule.className='task-schedule-link';
    schedule.title=(blocks.length?uiText('查看时段'):uiText('安排时段'))+' · '+todo.text;schedule.setAttribute('aria-label',schedule.title);
    if(blocks.length){
      const range=slotTime(blocks[0].start*60)+'–'+slotTime(blocks[0].end*60);
      schedule.textContent=(compact?range:slotTime(blocks[0].start*60))+(blocks.length>1?' +'+(blocks.length-1):'');
      schedule.title=agendaDay+' · '+blocks.map(b=>slotTime(b.start*60)+'–'+slotTime(b.end*60)).join('、');
    }
    else schedule.append(uiIcon('clock'));
    schedule.onclick=()=>window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:agendaDay,taskId:todo.id}}));
    meta.append(schedule);
  }
  const stats=taskFocusSummary(state,todo.id);const count=document.createElement('span');count.className='task-focus-total';count.textContent=stats.elapsedMs?uiText("{0} · {1}次", durationText(stats.elapsedMs), stats.completedCount):uiText('尚未专注');if(todo.estimateMinutes)count.textContent=uiText('预计 ')+todo.estimateMinutes+uiText(' 分 · 实际 ')+durationText(stats.elapsedMs);
  if(todo.dueTime){const deadline=document.createElement('span');deadline.className='task-focus-total';deadline.textContent=todo.dueTime+uiText(' 截止');meta.append(deadline);}
  count.title=uiText('累计专注用时（含中断，不含暂停）');if(!compact || stats.elapsedMs || todo.estimateMinutes)meta.append(count);
  body.append(label);if(meta.childElementCount)body.append(meta);
  if(compact && !stats.elapsedMs)body.classList.add('compact-agenda-task');
  const focus=document.createElement('button');focus.className='task-focus-button';focus.setAttribute('aria-label',uiText("专注任务：{0}", todo.text));focus.title=uiText('开始专注');focus.append(uiIcon('play'));const inserting=!todo.done&&state.activeFocus&&state.activeFocus.taskId!==todo.id&&!state.focus.returnTo;
  if(inserting){focus.title=uiText('现在处理，暂存原专注');focus.setAttribute('aria-label',uiText('插单处理：')+todo.text);}
  focus.onclick=()=>{if(!inserting){startTodoFocus(todo);return;}
    const previous=JSON.parse(JSON.stringify(state)),r=beginInsertedTask(state,todo.id);
    if(!r.ok){toast(r.error);return;}if(!save()){state=previous;return;}renderTodos();showPage('focus');
  };row.append(body,focus);
  if(!compact){const remove=document.createElement('button');remove.className='delete-todo';remove.setAttribute('aria-label',uiText("删除待办：{0}", todo.text));remove.title=uiText('删除');remove.append(uiIcon('trash'));remove.addEventListener('click',()=>{window.islandCore.action('delete',{id:todo.id});});row.append(remove);}
  return row;
}
function renderTodos() {
  const today=dateKey();
  const dueFollow=state.todos.filter(t=>!t.done&&activeWait(t)?.review<=today).length;
  const inbox=$('todo-inbox-open');inbox.classList.toggle('has-followup',dueFollow>0);inbox.title=dueFollow?uiText('待复查 ')+dueFollow+uiText(' 项'):uiText('收件箱与待跟进');inbox.setAttribute('aria-label',inbox.title);
  const daily = todoView === 'daily';
  inbox.hidden=daily;
  const browsingHistory = daily && historyOpen;
  $('panel-todos').classList.toggle('recurring-mode',daily);
  $('add-todo-prompt').setAttribute('aria-label', daily?uiText('新增周期任务'):uiText('新增待办'));
  $('repeat-history').classList.toggle('hidden',!daily||browsingHistory);
  $('add-todo-prompt').classList.toggle('hidden',browsingHistory);
  const ignored=state.ignoredRecurringSuggestions||[],managing=historyOpen==='ignored';
  $('repeat-ignored').classList.toggle('hidden',!browsingHistory||(!ignored.length&&!managing));
  $('repeat-ignored').textContent=managing?uiText('返回建议'):uiText('已忽略 ')+ignored.length;
  const visible = browsingHistory ? (managing?ignored.map(r=>({...r,projectName:r.projectId?(state.projects.find(p=>p.id===r.projectId)?.name||'原项目已移除'):'日常 / 项目未记录'})):historySuggestions(state)) : daily ? state.dailyTemplates : todoView === 'today' ? state.todos.filter(t => t.dueDate === today && !t.done && !activeWait(t)) : state.todos;
  const done = state.todos.filter(t => t.done).length;
  const occurrences = new Map();
  const archivedIds = new Set();
  const adopted=new Map(daily?state.dailyTemplates.filter(t=>t.adopted?.date===today).map(t=>[t.adopted.id,t.id]):[]);
  if (daily) for (const task of state.todos) {
    if(adopted.has(task.id))occurrences.set(adopted.get(task.id),task);
    if (task.templateId && task.occurrenceDate === today) occurrences.set(task.templateId, task);
  }
  if (daily) for (const record of state.taskCompletions) {
    if (record.undoneAt === null && record.completedDate === today) archivedIds.add(record.taskId);
  }
  const isArchived = t => !occurrences.has(t.id) && archivedIds.has(t.adopted?.date===today?t.adopted.id:taskOccurrenceId(t.id,today));
  $('daily-open-calendar').disabled = todoEditorOpen;
  $('daily-open-calendar').classList.toggle('hidden', !daily || browsingHistory);
  if(browsingHistory)$('todo-count').textContent=String(visible.length);
  else if (daily) {
    const scheduled = visible.map(t=>occurrences.get(t.id)).filter(t=>t && (t.dueDate===today || adopted.has(t.id) && t.done && !t.dueDate));
    const archived = visible.filter(isArchived).length;
    $('todo-count').replaceChildren(document.createTextNode(String(scheduled.filter(t=>t.done).length+archived)),
      Object.assign(document.createElement('span'),{textContent:' / '+(scheduled.length+archived)}));
  } else if (todoView === 'today') $('todo-count').textContent = String(visible.length);
  else $('todo-count').replaceChildren(document.createTextNode(String(done)), Object.assign(document.createElement('span'), {textContent:` / ${state.todos.length}`}));
  $('todo-count-label').textContent = browsingHistory ? (managing?uiText('已忽略建议'):uiText('可选历史任务')) : daily ? uiText('今日完成 / 已安排') : todoView === 'today' ? uiText('今天待完成') : uiText('已完成 / 全部');
  for (const view of ['today', 'all']) $('todo-view-' + view).setAttribute('aria-pressed', String(todoView === view));
  $('todo-view-all').textContent = uiText("全部（{0}）", state.todos.length);
  $('clear-done').classList.toggle('hidden', todoView !== 'all');
  $('clear-done').disabled = done === 0;
  $('reschedule-open').classList.toggle('hidden', daily || !visible.some(task=>!task.done));
  const unscheduled = state.todos.filter(t => !t.done && !t.dueDate).length;
  $('schedule-undated-today').classList.toggle('hidden', daily || unscheduled === 0);
  $('schedule-undated-today').textContent = uiText("未安排的 {0} 项 → 今天", unscheduled);
  $('todo-empty').classList.toggle('hidden', visible.length > 0 || todoEditorOpen);
  $('todo-empty').querySelector('p').textContent = browsingHistory ? uiText('暂无可转换的完成记录') : daily ? uiText('还没有周期任务') : todoView === 'today' ? uiText('今天没有待完成任务') : uiText('还没有待办任务');
  $('todo-filter-hint').textContent = todoView === 'today' && state.todos.length ? uiText("已保存 {0} 项任务，其他任务在「全部」中", state.todos.length) : '';
  $('todo-show-all').classList.toggle('hidden', todoView !== 'today' || state.todos.length === 0);
  $('todo-show-all').textContent = uiText("查看全部 {0} 项", state.todos.length);
  const paged=taskPager.page(visible,'todos|'+(browsingHistory?(managing?'ignored':'history'):todoView),50,renderTodos);$('todo-list').replaceChildren(...(paged.controls?[paged.controls]:[]),...paged.items.map(item => browsingHistory ? historyRow(item) : daily ? dailyTemplateRow(item, occurrences.get(item.id), today, isArchived(item)) : todoRow(item)));
  renderFocusTasks();
  if (page === 'calendar') renderCalendar();
}
const rescheduleSelection=new Map();
function updateRescheduleButton(){
  const count=rescheduleSelection.size;
  $('reschedule-save').textContent=count?uiText('改期 ')+count+uiText(' 项'):uiText('改期');
  const day=$('reschedule-date').value;
  $('reschedule-save').disabled=!count || !day;
  const year=day.slice(0,4);
  $('reschedule-target').textContent=(year && year!==String(new Date().getFullYear())?year+uiText('年'):'')+dateCaption(day,'选择日期');
}
function renderRescheduleList(){
  const today=dateKey();
  const items=state.todos.filter(task=>!task.done && (todoView==='all' || task.dueDate===today));
  const list=$('reschedule-list'),paged=taskPager.page(items,'reschedule',50,renderRescheduleList);
  const rows=paged.items.map(task=>{
    const row=document.createElement('label'),check=document.createElement('input');
    const title=document.createElement('span'),date=document.createElement('small');
    row.className='quick-batch-row reschedule-row';
    check.type='checkbox';check.dataset.taskId=task.id;check.checked=rescheduleSelection.has(task.id);
    title.textContent=task.text;title.title=task.text;date.textContent=dateCaption(task.dueDate,'未安排');
    check.onchange=()=>{
      if(check.checked)rescheduleSelection.set(task.id,task.dueDate);
      else rescheduleSelection.delete(task.id);
      const hasTimeBlocks=state.todos.some(item=>rescheduleSelection.has(item.id) && item.timeBlocks?.length);
      $('reschedule-status').textContent=hasTimeBlocks?uiText('已排时段保留'):'';
      updateRescheduleButton();
    };
    row.append(check,title,date);return row;
  });
  list.replaceChildren(...(paged.controls?[paged.controls]:[]),...rows);
  list.scrollTop=0;
}
$('reschedule-open').onclick=()=>{
  if(taskDialogOpen() || todoView==='daily')return;
  rescheduleSelection.clear();taskPager.reset('reschedule');
  const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);
  $('reschedule-date').value=dateKey(tomorrow);
  $('reschedule-status').textContent='';renderRescheduleList();updateRescheduleButton();
  $('reschedule-dialog').showModal();
  $('reschedule-list').querySelector('[type=checkbox]')?.focus({preventScroll:true});
};
function closeReschedule(){
  $('reschedule-dialog').close();rescheduleSelection.clear();
  $('reschedule-list').replaceChildren();
  ($('reschedule-open').classList.contains('hidden')?$('add-todo-prompt'):$('reschedule-open')).focus({preventScroll:true});
  scheduleHoverClose();
}
$('reschedule-cancel').onclick=closeReschedule;
$('reschedule-dialog').oncancel=event=>{event.preventDefault();closeReschedule();};
$('reschedule-date').oninput=updateRescheduleButton;
$('reschedule-form').onsubmit=event=>{
  event.preventDefault();
  if(!$('reschedule-dialog').open || !rescheduleSelection.size)return;
  const previous=state.todos;
  const items=Array.from(rescheduleSelection,([id,dueDate])=>({id,dueDate}));
  const result=officeAction(state,'reschedule-tasks',{items,dueDate:$('reschedule-date').value});
  if(!result.ok){
    for(const id of result.conflicts||[])rescheduleSelection.delete(id);
    $('reschedule-status').textContent=result.error;renderRescheduleList();updateRescheduleButton();return;
  }
  if(!save()){state.todos=previous;$('reschedule-status').textContent=uiText('保存失败，请重试');return;}
  renderTodos();closeReschedule();toast(uiText('已改期 ')+result.count+uiText(' 项'));
};
function completedPlanRecord(){
 const record=lastFocusRound(state);
 return !state.activeFocus&&!state.focus.running&&state.focus.mode==='focus'&&state.focus.remainingMs===0&&
   record?.planSlot&&record.status==='completed'&&record.taskId===state.focusTaskId?record:null;
}
$('focus-review-last').onclick=()=>{
 const record=completedPlanRecord();
 if(record)window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:dateKey(record.endedAt),taskId:record.taskId,recordId:record.id}}));
};
function finishedFocusTask(){
 if(state.focus.mode!=='focus'||state.activeFocus||state.focus.running||state.focus.remainingMs!==0)return null;
 const last=lastFocusRound(state);
 return last?.status==='completed'&&last.taskId===state.focusTaskId?state.todos.find(t=>t.id===last.taskId&&!t.done):null;
}
$('focus-return').onclick=()=>{
  const previous=JSON.parse(JSON.stringify(state)),result=resumeEarlierFocus(state);
  if(!result.ok){toast(result.error);return;}
  if(!save()){state=previous;update();return;}
  renderTodos();update();toast(result.message||uiText('已接回原专注'));
};
$('focus-pause-options').onclick=e=>{
 const button=e.target.closest('button'),session=state.activeFocus,pause=session?.pauses?.at(-1);
 if(!button||!session||pause?.endedAt!==null)return;
 const result=window.islandCore.action('focus-pause-reason',{id:session.id,startedAt:pause.startedAt,reason:button.dataset.pauseReason||button.textContent});
 if(!result.ok)toast(result.error);
};
$('focus-finish-task').onclick=()=>{
 const task=finishedFocusTask();if(!task)return;
 const result=window.islandCore.action('done',{id:task.id,done:true});
 if(result.ok){flashFace('happy');toast(uiText('已完成 ')+task.text);$('open-focus-tasks').focus();}else toast(result.error);
};
const focusTaskKey=record=>record.taskId?'task:'+record.taskId:'free';
let historyInterrupted=false,optionRevision=-1,optionRecords=null;
function syncHistoryTasks(){
 if(optionRevision===stateRevision&&optionRecords===state.focusRecords)return;
 optionRevision=stateRevision;optionRecords=state.focusRecords;
 const select=$('history-task'),wanted=select.value,names=new Map(),tasks=new Map(state.todos.map(t=>[t.id,t])),projects=new Map(state.projects.map(p=>[p.id,p.name]));
 for(const record of state.activeFocus?[...state.focusRecords,state.activeFocus]:state.focusRecords){
  const task=tasks.get(record.taskId),key=focusTaskKey(record);
  names.set(key,record.taskId?(task?.text||record.taskTitle||'已删除任务')+(projects.get(task?.projectId)?' · '+projects.get(task.projectId):''):'自由专注');
 }
 const total=new Map(),seen=new Map();
 for(const name of names.values())total.set(name,(total.get(name)||0)+1);
 const options=[new Option('全部任务','')];
 for(const [id,name] of names){
  const n=(seen.get(name)||0)+1;seen.set(name,n);
  options.push(new Option(total.get(name)>1?name+'（'+n+'）':name,id));
 }
 select.replaceChildren(...options);select.value=names.has(wanted)?wanted:'';
}
function historyView(key,now=Date.now()){
 syncHistoryTasks();
 const task=$('history-task').value,match=r=>(!task||focusTaskKey(r)===task)&&(!historyInterrupted||r.status==='interrupted');
 const stamp=JSON.stringify([key,historyDays,task,historyInterrupted,stateRevision,state.focusRecords.length]);
 if(periodCache?.stamp!==stamp||periodCache.records!==state.focusRecords){
  periodCache={stamp,records:state.focusRecords,result:focusReviewRange(state.focusRecords.filter(match),key,historyDays,now)};
 }
 const finished=periodCache.result;
 if(!state.activeFocus||!match(state.activeFocus))return finished;
 const live=focusReviewRange([state.activeFocus],key,historyDays,now,state.focus.endAt??now);
 if(!live.entries.length)return finished;
 return {entries:[...finished.entries,...live.entries],rows:finished.rows.map((r,i)=>({...r,activeMs:live.rows[i].activeMs,elapsedMs:r.elapsedMs+live.rows[i].elapsedMs}))};
}

function chooseHistoryPeriod(days) {
  if(days>1&&historyAnchor)$('history-date').value=historyAnchor;
  historyAnchor='';historyDays=days;focusRowsKey='';renderFocusRecords();$('focus-record-list').scrollTop=0;
}
document.querySelectorAll('.focus-period [data-days]').forEach(b=>b.onclick=()=>chooseHistoryPeriod(Number(b.dataset.days)));
function renderFocusRecords() {
  const key=$('history-date').value||dateKey();
  const view=historyView(key),rows=view.rows;
  const summary=rows.reduce((sum,row)=>{
    for(const k of ['elapsedMs','activeMs','completedCount','interruptedCount'])sum[k]+=row[k];
    return sum;
  },{elapsedMs:0,activeMs:0,completedCount:0,interruptedCount:0});
  document.querySelectorAll('.focus-period [data-days]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.days)===historyDays)));
  $('history-date-label').textContent=(historyDays>1?uiText('截至'):'')+dateCaption(key);
  $('history-summary').textContent=uiText("{0} 个完成 · {1} 个中断 · 专注 {2}{3}", summary.completedCount, summary.interruptedCount, durationText(summary.elapsedMs), summary.activeMs?'（含本轮）':'');
  const short=summary.elapsedMs>0&&summary.elapsedMs<60000;
  $('history-minutes').textContent=String(short?Math.floor(summary.elapsedMs/1000):Math.floor(summary.elapsedMs/60000));$('history-unit').textContent=short?uiText('秒钟'):uiText('分钟');
  $('history-completed').textContent=summary.completedCount+uiText(' 次完成');
  $('history-interrupted').textContent=summary.interruptedCount+uiText(' 次中断');
  $('history-interrupted').setAttribute('aria-pressed',String(historyInterrupted));
  $('export-focus-records').disabled=!view.entries.length;
  if(historyDays>1&&!historyInterrupted){
    const signature=JSON.stringify(rows.map(r=>[r.date,Math.floor(r.elapsedMs/1000),r.completedCount,r.interruptedCount]));
    if(signature===focusRowsKey)return;
    focusRowsKey=signature;
    const peak=Math.max(1,...rows.map(r=>r.elapsedMs)),list=$('focus-record-list');
    const current=document.activeElement?.dataset.historyDay,scroll=list.scrollTop;
    list.replaceChildren(...rows.map(r=>{
      const button=document.createElement('button');button.type='button';button.className='focus-day-row';button.dataset.historyDay=r.date;
      const day=document.createElement('span');day.textContent=r.date.slice(5).replace('-','/');
      const rail=document.createElement('i'),bar=document.createElement('i');bar.style.width=(100*r.elapsedMs/peak)+'%';rail.append(bar);
      const time=document.createElement('span');time.textContent=r.elapsedMs?durationText(r.elapsedMs):'—';
      button.setAttribute('aria-label',r.date+' · '+(r.elapsedMs?time.textContent:uiText('无专注记录')));
      button.append(day,rail,time);button.onclick=()=>{historyAnchor=key;historyDays=1;$('history-date').value=r.date;focusRowsKey='';renderFocusRecords();list.scrollTop=0;document.querySelector('.focus-period [data-days="1"]').focus();};
      return button;
    }));
    list.scrollTop=scroll;if(current)list.querySelector('[data-history-day="'+current+'"]')?.focus({preventScroll:true});return;
  }
  const records=view.entries.slice().reverse(),filtered=historyInterrupted||$('history-task').value!=='';
  const keyForList=JSON.stringify([key,historyDays,filtered,state.legacySessions,Boolean(state.activeFocus),records.map(({record:r,elapsedMs})=>[r.id,r.taskTitle,r.status,r.partial,r.startedAt,r.endedAt,Math.floor(elapsedMs/1000)])]);
  if(keyForList===focusRowsKey)return;
  focusRowsKey=keyForList;
  const focusedRecord=document.activeElement?.dataset.recordId;
  const nodes=records.map(({record,parts,elapsedMs})=>{
    const active=record.endedAt==null,recordDate=parts[0].date;
    const row=document.createElement('button');row.type='button';row.dataset.recordId=record.id;row.className='focus-record '+record.status;
    row.setAttribute('aria-label',uiText('查看当日专注详情 · ')+(record.taskTitle||uiText('自由专注')));
    row.onclick=()=>window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:recordDate,recordId:record.id}}));
    const mark=document.createElement('span');mark.className='record-mark';mark.append(uiIcon(record.status==='completed'?'check':'clock'));
    const copy=document.createElement('span');copy.className='record-copy';const title=Object.assign(document.createElement('strong'),{textContent:record.taskTitle||uiText('自由专注')});title.title=title.textContent;
    const info=document.createElement('span');const start=new Date(record.startedAt);
    const status=record.source==='manual'?'手工补记':active?(record.status==='paused'?'已暂停':'进行中'):(record.reason==='finished-early'?'提前结束':record.status==='completed'?'已完成':'已中断');
    info.textContent=(historyDays>1||dateKey(start)!==key?dateKey(start).slice(5)+' ':'')+start.toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)})+' · '+(record.timing==='up'?uiText('正计时 · '):'')+status+(record.partial?uiText(' · 部分记录'):'');
    const duration=document.createElement('span');duration.className='record-duration';duration.textContent=durationText(elapsedMs);copy.append(title,info);row.append(mark,copy,duration);
    row.title=title.textContent+uiText(' · 所选范围 ')+durationText(elapsedMs);return row;
  });
  if(!nodes.length){const empty=document.createElement('div');empty.className='subview-empty';empty.textContent=filtered?uiText('没有符合条件的专注记录'):state.activeFocus&&key===dateKey()?uiText('本轮结束后可查看记录'):uiText('当天暂无专注记录');nodes.push(empty);}

  if(state.legacySessions&&!filtered){const legacy=document.createElement('p');legacy.className='legacy-count';legacy.textContent=uiText("旧版累计 {0} 个 · 无日期明细", state.legacySessions);nodes.push(legacy);}
  const scroll=$('focus-record-list').scrollTop;$('focus-record-list').replaceChildren(...nodes);$('focus-record-list').scrollTop=scroll;
  if(focusedRecord)nodes.find(n=>n.dataset.recordId===focusedRecord)?.focus({preventScroll:true});
}
function exportFocusReview(){
 const now=Date.now(),key=$('history-date').value||dateKey(),view=historyView(key,now);
 if(!view.entries.length)return;
 const data={range:{from:view.rows.at(-1).date,to:key},interruptedOnly:historyInterrupted,
  elapsedMs:view.entries.reduce((sum,r)=>sum+r.elapsedMs,0),
  records:view.entries.map(({record:r,parts,elapsedMs})=>{
   const start=view.rows.at(-1).bounds[0],end=view.rows[0].bounds[1];
   const periods=[];
   for(const segment of r.segments){
    const from=Math.max(start,segment.startedAt),to=Math.min(end,segment.endedAt??Math.min(now,state.focus.endAt??now));
    if(to>from)periods.push({from:new Date(from).toISOString(),to:new Date(to).toISOString()});
   }
   return {task:r.taskTitle||'自由专注',status:r.status,timing:r.timing||'down',elapsedMs,days:parts,periods,
    ...(r.reason?{reason:r.reason}:{}),...(r.planSlot?{planSlot:r.planSlot}:{}),...(r.reflection?{reflection:r.reflection}:{})};
  })};
 downloadJson(data,'island-focus-'+data.range.from+'_'+key+'.json');
 toast(uiText('已导出 ')+data.records.length+uiText(' 条专注记录'));
}
function downloadJson(data,filename){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download=filename;link.click();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}

function exportData() {
  processTick(); save();
  const data = {app:'island-desktop', exportedAt:new Date().toISOString(), storage:desktop ? 'device-local' : 'browser-local', state};
  downloadJson(data,`island-data-${dateKey()}.json`);
  toast(uiText('已导出本地 JSON 数据。请自行保管，目前不提供自动导入。'), 6000);
}
function openDashboard({targetView} = {}) {
  if(window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}
  const fromOffice=island.classList.contains('office-mode');
  if(dashboardOpen&&!fromOffice){
    if(targetView)switchDashboardView(targetView==='priority',targetView==='weekly',targetView==='usage');
    else closeDashboard();
    return;
  }
  if(fromOffice)window.dispatchEvent(new Event('island-workspace-suspend'));
  rememberTodoList();
  dashboardReturnToOffice=fromOffice;
  window.dispatchEvent(new CustomEvent('island-route'));
  island.classList.remove('office-mode');
  document.getElementById('office-workspace')?.classList.add('hidden');
  cancelContentAnimations();
  closeUsageSettings(false);
  closeFinanceEditors(false);
  if (settingsOpen) showPage(page);
  processTick(); dashboardOpen = true;
  cancelHoverTimers(); clearTimeout(resizeTimer);
  if (!opened) openIsland(true, false);
  const request = ++dashboardRequest;
  if (desktop?.setDashboard) {
    desktop.setDashboard(true).then(size => {
      if (opened && dashboardOpen && request === dashboardRequest) { applyDashboardSize(size); $('island').classList.add('dashboard-mode'); }
    }).catch(() => { if (request === dashboardRequest) closeDashboard(); });
  } else {
    syncPreviewLayout();
    $('island').classList.add('dashboard-mode');
  }
  for (const id of [...pages, 'settings']) { $(`panel-${id}`).classList.add('hidden'); $(`panel-${id}`).inert = true; }
  $('today-dashboard').inert = false; revealSubview($('today-dashboard'));
  document.querySelector('.tabs').inert = true;
  $('panel-title').textContent = uiText('今日看板');
  $('back-settings').classList.remove('hidden');
  $('back-settings').title=fromOffice?uiText('返回工作台'):uiText('返回');$('back-settings').setAttribute('aria-label',$('back-settings').title);
  $('music-rhythm').title=fromOffice?uiText('返回工作台'):uiText('今日看板');$('music-rhythm').setAttribute('aria-label',fromOffice?uiText('返回工作台'):uiText('关闭今日看板'));
  for (const id of ['previous','next','open-settings']) $(id).classList.add('hidden');
  $('music-rhythm').setAttribute('aria-expanded', 'true');
  if(targetView)switchDashboardView(targetView==='priority',targetView==='weekly',targetView==='usage');
  else if(fromOffice)switchDashboardView(true);
  else if(page==='usage')switchDashboardView(false,false,true);
  else if($('today-dashboard').classList.contains('usage-view'))switchDashboardView(false);
  renderDashboard(); $('back-settings').focus();
}
function closeDashboard() {
  if(dashboardReturnToOffice){dashboardReturnToOffice=false;window.dispatchEvent(new CustomEvent('island-workspace-return'));return;}
  showPage(page); reactCharacter('close'); $('music-rhythm').focus(); dismissTooltip();
}
function applyDashboardSize(size) {
  if (!dashboardOpen || !size || !Number.isFinite(size.width) || !Number.isFinite(size.height) || size.width <= 0 || size.height <= 0) return;
  $('island').style.setProperty('--dashboard-width', `${size.width}px`);
  $('island').style.setProperty('--dashboard-height', `${size.height}px`);
}
desktop?.onDashboardSize?.(applyDashboardSize);
let eyeBoundsTimer;
function scheduleCompactHover() {
  clearTimeout(hoverOpenTimer);
  if (opened || carryingPet || Date.now()-lastPetDrop<1000 || pendingAlarms.size || nativeFileDrag || island.classList.contains('dock-fold')) return;
  hoverOpenTimer = setTimeout(() => {
    const onBody = compactHit === 'body' ||
      (compactHit === 'active' && pointerInside && !$('island-character').matches(':hover'));
    if (onBody && !externalSelection && !nativeSelection && !opened && !island.classList.contains('dock-fold') && !pendingAlarms.size && !nativeFileDrag && !pointerHolding) openIsland(true, false);
  }, desktop?.onCompactHit ? 240 : 80);
}
desktop?.onCompactHit?.((mode,heldOutside=false) => {
  nativeSelection=heldOutside;if(!heldOutside&&mode==='body')externalSelection=false;compactHit = mode;
  if (!opened) eyeInteraction.compactHover(mode === 'eye');
  island.classList.toggle('compact-bypass', mode === 'bypass');
  clearTimeout(hoverOpenTimer);
  if (mode === 'body') scheduleCompactHover();
});
function reportCompactEyes() {
  if (opened || pendingAlarms.size || !desktop?.reportEyeBounds) return;
  if($('island-character').hidden)return;
  const r=$('island-character').getBoundingClientRect(),k=42/window.innerHeight;
  desktop.reportEyeBounds({left:r.left*k,right:r.right*k,top:r.top*k,bottom:r.bottom*k});
}
 const petModes=$('pet-mode');
 const petOptions=$('pet-options');
 const petChoices={'pet-long-press':'petLongPress','pet-click-place':'petClickPlace','pet-throw-assist':'petThrowAssist','pet-hover-open':'petHoverOpen','pet-announce':'petAnnounce','pet-clock':'petClock','pet-steady':'petSteady','pet-click-hint':'petClickHint'};
 const preview=$('pet-hover-preview'),hoverDelay=$('pet-hover-delay');
 let previewTimer,learningSide=false;
 const previewIntent=createHoverIntent();
 function sideControls(){
  const side=state.settings.petSideButton,learn=$('pet-side-learn');
  learn.textContent=learningSide?uiText('请按要绑定的鼠标侧键'):side?uiText('已绑定侧键')+' '+(side+1):uiText('示范抚摸侧键');
  learn.setAttribute('aria-pressed',String(learningSide));$('pet-side-clear').hidden=!side;
 }
 $('pet-side-learn').onclick=()=>{learningSide=!learningSide;sideControls();};
 $('pet-side-learn').onpointerdown=e=>{
  if(!learningSide||e.pointerType!=='mouse'||![3,4].includes(e.button))return;
  e.preventDefault();state.settings.petSideButton=e.button;learningSide=false;storePetPreference();
 };
 $('pet-side-learn').onauxclick=e=>{if([3,4].includes(e.button))e.preventDefault();};
 $('pet-side-learn').onblur=()=>{learningSide=false;sideControls();};
 $('pet-side-clear').onclick=()=>{state.settings.petSideButton=0;learningSide=false;storePetPreference();};
 function resetHoverPreview(){
  clearTimeout(previewTimer);
  preview.textContent=uiText('试一下');delete preview.dataset.preview;
 }
 function runHoverPreview(){
  resetHoverPreview();
  if(preview.disabled)return;
  preview.dataset.preview='waiting';
  previewTimer=setTimeout(()=>{
   if(!petOptions.hidden){preview.dataset.preview='ready';preview.textContent=uiText('已触发');}
  },Number(hoverDelay.value));
 }
 function syncPetTimings(){
  const {petHoverOpen,petHoverDelay,petHoldDelay}=state.settings;
  resetHoverPreview();sideControls();
  hoverDelay.value=String(petHoverDelay);
  hoverDelay.disabled=preview.disabled=!petHoverOpen;
  $('pet-hover-value').textContent=(petHoverDelay/1000)+uiText(' 秒');
  hoverDelay.setAttribute('aria-valuetext',$('pet-hover-value').textContent);
  for(const b of petOptions.querySelectorAll('[data-hold-delay]'))b.setAttribute('aria-pressed',String(Number(b.dataset.holdDelay)===petHoldDelay));
 }
 function storePetPreference(){
  syncPetTimings();syncPetTraits();update(true);save();
  if(storageIssue)toast(uiText('手势已应用，但未能保存。'));
 }
 preview.addEventListener('pointerenter',e=>{
  if(e.pointerType==='touch')return;
  previewIntent.begin(e.screenX,e.screenY,performance.now());runHoverPreview();
 });
 preview.addEventListener('pointermove',e=>{
  if(e.pointerType==='touch'||preview.disabled||preview.dataset.preview!=='waiting')return;
  if(previewIntent.observe(e,performance.now(),false,state.settings.petSteady).moved)runHoverPreview();
 });
 preview.addEventListener('pointerleave',resetHoverPreview);
 preview.addEventListener('click',runHoverPreview);
 preview.addEventListener('blur',resetHoverPreview);
 hoverDelay.addEventListener('input',()=>{
  resetHoverPreview();const text=(Number(hoverDelay.value)/1000)+' 秒';
  $('pet-hover-value').textContent=text;hoverDelay.setAttribute('aria-valuetext',text);
 });
 petOptions.addEventListener('click',e=>{
  const b=e.target.closest('[data-hold-delay]');if(!b)return;
  state.settings.petHoldDelay=Number(b.dataset.holdDelay);storePetPreference();
 });
 function showPetOptions(visible){
  resetHoverPreview();
  petOptions.hidden=!visible;
  $('panel-settings').classList.toggle('pet-options-view',visible);
  if(visible){
   $('panel-title').textContent=uiText('史莱姆手势');
   for(const [id,key] of Object.entries(petChoices))$(id).checked=state.settings[key];
   syncPetTimings();$('pet-hover-open').focus();
  }
 }
 const petDisplayLink=$('pet-display-link');
 petDisplayLink.hidden=!desktop?.petPreference;
 petDisplayLink.addEventListener('click',()=>window.dispatchEvent(new Event('island-pet-settings')));
 $('pet-options-open').addEventListener('click',()=>showPetOptions(true));
 petOptions.addEventListener('change',e=>{
  const key=petChoices[e.target.id];
  if(e.target===hoverDelay)state.settings.petHoverDelay=Number(hoverDelay.value);
  else if(key){state.settings[key]=e.target.checked;if(key==='petAnnounce')updateOwnerStatus(island.classList.contains('clock-only'));}
  else return;
  storePetPreference();
 });
 petModes.hidden=!desktop?.setStroll;
 petModes.addEventListener('click',e=>{
  const choice=e.target.closest('[data-stroll]');
  if(choice)desktop?.setStroll?.(choice.dataset.stroll==='on');
 });
let screenInfo=null;
function drawDisplayPreview(box){
 box.hidden=!screenInfo;
 if(!screenInfo)return;
 box.querySelector('[data-screen-name]').textContent=screenInfo.name;
 box.querySelector('[data-system-scale]').textContent=screenInfo.systemScale?Math.round(screenInfo.systemScale*100)+'%':uiText('未知');
 box.querySelector('[data-island-scale]').textContent=Math.round(screenInfo.islandScale*100)+'%';
 const fit=box.querySelector('[data-fit-scale]');
 fit.hidden=Math.abs(screenInfo.islandScale-screenInfo.fitScale)<.005;
 fit.textContent=fit.hidden?'':uiText('当前窗口已适配至 ')+Math.round(screenInfo.fitScale*100)+'%';
}
function displayPreview(){
 const box=$('display-preview-template').content.firstElementChild.cloneNode(true);
 drawDisplayPreview(box);return box;
}
function acceptDisplayInfo(info,fitScale){
 if(!info||typeof info.name!=='string'||!Number.isFinite(info.islandScale))return;
 if(screenInfo&&screenInfo.name===info.name&&screenInfo.systemScale===info.systemScale&&screenInfo.islandScale===info.islandScale&&screenInfo.fitScale===fitScale)return;
 screenInfo={...info,fitScale};
 for(const box of document.querySelectorAll('.screen-preview'))drawDisplayPreview(box);
}
$('display-preview-slot').append(displayPreview());

 function applyWindowLayout(layout) {
  if (!layout || !Number.isFinite(layout.scale) || layout.scale <= 0 || layout.scale > 1.5) return;
  if(compactHandoff&&(layout.mode!=='compact'||(compactPainted&&!layout.fusionToken))){
   const active=compactHandoff;
   if(!compactPainted)active.finish();
   const arrived=compactPainted&&!active.away&&!active.late()&&layout.mode==='compact';
   active.cancel();compactHandoff=null;
   if(arrived&&!batteryMode&&!coveredByWindow)islandSeam.arrive(petFocusQuiet());
  }
  const nextClockRevision=layout.clockRevision??null;
  if(clockRevision!==nextClockRevision){clockContactFrames.clear();$('clock-hit-point').hidden=true;islandContact=0;contactSnapshot=null;islandSeam.clear();}
  if(clockRevision!==nextClockRevision)clockRect=null;
  clockRevision=nextClockRevision;
  acceptDisplayInfo(layout.displayInfo,layout.scale);
  island.dataset.windowMode=layout.mode;
  if(Object.hasOwn(layout,'petTemporary')&&petTemporary!==Boolean(layout.petTemporary)){
   petTemporary=Boolean(layout.petTemporary);
   if(!petTemporary)leaveSlime();
  }
  if(typeof layout.strollEnabled==='boolean'){
   if(strollEnabled!==layout.strollEnabled){
    strollEnabled=layout.strollEnabled;
    if(!strollEnabled){leaveSlime();editorPeek.reset();takeOverPeek();}
    for(const b of petModes.querySelectorAll('[data-stroll]'))b.setAttribute('aria-pressed',String((b.dataset.stroll==='on')===strollEnabled));
   }
  }
  returnPetOnFold=layout.returnPetOnFold===true;
  const next=layout.dockPoint||null,edge=layout.dockEdge||'top',prior=dockPoint;
  const changed=prior&&next&&(prior.width!==next.width||prior.height!==next.height||prior.x!==next.x||prior.y!==next.y||prior.corner!==next.corner||island.dataset.dock!==edge||Number(island.style.getPropertyValue('--ui-scale'))!==layout.scale);
  const retarget=changed&&layout.mode!=='compact'&&layout.mode!=='alarm'&&dockMotion?.effect?.setKeyframes&&island.classList.contains('dock-opening');
  const visible=retarget&&(dockStage?.rect()||dockRect(island,prior));
  dockPoint=next;
  if(next?.corner)island.dataset.corner=next.corner;else delete island.dataset.corner;
  if(layout.mode==='compact'||layout.mode==='alarm')clearDockMotion();
  if(island.dataset.dock!==edge){island.dataset.dock=edge;renderVectorShell();}
  island.style.setProperty('--ui-scale', String(layout.scale));
  if(clockRevision!==null)renderVectorShell();
  clearTimeout(eyeBoundsTimer);
   if(layout.mode==='compact'&&desktop?.reportEyeBounds){
     eyeBoundsTimer=setTimeout(reportCompactEyes,450);
   }
   if (layout.mode === 'dashboard') applyDashboardSize(layout.dashboardSize);
   if(retarget)retargetDockMotion(visible,next.x-prior.x,next.y-prior.y);
}
function syncPreviewLayout() {
  if (desktop) return;
  const golden = (Math.sqrt(5)-1)/2;
  const expandedWidth = Math.ceil(462*.5412/golden+32), alarmHeight = Math.ceil(56*.5412/golden+12);
  const scale = pendingAlarms.size ? Math.min(1, window.innerWidth / 270, window.innerHeight / alarmHeight) : dashboardOpen ? Math.min(1, window.innerWidth / 320) : Math.min(1, window.innerWidth / (opened ? expandedWidth : 270));
  island.style.setProperty('--ui-scale', String(Math.max(.1, scale)));
  if (dashboardOpen) applyDashboardSize({width: Math.min(960, window.innerWidth - 32 * scale), height: Math.max(1, Math.min(window.innerHeight - 14 * scale, Math.max(window.innerHeight * .5, 460 * scale)))});
}
let dockStage=null,anchoredPose=null;
function finishCollapse(){
 if(opened)return;
 todoListReturn=null;
 taskPager.reset('todos|today');taskPager.reset('todos|all');
 if(!todoEditorOpen && todoView!=='daily'){
   todoView='today';
   if(page==='todos'){renderTodos();$('todo-list').scrollTop=0;}
 }
 closeReminderList();
 island.classList.remove('open');
 clearDockMotion();
 desktop?.setExpanded(false);
 if(readingReminders.size&&!meetingDesk?.policy.presentation&&!(meetingDesk?.policy.quietUntil>Date.now())){
  const outstanding=[...readingReminders];readingReminders.clear();updateReadingReminder();
  for(const event of outstanding)showCompactAlarm(event);
 }
 if(pendingPetReturn&&!petFocusQuiet()&&(returnPetOnFold||pendingPetReturn==='quick-task')&&strollEnabled&&!pendingAlarms.size&&!document.hidden){
  if(anchoredPose)resumeAtPetUntil=performance.now()+900;
  petReady=true;syncPetTraits();desktop?.petReady?.(true);
 }
 anchoredPose=null;pendingPetReturn=false;
}
function settleDock(){
 if(!dockMotion)return;
 if(!opened){clearTimeout(resizeTimer);finishCollapse();}
 else clearDockMotion();
}
desktop?.onUserHide?.(()=>{
 pendingPetReturn=false;takeOverPeek();cancelHoverTimers();clearTimeout(openFocusTimer);dismissTooltip();cancelContentAnimations();cancelCharacterMotion();settleDock();
});
function clearDockMotion(){
 if(dockStage){dockStage.close();dockStage=null;}
 const previous=dockMotion;dockMotion=null;
 if(previous){previous.onfinish=null;previous.cancel();}
 island.classList.remove('dock-opening','dock-fold');
 island.style.removeProperty('--fold-width');island.style.removeProperty('--fold-height');
}
function dockOrigin(point){
 if(point.corner)return (point.corner.endsWith('left')?'0%':'100%')+' '+(point.corner.startsWith('top')?'0%':'100%');
 const edge=island.dataset.dock||'top',zoom=parseFloat(getComputedStyle(island).zoom)||1;
 const width=island.offsetWidth*zoom,height=island.offsetHeight*zoom;
 const fraction=(v,windowSize,size)=>Math.max(0,Math.min(100,(v-(windowSize-size)/2)*100/(size||1)))+'%';
 const x=edge==='left'?'0%':edge==='right'?'100%':fraction(point.x,point.width,width);
 const y=edge==='top'?'0%':edge==='bottom'?'100%':fraction(point.y,point.height,height);
 return x+' '+y;
}
// Sample both closed outlines once; corresponding points keep a continuous skin during the handoff.
// Native bounds and renderer layout IPC can arrive in either order. Express
// measurements in the viewport of the specific dock layout that owns the frame.
function dockRect(element,point){
 const rect=element.getBoundingClientRect(),edge=island.dataset.dock,corner=point.corner||'';
 const deltaX=point.width-innerWidth,deltaY=point.height-innerHeight;
 const alignX=corner.endsWith('left')||edge==='left'?0:corner.endsWith('right')||edge==='right'?1:.5;
 const alignY=corner.startsWith('top')||edge==='top'?0:corner.startsWith('bottom')||edge==='bottom'?1:.5;
 return {left:rect.left+deltaX*alignX,top:rect.top+deltaY*alignY,width:rect.width,height:rect.height};
}
function playDockHandoff(point,pose,clock,startAtEnd=false){
 if(!pose?.shape?.path||!point||!$('shell-outline').getTotalLength)return null;
 const {shape,size}=pose,svgNS='http://www.w3.org/2000/svg';
 const make=(tag,parent)=>{const element=document.createElementNS(svgNS,tag);parent.append(element);return element;};
 const overlay=make('svg',document.body);overlay.classList.add('dock-handoff');overlay.setAttribute('aria-hidden','true');
 const skin=make('path',overlay),eyes=make('g',overlay);
 skin.setAttribute('d',shape.path);
 for(const x of [-9,4]){const eye=make('rect',eyes);for(const [key,v] of Object.entries({x,y:-6,width:5,height:12,rx:2.5}))eye.setAttribute(key,v);}
 renderVectorShell();
 const count=96,unit=size/64;
 const shell=$('shell-vector');
 if(!shell.viewBox.baseVal.width||!shell.getBoundingClientRect().width){overlay.remove();return null;}
 const px=point.x-size/2,py=point.y-size/2;
 const sample=(path,project)=>{const length=path.getTotalLength();return Array.from({length:count},(_,i)=>project(path.getPointAtLength(i*length/count)));};
 let start=sample(skin,p=>[px+p.x*unit,py+p.y*unit]),end,painted=start,fromTime=null,visibleRect;
 function measureEnd(){
  renderVectorShell();
  const rect=dockRect(shell,point),box=shell.viewBox.baseVal;
  const target=sample($('shell-outline'),p=>[rect.left+p.x*rect.width/box.width,rect.top+p.y*rect.height/box.height]);
  let offset=0,best=Infinity;
  for(let shift=0;shift<count;shift++){
   let cost=0;
   for(let i=0;i<count;i++){const p=target[(i+shift)%count];cost+=(start[i][0]-p[0])**2+(start[i][1]-p[1])**2;}
   if(cost<best){best=cost;offset=shift;}
  }
  end=target.slice(offset).concat(target.slice(0,offset));
 }
 measureEnd();
 const glyph=$('island-character').querySelector('.character-eyes');
 let eyeStart=[px+shape.face[0]*unit,py+shape.face[1]*unit];
 let angle=(shape.angle+180)%360-180,eyeScale=unit,lastEye;
 const petOutline=start;let fold=null;
 const mix=(a,b,t)=>a+(b-a)*t;
 const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
 clock.currentTime=startAtEnd?360:0;
 let frame,measuredWidth=island.offsetWidth,measuredHeight=island.offsetHeight;
 island.classList.add('dock-staging');
 function draw(){
  // Opening the assistant enables its board after the resize acknowledgement.
  // Rebase from the last painted contour when that final CSS size takes effect.
  if(!fold&&visibleRect&&dockStage&&dockMotion===clock&&(measuredWidth!==island.offsetWidth||measuredHeight!==island.offsetHeight)){
   retargetDockMotion(visibleRect,0,0);
  }
  const t=Math.min(1,(clock.currentTime||0)/360);
  if(fold){
   const k=smooth(t/(fold.time||1)),dx=point.x-size/2-px,dy=point.y-size/2-py;
   skin.removeAttribute('transform');
   const path=petOutline.map(([x,y],i)=>[mix(x+dx,fold.path[i][0],k),mix(y+dy,fold.path[i][1],k)]);
   skin.setAttribute('d','M'+path.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join(' L')+' Z');
   skin.style.opacity=1;eyes.style.opacity=k===1?fold.opacity:1;
   const x=mix(point.x-size/2+shape.face[0]*unit,fold.eye[0],k),y=mix(point.y-size/2+shape.face[1]*unit,fold.eye[1],k);
   eyes.setAttribute('transform','translate('+x+' '+y+') rotate('+mix((shape.angle+180)%360-180,fold.eye[2],k)+') scale('+mix(unit,fold.eye[3],k)+')');
   for(const [key,value] of fold.layers)island.style.setProperty('--handoff-'+key,key==='eye'&&k<1?0:value*k);
   frame=requestAnimationFrame(draw);return;
  }
  // Read both animated rectangles before writing the overlay and inherited
  // opacity variables. This keeps one layout snapshot per opening frame.
  const actual=dockRect(glyph,point),islandRect=dockRect(island,point);
  const local=fromTime===null?t:Math.max(0,(t-fromTime)/(1-fromTime||1));
  const grow=1-(1-local)**3,along=1-(1-local)**5;
  const vertical=['left','right'].includes(island.dataset.dock);
  const kx=vertical?grow:along,ky=vertical?along:grow;
  if(t===0&&fromTime===null){skin.setAttribute('d',shape.path);skin.setAttribute('transform','translate('+px+' '+py+') scale('+unit+')');}
  else{
   skin.removeAttribute('transform');
   painted=start.map(([x,y],i)=>[mix(x,end[i][0],kx),mix(y,end[i][1],ky)]);
   skin.setAttribute('d','M'+painted.map(([x,y])=>x.toFixed(2)+' '+y.toFixed(2)).join(' L')+' Z');
  }
  skin.style.opacity=1;
  // The real eye button also moves from its compact slot to the header. Read the
  // painted glyphs, including any viewport resize, so the two pairs meet exactly.
  const target=[actual.left+actual.width/2,actual.top+actual.height/2];
  const travel=smooth(local/.85),scale=mix(eyeScale,actual.width/48*1.55,travel);
  lastEye=[mix(eyeStart[0],target[0],travel),mix(eyeStart[1],target[1],travel),angle*(1-travel),scale];
  eyes.setAttribute('transform','translate('+mix(eyeStart[0],target[0],travel)+' '+mix(eyeStart[1],target[1],travel)+') rotate('+angle*(1-travel)+') scale('+scale+')');
  const eyeBlend=t>=1?1:0;eyes.style.opacity=1-eyeBlend;
  island.style.setProperty('--handoff-eye',eyeBlend);
  island.style.setProperty('--handoff-content',smooth((t-.48)/.38));
  island.style.setProperty('--handoff-shell',0);
  visibleRect=islandRect;frame=requestAnimationFrame(draw);
 }
 draw();
 return {
  rect:()=>visibleRect,
  fold(){
   fold={time:(clock.currentTime||0)/360,path:painted,eye:lastEye,skin:+skin.style.opacity,opacity:+eyes.style.opacity,
    layers:['eye','content','shell'].map(key=>[key,Number(island.style.getPropertyValue('--handoff-'+key))])};
  },
  rebase(t,dx,dy){
   point=dockPoint;measuredWidth=island.offsetWidth;measuredHeight=island.offsetHeight;
   fromTime=t;start=painted.map(([x,y])=>[x+dx,y+dy]);painted=start;
   visibleRect={...visibleRect,left:visibleRect.left+dx,top:visibleRect.top+dy};
   lastEye=[lastEye[0]+dx,lastEye[1]+dy,lastEye[2],lastEye[3]];eyeStart=lastEye.slice(0,2);angle=lastEye[2];eyeScale=lastEye[3];
   measureEnd();
  },
  close(){cancelAnimationFrame(frame);overlay.remove();island.classList.remove('dock-staging');for(const k of ['eye','content','shell'])island.style.removeProperty('--handoff-'+k);}
 };
}
// Match the last painted shell in the newly sized native window, then finish
// the remaining keyframes on the original clock. The attachment stays local.
function retargetDockMotion(visible,dx,dy){
 const anim=dockMotion,effect=anim.effect,time=Number(anim.currentTime)||0;
 const {duration,progress}=effect.getComputedTiming();
 if(!visible?.width||!duration||progress===null||progress>=1)return;
 anim.currentTime=duration;
 const target=dockRect(island,dockPoint),zoom=parseFloat(getComputedStyle(island).zoom)||1;
 if(target.width&&target.height){
  const x=(visible.left+dx-target.left)/zoom,y=(visible.top+dy-target.top)/zoom;
  const transform='translate('+x+'px,'+y+'px) scale('+visible.width/target.width+','+visible.height/target.height+')';
  effect.setKeyframes([{offset:0,transform,transformOrigin:'0 0'},{offset:progress,transform,transformOrigin:'0 0'},{offset:1,transform:'none',transformOrigin:'0 0'}]);
  dockStage?.rebase(time/duration,dx,dy);
 }
 anim.currentTime=time;
}
function animateDockOpen(point,from,pose){
 if(reducedMotion()||!island.animate){clearDockMotion();return;}
 island.classList.add('dock-opening');
 const side=['left','right'].includes(island.dataset.dock),transformOrigin=dockOrigin(point);
 const frames=from?[from,{transform:'scale(1)',opacity:1}]:[
  {transform:side?'scale(.065,.17)':'scale(.09,.14)'},
  {transform:side?'scale(.32,.84)':'scale(.84,.32)',offset:.48},
  {transform:'scale(1)'}
 ];
 const anim=island.animate(frames.map(frame=>({...frame,transformOrigin})),{duration:from?220:360,easing:'cubic-bezier(.2,.76,.26,1)'});
 dockMotion=anim;
 if(pose&&!from){
  anim.currentTime=360;dockStage=playDockHandoff(point,pose,anim);anim.currentTime=0;
 }
 anim.onfinish=()=>{if(dockMotion===anim)clearDockMotion();};
}
function beginDockFold(){
 if(!dockPoint||!island.animate||reducedMotion()){clearDockMotion();return false;}
 if(!dockStage&&anchoredPose&&returnPetOnFold){
  clearDockMotion();
  const timeline=island.animate([{},{}],{duration:360});timeline.pause();
  dockMotion=timeline;dockStage=playDockHandoff(dockPoint,anchoredPose,timeline,true);
  if(!dockStage)clearDockMotion();
 }
 if(dockStage&&dockMotion?.reverse){
  const clock=dockMotion,time=Math.max(0,Number(clock.currentTime)||0);
  const style=getComputedStyle(island),width=style.width,height=style.height;
  island.style.setProperty('--fold-width',width);island.style.setProperty('--fold-height',height);
  island.classList.remove('dock-opening');island.classList.add('dock-fold');
  dockStage.fold();clock.onfinish=null;clock.reverse();
  return Math.max(1,Math.ceil(time)+16);
 }
 const from=getComputedStyle(island).transform,origin=dockOrigin(dockPoint);
 const width=island.offsetWidth,height=island.offsetHeight;
 clearDockMotion();
 island.style.setProperty('--fold-width',width+'px');island.style.setProperty('--fold-height',height+'px');
 island.classList.add('dock-fold');
 const side=['left','right'].includes(island.dataset.dock);
 dockMotion=island.animate([
  {transform:from==='none'?'scale(1)':from,opacity:1,transformOrigin:origin},
  {transform:side?'scale(.065,.17)':'scale(.09,.14)',opacity:0,transformOrigin:origin}
 ],{duration:260,easing:'cubic-bezier(.45,0,.75,.5)',fill:'forwards'});
 return 280;
}
petBrief=createPetBrief({document,readSchedule:()=>({schedules:state.finance.schedules,weeklySchedule:state.finance.weeklySchedule}),
 readWeather:()=>desktop?.weather?.snapshot(),close:()=>openIsland(false)});
function openPetBrief(target){
  // Use a neutral underlying card even during the closing transition.
  showPage('focus');openIsland(true,false);petBrief.open(target);
}
window.addEventListener('island-pet-commute',()=>openPetBrief('weather'));
function openPetDestination(){
 if(meetingDesk?.policy.presentation)return;
 if(meetingDesk?.policy.guest){flashFace('blink');return;}
  const due=new CustomEvent('island-relay-first-touch',{cancelable:true});
  if(!window.dispatchEvent(due))return;
  const target=state.settings.petRecallTarget;
  if(target==='claim'){openQueueClaim();return;}
  if(target==='shift'||target==='weather'){openPetBrief(target);return;}
  if(target==='focus'&&openPetFocus())return;
  if(target==='task'||target==='agenda'||(target==='project'&&window.islandPetProjectAvailable?.())){
    window.dispatchEvent(new CustomEvent('island-pet-office',{detail:{action:target}}));return;
  }
  $('island-character').click();
}
let lastFileDelivery=0;
desktop?.onPetOpen?.(point=>{
 if(point.automatic&&opened&&(composingInIsland()||officeBusy()||island.querySelector('#office-workspace:not(.hidden) .ag-editor[data-editing]'))){
  editorPeek.defer();return;
 }
 if(point.files){
  if(Number.isSafeInteger(point.deliverySequence)){
   if(point.deliverySequence<=lastFileDelivery)return;
   lastFileDelivery=point.deliverySequence;
  }
  const batch=point.files,files=batch.files.map(f=>new File([f.bytes],f.name,{type:f.type,lastModified:f.lastModified}));
  const accepted=[];addShelfFiles(files,false,batch.rejected,batch.error,batch.failures,accepted);
  if(!pendingAlarms.size){
   const free=!officeBusy()&&!window.islandOfficeNavigationBusy?.()&&!island.classList.contains('office-mode');
   const shown=revealShelfDrop(free);
   if(shown&&free&&desktop?.office&&window.islandOfficeReady){
    const parcel=files.map((file,i)=>({file,index:batch.files[i].index??i})).filter(x=>accepted.includes(x.file));
    for(const entry of batch.failures||[])if(entry.missing&&Number.isSafeInteger(entry.index))parcel.push({file:{name:entry.name,missing:true},index:entry.index});
    parcel.sort((a,b)=>a.index-b.index);
    if(parcel.length)window.dispatchEvent(new CustomEvent('island-attach',{detail:{files:parcel.slice(0,10).map(x=>x.file)}}));
   }
  }
 }
 const reminder=point.destination?.kind==='pet-reminder'&&!point.files&&!point.automatic;
 if(pendingAlarms.size){
  if(!reminder)return;
  dismissAlarm({carryAll:true});
 }
 clearDockMotion();island.classList.add('dock-opening');
 openIsland(true,false);
 if(reminder)meetingDesk?.openReminder(point.destination.id);
 else if(point.destination?.kind==='task-relay'&&!point.files&&!point.automatic)
  window.dispatchEvent(new CustomEvent('island-task-relay',{detail:point.destination}));
 else if(point.destination==='vision-inbox'&&!point.automatic&&!point.files)window.dispatchEvent(new Event('island-vision-open'));
 else if(point.destination==='shelf-export'&&!point.automatic&&!point.files){showPage('files');openExportList(true);}
 else if(point.destination==='recover-delivery'&&!point.automatic&&!point.files)window.dispatchEvent(new Event('island-recover-delivery'));
 else if(point.destination==='claim'&&!point.automatic&&!point.files)openQueueClaim();
 else if(point.ai&&!point.files&&!point.automatic)openPetDestination();
 else if(point.keyboard)$('island-character').focus({preventScroll:true});
 if(point.automatic){
  peekOrigin=point.pointer||null;
  peekCloseTimer=setTimeout(()=>{
   peekCloseTimer=0;
   if(opened&&!pendingAlarms.size&&!officeBusy())openIsland(false,false);
  },5000);
 }
 anchoredPose=point.pose;animateDockOpen(dockPoint||point,null,point.pose);
});
desktop?.onLayout?.(applyWindowLayout);
window.addEventListener('resize', syncPreviewLayout);
syncPreviewLayout();
let summaryRevision=-1,summaryDay='',summaryStart=0,summaryEnd=0,summaryLiveRow=null,summaryRowCount=-1;
function renderDashboard() {
  const board=$('today-dashboard');
  if(!opened || !dashboardOpen || board.classList.contains('hidden'))return;
  if(board.classList.contains('usage-view')){renderUsageBoard();return;}
  if(board.classList.contains('priority-view')){renderPriorityBoard();return;}
  if(board.classList.contains('weekly-view')){renderWeeklyReview();return;}
  const now=Date.now(),day=dateKey(now);
  const unchanged=summaryRevision===stateRevision && summaryDay===day;
  if(unchanged && !state.focus.running){updateChartClock(now,summaryStart,summaryEnd);return;}
  const data=todayDashboard(state,now);
  summaryRevision=stateRevision;summaryDay=day;summaryStart=data.dayStart;summaryEnd=data.dayEnd;
  $('dashboard-date').textContent = uiText("{0} · 今天", localDate(data.date));
  $('dashboard-tasks').textContent = String(data.completedTasks);
  $('dashboard-planned').hidden = !data.plannedTasks && !data.untimedCompletions.length;
  $('dashboard-planned').textContent = uiText("今日安排已完成 {0}/{1}{2}", data.plannedDone, data.plannedTasks, data.untimedCompletions.length ? ` · 含 ${data.untimedCompletions.length} 项完成时间未记录` : '');
  $('dashboard-water').textContent = volumeNumber(data.waterMl,state.settings.waterUnit).toLocaleString(regionLocale(),{useGrouping:false});
  $('dashboard-water-unit').textContent=state.settings.waterUnit==='oz'?uiText('US fl oz 饮水'):uiText('ml 饮水');
  $('dashboard-water-goal').textContent = uiText('目标 {0}',waterAmount(data.waterGoalMl));
  $('dashboard-focus').textContent = String(Math.floor(data.focusMs / 60000));
  $('dashboard-sessions').textContent = uiText("{0} 个番茄完成{1}", data.completedSessions, state.focus.running&&state.focus.mode==='focus'?' · 专注中':'');
  const time = value => new Date(value).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)});
  const statuses = { completed:uiText('已完成'), interrupted:uiText('已中断'), running:uiText('进行中'), paused:uiText('已暂停'), undone:uiText('已取消完成') };
  renderDashboardChart(data, time, statuses);
  const liveSegment=state.activeFocus?.segments.at(-1);
  const liveStart=liveSegment?.endedAt===null?Math.max(data.dayStart,liveSegment.startedAt):null;
  if(unchanged && summaryLiveRow && summaryRowCount===data.timeline.length){
    const item=data.timeline.find(entry=>entry.kind==='focus' && entry.startedAt===liveStart && entry.status==='running');
    if(item){
      summaryLiveRow.querySelector('time').textContent=time(item.startedAt)+'–'+time(item.endedAt);
      summaryLiveRow.querySelector('small').textContent=uiText('番茄时段 · ')+durationText(item.endedAt-item.startedAt)+' · '+statuses[item.status]+(item.partial?uiText(' · 部分记录'):'');
      return;
    }
  }
  summaryLiveRow=null;summaryRowCount=data.timeline.length;
  const nodes = data.timeline.map(item => {
    const row = document.createElement('div'); row.className = 'journey-row ' + item.kind;
    const stamp = document.createElement('time');
    stamp.textContent = item.kind === 'focus' ? `${time(item.startedAt)}–${time(item.endedAt)}` : time(item.startedAt);
    const copy = document.createElement('div'), title = document.createElement('strong'), detail = document.createElement('small');
    title.textContent = item.title; title.title = item.title;
    detail.textContent = item.kind === 'focus' ? uiText("番茄时段 · {0} · {1}{2}", durationText(item.endedAt-item.startedAt), statuses[item.status], item.partial?uiText(' · 部分记录'):'') : uiText("任务{0}", statuses[item.status]);
    if(item.kind==='focus' && item.startedAt===liveStart && item.status==='running')summaryLiveRow=row;
    copy.append(title, detail); row.append(stamp, copy); return row;
  });
  for (const item of data.untimedCompletions) {
    const row = document.createElement('div'); row.className = 'journey-row task untimed';
    const stamp = Object.assign(document.createElement('span'), {className:'untimed-stamp',textContent:uiText('时间未记录')});
    const copy = document.createElement('div'); copy.append(Object.assign(document.createElement('strong'), {textContent:item.title}),Object.assign(document.createElement('small'), {textContent:uiText('今日创建且已完成 · 已计入总数')}));
    row.append(stamp, copy); nodes.push(row);
  }
  if (data.unknownCompletedTasks) nodes.push(Object.assign(document.createElement('p'), {className:'dashboard-note',textContent:uiText("今日安排中有 {0} 项已完成，但无法确认完成日期，暂未计入今日完成数。", data.unknownCompletedTasks)}));
  if (!nodes.length) nodes.push(Object.assign(document.createElement('p'), {className:'dashboard-note',textContent:uiText('今天还没有任务或专注记录')}));
  const list = $('dashboard-timeline'), scroll = list.scrollTop;
  list.replaceChildren(...nodes); list.scrollTop = scroll;
}

let dashboardChartKey = '';
function renderDashboardChart(data, time, statuses) {
  const percentage = value => Math.max(0, Math.min(100, (value-data.dayStart)/(data.dayEnd-data.dayStart)*100));
  const key = JSON.stringify([data.date, state.settings.timeFormat, data.timeline.map(t => [t.kind,t.startedAt,Math.floor(t.endedAt/60000),t.title,t.status])]);
  if (key !== dashboardChartKey) {
    dashboardChartKey = key;
    const axis = [];
    for (const hour of [0,6,12,18,24]) {
      const stamp = new Date(data.dayStart); stamp.setHours(hour);
      const label = Object.assign(document.createElement('span'), {textContent:time(stamp)});
      label.style.left = `${percentage(stamp.getTime())}%`; axis.push(label);
    }
    $('dashboard-axis').replaceChildren(...axis);
    for (const kind of ['focus','task']) {
      const track = $('dashboard-' + kind + '-track');
      const selected = document.activeElement?.dataset.chartKey;
      const marks = data.timeline.filter(item => item.kind === kind).map((item, index) => {
        const mark = document.createElement('span'); mark.className = 'chart-mark ' + kind + (item.status === 'undone'?' undone':'');
        mark.tabIndex = 0; mark.setAttribute('role','img'); mark.dataset.chartKey = `${kind}:${item.startedAt}:${item.title}`;
        const label = `${time(item.startedAt)}${kind==='focus'?'–'+time(item.endedAt):''} · ${item.title} · ${statuses[item.status]}`;
        mark.setAttribute('aria-label',label); mark.title = label;
        mark.style.left = `${percentage(item.startedAt)}%`;
        if (kind === 'focus') mark.style.width = `${percentage(item.endedAt)-percentage(item.startedAt)}%`;
        else mark.style.top = `${22+(index%3)*24}%`;
        for (const event of ['mouseenter','focus']) mark.addEventListener(event,()=>{$('dashboard-chart-detail').textContent=label;});
        return mark;
      });
      const now = document.createElement('span'); now.className = 'chart-now'; now.setAttribute('aria-hidden','true');
      track.replaceChildren(...marks, now);
      if (selected) marks.find(mark=>mark.dataset.chartKey===selected)?.focus({preventScroll:true});
    }
  }
  updateChartClock(Date.now(),data.dayStart,data.dayEnd);
}
function updateChartClock(now,start,end){
  const left=Math.max(0,Math.min(100,(now-start)/(end-start)*100))+'%';
  for(const line of document.querySelectorAll('.chart-now'))line.style.left=left;
}
function applyWaterFieldUnits(unit,previous='ml'){
  for (const [key,min,max] of [['cup',50,1000],['goal',250,10000]]) {
    const input=$('setting-'+key);
    const ml=Number.isFinite(input.valueAsNumber)?millilitres(input.valueAsNumber,previous):null;
    input.min=String(volumeNumber(min,unit));input.max=String(volumeNumber(max,unit));
    input.step=unit==='oz'?'any':'1';
    input.value=ml===null?'':String(volumeNumber(ml,unit));
    input.nextSibling.textContent=unit==='oz'?' US fl oz':' ml';
  }
  $('setting-water-unit').dataset.previous=unit;
}
$('setting-water-unit').onchange=e=>applyWaterFieldUnits(e.target.value,e.target.dataset.previous);
function openSettings(event) {
  cancelCardArrival();
  rememberTodoList();
  showPetOptions(false);
  const waterOnly=event?.currentTarget?.dataset.settings==='water';
  $('panel-settings').classList.toggle('water-only',waterOnly);
  closeFinanceEditors(false);
  settingsOpen = true;
  pages.forEach(id => $(`panel-${id}`).classList.add('hidden'));
  $('panel-settings').classList.remove('hidden');
  $('island').classList.add('settings-view');
  $('panel-settings').inert = false;
  animatePanels(page, 'settings');
  $('panel-title').textContent = waterOnly?uiText('饮水设置'):uiText('灵动岛设置'); $('back-settings').classList.remove('hidden');
  $('previous').classList.add('hidden'); $('next').classList.add('hidden'); $('open-settings').classList.add('hidden');
  for (const key of ['focus','rest','cup','goal','interval']) $(`setting-${key}`).value = state.settings[key];
  $('setting-week-start').value=state.settings.weekStart;
  $('setting-time-format').value=state.settings.timeFormat;
  $('setting-water-unit').value=state.settings.waterUnit;
  applyWaterFieldUnits(state.settings.waterUnit);
  $('setting-water-work').checked=state.water.workOnly;
  $('setting-notifications').checked = Boolean(desktop && state.settings.notifications);
  $(waterOnly?'setting-cup':'setting-focus').focus();
}
function expireReminder(type){
 deferredAlarms.delete(type);for(const [id,row] of deferredRows)if(row.type===type)deferredRows.delete(id);removeReadingReminder(type);
 if(pendingAlarms.has(type))dismissAlarm({expired:type});
 dueTimes.delete(type);
}
function processTick() {
  meetingDesk?.tick(Date.now());
  tickPeekOpportunity();
  if(deferredWeatherDeadline&&Date.now()>deferredWeatherDeadline){expireReminder('weather-due');deferredWeatherDeadline=0;}
  if(recentReminders.length&&Date.now()-recentReminders.at(-1).closed>=recentLifetime)updateReadingReminder();
  if(state.water.workOnly&&(pendingAlarms.has('water-due')||deferredAlarms.has('water-due')||readingReminders.has('water-due'))&&!isScheduledWorkTime(state.finance)){
   expireReminder('water-due');
  }
  if(deferredAlarms.size&&!officeBusy()&&!(state.office?.quietUntil>Date.now()))for(const event of [...deferredAlarms]){
    const rows=[...deferredRows.values()].filter(row=>row.type===event);
    if(!rows.length){raiseAlarm(event,dueTimes.get(event));continue;}
    for(const row of rows){deferredRows.delete(row.id);raiseAlarm(event,row.at,true,row);}
  }
  followNotification();
  const waterDue=state.water.nextAt,focusDue=state.focus.endAt;
  const finishing=state.activeFocus;
  const events = tick(state);
  for (const event of events) {
    if (Object.hasOwn(alarmLabels,event)) raiseAlarm(event,event==='water-due'?waterDue:focusDue);
    if (event === 'new-day') {clearWaterReceipt();$('reminder-cup').hidden=true;}
  }
  const now = Date.now(), today = dateKey(now);
  let dailyChanged = false;
  if (checkedDailyDate !== today || (dailyAtCapacity && state.todos.length < RETENTION_POLICY.todoLimit)) {
    if (checkedDailyDate && dateKey(calendarSelected) === checkedDailyDate && todoEditorOrigin?.page!=='calendar') {
      calendarSelected = new Date(now);
      calendarView = new Date(calendarSelected.getFullYear(), calendarSelected.getMonth(), 1);
    }
    checkedDailyDate = today;
    dailyChanged = generateDailyTodos(state, now);
    dailyAtCapacity = state.todos.length >= RETENTION_POLICY.todoLimit && state.dailyTemplates.some(t => (!t.lastDate || t.lastDate < today) && recurrenceDue(t,state.finance,today));
    if (dailyAtCapacity) toast(uiText('待办已满，整理后会继续生成今天的每日任务'));
  }
  if (events.length || dailyChanged) { if(save()&&events.includes('focus-complete'))void creditCompletedFocus(finishing); renderTodos(); }
  update(true);
  updateSlime();
  renderDashboard();
  window.dispatchEvent(new Event('island-clock'));
}

let calendarView = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calendarSelected = new Date();
let calendarAgendaOpen = false;
const shelf = [];
const selectedShelfIds=new Set();
let shelfSelecting=false;
let exportOrder=[],exportPending=false,exportSerial=0;
const exportDialog=$('export-dialog'),capacity=$('pet-file-capacity');
desktop?.shelf?.onPetFileHover?.(active=>{
 capacity.hidden=!active;island.classList.toggle('pet-file-hover',active);
 const used=shelf.reduce((total,item)=>total+item.file.size,0);
 capacity.textContent=active?shelf.length+'/'+SHELF_LIMITS.count:'';
 capacity.setAttribute('aria-label',active?uiText('文件架已用 ')+shelf.length+uiText(' 项，可用 ')+formatBytes(SHELF_LIMITS.totalBytes-used):'');
 capacity.title=capacity.getAttribute('aria-label');
});
function updateExportHint(){
 exportOrder=exportOrder.filter(id=>shelf.some(item=>item.id===id));
 desktop?.shelf?.setParcelHint?.('export',exportOrder.length?'待取 '+exportOrder.length+' 项':'');
}
function paintExportList(){
 const rows=exportOrder.map((id,index)=>{
  const item=shelf.find(entry=>entry.id===id);
  const row=document.createElement('div'),name=document.createElement('span');name.textContent=item.file.name;name.title=item.file.name;row.append(name);
  for(const [step,label,glyph] of [[-1,'上移','↑'],[1,'下移','↓'],[0,'从清单移除','×']]){
   const b=document.createElement('button');b.type='button';b.textContent=glyph;b.title=label;b.setAttribute('aria-label',label+' '+item.file.name);
   b.disabled=exportPending||(step!==0&&(index+step<0||index+step>=exportOrder.length));
   b.onclick=()=>{exportOrder.splice(index,1);if(step)exportOrder.splice(index+step,0,id);updateExportHint();paintExportList();};row.append(b);
  }
  return row;
 });
 $('export-list').replaceChildren(...rows);
 $('export-grip').disabled=exportPending||!rows.length;
}
function openExportList(restore=false){
 if(taskDialogOpen()||window.islandRelayLocked||!desktop?.shelf?.exportOrdered)return;
 if(!exportOrder.length||(!restore&&shelfSelecting&&selectedShelfIds.size&&
   (selectedShelfIds.size!==exportOrder.length||exportOrder.some(id=>!selectedShelfIds.has(id))))){
  exportOrder=shelf.filter(item=>!shelfSelecting||selectedShelfIds.size===0||selectedShelfIds.has(item.id)).map(item=>item.id);
 }
 updateExportHint();$('export-status').textContent=exportOrder.length?'':uiText('文件架为空');paintExportList();
 exportDialog.showModal();void desktop.shelf.prepareExport(true).catch(()=>{});$('export-grip').focus();
}
function closeExportList(){
 if(exportPending)return;
 exportDialog.close();void desktop?.shelf?.prepareExport?.(false)?.catch(()=>{});scheduleHoverClose();
}
$('shelf-export-list').onclick=()=>openExportList();
$('export-close').onclick=closeExportList;
exportDialog.oncancel=e=>{e.preventDefault();closeExportList();};
$('export-grip').ondragstart=async e=>{
 e.preventDefault();e.stopPropagation();if(window.islandRelayLocked||exportPending||!exportOrder.length)return;
 const ids=exportOrder.map(id=>shelf.find(item=>item.id===id)?.dragId);
 if(ids.some(id=>!id)){$('export-status').textContent=uiText('有文件尚未准备好');return;}
 const serial=++exportSerial;
 exportPending=outgoingFileDrag=true;cancelHoverTimers();paintExportList();
 try{
  const result=await desktop.shelf.exportOrdered(ids);
  if(serial!==exportSerial)return;
  if(result==='copied'){exportOrder=[];updateExportHint();$('export-status').textContent=uiText('已拖出');}
  else $('export-status').textContent=uiText('已取消，可重新拖出');
 }catch{$('export-status').textContent=uiText('拖出失败，可重试');}
 finally{if(serial===exportSerial){exportPending=outgoingFileDrag=false;paintExportList();if(!exportOrder.length)closeExportList();}}
};
function updateShelfSelection(){
 const toggle=$('shelf-select');
 toggle.classList.toggle('hidden',!desktop?.shelf?.dragFile||(!shelfSelecting&&shelf.length<2));
 toggle.setAttribute('aria-pressed',String(shelfSelecting));
 toggle.setAttribute('aria-label',shelfSelecting?uiText('结束多选'):uiText('多选文件'));
 toggle.title=toggle.getAttribute('aria-label');
 $('panel-files').classList.toggle('shelf-selecting',shelfSelecting);
 if(shelfSelecting)$('files-usage').textContent=uiText('已选 ')+selectedShelfIds.size+' / '+shelf.length;
}
window.addEventListener('island-relay-session',e=>{
 if(!e.detail?.locked){if(exportOrder.length)updateExportHint();return;}
 capacity.hidden=true;island.classList.remove('pet-file-hover');
 if(exportDialog.open){++exportSerial;exportPending=outgoingFileDrag=false;closeExportList();}
});
function toggleShelfSelection(){
 shelfSelecting=!shelfSelecting;selectedShelfIds.clear();
 $('shelf-rejections').open=false;renderShelf();
 if(shelfSelecting)($('file-list').querySelector('.file-select')||$('shelf-select')).focus();
 else ($('shelf-select').classList.contains('hidden')?$('file-input'):$('shelf-select')).focus();
}
$('shelf-select').onclick=toggleShelfSelection;
$('panel-files').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&!event.defaultPrevented&&!event.isComposing&&shelfSelecting){
  event.preventDefault();event.stopPropagation();toggleShelfSelection();
 }
});
let removedShelfFile=null,shelfUndoTimer;
function forgetShelfRemoval(){
 clearTimeout(shelfUndoTimer);removedShelfFile=null;
 $('shelf-undo').classList.add('hidden');
}
function removeShelfItem(item, fromKeyboard){
 const index=shelf.indexOf(item);
 if(index<0)return;
 const rows=$('file-list');
 const visibleIndex=Array.from(rows.children).findIndex(row=>row.dataset.shelfId===item.id);
 forgetShelfRemoval();removedShelfFile={file:item.file,index};
 shelf.splice(index,1);selectedShelfIds.delete(item.id);if(!shelf.length)shelfSelecting=false;URL.revokeObjectURL(item.url);
 if(lastVersionSwap?.target===item)forgetVersionUndo();releaseUnusedShelfStage(item.dragId);
 const undo=$('shelf-undo');undo.classList.remove('hidden');undo.title=uiText('撤销移除：')+item.file.name;
 shelfUndoTimer=setTimeout(()=>{
  const focused=document.activeElement===undo;
  forgetShelfRemoval();
  if(focused)($('file-list').querySelector('.file-download')||$('file-input')).focus({preventScroll:true});
 },8000);
 renderShelf();
 const adjacent=rows.children[Math.min(visibleIndex,rows.children.length-1)];
 const target=fromKeyboard && adjacent ? adjacent.querySelector('.delete-todo') : undo;
 target.focus();
}
$('shelf-undo').onclick=()=>{
 if(!removedShelfFile)return;
 const {file,index}=removedShelfFile;
 const error=validateShelfFile(shelf.map(item=>item.file),file);
 if(error){toast(error);return;}
 const item={id:crypto.randomUUID(),file,url:URL.createObjectURL(file),dragId:null};
 shelf.splice(index,0,item);forgetShelfRemoval();renderShelf();void prepareShelfItem(item);
 const restored=$('file-list').querySelector('[data-shelf-id="'+item.id+'"] .file-download');
 (restored || ($('shelf-filter-bar').classList.contains('hidden') ? $('file-input') : $('shelf-filter'))).focus();
};

let shelfBusy=false;
let shelfShortcutOpen=false,shelfShortcutState={shortcut:'Control+Alt+A',active:false};
$('calendar-timeline-open').addEventListener('click',()=>window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:dateKey(calendarSelected)}})));
window.addEventListener('island-agenda-date',e=>{
 const day=e.detail?.date;
 if(page!=='calendar'||!day||day===dateKey(calendarSelected))return;
 calendarSelected=new Date(day+'T12:00:00');calendarView=new Date(calendarSelected.getFullYear(),calendarSelected.getMonth(),1);renderCalendar();
});
$('queue-agenda-open').addEventListener('click',()=>window.dispatchEvent(new CustomEvent('island-agenda-open',{detail:{date:dateKey()}})));
function editFromCalendar(todo=null) {
  const template = todo && state.dailyTemplates.find(t=>t.id === todo.templateId || t.adopted?.id===todo.id);
  if (todo && !template) return;
  const origin = {page:'calendar',date:new Date(calendarSelected),detail:calendarAgendaOpen,taskId:todo?.id,scrollTop:$('calendar-task-list').scrollTop};
  showPage('todos',{keepTaskRoute:true});
  todoEditorOrigin = origin;
  historyOpen=false;
  todoView = template ? 'daily' : 'today';
  renderTodos();
  openTodoEditor(dateKey(origin.date),template);
}
function openCalendarDay() {
  if(window.islandOfficeReady){$('calendar-timeline-open').click();return;}
  calendarAgendaOpen = true;
  renderCalendar();
  revealSubview($('calendar-agenda'));
  $('back-settings').focus();
}
function stepCalendar(step) {
  calendarSelected = calendarAgendaOpen
    ? new Date(calendarSelected.getFullYear(), calendarSelected.getMonth(), calendarSelected.getDate()+step)
    : new Date(calendarView.getFullYear(), calendarView.getMonth()+step, 1);
  calendarView = new Date(calendarSelected.getFullYear(),calendarSelected.getMonth(),1);
  renderCalendar();
  shiftTaskView(calendarAgendaOpen ? $('calendar-task-list') : $('calendar-grid'), step);
}
function shiftTaskView(target, direction) {
  const prior=subviewAnimations.get(target);
  if(prior){prior.onfinish=null; prior.cancel(); subviewAnimations.delete(target);}
  if (!opened || reducedMotion() || !target.animate) return;
  reactCharacter('page',direction);
  const animation=target.animate([{opacity:.78,transform:'translateX('+direction*5+'px)'},{opacity:1,transform:'none'}],{duration:155,easing:'ease-out'});
  subviewAnimations.set(target,animation);
  animation.onfinish=()=>{if(subviewAnimations.get(target)===animation)subviewAnimations.delete(target);};
}
function renderCalendar() {
  const year = calendarView.getFullYear(), month = calendarView.getMonth(), today = new Date();
  const nextAnchor = $(calendarAgendaOpen ? 'calendar-prev' : 'calendar-timeline-open');
  if (nextAnchor.nextElementSibling !== $('calendar-next')) nextAnchor.after($('calendar-next'));
  for (const [id,label] of [['calendar-prev',calendarAgendaOpen?'前一天':'上个月'],['calendar-next',calendarAgendaOpen?'后一天':'下个月']]) $(id).setAttribute('aria-label',uiText(label));
  $('calendar-month').textContent = calendarAgendaOpen ? uiText('当日待办') : new Date(year,month,1).toLocaleDateString(regionLocale(),{year:'numeric',month:'long'});
  $('calendar-selected-day').textContent = String(calendarSelected.getDate()).padStart(2, '0');
  $('calendar-selected-label').textContent = calendarSelected.toLocaleDateString(regionLocale(),{month:'short',weekday:'short'});
  const countsByDate = new Map();
  const monthPrefix = dateKey(new Date(year,month,1)).slice(0,7);
  for (const task of state.todos) {
    const dates = new Set([task.dueDate,...(task.timeBlocks||[]).map(block=>block.date)]);
    for (const date of dates) {
      if (!date?.startsWith(monthPrefix)) continue;
      const count = countsByDate.get(date) || {total:0, pending:0};
      count.total++;
      if (!task.done) count.pending++;
      countsByDate.set(date,count);
    }
  }
  const firstDay=firstWeekday(state.settings.weekStart);
  document.querySelectorAll('.calendar-weekdays span').forEach((el,i)=>{
    const day=(i+firstDay)%7;
    el.textContent=uiText('日一二三四五六'[day]);
  });
  $('calendar-grid').replaceChildren(...monthDays(year,month,firstDay).map(day => {
    if (day === null) { const blank = document.createElement('span'); blank.setAttribute('aria-hidden', 'true'); return blank; }
    const button = document.createElement('button'); button.textContent = String(day);
    const {total,pending} = countsByDate.get(dateKey(new Date(year,month,day))) || {total:0,pending:0};
    if (total) { button.classList.add('has-tasks'); button.dataset.taskCount = String(pending); }
    const current = year === today.getFullYear() && month === today.getMonth() && day === today.getDate();
    const selected = year === calendarSelected.getFullYear() && month === calendarSelected.getMonth() && day === calendarSelected.getDate();
    button.className = 'calendar-day' + (current ? ' today' : '') + (selected ? ' selected' : '') + (total ? pending ? ' has-tasks' : ' has-tasks all-done' : '');
    button.setAttribute('aria-label', uiText("{0}年{1}月{2}日{3}{4}", year, month + 1, day, current ? '，今天' : '', total ? `，${pending} 项未完成，共 ${total} 项待办` : ''));
    button.setAttribute('aria-pressed', String(selected));
    button.addEventListener('click', () => {
      if(selected)return;
      const direction=day<calendarSelected.getDate()?-1:1;
      calendarSelected=new Date(year,month,day);
      renderCalendar();
      if(opened)reactCharacter('page',direction);
      if(inputModality==='keyboard')$('calendar-grid').querySelector('.selected')?.focus();
    });
    return button;
  }));
  const dayKey=dateKey(calendarSelected);
  const firstSlot=t=>(t.timeBlocks||[]).reduce((minute,b)=>b.date===dayKey?Math.min(minute,b.start):minute,1440);
  const tasks=todosForDate(state,dayKey).map(t=>({t,start:firstSlot(t)})).sort((a,b)=>a.start-b.start).map(x=>x.t);
  $('calendar-agenda-open').textContent = uiText("{0}/{1} · {2} 项待办 · {3} 已排 ›", calendarSelected.getMonth()+1, calendarSelected.getDate(), tasks.length, tasks.filter(t=>firstSlot(t)<1440).length);
  $('calendar-agenda-count').textContent = uiText("{0} 项待办", tasks.filter(t=>!t.done).length);
  $('panel-calendar').classList.toggle('agenda-view',calendarAgendaOpen);

  const paged=taskPager.page(tasks,'calendar|'+dateKey(calendarSelected),50,renderCalendar);$('calendar-task-list').replaceChildren(...(paged.controls?[paged.controls]:[]),...paged.items.map(t=>todoRow(t,true)));
  if (!tasks.length) {const empty=document.createElement('div');empty.className='subview-empty';empty.append(Object.assign(document.createElement('p'),{textContent:uiText('当天暂无安排')}));$('calendar-task-list').replaceChildren(empty);}
  $('calendar-agenda').classList.toggle('hidden', !calendarAgendaOpen);
  $('calendar-grid').classList.toggle('hidden', calendarAgendaOpen);
  document.querySelector('.calendar-weekdays').classList.toggle('hidden', calendarAgendaOpen);
  $('calendar-agenda-open').classList.toggle('hidden', calendarAgendaOpen);
  syncSubviewHeader();
}
function renderShelf() {
  if(exportOrder.length){updateExportHint();if(exportDialog.open)paintExportList();}
  $('shelf-export-list').hidden=!desktop?.shelf?.exportOrdered;
  $('shelf-shortcut').disabled=!desktop?.shelf?.setShortcut;
  $('shelf-shortcut').textContent=shelfShortcutState.shortcut.replace('Control','Ctrl');
  $('shelf-shortcut').title=shelfShortcutState.message||uiText('修改截图快捷键');
  $('shelf-shortcut-editor').classList.toggle('hidden',!shelfShortcutOpen);
  $('panel-files').classList.toggle('editing-shortcut',shelfShortcutOpen);
  $('files-count').replaceChildren(document.createTextNode(String(shelf.length)), Object.assign(document.createElement('span'), {textContent:uiText(' 个文件')}));
  const images=shelf.filter(item=>shelfImage(item.file)).length;
  $('files-usage').textContent=images?uiText("{0} 张图片", images):'';
  updateShelfSelection();
  $('shelf-capture').disabled=shelfBusy||!desktop?.shelf?.capture;$('shelf-paste').disabled=shelfBusy||!desktop?.shelf?.pasteImage;
  $('shelf-hint').textContent=desktop?.shelf?.dragFile?uiText('拖入暂存 · 拖出到文件夹'):uiText('Ctrl+V 粘贴文件');
  $('shelf-storage-hint').textContent=desktop?.shelf?uiText('文件临时保留 · 桌面贴图保存到本机'):uiText('刷新后清空 · 文件不上传');
  $('shelf-find').disabled=shelfShortcutOpen;
  const query=$('shelf-filter').value.trim().normalize('NFKC').toLowerCase();
  const matches=shelf.filter(item=>item.file.name.normalize('NFKC').toLowerCase().includes(query));
  $('files-empty').classList.toggle('hidden', matches.length>0);
  $('files-empty').querySelector('span').textContent=query?uiText('没有匹配文件'):uiText('拖入文件');
  $('file-list').replaceChildren(...matches.map(item => {
    const row = document.createElement('div'); row.className = 'file-row';row.dataset.shelfId=item.id;
    if(shelfSelecting){
      const check=document.createElement('input');check.type='checkbox';check.className='file-select';
      check.checked=selectedShelfIds.has(item.id);row.classList.toggle('is-selected',check.checked);
      check.setAttribute('aria-label',uiText('选择文件：')+item.file.name+'，'+shelfItemCaption(item));
      check.onchange=()=>{
        if(check.checked)selectedShelfIds.add(item.id);else selectedShelfIds.delete(item.id);
        row.classList.toggle('is-selected',check.checked);updateShelfSelection();
      };
      row.addEventListener('click',event=>{if(!event.target.closest('button,a,input,label'))check.click();});
      row.append(check);
    }
    const label = document.createElement('div'); label.className = 'file-info';
    label.append(Object.assign(document.createElement('strong'), {textContent:item.file.name}), Object.assign(document.createElement('span'), {className:'file-detail',textContent:shelfItemCaption(item)}));
    if(shelfImage(item.file)){
      const thumbnail=document.createElement('img');thumbnail.className='file-thumbnail';thumbnail.src=item.url;thumbnail.alt='';thumbnail.draggable=false;
      row.append(thumbnail);
    }
    const download = document.createElement('a'); download.className = 'file-download'; download.textContent = uiText('取回'); download.href = item.url; download.download = item.file.name;
    download.draggable=false;
    download.setAttribute('aria-label', uiText("取回文件：{0}", item.file.name));
    const remove = document.createElement('button'); remove.className = 'delete-todo'; remove.textContent = '×'; remove.setAttribute('aria-label', uiText("移除暂存：{0}", item.file.name));
    remove.addEventListener('click',event=>removeShelfItem(item,event.detail===0));
    if(item.stageFailed){
      const retry=document.createElement('button');retry.className='file-pin';retry.textContent=uiText('重试');retry.title=uiText('重新准备拖出副本');
      retry.onclick=()=>{if(!item.stageFailed)return;item.stageFailed=false;renderShelf();void prepareShelfItem(item);};label.append(retry);
    }
    row.append(label);
    if(shelfImage(item.file)){const pin=document.createElement('button');pin.className='file-pin';pin.textContent=uiText('贴图');pin.title=uiText('置顶到桌面，可拖动和缩放');pin.setAttribute('aria-label',uiText("置顶图片：{0}", item.file.name));pin.disabled=shelfBusy||!desktop?.shelf?.pinImage;pin.addEventListener('click',()=>pinShelfImage(item,false));row.append(pin);}
    if(/^audio\//i.test(item.file.type)||/\.(mp3|wav|flac|m4a|ogg|aac|opus)$/i.test(item.file.name)){
      const play=document.createElement('button');play.className='file-pin';play.textContent=uiText('播放');play.title=uiText('在音乐页播放');
      play.classList.add('file-play');
      play.onclick=()=>{
        const scroll=$('file-list').scrollTop;
        showPage('music');
        if(page!=='music')return;
        shelfPlaybackOrigin={id:item.id,scroll};
        syncSubviewHeader();$('back-settings').focus({preventScroll:true});
        window.dispatchEvent(new CustomEvent('island-play-file',{detail:item.file}));
      };row.append(play);
    }
    const linkTask=document.createElement('button');linkTask.className='file-pin';linkTask.textContent=uiText('关联');linkTask.title=uiText('保存附件并关联任务');linkTask.addEventListener('click',()=>{const files=shelfSelecting?shelf.filter(x=>selectedShelfIds.has(x.id)).map(x=>x.file):[item.file];if(files.length)window.dispatchEvent(new CustomEvent('island-attach',{detail:{files}}));else toast(uiText('先勾选要关联的文件'));});row.append(linkTask);
    row.append(download, remove);row.draggable=Boolean(desktop?.shelf?.dragFile);row.classList.toggle('file-ready',Boolean(item.dragId));
    label.title=desktop?.shelf?.dragFile?uiText('拖到文件夹取用'):item.file.name;
    let controlPress=false;row.addEventListener('pointerdown',e=>{controlPress=Boolean(e.target.closest('button,a,input,label'));});
    row.addEventListener('dragstart',e=>{
      e.preventDefault();e.stopPropagation();if(controlPress||e.target.closest('button,a,input'))return;
      if(shelfSelecting&&!selectedShelfIds.has(item.id)){toast(uiText('请从已勾选的文件开始拖动'));return;}
      const batch=shelfSelecting?shelf.filter(entry=>selectedShelfIds.has(entry.id)): [item];
      const unavailable=batch.find(entry=>!entry.dragId);
      if(unavailable&&batch.length>1){toast(unavailable.file.name+(unavailable.stageFailed?uiText(' 准备失败，请重试或取消勾选'):uiText(' 正在准备，请稍后拖出')));return;}
      if(!item.dragId){
       if(item.stageFailed){label.querySelector('button')?.focus();toast(uiText('暂存副本准备失败，可在本行重试'));}
       else toast(uiText('文件正在准备，请稍后拖出'));
       return;
      }
      outgoingFileDrag=true;pointerHolding=true;cancelHoverTimers();row.classList.add('dragging');
      try{desktop.shelf.dragFile(batch.length>1?batch.map(entry=>entry.dragId):item.dragId);}catch{finishShelfDrag({message:uiText('拖出未能开始，请重试')});}
    });
    return row;
  }));
}
function shelfItemCaption(item){
 const status=desktop?.shelf?.stageFile&&!item.dragId?(item.stageFailed?'拖出不可用 · 可取回':'准备中…'):formatBytes(item.file.size);
 const sameName=shelf.filter(other=>other.file.name.toLowerCase()===item.file.name.toLowerCase());
 if(sameName.length<2)return status;
 const stamp=item.file.lastModified;
 const date=new Date(stamp).toLocaleString(regionLocale(),{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',...timeOptions(state.settings.timeFormat)});
 const sameSecond=sameName.filter(other=>Math.floor(other.file.lastModified/1000)===Math.floor(stamp/1000));
 return status+' · '+date+(sameSecond.length>1?' · #'+(sameSecond.indexOf(item)+1):'');
}
function setShelfFilter(open){
 $('shelf-rejections').open=false;
 $('shelf-filter-bar').classList.toggle('hidden',!open);
 $('shelf-find').setAttribute('aria-expanded',String(open));
 if(!open){$('shelf-filter').value='';renderShelf();}
 $(open?'shelf-filter':'shelf-find').focus();
}
$('shelf-find').onclick=()=>setShelfFilter($('shelf-filter-bar').classList.contains('hidden'));
$('shelf-filter-close').onclick=()=>setShelfFilter(false);
$('shelf-filter').addEventListener('input',renderShelf);
$('shelf-filter').addEventListener('keydown',event=>{
 if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setShelfFilter(false);}
});
function paintShelfItem(item){const row=Array.from($('file-list').children).find(el=>el.dataset.shelfId===item.id);if(row){row.classList.toggle('file-ready',Boolean(item.dragId));row.querySelector('.file-detail').textContent=shelfItemCaption(item);row.querySelector('.file-download').href=item.url;const thumbnail=row.querySelector('img');if(thumbnail)thumbnail.src=item.url;}}
async function prepareShelfItem(item){
 if(!desktop?.shelf?.stageFile)return;
 try{const bytes=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(new Uint8Array(reader.result));reader.onerror=()=>reject(Error('文件读取失败'));reader.readAsArrayBuffer(item.file);});
  if(!shelf.includes(item))return;const origin=item.originFile||item.file;item.originFile=origin;const snapshot=new File([bytes],item.file.name,{type:item.file.type,lastModified:item.file.lastModified}),url=URL.createObjectURL(snapshot);URL.revokeObjectURL(item.url);item.file=snapshot;item.url=url;paintShelfItem(item);const result=await desktop.shelf.stageFile({name:item.file.name,bytes},origin);
  if(!shelf.includes(item)){void desktop.shelf.releaseFile?.(result.id)?.catch?.(()=>{});return;}item.dragId=result.id;paintShelfItem(item);
 }catch{if(shelf.includes(item)){item.stageFailed=true;renderShelf();}}
}
function finishShelfDrag(result){outgoingFileDrag=false;pointerHolding=false;document.querySelectorAll('.file-row.dragging').forEach(row=>row.classList.remove('dragging'));if(result?.message)toast(result.message);scheduleHoverClose();}
if(desktop?.shelf?.onDragReturned){const unsubscribe=desktop.shelf.onDragReturned(finishShelfDrag);window.addEventListener('beforeunload',()=>unsubscribe?.(),{once:true});}
function shelfImage(file){return /^image\/(png|jpeg|webp)$/i.test(file.type||'');}
function readShelfImage(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(file);});}
async function pinShelfImage(item,atCursor){
 if(shelfBusy||!desktop?.shelf?.pinImage)return;shelfBusy=true;renderShelf();
 try{const dataUrl=await readShelfImage(item.file),result=await desktop.shelf.pinImage({dataUrl,title:item.file.name,atCursor});if(!result?.cancelled)toast(uiText('已贴到桌面'));}
 catch{toast(uiText('图片未能置顶，请重试'));}finally{shelfBusy=false;renderShelf();}
}
function updateShelfFailures(count,failures,firstError){
 const panel=$('shelf-rejections'),summary=panel.querySelector('summary'),list=panel.querySelector('ul');
 panel.open=false;panel.classList.toggle('hidden',!count);
 summary.textContent=count+uiText(' 个未加入');
 summary.setAttribute('aria-label',summary.textContent+uiText('，查看原因'));
 const rows=failures.map(({name,reason})=>{
  const row=document.createElement('li');
  row.append(Object.assign(document.createElement('strong'),{textContent:name}),document.createTextNode(' · '+reason));
  return row;
 });
 if(count>failures.length){
  const other=document.createElement('li');
  other.textContent=failures.length?uiText('另有 ')+(count-failures.length)+uiText(' 个未加入'):firstError;
  rows.push(other);
 }
 list.replaceChildren(...rows);
}
$('shelf-rejections').addEventListener('keydown',event=>{
 if(event.key==='Escape'&&event.currentTarget.open){
  event.stopPropagation();event.preventDefault();event.currentTarget.open=false;
  event.currentTarget.querySelector('summary').focus();
 }
});
function addShelfFiles(files,pinned=false,rejected=0,firstError='',priorFailures=[],accepted=[]){
 const failures=priorFailures.slice();
 const reject=(file,reason)=>{rejected++;firstError||=reason;failures.push({name:file?.name||'未知文件',reason});};
 let added=0;
 for(const file of files){const error=validateShelfFile(shelf.map(item=>item.file),file);if(error){reject(file,error);continue;}try{const url=URL.createObjectURL(file),item={id:crypto.randomUUID(),file,url,dragId:null};shelf.push(item);accepted.push(file);void prepareShelfItem(item);added++;}catch{reject(file,'无法暂存这个文件。');}}
 // Import has priority when keeping the removed file would exceed the shelf budget.
 if(added&&removedShelfFile&&validateShelfFile(shelf.map(item=>item.file),removedShelfFile.file))forgetShelfRemoval();
 if(added||rejected)updateShelfFailures(rejected,failures,firstError);
 renderShelf();if(pinned)toast(added?uiText('截图已置顶 · 右键复制或下载'):uiText('截图已置顶，未加入文件架：')+firstError);
 else if(added||rejected)toast(`${added?`已暂存 ${added} 个文件。`:''}${rejected?`${rejected} 个未添加：${firstError}`:''}`,4000);
 return added;
}
function addCapturedImage(result){
 if(!result?.dataUrl)return false;
 if(!/^data:image\/(png|jpeg|webp);base64,/.test(result.dataUrl)||result.dataUrl.length>28*1024*1024)throw Error('图片格式无效');
 const [header,encoded]=result.dataUrl.split(','),bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
 return addShelfFiles([new File([bytes],result.name||'截图.png',{type:header.slice(5,header.indexOf(';'))})],result.pinned===true)>0;
}
$('shelf-recover').onclick=async()=>{try{const restored=await desktop?.shelf?.recoverImage?.();if(restored==='restored')toast(uiText('已找回贴图'));else if(restored==='empty')toast(uiText('没有可找回的贴图'));}catch(e){toast(e.message||uiText('找回失败'));}};
$('shelf-recover').hidden=!desktop?.shelf?.recoverImage;
for(const [id,method] of [['shelf-capture','capture'],['shelf-paste','pasteImage']])$(id).addEventListener('click',async()=>{
 if(shelfBusy||!desktop?.shelf?.[method])return;shelfBusy=true;filePickerOpen=true;clearTimeout(hoverCloseTimer);renderShelf();
 try{const result=await desktop.shelf[method]();if(result?.dataUrl)addCapturedImage(result);else if(method==='pasteImage')toast(uiText('剪贴板里还没有图片'));}
 catch{toast(method==='capture'?uiText('截图未完成，请重试'):uiText('未能读取剪贴板图片'));}
 finally{shelfBusy=false;finishFilePicker();renderShelf();}
});
$('shelf-shortcut').addEventListener('click',()=>{$('shelf-rejections').open=false;shelfShortcutOpen=true;$('shelf-shortcut-input').value=shelfShortcutState.shortcut.replace('Control','Ctrl');$('shelf-shortcut-message').textContent=shelfShortcutState.active?'':shelfShortcutState.message||'';renderShelf();$('shelf-shortcut-input').focus();});
$('shelf-shortcut-cancel').addEventListener('click',()=>{shelfShortcutOpen=false;renderShelf();$('shelf-shortcut').focus();});
$('shelf-shortcut-editor').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();$('shelf-shortcut-cancel').click();}});
$('shelf-shortcut-editor').addEventListener('submit',async e=>{
 e.preventDefault();if(!desktop?.shelf?.setShortcut||$('shelf-shortcut-save').disabled)return;$('shelf-shortcut-save').disabled=true;
 try{const result=await desktop.shelf.setShortcut($('shelf-shortcut-input').value);shelfShortcutState=result;renderShelf();$('shelf-shortcut-message').textContent=result.message;if(result.ok){shelfShortcutOpen=false;renderShelf();toast(uiText('截图快捷键已保存'));}}
 catch{$('shelf-shortcut-message').textContent=uiText('快捷键未能保存，请重试');}finally{$('shelf-shortcut-save').disabled=false;}
});
if(desktop?.shelf?.getSettings)void desktop.shelf.getSettings().then(value=>{shelfShortcutState=value;renderShelf();}).catch(()=>{});
if(desktop?.shelf?.onCaptured){const unsubscribe=desktop.shelf.onCaptured(result=>{try{addCapturedImage({...result,pinned:true});}catch{toast(uiText('截图已置顶，文件架未能添加'));}});window.addEventListener('beforeunload',()=>unsubscribe?.(),{once:true});}
document.addEventListener('paste',e=>{
 if(!opened||page!=='files'||dashboardOpen||settingsOpen||e.target?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
 const files=Array.from(e.clipboardData?.files||[]);if(files.length){e.preventDefault();addShelfFiles(files);}
});
const deliveryGroups=new Map();
let lastVersionSwap=null;
function releaseUnusedShelfStage(id){if(id)void desktop?.shelf?.releaseFile?.(id)?.catch?.(()=>{});}
function forgetVersionUndo(){lastVersionSwap=null;}
function openMaterials(){
 const dialog=document.createElement('dialog');dialog.id='shelf-materials';dialog.className='ow-image-reader';
 const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text??''});
 const action=(label,fn)=>{const b=make('button',label);b.type='button';b.className='ow-button';b.onclick=()=>Promise.resolve().then(fn).catch(e=>{status.textContent=e.message;});return b;};
 let changing=false;const status=make('p');status.setAttribute('role','status');const list=make('section'),groups=make('div'),tools=make('div'),versions=make('div'),name=make('input');name.placeholder=uiText('交付组名称');name.maxLength=40;name.setAttribute('aria-label',uiText('交付组名称'));
 const selected=()=>shelf.filter(i=>selectedShelfIds.has(i.id));
 const title=make('div');title.className='ow-toolbar';title.append(make('strong',uiText('交付材料')),action(uiText('关闭'),()=>dialog.close()));
 const hash=async item=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await item.file.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');
 const useSelection=()=>{shelfSelecting=true;renderShelf();};
 const setVersion=async(target,version)=>{
  const err=validateShelfFile(shelf.filter(i=>i!==target).map(i=>i.file),version.file);if(err)throw Error(err);
  if(changing||!shelf.includes(target))throw Error(uiText('请重新选择文件'));
  const previous=target.dragId, file=version.file, url=URL.createObjectURL(file);
  changing=true;draw();
  try{
   const bytes=new Uint8Array(await file.arrayBuffer());
   const next=await desktop.shelf.stageFile({name:file.name,bytes,replaceId:previous},version.originFile);
   if(!shelf.includes(target)){await desktop.shelf.releaseFile(next.id);throw Error(uiText('请重新选择文件'));}
   URL.revokeObjectURL(target.url);
   Object.assign(target,{file,url,originFile:version.originFile,dragId:next.id,stageFailed:false});
   renderShelf();
  }finally{if(target.url!==url)URL.revokeObjectURL(url);changing=false;draw();}
 };
 function draw(){
  list.replaceChildren();groups.replaceChildren();versions.replaceChildren();
  for(const item of shelf){const row=make('div'),label=make('label'),check=make('input');check.type='checkbox';check.checked=selectedShelfIds.has(item.id);
   check.onchange=()=>{if(check.checked)selectedShelfIds.add(item.id);else selectedShelfIds.delete(item.id);useSelection();draw();};label.append(check,document.createTextNode(item.file.name+' · '+formatBytes(item.file.size)));
   row.append(label,action(uiText('来源'),async()=>{if(!await desktop?.shelf?.revealOrigin?.(item.dragId))status.textContent=uiText('原文件不可用，仍可取回架内副本');}));list.append(row);}
  for(const [key,ids] of deliveryGroups){const members=ids.filter(id=>shelf.some(i=>i.id===id));if(!members.length){deliveryGroups.delete(key);continue;}
   groups.append(action(key+' · '+members.length,()=>{selectedShelfIds.clear();for(const id of members)selectedShelfIds.add(id);useSelection();draw();}));}
  const pair=selected();if(pair.length===2){
   versions.append(action(uiText('比较两份'),async()=>{const columns=await Promise.all(pair.map(async i=>[i.file.name,i.file.size+' B',new Date(i.file.lastModified).toLocaleString(),await hash(i)].join('\n')));status.replaceChildren(...columns.map(s=>make('code',s)),action(uiText('复制比较'),async()=>{const text=columns.join('\n\n');if(desktop?.office?.copyText)await desktop.office.copyText(text);else await navigator.clipboard.writeText(text);}));}));
   if(!changing&&pair.every(i=>i.dragId)&&pair[0].file.name===pair[1].file.name){for(const [i,item] of pair.entries())versions.append(action(uiText('以第 ')+(i+1)+uiText(' 份更新另一份'),async()=>{if(!confirm(uiText('将另一项更新为第 ')+(i+1)+uiText(' 份的内容？原交付组仍引用同一项。')))return;const target=pair[1-i],old={file:target.file,originFile:target.originFile};await setVersion(target,item);lastVersionSwap={target,old};status.textContent=uiText('已更新当前版本');draw();}));}
  }
  if(!changing&&lastVersionSwap&&shelf.includes(lastVersionSwap.target))versions.append(action(uiText('撤销换版'),async()=>{const {target,old}=lastVersionSwap;await setVersion(target,old);lastVersionSwap=null;status.textContent=uiText('已恢复上一版');draw();}));
 }
 tools.append(name,action(uiText('建组'),()=>{const key=name.value.trim(),items=selected();if(!key||!items.length)throw Error('请勾选材料并填写组名');if(deliveryGroups.has(key))throw Error('已有同名组');deliveryGroups.set(key,items.map(i=>i.id));name.value='';draw();}),action(uiText('复制清单'),async()=>{const items=selected();if(!items.length)throw Error('请先勾选材料');const text=items.map(i=>i.file.name+' · '+i.file.size+' B').join('\n');if(desktop?.office?.copyText)await desktop.office.copyText(text);else await navigator.clipboard.writeText(text);status.textContent=uiText('清单已复制');}),action(uiText('准备拖出'),()=>{if(!selected().length)throw Error('请先勾选材料');useSelection();dialog.close();openExportList();}));
 dialog.append(title,list,groups,tools,versions,status);dialog.setAttribute('aria-label',uiText('交付材料'));document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();$('shelf-organize').closest('details').querySelector('summary').focus();},{once:true});draw();dialog.showModal();
}
$('shelf-organize').onclick=openMaterials;
const shelfMenu=$('shelf-more');
$('panel-files').addEventListener('contextmenu',e=>{
 if(e.target.closest('input,textarea'))return;
 e.preventDefault();shelfMenu.open=true;shelfMenu.querySelector('summary').focus();
});
shelfMenu.addEventListener('click',e=>{if(e.target.closest('button'))shelfMenu.open=false;});
document.addEventListener('pointerdown',e=>{if(shelfMenu.open&&!shelfMenu.contains(e.target))shelfMenu.open=false;});
shelfMenu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();shelfMenu.open=false;shelfMenu.querySelector('summary').focus();}});
const isFileDrag=e=>Array.from(e.dataTransfer?.types||[]).includes('Files')||Boolean(e.dataTransfer?.files?.length);
let fileDropTarget=null;
function highlightFileTarget(target){
 if(fileDropTarget===target)return;
 fileDropTarget?.classList.remove('receiving-files');
 fileDropTarget=target;
 fileDropTarget?.classList.add('receiving-files');
}
function clearFileDrag(close=true){highlightFileTarget(null);clearTimeout(fileDragLeaveTimer);if(nativeFileDrag)desktop?.setDropActive?.(false);nativeFileDrag=false;island.classList.remove('file-drop-active');if(close)scheduleHoverClose();}
for(const type of ['dragenter','dragover'])document.addEventListener(type,e=>{
 if(!isFileDrag(e))return;
 leaveSlime();
 if(e.target?.closest?.('.tarot-materials')&&!outgoingFileDrag){clearFileDrag(false);cancelHoverTimers();return;}
 e.preventDefault();e.stopPropagation();if(outgoingFileDrag){if(e.dataTransfer)e.dataTransfer.dropEffect='none';return;}if(!nativeFileDrag)desktop?.setDropActive?.(true);nativeFileDrag=true;cancelHoverTimers();clearTimeout(fileDragLeaveTimer);const target=e.target.closest?.('[data-file-receiver]')||null;
 highlightFileTarget(target);
 island.classList.toggle('file-drop-active',!target);
 if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
},true);
document.addEventListener('dragleave',e=>{if(nativeFileDrag&&!document.documentElement.contains(e.relatedTarget)){clearTimeout(fileDragLeaveTimer);fileDragLeaveTimer=setTimeout(()=>clearFileDrag(),80);}},true);
document.addEventListener('dragend',()=>clearFileDrag(),true);
document.addEventListener('drop',e=>{
 if(!isFileDrag(e))return;
 if(e.target?.closest?.('.tarot-materials')&&!outgoingFileDrag){clearFileDrag(false);return;}
 e.preventDefault();e.stopPropagation();clearFileDrag(false);pointerHolding=false;
 if(outgoingFileDrag)return;
 const files=shelfDropEntries(e.dataTransfer);
 const receiver=e.target.closest?.('[data-file-receiver]');
 if(receiver){
  receiver.dispatchEvent(new CustomEvent('island-receive-files',{detail:files}));
  scheduleHoverClose();
  return;
 }
 if(!files.length){toast(uiText('请拖入文件，暂不支持整个文件夹'));return;}
 addShelfFiles(files);
 revealShelfDrop();
},true);
function revealShelfDrop(maySwitch=true){
   fileDropUntil=Date.now()+3000;clearTimeout(fileDropFeedbackTimer);fileDropFeedbackTimer=setTimeout(()=>{fileDropUntil=0;scheduleHoverClose();},3000);
   const editing=Boolean(document.querySelector('#office-task-editor,.ow-assistant textarea')?.closest('.island.office-mode'))||settingsOpen||todoEditorOpen||shelfShortcutOpen||Boolean(document.querySelector('.finance-editor:not(.hidden)'))||['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName);
   if(maySwitch&&!editing){shelfShortcutOpen=false;showPage('files');openIsland(true,false);return true;}
   if(!opened)openIsland(true,false);return false;
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&outgoingFileDrag)e.stopImmediatePropagation();},true);
$('daily-open-calendar').addEventListener('click',()=>{
  if(todoEditorOpen)closeTodoEditor();
  historyOpen=false;
  calendarSelected = new Date();
  calendarView = new Date(calendarSelected.getFullYear(),calendarSelected.getMonth(),1);
  calendarAgendaOpen = true;
  dailyCalendarOrigin = true;
  showPage('calendar',{keepTaskRoute:true});
  $('back-settings').focus();
});
$('calendar-agenda-open').addEventListener('click',openCalendarDay);
$('calendar-add-todo').addEventListener('click',()=>editFromCalendar());
$('open-focus-records').addEventListener('click',()=>{setFocusInert(true);$('history-date').value ||= dateKey();renderFocusRecords();revealSubview($('focus-history'));syncSubviewHeader();$('back-settings').focus();});
$('open-focus-tasks').addEventListener('click',()=>{
 const record=state.activeFocus;
 if(record?.planSlot){
  const block=state.todos.find(t=>t.id===record.taskId)?.timeBlocks?.find(b=>b.id===record.planSlot.id);
  const detail=block?{date:block.date,taskId:record.taskId,blockId:block.id}:{date:dateKey(record.startedAt),recordId:record.id};
  window.dispatchEvent(new CustomEvent('island-agenda-open',{detail}));return;
 }
 if(record)return;focusPickerOpen=true;$('focus-show-completed').setAttribute('aria-pressed','false');setFocusInert(true);renderFocusTaskOptions();revealSubview($('focus-task-picker'));syncSubviewHeader();$('focus-task-options').querySelector('button')?.focus();});
$('manage-focus-tasks').addEventListener('click',()=>{closeFocusPicker();showPage('todos');$('add-todo-prompt').focus();});
$('history-date').addEventListener('change',()=>{historyAnchor='';renderFocusRecords();});
$('history-task').onchange=()=>{focusRowsKey='';renderFocusRecords();$('focus-record-list').scrollTop=0;};
$('history-interrupted').onclick=()=>{historyInterrupted=!historyInterrupted;focusRowsKey='';renderFocusRecords();$('focus-record-list').scrollTop=0;};
function closeExportMenu(){const menu=$('focus-export-menu');menu.open=false;menu.querySelector('summary').focus({preventScroll:true});}
$('export-focus-records').onclick=()=>{exportFocusReview();closeExportMenu();};
$('export-data').onclick=()=>{exportData();closeExportMenu();};
$('focus-export-menu').onkeydown=e=>{if(e.key==='Escape'&&$('focus-export-menu').open){e.preventDefault();e.stopPropagation();closeExportMenu();}};
document.addEventListener('pointerdown',e=>{const menu=$('focus-export-menu');if(menu.open&&!menu.contains(e.target))menu.open=false;},true);
$('todo-due-date').addEventListener('change',()=>{$('todo-date-label').textContent=dateCaption($('todo-due-date').value);});
$('cancel-todo').addEventListener('click',closeTodoEditor);
$('focus-task').addEventListener('change',()=>{processTick();const result=assignFocusTask(state,$('focus-task').value||null);if(!result.ok)toast(result.error);else save();renderFocusTasks();update();});
$('calendar-prev').addEventListener('click', () => stepCalendar(-1));
$('calendar-next').addEventListener('click', () => stepCalendar(1));
$('calendar-today').addEventListener('click', () => {
  const direction=dateKey(calendarSelected)>dateKey()?-1:1;
  calendarSelected=new Date();
  calendarView=new Date(calendarSelected.getFullYear(),calendarSelected.getMonth(),1);
  renderCalendar();shiftTaskView(calendarAgendaOpen?$('calendar-task-list'):$('calendar-grid'),direction);
});
$('file-input').addEventListener('change', event => {
  addShelfFiles(Array.from(event.target.files||[]));event.target.value='';
});

// Hover is mouse-only. Internal child crossings never leave the island boundary.
island.addEventListener('pointerenter', event => {
  if (event.pointerType !== 'mouse') return;
  if(event.buttons&&!pointerHolding&&!opened)externalSelection=true;
  if(!event.buttons)externalSelection=false;
  lastPointerType = 'mouse'; pointerInside = true; workspacePullHold=false;cancelHoverTimers();
  scheduleCompactHover();
});
$('island-character').addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse' && island.contains(event.relatedTarget)) scheduleCompactHover();
});

island.addEventListener('pointerleave', event => {
  if (event.pointerType !== 'mouse') return;
  lastPointerType = 'mouse'; pointerInside = false; clearTimeout(hoverOpenTimer); scheduleHoverClose();
});
document.addEventListener('pointerdown', event => {
  inputModality = 'pointer'; lastPointerType = event.pointerType || 'mouse';
  if (island.contains(event.target)) { pointerHolding = true; clearTimeout(hoverCloseTimer); }
  else if (event.pointerType === 'touch' && opened) openIsland(false, false);
}, true);
window.addEventListener('pointerup', () => { if(externalSelection){externalSelection=false;scheduleCompactHover();}pointerHolding = false; scheduleHoverClose(); });
window.addEventListener('pointercancel', () => { pointerHolding = false; scheduleHoverClose(); });
document.addEventListener('keydown', () => { inputModality = 'keyboard'; clearTimeout(hoverCloseTimer); }, true);
island.addEventListener('focusin', () => clearTimeout(hoverCloseTimer));
island.addEventListener('focusout', () => { setTimeout(scheduleHoverClose, 0); });
document.addEventListener('click',event=>{
 if(event.target.matches?.('input[type=file]')){filePickerOpen=true;clearTimeout(hoverCloseTimer);}
},true);
for(const type of ['change','cancel'])document.addEventListener(type,event=>{
 if(event.target.matches?.('input[type=file]'))finishFilePicker();
},true);
window.addEventListener('island-music-picker',event=>{
  if(event.detail){filePickerOpen=true;clearTimeout(hoverCloseTimer);}
  else finishFilePicker();
});
function finishFilePicker() { filePickerOpen = false; clearTimeout(fileReturnTimer); scheduleHoverClose(); }
window.addEventListener('focus', () => { if (filePickerOpen) fileReturnTimer = setTimeout(finishFilePicker, 250); });
$('expand').addEventListener('click', event => openIsland(true, event.detail === 0));
$('collapse').addEventListener('click', foldByUser);
$('hide').addEventListener('click', () => { if (desktop) desktop.hide(); else { openIsland(false); toast(uiText('已收起预览，桌面版才支持系统托盘。')); } });
function currentShellGeometry(){
 const style=getComputedStyle(island);
 let width=parseFloat(style.width)||island.offsetWidth||748;
 let height=parseFloat(style.height)||island.offsetHeight||284;
 // Chromium reports zoomed CSS values a fraction of a layout pixel off the
 // specified clock size. Use its material coordinates once the resize settles.
 if(island.classList.contains('clock-only')&&Math.abs(width-132)<.08&&Math.abs(height-56)<.08){
  width=132;height=56;
 }
 const radius=parseFloat(style.borderBottomRightRadius)||24;
 const horn=island.classList.contains('alarming')?14:14+12*Math.max(0,Math.min(1,(height-56)/(284-56)));
 const edge=island.dataset.dock||'top';
 const cached=shellGeometryCache;
 if(!cached || cached.width!==width || cached.height!==height || cached.radius!==radius || cached.horn!==horn || cached.edge!==edge){
  shellGeometryCache={width,height,radius,horn,edge,geometry:shellGeometry(width,height,radius,horn,edge)};
 }
 return shellGeometryCache.geometry;
}
function renderVectorShell(g=currentShellGeometry()){
 const resized=!renderedGeometry || g.width!==renderedGeometry.width || g.height!==renderedGeometry.height;
 if(resized){
  $('shell-vector').setAttribute('viewBox',`0 0 ${g.width} ${g.height}`);
  $('shell-normalized').setAttribute('transform',`scale(${1/g.width} ${1/g.height})`);
 }
 const touching=islandContact&&!shellPressDepth&&!reducedMotion()&&island.classList.contains('clock-only')&&!island.classList.contains('open')&&!island.classList.contains('alarming');
 const depth=touching?Math.abs(islandContact)*.75:shellPressDepth;
 const shared=touching&&contactSnapshot&&g.width===132&&g.height===56&&shellGeometryCache?.radius===24&&shellGeometryCache.edge==='top'?contactSnapshot:null;
 const center=shared?shared.center:touching?g.closest(islandContact<0?0:g.width,g.height*.48).s:shellPressCenter*g.length;
 if(g!==renderedGeometry || depth!==renderedDepth || (depth && center!==renderedCenter)){
  $('shell-outline').setAttribute('d',shared?.path??shellPath(g,center,depth,touching?33:82));
  renderedGeometry=g;renderedDepth=depth;renderedCenter=center;
  islandSeam.sync();
 }
 if(!island.classList.contains('vector-shell'))island.classList.add('vector-shell');
 if(clockRevision!==null&&desktop?.reportClockOutline&&island.classList.contains('clock-only')){
  if(!clockRect||resized){
   clockRect=$('shell-vector').getBoundingClientRect();
   if(!clockRectFrame)clockRectFrame=requestAnimationFrame(()=>{clockRect=null;clockRectFrame=0;});
  }
  const rect=clockRect,path=$('shell-outline');
  const key=[clockRevision,rect.x,rect.y,rect.width,rect.height,innerWidth,innerHeight,path.getAttribute('d')].join('/');
  if(rect.width&&rect.height&&key!==clockSampleKey){
   const points=sampleClockOutline(path,g.width,g.height);
   if(!points.length)return;
   clockSampleKey=key;
   desktop.reportClockOutline(clockRevision,{left:rect.left,top:rect.top,width:rect.width,height:rect.height,viewportWidth:innerWidth,viewportHeight:innerHeight,points});
  }
 }
}
function resetShellPress(){
 shellPressActive=false;shellPressPointer=null;perimeterGesture=null;
 cancelAnimationFrame(shellPressFrame);shellPressFrame=null;depthMotion=null;shellPressDepth=0;
 document.querySelectorAll('.workspace-edge.pressed').forEach(e=>e.classList.remove('pressed'));
 renderVectorShell();
}
// Pressure and position share one frame so diagonal drags never draw an intermediate contour.
function requestShellFrame(){
 if(shellPressFrame!=null)return;
 shellLastFrame=performance.now();
 shellPressFrame=requestAnimationFrame(advanceShell);
}
function advanceShell(now){
 shellPressFrame=null;
 const geometry=currentShellGeometry();
 const dt=Math.max(0,Math.min(50,now-shellLastFrame));
 shellLastFrame=now;
 if(shellPressActive){
  const distance=contourDelta(shellPressCenter,shellPressTarget,1);
  shellPressCenter=Math.abs(distance)*geometry.length<.05?shellPressTarget:(shellPressCenter+distance*(1-Math.exp(-dt/26))+1)%1;
 }
 let finished;
 if(depthMotion){
  const {start,from,to,duration,onFinish}=depthMotion;
  const t=Math.max(0,Math.min(1,(now-start)/duration));
  shellPressDepth=t===1?to:from+(to-from)*(1-(1-t)**3);
  if(t===1){depthMotion=null;finished=onFinish;}
 }
 renderVectorShell(geometry);
 if(finished)finished();
 if(shellPressFrame==null && (depthMotion || (shellPressActive && shellPressCenter!==shellPressTarget)))shellPressFrame=requestAnimationFrame(advanceShell);
}
function animateShellDepth(to,duration,onFinish){
 depthMotion={from:shellPressDepth,to,duration,start:performance.now(),onFinish};
 requestShellFrame();
}
function shellPointerPoint(event,direction=1,axis='y'){
 const g=currentShellGeometry(),r=island.getBoundingClientRect();
 const x=event&&r.width?(event.clientX-r.left)/r.width*g.width:(axis==='y'?(direction>0?g.width:0):g.width/2);
 const y=event&&r.height?(event.clientY-r.top)/r.height*g.height:(axis==='x'?(direction>0?g.height:0):g.height/2);
 return {...g.closest(x,y),g};
}
function pressShell(direction,event,axis='y'){
 resetShellPress();if((!opened&&axis==='y')||dashboardOpen||reducedMotion()||pendingAlarms.size)return;
 const p=shellPointerPoint(event,direction,axis);shellPressCenter=shellPressTarget=p.s/p.g.length;shellPressActive=true;shellPressPointer=event?(event.pointerId??0):null;animateShellDepth(4,140);
}
function followShell(point){
 shellPressTarget=point.s/point.g.length;
 requestShellFrame();
}
function releaseShell(){
 if(!shellPressActive)return;
 shellPressActive=false;
 if(reducedMotion()||!opened||pendingAlarms.size){resetShellPress();return;}animateShellDepth(-.45,155,()=>animateShellDepth(0,135));
}
function syncWorkspacePullControl(){
 const edge=$('edge-bottom');if(!edge)return;const active=island.classList.contains('office-mode');
 edge.title=active?uiText('上拉返回普通展开'):uiText('下拉打开项目工作台');edge.setAttribute('aria-label',active?uiText('返回普通展开'):uiText('打开项目工作台'));
}
function cancelWorkspacePull(event){
 if(workspacePull&&event?.pointerId!==undefined&&workspacePull.id!==event.pointerId)return;
 const gesture=workspacePull;workspacePull=null;
 island.style.removeProperty('scale');
 island.classList.remove('workspace-pulling');island.style.removeProperty('--workspace-pull');$('edge-bottom')?.classList.remove('pressed');
 if(gesture)try{if(gesture.target.hasPointerCapture?.(gesture.id))gesture.target.releasePointerCapture(gesture.id);}catch{}
}
function returnWorkspaceCard(event){
 if(window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}
 if(!island.classList.contains('office-mode')||pendingAlarms.size)return;
 const rect=island.getBoundingClientRect(),style=getComputedStyle(island),scale=workspacePull?.zoom||parseFloat(style.zoom)||1,contracted=workspacePull?.moved&&!reducedMotion();
 const width=(parseFloat(style.getPropertyValue('--compact-width'))||462)/(parseFloat(style.getPropertyValue('--golden'))||.61803398875)*scale,height=(parseFloat(style.getPropertyValue('--expanded-height'))||284)*scale,left=rect.left+(rect.width-width)/2;
 const outside=event&&(event.clientX<left||event.clientX>left+width||event.clientY<rect.top||event.clientY>rect.top+height);
 window.dispatchEvent(new Event('island-workspace-suspend'));cancelWorkspacePull();cancelHoverTimers();
 // Transfer the displayed contraction to real bounds before the normal card transition.
 if(contracted){island.classList.add('workspace-pulling');island.style.width=rect.width/scale+'px';island.style.height=rect.height/scale+'px';void island.offsetWidth;}
 const assistantOrigin=assistantCardOrigin;showPage(page);island.style.removeProperty('width');island.style.removeProperty('height');
 if(assistantOrigin?.page===page){openFinancePanel(assistantOrigin.id,assistantOrigin.returnId);financeOrigin=assistantOrigin.financeOrigin;$(assistantOrigin.id).scrollTop=assistantOrigin.scroll;for(const [el,open]of assistantOrigin.details)el.open=open;assistantOrigin.focus?.focus({preventScroll:true});}
 // A bottom-edge release lands outside the smaller card. Hold this one return
 // until re-entry, then restore the usual leave-to-collapse behavior.
 workspacePullHold=!!outside;(assistantOrigin?.focus?.isConnected?assistantOrigin.focus:$('music-rhythm')).focus({preventScroll:true});reactCharacter('close');
}
function startWorkspacePull(target,event){
 if(!opened||!island.classList.contains('office-mode')||pendingAlarms.size||event.button!==0||event.isPrimary===false||window.officeInteractionBusy||window.islandSetupActive||workspacePull)return;
 const rect=island.getBoundingClientRect(),style=getComputedStyle(island),zoom=parseFloat(style.zoom)||1,w=parseFloat(style.width)||rect.width/zoom||1000,h=parseFloat(style.height)||rect.height/zoom||700;
 cancelHoverTimers();suppressPerimeterClick=false;
 workspacePull={id:event.pointerId??0,x:event.clientX,y:event.clientY,target,moved:false,zoom,w,h,travel:Math.max(100,Math.min(260,(rect.height||700)*.45))};
}
window.addEventListener('pointermove',event=>{
 const g=workspacePull;if(!g||g.id!==(event.pointerId??0))return;
 if(!(event.buttons&1)||pendingAlarms.size||!island.classList.contains('office-mode')){cancelWorkspacePull();return;}
 const up=g.y-event.clientY,dx=Math.abs(event.clientX-g.x);
 if(!g.moved){if(dx>8&&dx>Math.abs(up)||up< -8){cancelWorkspacePull();return;}if(up<6||up<=dx)return;g.moved=true;island.classList.add('workspace-pulling');try{g.target.setPointerCapture?.(g.id);}catch{}}
 event.preventDefault();
 const amount=Math.max(0,Math.min(.85,up/g.travel));
 if(!reducedMotion())island.style.scale=(1+(Math.min(748/g.w,1)-1)*amount)+' '+(1+(Math.min(284/g.h,1)-1)*amount);
 island.style.setProperty('--workspace-pull',String(amount));
});
window.addEventListener('pointerup',event=>{
 const g=workspacePull;if(!g||g.id!==(event.pointerId??0))return;
 const up=g.y-event.clientY,commit=up>=24&&up>Math.abs(event.clientX-g.x);suppressPerimeterClick=g.moved||commit;
 if(commit)returnWorkspaceCard(event);else cancelWorkspacePull();
});
window.addEventListener('pointercancel',cancelWorkspacePull);window.addEventListener('blur',cancelWorkspacePull);
island.addEventListener('pointerdown',event=>{
 if(event.target.closest('button,input,select,textarea,a,label,[contenteditable]:not([contenteditable=false]),[draggable=true],.ow-canvas-node,.ow-canvas-compose,.ow-task,.ow-tree-row'))return;
 // Native scrollbars keep their own drag behavior, even when hit on a blank viewport.
 const el=event.target,r=el.getBoundingClientRect();if((el.scrollHeight>el.clientHeight&&event.clientX>=r.right-16)||(el.scrollWidth>el.clientWidth&&event.clientY>=r.bottom-16))return;
 startWorkspacePull(island,event);
});
island.addEventListener('lostpointercapture',event=>{if(event.target===island)cancelWorkspacePull(event);});
island.addEventListener('click',event=>{if(suppressPerimeterClick&&event.detail&&!island.classList.contains('office-mode')){suppressPerimeterClick=false;event.preventDefault();event.stopImmediatePropagation();}},true);
function hasLedgerDraft(){
  return !$('ledger-form').inert && ledgerBaseline!==ledgerFields();
}
function startPerimeter(edge,direction,event,axis='y',corner=false){
 if(axis==='y'&&!pagingTarget(direction))return;
 if(hasLedgerDraft()){if(edge!==island)event.preventDefault();return;}
 if(event.button!==0||event.isPrimary===false||dashboardOpen||pendingAlarms.size)return;
 if(perimeterGesture&&perimeterGesture.id!==(event.pointerId??0))return;
 suppressPerimeterClick=false;pressShell(direction,event,axis);
 perimeterGesture={id:event.pointerId??0,x:event.clientX,y:event.clientY,direction,axis,corner,region:axis==='x'?'workspace':direction>0?'right':'left'};
 try{edge.setPointerCapture?.(event.pointerId);}catch{}
}
function activatePerimeter(region){
 if(pendingAlarms.size||dashboardOpen||hasLedgerDraft())return;
 if(region==='workspace'){resetShellPress();window.dispatchEvent(new Event('island-workspace-open'));}
 else $(region==='left'?'previous':'next').click();
}
function cancelPerimeter(){suppressPerimeterClick=true;resetShellPress();}
window.addEventListener('pointermove',event=>{
 const gesture=perimeterGesture;if(!gesture||gesture.id!==(event.pointerId??0))return;
 if(!(event.buttons&1)){cancelPerimeter();return;}
 const p=shellPointerPoint(event,gesture.direction,gesture.axis);const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;
 if(!gesture.locked&&Math.max(Math.abs(dx),Math.abs(dy))>=20)
  gesture.locked=gesture.axis==='x'&&Math.abs(dy)>=Math.abs(dx)?'workspace':gesture.axis==='y'?(gesture.direction<0?'left':'right'):p.region;
 gesture.region=gesture.locked||p.region;
 if(shellPressActive)followShell(p);
 document.querySelectorAll('.workspace-edge').forEach(e=>e.classList.toggle('pressed',p.region==='workspace'&&(e.id==='edge-bottom')===(p.ny>=0)));
});
window.addEventListener('pointerup',event=>{
 const gesture=perimeterGesture;if(!gesture||gesture.id!==(event.pointerId??0))return;
 const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y,moved=Math.hypot(dx,dy)>6,p=shellPointerPoint(event,gesture.direction,gesture.axis);
 perimeterGesture=null;releaseShell();document.querySelectorAll('.workspace-edge.pressed').forEach(e=>e.classList.remove('pressed'));
 if(moved||gesture.corner){const down=gesture.axis==='x'&&dy>24&&dy>Math.abs(dx);if(gesture.locked||p.distance<=28||down)activatePerimeter(gesture.locked||(down?'workspace':p.region));suppressPerimeterClick=true;}
});
window.addEventListener('pointercancel',cancelPerimeter);window.addEventListener('blur',cancelPerimeter);
// The rounded corners belong to the same contour, even outside the rectangular edge hit areas.
island.addEventListener('pointerdown',event=>{
 if(event.target.closest('button,input,textarea,select,a,[contenteditable=true]')||!opened)return;
 const p=shellPointerPoint(event);if(p.distance>18)return;startPerimeter(island,p.nx>=0?1:-1,event,Math.abs(p.nx)>Math.abs(p.ny)?'y':'x',true);
});

for (const [id, direction] of [['previous', -1], ['next', 1]]) {
  const edge = $(id);
  const feedback = document.createElement('span'); feedback.id = id + '-feedback'; feedback.className = 'edge-click-feedback'; feedback.setAttribute('aria-hidden', 'true'); edge.append(feedback);
  let clickAnimation;
  edge.addEventListener('pointerdown',event=>startPerimeter(edge,direction,event));
  edge.addEventListener('pointercancel',cancelPerimeter);
  edge.addEventListener('lostpointercapture',()=>{if(perimeterGesture)cancelPerimeter();});
  edge.addEventListener('keydown', event => { if (!event.repeat && ['Enter',' '].includes(event.key)) pressShell(direction); });
  edge.addEventListener('keyup', event => { if (['Enter',' '].includes(event.key)) releaseShell(); });
  edge.addEventListener('blur', () => { if (shellPressActive) resetShellPress(); });
  edge.addEventListener('click', event => {
    if(suppressPerimeterClick&&event.detail){suppressPerimeterClick=false;return;}
    if(hasLedgerDraft())return;
    const rect = edge.getBoundingClientRect();
    const y = event.detail && rect.height ? Math.max(0, Math.min(100, (event.clientY - rect.top) / rect.height * 100)) : 50;
    edge.style.setProperty('--edge-y', y + '%');
    clickAnimation?.cancel();
    const frames = reducedMotion()
      ? [{opacity:0},{opacity:.85,offset:.2},{opacity:0}]
      : [{opacity:0,transform:'translate(-50%,-50%) scale(.45)'},{opacity:.95,transform:'translate(-50%,-50%) scale(.85)',offset:.18},{opacity:.5,transform:'translate(-50%,-50%) scale(1.15)',offset:.5},{opacity:0,transform:'translate(-50%,-50%) scale(1.5)'}];
    clickAnimation = feedback.animate?.(frames, {duration:reducedMotion()?160:560,easing:'ease-out'});
    navigate(direction);
  });
}
for(const [id,direction] of [['edge-top',-1],['edge-bottom',1]]){
 const edge=document.createElement('button');edge.id=id;edge.className='workspace-edge';edge.title=uiText('下拉打开项目工作台');edge.setAttribute('aria-label',uiText('打开项目工作台'));island.append(edge);
 edge.addEventListener('pointerdown',event=>{if(id==='edge-bottom'&&island.classList.contains('office-mode')){startWorkspacePull(edge,event);return;}startPerimeter(edge,direction,event,'x');if(perimeterGesture)edge.classList.add('pressed');});
 edge.addEventListener('pointercancel',cancelPerimeter);
 edge.addEventListener('lostpointercapture',()=>{if(perimeterGesture)cancelPerimeter();if(workspacePull?.target===edge)cancelWorkspacePull();});
 edge.addEventListener('click',event=>{if(suppressPerimeterClick&&event.detail){suppressPerimeterClick=false;return;}if(id==='edge-bottom'&&island.classList.contains('office-mode')){if(!event.detail)returnWorkspaceCard();return;}activatePerimeter('workspace');});

}

document.querySelectorAll('.tabs [data-page]').forEach(b => b.addEventListener('click', () => showPage(b.dataset.page)));
document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => {
  processTick();
  if(b.dataset.mode === state.focus.mode) toggleTimer(state);
  else selectMode(state,b.dataset.mode);
  faceFlash=null; save(); renderTodos(); renderFocusTasks(); update();
}));
function paintFocusConfig(timing) {
  draftTiming=timing;syncFocusPresets();
  document.querySelectorAll('[data-timing]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.timing===timing)));
  $('focus-target').hidden=timing==='up';$('focus-minutes').disabled=timing==='up';
  $('focus-up-hint').hidden=timing!=='up';
}
function closeFocusConfig() {
  $('focus-config').classList.add('hidden');setFocusInert(false);syncSubviewHeader();$('timer-caption').focus();
}
$('timer-caption').onclick=()=>{
  if(state.activeFocus){
    const previous=JSON.parse(JSON.stringify(state)),finishing=state.activeFocus;
    if(!endFocusSession(state))return;
    if(!save()){state=previous;update();return;}
    void creditCompletedFocus(finishing);renderTodos();update();flashFace('complete');toast(uiText('本轮专注已记录'));return;
  }
  if(state.focus.running||state.activeFocus||state.focus.mode!=='focus')return;
  $('focus-minutes').value=String(state.settings.focus);paintFocusConfig(state.focus.timing || 'down');
  setFocusInert(true);revealSubview($('focus-config'));syncSubviewHeader();
  $('focus-config').querySelector('[aria-pressed="true"]').focus();
};
for(const b of document.querySelectorAll('[data-timing]'))b.onclick=()=>paintFocusConfig(b.dataset.timing);
function syncFocusPresets(){
  for(const b of document.querySelectorAll('[data-minutes]')){
    b.setAttribute('aria-label',b.dataset.minutes+uiText(' 分钟'));
    b.setAttribute('aria-pressed',String(b.dataset.minutes===$('focus-minutes').value));
  }
}
$('focus-minutes').oninput=syncFocusPresets;
for(const b of document.querySelectorAll('[data-minutes]'))b.onclick=()=>{$('focus-minutes').value=b.dataset.minutes;syncFocusPresets();};
$('focus-config').onsubmit=e=>{
  e.preventDefault();if(!configureFocus(state,draftTiming,$('focus-minutes').valueAsNumber))return;
  save();closeFocusConfig();update();$('focus-mode').focus();
};
let quickFromShortcut=false,quickWasOpen=false,quickDateOverride,quickFromPet=false;
window.addEventListener('island-pet-office',e=>{
  if(e.detail?.action!=='task'||window.islandSetupActive||taskDialogOpen()||window.islandOfficeNavigationBusy?.())return;
  quickFromPet=true;openQuickTask();
});
function paintQuickTask(){
  $('quick-task-error').textContent='';
  const item=parseQuickTask($('quick-task-text').value);
  const date=quickDateOverride===undefined?item.dueDate:quickDateOverride;
  $('quick-task-date').value=date||'';
  $('quick-task-preview').textContent=(item.rule?uiText(ruleLabel(item.rule))+' · ':'')+(date?dateCaption(date):uiText('未安排'))+(date&&item.dueTime?' '+displayDueTime(item.dueTime)+uiText(' 截止'):'');
  $('quick-task-now').disabled=!item.text||!!state.focus.returnTo||!!item.rule&&!recurrenceDue({rule:{...item.rule,startDate:date||undefined}},state.finance,dateKey());
}
// Keep the single-task field intact until the paste review is committed or dismissed.
let quickBatch = null;
const batchList = $('quick-task-batch');
function refreshBatchCount(){
  const count=batchList.querySelectorAll('input:checked').length;
  $('quick-task-save').textContent=uiText('记下 ')+count+uiText(' 项');
  $('quick-task-save').disabled=count===0;
  $('quick-task-error').textContent='';
}
function exitBatchReview(){
  if(!quickBatch)return;
  quickBatch=null;
  batchList.replaceChildren();
  batchList.hidden=true;
  $('quick-task-dialog').classList.remove('reviewing');
  $('quick-task-heading').textContent=uiText('快速记待办');
  $('quick-task-heading').htmlFor='quick-task-text';
  $('quick-task-back').hidden=true;
  $('quick-task-save').disabled=false;
  $('quick-task-save').textContent=uiText('记下');
  paintQuickTask();
}
$('quick-task-back').onclick=()=>{exitBatchReview();$('quick-task-text').focus();};
batchList.oninput=refreshBatchCount;
$('quick-task-text').addEventListener('paste',event=>{
  const field=event.currentTarget, paste=event.clipboardData?.getData('text/plain');
  if(!paste || !/[\r\n]/.test(paste) || quickBatch)return;
  const combined=field.value.slice(0,field.selectionStart)+paste+field.value.slice(field.selectionEnd);
  if(previewQuickLines(combined))event.preventDefault();
});
function previewQuickLines(combined){
  const lines=combined.split(/\r\n|[\r\n]/).map(line=>line.trim()).filter(Boolean);
  if(lines.length<2)return false;
  if(lines.length>10){$('quick-task-error').textContent=uiText('每次最多粘贴 10 项，请分段粘贴');return true;}
  const now=Date.now();
  quickBatch=lines.map(line=>{
    const box=/^(?:[-*+]\s*)?\[([ xX])\]\s*(.*)$/.exec(line);
    const task=parseQuickTask(box?box[2]:line,now);task.include=!box||box[1]===' ';
    if(quickDateOverride!==undefined){task.dueDate=quickDateOverride;if(!task.dueDate)task.dueTime='';}
    return task;
  });
  for(const [index,task] of quickBatch.entries()){
    const row=document.createElement('div'),check=document.createElement('input'),title=document.createElement('input'),when=document.createElement('small');
    row.className='quick-batch-row';check.type='checkbox';check.checked=task.include;
    check.setAttribute('aria-label',uiText('选择第 ')+(index+1)+uiText(' 项'));
    title.type='text';title.id='quick-batch-title-'+index;title.value=task.text;
    title.placeholder=uiText('待办名称');title.setAttribute('aria-label',uiText('第 ')+(index+1)+uiText(' 项名称'));
    when.id='quick-batch-date-'+index;when.textContent=[task.rule?uiText(ruleLabel(task.rule)):'',task.dueDate?dateCaption(task.dueDate):uiText('未安排'),displayDueTime(task.dueTime)].filter(Boolean).join(' ');
    title.setAttribute('aria-describedby',when.id);
    row.append(check,title,when);batchList.append(row);
    row.dataset.index=String(index);
    if(index){
     const join=document.createElement('button');join.type='button';join.textContent='↰';join.title=uiText('接上一行');join.setAttribute('aria-label',uiText('第 ')+(index+1)+uiText(' 行接上一行'));
     join.onclick=()=>{
      const prev=row.previousElementSibling;if(!prev)return;
      const earlier=quickBatch[Number(prev.dataset.index)],first=prev.querySelector('input[type=text]').value.trim();
      earlier.continuations=[...(earlier.continuations||[]),title.value.trim(),...(task.continuations||[])].filter(Boolean);
      if(!first)prev.querySelector('input[type=text]').value=title.value;
      let preview=prev.querySelector('.quick-joined');if(!preview){preview=document.createElement('small');preview.className='quick-joined';prev.append(preview);}preview.textContent=earlier.continuations.join('\n');
      row.remove();refreshBatchCount();prev.querySelector('input[type=text]').focus();
     };row.append(join);
    }
  }
  $('quick-task-heading').textContent=uiText('批量记待办');
  $('quick-task-heading').htmlFor='quick-batch-title-0';
  $('quick-task-dialog').classList.add('reviewing');
  $('quick-task-back').hidden=false;batchList.hidden=false;
  refreshBatchCount();batchList.querySelector('input').focus();return true;
}
function commitQuickBatch(){
  const items=[];
  for(const row of batchList.children){
    const [check,title]=row.querySelectorAll('input');
    if(!check.checked)continue;
    const text=title.value.trim();
    if(!text || text.length>140){$('quick-task-error').textContent=uiText('名称须为 1 至 140 字');title.focus();return;}
    const {continuations,...task}=quickBatch[Number(row.dataset.index)];
    const notes=continuations?[text,...continuations].join('\n'):'';
    if(notes.length>2000){$('quick-task-error').textContent=uiText('合并正文最多 2000 字，请分开记录');return;}
    items.push({...task,text,notes,contact:$('quick-contact').value.trim()});
  }
  if(!items.length)return;
  const previousTodos=state.todos,previousTemplates=state.dailyTemplates;
  const result=captureQuickTasks(state,items);
  if(!result.ok){$('quick-task-error').textContent=result.error;return;}
  if(!save()){state.todos=previousTodos;state.dailyTemplates=previousTemplates;$('quick-task-error').textContent=uiText('保存失败，请重试');return;}
  closeQuickTask();renderTodos();update();toast(uiText('已记下 ')+items.length+uiText(' 项待办'));
}
function openQuickTask(fromShortcut=false){
  if($('reschedule-dialog').open)return;
  const dialog=$('quick-task-dialog');
  if(!dialog.open){if(pendingAlarms.size)dismissAlarm({carryAll:true});quickFromShortcut=fromShortcut;quickWasOpen=opened;openIsland(true,false);dialog.showModal();}
  if(quickBatch){batchList.querySelector('input').focus();return;}
  $('quick-task-text').focus();paintQuickTask();
}
function closeQuickTask(handling=false){
  exitBatchReview();
  $('quick-task-dialog').close();
  ++quickClipToken;$('quick-contact').value='';$('quick-contact').hidden=true;$('quick-contact-toggle').setAttribute('aria-expanded','false');
  quickDateOverride=undefined;$('quick-task-text').value='';
  if(quickFromShortcut){if(!quickWasOpen&&!handling)openIsland(false,false);void desktop?.closeQuickTask?.(!handling);}
  if(!quickFromShortcut&&page==='todos')$('add-todo-prompt').focus({preventScroll:true});
  if(quickFromPet&&!handling){openIsland(false,false);if(strollEnabled&&dockPoint)pendingPetReturn='quick-task';}
  quickFromPet=false;quickFromShortcut=false;
  scheduleHoverClose();
}
function commitQuickTask(handling){
  if(!$('quick-task-dialog').open)return;
  if(quickBatch){if(!handling)commitQuickBatch();return;}
  const draft=parseQuickTask($('quick-task-text').value);
  if(!draft.text||draft.text.length>140){$('quick-task-error').textContent=uiText('请输入 1 至 140 字的任务名称');return;}
  if(quickDateOverride!==undefined){draft.dueDate=quickDateOverride;if(!draft.dueDate)draft.dueTime='';}
  draft.contact=$('quick-contact').value.trim();
  const prior=JSON.parse(JSON.stringify(state)),result=captureQuickTasks(state,[draft]);
  if(!result.ok){$('quick-task-error').textContent=result.error;return;}
  if(handling&&!result.todos.length){state=prior;return;}
  if(handling){const start=beginInsertedTask(state,result.todos[0].id);if(!start.ok){state=prior;$('quick-task-error').textContent=start.error;return;}}
  if(!save()){state=prior;$('quick-task-error').textContent=uiText('保存失败，请重试');return;}
  $('quick-task-text').value='';quickDateOverride=undefined;closeQuickTask(handling);renderTodos();update();
  if(handling){showPage('focus');openIsland(true,false);}else toast(uiText('待办已记下'));
}
$('quick-contact-toggle').onclick=()=>{
 const field=$('quick-contact');field.hidden=!field.hidden;
 $('quick-contact-toggle').setAttribute('aria-expanded',String(!field.hidden));
 if(!field.hidden)field.focus();
};
let quickClipToken=0;
$('quick-clipboard').onclick=async()=>{
 const token=++quickClipToken;
 try{
  const text=await (desktop?.office?.readClipboardText?.()??navigator.clipboard.readText());
  if(token!==quickClipToken||!$('quick-task-dialog').open||!text)return;
  if(quickBatch)exitBatchReview();
  if(!previewQuickLines(text)){
   $('quick-task-text').value=text.trim();paintQuickTask();
  }
 }catch{if(token===quickClipToken)$('quick-task-error').textContent=uiText('未能读取剪贴板，可直接粘贴');}
};
$('quick-task-date').onchange=()=>{quickDateOverride=$('quick-task-date').value||null;paintQuickTask();};
const placeDialog=$('pet-place-dialog');
let placeRequest=null,placeWasOpen=false;
desktop?.onPetPlaceName?.(({id})=>{
 if(!placeDialog.open)placeWasOpen=opened;
 placeRequest=id;$('pet-place-input').value='';$('pet-place-status').textContent='';
 openIsland(true,false);if(!placeDialog.open)placeDialog.showModal();$('pet-place-input').focus();
});
placeDialog.querySelector('form').addEventListener('submit',async event=>{
 event.preventDefault();const id=placeRequest;
 const saved=await desktop?.petQuietAction('save-place-name',{id,name:$('pet-place-input').value.trim()}).catch(()=>false);
 if(id!==placeRequest)return;
 if(saved){placeRequest=null;placeDialog.close();}
 else $('pet-place-status').textContent=uiText('保存失败，请换一个名称后重试');
});
$('pet-place-cancel').onclick=()=>placeDialog.close();
placeDialog.addEventListener('close',()=>{
 if(placeRequest!==null)void desktop?.petQuietAction('save-place-name',{id:placeRequest,name:null});
 placeRequest=null;if(!placeWasOpen)openIsland(false,false);scheduleHoverClose();
});
desktop?.onQuickTask?.(()=>openQuickTask(true));
$('quick-task-dialog').oncancel=e=>{e.preventDefault();if(quickBatch)$('quick-task-back').click();else closeQuickTask();};
$('quick-task-cancel').onclick=()=>closeQuickTask();
$('quick-task-text').oninput=paintQuickTask;
$('quick-task-form').onsubmit=e=>{e.preventDefault();commitQuickTask(false);};
$('quick-task-now').onclick=()=>commitQuickTask(true);
$('reset-timer').addEventListener('click', () => { processTick(); resetTimer(state); save(); renderTodos(); update(); });
let waterReceiptTimer;
function clearWaterReceipt() {
  clearTimeout(waterReceiptTimer);
  undoWater = null;
  $('undo-water').disabled = true;
  $('undo-water').hidden = true;
  $('add-water').querySelector('.water-caption').textContent = uiText('长按喝水');
}
function yesterdayWaterKey(){
 const day=new Date(state.water.date+'T12:00:00');day.setDate(day.getDate()-1);return dateKey(day);
}
function renderWaterHistory(){
 const date=$('water-history-date');date.max=yesterdayWaterKey();
 const ml=state.water.history?.[date.value];
 setText('water-history-total',Number.isInteger(ml)?waterAmount(ml):uiText('无记录'));
}
function closeWaterHistory(focus=false){
 if($('water-history').hidden)return;
 $('water-history').hidden=true;$('water-controls').hidden=false;
 if(focus)$('water-history-open').focus({preventScroll:true});
}
$('water-history-open').onclick=()=>{
 closeCustomWater();$('water-controls').hidden=true;$('water-history').hidden=false;
 $('water-history-date').value=yesterdayWaterKey();renderWaterHistory();$('water-history-date').focus();
};
$('water-history-date').oninput=renderWaterHistory;
$('water-history-close').onclick=()=>closeWaterHistory(true);
$('water-history').onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeWaterHistory(true);}};
window.addEventListener('island-route',()=>closeWaterHistory());
function closeCustomWater(focus=false){
 const form=$('water-custom-form');
 if(form.hidden)return;
 form.hidden=true;$('water-tools').hidden=false;
 if(focus)$('water-custom-open').focus({preventScroll:true});
}
function waterReceiptText(cups){
 return cups==null?uiText('已记 {0}',waterAmount(undoWater.ml)):uiText('{0} 杯 · {1}',cups,waterAmount(undoWater.ml));
}
function expireWaterReceipt(){
 const undo=$('undo-water'),add=$('add-water');
 if(undo===document.activeElement||add===document.activeElement||undo.matches(':hover')||add.matches(':hover')){
  waterReceiptTimer=setTimeout(expireWaterReceipt,8000);
 }else clearWaterReceipt();
}
function showWaterReceipt(cups) {
  clearTimeout(waterReceiptTimer);
  $('add-water').querySelector('.water-caption').textContent = waterReceiptText(cups);
  const undo=$('undo-water');undo.title=cups==null?uiText('撤销本次记录的 {0}',waterAmount(undoWater.ml)):uiText("撤销本次记录的 {0} 杯", cups);undo.setAttribute('aria-label',undo.title);
  undo.disabled = false;
  $('undo-water').hidden = false;
  waterReceiptTimer = setTimeout(expireWaterReceipt, 8000);
}
// Mouse, pen, touch and keyboard share one hold. A native click with no
// pointer or key sequence is the activation provided by assistive technology.
{
 const button = $('add-water');
 const holdMs = 600;
 button.style.setProperty('--water-hold-duration', holdMs + 'ms');
 let hold = null;

 function recordCup(session=null,milliliters) {
   processTick();
   const previous = {...state.water};
   if(addWater(state,Date.now(),milliliters)===false){
    const field=$('water-custom-ml');
    field.setCustomValidity(uiText('今日还可记录 {0}',waterAmount(20000-state.water.amount)));field.reportValidity();return false;
   }
   if (state.water.amount===previous.amount) {state.water=previous;return false;}
   if (!save()) { state.water = previous; update(); return false; }
   // Keep one undo baseline per gesture and day. A press spanning midnight
   // must not restore yesterday's consumption into today's tally.
   if(!session || session.undo?.date!==previous.date){
    undoWater={amount:previous.amount,date:previous.date,previousNextAt:previous.nextAt,ml:0};
    if(session){session.undo=undoWater;session.cups=0;}
   }else{
    undoWater=session.undo;
    if(previous.nextAt!==undoWater.appliedNextAt)undoWater.previousNextAt=previous.nextAt;
   }
   undoWater.appliedNextAt=state.water.nextAt;
   undoWater.ml+=state.water.amount-previous.amount;
   for(const r of meetingDesk?.book.rows||[])if(r.type==='water-due'&&r.status!=='done')meetingDesk.book.settle(r.id,'done');
   deferredAlarms.delete('water-due');removeReadingReminder('water-due');
   $('reminder-cup').hidden=true;
   update();
   flashFace('happy');
   return true;
 }
 const amountForm=$('water-custom-form'),amountField=$('water-custom-ml');
 $('water-custom-open').onclick=()=>{
  finishHold();$('water-tools').hidden=true;amountForm.hidden=false;
  const oz=state.settings.waterUnit==='oz';
  amountField.min=oz?'0.03':'1';amountField.max=String(volumeNumber(20000,state.settings.waterUnit));amountField.step=oz?'any':'1';
  amountField.setAttribute('aria-label',uiText('饮水量')+' ('+(oz?'US fl oz':'ml')+')');
  $('water-input-unit').textContent=oz?'US fl oz':'ml';
  amountField.setCustomValidity('');amountField.value=String(volumeNumber(state.settings.cup,state.settings.waterUnit));amountField.focus();amountField.select();
 };
 amountField.oninput=()=>amountField.setCustomValidity('');
 amountForm.onsubmit=e=>{
  e.preventDefault();if(amountForm.hidden||page!=='water'||!opened||!amountField.reportValidity())return;
  if(recordCup(null,millilitres(amountField.valueAsNumber,state.settings.waterUnit))){closeCustomWater();showWaterReceipt(null);$('undo-water').focus({preventScroll:true});}
 };
 $('water-custom-cancel').onclick=()=>closeCustomWater(true);
 amountForm.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeCustomWater(true);}};
 window.addEventListener('island-route',()=>closeCustomWater());
 $('reminder-cup').addEventListener('click',()=>{
   if($('reminder-cup').hidden||!opened||page!=='water')return;
   if(recordCup()){showWaterReceipt(1);$('undo-water').focus({preventScroll:true});}
 });
 function finishHold() {
   if (!hold) return;
   const {pointerId,timer,cups} = hold;
   hold = null;
   clearTimeout(timer);
   if (cups && undoWater?.date===state.water.date) showWaterReceipt(cups);
   button.classList.remove('water-filling');
   if (pointerId != null) {
     if (button.hasPointerCapture?.(pointerId)) button.releasePointerCapture(pointerId);
     pointerHolding = false;
   }
   scheduleHoverClose();
 }
 function beginHold(source) {
   if (hold || !opened || page !== 'water' || ($('expanded').inert || button.closest('.hidden'))) return;
   closeWaterHistory();closeCustomWater();
   const current = {...source,cups:0};
   hold = current;
   const fill = () => {
     if (hold !== current) return;
     if (!opened || page !== 'water' || settingsOpen || dashboardOpen || document.hidden ||
         island.classList.contains('office-mode') || $('expanded').inert || button.closest('.hidden')) { finishHold(); return; }
     if (!recordCup(current)) { finishHold(); return; }
     clearTimeout(waterReceiptTimer);
     $('undo-water').hidden = true;
     current.cups++;
     button.querySelector('.water-caption').textContent = waterReceiptText(current.cups);
     if(!reducedMotion())button.querySelector('.water-reading').animate?.([{transform:'translateY(0)'},{transform:'translateY(-2px)',offset:.4},{transform:'translateY(0)'}],{duration:200,easing:'ease-out'});
     current.timer = setTimeout(fill,holdMs);
   };
   button.classList.add('water-filling');
   current.timer = setTimeout(fill,holdMs);
   return true;
 }
 button.addEventListener('pointerdown', e => {
   if (e.button !== 0 || e.isPrimary === false || !beginHold({pointerId:e.pointerId})) return;
   button.setPointerCapture?.(e.pointerId);
 });
 window.addEventListener('pointermove', e => {
   if (!hold || hold.pointerId !== e.pointerId) return;
   const r = button.getBoundingClientRect();
   if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) finishHold();
 }, true);
 function endPointer(e) {
   if (hold && hold.pointerId === e.pointerId) finishHold();
 }
 for (const event of ['pointerup','pointercancel']) window.addEventListener(event, endPointer, true);
 button.addEventListener('lostpointercapture', endPointer);
 button.addEventListener('pointerleave', endPointer);
 button.addEventListener('contextmenu', e => e.preventDefault());
 button.addEventListener('keydown', e => {
   if (e.key === 'Escape' && hold) { e.preventDefault(); e.stopPropagation(); finishHold(); return; }
   if (e.key !== ' ' && e.key !== 'Enter') return;
   e.preventDefault();
   if (!e.repeat) beginHold({key:e.key});
 });
 button.addEventListener('keyup', e => {
   if (e.key !== ' ' && e.key !== 'Enter') return;
   e.preventDefault();
   if (hold?.key === e.key) finishHold();
 });
 button.addEventListener('click', e => {
   if (e.detail === 0 && !hold){closeWaterHistory();closeCustomWater();if(recordCup())showWaterReceipt(1);}
 });
 window.addEventListener('island-route',finishHold);
 button.addEventListener('blur', finishHold);
 window.addEventListener('blur', finishHold);
 document.addEventListener('visibilitychange', () => { if (document.hidden) finishHold(); });
}
$('water-delay').onclick=()=>{
 if(!state.water.enabled||state.water.amount>=state.settings.goal)return;
 const previous=state.water.nextAt;
 state.water.nextAt=waterReminderAt(state,Math.max(Date.now(),previous||0)+10*60000);
 if(!save()){state.water.nextAt=previous;return;}
 deferredAlarms.delete('water-due');removeReadingReminder('water-due');update();toast(uiText('下次饮水提醒已推迟 10 分钟'));
};
$('undo-water').addEventListener('click', () => {
  processTick();
  if (!undoWater || undoWater.date !== state.water.date) return;
  const before={...state.water};
  state.water.amount=undoWater.amount;
  if(state.water.enabled&&state.water.nextAt===undoWater.appliedNextAt){
   state.water.nextAt=undoWater.previousNextAt;
  }
  if (!save()) { state.water=before;update();return; }
  clearWaterReceipt();
  update();
  $('add-water').focus({preventScroll:true});
});
$('water-enabled').addEventListener('change', e => { if(undoWater)undoWater.appliedNextAt=undefined;setWaterEnabled(state, e.target.checked);if(!e.target.checked)expireReminder('water-due'); save(); update(); if (e.target.checked && !state.settings.notifications) toast(desktop ? uiText('提醒已开启。系统通知可在设置中打开。') : uiText('已开启页内提醒。需保持网页打开，后台可能延迟。'), 6000); });
$('todo-form').addEventListener('submit', e => {
  e.preventDefault(); const text = $('todo-input').value.trim();
  if (!text) return;

  const prior=JSON.parse(JSON.stringify(state));
  const result = todoView === 'daily' ? saveDailyTemplate(state, text, editingTemplateId,Date.now(),ruleDraft,historyDraft,$('repeat-estimate').value===''?null:Number($('repeat-estimate').value)) : addTodo(state, text, $('todo-due-date').value || null); if (!result.ok) { toast(result.error); return; } if(!save()){state=prior;return;} $('todo-input').value = ''; if(!reducedMotion() && !pendingAlarms.size)flashFace('smile',500); closeTodoEditor();
});
function paintTrash(){
 const list=$('task-trash-list');list.replaceChildren();
 if(!state.taskTrash.length){list.textContent=uiText('回收站为空');return;}
 for(const batch of [...state.taskTrash].reverse()){
  const row=document.createElement('div'),label=document.createElement('span'),restore=document.createElement('button');
  const names=batch.items.map(r=>r.task.text).join(' · ');row.className='recovery-row';label.textContent=names;
  restore.type='button';restore.textContent=uiText('恢复');restore.setAttribute('aria-label',uiText('恢复 {0}',names));
  restore.onclick=()=>{const result=window.islandCore.action('restore-trash',{id:batch.id});$('task-trash-status').textContent=result.ok?uiText('已恢复 {0} 项任务',batch.items.length):uiText(result.error);paintTrash();($('task-trash-list').querySelector('button')||$('task-trash-dialog').querySelector('button')).focus();};
  row.append(label,restore);list.append(row);
 }
}
$('task-trash-open').onclick=()=>{paintTrash();$('task-trash-status').textContent='';$('task-trash-dialog').showModal();};
$('task-trash-dialog').addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();$('task-trash-dialog').close();}});
$('task-trash-dialog').addEventListener('close',()=>$('task-trash-open').focus());
$('clear-done').addEventListener('click', () => { window.islandCore.action('clear-done',{}); });
$('add-todo-prompt').addEventListener('click', () => todoView==='daily'?openTodoEditor():openQuickTask());
for (const view of ['today', 'all']) $('todo-view-' + view).addEventListener('click', () => {
  if(todoEditorOpen){todoEditorOrigin=null;dailyCalendarOrigin=false;closeTodoEditor();}
  if(view!==todoView){
    const order=['today','all','daily'],direction=order.indexOf(view)>order.indexOf(todoView)?1:-1;
    todoView=view;renderTodos();shiftTaskView($('todo-list'),direction);
  }
  $('todo-view-'+view).focus();
});
$('todo-show-all').addEventListener('click', () => { todoView = 'all'; renderTodos(); $('todo-view-all').focus(); });
$('schedule-undated-today').addEventListener('click', () => {
  const today = dateKey();
  for (const todo of state.todos) if (!todo.done && !todo.dueDate) todo.dueDate=today;
  save(); renderTodos(); $('add-todo-prompt').focus();
  if (!storageIssue) toast(uiText('未安排的待办已放到今天，日历已同步。'));
});
document.querySelectorAll('[data-settings]').forEach(button => button.addEventListener('click', openSettings));
function closeSettings(){if(!petOptions.hidden){showPetOptions(false);$('panel-title').textContent=uiText('灵动岛设置');$('pet-options-open').focus();return;}if(settingsReturnToOffice){settingsReturnToOffice=false;settingsOpen=false;window.dispatchEvent(new Event('island-workspace-return'));}else {const waterOnly=$('panel-settings').classList.contains('water-only');showPage(page);if(waterOnly)document.querySelector('[data-settings=water]').focus({preventScroll:true});}}
function backFromSubview(){if(window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}if(document.querySelector('.panel:not(.hidden) .finance-editor:not(.hidden)')){closeFinanceEditors();return;}if(dashboardOpen){closeDashboard();return;}if(settingsOpen){closeSettings();return;}
  if(page==='music'&&shelfPlaybackOrigin){
    const {id,scroll}=shelfPlaybackOrigin;
    showPage('files');
    const list=$('file-list'),button=list.querySelector('[data-shelf-id="'+id+'"] .file-play');
    list.scrollTop=scroll;
    (button||$('shelf-find')).focus({preventScroll:true});
    button?.scrollIntoView?.({block:'nearest',inline:'nearest'});
    return;
  }
  if(page==='focus'&&!$('focus-config').classList.contains('hidden')){closeFocusConfig();return;}if(page==='focus'&&focusPickerOpen){closeFocusPicker();$('open-focus-tasks').focus();return;}if(page==='focus'&&!$('focus-history').classList.contains('hidden')){closeFocusRecords();$('open-focus-records').focus();return;}if(page==='calendar'&&dailyCalendarOrigin){dailyCalendarOrigin=false;calendarAgendaOpen=false;showPage('todos');todoView='daily';renderTodos();syncSubviewHeader();$('daily-open-calendar').focus();return;}if(page==='calendar'&&calendarAgendaOpen){calendarAgendaOpen=false;renderCalendar();$('calendar-agenda-open').focus();return;}if(page==='todos'&&todoEditorOpen){closeTodoEditor();return;}if(page==='todos'&&todoView==='daily'){
    if(historyOpen){historyOpen=historyOpen==='ignored';renderTodos();syncSubviewHeader();$(historyOpen?'repeat-ignored':'repeat-history').focus();}
    else{todoView='today';renderTodos();syncSubviewHeader();window.dispatchEvent(new Event('island-recurring-back'));}
    return;
  }showPage(page);}
$('music-rhythm').addEventListener('click', openDashboard);
$('open-settings').addEventListener('click', openSettings); $('back-settings').addEventListener('click', backFromSubview);
$('save-settings').addEventListener('click', () => {
  const waterOnly=$('panel-settings').classList.contains('water-only');
  const fields=waterOnly?['cup','goal','interval']:['focus','rest','cup','goal','interval'];
  for (const key of fields) { const input = $(`setting-${key}`); if (!input.checkValidity() || !input.value) { input.reportValidity(); input.focus(); return; } }
  const oldInterval = state.settings.interval,oldWorkOnly=state.water.workOnly;
  state.water.workOnly=$('setting-water-work').checked;
  state.settings.waterUnit=$('setting-water-unit').value;
  if(!waterOnly){state.settings.weekStart=$('setting-week-start').value;state.settings.timeFormat=$('setting-time-format').value;lastHeaderMinute='';}
  for (const key of fields) {
    const value=Number($(`setting-${key}`).value);
    state.settings[key]=['cup','goal'].includes(key)?millilitres(value,state.settings.waterUnit):value;
  }
  if(!waterOnly)state.settings.notifications = Boolean(desktop && $('setting-notifications').checked);
  if (!waterOnly && !state.focus.running && !state.activeFocus) resetTimer(state);
  if ((oldInterval !== state.settings.interval || oldWorkOnly !== state.water.workOnly) && state.water.enabled) setWaterEnabled(state, true);
  save(); closeSettings(); toast(storageIssue ? uiText('设置已应用，但未能保存。') : uiText('设置已保存'));
});
document.addEventListener('keydown', e => {
  if(e.defaultPrevented||e.isComposing||e.keyCode===229||taskDialogOpen())return;
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||(e.repeat&&['ArrowLeft','ArrowRight','Escape'].includes(e.key)))return;
  const editing = ['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
  if(e.key==='Escape'&&!$('usage-settings').classList.contains('hidden')){closeUsageSettings();return;}
  if(e.key==='Escape'&&document.querySelector('.finance-editor:not(.hidden)')){closeFinanceEditors();return;}
  if(e.key==='Escape'){if(dashboardOpen||settingsOpen||(page==='music'&&shelfPlaybackOrigin)||(page==='focus'&&(!$('focus-config').classList.contains('hidden')||focusPickerOpen||!$('focus-history').classList.contains('hidden')))||(page==='calendar'&&calendarAgendaOpen)||(page==='todos'&&(todoEditorOpen||todoView==='daily')))backFromSubview();else if(opened)foldByUser();}
  if(!dashboardOpen&&page==='focus'&&focusPickerOpen&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const options=[...$('focus-task-options').querySelectorAll('button')],i=options.indexOf(document.activeElement);options[(i+(e.key==='ArrowDown'?1:-1)+options.length)%options.length]?.focus();return;}
  if(!$('back-settings').classList.contains('hidden')||!$('usage-settings').classList.contains('hidden'))return;
  if (opened && !editing && !settingsOpen && !dashboardOpen && e.key === 'ArrowRight') { e.preventDefault(); navigate(1); }
  if (opened && !editing && !settingsOpen && !dashboardOpen && e.key === 'ArrowLeft') { e.preventDefault(); navigate(-1); }
});
window.addEventListener('focus', processTick);
const resumeSubscription=desktop?.onResume?.(()=>{editorPeek.reset();processTick();window.dispatchEvent(new Event('island-resume'));});
window.addEventListener('beforeunload',()=>resumeSubscription?.(),{once:true});
document.addEventListener('visibilitychange', () => { if (!document.hidden) processTick(); });
applyPetProgress(growthStore.snapshot());
renderTodos(); showPage(page); updateStorageLabel(); processTick(); if(legacyBackup||completionBackup)save(); setInterval(processTick, 1000);
if (storageIssue) toast(uiText('存储无法读取，已使用默认设置。'), 6000);
// Start collapsed, matching the reference. Mouse hover, click or keyboard opens it.

// Quota is ephemeral and deliberately separate from persisted/exported state.
const quotaBridge = desktop?.quota;
let quotaState = {status:'disconnected', account:null, buckets:[], updatedAt:null, refreshing:false};
let quotaBucketId = '', quotaOperation = 0, quotaEvents = 0, quotaBusy = false;
const quotaLabels = {disconnected:uiText('未连接'),connecting:uiText('连接中'),ready:uiText('已更新'), 'missing-cli':uiText('未找到 Codex'), 'signed-out':uiText('请先登录 Codex'), 'api-key':uiText('API 密钥模式'),unsupported:uiText('当前版本不支持'),unavailable:uiText('暂不可用'),error:uiText('读取失败')};
function quotaMessage(state) {
  const message = quotaText(state.message);
  if (state.failure && message.includes('：')) {
    const [step, reason] = message.split('：');
    return uiText('{0}：{1}', uiText(step), uiText(reason));
  }
  return uiText(message);
}
const quotaText = value => typeof value === 'string' ? value.slice(0,500) : '';
function quotaTime(value, seconds = false) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '未知';
  const date = new Date(value * (seconds ? 1000 : 1));
  return Number.isNaN(date.getTime()) ? '未知' : date.toLocaleString([], {month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
}
function quotaPercent(value) { return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? `${Math.round(value * 10) / 10}%` : '未知'; }
function setQuotaPicker(open, focus = true) {
  const toggle = $('quota-bucket-toggle'), menu = $('quota-bucket');
  open = open && !toggle.classList.contains('hidden');
  toggle.setAttribute('aria-expanded', String(open));
  menu.classList.toggle('hidden', !open);
  toggle.closest('.quota-detail').classList.toggle('choosing-bucket', open);
  if (focus) {
    if (open) (menu.querySelector('[aria-checked="true"]') || menu.firstElementChild)?.focus();
    else toggle.focus();
  }
}
function renderQuota() {
  const s = quotaState, buckets = Array.isArray(s.buckets) ? s.buckets : [];
  const stale = s.status !== 'ready' && buckets.length > 0;
  const busy = quotaBusy || s.refreshing || s.status === 'connecting';
  const stepNames = {discovery:uiText('查找组件'),initialize:uiText('连接组件'),account:uiText('读取账号'),limits:uiText('读取额度')};
  $('panel-ai').dataset.quotaState = stale ? 'stale' : s.status;
  $('panel-ai').classList.toggle('quota-idle',Boolean(quotaBridge) && s.status==='disconnected' && !busy && !stale);
  $('panel-ai').classList.toggle('stale',stale);
  $('panel-ai').classList.toggle('quota-connected',s.status==='ready');
  $('panel-ai').classList.toggle('quota-warning',s.ordinaryUsageAllowed===false);
  $('quota-summary').textContent=s.status==='ready'?quotaText(s.account?.planType).toUpperCase():'';
  $('quota-refresh').title=uiText('连接本机 Codex 账号，连接后每分钟更新额度');
  $('quota-account-toggle').classList.toggle('hidden',!s.account);
  if(!s.account)$('quota-account-toggle').setAttribute('aria-expanded','false');
  const identityOpen=$('quota-account-toggle').getAttribute('aria-expanded')==='true';
  $('quota-identity').classList.toggle('hidden',!identityOpen);$('quota-summary').classList.toggle('hidden',identityOpen);
  $('quota-account-toggle').textContent=identityOpen?uiText('收起详情'):uiText('账号详情');
  $('quota-status').textContent = !quotaBridge ? uiText('仅桌面版可连接') : stale ? uiText('上次数据 · 已过期') : (quotaLabels[s.status] || uiText('暂不可用'));
  $('quota-account').textContent = s.account ? quotaText(s.account.email) || uiText('账号信息未提供') : uiText('连接后显示账号');
  $('quota-account').title = $('quota-account').textContent;
  $('quota-account-meta').textContent = s.account ? [quotaText(s.account.planType),quotaText(s.account.workspaceName)].filter(Boolean).join(' · ') : uiText('无需另外安装 CLI');
  $('quota-account-meta').title = $('quota-account-meta').textContent;
  $('quota-version').textContent = s.cliVersion ? (s.connectionSource === 'desktop' ? uiText('桌面版组件') : uiText('独立 CLI')) : uiText('桌面版优先');
  $('quota-version').title = s.cliVersion ? uiText("组件版本 {0}", quotaText(s.cliVersion)) : uiText('优先使用已安装的 Codex 桌面组件');
  $('quota-detail-title').textContent = !quotaBridge ? uiText('请在灵动岛桌面版连接') : stale ? uiText('上次额度 · 已过期') : s.status === 'ready' ? uiText('剩余额度') : busy ? uiText('正在读取额度') : s.failure?.code === 'timeout' ? uiText("{0}超时", stepNames[s.failure.step] || '连接') : s.status === 'error' ? uiText('暂时无法读取') : s.status === 'disconnected' ? uiText('连接你的 Codex') : quotaLabels[s.status] || uiText('暂不可用');
  $('quota-step').textContent = busy ? s.status==='ready'?uiText('更新中'):stepNames[s.step] || uiText('连接中') : '';
  $('quota-message').textContent = !quotaBridge ? uiText('请在桌面应用中连接本机 Codex；浏览器不读取账号或额度。') : quotaMessage(s) || (s.status === 'disconnected' ? uiText('点击连接，读取本机 Codex 登录账号的额度。') : s.status === 'ready' ? uiText('最近一次读取结果；用量可能随后变化。') : uiText('暂时无法读取额度，请检查本机 Codex。'));
  $('quota-message').classList.toggle('context-note',Boolean(quotaBridge)&&s.status==='disconnected');
  $('quota-refresh').disabled = !quotaBridge || quotaBusy || Boolean(s.refreshing) || s.status === 'connecting';
  $('quota-refresh').textContent = busy ? uiText('读取中…') : s.status === 'disconnected' ? uiText('连接额度') : s.status === 'error' ? uiText('重试') : uiText('刷新');
  $('quota-disconnect').textContent = busy ? uiText('取消') : uiText('断开');
  $('quota-disconnect').disabled = !quotaBridge || (s.status === 'disconnected' && !quotaBusy);
  const menu = $('quota-bucket'), focusedId = menu.contains(document.activeElement) ? document.activeElement.dataset.bucketId : null;
  const pickerOpen = $('quota-bucket-toggle').getAttribute('aria-expanded') === 'true';
  menu.replaceChildren();
  let index = buckets.findIndex(b=>b.id === quotaBucketId); if(index < 0) index = 0;
  quotaBucketId = buckets[index]?.id || '';
  const poolName = (bucket, i) => quotaText(bucket.name) || quotaText(bucket.id) || uiText('额度池 {0}', i+1);
  for (const [i,bucket] of buckets.entries()) {
    const option = document.createElement('button'); option.type = 'button'; option.tabIndex = -1;
    option.dataset.bucketId = bucket.id; option.setAttribute('role','menuitemradio'); option.setAttribute('aria-checked',String(i === index));
    option.textContent = poolName(bucket,i); option.title = option.textContent;
    option.addEventListener('click', () => { quotaBucketId = bucket.id; setQuotaPicker(false); renderQuota(); });
    menu.append(option);
  }
  const selectedName = buckets[index] ? poolName(buckets[index], index) : '';
  $('quota-bucket-name').textContent = selectedName; $('quota-bucket-toggle').title = selectedName;
  $('quota-bucket-single').textContent = selectedName; $('quota-bucket-single').title = selectedName;
  $('quota-bucket-toggle').classList.toggle('hidden',buckets.length < 2);
  $('quota-bucket-single').classList.toggle('hidden',buckets.length !== 1);
  $('quota-bucket-label').classList.toggle('hidden',!buckets.length);
  setQuotaPicker(pickerOpen && buckets.length > 1, false);
  if (focusedId !== null) {
    if (buckets.length > 1) (Array.from(menu.children).find(option=>option.dataset.bucketId === focusedId) || menu.children[index])?.focus();
    else ($('quota-refresh').disabled ? $('quota-disconnect') : $('quota-refresh')).focus();
  }
  $('quota-windows').replaceChildren();
  const bucket = buckets[index];
  for (const [key,label] of [['primary','主要窗口'],['secondary','次要窗口']]) {
    const windowData = bucket?.[key]; if (!windowData) continue;
    const row = document.createElement('div'); row.className = 'quota-window';
    const heading = document.createElement('strong'); heading.className = 'sr-only'; heading.textContent = uiText("已用 {0} · 剩余 {1}", quotaPercent(windowData.usedPercent), quotaPercent(windowData.remainingPercent));
    const reset = document.createElement('small'); const mins = windowData.windowDurationMins;
    const duration = typeof mins === 'number' && Number.isFinite(mins) && mins > 0 ? mins % 1440 === 0 ? `${mins/1440} 天` : mins % 60 === 0 ? `${mins/60} 小时` : `${mins} 分钟` : label;
    reset.textContent = uiText("重置 {0}", quotaTime(windowData.resetsAt,true));
    const top = document.createElement('div'); top.className = 'quota-window-top';
    top.append(Object.assign(document.createElement('span'),{textContent:duration+uiText('窗口')}),Object.assign(document.createElement('b'),{textContent:quotaPercent(windowData.remainingPercent)}));
    const meter = document.createElement('div'); meter.className = 'quota-meter';
    const remaining = windowData.remainingPercent;
    if (typeof remaining === 'number' && Number.isFinite(remaining) && remaining >= 0) {
      meter.setAttribute('role','progressbar'); meter.setAttribute('aria-label',uiText("{0}窗口剩余额度", duration)); meter.setAttribute('aria-valuemin','0'); meter.setAttribute('aria-valuemax','100'); meter.setAttribute('aria-valuenow',String(Math.min(100,remaining)));
      const fill = document.createElement('i'); fill.style.width = `${Math.min(100,remaining)}%`; meter.append(fill);
      if(remaining<=20)row.classList.add('low');
    } else meter.classList.add('hidden');
    row.append(heading,top,meter,reset); $('quota-windows').append(row);
  }
  if (bucket && !$('quota-windows').children.length) { const empty = document.createElement('small'); empty.textContent = uiText('此额度池未提供用量窗口。'); $('quota-windows').append(empty); }
  $('quota-updated').textContent = s.updatedAt != null ? uiText("{0}更新于 {1} · 本地时间", stale ? '过期数据，仅供参考 · ' : '', quotaTime(s.updatedAt)) : '';
}
$('quota-account-toggle').addEventListener('click',()=>{$('quota-account-toggle').setAttribute('aria-expanded',String($('quota-account-toggle').getAttribute('aria-expanded')!=='true'));renderQuota();});
function acceptQuota(snapshot) { if (snapshot && typeof snapshot === 'object') quotaState = snapshot; renderQuota(); }
async function requestQuota(method) {
  const operation = ++quotaOperation, eventVersion = quotaEvents; quotaBusy = true; renderQuota();
  try { const snapshot = await quotaBridge[method](); if (operation === quotaOperation && eventVersion === quotaEvents) acceptQuota(snapshot); }
  catch { if (operation === quotaOperation && eventVersion === quotaEvents) acceptQuota({...quotaState,status:'error',refreshing:false,message:uiText('无法读取本机 Codex，请稍后重试。')}); }
  finally { if (operation === quotaOperation) { quotaBusy = false; renderQuota(); } }
}
$('quota-refresh').addEventListener('click', () => { if (quotaBridge && !quotaBusy) void requestQuota('refresh'); });
$('quota-disconnect').addEventListener('click', () => { if (quotaBridge) void requestQuota('disconnect'); });
$('quota-bucket-toggle').addEventListener('click', () => setQuotaPicker($('quota-bucket-toggle').getAttribute('aria-expanded') !== 'true'));
$('quota-bucket-label').addEventListener('keydown', e => {
  const options = Array.from($('quota-bucket').children), index = options.indexOf(document.activeElement);
  if (['ArrowDown','ArrowUp','Home','End','Escape','ArrowLeft','ArrowRight'].includes(e.key)) {
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { setQuotaPicker(false); return; }
    if (['ArrowLeft','ArrowRight'].includes(e.key)) return;
    if (index < 0) { setQuotaPicker(true); return; }
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length-1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  }
});
$('quota-bucket-label').addEventListener('focusout', e => { if (e.relatedTarget && !$('quota-bucket-label').contains(e.relatedTarget)) setQuotaPicker(false, false); });
document.addEventListener('click', e => { if (!$('quota-bucket-label').contains(e.target)) setQuotaPicker(false, false); });
renderQuota();
if (quotaBridge) {
  const unsubscribe = quotaBridge.onUpdate(snapshot => { quotaEvents++; acceptQuota(snapshot); });
  // Reading cached state never starts a connection. Only the button above does.
  const eventVersion = quotaEvents, operationVersion = quotaOperation;
  Promise.resolve().then(() => quotaBridge.getState()).then(snapshot => { if (quotaEvents === eventVersion && quotaOperation === operationVersion) acceptQuota(snapshot); }).catch(() => {});
  window.addEventListener('beforeunload', () => { quotaOperation++; if (typeof unsubscribe === 'function') unsubscribe(); }, {once:true});
}

let priorityRenderKey = '', priorityDragId = null, priorityRevision=-1;
const priorityLabels = {unassigned:'待分配',schedule:'重要 · 不紧急',do:'重要 · 紧急',later:'不重要 · 不紧急',delegate:'不重要 · 紧急'};
function switchDashboardView(priority, weekly = false, usage = false) {
  dismissTooltip();
  const view=usage?'usage':weekly?'weekly':priority?'priority':'summary';
  const changed=$('today-dashboard').dataset.view!==view;
  $('today-dashboard').dataset.view=view;
  $('today-dashboard').scrollTop = 0;
  $('today-dashboard').classList.toggle('usage-view',usage);
  $('usage-board').classList.toggle('hidden',!usage);$('usage-board').inert=!usage;
  $('dashboard-usage-tab').setAttribute('aria-pressed',String(usage));
  $('panel-title').textContent=usage?uiText('软件使用看板'):uiText('今日看板');
  $('priority-feedback').classList.toggle('hidden',!priority);
  $('today-dashboard').classList.toggle('weekly-view',weekly);
  $('weekly-board').classList.toggle('hidden',!weekly);
  $('dashboard-weekly-tab').setAttribute('aria-pressed',String(weekly));
  $('today-dashboard').classList.toggle('priority-view',priority);
  $('priority-board').classList.toggle('hidden',!priority);
  $('dashboard-summary-tab').setAttribute('aria-pressed',String(!priority && !weekly && !usage));
  $('dashboard-priority-tab').setAttribute('aria-pressed',String(priority));
  renderDashboard();
  if(changed)revealSubview(usage?$('usage-board'):weekly?$('weekly-board'):priority?$('priority-board'):document.querySelector('.dashboard-journey'));
  updateStorageLabel();
}
$('dashboard-summary-tab').addEventListener('click',()=>switchDashboardView(false));
$('dashboard-priority-tab').addEventListener('click',()=>switchDashboardView(true));
$('dashboard-usage-tab').addEventListener('click',()=>switchDashboardView(false,false,true));
let lastPriorityMove=null;
const priorityUndo=document.createElement('button');
priorityUndo.id='priority-undo';priorityUndo.type='button';priorityUndo.textContent=uiText('撤销');

function classifyPriorityTask(id,target){
  const previous=priorityPlan(state).placements.find(item=>item.taskId===id)?.quadrant || null;
  if(previous===target || !placeTask(state,id,target)){finishPriorityDrag(undefined,true);return;}
  lastPriorityMove={id,previous,target};
  commitPriority('已移到'+priorityLabels[target || 'unassigned']);
}
function clearPriorityUndo(){
  lastPriorityMove=null;
  priorityUndo.remove();
}
function updatePriorityUndo(plan,pending){
  if(!lastPriorityMove)return;
  const {id,target}=lastPriorityMove,task=pending.find(item=>item.id===id);
  const quadrant=plan.placements.find(item=>item.taskId===id)?.quadrant || null;
  if(!task || quadrant!==target){clearPriorityUndo();return;}
  const heading=$('priority-'+(target || 'inbox')).previousElementSibling;
  priorityUndo.title=uiText('撤销归类：')+task.text;
  priorityUndo.setAttribute('aria-label',priorityUndo.title);
  if(priorityUndo.parentNode!==heading)heading.append(priorityUndo);
}
priorityUndo.addEventListener('click',()=>{
  const plan=priorityPlan(state),pending=state.todos.filter(item=>!item.done);
  updatePriorityUndo(plan,pending);
  if(!lastPriorityMove)return;
  const {id,previous}=lastPriorityMove;
  if(!placeTask(state,id,previous)){clearPriorityUndo();return;}
  clearPriorityUndo();
  const zone=previous || 'inbox';
  const placements=new Map(priorityPlan(state).placements.map(item=>[item.taskId,item.quadrant]));
  const index=pending.filter(item=>(placements.get(item.id) || null)===previous).findIndex(item=>item.id===id);
  taskPager.at('priority|'+zone,index,priorityPageSize);
  commitPriority('已撤销归类，回到'+priorityLabels[previous || 'unassigned']);
  const row=Array.from($('priority-'+zone).querySelectorAll('.priority-task')).find(item=>item.dataset.taskId===id);
  row?.querySelector('summary')?.focus({preventScroll:true});
  row?.scrollIntoView?.({block:'nearest',inline:'nearest'});
});

function commitPriority(message) {
  finishPriorityDrag(undefined,true);save();renderPriorityBoard();$('priority-feedback').textContent=storageIssue?uiText('保存失败，本次排序仅在当前窗口有效'):message;
}
function finishPriorityDrag(event,inside){
  if(!priorityDragActive)return;
  clearPageEdge();
  priorityDragActive=false;priorityDragId=null;prioritySource=null;pointerHolding=false;
  if(visitedDragPages.size){
    priorityRenderKey='';
    if(inside!==true)for(const page of visitedDragPages.values())taskPager.at(page.key,page.offset,priorityPageSize);
  }
  if(typeof inside==='boolean')pointerInside=inside;
  else if(Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY)){
    const r=island.getBoundingClientRect();pointerInside=event.clientX>=r.left&&event.clientX<r.right&&event.clientY>=r.top&&event.clientY<r.bottom;
  }
  $('priority-board').querySelectorAll('.dragging,.drop-target').forEach(el=>el.classList.remove('dragging','drop-target'));
  renderPriorityBoard();
  if(inside!==true)for(const [list,page] of visitedDragPages)list.scrollTop=page.scroll;
  visitedDragPages.clear();scheduleHoverClose();
}
// Native HTML dragging emits pointercancel/pointerleave and suppresses pointerup.
// Track its own lifecycle, including a drop outside the island or an Escape cancel.
window.addEventListener('dragend',finishPriorityDrag,true);
window.addEventListener('drop',finishPriorityDrag);
function queueFocusBlockReason(task){
  if(state.activeFocus && state.activeFocus.taskId!==task.id)return '请先结束当前专注，再开始队首任务';
  if(state.focus.returnTo && state.focus.returnTo.insertId!==task.id)return '请先接回原专注';
  const timer=state.focus;
  if(timer.mode==='rest' && (timer.running || (timer.remainingMs>0 && timer.remainingMs<state.settings.rest*60000)))return '请先结束当前休息，再开始队首任务';
  return '';
}
const claimDialog=$('claim-dialog');
let claimPreview=null,claimSlot=null;
function paintQueueClaim(message=''){
  claimPreview=queueClaimPreview(state);
  const slots=claimPreview?.slots||[];
  claimSlot=slots.length===1?slots[0].id:null;
  $('claim-task').textContent=claimPreview?.title||uiText('执行队列为空');
  $('claim-project').textContent=claimPreview?.project||'';
  $('claim-message').textContent=message||(slots.length>1?uiText('选择本次专注的时段'):'');
  const start=$('claim-start');start.disabled=!claimPreview||(slots.length>1&&!claimSlot);
  $('claim-slots').replaceChildren(...slots.map(slot=>{
    const b=document.createElement('button');b.type='button';b.dataset.slot=slot.id;
    b.textContent=slotTime(slot.start*60)+'–'+slotTime(slot.end*60);b.setAttribute('aria-pressed',String(claimSlot===slot.id));
    b.onclick=()=>{claimSlot=slot.id;for(const item of $('claim-slots').children)item.setAttribute('aria-pressed',String(item===b));start.disabled=false;$('claim-message').textContent='';};
    return b;
  }));
}
function openQueueClaim(){
  if(taskDialogOpen()||window.islandSetupActive||window.islandOfficeNavigationBusy?.()||pendingAlarms.size)return;
  openIsland(true,false);cancelHoverTimers();paintQueueClaim();
  claimDialog.showModal();($('claim-slots').firstElementChild||($('claim-start').disabled?$('claim-queue'):$('claim-start'))).focus();
}
function closeQueueClaim(){
  claimDialog.close();claimPreview=claimSlot=null;scheduleHoverClose();
}
$('claim-cancel').onclick=closeQueueClaim;
claimDialog.oncancel=e=>{e.preventDefault();closeQueueClaim();};
$('claim-queue').onclick=()=>{closeQueueClaim();openDashboard({targetView:'priority'});};
$('claim-form').onsubmit=e=>{
  e.preventDefault();if(!claimDialog.open||!claimPreview)return;
  processTick();
  const result=validateQueueClaim(state,claimPreview,claimSlot);
  if(!result.ok){if(result.changed)paintQueueClaim(result.error);else $('claim-message').textContent=result.error;return;}
  const task=state.todos.find(t=>t.id===claimPreview.id),reason=queueFocusBlockReason(task);
  if(reason){$('claim-message').textContent=reason;return;}
  if(state.activeFocus&&(state.activeFocus.planSlot?.id||null)!==claimSlot){
    $('claim-message').textContent=uiText('请先结束当前专注，再切换时段');return;
  }
  if(startTodoFocus(task,claimSlot)){closeQueueClaim();pageArrivalGraceUntil=Date.now()+1500;document.querySelector('[data-mode=focus]').focus();}
};
const queueFocus=$('queue-focus');
queueFocus.append(uiIcon('play'));
queueFocus.addEventListener('click',()=>{
  processTick();
  const head=priorityPlan(state).queue[0],task=state.todos.find(item=>item.id===head);
  if(!task)return;
  const reason=queueFocusBlockReason(task);
  if(reason){$('priority-feedback').textContent=reason;return;}
  if(!$('focus-config').classList.contains('hidden'))closeFocusConfig();
  // Shrinking the dashboard can put a stationary pointer outside the timer card.
  cancelHoverTimers();pageArrivalGraceUntil=Date.now()+1500;
  startTodoFocus(task);scheduleHoverClose();
});

const priorityPageSize=40;
const priorityDragPages=new Map(),visitedDragPages=new Map();
let prioritySource=null,edgeList=null,edgeDirection=0,edgeTimer=null;
function clearPageEdge(){
 clearTimeout(edgeTimer);edgeTimer=null;
 edgeList?.removeAttribute('data-drag-edge');edgeList=null;edgeDirection=0;
}
function hoverPageEdge(event){
 const list=event.target.closest('.priority-list'),page=priorityDragPages.get(list);
 let direction=0;
 if(page){
  const arrow=event.target.closest('.task-pagination button[data-page-step]');
  if(arrow){if(!arrow.disabled)direction=Number(arrow.dataset.pageStep);}
  else{
   const rect=list.getBoundingClientRect(),band=Math.min(28,rect.height/5);
   if(event.clientY>=rect.top&&event.clientY<=rect.top+band&&list.scrollTop<=2)direction=-1;
   if(event.clientY<=rect.bottom&&event.clientY>=rect.bottom-band&&list.scrollTop+list.clientHeight>=list.scrollHeight-2)direction=1;
  }
 }
 if(list===edgeList&&direction===edgeDirection)return;
 clearPageEdge();
 if(!direction||!page||!page.canTurn(direction))return;
 edgeList=list;edgeDirection=direction;list.dataset.dragEdge=direction<0?'previous':'next';
 edgeTimer=setTimeout(()=>{
  if(!priorityDragActive||!list.isConnected)return;
  if(!visitedDragPages.has(list))visitedDragPages.set(list,{key:page.key,offset:page.offset,scroll:list.scrollTop});
  page.turn(direction);
  list.removeAttribute('data-drag-edge');
 },550);
}

function renderPriorityBoard() {
  if(priorityDragActive || (priorityRenderKey && priorityRevision===stateRevision))return;
  priorityRevision=stateRevision;
  const plan=priorityPlan(state), pending=state.todos.filter(t=>!t.done&&!activeWait(t));
  const paths=duplicateTaskPaths(state,pending);
  const head=pending.find(task=>task.id===plan.queue[0]);
  queueFocus.hidden=!head;
  if(head){
    const reason=queueFocusBlockReason(head);
    const verb=state.activeFocus?(state.focus.running?'查看专注':'继续专注'):'开始专注';
    queueFocus.title=reason || [verb+'：'+head.text,paths.get(head.id)].filter(Boolean).join(' · ');
    queueFocus.setAttribute('aria-label',queueFocus.title);
    queueFocus.setAttribute('aria-disabled',String(Boolean(reason)));
  }
  updatePriorityUndo(plan,pending);
  const key=JSON.stringify([pending,plan,Array.from(paths)]);if(key===priorityRenderKey)return;priorityRenderKey=key;
  const active=document.activeElement, activeId=active?.closest('.priority-task')?.dataset.taskId, action=active?.dataset.action;
  const scrolls=Array.from($('priority-board').querySelectorAll('.priority-list')).map(list=>[list,list.scrollTop]);
  const expandedDependencies=new Set([...$('priority-board').querySelectorAll('.priority-dependencies[open]')].map(detail=>{
    const row=detail.closest('.priority-task');return row.dataset.location+'|'+row.dataset.taskId;
  }));
  for(const [list] of scrolls)list.replaceChildren();
  $('priority-count').textContent=String(pending.length-plan.placements.length);$('queue-count').textContent=String(plan.queue.length);
  const createButton=(label,actionName,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.action=actionName;b.addEventListener('click',fn);return b;};
  function card(task,queued=false,index=0) {
    const row=document.createElement('article');row.className='priority-task';row.dataset.taskId=task.id;row.dataset.location=queued?'queue':'matrix';row.draggable=true;
    const title=document.createElement('strong');title.textContent=(queued?`${index+1}. `:'')+task.text;title.title=task.text;
    const date=document.createElement('small');date.textContent=task.dueDate?uiText("安排 {0}", task.dueDate):uiText('未安排日期');row.append(title,date);
    const path=paths.get(task.id);
    if(path){
      const context=document.createElement('small');context.className='priority-context';
      context.textContent=path;context.title=path;row.insertBefore(context,date);
      row.setAttribute('aria-label',task.text+' · '+path);
    }
    const prerequisites=[...new Set(task.dependencies||[])].map(id=>byId.get(id)).filter(Boolean);
    if(prerequisites.length){
      const details=document.createElement('details'),summary=document.createElement('summary'),items=document.createElement('ul');
      details.className='priority-dependencies';summary.textContent=uiText('前置 ')+prerequisites.length;
      summary.dataset.action='dependencies';summary.setAttribute('aria-label',uiText('查看')+task.text+uiText('的未完成前置任务（')+prerequisites.length+uiText(' 项）'));
      const fill=()=>{
        if(items.childElementCount)return;
        for(const dep of prerequisites){const li=document.createElement('li');li.textContent=[dep.text,paths.get(dep.id)].filter(Boolean).join(' · ');items.append(li);}
      };
      details.append(summary,items);details.ontoggle=()=>{if(details.open)fill();};
      if(expandedDependencies.has(row.dataset.location+'|'+task.id)){details.open=true;fill();}
      row.append(details);
    }
    const actions=document.createElement('div');actions.className='priority-actions';
    if(queued){
      const last=plan.queue.length-1;
      const move=(destination,actionName,message)=>{
        const before=plan.queue[destination+(destination>index?1:0)]??null;
        if(!queueTask(state,task.id,before))return;
        taskPager.at('priority|queue',destination,priorityPageSize);
        commitPriority(message);
        const moved=Array.from($('priority-queue').querySelectorAll('.priority-task')).find(item=>item.dataset.taskId===task.id);
        const control=moved?.querySelector('[data-action="'+actionName+'"]:not(:disabled)') || moved?.querySelector('button:not(:disabled)');
        control?.focus({preventScroll:true});
        moved?.scrollIntoView?.({block:'nearest',inline:'nearest'});
      };
      const step=(label,actionName,destination,message)=>{
        const button=createButton(label,actionName,()=>move(destination,actionName,message));
        button.disabled=destination<0 || destination>last || destination===index;
        button.setAttribute('aria-label',label+'：'+task.text);
        return button;
      };
      const up=step('上移','up',index-1,'已上移任务'),down=step('下移','down',index+1,'已下移任务');
      up.textContent='↑';down.textContent='↓';
      actions.append(up,down);
      const remove=createButton(uiText('移出'),'remove',()=>{unqueueTask(state,task.id);commitPriority('已移出执行队列，待办仍保留');});
      if(last>1){
        const more=document.createElement('details'),summary=document.createElement('summary');
        summary.textContent=uiText('更多');summary.setAttribute('aria-label',uiText('更多操作：')+task.text);
        more.append(summary,step('移到队首','first',0,'已移到队首'),step('移到队尾','last',last,'已移到队尾'),remove);
        actions.append(more);
      }else actions.append(remove);
    }else{
      const picker=document.createElement('details'),summary=document.createElement('summary');summary.textContent=uiText('归类');picker.append(summary);
      for(const [zone,label] of Object.entries(priorityLabels))picker.append(createButton(label,zone,()=>classifyPriorityTask(task.id,zone==='unassigned'?null:zone)));
      const add=createButton(plan.queue.includes(task.id)?uiText('已入队'):uiText('加入队列'),'enqueue',()=>{queueTask(state,task.id);commitPriority('已加入执行队列');});add.disabled=plan.queue.includes(task.id);actions.append(picker,add);
    }
    row.append(actions);row.addEventListener('dragstart',e=>{prioritySource=row;priorityDragId=task.id;priorityDragActive=true;cancelHoverTimers();e.dataTransfer?.setData('text/plain',task.id);if(e.dataTransfer)e.dataTransfer.effectAllowed='move';row.classList.add('dragging');});
    row.addEventListener('dragend',e=>{finishPriorityDrag(e);row.classList.remove('dragging');});
    return row;
  }
  const placement=new Map(plan.placements.map(p=>[p.taskId,p.quadrant])),byId=new Map(pending.map(t=>[t.id,t])),zones=new Map(['inbox','do','schedule','delegate','later'].map(z=>[z,[]]));for(const t of pending)zones.get(placement.get(t.id)||'inbox').push(t);zones.set('queue',plan.queue.map(id=>byId.get(id)).filter(Boolean));
  function paintZone(zone,tasks){
    const key='priority|'+zone,list=$('priority-'+zone);
    const paged=taskPager.page(tasks,key,priorityPageSize,()=>{priorityRenderKey='';renderPriorityBoard();});
    // Chromium keeps the native drag tied to its original DOM node until drop.
    if(priorityDragActive){
      for(const child of [...list.children]){
        if(child===prioritySource){child.classList.add('priority-drag-origin');child.setAttribute('aria-hidden','true');}
        else child.remove();
      }
    }
    if(paged.controls)list.append(paged.controls);
    paged.items.forEach((task,i)=>list.append(card(task,zone==='queue',paged.offset+i)));
    if(paged.controls)priorityDragPages.set(list,{
      key,offset:paged.offset,
      canTurn:direction=>direction<0?paged.offset>0:paged.offset+priorityPageSize<tasks.length,
      turn(direction){
        taskPager.at(key,paged.offset+direction*priorityPageSize,priorityPageSize);
        paintZone(zone,tasks);
        list.scrollTop=direction<0?list.scrollHeight:0;
      }
    });
  }
  priorityDragPages.clear();
  for(const [zone,tasks] of zones)paintZone(zone,tasks);
  for(const [list,scroll] of scrolls){if(!pending.length&&list.id==='priority-inbox'){const empty=document.createElement('p');empty.className='priority-empty';empty.textContent=uiText('暂无待办');list.append(empty);}list.scrollTop=scroll;}
  if(activeId&&action){const rows=Array.from($('priority-board').querySelectorAll('.priority-task'));const target=rows.find(r=>r.dataset.taskId===activeId&&r.dataset.location===active.closest('.priority-task').dataset.location);const control=Array.from(target?.querySelectorAll('[data-action]')||[]).find(b=>b.dataset.action===action&&!b.disabled);(control||$('dashboard-priority-tab')).focus({preventScroll:true});}
}
$('priority-board').addEventListener('dragover',e=>{
  if(!priorityDragId)return;hoverPageEdge(e);const zone=e.target.closest('[data-zone]');if(!zone)return;e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='move';
  $('priority-board').querySelectorAll('.drop-target').forEach(el=>el.classList.remove('drop-target'));
  (zone.dataset.zone==='queue'?e.target.closest('.priority-task')||zone:zone).classList.add('drop-target');
});
$('priority-board').addEventListener('dragleave',event=>{
 if(edgeList&&edgeList.contains(event.target)&&!edgeList.contains(event.relatedTarget))clearPageEdge();
});
$('priority-board').addEventListener('drop',e=>{
  const id=priorityDragId,zone=e.target.closest('[data-zone]');if(!id||!zone)return;e.preventDefault();
  const target=zone.dataset.zone;
  if(target==='queue'){
    queueTask(state,id,e.target.closest('.priority-task')?.dataset.taskId||null);
    commitPriority('执行队列已更新');
  }else classifyPriorityTask(id,target==='unassigned'?null:target);
});

let reviewWeekOffset=0, weeklyRenderKey='',weeklyInputs='';
function selectedWeekReview() {
  const anchor=new Date();anchor.setHours(12,0,0,0);anchor.setDate(anchor.getDate()+reviewWeekOffset*7);
  return weeklyReview(state,anchor.getTime());
}
window.addEventListener('island-weekly-refresh',()=>{weeklyRenderKey='';renderWeeklyReview();});
function renderWeeklyReview() {
  const anchor=new Date();anchor.setDate(anchor.getDate()+reviewWeekOffset*7);
  const inputs=dateKey(anchor)+':'+stateRevision;
  if(weeklyRenderKey && weeklyInputs===inputs)return;
  weeklyInputs=inputs;queueMicrotask(()=>window.dispatchEvent(new CustomEvent('island-weekly-review',{detail:{anchor:anchor.getTime()}})));
  const review=selectedWeekReview(),key=JSON.stringify(review);
  if(key===weeklyRenderKey)return;weeklyRenderKey=key;
  $('week-range').textContent=localDate(review.start)+' — '+localDate(review.end);
  $('week-next').disabled=reviewWeekOffset>=0;$('week-current').disabled=reviewWeekOffset===0;
  $('week-total').textContent=uiText("{0} 项完成", review.count);$('week-days').textContent=uiText("{0} 天有完成记录", review.activeDays);
  $('week-summary').value=weeklyReviewText(review);$('week-feedback').textContent='';
  $('week-note').textContent=uiText("按有效完成记录统计，撤销完成后会更新；删除待办保留完成快照。{0}{1}", review.untimed?`其中 ${review.untimed} 项只记录了完成日期。`:'', review.unknownDates?`另有 ${review.unknownDates} 项旧任务完成日期未知，未计入。`:'');
  const list=$('week-task-list');list.replaceChildren();$('week-chart').replaceChildren();
  const maximum=Math.max(1,...review.days.map(d=>d.tasks.length)),names=review.days.map(day=>localDate(day.date,{weekday:'short'}));
  review.days.forEach((day,i)=>{
    const bar=document.createElement('button');bar.className='week-bar';bar.type='button';bar.setAttribute('aria-label',uiText("{0} {1}，完成 {2} 项", day.date, names[i], day.tasks.length));
    const count=document.createElement('b');count.textContent=String(day.tasks.length);
    const track=document.createElement('span');track.className='week-bar-track';const fill=document.createElement('i');fill.style.height=`${day.tasks.length/maximum*100}%`;track.append(fill);
    const label=document.createElement('small');label.textContent=names[i];bar.append(count,track,label);$('week-chart').append(bar);
    if(!day.tasks.length&&!day.focus?.length){bar.disabled=true;return;}
    const group=document.createElement('section');group.className='week-day';group.tabIndex=-1;
    const heading=document.createElement('h3');heading.textContent=uiText("{0} {1} · {2} 项", day.date.slice(5), names[i], day.tasks.length);group.append(heading);
    for(const task of day.tasks){const row=document.createElement('div');row.className='week-task';const time=document.createElement('time');time.textContent=task.completedAt===null?uiText('时间未记录'):new Date(task.completedAt).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)});const title=document.createElement('span');title.textContent=[task.title,estimateComparison(task)].filter(Boolean).join(' · ');row.append(time,title);group.append(row);}
    if(day.focus?.length){
      const detail=document.createElement('details'),summary=document.createElement('summary');summary.textContent=uiText('专注用时');detail.append(summary);
      for(const item of day.focus){const row=document.createElement('div');row.className='week-task';row.textContent=item.title+' · '+durationText(item.elapsedMs);detail.append(row);
       for(const text of item.reflections||[]){const note=document.createElement('p');note.className='week-reflection';note.textContent=text;detail.append(note);}
      }group.append(detail);
    }
    list.append(group);bar.addEventListener('click',()=>{group.scrollIntoView?.({block:'nearest',behavior:'auto'});group.focus({preventScroll:true});});
  });
  if(!list.children.length){const empty=document.createElement('p');empty.className='ow-muted';empty.textContent=uiText('本周暂无记录');list.append(empty);}
}
$('dashboard-weekly-tab').addEventListener('click',()=>switchDashboardView(false,true));
$('week-previous').addEventListener('click',()=>{reviewWeekOffset--;renderWeeklyReview();$('week-task-list').scrollTop=0;});
$('week-next').addEventListener('click',()=>{reviewWeekOffset=Math.min(0,reviewWeekOffset+1);renderWeeklyReview();$('week-task-list').scrollTop=0;});
$('week-current').addEventListener('click',()=>{reviewWeekOffset=0;renderWeeklyReview();$('week-task-list').scrollTop=0;});
$('week-copy').addEventListener('click',async()=>{
  const text=$('week-summary').value;
  try{await navigator.clipboard.writeText(text);$('week-feedback').textContent=uiText('周总结已复制');}
  catch{$('week-summary').focus();$('week-summary').select();$('week-feedback').textContent=uiText('已选中总结，请按 Ctrl+C 复制，或导出 TXT');}
});
$('week-export').addEventListener('click',()=>{
  const review=selectedWeekReview(),url=URL.createObjectURL(new Blob(['\ufeff'+$('week-summary').value],{type:'text/plain;charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=uiText('每周任务总结-{0}-{1}.txt',review.start,review.end);link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);$('week-feedback').textContent=uiText('已发起 TXT 导出');
});

function setText(id,value){const node=$(id);if(node.textContent!==value)node.textContent=value;}
function renderWorkCountdown(now) {
  const work=workCountdown(now,state.finance);
  setText('work-status',work.status);
  setText('work-label',work.label);
  setText('work-time',formatWorkTime(work.seconds));
  setText('work-target',work.breakText || work.targetText || '设置排班');
  setText('work-remaining',work.total?`剩余工时 ${formatWorkTime(work.remaining)}`:'今天没有工作安排');
  setText('work-schedule',work.schedule);
  setText('work-hint',work.hint);
  const monthKey=beijingDate(now).slice(0,7)+':'+stateRevision;
  const basisChanged=monthKey!==salaryMonthKey;
  if(basisChanged){salaryMonthKey=monthKey;salaryBasis=salaryMonthBasis(state.finance,now);}
  const earnings=dailySavings(state,now,salaryBasis,work);
  setText('work-earned',money(earnings.savedCents));
  $('work-earned').classList.toggle('negative',earnings.savedCents<0);
  const amountLength=$('work-earned').textContent.length;
  $('work-earned').style.setProperty('--amount-chars',String(Math.max(8,amountLength)));
  setText('work-daily-cap',`工资封顶 ${money(earnings.dailyCents)}`);
  if(basisChanged&&!$('salary-form').classList.contains('hidden'))renderSalaryBasis();
  if(!$('savings-detail').classList.contains('hidden'))renderSavingsDetail(now,earnings);
}

function money(cents){return amountsMasked?'••••':'¥'+currencyFormat.format(cents/100);}
function closeFinanceEditors(restoreFocus=true){
 $('ledger-tools').open=false;
 const salary=!$('salary-form').classList.contains('hidden'),ledger=!$('ledger-form').classList.contains('hidden');
 const origin=restoreFocus&&ledger?financeOrigin:null;financeOrigin=null;const returnTo=financeReturnFocus;financeReturnFocus=null;financeImportRequest++;pendingFinanceImport=null;
 document.querySelectorAll('.finance-editor').forEach(el=>{el.classList.add('hidden');el.inert=true;});
 for(const el of document.querySelectorAll('.work-countdown,.work-detail,.ledger-summary,.ledger-history'))el.inert=false;
 if(restoreFocus&&returnTo==='ledger-month'){showPage('ledger');$('ledger-month').focus();return;}
 if(restoreFocus&&returnTo==='salary-open-schedule'){
  openFinancePanel('salary-form','open-salary');renderSalaryBasis();
  const link=$('salary-open-schedule');
  (link.classList.contains('hidden')?$('salary-input'):link).focus({preventScroll:true});return;
 }
 if(restoreFocus && ['open-salary','open-work-schedule','open-day-preview'].includes(returnTo)){
   openFinancePanel('work-options','work-options-open');$(returnTo).focus({preventScroll:true});return;
 }
 if(origin){showPage(origin.page);if(origin.detail){$('work-earned').click();$('savings-detail-list').scrollTop=origin.scroll;}const target=origin.focus?.isConnected?origin.focus:$(origin.detail?'detail-expense-add':'work-expense');target?.focus({preventScroll:true});return;}
 syncSubviewHeader();
 if(restoreFocus){if(returnTo)$(returnTo)?.focus();else if(salary)$('open-salary').focus();else if(ledger)$('ledger-add').focus();}
}
function openFinancePanel(id,returnId){
 closeFinanceEditors(false);financeReturnFocus=returnId;revealSubview($(id));$(id).inert=false;
 for(const el of document.querySelectorAll(page==='work'?'.work-countdown,.work-detail':'.ledger-summary,.ledger-history'))el.inert=true;
 syncSubviewHeader();$(id).querySelector('button,input')?.focus();
}
let ledgerBaseline='';
let jumpLedgerDraft=null;
function rememberLedgerDraft(){
 const form=$('ledger-form');
 if(form.inert||$('panel-ledger').inert||ledgerFields()===ledgerBaseline)return;
 jumpLedgerDraft={editId:ledgerEditId,values:JSON.parse(ledgerFields()),expenseId:ledgerExpenseId,salaryMonth:ledgerSalaryMonth,baseline:ledgerBaseline,extra:$('ledger-extra').open};
}
function restoreJumpLedger(){
 const draft=jumpLedgerDraft;
 if(!draft)return false;
 jumpLedgerDraft=null;
 const entry=draft.editId&&state.finance.entries.find(e=>e.id===draft.editId);
 if(draft.editId&&!entry)return false;
 openLedgerEditor(entry);
 ledgerExpenseId=draft.expenseId;ledgerSalaryMonth=draft.salaryMonth;
 const ids=['ledger-type','ledger-amount','ledger-date','ledger-category','ledger-note','ledger-project'];
 ids.forEach((id,i)=>$(id).value=draft.values[i]);
 renderLedgerCategories();updateCalculation();$('ledger-extra').open=draft.extra;updateLedgerExtraLabel();ledgerBaseline=draft.baseline;
 return true;
}
function ledgerFields(){
 return JSON.stringify(['ledger-type','ledger-amount','ledger-date','ledger-category','ledger-note','ledger-project'].map(id=>$(id).value));
}
function defaultLedgerDate(){
 const today=beijingDate(),month=$('ledger-month').value;
 if(!month || month>=today.slice(0,7))return today;
 let latest=month+'-01';
 for(const entry of state.finance.entries){
  if(entry.date.startsWith(month+'-')&&entry.date>latest)latest=entry.date;
 }
 return latest;
}
function openLedgerEditor(entry=null,date=beijingDate()){
 jumpLedgerDraft=null;closeFinanceEditors(false);
 ledgerExpenseId=entry?.expenseId||'';ledgerSalaryMonth=entry?.salaryMonth||'';
 setupLedgerDetails(entry);
 ledgerEditId=entry?.id||null;$('ledger-editor-title').textContent=entry?uiText('编辑流水'):uiText('记一笔');
 $('ledger-type').value=entry?.type||'expense';$('ledger-amount').value=entry?(entry.cents/100).toFixed(2):'';
 $('ledger-date').max=beijingDate();$('ledger-date').value=entry?.date||date;$('ledger-category').value=entry?.category||'';$('ledger-note').value=entry?.note||'';$('ledger-feedback').textContent='';
 $('ledger-continue').hidden=Boolean(entry);
 $('ledger-extra').open=false;updateLedgerExtraLabel();$('ledger-delete').classList.toggle('hidden',!entry);$('ledger-form').scrollTop=0;renderLedgerCategories();
 ledgerBaseline=ledgerFields();
 revealSubview($('ledger-form'));$('ledger-form').inert=false;
 for(const el of document.querySelectorAll('.ledger-summary,.ledger-history'))el.inert=true;
 syncSubviewHeader();$('ledger-amount').focus();
}
function ledgerFromWork(entry=null,type='expense'){const origin={page:'work',detail:!$('savings-detail').classList.contains('hidden'),scroll:$('savings-detail-list').scrollTop,focus:document.activeElement};showPage('ledger');openLedgerEditor(entry);financeOrigin=origin;if(!entry&&type==='income'){$('ledger-type').value='income';$('ledger-category').value='绩效金';renderLedgerCategories();ledgerBaseline=ledgerFields();}}
const ledgerCategorySets={expense:['餐饮','交通','购物','居家','娱乐','其他'],income:['绩效金','差额','报销','其他']};
const ledgerIconPaths={餐饮:'M5 3v7m3-7v7M4 7h5m-2 3v11M18 3v18m0-18c-5 3-5 9 0 9',交通:'M5 17V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v11H5Zm0-7h14M8 17v3m8-3v3M8 14h.1M16 14h.1',购物:'M4 8h16l-1 13H5L4 8Zm4 0V6a4 4 0 0 1 8 0v2',居家:'m3 11 9-8 9 8M5 10v11h14V10M10 21v-7h4v7',娱乐:'M5 7h14l3 11-4 1-4-4h-4l-4 4-4-1L5 7Zm2 3v4m-2-2h4m7-1h.1m2 2h.1',绩效金:'m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1 3-6Z',差额:'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',报销:'M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6',其他:'M4 5h16v14H4V5Zm11 5h5v4h-5v-4'};
function ledgerIcon(category){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',Object.hasOwn(ledgerIconPaths,category)?ledgerIconPaths[category]:ledgerIconPaths.其他);svg.append(path);return svg;}
function ledgerCategoryChoices(kind){
 const defaults=ledgerCategorySets[kind],recent=[];
 for(let i=state.finance.entries.length-1;i>=0&&recent.length<3;i--){
  const entry=state.finance.entries[i];
  if(entry.type===kind&&!defaults.includes(entry.category)&&!recent.includes(entry.category))recent.push(entry.category);
 }
 return [...defaults,...recent];
}
function renderLedgerCategories(){
 const kind=$('ledger-type').value,value=$('ledger-category').value||'其他';
 document.querySelectorAll('[data-ledger-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.ledgerKind===kind)));
 const list=$('ledger-categories');list.replaceChildren();
 for(const category of ledgerCategoryChoices(kind)){
  const b=document.createElement('button'),label=document.createElement('span');
  b.type='button';b.dataset.category=category;b.title=category;label.textContent=category;
  b.setAttribute('aria-pressed',String(value===category));b.append(ledgerIcon(category),label);
  b.onclick=()=>{
   $('ledger-category').value=category;
   for(const item of list.children)item.setAttribute('aria-pressed',String(item===b));b.focus();
  };
  list.append(b);
 }
}
function ledgerNoteSummary(note){
 const characters=Array.from(note.trim());
 return characters.slice(0,16).join('')+(characters.length>16?'…':'');
}
function updateLedgerExtraLabel(){
 const date=$('ledger-date').value,note=ledgerNoteSummary($('ledger-note').value);
 $('ledger-extra').querySelector('summary').textContent=(date===beijingDate()?uiText('今天'):date||uiText('日期'))+' · '+(note||uiText('备注'));
}
function updateCalculation(){
 const value=$('ledger-amount').value,cents=ledgerAmount(value);
 $('ledger-calculation').textContent=/[+＋]/.test(value)?(cents===null?uiText('请输入完整加法'):'= '+money(cents)):'';
}
function setupLedgerDetails(entry){
 $('ledger-calculation').textContent='';
 const projects=$('ledger-project');projects.replaceChildren(new Option('无项目',''));
 for(const p of state.projects)if(!p.archived||p.id===entry?.projectId)projects.add(new Option(p.name,p.id));
 if(entry?.projectId&&![...projects.options].some(o=>o.value===entry.projectId))projects.add(new Option('已归档项目',entry.projectId));
 projects.value=entry?.projectId||'';
 const relations=$('ledger-relations');relations.replaceChildren();
 if(!entry)return;
 const stamp=document.createElement('small');
 stamp.textContent=uiText('发生 ')+entry.date+uiText(' · 录入 ')+(entry.createdAt!==undefined?beijingDate(entry.createdAt):uiText('未记录'));relations.append(stamp);
 function link(label,fn){const b=document.createElement('button');b.type='button';b.className='finance-link';b.textContent=label;b.onclick=fn;relations.append(b);}
 if(entry.type==='expense'){
  link(uiText('记报销'),()=>{
   openLedgerEditor(null,beijingDate());ledgerExpenseId=entry.id;
   $('ledger-type').value='income';$('ledger-category').value='报销';$('ledger-project').value=entry.projectId||'';
   $('ledger-editor-title').textContent=uiText('记报销');renderLedgerCategories();$('ledger-amount').focus();
  });
 }
 for(const other of state.finance.entries.filter(e=>e.id===entry.expenseId||e.expenseId===entry.id))
  link((other.type==='expense'?uiText('原支出 '):uiText('报销 '))+money(other.cents),()=>openLedgerEditor(other));
}
$('ledger-amount').addEventListener('input',updateCalculation);
$('monthly-income-link').onclick=()=>{
 closeFinanceEditors(false);toggleLedgerSearch(true);$('ledger-search').value='';$('ledger-filter').value='income';renderLedger();$('ledger-filter').focus();
};
for(const control of document.querySelectorAll('[data-money-mask]'))control.onclick=()=>{
 amountsMasked=!amountsMasked;document.documentElement.classList.toggle('finance-private',amountsMasked);
 for(const el of document.querySelectorAll('[data-money-mask]')){
  el.title=amountsMasked?uiText('显示金额'):uiText('遮蔽金额');el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',String(amountsMasked));
 }
 $('salary-input').type=amountsMasked?'password':'number';$('ledger-amount').type=amountsMasked?'password':'text';$('reconcile-paid').type=amountsMasked?'password':'text';
 $('ledger-save-note').textContent='';$('backup-preview').textContent='';savingsDetailKey='';
 renderLedger();renderSalaryBasis();updateCalculation();refreshReconcile();
};
function refreshReconcile(){
 const month=$('reconcile-month').value;
 if(!month)return;
 const summary=monthlySavings(state,month),delta=reconciliation(state,month,$('reconcile-paid').value);
 $('reconcile-feedback').textContent=summary?uiText('工资累计 ')+money(summary.salaryCents)+(delta===null?'':uiText(' · 差额 ')+money(delta)):'';
}
$('salary-reconcile').onclick=()=>{
 openFinancePanel('reconcile-form','ledger-tools-toggle');
 $('reconcile-month').max=beijingDate().slice(0,7);$('reconcile-month').value=$('ledger-month').value;
 $('reconcile-paid').value='';refreshReconcile();$('reconcile-paid').focus();
};
$('reconcile-form').oninput=refreshReconcile;
$('reconcile-form').onsubmit=e=>{
 e.preventDefault();const month=$('reconcile-month').value,delta=reconciliation(state,month,$('reconcile-paid').value);
 if(delta===null||!delta){$('reconcile-feedback').textContent=delta===0?uiText('金额一致，无需新增流水'):uiText('请核对月份和实到金额');return;}
 const today=beijingDate(),monthEnd=new Date(Date.parse(month+'-01T00:00:00Z'));monthEnd.setUTCMonth(monthEnd.getUTCMonth()+1,0);
 openLedgerEditor(null,month===today.slice(0,7)?today:monthEnd.toISOString().slice(0,10));ledgerSalaryMonth=month;
 $('ledger-type').value=delta>0?'income':'expense';$('ledger-category').value='差额';$('ledger-amount').value=(Math.abs(delta)/100).toFixed(2);
 $('ledger-editor-title').textContent=uiText('工资差额');renderLedgerCategories();updateLedgerExtraLabel();
};
function renderDayPreview(){
 const preview=dayPreview(state.finance,$('day-preview-date').value);
 $('day-preview-result').textContent=preview?formatSlots(preview.slots)+uiText(' · 当日 ')+Number((preview.total/3600).toFixed(2))+uiText(' 小时 · 全月 ')+Number(preview.hours.toFixed(2))+uiText(' 小时'):uiText('请选择日期');
}
$('open-day-preview').onclick=()=>{openFinancePanel('day-preview','open-day-preview');$('day-preview-date').value=beijingDate();renderDayPreview();};
$('day-preview-date').oninput=renderDayPreview;

$('ledger-note').addEventListener('input',updateLedgerExtraLabel);
$('ledger-date').addEventListener('change',updateLedgerExtraLabel);
document.querySelectorAll('[data-ledger-kind]').forEach(b=>b.addEventListener('click',()=>{const previous=$('ledger-type').value;$('ledger-type').value=b.dataset.ledgerKind;if(previous!==b.dataset.ledgerKind&&ledgerCategoryChoices(previous).includes($('ledger-category').value))$('ledger-category').value='';renderLedgerCategories();}));
$('ledger-type').addEventListener('change',renderLedgerCategories);$('ledger-category').addEventListener('input',renderLedgerCategories);
$('ledger-form').addEventListener('invalid',e=>{if(e.target.closest('#ledger-extra'))$('ledger-extra').open=true;},true);
$('ledger-tools').addEventListener('toggle',()=>{if($('ledger-tools').open)cancelHoverTimers();});
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#ledger-tools'))$('ledger-tools').open=false;});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('ledger-tools').open){e.preventDefault();e.stopImmediatePropagation();$('ledger-tools').open=false;$('ledger-tools-toggle').focus();}},true);
let ledgerUndoTimer=null;
function hideLedgerUndo(){clearTimeout(ledgerUndoTimer);$('ledger-delete-notice').classList.add('hidden');$('ledger-undo').disabled=true;deletedEntry=null;}
function scheduleLedgerUndoHide(){clearTimeout(ledgerUndoTimer);ledgerUndoTimer=setTimeout(()=>{if($('ledger-delete-notice').contains(document.activeElement)||$('ledger-delete-notice').matches(':hover')){scheduleLedgerUndoHide();return;}hideLedgerUndo();},8000);}
function commitLedgerEntries(entries){
 const previous=state.finance.entries;
 state.finance.entries=entries;
 if(save())return true;
 state.finance.entries=previous;
 window.dispatchEvent(new CustomEvent('island-state'));
 return false;
}
$('ledger-delete').addEventListener('click',()=>{
 const entries=state.finance.entries,entry=entries.find(e=>e.id===ledgerEditId);
 if(!entry)return;
 if(entries.some(e=>e.expenseId===entry.id)){$('ledger-feedback').textContent=uiText('请先处理关联报销');return;}
 if(!commitLedgerEntries(entries.filter(e=>e.id!==entry.id))){
  $('ledger-feedback').textContent=uiText('删除未保存，可重试');return;
 }
 deletedEntry={...entry};renderLedger();closeFinanceEditors();
 $('ledger-undo').disabled=false;$('ledger-delete-notice').classList.remove('hidden');scheduleLedgerUndoHide();
});
function toggleLedgerSearch(open){
 const input=$('ledger-search'),toggle=$('ledger-search-toggle');
 $('ledger-filter-bar').classList.toggle('hidden',!open);input.classList.toggle('hidden',!open);$('ledger-list-title').classList.toggle('hidden',open);
 toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?uiText('关闭搜索与筛选'):uiText('搜索与筛选流水'));toggle.title=toggle.getAttribute('aria-label');
 if(open){renderLedger();input.focus();}else{input.value='';$('ledger-filter').value='';renderLedger();toggle.focus();}
}
$('ledger-search-toggle').onclick=()=>toggleLedgerSearch($('ledger-search').classList.contains('hidden'));
$('ledger-filter').onchange=()=>renderLedger();
$('ledger-search').oninput=()=>renderLedger();
$('ledger-search').onkeydown=e=>{if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();toggleLedgerSearch(false);}};
function renderLedger(now=Date.now()){
 renderWorkCountdown(now);ledgerRenderedDay=beijingDate(now);
 const data=renderMonthlySummary(now),today=beijingDate(now),yesterday=beijingDate(now-86400000);let lastDay='';
 $('ledger-list').replaceChildren();
 const query=$('ledger-search').value.trim().toLocaleLowerCase();
 const select=$('ledger-filter'),choice=select.value;
 const categoryKey=e=>e.type+':'+e.category;
 const categories=new Map(data.entries.map(e=>[categoryKey(e),(e.type==='income'?'收入':'支出')+' · '+e.category]));
 select.replaceChildren(new Option('全部分类',''),new Option('全部收入','income'),new Option('全部支出','expense'));
 for(const [key,label] of categories)select.add(new Option(label,key));
 select.value=categories.has(choice)||['income','expense'].includes(choice)?choice:'';
 const entries=data.entries.filter(e=>(!select.value||categoryKey(e)===select.value||e.type===select.value)&&(!query||[e.category,e.note,e.date,amountsMasked?'':(e.cents/100).toFixed(2)].some(v=>String(v||'').toLocaleLowerCase().includes(query))));
 const subtotal=$('ledger-subtotal');
 if(select.value||query){
  const totals={income:0,expense:0};
  for(const entry of entries)totals[entry.type]+=entry.cents;
  const parts=[];
  if(totals.income||select.value.startsWith('income:'))parts.push('收入 '+money(totals.income));
  if(totals.expense||select.value.startsWith('expense:'))parts.push('支出 '+money(totals.expense));
  subtotal.textContent=parts.join(' · ')||uiText('0 笔');
 }else subtotal.textContent='';
 if(!entries.length){const p=document.createElement('p');p.className='ledger-empty';p.textContent=query?uiText('当月没有匹配的流水'):uiText('还没有记录');$('ledger-list').append(p);}
 for(const entry of entries){
  if(entry.date!==lastDay){const day=document.createElement('div');day.className='ledger-day';day.textContent=entry.date===today?uiText('今天'):entry.date===yesterday?uiText('昨天'):entry.date.slice(5).replace('-',' / ');$('ledger-list').append(day);lastDay=entry.date;}
  const row=document.createElement('div');row.className='ledger-row';row.dataset.entryId=entry.id;
  const edit=document.createElement('button');edit.type='button';edit.className='ledger-entry';const direction=entry.type==='income'?'收入':'支出';
  edit.setAttribute('aria-label',['编辑',entry.date,entry.category,direction,money(entry.cents),amountsMasked?'':ledgerNoteSummary(entry.note||'')].filter(Boolean).join(' '));
  const icon=document.createElement('span');icon.className='ledger-entry-icon';icon.append(ledgerIcon(entry.category));
  const copy=document.createElement('span'),title=document.createElement('strong');copy.className='ledger-entry-copy';title.textContent=entry.category;copy.append(title);if(entry.note){const note=document.createElement('small');note.textContent=entry.note;copy.append(note);}
  const amount=document.createElement('b');amount.textContent=(entry.type==='income'?'+':'−')+money(entry.cents);amount.className=entry.type;
  edit.append(icon,copy,amount);edit.addEventListener('click',()=>openLedgerEditor(entry));row.append(edit);$('ledger-list').append(row);
 }
}
$('work-options-open').addEventListener('click',()=>openFinancePanel('work-options','work-options-open'));
const salaryDrafts=new Map();
function showSalaryMonth(month){
 $('salary-input').value=salaryDrafts.get(month)??(salaryForMonth(state.finance,month)/100).toFixed(2);
 renderSalaryBasis();
}
function renderSalaryBasis(){
 const month=$('salary-month').value;
 $('salary-open-schedule').classList.add('hidden');$('salary-basis').textContent='';
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return;
 const basis=salaryMonthBasis(state.finance,Date.parse(month+'-01T12:00:00+08:00'));
 const cents=moneyCents($('salary-input').value)??salaryForMonth(state.finance,month);
 $('salary-basis').textContent=basis.monthSeconds?month+uiText(' · 排班 ')+Number((basis.monthSeconds/3600).toFixed(2))+uiText(' 小时 · 每秒工资 ')+(amountsMasked?'••••':'¥'+(cents/100/basis.monthSeconds).toFixed(8)):month+uiText(' · 没有工作安排');
 $('salary-open-schedule').classList.toggle('hidden',basis.monthSeconds!==0||month+'-01'<'1900-01-01'||month>beijingDate().slice(0,7));
 if(salaryDrafts.size)$('salary-basis').textContent+=uiText(' · 待保存 ')+[...salaryDrafts.keys()].join('、');
}
$('salary-month').addEventListener('change',()=>{
 showSalaryMonth($('salary-month').value);
});
$('salary-input').addEventListener('input',()=>{
 const month=$('salary-month').value,raw=$('salary-input').value;
 if(month&&moneyCents(raw)!==salaryForMonth(state.finance,month))salaryDrafts.set(month,raw);
 else salaryDrafts.delete(month);
 renderSalaryBasis();
});
$('open-salary').addEventListener('click',()=>{
  openFinancePanel('salary-form','open-salary');
  $('salary-month').max=$('salary-month').value=beijingDate().slice(0,7);
  salaryDrafts.clear();showSalaryMonth($('salary-month').value);
  $('salary-input').focus();
});
$('salary-cancel').addEventListener('click',()=>closeFinanceEditors());
$('salary-form').addEventListener('submit',e=>{
 e.preventDefault();const cents=moneyCents($('salary-input').value);if(cents===null){toast(uiText('请输入有效底薪，最多两位小数'));return;}
 const previous={...state.finance,salaryHistory:state.finance.salaryHistory&&{...state.finance.salaryHistory}};
 const month=$('salary-month').value;if(!setMonthlySalary(state.finance,cents,month)){toast(uiText('请选择本月或以前的生效月份'));return;}
 if(!save()){state.finance=previous;toast(uiText('底薪未能保存，请重试'));return;}
 salaryDrafts.delete(month);update();toast(month+uiText(' 起的底薪已保存'));
 if(salaryDrafts.size){
  const next=salaryDrafts.keys().next().value;$('salary-month').value=next;showSalaryMonth(next);$('salary-input').focus();
 }else closeFinanceEditors();
});
$('ledger-month').addEventListener('change',()=>{ledgerFollowCurrent=$('ledger-month').value===beijingDate().slice(0,7);renderLedger();});
$('ledger-add').addEventListener('click',()=>openLedgerEditor(null,defaultLedgerDate()));
$('ledger-cancel').addEventListener('click',()=>closeFinanceEditors());
$('ledger-form').addEventListener('submit',e=>{
 e.preventDefault();
 const entries=state.finance.entries.map(entry=>entry.id===ledgerEditId?{...entry}:entry);
 const result=putLedgerEntry({finance:{entries}},{id:ledgerEditId,type:$('ledger-type').value,amount:$('ledger-amount').value,date:$('ledger-date').value,category:$('ledger-category').value,note:$('ledger-note').value,projectId:$('ledger-project').value,expenseId:ledgerExpenseId,salaryMonth:ledgerSalaryMonth});
 if(!result.ok){$('ledger-feedback').textContent=result.error;return;}
 const previous=ledgerEditId&&state.finance.entries.find(e=>e.id===ledgerEditId);
 if(previous&&(previous.category!==result.entry.category||previous.type!==result.entry.type)){
  entries.splice(entries.findIndex(e=>e.id===ledgerEditId),1);entries.push(result.entry);
 }
 if(!commitLedgerEntries(entries)){$('ledger-feedback').textContent=uiText('流水未保存，填写内容已保留，可重试');return;}
 $('ledger-month').value=result.entry.date.slice(0,7);ledgerFollowCurrent=$('ledger-month').value===beijingDate().slice(0,7);
 renderLedger();
 if(e.submitter===$('ledger-continue')&&!ledgerEditId){
  renderLedgerCategories();
  $('ledger-amount').value='';$('ledger-note').value='';$('ledger-feedback').textContent='';ledgerExpenseId='';ledgerSalaryMonth='';$('ledger-calculation').textContent='';
  $('ledger-extra').open=false;updateLedgerExtraLabel();ledgerBaseline=ledgerFields();
  $('ledger-amount').focus();
 }else closeFinanceEditors();
 const today=result.entry.date===beijingDate(),summary=dailySavings(state);
 $('ledger-save-note').textContent=today?uiText("今日{0} {1} · 今日已攒 {2}", result.entry.type==='expense'?'消费':'收入', money(result.entry.cents), money(summary.savedCents)):uiText('历史流水已保存，不影响今日已攒');
 toast(uiText('已保存'),1600);
});
$('ledger-undo').addEventListener('click',()=>{
 if(!deletedEntry)return;
 const entries=state.finance.entries;
 if(!entries.some(e=>e.id===deletedEntry.id)&&!commitLedgerEntries([...entries,deletedEntry])){
  clearTimeout(ledgerUndoTimer);$('ledger-undo').focus();return;
 }
 $('ledger-month').value=deletedEntry.date.slice(0,7);ledgerFollowCurrent=$('ledger-month').value===beijingDate().slice(0,7);hideLedgerUndo();renderLedger();$('ledger-add').focus();
});

$('work-expense').addEventListener('click',()=>ledgerFromWork());

function renderSavingsDetail(now=Date.now(),totals=dailySavings(state,now)){
 $('detail-wage').textContent=money(totals.todayCents);$('detail-income').textContent=money(totals.incomeCents);$('detail-expense').textContent=money(totals.expenseCents);$('detail-net').textContent=money(totals.savedCents);
 const entries=state.finance.entries.filter(e=>e.date===beijingDate(now)).slice().reverse(),key=JSON.stringify([beijingDate(now),entries]);
 if(savingsDetailKey===key)return;savingsDetailKey=key;
 const list=$('savings-detail-list'),scroll=list.scrollTop;list.replaceChildren();
 if(!entries.length){const p=document.createElement('p');p.className='finance-note';p.textContent=uiText('今日暂无收支流水');list.append(p);}
 for(const e of entries){const row=document.createElement('button');row.type='button';row.className='savings-entry';const copy=document.createElement('span'),title=document.createElement('strong'),note=document.createElement('small'),amount=document.createElement('b');title.textContent=e.category;note.textContent=e.note||'';copy.append(title,note);amount.textContent=(e.type==='income'?'+':'−')+money(e.cents);row.append(copy,amount);row.addEventListener('click',()=>ledgerFromWork(e));list.append(row);}
 list.scrollTop=scroll;
}
$('work-earned').addEventListener('click',()=>{openFinancePanel('savings-detail','work-earned');renderSavingsDetail();});
$('detail-expense-add').addEventListener('click',()=>ledgerFromWork());
$('detail-income-add').addEventListener('click',()=>ledgerFromWork(null,'income'));
$('ledger-back-work').addEventListener('click',()=>showPage('work'));
for(const button of document.querySelectorAll('[data-close-finance]'))button.addEventListener('click',()=>closeFinanceEditors());
function fillScheduleForm(){
 const date=$('schedule-date').value;if(!date)return;
 const custom=Object.hasOwn(state.finance.schedules||{},date),slots=scheduleForDate(state.finance,date);
 $('schedule-mode').value=custom?(slots.length?'custom':'off'):'default';
 if(!slots.length&&financeReturnFocus==='salary-open-schedule')$('schedule-mode').value='custom';
 for(let i=0;i<3;i++){
  $('schedule-start-'+i).value=slots[i]?slotTime(slots[i][0]):'';
  const end=$('schedule-end-'+i);
  end.value=slots[i]?slotTime(slots[i][1]%86400):'';
  end.title=uiText('结束时间 00:00 表示当日 24:00');
 }
 toggleScheduleFields();showDayDraft();
}
function toggleScheduleFields(){for(const input of $('schedule-times').querySelectorAll('input'))input.disabled=$('schedule-mode').value!=='custom';}
$('work-weekly-schedule').onclick=()=>window.dispatchEvent(new Event('island-weekly-schedule'));
function openDaySchedule(date,returnId){
 openFinancePanel('schedule-form',returnId);$('schedule-date').value=date;fillScheduleForm();
 $('schedule-date').focus();
}
$('open-work-schedule').addEventListener('click',()=>openDaySchedule(beijingDate(),'open-work-schedule'));
$('salary-open-schedule').addEventListener('click',()=>{
 const month=$('salary-month').value,today=beijingDate();
 if($('salary-open-schedule').classList.contains('hidden'))return;
 openDaySchedule(month===today.slice(0,7)?today:month+'-01','salary-open-schedule');
});
$('schedule-date').addEventListener('change',fillScheduleForm);$('schedule-mode').addEventListener('change',toggleScheduleFields);
function readDayDraft(){
 const mode=$('schedule-mode').value,slots=mode==='default'?null:[];
 if(mode==='custom'){
  for(let i=0;i<3;i++){
   const start=$('schedule-start-'+i).value,end=$('schedule-end-'+i).value;
   if(!start&&!end)continue;
   if(!start||!end)return {ok:false,error:'每个时段请同时填写开始和结束时间'};
   const seconds=t=>{const [h,m]=t.split(':').map(Number);return h*3600+m*60;};
   slots.push([seconds(start),end==='00:00'?86400:seconds(end)]);
  }
  if(!slots.length)return {ok:false,error:'请填写至少一个工作时段，或选择全天休息'};
 }
 return previewDayChange(state,$('schedule-date').value,slots);
}
function showDayDraft(){
 const result=readDayDraft();
 const hours=n=>Number(n.toFixed(2));
 $('schedule-feedback').textContent=result.ok?[
  ...(result.days.length===2?result.days.map((day,i)=>day.slice(5)+' '+formatSlots(result.slots[i])):[]),
  '当月工时 '+hours(result.beforeHours)+' → '+hours(result.afterHours),
  '今日工资 '+money(result.beforeCents)+' → '+money(result.afterCents)
 ].join(' · '):result.error;
 return result;
}
$('schedule-form').addEventListener('input',showDayDraft);
$('schedule-mode').addEventListener('change',showDayDraft);
$('schedule-form').addEventListener('submit',e=>{
 e.preventDefault();const result=showDayDraft();if(!result.ok)return;
 const previous=state.finance.schedules;state.finance.schedules=result.schedules;
 if(!save()){state.finance.schedules=previous;$('schedule-feedback').textContent=uiText('排班未保存，可在此重试');return;}
 checkedDailyDate='';update();closeFinanceEditors();toast(uiText('工作时间已保存，该月工时和今日收入已重新计算'));
});
$('open-finance-backup').addEventListener('click',()=>{openFinancePanel('backup-panel','ledger-tools-toggle');$('backup-preview').textContent='';$('finance-restore').disabled=true;});
$('finance-export').addEventListener('click',()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(financeBackup(state),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`灵动岛账本-${beijingDate()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);$('backup-preview').textContent=uiText('已导出账本备份，包含底薪、全部流水和工作时间调整。');
});
$('finance-import-pick').addEventListener('click',()=>{filePickerOpen=true;$('finance-import-file').click();});
$('finance-import-file').addEventListener('cancel',finishFilePicker);
$('finance-import-file').addEventListener('change',()=>{
 finishFilePicker();const file=$('finance-import-file').files?.[0];$('finance-import-file').value='';pendingFinanceImport=null;$('finance-restore').disabled=true;if(!file)return;
 const request=++financeImportRequest;if(file.size>5*1024*1024){$('backup-preview').textContent=uiText('文件超过 5 MB，请选择有效的账本备份');return;}
 $('backup-preview').textContent=uiText('正在检查备份…');const reader=new FileReader();
 reader.onload=()=>{
  if(request!==financeImportRequest)return;
  try{const parsed=parseFinanceBackup(JSON.parse(reader.result));if(!parsed.ok){$('backup-preview').textContent=parsed.error;return;}
   pendingFinanceImport=parsed.finance;$('backup-preview').textContent=uiText("待恢复 {0} 笔流水{1}，底薪 {2}，{3} 天工作时间调整。将替换当前 {4} 笔流水及底薪、工作时间设置。", parsed.count, parsed.from?`（${parsed.from} 至 ${parsed.to}）`:'', money(parsed.finance.monthlyCents), Object.keys(parsed.finance.schedules).length, state.finance.entries.length);$('finance-restore').disabled=false;
  }catch{$('backup-preview').textContent=uiText('无法读取备份内容，请选择正确的账本 JSON 文件');}
 };
 reader.onerror=()=>{if(request===financeImportRequest)$('backup-preview').textContent=uiText('文件读取失败，请重新选择');};reader.readAsText(file);
});
$('finance-restore').addEventListener('click',()=>{
 if(!pendingFinanceImport)return;
 const previous=state.finance;state.finance=pendingFinanceImport;
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));storageIssue=false;}catch{state.finance=previous;storageIssue=true;updateStorageLabel();$('backup-preview').textContent=uiText('保存失败，当前账本未替换。请释放存储空间后重试。');return;}
 stateRevision++;hideLedgerUndo();pendingFinanceImport=null;financeImportRequest++;$('finance-restore').disabled=true;renderLedger();update();updateStorageLabel();$('backup-preview').textContent=uiText('账本已恢复，今日已攒已同步。待办和专注记录保持不变。');
});

function renderMonthlySummary(now=Date.now()){
 const current=beijingDate(now).slice(0,7),input=$('ledger-month');input.max=current;
 if(ledgerFollowCurrent||!input.value||input.value>current)input.value=current;
 let data=monthlySavings(state,input.value,now);
 if(!data){input.value=current;data=monthlySavings(state,current,now);}
 const isCurrent=data.month===current;
 $('ledger-monthly-label').textContent=isCurrent?uiText('本月已攒 · 截至当前'):uiText('该月已攒 · 全月');
 $('ledger-monthly-saved').textContent=money(data.savedCents);$('ledger-monthly-saved').classList.toggle('negative',data.savedCents<0);
 $('ledger-salary').textContent=money(data.salaryCents);$('ledger-income').textContent=money(data.income);$('ledger-expense').textContent=money(data.expense);$('ledger-balance').textContent=money(data.balance);
 $('monthly-detail-title').textContent=uiText("{0} 已攒明细", data.month);
 for(const [name,cents] of [['salary',data.salaryCents],['income',data.income],['expense',data.expense],['saved',data.savedCents]])$('monthly-detail-'+name).textContent=money(cents);
 $('monthly-detail-hours').textContent=uiText("当月总工时 {0} 小时 · 已累计 {1}（时:分:秒）", Number((data.totalSeconds/3600).toFixed(2)), formatWorkTime(data.elapsedSeconds));
 $('monthly-detail-basis').textContent=uiText("按该月有效底薪 {0} 和该月排班计算。", money(data.monthlyCents));
 return data;
}
$('ledger-monthly-open').addEventListener('click',()=>{openFinancePanel('monthly-detail','ledger-monthly-open');renderMonthlySummary();});


// Themes share geometry and controls. Palette changes are applied globally.
function applyAppearance() {
  document.documentElement.dataset.theme=state.settings.theme;
  syncPetTraits();
  desktop?.shelf?.setTheme?.(state.settings.theme)?.catch?.(()=>{});
  for(const b of document.querySelectorAll('button[data-theme]'))b.setAttribute('aria-pressed',String(b.dataset.theme===state.settings.theme));
}
for(const button of document.querySelectorAll('button[data-theme]'))button.addEventListener('click',()=>{
  if (state.settings.theme === button.dataset.theme) return;
  themeAnimation?.cancel();
  const previousColor = getComputedStyle(island).backgroundColor;
  state.settings.theme=button.dataset.theme;applyAppearance();save();
  reactCharacter('theme');
  if (!pendingAlarms.size && !reducedMotion() && island.animate) {
    const animation = island.animate([{backgroundColor:previousColor},{backgroundColor:getComputedStyle(island).backgroundColor}],{duration:440,easing:'ease-in-out'});
    themeAnimation=animation;
    animation.onfinish=()=>{if(themeAnimation===animation)themeAnimation=null;};
  }
});
applyAppearance();

function renderUsage() {
 if(dashboardOpen&&$('today-dashboard').classList.contains('usage-view'))renderUsageBoard();
 if(page==='usage')updateStorageLabel();
 const source=usagePreview?demoUsage():usageSnapshot,summary=summarizeUsage(source,usagePeriod,Date.now(),usagePreview?{}:state.usage.preferences,0,firstWeekday(state.settings.weekStart));
 $('usage-total').textContent=usageLiveDuration(summary.activeMs);
 $('usage-total').style.fontSize=$('usage-total').textContent.length>10?'29px':'';
 $('usage-caption').textContent=uiText({today:'今日前台使用',week:'本周前台使用',month:'本月前台使用'}[usagePeriod]);
 $('usage-status').textContent=usagePreview?uiText('示例预览 · 非真实记录'):({unavailable:uiText('采集未接入'),paused:uiText('记录已暂停'),starting:uiText('正在启动'),recording:summary.activity==='idle'?uiText('离开中 · 不计使用'):uiText('正在记录'),error:uiText('采集暂不可用')}[summary.status]);
 $('usage-status').dataset.recording=String(!usagePreview&&summary.enabled);
 $('usage-current').textContent=usagePreview?uiText('示例数据，仅供预览'):uiText(summary.message || '')|| (summary.currentApp?uiText('当前 · ')+usageAppLabel(summary.currentApp):summary.enabled?({self:uiText('正在使用灵动岛'),excluded:uiText('当前软件已排除'),idle:uiText('空闲中'),locked:uiText('锁屏中 · 不计时'),suspended:uiText('休眠中 · 不计时'),unknown:uiText('等待前台软件')}[summary.activity]):summary.apps.length?uiText('记录已保留'):uiText('暂无记录'));
 $('usage-current').title=$('usage-current').textContent;
 $('usage-demo').textContent=usagePreview?uiText('返回真实记录'):uiText('查看示例');$('usage-demo').setAttribute('aria-pressed',String(usagePreview));
 $('usage-toggle').disabled=!summary.available||usagePreview||usageBusy||!desktop?.usage?.setEnabled;
 $('usage-toggle').textContent=usageSnapshot.enabled?uiText('暂停记录'):usageSnapshot.available?uiText('开始记录'):uiText('需桌面版');
 renderUsagePause('usage');
 $('usage-save').disabled=usageBusy;
 $('usage-export').disabled=usageBusy||!usageSnapshot.storageReady||!desktop?.usage?.exportHistory;
 $('usage-clear').disabled=usageBusy||!usageSnapshot.storageReady||!desktop?.usage?.clearHistory;
 $('usage-clear-yes').disabled=usageBusy;
 for(const b of document.querySelectorAll('[data-usage-period]'))b.setAttribute('aria-pressed',String(b.dataset.usagePeriod===usagePeriod));
 $('usage-view').textContent=usageTimeline?uiText('软件排行'):uiText('时间轴');$('usage-view').setAttribute('aria-label',usageTimeline?uiText('切换至软件排行'):uiText('切换至时间轴'));
 $('usage-footnote').textContent=usagePreview?uiText('示例不保存，不计入任何真实统计'):uiText("前台使用 · 空闲 {0} · 约 2 秒更新", usageDuration(summary.idleMs));
 if(!usagePreview&&usageTimeline&&summary.timeline.length>100)$('usage-footnote').textContent=uiText('显示最近 100 段 · 记录设置可导出全部');
 const rows=usageTimeline?summary.timeline.slice(0,100):summary.apps,key=JSON.stringify([usageTimeline,usagePeriod,usagePreview,summary.available,summary.status,rows.map(r=>[r.app,usageTimeline?r.start:Math.floor(r.duration/1000),usageTimeline?r.end:null])]);
 if(key===usageRenderKey)return;usageRenderKey=key;
 const list=$('usage-list'),scroll=list.scrollTop;list.replaceChildren();
 if(!rows.length){const empty=document.createElement('div');empty.className='usage-empty';empty.textContent=usageSnapshot.available?(usageSnapshot.enabled?uiText('等待软件使用记录'):uiText('这段时间还没有使用记录')):uiText('请在 Windows 桌面版开启记录');list.append(empty);}
 const max=summary.apps[0]?.duration||1;
 for(const row of rows){const item=document.createElement('button');item.type='button';item.onclick=()=>openUsageRecords(row.app);item.className='usage-row';const label=document.createElement('strong'),duration=document.createElement('span'),bar=document.createElement('i');label.textContent=usageAppLabel(row.app);label.title=/\.exe$/i.test(row.app)?row.app:row.app+'.exe';
  if(usageTimeline){const time=value=>new Date(value).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',second:'2-digit',...timeOptions(state.settings.timeFormat)});const date=value=>new Date(value).toLocaleDateString(regionLocale(),{month:'numeric',day:'numeric'});duration.textContent=(usagePeriod==='today'?'':date(row.start)+' ')+time(row.start)+' — '+(date(row.end)!==date(row.start)?date(row.end)+' ':'')+time(row.end);item.title=usageLiveDuration(row.end-row.start);}
  else {duration.textContent=usageLiveDuration(row.duration);bar.style.width=Math.max(2,row.duration/max*100)+'%';}
  item.append(label,duration);if(!usageTimeline)item.append(bar);list.append(item);
 }
 list.scrollTop=scroll;
}
function closeUsageSettings(focus=true){if(!$('usage-settings'))return;const wasOpen=!$('usage-settings').classList.contains('hidden');$('usage-settings').classList.add('hidden');$('usage-settings').inert=true;$('usage-clear-confirm').classList.add('hidden');for(const e of document.querySelectorAll('.usage-summary,.usage-workspace'))e.inert=false;if(focus&&wasOpen)$('usage-options').focus();}
$('usage-options').addEventListener('click',()=>{
 $('usage-retention').value=state.usage.preferences.retentionDays??'';$('usage-idle').value=String(state.usage.preferences.idleMinutes);$('usage-excluded').value=state.usage.preferences.excludedApps.join(', ');
 $('usage-settings-feedback').textContent=usageSnapshot.available?'':uiText('仅桌面版可记录');
 for(const e of document.querySelectorAll('.usage-summary,.usage-workspace'))e.inert=true;
 revealSubview($('usage-settings'));$('usage-settings').inert=false;$('usage-settings-close').focus();
});
$('usage-settings-close').addEventListener('click',()=>closeUsageSettings());
$('usage-settings').addEventListener('submit',async e=>{
 e.preventDefault();if(usageBusy)return;
 const days=$('usage-retention').valueAsNumber;
 if(!$('usage-retention').checkValidity()){ $('usage-retention').reportValidity();return; }
 if(days>0&&(!state.usage.preferences.retentionDays||days<state.usage.preferences.retentionDays)&&!confirm(uiText('将立即清理超过保留天数的使用记录，继续吗？')))return;
 const prefs=usagePreferences({retentionDays:days,idleMinutes:Number($('usage-idle').value),excludedApps:$('usage-excluded').value.split(/[,，\n]/)});
 usageBusy=true;renderUsage();
 try {if(usageSnapshot.available&&desktop?.usage?.configure){const snapshot=await desktop.usage.configure(prefs);if(snapshot)receiveUsage(snapshot);}state.usage.preferences=prefs;save();$('usage-settings-feedback').textContent=storageIssue?uiText('保存失败，请重试'):usageSnapshot.available?uiText('已保存；排除项也会从统计中隐藏'):uiText('已保存，桌面采集接入后生效');renderUsage();}
 catch{$('usage-settings-feedback').textContent=uiText('设置未能保存，请重试');}
 finally{usageBusy=false;renderUsage();}
});
function toggleUsagePreview(){usageOffset=0;usageHistoric=null;usagePreview=!usagePreview;usageRenderKey='';usageBoardPage=0;usageBoardBucket=null;usageBoardFilter='';$('usage-board-records').scrollTop=0;renderUsage();}
$('usage-demo').addEventListener('click',toggleUsagePreview);
$('usage-board-demo').addEventListener('click',toggleUsagePreview);
$('usage-view').addEventListener('click',()=>{usageTimeline=!usageTimeline;renderUsage();});
for(const b of document.querySelectorAll('[data-usage-period]'))b.addEventListener('click',()=>{usagePeriod=b.dataset.usagePeriod;usageOffset=0;usageHistoric=null;renderUsage();});
function receiveUsage(value){
 usageRevision++;const previousRetention=usageSnapshot.preferences?.retentionDays;usageSnapshot=normalizeUsageSnapshot(value);
 if(usageSnapshot.preferences?.retentionDays!==previousRetention){usageHistoric=null;usageRenderKey='';}
 if(usageSnapshot.preferences&&JSON.stringify(usageSnapshot.preferences)!==JSON.stringify(state.usage.preferences)){state.usage.preferences=usageSnapshot.preferences;save();}
 // Apply preferences saved by the earlier UI-only version without requiring a click.
 if(usageSnapshot.available&&usageSnapshot.enabled&&!usageSnapshot.preferences&&!usagePreferencesSync&&desktop?.usage?.configure){
  usagePreferencesSync=Promise.resolve().then(async()=>{const revision=usageRevision;const result=await desktop.usage.configure(state.usage.preferences);if(result&&revision===usageRevision)receiveUsage(result);}).catch(()=>{toast(uiText('使用记录设置未能同步，请在记录设置中重试'));});
 }
 if(page==='usage')renderUsage();else if(dashboardOpen&&$('today-dashboard').classList.contains('usage-view'))renderUsageBoard();
}
function renderUsagePause(prefix){
 const button=$(prefix+'-short-pause'),timed=usageSnapshot.resumeAt>0;
 button.hidden=usagePreview||!desktop?.usage?.pauseBriefly||(!usageSnapshot.enabled&&!timed);
 button.disabled=usageBusy;
 if(!timed)$(prefix+'-status').title=$(prefix+'-status').textContent;
 const label=timed?'保持暂停，改为手动恢复':'暂停记录 15 分钟';
 button.title=label;button.setAttribute('aria-label',label);button.textContent=timed?uiText('保持暂停'):'15′';
 if(timed&&!usagePreview){
  $(prefix+'-status').textContent=new Date(usageSnapshot.resumeAt).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)})+uiText(' 恢复记录');
  $(prefix+'-status').title=$(prefix+'-status').textContent;
  $(prefix+'-toggle').textContent=uiText('立即恢复');
 }
}
async function toggleUsageRecording(mode){
 if(usageBusy||!usageSnapshot.available||usagePreview||!desktop?.usage?.setEnabled)return;
 usageBusy=true;renderUsage();
 try{if(usagePreferencesSync)await usagePreferencesSync;if(!usageSnapshot.preferences&&desktop.usage.configure)await desktop.usage.configure(state.usage.preferences);const revision=usageRevision;const snapshot=mode==='short'?await desktop.usage.pauseBriefly():await desktop.usage.setEnabled(mode==='manual'?false:!usageSnapshot.enabled);if(revision===usageRevision)receiveUsage(snapshot);}
 catch{usageSnapshot={...usageSnapshot,message:uiText('记录状态未能更新，请重试')};}
 finally{usageBusy=false;renderUsage();}
}
for(const prefix of ['usage','usage-board']){
 $(prefix+'-short-pause').addEventListener('click',()=>toggleUsageRecording(usageSnapshot.resumeAt?'manual':'short'));
}
$('usage-toggle').addEventListener('click',toggleUsageRecording);
$('usage-board-toggle').addEventListener('click',toggleUsageRecording);
async function exportUsageHistory(selection){
 if(usageBusy||!desktop?.usage?.exportHistory)return;usageBusy=true;renderUsage();
 try{const result=await desktop.usage.exportHistory(selection);$('usage-settings-feedback').textContent=result?.saved?(selection?uiText('已导出当前筛选（时间为 UTC）'):uiText('已导出全部使用记录（时间为 UTC）')):uiText('已取消导出');}
 catch{$('usage-settings-feedback').textContent=uiText('导出失败，记录仍保存在本机');}
 finally{usageBusy=false;renderUsage();if(dashboardOpen&&$('today-dashboard').classList.contains('usage-view'))toast($('usage-settings-feedback').textContent);}
}
$('usage-export').addEventListener('click',()=>exportUsageHistory());
$('usage-export-selection').onclick=()=>{if(usageExportScope)void exportUsageHistory(usageExportScope);};
$('usage-board-export').addEventListener('click',()=>exportUsageHistory());
$('usage-clear').addEventListener('click',()=>{if(usageBusy)return;$('usage-clear-confirm').classList.remove('hidden');$('usage-clear-no').focus();});
$('usage-clear-no').addEventListener('click',()=>{$('usage-clear-confirm').classList.add('hidden');$('usage-clear').focus();});
$('usage-clear-yes').addEventListener('click',async()=>{
 if(usageBusy||!desktop?.usage?.clearHistory)return;usageBusy=true;renderUsage();
 try{const snapshot=await desktop.usage.clearHistory();usageHistoric=null;receiveUsage(snapshot);$('usage-clear-confirm').classList.add('hidden');$('usage-settings-feedback').textContent=uiText('使用记录已清空；记账与其他数据不受影响');$('usage-clear').focus();}
 catch{$('usage-settings-feedback').textContent=uiText('清空失败，请重试');}
 finally{usageBusy=false;renderUsage();}
});

function historicalUsage(range){
 if(!usageOffset||usagePreview||!desktop?.usage?.readRange)return null;
 const key=range.start+'/'+range.end;
 if(usageHistoric?.key!==key){
  const request={key,rows:[],pending:true,error:false};usageHistoric=request;
  void desktop.usage.readRange(range.start,range.end).then(rows=>{request.rows=rows;},()=>{request.error=true;}).finally(()=>{
   request.pending=false;if(usageHistoric===request)renderUsageBoard();
  });
 }
 return usageHistoric;
}
function shiftUsagePeriod(offset){
 usageOffset=Math.min(0,offset);usageHistoric=null;usageBoardBucket=null;usageBoardPage=0;
 $('usage-board-records').scrollTop=0;renderUsageBoard();
}
$('usage-range-back').onclick=()=>shiftUsagePeriod(usageOffset-1);
$('usage-range-forward').onclick=()=>shiftUsagePeriod(usageOffset+1);
$('usage-range-current').onclick=()=>shiftUsagePeriod(0);
$('usage-retry-range').onclick=()=>{usageHistoric=null;renderUsageBoard();};
$('usage-rank-order').onclick=()=>{usageSortByCount=!usageSortByCount;renderUsageBoard();};

function usageClock(value,seconds=false){return new Date(value).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...(seconds?{second:'2-digit'}:{}),...timeOptions(state.settings.timeFormat)});}
function usageDate(value){return new Date(value).toLocaleDateString(regionLocale(),{month:'numeric',day:'numeric'});}
function usageBucketLabel(bucket){return usagePeriod==='today'?`${usageDate(bucket.start)} ${usageClock(bucket.start)}—${usageClock(bucket.end)}`:usageDate(bucket.start);}
function renderUsageBoard(){
 if(!dashboardOpen||!$('today-dashboard').classList.contains('usage-view'))return;
 updateStorageLabel();
 const now=Date.now(),range=usageRange(usagePeriod,now,usageOffset,firstWeekday(state.settings.weekStart)),historic=historicalUsage(range);
 const source=usagePreview?demoUsage(now):historic?{...usageSnapshot,sessions:historic.rows}:usageSnapshot;
 const data=usageDashboard(source,usagePeriod,now,usagePreview?{}:state.usage.preferences,usageOffset,firstWeekday(state.settings.weekStart));
 const first=dateKey(range.start),last=dateKey(Math.max(range.start,range.end-1));
 const periodName=usageOffset?(first===last?first:first+' – '+last):uiText({today:'今日',week:'本周',month:'本月'}[usagePeriod]);
 $('usage-range-current').textContent=periodName;$('usage-range-current').disabled=!usageOffset;$('usage-range-forward').disabled=!usageOffset;
 $('usage-range-back').disabled=usagePreview||usageRange(usagePeriod,now,usageOffset-1,firstWeekday(state.settings.weekStart)).start<0;
 $('usage-retry-range').hidden=!historic?.error;
 const status=usagePreview?'示例预览 · 非真实记录':data.message||({unavailable:'需 Windows 桌面版',paused:'记录已暂停',starting:'正在启动',error:'采集暂不可用',recording:({idle:'离开中 · 不计使用',locked:'锁屏中 · 不计时',suspended:'休眠中 · 不计时'}[data.activity]||'正在记录')}[data.status]);
 $('usage-board-status').textContent=historic?.error?uiText('历史记录未能读取'):historic?.pending?uiText('正在读取历史记录…'):uiText(status || '')+(!usageOffset&&!usagePreview&&data.currentApp?' · '+usageAppLabel(data.currentApp):'');$('usage-board-status').title=$('usage-board-status').textContent;
 $('usage-board-demo').textContent=usagePreview?uiText('返回真实记录'):uiText('查看示例');$('usage-board-demo').setAttribute('aria-pressed',String(usagePreview));
 $('usage-board-toggle').textContent=data.enabled&&!usagePreview?uiText('暂停记录'):uiText('开始记录');$('usage-board-toggle').disabled=usageBusy||usagePreview||!usageSnapshot.available||!desktop?.usage?.setEnabled;
 renderUsagePause('usage-board');
 $('usage-board-export').disabled=usageBusy||usagePreview||!usageSnapshot.storageReady||!desktop?.usage?.exportHistory;
 $('usage-board-total').textContent=usageLiveDuration(data.activeMs);$('usage-board-idle').textContent=usageLiveDuration(data.idleMs);$('usage-board-count').textContent=uiText("{0} 个", data.apps.length);
 $('usage-board-top-app').textContent=data.apps.length?uiText('最多 · ')+usageAppLabel(data.apps[0].app):'';$('usage-board-top-app').title=$('usage-board-top-app').textContent;
 for(const button of document.querySelectorAll('[data-usage-board-period]'))button.setAttribute('aria-pressed',String(button.dataset.usageBoardPeriod===usagePeriod));
 const apps=[...data.apps].sort((a,b)=>usageAppLabel(a.app).localeCompare(usageAppLabel(b.app))),optionsKey=JSON.stringify(apps.map(a=>a.app));
 if(!historic?.pending&&!historic?.error&&usageBoardFilter&&usageBoardFilter!=='idle'&&!apps.some(a=>'app:'+usageIdentity(a.app)===usageBoardFilter)){usageBoardFilter='';usageBoardPage=0;}
 if(optionsKey!==usageBoardOptionsKey){
  usageBoardOptionsKey=optionsKey;const select=$('usage-board-filter');select.replaceChildren();
  for(const [value,label,app] of [['',uiText('全部记录')],['idle',uiText('仅空闲')],...apps.map(a=>['app:'+usageIdentity(a.app),usageAppLabel(a.app),a.app])]){const option=document.createElement('option');option.value=value;option.textContent=label;if(app)option.dataset.app=app;select.append(option);}
 }
 $('usage-board-filter').value=usageBoardFilter;
 const selectedApp=apps.find(a=>'app:'+usageIdentity(a.app)===usageBoardFilter)?.app;
 const canConfigure=!usagePreview&&usageSnapshot.available&&!!desktop?.usage?.configure;
 const exclude=$('usage-board-exclude'),undo=$('usage-board-undo-exclude');
 exclude.classList.toggle('hidden',!canConfigure||!selectedApp);exclude.disabled=usageBusy;
 if(selectedApp)exclude.setAttribute('aria-label',uiText('排除 ')+selectedApp);
 if(lastExcludedApp&&!state.usage.preferences.excludedApps.some(name=>usageIdentity(name)===usageIdentity(lastExcludedApp)))lastExcludedApp='';
 undo.classList.toggle('hidden',!canConfigure||!lastExcludedApp);undo.disabled=usageBusy;
 if(lastExcludedApp)undo.setAttribute('aria-label',uiText('撤销排除 ')+lastExcludedApp);
 const bucket=data.buckets.find(b=>b.start===usageBoardBucket);if(!bucket)usageBoardBucket=null;
 const barsKey=JSON.stringify([usagePeriod,data.buckets.map(b=>b.start)]),bars=$('usage-board-bars');
 if(barsKey!==usageBoardBarsKey){
  usageBoardBarsKey=barsKey;bars.replaceChildren();
  for(const b of data.buckets){
   const button=document.createElement('button');button.type='button';button.className='usage-hour';button.dataset.start=String(b.start);
   const track=document.createElement('span');track.className='usage-hour-track';track.setAttribute('aria-hidden','true');track.append(document.createElement('i'),document.createElement('i'));track.lastChild.className='idle';
   const label=document.createElement('small');label.setAttribute('aria-hidden','true');button.append(track,label);
   button.addEventListener('click',()=>{usageBoardBucket=usageBoardBucket===b.start?null:b.start;usageBoardPage=0;$('usage-board-records').scrollTop=0;renderUsageBoard();});bars.append(button);
  }
 }
 const peak=Math.max(1,...data.buckets.map(b=>b.activeMs+b.idleMs));
 data.buckets.forEach((b,i)=>{
  const button=bars.children[i],date=new Date(b.start),label=usagePeriod==='today'?String(date.getHours()).padStart(2,'0'):usagePeriod==='week'?date.toLocaleDateString(regionLocale(),{weekday:'narrow'}):String(date.getDate());
  button.lastChild.textContent=usagePeriod==='week'||i===0||i===data.buckets.length-1||(usagePeriod==='today'?date.getHours()%6===0:date.getDate()%5===0)?label:' ';
  button.title=uiText("{0} · 使用 {1} · 空闲 {2}", usageBucketLabel(b), usageLiveDuration(b.activeMs), usageLiveDuration(b.idleMs));button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(usageBoardBucket===b.start));button.disabled=b.start>now;
  button.firstChild.firstChild.style.height=(b.activeMs/peak*100)+'%';button.firstChild.lastChild.style.height=(b.idleMs/peak*100)+'%';
 });
 $('usage-board-chart-unit').textContent=usagePeriod==='today'?uiText('按小时'):uiText('按天');
 $('usage-board-chart-detail').textContent=bucket?usageBucketLabel(bucket):'';
 const ranked=usageSortByCount?[...data.apps].sort((a,b)=>b.count-a.count||b.duration-a.duration||a.app.localeCompare(b.app)):data.apps;
 const sortButton=$('usage-rank-order');sortButton.textContent=usageSortByCount?uiText('按记录段数'):uiText('按用时');sortButton.setAttribute('aria-pressed',String(usageSortByCount));
 const rankKey=JSON.stringify([usageSortByCount,ranked.map(a=>[a.app,a.count,Math.floor(a.duration/1000)])]);
 if(rankKey!==usageBoardRankKey){
  usageBoardRankKey=rankKey;const list=$('usage-board-ranking'),scroll=list.scrollTop,focus=list.contains(document.activeElement)?document.activeElement.dataset.appKey:null;list.replaceChildren();
  for(const [index,row] of ranked.entries()){
   const item=document.createElement('button');item.type='button';item.dataset.appKey=usageIdentity(row.app);item.onclick=()=>openUsageRecords(row.app);item.className='usage-board-rank';const order=document.createElement('span'),name=document.createElement('strong'),duration=document.createElement('span'),bar=document.createElement('i');
   order.textContent=String(index+1).padStart(2,'0');order.className='usage-rank-order';name.textContent=usageAppLabel(row.app);name.title=row.app;
   duration.textContent=usageSortByCount?row.count+uiText(' 段'):usageLiveDuration(row.duration);const share=usageSortByCount?row.count/ranked[0].count:data.activeMs?row.duration/data.activeMs:0;duration.title=usageLiveDuration(row.duration)+' · '+row.count+uiText(' 个记录段');bar.style.width=(share*100)+'%';
   item.append(order,name,duration,bar);list.append(item);
  }
  if(focus)([...list.children].find(b=>b.dataset.appKey===focus)||list).focus({preventScroll:true});list.scrollTop=scroll;
 }
 const records=filteredUsageRecords(data.records,usageBoardFilter,bucket);
 usageExportScope=records.length&&!historic?.pending&&!historic?.error?{start:bucket?Math.max(bucket.start,range.start):range.start,end:bucket?Math.min(bucket.end,range.end):range.end,filter:usageBoardFilter,excludedApps:[...state.usage.preferences.excludedApps]}:null;
 $('usage-export-selection').disabled=!usageExportScope||$('usage-board-export').disabled;

 const pages=Math.max(1,Math.ceil(records.length/50));usageBoardPage=Math.min(usageBoardPage,pages-1);
 $('usage-board-record-count').textContent=uiText("{0} 条记录", records.length);$('usage-board-page').textContent=`${usageBoardPage+1} / ${pages}`;
 $('usage-board-page').parentElement.classList.toggle('hidden',pages<=1);
 $('usage-board-record-count').classList.toggle('hidden',!records.length);
 $('usage-board-prev').disabled=usageBoardPage===0;$('usage-board-next').disabled=usageBoardPage===pages-1;
 $('usage-board-reset').classList.toggle('hidden',!bucket&&!usageBoardFilter);
 $('usage-board-record-scope').textContent=(usagePreview?uiText('示例 · '):'')+(bucket?usageBucketLabel(bucket)+uiText('内'):periodName)+'';
 const pageRows=records.slice(usageBoardPage*50,(usageBoardPage+1)*50),recordKey=JSON.stringify([usagePeriod,usageBoardPage,usageBoardFilter,usageBoardBucket,pageRows]);
 if(recordKey!==usageBoardRecordKey){
  usageBoardRecordKey=recordKey;const list=$('usage-board-records'),scroll=list.scrollTop,opened=new Set([...list.querySelectorAll('details[open]')].map(e=>e.dataset.segment));list.replaceChildren();
  if(!pageRows.length){const empty=document.createElement('p');empty.className='usage-board-empty';empty.textContent=data.available?(data.records.length?uiText('此筛选下没有记录'):data.enabled?uiText('暂无记录'):uiText('这段时间还没有记录')):uiText('请在 Windows 桌面版查看真实记录');list.append(empty);}
  for(const row of pageRows){
   const item=document.createElement('div');item.className='usage-board-record'+(row.kind==='idle'?' idle':'');const name=document.createElement('strong'),duration=document.createElement('span'),time=document.createElement('time');
   name.textContent=row.kind==='idle'?uiText('空闲'):usageAppLabel(row.app);name.title=row.app||uiText('无操作时间');duration.textContent=usageLiveDuration(row.end-row.start);
   time.dateTime=new Date(row.start).toISOString();time.textContent=usageDate(row.start)+' '+usageClock(row.start,true)+' — '+(usageDate(row.end)!==usageDate(row.start)?usageDate(row.end)+' ':'')+usageClock(row.end,true);
   const detail=document.createElement('details'),caption=document.createElement('summary'),info=document.createElement('span');
   detail.dataset.segment=String(row.originStart);detail.open=opened.has(detail.dataset.segment);
   caption.textContent=dateKey(row.originStart)!==dateKey(row.originEnd-1)?uiText('跨日记录'):uiText('记录详情');
   info.textContent=(row.app||uiText('空闲'))+' · '+dateKey(row.originStart)+' '+usageClock(row.originStart,true)+' — '+dateKey(row.originEnd)+' '+usageClock(row.originEnd,true);
   detail.append(caption,info);item.append(name,duration,time,detail);list.append(item);
  }list.scrollTop=scroll;
 }
}
function openUsageRecords(app){
 if(!dashboardOpen){usageOffset=0;usageHistoric=null;usageBoardBucket=null;openDashboard();}
 usageBoardFilter='app:'+usageIdentity(app);usageBoardPage=0;
 switchDashboardView(false,false,true);renderUsageBoard();
 $('usage-board-records').scrollTop=0;$('usage-board-filter').focus({preventScroll:true});
}
$('usage-dashboard-open').addEventListener('click',()=>{if(!dashboardOpen)openDashboard();switchDashboardView(false,false,true);});
async function changeAppExclusion(undo){
 if(usageBusy||usagePreview||!usageSnapshot.available||!desktop?.usage?.configure)return;
 const prefs=state.usage.preferences;
 const app=undo?lastExcludedApp:$('usage-board-filter').selectedOptions[0]?.dataset.app;
 if(!app)return;
 const same=name=>usageIdentity(name)===usageIdentity(app);
 if(undo!==prefs.excludedApps.some(same))return;
 if(!undo&&prefs.excludedApps.length>=100){toast(uiText('排除列表已满，可在记录设置中调整'));return;}
 const excludedApps=undo?prefs.excludedApps.filter(name=>!same(name)):[...prefs.excludedApps,app];
 usageBusy=true;renderUsageBoard();
 try{
  const snapshot=await desktop.usage.configure({...prefs,excludedApps});
  if(snapshot)receiveUsage(snapshot);
  if(!snapshot?.preferences){state.usage.preferences={...prefs,excludedApps};save();}
  lastExcludedApp=undo?'':app;
  if(undo)usageBoardFilter='app:'+usageIdentity(app);
  toast(undo?uiText('已恢复统计'):uiText('已排除 ')+app);
 }catch{toast(uiText('设置未能保存，请重试'));}
 finally{usageBusy=false;renderUsage();}
}
$('usage-board-exclude').addEventListener('click',()=>changeAppExclusion(false));
$('usage-board-undo-exclude').addEventListener('click',()=>changeAppExclusion(true));
$('usage-board-settings').addEventListener('click',()=>{showPage('usage');$('usage-options').click();});
for(const button of document.querySelectorAll('[data-usage-board-period]'))button.addEventListener('click',()=>{usagePeriod=button.dataset.usageBoardPeriod;usageOffset=0;usageHistoric=null;usageBoardBucket=null;usageBoardPage=0;$('usage-board-records').scrollTop=0;renderUsage();});
$('usage-board-filter').addEventListener('change',()=>{usageBoardFilter=$('usage-board-filter').value;usageBoardPage=0;$('usage-board-records').scrollTop=0;renderUsageBoard();});
$('usage-board-reset').addEventListener('click',()=>{usageBoardFilter='';usageBoardBucket=null;usageBoardPage=0;$('usage-board-records').scrollTop=0;renderUsageBoard();});
for(const [id,step] of [['usage-board-prev',-1],['usage-board-next',1]])$(id).addEventListener('click',()=>{usageBoardPage=Math.max(0,usageBoardPage+step);$('usage-board-records').scrollTop=0;renderUsageBoard();});
desktop?.usage?.onUpdate?.(receiveUsage);
if(desktop?.usage?.getSnapshot){const revision=usageRevision;Promise.resolve().then(()=>desktop.usage.getSnapshot()).then(value=>{if(revision===usageRevision)receiveUsage(value);}).catch(()=>{if(revision===usageRevision)receiveUsage(null);});}
renderUsage();
setupContextHelp();

window.islandCore=Object.freeze({
 projectLedger:id=>state.finance.entries.filter(e=>e.projectId===id).sort((a,b)=>b.date.localeCompare(a.date)).map(e=>({id:e.id,label:[e.date,e.category,(e.type==='income'?'+':'−')+money(e.cents)].join(' · ')})),
 openLedgerRecord:id=>{const e=state.finance.entries.find(item=>item.id===id);if(!e)return;showPage('ledger');$('ledger-month').value=e.date.slice(0,7);ledgerFollowCurrent=false;renderLedger();openLedgerEditor(e);},
 wrapShelf:()=>shelf.map(item=>({id:item.id,name:item.file.name})),
 revealWrapFile:id=>{
  if(!shelf.some(item=>item.id===id)){toast(uiText('材料已移出文件架'));return;}
  showPage('files');openIsland(true,false);setShelfFilter(false);
  const row=[...$('file-list').children].find(el=>el.dataset.shelfId===id);
  if(row){row.tabIndex=-1;row.focus();row.scrollIntoView?.({block:'nearest'});}
 },
 displayPreview,
 focusEditSummary:()=>{
  const a=state.activeFocus,last=lastFocusRound(state);
  const canExtend=!a&&!state.focus.running&&state.focus.mode==='focus'&&state.focus.remainingMs===0&&last?.reason==='completed'&&last.timing!=='up'&&!state.focusRecords.some(r=>r.splitFrom===last.id);
  return {activeId:a?.id,runningId:a?.status==='running'?a.id:null,paused:a?.status==='paused',note:a?.status==='paused'?a.pauses?.at(-1)?.note:'',pendingId:a?.idleRanges?.length?a.id:state.focusRecords.findLast(r=>r.idleRanges?.length)?.id,extendId:canExtend?last.id:null};
 },
 reveal:()=>openIsland(true,false),
 petGrowth:Object.freeze({
  delivery:creditFileDelivery,
  get:()=>growthStore.snapshot(), enable:value=>{const next=growthStore.enable(value);growthPolicyEpoch++;return next;},focusOpt:value=>{const next=growthStore.setFocusEnabled(value);growthPolicyEpoch++;return next;},
  clear:expected=>{
   if(expected&&JSON.stringify(expected)!==JSON.stringify(growthStore.snapshot()))throw Error('进度有变化，请重新预览');
   const next=growthStore.clear();growthPolicyEpoch++;return next;
  },
  undo:()=>growthStore.undo(),exportData:()=>growthStore.exportData(),
  previewImport:data=>growthStore.previewImport(data),importData:(...args)=>growthStore.importData(...args)
 }),
 companion:Object.freeze({setAffinity:value=>{if(!eyeInteraction.setAffinity(value))return false;petAffinity=value;syncPetTraits();return true;},setGrowth:setCompanionGrowth}),
 petOfficeOptions:()=>({quiet:state.settings.petFocusQuiet,target:state.settings.petRecallTarget,project:!!window.islandPetProjectAvailable?.()}),
 setPetOfficeOption:(key,value)=>{
   if(!(key==='petFocusQuiet'&&typeof value==='boolean')&&!(key==='petRecallTarget'&&PET_RECALL_TARGETS.includes(value)))return false;
   const before=state.settings[key];state.settings[key]=value;
   if(!save()){state.settings[key]=before;return false;}
   syncPetTraits();update();return true;
 },
 navigationPreferences:()=>({pins:[...state.office.pins],navigationVersion:state.office.navigationVersion}),
 snapshot:()=>JSON.parse(JSON.stringify(state)),
 action:(type,payload)=>{const before=JSON.parse(JSON.stringify(state)),result=officeAction(state,type,payload);if(result.ok){if(['weekly-schedule','schedule-day-hours','setup-complete'].includes(type))checkedDailyDate='';if(!save()){state=before;window.dispatchEvent(new CustomEvent('island-state'));return {ok:false,error:'本机存储未能保存，请释放空间后重试'};}if(type==='setup-complete')applyAppearance();renderTodos();update();}return JSON.parse(JSON.stringify(result));},
 focus:(id,blockId)=>{const task=state.todos.find(t=>t.id===id);if(task)startTodoFocus(task,blockId);},
 recurring:()=>{cancelHoverTimers();pageArrivalGraceUntil=Date.now()+1500;showPage('todos');historyOpen=false;todoView='daily';renderTodos();syncSubviewHeader();openIsland(true,false);$('add-todo-prompt').focus();},
 page:value=>{if(pages.includes(value)){showPage(value);openIsland(true,false);}},
 dashboard:(targetView='priority')=>openDashboard({targetView}),
 rememberLedgerDraft,
 quickTask:()=>openQuickTask(),
 jumpCard:key=>{
  const fromLedgerMonth=page==='ledger'&&key==='salary'?$('ledger-month').value:null;
  const card=({focusHistory:'focus',newExpense:'ledger',salary:'work',monthly:'ledger'})[key]||key;
  if(!pages.includes(card))return;
  if(card==='focus'){closeFocusRecords();closeFocusPicker();closeFocusConfig();}
  showPage(card);openIsland(true,false);
  if(key==='focusHistory')$('open-focus-records').click();
  if((key==='ledger'||key==='newExpense')&&restoreJumpLedger())return;
  if(key==='newExpense')$('ledger-add').click();
  if(key==='salary'){
   $('open-salary').click();
   if(fromLedgerMonth){$('salary-month').value=fromLedgerMonth;showSalaryMonth(fromLedgerMonth);financeReturnFocus='ledger-month';}
  }
  if(key==='monthly')$('ledger-monthly-open').click();
 },
 settings:()=>{if(window.islandOfficeNavigationBusy?.()){toast(uiText('正在保存，请稍候'));return;}const fromOffice=island.classList.contains('office-mode');if(fromOffice)window.dispatchEvent(new Event('island-workspace-suspend'));showPage(page);settingsReturnToOffice=fromOffice;openSettings();},
 contract:()=>returnWorkspaceCard(),
 foldPet:()=>openIsland(false,false),
 mountPetTransfer:()=>mountPetTransfer({host:$('pet-transfer'),desktop,settings:()=>state.settings,refresh:()=>{
   storePetPreference();
   for(const [id,key] of Object.entries(petChoices))$(id).checked=state.settings[key];
   return !storageIssue;
 },toast}),
 icon:name=>uiIcon(name),toast,expression:name=>{if(['happy','curious'].includes(name))flashFace(name,1200);},remind:(type,trip)=>{if(type==='weather-due'){
  const end=Number.isFinite(trip?.end)?trip.end:Date.now();
  alarmLabels[type]=end>Date.now()?'快下班了，记得带伞':'下班了，记得带伞';
  const tripTime=t=>new Date(t).toLocaleTimeString(regionLocale(),{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',...timeOptions(state.settings.timeFormat)});
  weatherTripLabel=Number.isFinite(trip?.until)?'通勤 '+tripTime(end)+'–'+tripTime(trip.until):'';
  deferredWeatherDeadline=end+15*60000;raiseAlarm(type);
 }},
 capture:()=>{$('shelf-capture').click();},
 workspaceView:(key,{direction=1,animate=true,detail='',force=false}={})=>{
  const tone=({pet:'todos',home:'todos',tasks:'todos',agenda:'calendar',projects:'todos',assistant:'ai',vision:'files',ritual:'calendar',settings:'todos',connections:'todos',weather:'water',backup:'files',setup:'todos'})[key];if(!tone||!island.classList.contains('office-mode'))return;
  const routeKey=key+':'+detail,changed=force||island.dataset.workspaceRoute!==routeKey;island.dataset.workspaceRoute=routeKey;island.dataset.workspaceView=key;island.dataset.activePage=tone;document.documentElement.style.setProperty('--accent',colors[tone][0]);document.documentElement.style.setProperty('--accent-soft',colors[tone][1]);
  if(changed&&animate&&opened)reactCharacter('page',direction);
 },
 workspace:({preserveCard=false}={})=>{
  if(island.classList.contains('office-mode')&&!document.getElementById('office-workspace')?.classList.contains('hidden'))return;
  const financePanel=preserveCard?document.querySelector('.panel:not(.hidden) .finance-editor:not(.hidden)'):null;
  const origin=financePanel?{page,id:financePanel.id,returnId:financeReturnFocus,financeOrigin,scroll:financePanel.scrollTop,details:[...financePanel.querySelectorAll('details')].map(el=>[el,el.open]),focus:financePanel.contains(document.activeElement)?document.activeElement:null}:null;
  showPage(page,{keepDashboardBounds:dashboardOpen});cancelContentAnimations();dashboardOpen=true;cancelHoverTimers();clearTimeout(resizeTimer);if(!opened)openIsland(true,false);
  assistantCardOrigin=origin;
  const request=++dashboardRequest;
  for(const id of [...pages,'settings']){$('panel-'+id).classList.add('hidden');$('panel-'+id).inert=true;}
  $('today-dashboard').classList.add('hidden');$('today-dashboard').inert=true;
  island.classList.add('office-mode');
  $('music-rhythm').title=uiText('优先级看板');$('music-rhythm').setAttribute('aria-label',uiText('打开优先级看板'));
  document.querySelector('.tabs').inert=true;$('panel-title').textContent=uiText('工作空间');$('back-settings').classList.remove('hidden');
  for(const id of ['previous','next','open-settings'])$(id).classList.add('hidden');
  if(desktop?.setDashboard)desktop.setDashboard(true).then(size=>{if(opened&&dashboardOpen&&request===dashboardRequest){applyDashboardSize(size);island.classList.add('dashboard-mode');}}).catch(()=>showPage(page));
  else{syncPreviewLayout();island.classList.add('dashboard-mode');}
 },
 revision:()=>stateRevision,
 restore:(raw,options={})=>{
  if(raw?.version!==2||!Array.isArray(raw.todos))throw Error('备份数据无效');
  if(options.expectedRevision!==undefined&&options.expectedRevision!==stateRevision)throw Error('本机资料已变化，请重新预览');
  const previous=JSON.stringify(state),next=normalizeState(raw);
  if(typeof options.receipt==='string'&&/^[a-f0-9-]{36}$/.test(options.receipt))next.restoreReceipt=options.receipt;
  try{if(!options.nativeCheckpoint)localStorage.setItem(STORAGE_KEY+'-before-restore',previous);localStorage.setItem(STORAGE_KEY,JSON.stringify(next));}catch{throw Error('本机空间不足，未替换当前数据');}
  clearPriorityUndo();
  state=next;checkedDailyDate='';stateRevision++;storageIssue=false;
  // Durable commit is complete: a rendering failure must never roll back owned attachments.
  try{applyAppearance();window.dispatchEvent(new CustomEvent('island-state'));renderTodos();update();updateStorageLabel();}catch{toast(uiText('资料已恢复，请重新打开页面刷新显示'));}
  return true;
 }
});
let priorMeetingOpen=false;
const meetingHandle=document.createElement('button');
meetingHandle.id='meeting-handle';meetingHandle.title=uiText('结束演示');meetingHandle.setAttribute('aria-label',uiText('结束演示'));meetingHandle.textContent='◦';meetingHandle.hidden=true;island.append(meetingHandle);
function maskMeeting(active){
 if(active){priorMeetingOpen=opened;if(pendingAlarms.size)dismissAlarm({carryAll:true});openIsland(false,false);}
 island.classList.toggle('meeting-clock',active);meetingHandle.hidden=!active;
 if(active)$('expanded').inert=true;else if(priorMeetingOpen)openIsland(true,false);
}
meetingDesk=createMeetingDesk({document,snapshot:()=>state,retire:(type,at)=>{if(dueTimes.get(type)===at)expireReminder(type);},
 deliver:r=>raiseAlarm(r.type,r.at,true,r),focus:(r,mins)=>{
  if(state.focus.running||state.activeFocus||mins>180){toast(uiText('请先结束当前专注，或选择较短时段'));return false;}
  const task=state.todos.find(t=>t.id===r.taskId);if(!task)return false;
  const original=JSON.parse(JSON.stringify(state)),pref=state.settings.focus;
  if(state.focus.mode!=='focus')selectMode(state,'focus');
  if(!configureFocus(state,'down',mins))return false;
  const ok=startTodoFocus(task,r.blockId);if(!ok)state=original;else state.settings.focus=pref;save();return ok;
 },weather:()=>desktop?.weather?.snapshot(),water:()=>$('add-water').click(),saveShift:(date,slots)=>window.islandCore.action('schedule-day-hours',{date,expected:scheduleForDate(state.finance,date),slots}).ok,
 mask:maskMeeting,pet:desktop,send:p=>desktop?.meetingPolicy?.(p),notice:toast});
meetingHandle.onclick=()=>{meetingDesk.policy.presentation=false;maskMeeting(false);meetingDesk.sync();};
$('habit-open').onclick=()=>meetingDesk.openHabits();
$('meeting-desk-open').onclick=()=>meetingDesk.open();
desktop?.onMeetingCommand?.(key=>{if(key==='exit-show'){meetingHandle.click();return;}if(key==='commute'&&!meetingDesk.policy.presentation){openPetBrief('weather');return;}if(key==='desk'&&!meetingDesk.policy.presentation)openIsland(true,false);meetingDesk.petAction(key);});
let previousGuest=meetingDesk.policy.guest;window.addEventListener('island-meeting-privacy',()=>{if(meetingDesk.policy.guest!==previousGuest){previousGuest=meetingDesk.policy.guest;growthPolicyEpoch++;}});
meetingDesk.sync();if(meetingDesk.policy.presentation)maskMeeting(true);
window.islandMeetingPreferences={export:()=>meetingDesk.exportPrefs(),import:(p,profile)=>meetingDesk.importPrefs(p,profile),backup:v=>meetingDesk.setBackup(v)};
window.dispatchEvent(new Event('island-core-ready'));

if(desktop?.pendingHistory) (async()=>{
  try{
    const request=await desktop.pendingHistory();
    if(!request)return;
    const previous=state;
    const {draft,added}=prepareHistoryImport(previous,request.selections);
    if(added){
      state=draft;
      if(!save()){state=previous;return;}
      renderTodos();
      toast(uiText('已从历史记录添加 ')+added+uiText(' 项周期任务'));
    }
    await desktop.historySaved(request.id);
  }catch(error){toast(uiText('历史任务转换未完成：')+error.message);}
})();
