import { uiText } from './locale.mjs';
import { petModePreview } from './pet-display.mjs';
import { officeAction, moneyCents, slotTime } from './model.mjs';
import { preferencePanel, scheduleEditor, shiftDuration } from './preferences.mjs';

const draftKey='island-setup-draft-v1';
export function readSetupDraft(document){
 try{
  const value=JSON.parse(document.defaultView.localStorage.getItem(draftKey));
  return value&&[0,1,2].includes(value.step)&&[0,1,2].includes(value.furthest)&&value.step<=value.furthest?value:null;
 }catch{return null;}
}
export function onboardingPanel({document,core,labels,keys,iconButton,aiEnabled,onClose}){
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const btn=(text,fn,cls='ow-button')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 const root=el('section','ow-onboarding'),heading=el('div','ow-setup-heading'),body=el('div','ow-setup-body'),footer=el('div','ow-setup-footer'),feedback=el('p','ow-settings-status');feedback.setAttribute('role','status');
 let draft=core.snapshot(),step=0,furthest=0;const fresh=draft.setup?.status==='pending';
 const native=document.defaultView?.islandDesktop;
 let salaryRow,scheduleForm;
 let petMode='top',petChanged=false,petPreview=null,pendingSave=false,savedSetup=null;
 const initialPins=draft.office.pins.slice();
 const saved=draft.setup?.status==='skipped'?readSetupDraft(document):null;
 if(saved){
  furthest=saved.furthest;
  if(Array.isArray(saved.pins)&&saved.pins.length<=5&&new Set(saved.pins).size===saved.pins.length&&saved.pins.every(k=>keys.includes(k)))draft.office.pins=saved.pins.slice();
  if(typeof saved.nickname==='string')draft.profile.nickname=saved.nickname.slice(0,24);
  if(['classic','paper','graphite'].includes(saved.theme))draft.settings.theme=saved.theme;
  if(typeof saved.water==='boolean')draft.water.enabled=saved.water;
  if(typeof saved.notifications==='boolean')draft.settings.notifications=saved.notifications;
  if(['top','stroll'].includes(saved.petMode)){petMode=saved.petMode;petChanged=true;}
 }
 function forgetDraft(){document.defaultView.localStorage.removeItem(draftKey);}
 function defer(){
  if(pendingSave)return;
  if(savedSetup){onClose();return;}
  try{
   if(saved||furthest||JSON.stringify(initialPins)!==JSON.stringify(draft.office.pins)){
    const data={step,furthest,pins:draft.office.pins,nickname:draft.profile.nickname,theme:draft.settings.theme,water:draft.water.enabled,notifications:draft.settings.notifications,
     petMode:petChanged?petMode:null,salary:salaryRow?.querySelector('input').value??saved?.salary,schedule:scheduleForm?.readDraft()??saved?.schedule};
    document.defaultView.localStorage.setItem(draftKey,JSON.stringify(data));
   }
  }catch{feedback.textContent=uiText('草稿未保存，请重试');return;}
  cancel();
 }
 const preferenceReady=native?.petPreference?.('get').then(value=>{if(!petChanged){petMode=value.mode;petPreview?.set(petMode,draft.settings.theme);}}).catch(()=>{});
 const draftCore={snapshot:()=>JSON.parse(JSON.stringify(draft)),action:(type,p)=>officeAction(draft,type,p),toast:core.toast};
 const titles=[uiText('选几个常用功能'),uiText('安排你的工作时间'),uiText('准备好，开始使用')];
 const steps=el('nav','ow-setup-steps');steps.setAttribute('aria-label',uiText('初次配置进度'));
 const cancel=()=>{if(pendingSave)return;if(savedSetup){onClose();return;}if(fresh){const r=core.action('setup-skip',{});if(!r.ok){feedback.textContent=r.error;return;}}onClose();};
 const languageControl=document.querySelector('.language-control')?.cloneNode(true);
 if(languageControl){languageControl.classList.add('setup-language');languageControl.querySelector('select').value=document.documentElement.lang;}
 root.cancel=cancel;root.append(heading,...(languageControl?[languageControl]:[]),steps,body,feedback,footer);
 function go(target){
  if(pendingSave||target===step)return;
  if(target===2&&step!==1){step=1;render();}
  if(target===2&&!validateSchedule())return;
  step=target;furthest=Math.max(furthest,step);render();
 }
 function checkSalary(){
  const field=salaryRow.querySelector('input'),hint=salaryRow.querySelector('small');
  const valid=!field.value.trim()||moneyCents(field.value)!==null;
  if(valid)field.removeAttribute('aria-invalid');else field.setAttribute('aria-invalid','true');
  hint.hidden=valid;return valid;
 }
 function validateSchedule(){
  const salary=salaryRow.querySelector('input');
  if(!checkSalary()){salary.focus();return false;}
  if(!scheduleForm.saveSchedule()){feedback.textContent=uiText('请检查时间：结束晚于开始，前后不重叠。');return false;}
  draft.finance.monthlyCents=moneyCents(salary.value)||0;return true;
 }
 function scheduleSummary(){
  const weekly=draft.finance.weeklySchedule,seconds=weekly.flat().reduce((n,[a,b])=>n+b-a,0);
  const box=el('details','ow-setup-review'),title=el('summary','',uiText('每周 ')+shiftDuration(seconds));
  box.append(title);
  for(const day of [1,2,3,4,5,6,0]){
   const slots=weekly[day],row=el('div');row.append(el('span','',uiText('周')+'日一二三四五六'[day]),el('span','',slots.map(([a,b])=>slotTime(a)+'–'+slotTime(b)).join(' / ')||uiText('休息')));box.append(row);
  }
  box.append(btn(uiText('修改作息'),()=>go(1),'ow-text-button'));return box;
 }
 function render(){
  heading.replaceChildren(el('h2','',titles[step]),btn(fresh||saved?uiText('稍后设置'):uiText('取消'),fresh||saved?defer:cancel,'ow-text-button'));steps.replaceChildren();
  for(const [i,title] of ['功能','作息','外观'].entries()){
   const label=(i+1)+' '+uiText(title);
   const n=i!==step&&i<=furthest?btn(label,()=>go(i),'done'):el('span',i===step?'current':'',label);
   if(i===step)n.setAttribute('aria-current','step');steps.append(n);
  }
  body.replaceChildren();footer.replaceChildren();feedback.textContent='';
  if(step===0){body.append(preferencePanel({document,core:draftCore,labels,keys,iconButton,aiEnabled,onConnections:()=>{},showTabs:false}));}
  if(step===1){
   if(!salaryRow){
    const salary=el('input');salary.type='text';salary.inputMode='decimal';salary.value=draft.finance.monthlyCents?String(draft.finance.monthlyCents/100):'';if(typeof saved?.salary==='string')salary.value=saved.salary;salary.placeholder=uiText('选填');salary.setAttribute('aria-label',uiText('每月底薪'));salary.autocomplete='off';
    salaryRow=el('label','ow-setup-salary');salaryRow.append(el('span','',uiText('每月底薪（元）')),salary);
    const hint=el('small','ow-salary-error',uiText('请输入有效金额，最多两位小数'));hint.hidden=true;hint.id='setup-salary-error';
    salary.setAttribute('aria-describedby',hint.id);salaryRow.append(hint);
    salary.onblur=checkSalary;salary.oninput=()=>{if(!hint.hidden)checkSalary();};
    scheduleForm=scheduleEditor({document,core:draftCore,wizard:true,rawDraft:saved?.schedule});
   }
   body.append(salaryRow,scheduleForm);
  }
  if(step===2){
   body.append(scheduleSummary());
   const name=el('input');name.type='text';name.maxLength=24;name.value=draft.profile?.nickname||'';name.placeholder=uiText('选填');name.setAttribute('aria-label',uiText('如何称呼你'));name.oninput=()=>draft.profile.nickname=name.value;
   const row=el('label','ow-setup-salary');row.append(el('span','',uiText('如何称呼你')),name);body.append(row);
   const cards=el('div','ow-theme-cards');for(const [id,label]of [['classic','经典黑'],['paper','柔和白'],['graphite','石墨灰']]){
    const b=btn('',()=>{draft.settings.theme=id;petPreview?.set(petMode,id);for(const card of cards.children)card.setAttribute('aria-pressed',String(card.dataset.preview===id));},'ow-theme-card');b.dataset.preview=id;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed',String(draft.settings.theme===id));const sample=el('div','ow-theme-sample');sample.append(el('i'),el('i'));b.append(sample,el('span','',label));cards.append(b);
   }body.append(cards);
   if(native?.petPreference){
    petPreview=petModePreview(document,petMode,mode=>{petChanged=true;petMode=mode;petPreview.set(mode,draft.settings.theme);});
    petPreview.set(petMode,draft.settings.theme);body.append(petPreview.root);
   }
   const toggles=el('div','ow-setup-toggles');for(const [key,label,checked]of [['water','喝水提醒',draft.water.enabled],['notifications','系统通知',draft.settings.notifications]]){const row=el('label','ow-setup-toggle'),check=el('input');check.type='checkbox';check.checked=checked;check.onchange=()=>{if(key==='water')draft.water.enabled=check.checked;else draft.settings.notifications=check.checked;};row.append(el('span','',label),check);toggles.append(row);}body.append(toggles);
  }
  if(saved&&!savedSetup)footer.append(btn(uiText('放弃草稿'),()=>{try{forgetDraft();}catch{feedback.textContent=uiText('草稿未清除，请重试');return;}onClose();},'ow-text-button'));
  if(step>0)footer.append(btn(uiText('上一步'),()=>go(step-1)));else footer.append(el('span'));
  footer.append(btn(step===2?uiText('开始使用'):uiText('下一步'),async()=>{
   if(step<2){go(step+1);return;}
   if(pendingSave)return;
   const payload={pins:draft.office.pins,weekly:draft.finance.weeklySchedule,monthlyCents:draft.finance.monthlyCents,nickname:draft.profile.nickname,theme:draft.settings.theme,waterEnabled:draft.water.enabled,notifications:draft.settings.notifications};
   const signature=JSON.stringify(payload),r=signature===savedSetup?{ok:true}:core.action('setup-complete',payload);
   if(!r.ok){feedback.textContent=r.error;return;}savedSetup=signature;
   try{forgetDraft();}catch{/* Completed profiles ignore any old draft. */}
   if(native?.petPreference){
    pendingSave=true;root.inert=true;
    try{await preferenceReady;await native.petPreference('choose',petMode);}
    catch(error){feedback.textContent=uiText('桌宠显示未保存，可再次点击开始使用');return;}
    finally{root.inert=false;pendingSave=false;}
   }
   onClose();core.toast(draft.profile.nickname?uiText("{0}，准备好了", draft.profile.nickname):uiText('准备好了'));
  },'ow-primary'));
  body.scrollTop=0;root.querySelector('h2').tabIndex=-1;root.querySelector('h2').focus({preventScroll:true});
 }
 if(saved?.step===2){step=1;render();go(2);}
 else{step=saved?.step||0;render();}
 return root;
}
