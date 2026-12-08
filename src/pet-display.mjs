import { uiText, uiLocale } from './locale.mjs';
import {duetPanel} from './joint-play-ui.mjs';
import {petGrowthPanel} from './pet-growth-panel.mjs';
import {petRecallLabels} from './companion-timings.mjs';
const modes = {top:'仅顶部',stroll:'史莱姆巡视'};
const sides = {top:'上',right:'右',bottom:'下',left:'左'};

function element(doc, tag, className, text) {
  const value = doc.createElement(tag);
  if (className) value.className = className;
  if (text) value.textContent = text;
  return value;
}

function button(doc, text, onClick) {
  const control = element(doc, 'button', 'ow-button', text);
  control.type = 'button';
  control.addEventListener('click', onClick);
  return control;
}

export function positionOnScreen({edge, fraction, away}) {
  if (!away || !Object.hasOwn(sides, edge)) return {x:50,y:0,edge:'top',away:false};
  const f = 100 * Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : .5));
  return {x:edge==='left'?0:edge==='right'?100:f,y:edge==='top'?0:edge==='bottom'?100:f,edge,away:true};
}

function miniature(doc) {
  const screen = element(doc,'div','pet-mini'),track=element(doc,'div','pet-mini-track');
  const clock = element(doc,'span','pet-mini-clock');
  const marker=element(doc,'span','pet-last-position');marker.hidden=true;marker.setAttribute('aria-hidden','true');
  const pet = doc.createElementNS('http://www.w3.org/2000/svg','svg');
  pet.setAttribute('viewBox','0 0 64 64');
  pet.setAttribute('aria-hidden','true');pet.classList.add('pet-mini-slime');
  pet.innerHTML='<path fill="var(--palette-000)" d="M5 0H59C53 4 54 12 55 20C57 35 47 46 32 46C17 46 7 35 9 20C10 12 11 4 5 0Z"/><g fill="var(--palette-f5f5f7)"><rect x="23" y="22" width="5" height="12" rx="2.5"/><rect x="36" y="22" width="5" height="12" rx="2.5"/></g>';
  screen.setAttribute('role','img');
  track.append(clock,pet,marker);screen.append(track);
  function paint(position) {
    const {x,y,edge,away}=positionOnScreen(position);
    clock.textContent=doc.getElementById('compact-clock')?.textContent || new Date().toLocaleTimeString(uiLocale(),{hour:'2-digit',minute:'2-digit'});
    screen.dataset.edge=edge;screen.dataset.away=String(away);
    const last=!away && position.last && Object.hasOwn(sides,position.last.edge)?positionOnScreen({...position.last,away:true}):null;
    marker.hidden=!last;
    if(last){marker.style.left=last.x+'%';marker.style.top=last.y+'%';marker.dataset.edge=last.edge;}
    const description=away?'史莱姆在'+sides[edge]+'边':'顶部时钟'+(last?'，上次停在'+sides[last.edge]+'边':'');
    screen.setAttribute('aria-label',description);screen.title=description;
    pet.style.left=x+'%';pet.style.top=y+'%';
  }
  paint({});
  return {screen,paint};
}

export function petModePreview(doc,selected,choose) {
  const root=element(doc,'div','pet-mode-preview'),choices=element(doc,'div','pet-mode-choices'),mini=miniature(doc);
  choices.setAttribute('role','group');choices.setAttribute('aria-label',uiText('显示模式'));
  function set(mode,theme) {
    selected=mode;
    for(const control of choices.children)control.setAttribute('aria-pressed',String(control.dataset.petChoice===selected));
    if(theme)mini.screen.dataset.previewTheme=theme;
    mini.paint({away:mode==='stroll',edge:'right',fraction:.48});
  }
  for(const [id,label] of Object.entries(modes)){
    const control=button(doc,label,()=>choose(id));
    control.dataset.petChoice=id;choices.append(control);
  }
  root.append(mini.screen,choices);set(selected);
  return {root,set,mini,choices};
}

