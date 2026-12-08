import { uiText } from './locale.mjs';
import {formatBytes} from './model.mjs';
// All file IO and attachment transactions stay in the trusted main process.
export function createBackup({document,core,api,onRestored=()=>{}}){
 const window=document.defaultView;
 const labels={tasks:uiText('项目与待办'),settings:uiText('偏好与工作时间'),finance:uiText('工资与账本'),history:uiText('专注、完成与日结记录'),attachments:uiText('任务附件'),growth:uiText('桌宠成长')};
 let exportScopes={tasks:true,settings:true,finance:false,history:true,attachments:true,growth:false},scopes={...exportScopes},candidate=null,plan=null,revision=0,mode='merge',conflict='local',busy=false,host=null,checkpoint=false,pendingFinish=null,error='',generation=0;
 const feedback=kind=>window.dispatchEvent(new window.CustomEvent('island-workspace-feedback',{detail:{kind,source:'backup'}}));
 const node=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const button=(text,fn,primary=false)=>{const b=node('button',primary?'ow-button ow-primary':'ow-button',text);b.type='button';b.disabled=busy;b.addEventListener('click',fn);return b;};
 let step='',protect=false,unlockToken='',password='',repeatPassword='',unlockPassword='';
 const progress={open:uiText('正在读取备份…'),checkpoint:uiText('正在读取副本…'),preview:uiText('正在预览…'),apply:uiText('正在应用恢复…'),finish:uiText('正在完成恢复…'),rollback:uiText('正在撤回附件…'),cancel:uiText('正在取消恢复…'),export:uiText('正在保存备份…'),exportPreview:uiText('正在准备预览…')};
 const announce=node('span','sr-only');announce.setAttribute('role','status');
 function setStep(key){
  step=key;announce.textContent=progress[key]||'';draw();
 }
 function action(key,label,run,primary=false){
  const keyDownStep=step===key;
  const control=button(keyDownStep?progress[key]:label,async()=>{
   if(busy)return;
   const hadFocus=document.activeElement===control;
   generation++;busy=true;error='';window.officeInteractionBusy=true;setStep(key);
   try{if(!api?.backupOpen)throw Error('请使用新版桌面客户端');await run();}
   catch(e){error=String(e?.message||e).replace(/^Error invoking remote method '[^']+': Error: /,'');}
   finally{
    busy=false;window.officeInteractionBusy=false;if(error)feedback('error');setStep('');
    if(hadFocus&&host?.isConnected&&document.activeElement===document.body){
     const next=host.querySelector('[data-step="'+key+'"]:not(:disabled)')||host.querySelector('[data-step="finish"],[data-step="rollback"],[data-step="preview"],[data-step="open"]');
     next?.focus({preventScroll:true});
    }
   }
  },primary);
  control.dataset.step=key;if(keyDownStep)control.setAttribute('aria-busy','true');
  return control;
 }
 function counts(summary,selected){
  const groups=[];
  if(selected.tasks){
   groups.push('任务 '+summary.tasks,'项目 '+summary.projects);
   if(summary.dailyTemplates)groups.push('周期规则 '+summary.dailyTemplates);
  }
  if(selected.settings)groups.push(labels.settings);
  if(selected.finance)groups.push('流水 '+summary.ledger);
  if(selected.history)groups.push('专注 '+summary.focus,'完成记录 '+(summary.completions??0));
  if(selected.attachments)groups.push('附件 '+summary.attachments);
  if(selected.growth)groups.push(labels.growth);
  return groups.join(' · ');
 }
 const differenceLabels={tasks:uiText('待办'),projects:uiText('项目'),ledger:uiText('流水'),focus:uiText('专注'),completions:uiText('完成记录'),settings:uiText('偏好与作息'),salary:uiText('底薪'),dailyTemplates:uiText('周期规则')};
 function choices(value,available,onChange){
  const grid=node('div','ow-backup-scopes'),hintId=value===exportScopes?'backup-export-attachments-help':'backup-restore-attachments-help';
  const needsTasks=available.attachments&&!value.tasks;
  for(const [key,label] of Object.entries(labels)){
   const row=node('label','ow-backup-scope'),input=node('input',''),caption=node('span','',label);
   input.type='checkbox';input.checked=value[key];input.dataset.scope=key;
   input.disabled=busy||!available[key]||(key==='attachments'&&needsTasks);
   if(needsTasks&&(key==='tasks'||key==='attachments'))input.setAttribute('aria-describedby',hintId);
   if(needsTasks&&key==='attachments'){
    const hint=node('small','ow-backup-help',uiText('需先勾选「项目与待办」'));hint.id=hintId;caption.append(hint);
   }
   input.addEventListener('change',()=>{
    value[key]=input.checked;
    if(!value.tasks)value.attachments=false;
    onChange();draw();
   });
   row.append(input,caption);grid.append(row);
  }
  return grid;
 }
 function strategy(group,title,options,current,change){
  const field=node('fieldset','ow-backup-strategy'),row=node('div','ow-backup-options');
  field.disabled=busy;field.append(node('legend','',title),row);
  for(const [value,text] of options){
   const label=node('label',''),radio=node('input','');
   radio.type='radio';radio.name=group;radio.value=value;radio.checked=value===current;
   radio.dataset.strategy=group+'-'+value;
   radio.onchange=()=>{if(!radio.checked)return;change(value);plan=null;draw();};
   label.append(radio,node('span','',text));row.append(label);
  }
  return field;
 }
 const hasOffice=s=>['tasks','settings','finance','history'].some(k=>s[k]);
 const presetKey='island-backup-export-scopes-v1';
 let preset=null;
 try{
  const saved=JSON.parse(window.localStorage.getItem(presetKey));
  if(saved&&Object.keys(labels).every(k=>typeof saved[k]==='boolean'))preset=saved;
 }catch{}
 function savePreset(){
  try{
   window.localStorage.setItem(presetKey,JSON.stringify(exportScopes));
   preset={...exportScopes};draw();core.toast(uiText('已保存常用范围'));
  }catch{core.toast(uiText('未能保存范围，请重试'));}
 }
 function applyPreset(){
  if(!preset)return;
  discardExport();exportScopes={...preset};
  if(!core.petGrowth)exportScopes.growth=false;
  if(!exportScopes.tasks)exportScopes.attachments=false;
  draw();
 }
 function snapshotWithPreferences(){
  const snapshot=core.snapshot(),prefs=window.islandMeetingPreferences?.export();
  if(prefs)snapshot.interactionPrefs=prefs;
  return snapshot;
 }
 const journalKey='island-pet-growth-restore-v1';
 let exportPreview=null,exportObserver=null;
 function discardExport(){
  exportObserver?.disconnect();exportObserver=null;
  const token=exportPreview?.token;exportPreview=null;
  if(token)void api.backup({discardToken:token}).catch(()=>{});
 }
 function watchPrepared(prepared){
  exportPreview=prepared;
  if(!host?.isConnected){discardExport();return;}
  exportObserver=new window.MutationObserver(()=>{
   if(!host.isConnected){discardExport();draw();}
  });
  exportObserver.observe(host.parentNode,{childList:true});
 }

 const resultKey='island-last-restore-summary-v1';
 let lastResult='';
 try{lastResult=window.localStorage.getItem(resultKey)||'';}catch{}
 function rememberResult(){
  // Only selected categories and counts from the source file belong in the receipt.
  lastResult=candidate?counts(candidate.summary,scopes):'';
  try{
   if(lastResult)window.localStorage.setItem(resultKey,lastResult);
   else window.localStorage.removeItem(resultKey);
  }catch{}
 }
 function pendingGrowth(){
  const text=window.localStorage.getItem(journalKey);return text?JSON.parse(text):null;
 }
 function reconcileGrowth(){
  const pending=pendingGrowth();if(!pending)return;
  if(core.snapshot().restoreReceipt===pending.id){
   if(pending.data)core.petGrowth?.importData(pending.data);
   if(pending.prefs){
    if(!window.islandMeetingPreferences)return;
    window.islandMeetingPreferences.import(pending.prefs,pending.profile);
   }
  }
  window.localStorage.removeItem(journalKey);
 }
 function selectGrowthOnly(){
  discardExport();exportScopes=Object.fromEntries(Object.keys(labels).map(k=>[k,k==='growth']));draw();
 }
 const open=(checkpoint,unlock=false)=>async()=>{const r=await api.backupOpen(unlock?{unlockToken,password:unlockPassword}:{checkpoint});if(r.cancelled)return;unlockPassword='';unlockToken=r.unlockToken||'';if(unlockToken){candidate=null;plan=null;return;}candidate=r;plan=null;mode='merge';conflict='local';scopes={...r.summary.scopes};};
 async function cancelCandidate(){
  await api.backupCancel();candidate=null;plan=null;
 }
 async function finishPending(){
  if(!pendingFinish)return;
  const committed=pendingFinish.commit;setStep(committed?'finish':'rollback');reconcileGrowth();
  await api.backupFinish(pendingFinish);if(committed)rememberResult();pendingFinish=null;candidate=null;plan=null;checkpoint=true;await onRestored();
  core.toast(committed?uiText('资料已恢复'):uiText('已撤回临时附件'));if(committed)feedback('success');
 }
 async function previewRestore(){
  const growth=scopes.growth?core.petGrowth.previewImport(candidate.growth):null;
  revision=core.revision();
  const office=hasOffice(scopes)?await api.backupPreview({token:candidate.token,current:snapshotWithPreferences(),scopes,mode,conflict}):null;
  plan={office,growth};
 }
 async function apply(){
  if(!plan)return;
  if(plan.office&&mode==='replace'&&!window.confirm(uiText('确认替换所选资料？可从恢复前副本撤销。')))return;
  if(plan.growth&&JSON.stringify(core.petGrowth.previewImport(candidate.growth))!==JSON.stringify(plan.growth)){
   plan=null;throw Error('本机成长已变化，请重新预览');
  }
  if(!plan.office){
   core.petGrowth.importData(candidate.growth);rememberResult();candidate=null;plan=null;core.toast(uiText('成长资料已合并'));feedback('success');return;
  }
  if(revision!==core.revision()){plan=null;throw Error('本机资料已变化，请重新预览');}
  const id=plan.office.planId,r=await api.backupApply(id);
  try{
   if(plan.growth||r.state.interactionPrefs)window.localStorage.setItem(journalKey,JSON.stringify({id,...(plan.growth?{data:candidate.growth}:{}),...(r.state.interactionPrefs?{prefs:r.state.interactionPrefs,profile:window.islandMeetingPrivacy?.().profile}:{})}));
   core.restore(r.state,{expectedRevision:revision,nativeCheckpoint:true,receipt:id});
  }catch(e){
   pendingFinish={planId:id,commit:false};setStep('rollback');
   try{await api.backupFinish(pendingFinish);pendingFinish=null;}catch{ /* Retry from the existing journal. */ }
   plan=null;throw e;
  }
  pendingFinish={planId:id,commit:true};await finishPending();
 }
 async function saveExport(){
  if(exportPreview){
   const result=await api.backup({saveToken:exportPreview.token});if(result.expired){discardExport();throw Error('导出预览已过期，请重新预览');}if(!result.ok)return;discardExport();
  }else{
   if(protect&&(!password||password!==repeatPassword))throw Error(uiText('请两次输入相同的备份口令'));
   const withGrowth=exportScopes.growth;
   const result=await api.backup({state:hasOffice(exportScopes)?snapshotWithPreferences():{},scopes:exportScopes,
    ...(protect?{password}:{}),...(withGrowth?{growth:core.petGrowth.exportData(),prepare:true}:{})});
   if(withGrowth){watchPrepared(result);return;}if(!result.ok)return;
  }
  password='';repeatPassword='';core.toast(uiText('备份已保存'));feedback('success');
 }
 function secret(label,value,change){const row=node('label','ow-field'),box=node('input','');box.type='password';box.autocomplete='off';box.maxLength=256;box.value=value;box.disabled=busy;box.oninput=()=>change(box.value);row.append(node('span','',uiText(label)),box);return row;}
 function draw(){if(!host)return;const presetsOpen=host.querySelector('.ow-scope-presets')?.open,lastResultOpen=host.querySelector('.ow-backup-last-result')?.open,active=document.activeElement,inside=host.contains(active),strategyKey=inside?active.dataset.strategy:null,label=inside?active.getAttribute('aria-label'):null,scope=inside?active.dataset.scope:null,scopeGroup=scope?[...host.querySelectorAll(`[data-scope="${scope}"]`)].indexOf(active):-1,buttonText=inside&&active.tagName==='BUTTON'?active.textContent:null,scroller=host.closest('.ow-body'),scroll=scroller?.scrollTop;if(!announce.parentNode)host.append(announce);
  for(const child of [...host.children])if(child!==announce)child.remove();
  host.append(node('h3','sr-only',uiText('备份与恢复')));
  if(error){const message=node('p','ow-backup-error',uiText(error));message.setAttribute('role','alert');host.append(message);}
  if(pendingFinish){host.append(node('p','ow-muted',pendingFinish.commit?uiText('资料已恢复，正在等待完成收尾。'):uiText('资料未替换，需要撤回临时附件。')),action(pendingFinish.commit?'finish':'rollback',uiText('重试收尾'),finishPending,true));return;}
  const exp=node('section','ow-backup-section');
  exp.append(node('h4','',uiText('导出范围')),choices(exportScopes,Object.fromEntries(Object.keys(labels).map(k=>[k,k!=='growth'||!!core.petGrowth])),discardExport));
  if(exportScopes.settings&&window.islandMeetingPreferences){
   const option=node('label','ow-backup-scope'),input=node('input','');
   input.type='checkbox';input.checked=window.islandMeetingPrivacy().backup;input.disabled=busy||window.islandMeetingPrivacy().guest;
   input.onchange=()=>{window.islandMeetingPreferences.backup(input.checked);discardExport();draw();};
   option.append(input,node('span','',uiText('包含当前互动档案的收藏')));exp.append(option);
  }
  if(exportPreview){
   const fields=Object.keys(labels).filter(k=>exportScopes[k]).map(k=>labels[k]).join('、');
   exp.append(node('p','ow-muted',fields+uiText(' · 匿名来源、每日分类计数 · ')+exportPreview.bytes.toLocaleString()+uiText(' 字节')));
  }
  const saveButton=action(exportScopes.growth&&!exportPreview?'exportPreview':'export',exportScopes.growth&&!exportPreview?uiText('预览导出'):uiText('保存备份'),saveExport,true);
  if(!hasOffice(exportScopes)&&!exportScopes.growth){saveButton.disabled=true;saveButton.title=uiText('至少选择一类资料');}
  const option=node('label','ow-backup-scope'),toggle=node('input','');toggle.type='checkbox';toggle.checked=protect;toggle.disabled=busy;toggle.onchange=()=>{protect=toggle.checked;password='';repeatPassword='';discardExport();draw();};option.append(toggle,node('span','',uiText('使用口令加密备份')));exp.append(option);
  if(protect&&!exportPreview)exp.append(secret('备份口令',password,v=>password=v),secret('再次输入口令',repeatPassword,v=>repeatPassword=v));
  const exportActions=node('div','ow-toolbar'),presets=node('details','ow-scope-presets');
  presets.open=!!presetsOpen;
  const remember=button(uiText('记住范围'),savePreset);remember.disabled=busy||saveButton.disabled;
  presets.append(node('summary','',uiText('常用范围')),remember);
  if(preset)presets.append(button(uiText('使用常用范围'),applyPreset));
  exportActions.append(saveButton,presets);exp.append(exportActions);host.append(exp);
  const imp=node('section','ow-backup-section'),tools=node('div','ow-toolbar');tools.append(action('open',uiText('选择备份'),open(false)));if(checkpoint)tools.append(action('checkpoint',uiText('恢复前副本'),open(true)));imp.append(node('h4','',uiText('恢复资料')),tools);
  if(unlockToken)imp.append(secret('备份口令',unlockPassword,v=>unlockPassword=v),action('unlock',uiText('解锁备份'),open(false,true)));
  if(lastResult){
   const detail=node('details','ow-backup-last-result');detail.open=!!lastResultOpen;
   detail.append(node('summary','',uiText('上次恢复')),node('p','ow-muted',uiText('所选备份内容 · ')+lastResult));imp.append(detail);
  }
  if(candidate){const stamp=Number.isFinite(candidate.exportedAt)?new Date(candidate.exportedAt).toLocaleString():'日期未知';const info=node('div','ow-muted',(candidate.name?candidate.name+' · ':'')+stamp+' · ');
   if(candidate.verified)info.append(uiText('校验完整'));
   else{
    const detail=node('details','ow-legacy-check');
    detail.append(node('summary','',uiText('旧版备份')),node('span','',uiText('旧格式没有整份备份及附件的 SHA-256 校验值。已检查资料结构和附件长度。')));
    info.append(detail);
   }
   imp.append(info,node('p','ow-muted',counts(candidate.summary,scopes)),choices(scopes,candidate.summary.scopes,()=>{plan=null;}));
   tools.append(action('cancel',uiText('取消本次恢复'),cancelCandidate));
   if(candidate.growthWarning)imp.append(node('p','ow-muted',candidate.growthWarning));
   if(hasOffice(scopes)){const methods=node('div','ow-backup-methods');
    methods.append(strategy('restore-mode',uiText('恢复方式'),[['merge',uiText('合并到本机')],['replace',uiText('替换所选资料')]],mode,v=>mode=v));
    if(mode==='merge')methods.append(strategy('restore-conflict',uiText('同一条记录'),[['local',uiText('保留本机')],['incoming',uiText('采用备份')]],conflict,v=>conflict=v));imp.append(methods);
   const hint=node('p','ow-muted',mode==='replace'?uiText('仅替换勾选的资料类别。'):uiText('底薪按生效月份合并，同月差异沿用所选处理方式。'));imp.append(hint);}
   if(hasOffice(scopes)||scopes.growth)imp.append(action('preview',uiText('预览恢复'),previewRestore,!plan));
   if(plan){
    const preview=node('div','ow-backup-preview');preview.append(node('strong','',uiText('恢复后')));
    if(plan.office){const p=plan.office;preview.append(node('p','ow-muted',counts(p.summary,scopes)),node('p','ow-muted',uiText("同 ID 差异 {0} 项 · 新附件 {1}{2}", Object.values(p.conflicts).reduce((a,b)=>a+b,0), p.attachmentAdditions, p.attachmentAdditions&&Number.isFinite(p.attachmentBytes)?'（'+formatBytes(p.attachmentBytes)+'）':'')));
     const differences=Object.entries(p.conflicts).filter(([,value])=>value>0);
     if(differences.length){
      const detail=node('details','ow-backup-differences'),list=node('ul','');
      for(const [key,value] of differences)list.append(node('li','',(differenceLabels[key]??uiText('其他资料'))+' '+value));
      detail.append(node('summary','',uiText('按类别查看差异')),list);preview.append(detail);
     }
    }
    if(plan.growth){const {before,after,conflicts}=plan.growth;
     const percent=v=>Number((v*100).toFixed(4))+'%';
     preview.append(node('p','ow-muted',uiText("成长 {0} → {1} · 好感 {2} → {3}", percent(before.growth), percent(after.growth), percent(before.affinity), percent(after.affinity))),
      node('small','ow-muted',uiText("同源差异 {0} 项，保留当日次数较多的整组记录；独立来源相加", conflicts)));
     const rows=plan.growth.resolutions||[];
     if(rows.length){const detail=node('details','ow-growth-conflicts'),list=node('ul','');
      detail.append(node('summary','',uiText('查看冲突取值')));
      const fmt=v=>[v.stroke,v.play,v.focus].join(' / ');
      for(const row of rows.slice(0,20))list.append(node('li','',row.date+uiText(' · 本机 ')+fmt(row.local)+uiText(' · 导入 ')+fmt(row.incoming)+uiText(' · 保留 ')+fmt(row.kept)));
      detail.append(node('small','ow-muted',(rows.length>20?uiText('前 20 项 · '):'')+uiText('轻抚 / 玩耍 / 专注')),list);preview.append(detail);
     }
    }
    preview.append(action('apply',plan.office&&mode==='replace'?uiText('确认替换'):uiText('确认合并'),apply,true));imp.append(preview);
   }
  }host.append(imp);
  if(inside){const next=strategyKey?host.querySelector('[data-strategy="'+strategyKey+'"]'):scope?[...host.querySelectorAll(`[data-scope="${scope}"]`)][scopeGroup]:label?[...host.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===label):buttonText?[...host.querySelectorAll('button')].find(e=>e.textContent===buttonText):null;if(next&&!next.disabled)next.focus({preventScroll:true});}if(scroller&&scroll!==undefined)scroller.scrollTop=scroll;
 }
 async function refresh(){if(!api?.backupStatus||busy)return;const requestGeneration=generation;try{const s=await api.backupStatus();if(busy||generation!==requestGeneration)return;checkpoint=s.checkpointAvailable;if(s.applied){pendingFinish={planId:s.planId,commit:core.snapshot().restoreReceipt===s.planId};}draw();}catch{}}
 try{reconcileGrowth();}catch{error='成长恢复尚未完成，再次打开备份页可重试';}
 return {selectGrowthOnly,get interactionBusy(){return busy;},render(){try{reconcileGrowth();}catch{error='成长恢复尚未完成，请检查本地存储';}host??=node('div','ow-form ow-backup');draw();void refresh();return host;}};
}
