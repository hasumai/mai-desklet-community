import { uiText } from './locale.mjs';
import { DEFAULT_PRIMARY } from './office-model.mjs';
import { weeklyWorkSchedule, slotTime, validWorkSlots, validWeeklySchedule } from './model.mjs';

function clockText(time){
 const d=new Date(time);
 return [d.getHours(),d.getMinutes()].map(x=>String(x).padStart(2,'0')).join(':');
}
function quietDayTime(time,now){
 const day=new Date(time).toDateString()===new Date(now).toDateString()?'今天':'明天';
 return day+' '+clockText(time);
}
export function nextQuietDeadline(value,now=Date.now()){
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return 0;
 const [h,m]=value.split(':').map(Number),date=new Date(now);
 if(h*60+m<=date.getHours()*60+date.getMinutes())date.setDate(date.getDate()+1);
 date.setHours(h,m,0,0);
 // Reject a nonexistent local clock time or a selection outside the stored 24-hour window.
 if(date.getHours()!==h||date.getMinutes()!==m||+date<=now||+date-now>86400000)return 0;
 return +date;
}

export function shiftDuration(seconds){
  const minutes=seconds/60,h=Math.floor(minutes/60),m=minutes%60;
  return (h||!m?h+' 小时':'')+(m?(h?' ':'')+m+' 分钟':'');
}