export function petSettingsPage({document:doc,desktop,core,onBackup}) {
  const root=element(doc,'section','pet-display-settings'),actions=element(doc,'div','pet-actions'),edgeRow=element(doc,'div','pet-edge-picker');
  const growth=core.petGrowth?petGrowthPanel(doc,core.petGrowth,onBackup):null;
  root.id='pet-display-settings';root.setAttribute('aria-label',uiText('桌宠显示'));
  const preview=petModePreview(doc,'top',mode=>change('choose',mode));
  const toggles=element(doc,'div','pet-checks'),transfer=element(doc,'div');
  transfer.id='pet-transfer';
  const status=element(doc,'span','ow-settings-status');status.setAttribute('role','status');
  let prefs=null, busy=false,active=false, offPosition,offPrefs,revision=0,hasEntered=false;
  let lastPosition=null;
  const buttons={};
  for(const [id,label] of [['trial','试用 1 分钟'],['once','放出一次'],['keep','保留巡视'],['cancel','结束试用']]){
    const control=button(doc,label,()=>change(id));control.dataset.petAction=id;actions.append(control);buttons[id]=control;
  }
  const edges=element(doc,'fieldset','pet-edges');edges.append(element(doc,'legend','',uiText('巡视边')),edgeRow);
  for(const [edge,label] of Object.entries(sides)){
    const control=button(doc,label,()=>{
      if(!prefs)return;
      const selected=prefs.edges.includes(edge)?prefs.edges.filter(item=>item!==edge):[...prefs.edges,edge];
      if(!selected.length){status.textContent=uiText('至少保留一条巡视边');return;}
      change('import',{edges:selected});
    });
    control.dataset.petEdge=edge;control.setAttribute('aria-label',label+uiText('边'));edgeRow.append(control);
  }
  function toggle(key,label) {
    const row=element(doc,'label','pet-pref-toggle'),input=element(doc,'input');input.type='checkbox';input.dataset.petSetting=key;
    input.onchange=()=>change('import',{[key]:input.checked});
    row.append(input,element(doc,'span','',label));toggles.append(row);return input;
  }
  const work=toggle('workOnly','仅工作时段巡视'),fold=toggle('returnOnFold','收起后回到史莱姆');
  const officeTargets=element(doc,'fieldset','pet-office-targets'),targetRow=element(doc,'div','pet-mode-choices');
  officeTargets.append(element(doc,'legend','',uiText('点击史莱姆打开')),targetRow);
  const quietRow=element(doc,'label','pet-pref-toggle'),quiet=element(doc,'input');quiet.type='checkbox';quiet.dataset.petOfficeQuiet='';
  quietRow.append(quiet,element(doc,'span','',uiText('专注时保持安静')));toggles.append(quietRow);
  function renderOffice(){
    const opts=core.petOfficeOptions?.();if(!opts)return;
    quiet.checked=opts.quiet;
    for(const b of targetRow.children){
      const unavailable=b.dataset.recall==='project'&&!opts.project;
      b.disabled=unavailable;b.title=unavailable?uiText('先打开一个项目'):'';
      b.setAttribute('aria-pressed',String(b.dataset.recall===(opts.target==='project'&&!opts.project?'assistant':opts.target)));
    }
  }
  function preference(key,value){
    const ok=core.setPetOfficeOption?.(key,value);renderOffice();
    if(!ok)status.textContent=uiText('偏好未能保存');
  }
  quiet.onchange=()=>preference('petFocusQuiet',quiet.checked);
  for(const [id,label] of Object.entries(petRecallLabels)){
    const b=button(doc,label,()=>preference('petRecallTarget',id));b.dataset.recall=id;targetRow.append(b);
  }
  function render(next) {
    if(!next)return;prefs=next;revision++;
    preview.set(next.mode);
    preview.mini.paint(lastPosition||{});
    const temp=next.temporary;
    buttons.trial.hidden=Boolean(temp)||next.mode==='stroll';buttons.once.hidden=buttons.trial.hidden;
    buttons.keep.hidden=temp!=='trial';buttons.cancel.hidden=!temp;
    buttons.cancel.textContent=temp==='once'?uiText('召回'):uiText('结束试用');
    for(const control of edgeRow.children)control.setAttribute('aria-pressed',String(next.edges.includes(control.dataset.petEdge)));
    work.checked=next.workOnly;fold.checked=next.returnOnFold;renderOffice();
  }
  async function change(action,value) {
    if(busy||!prefs||!active)return;
    busy=true;root.setAttribute('aria-busy','true');status.textContent='';
    try {
      const next=await desktop.petPreference(action,value);render(next);
      if((action==='trial'||action==='once')&&next.temporary===action&&active)core.foldPet?.();
    } catch(error) {
      if(prefs)render(prefs);status.textContent=error.message||uiText('未能保存');
    } finally {busy=false;root.removeAttribute('aria-busy');}
  }
  let activation=0;
  function setActive(value) {
    if(value===active)return;active=value;if(value)root.querySelector("#duet-panel")?.refresh();growth?.setActive(value);const token=++activation;
    if(!active){doc.defaultView.removeEventListener('island-state',renderOffice);offPosition?.();offPrefs?.();offPosition=offPrefs=null;desktop.watchPetPosition(false);lastPosition=null;return;}
    doc.defaultView.addEventListener('island-state',renderOffice);
    renderOffice();
    const before=revision;
    offPrefs=desktop.onPetPreference?.(render);
    offPosition=desktop.onPetPosition?.(position=>{lastPosition=position;preview.mini.paint(position);});
    desktop.watchPetPosition(true);
    desktop.petPreference('get').then(value=>{
      if(token!==activation)return;
      if(before===revision)render(value);
      if(!hasEntered&&prefs){hasEntered=true;preview.choices.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});}
    }).catch(error=>{if(active)status.textContent=error.message;});
  }
  root.append(preview.root,actions,edges,toggles,officeTargets);if(desktop?.duet)root.append(duetPanel(doc,desktop));if(growth)root.append(growth.section);root.append(status,transfer);
  return {root,setActive};
}