// Shared by settings and first-use setup. It receives the owning document so it
// also works in the isolated renderer tests without another UI runtime.
export function preferencePanel({document,core,labels,keys,iconButton,aiEnabled,onConnections,section='shortcuts',showTabs=true}){
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const btn=(text,fn,cls='ow-button')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 const root=el('div','ow-preferences'),nav=el('div','ow-toolbar ow-preference-tabs'),body=el('div');
 let tab=section,schedulePanel=null,replacementKey=null,lastPinChange=null;
 const save=(type,p)=>{const r=core.action(type,p);if(!r.ok){core.toast(r.error);return false;}return true;};
 const draw=()=>{root.tickQuiet=null;root.syncQuiet=null;body.replaceChildren();for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.section===tab));if(tab==='shortcuts')pins();else if(tab==='schedule')schedule();else appearance();};
 for(const [key,title]of [['shortcuts','常用功能'],['schedule','每周作息'],['appearance','外观与提醒']]){const b=btn(title,()=>{tab=key;replacementKey=null;draw();});b.dataset.section=key;nav.append(b);}
 nav.append(btn(uiText('连接与数据'),onConnections));if(showTabs)root.append(nav);root.append(body);
 function pins(){
  let selected=[...core.snapshot().office.pins],dragKey='';
  const heading=el('div','ow-settings-heading');heading.append(el('h3','',replacementKey?uiText('用')+labels[replacementKey]+uiText('替换哪一项？'):uiText('我的快捷栏')),el('span','ow-muted',selected.length+' / 5'));body.append(heading);
  const preview=el('div','ow-pin-preview');preview.setAttribute('aria-label',uiText('快捷栏预览'));body.append(preview);
  const focusFeature=key=>body.querySelector(`[data-feature="${key}"]`);
  const same=(a,b)=>a.length===b.length&&a.every((key,i)=>key===b[i]);
  if(lastPinChange&&!same(selected,lastPinChange.after))lastPinChange=null;
  const commit=(next,focusKey,undo=false)=>{
   if(!same(selected,core.snapshot().office.pins)){replacementKey=null;draw();return;}
   if(same(next,selected))return;
   if(!save('preferences',{pins:next,navigationVersion:2}))return;
   lastPinChange=undo?null:{before:selected,after:[...next],focusKey};
   replacementKey=null;draw();
   const target=body.querySelector(`[data-pin="${focusKey}"] button`)||focusFeature(focusKey)||body.querySelector('[data-feature]');
   target?.focus({preventScroll:true});
  };
  for(const [index,key]of selected.entries()){
   const card=el('div','ow-pin-card');card.dataset.pin=key;
   if(replacementKey){
    const choose=iconButton(key,()=>commit(selected.map(k=>k===key?replacementKey:k),replacementKey));
    choose.title=uiText('替换')+labels[key];choose.setAttribute('aria-label',choose.title);
    card.append(choose);preview.append(card);continue;
   }
   card.draggable=true;
   card.title=uiText('拖动排序；也可用左右按钮');
   const icon=iconButton(key,()=>commit(selected.filter(k=>k!==key),key));icon.setAttribute('aria-label',uiText('移除 ')+labels[key]);icon.title=uiText('从快捷栏移除')+labels[key];card.append(icon);
   const moves=el('div','ow-pin-moves');for(const [step,label]of [[-1,'向前'],[1,'向后']]){const move=btn(step<0?'‹':'›',()=>{const next=[...selected];[next[index],next[index+step]]=[next[index+step],next[index]];commit(next,key);});move.disabled=index+step<0||index+step>=selected.length;move.title=label;move.setAttribute('aria-label',labels[key]+label);moves.append(move);}card.append(moves);
   card.ondragstart=e=>{if(e.target.closest('button')){e.preventDefault();return;}dragKey=key;document.defaultView.officeInteractionBusy=true;e.dataTransfer?.setData('text/plain',key);if(e.dataTransfer)e.dataTransfer.effectAllowed='move';card.classList.add('dragging');};
   card.ondragover=e=>{if(dragKey){e.preventDefault();card.classList.add('drop-target');}};card.ondragleave=()=>card.classList.remove('drop-target');
   card.ondrop=e=>{if(!dragKey)return;e.preventDefault();const from=selected.indexOf(dragKey);if(from===index)return;const next=[...selected];next.splice(from,1);next.splice(index,0,dragKey);document.defaultView.officeInteractionBusy=false;commit(next,dragKey);dragKey='';};
   card.ondragend=()=>{
    document.defaultView.officeInteractionBusy=false;
    preview.querySelectorAll('.dragging,.drop-target').forEach(c=>c.classList.remove('dragging','drop-target'));
    if(dragKey&&card.isConnected)(moves.querySelector('button:not(:disabled)')||icon).focus({preventScroll:true});
    dragKey='';
   };preview.append(card);
  }
  if(replacementKey){
   const cancel=btn(uiText('取消'),()=>{const key=replacementKey;replacementKey=null;draw();focusFeature(key)?.focus({preventScroll:true});},'ow-text-button');
   heading.append(cancel);return;
  }
  if(!selected.length)preview.append(el('p','ow-muted',uiText('选择常用功能')));
  const grid=el('div','ow-feature-cards');for(const key of keys.filter(k=>k!=='assistant'||aiEnabled)){
   const active=selected.includes(key),b=iconButton(key,()=>{if(active)commit(selected.filter(k=>k!==key),key);else if(selected.length<5)commit([...selected,key],key);else{replacementKey=key;draw();body.querySelector('[data-pin] button')?.focus({preventScroll:true});}});
   b.classList.add('ow-feature-card');b.dataset.feature=key;b.setAttribute('aria-pressed',String(active));b.append(el('span','',labels[key]),el('span','ow-feature-mark',active?'✓':'+'));grid.append(b);
  }body.append(grid);
  const actions=el('div','ow-toolbar');
  if(lastPinChange){
   const change=lastPinChange;
   actions.append(btn(uiText('撤销上次调整'),()=>commit(change.before,change.focusKey,true),'ow-text-button'));
  }
  const reset=btn(uiText('恢复默认'),()=>{
   const panel=el('div','ow-pin-reset');panel.setAttribute('role','group');panel.setAttribute('aria-label',uiText('默认排列'));
   const order=el('ol','ow-default-order');for(const key of DEFAULT_PRIMARY)order.append(el('li','',labels[key]));
   const cancel=btn(uiText('取消'),()=>{panel.remove();reset.hidden=false;reset.focus();},'ow-text-button');
   const confirm=btn(uiText('使用此排列'),()=>commit([...DEFAULT_PRIMARY],DEFAULT_PRIMARY[0]),'ow-primary');
   panel.append(order,cancel,confirm);reset.hidden=true;actions.append(panel);cancel.focus();
   panel.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel.click();}};
  },'ow-text-button');
  reset.disabled=same(selected,DEFAULT_PRIMARY);actions.append(reset);body.append(actions);
 }
 function schedule(){if(!schedulePanel)schedulePanel=scheduleEditor({document,core,onSaved:()=>core.toast(uiText('每周作息已保存'))});body.append(schedulePanel);}
 function appearance(){
  const themes=el('div','ow-theme-cards');for(const [id,name]of [['classic','经典'],['paper','纸感'],['graphite','石墨']]){
   const b=btn('',()=>{document.querySelector(`button[data-theme="${id}"]`)?.click();root.sync();b.focus({preventScroll:true});},'ow-theme-card');b.dataset.preview=id;b.setAttribute('aria-pressed',String(core.snapshot().settings.theme===id));
   const sample=el('div','ow-theme-sample');sample.append(el('i'),el('i'));b.append(sample,el('span','',name));themes.append(b);
  }body.append(themes);
  const resume=el('input');resume.type='checkbox';resume.dataset.resumeSubview='';resume.checked=core.snapshot().office.resumeSubview!==false;
  resume.onchange=()=>{if(!save('preferences',{resumeSubview:resume.checked}))resume.checked=core.snapshot().office.resumeSubview!==false;};
  const resumeLabel=el('label','ow-toolbar');resumeLabel.append(resume,document.createTextNode(uiText('收起后继续上次浏览')));body.append(resumeLabel);
  const row=el('div','ow-toolbar');
  let deadline=0,draft=0;
  const toggle=btn('',()=>{
   const until=deadline>Date.now()?0:Date.now()+30*60000;
   if(save('preferences',{quietUntil:until})){closeEditor();syncQuiet();}
  });
  const custom=btn(uiText('指定时间'),()=>{
   const base=deadline>Date.now()?deadline:Date.now()+30*60000;
   input.value=clockText(base);draft=deadline>Date.now()?deadline:nextQuietDeadline(input.value);
   editor.hidden=false;custom.setAttribute('aria-expanded','true');syncQuiet();input.focus();
  },'ow-text-button');
  custom.setAttribute('aria-expanded','false');
  const status=el('span','ow-muted');status.setAttribute('role','status');
  const editor=el('form','ow-quiet-editor ow-toolbar');editor.hidden=true;
  const input=el('input');input.type='time';input.required=true;input.setAttribute('aria-label',uiText('勿扰结束时刻'));
  const apply=el('button','ow-primary');apply.type='submit';
  const cancel=btn(uiText('取消'),()=>{closeEditor();custom.focus();},'ow-text-button');
  function closeEditor(){editor.hidden=true;custom.setAttribute('aria-expanded','false');}
  input.oninput=()=>{draft=nextQuietDeadline(input.value);syncQuiet();};
  editor.onsubmit=e=>{
   e.preventDefault();
   if(draft<=Date.now()||!input.validity.valid){syncQuiet();return;}
   if(save('preferences',{quietUntil:draft})){closeEditor();syncQuiet();custom.focus();}
  };
  editor.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancel.click();}};
  editor.append(input,apply,cancel);row.append(toggle,custom,status,btn(uiText('计时与提醒'),()=>core.settings()));body.append(row,editor);
  function paintQuiet(now){
   const active=deadline>now;
   const label=active?'结束勿扰':'勿扰 30 分钟';
   const message=active?'至'+quietDayTime(deadline,now):'';
   if(toggle.textContent!==label)toggle.textContent=label;
   if(status.textContent!==message)status.textContent=message;
   if(!editor.hidden){
    const valid=draft>now;
    apply.disabled=!valid;
    const confirmation=valid?'至'+quietDayTime(draft,now):'请选择结束时间';
    if(apply.textContent!==confirmation)apply.textContent=confirmation;
   }
  }
  function syncQuiet(){deadline=core.snapshot().office.quietUntil;paintQuiet(Date.now());}
  root.tickQuiet=()=>paintQuiet(Date.now());
  root.syncQuiet=syncQuiet;syncQuiet();
 }
 root.sync=()=>{root.syncQuiet?.();const resume=root.querySelector('[data-resume-subview]');if(resume)resume.checked=core.snapshot().office.resumeSubview!==false;for(const b of root.querySelectorAll('.ow-theme-card'))b.setAttribute('aria-pressed',String(core.snapshot().settings.theme===b.dataset.preview));};
 draw();return root;
}

function shiftSeconds(value){
 const match=/^(\d{1,2}):?(\d{2})$/.exec(value.trim());
 if(!match)return NaN;
 const hours=Number(match[1]),minutes=Number(match[2]);
 return minutes<60&&(hours<24||hours===24&&minutes===0)?hours*3600+minutes*60:NaN;
}

export function scheduleEditor({document,core,onSaved,wizard=false,rawDraft=null}){
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const btn=(text,fn,cls='ow-button')=>{const b=el('button',cls,text);b.type='button';b.onclick=fn;return b;};
 const root=el(wizard?'section':'form','ow-schedule-editor'),summary=el('p','ow-muted'),list=el('div','ow-week-grid'),status=el('p','ow-settings-status');
 root.noValidate=true;status.setAttribute('role','status');
 const names=['周日','周一','周二','周三','周四','周五','周六'],days=[1,2,3,4,5,6,0];
 const defaults=[['09:00','12:15'],['13:45','18:30'],['19:00','21:00']];
 const weekly=weeklyWorkSchedule(core.snapshot().finance).map(slots=>slots.map(pair=>pair.map(slotTime)));
 const clone=slots=>slots.map(pair=>[...pair]);
 const validRows=value=>Array.isArray(value)&&value.length===7&&value.every(day=>Array.isArray(day)&&day.length<=3&&day.every(pair=>Array.isArray(pair)&&pair.length===2&&pair.every(v=>typeof v==='string'&&v.length<=5)));
 if(wizard&&validRows(rawDraft?.weekly))weekly.splice(0,7,...rawDraft.weekly.map(clone));
 const remembered=wizard&&validRows(rawDraft?.remembered)?rawDraft.remembered.map(clone):weekly.map(clone);
 if(wizard)root.readDraft=()=>({weekly:weekly.map(clone),remembered:remembered.map(clone)});
 const asSeconds=slots=>slots.map(pair=>pair.map(shiftSeconds));
 const copy=el('details','ow-shift-copy'),switcher=el('summary','ow-text-button',uiText('复制作息')),controls=el('div','ow-toolbar');
 const source=el('select'),targets=el('div','ow-shift-targets'),targetChecks=new Map();
 source.setAttribute('aria-label',uiText('从哪一天复制'));
 for(const day of days){const opt=el('option','',names[day]);opt.value=day;source.append(opt);}
 const applyCopy=btn(uiText('应用'),()=>{
  const from=Number(source.value),selected=days.filter(d=>d!==from&&targetChecks.get(d).checked);
  if(!selected.length||!validWorkSlots(asSeconds(weekly[from])))return;
  lastCopy=new Map(selected.map(d=>[d,{slots:clone(weekly[d]),remembered:clone(remembered[d])}]));
  for(const d of selected){
   if(weekly[d].length)remembered[d]=clone(weekly[d]);
   weekly[d]=clone(weekly[from]);
  }
  copy.open=false;draw();switcher.focus();status.textContent=uiText('已复制到')+selected.map(d=>names[d]).join('、');
 });
 let lastCopy=null;
 const undo=btn(uiText('撤销复制'),()=>{
  if(!lastCopy)return;
  for(const [day,previous] of lastCopy){weekly[day]=previous.slots;remembered[day]=previous.remembered;}
  lastCopy=null;draw();switcher.focus();status.textContent=uiText('已撤销复制');
 },'ow-text-button');
 for(const day of days){
  const label=el('label'),check=el('input');check.type='checkbox';check.checked=day>=2&&day<=5;
  check.setAttribute('aria-label',uiText('复制到')+names[day]);targetChecks.set(day,check);
  check.onchange=updateCopy;label.append(check,names[day]);targets.append(label);
 }
 function updateCopy(){
  const from=Number(source.value);
  for(const [day,check] of targetChecks){check.disabled=day===from;if(check.disabled)check.checked=false;}
  applyCopy.disabled=!validWorkSlots(asSeconds(weekly[from]))||![...targetChecks.values()].some(c=>c.checked);
  undo.hidden=!lastCopy;
 }
 source.onchange=updateCopy;controls.append(source,targets,applyCopy);copy.append(switcher,controls);
 function edited(day){
  if(lastCopy?.has(day))lastCopy=null;
  status.textContent='';
 }
 function update(){
  const parsed=weekly.map(asSeconds);
  summary.textContent=validWeeklySchedule(parsed)?uiText('每周 ')+shiftDuration(parsed.flat().reduce((n,[a,b])=>n+b-a,0)):uiText('请完善作息时间');
  for(const row of list.children){
   const day=Number(row.dataset.day),slots=parsed[day];
   row.querySelector('small').textContent=validWorkSlots(slots)?shiftDuration(slots.reduce((n,[a,b])=>n+b-a,0)):'—';
   const add=row.querySelector('[data-add-shift]');
   if(add)add.disabled=!validWorkSlots(slots)||slots.at(-1)[1]>=86400;
  }
  updateCopy();
 }
 function focusDay(day,index){
  const row=list.querySelector('[data-day="'+day+'"]');
  (row.querySelectorAll('.ow-time-range input')[index*2]||row.querySelector('input[type=checkbox]')).focus();
 }
 function draw(){
  list.replaceChildren();
  for(const day of days){
   const slots=weekly[day],row=el('section','ow-week-day');row.dataset.day=day;
   const head=el('div','ow-week-head'),label=el('label'),check=el('input');
   check.type='checkbox';check.checked=slots.length>0;check.setAttribute('aria-label',names[day]+uiText('上班'));
   check.onchange=()=>{
    edited(day);
    if(check.checked)weekly[day]=clone(remembered[day].length?remembered[day]:defaults.slice(0,2));
    else{remembered[day]=clone(slots);weekly[day]=[];}
    draw();focusDay(day,-1);
   };
   label.append(check,el('strong','',names[day]));head.append(label,el('small','ow-muted'));row.append(head);
   slots.forEach((pair,index)=>{
    const range=el('div','ow-time-range');
    for(const part of [0,1]){
     const input=el('input');input.type='text';input.inputMode='numeric';input.value=pair[part];input.placeholder=part?'18:30':'09:00';input.maxLength=5;input.required=true;
     input.setAttribute('aria-label',names[day]+uiText('时段')+(index+1)+(part?uiText('结束'):uiText('开始')));
     input.oninput=()=>{pair[part]=input.value;edited(day);input.removeAttribute('aria-invalid');update();};
     input.onblur=()=>{
      const seconds=shiftSeconds(input.value);
      if(Number.isFinite(seconds)){input.value=pair[part]=slotTime(seconds);}
      else input.setAttribute('aria-invalid','true');
     };
     range.append(input);if(!part)range.append(el('span','ow-muted','–'));
    }
    const remove=btn('×',()=>{edited(day);slots.splice(index,1);draw();focusDay(day,Math.min(index,slots.length-1));},'ow-text-button');
    remove.setAttribute('aria-label',names[day]+uiText('移除时段')+(index+1));remove.title=uiText('移除此时段');range.append(remove);row.append(range);
   });
   if(slots.length&&slots.length<3){
    const add=btn(uiText('+ 时段'),()=>{
     const previous=shiftSeconds(slots.at(-1)[1]),suggested=defaults[slots.length];
     const start=Math.max(previous,shiftSeconds(suggested[0]));
     if(!Number.isFinite(start)||start>=86400)return;
     const end=Math.min(86400,Math.max(start+3600,shiftSeconds(suggested[1])));
     edited(day);slots.push([slotTime(start),slotTime(end)]);draw();focusDay(day,slots.length-1);
    },'ow-text-button');add.dataset.addShift='';add.setAttribute('aria-label',names[day]+uiText('添加时段'));row.append(add);
   }
   list.append(row);
  }
  update();
 }
 const tools=el('div','ow-shift-tools');tools.append(copy,undo);root.append(summary,tools,list);
 if(!wizard){const footer=el('div','ow-toolbar'),save=el('button','ow-primary',uiText('保存作息'));save.type='submit';footer.append(save);root.append(footer);}
 root.append(status);
 root.saveSchedule=()=>{
  const parsed=weekly.map(asSeconds);
  for(const day of days){
   if(validWorkSlots(parsed[day]))continue;
   const fields=list.querySelector('[data-day="'+day+'"]').querySelectorAll('input[type=text]');
   for(const [index,[start,end]] of parsed[day].entries()){
    const overlap=index>0&&start<parsed[day][index-1][1];
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&!overlap)continue;
    const field=fields[index*2+(!Number.isFinite(start)||overlap?0:1)];
    status.textContent=names[day]+uiText('第')+(index+1)+uiText('段')+(overlap?uiText('与上一段重叠'):!Number.isFinite(start)||!Number.isFinite(end)?uiText('时间格式应为 HH:MM'):uiText('结束须晚于开始，跨午夜请拆成两天'));
    field.setAttribute('aria-invalid','true');field.focus();return false;
   }
  }
  const r=core.action('weekly-schedule',{weekly:parsed});
  if(!r.ok){status.textContent=r.error;return false;}
  lastCopy=null;updateCopy();status.textContent=uiText('已保存');onSaved?.();return true;
 };
 if(!wizard)root.onsubmit=e=>{e.preventDefault();root.saveSchedule();};
 draw();return root;
}
