import { firstWeekday, uiText, uiLocale, regionLocale, timeOptions } from './locale.mjs';
import {idleObserver,manualOverlapMs,weekFocusVariance} from './focus-edits.mjs';

export function mountFocusEdits(win){
 const doc=win.document,core=win.islandCore,dialog=doc.getElementById('focus-edit-dialog'),entry=doc.getElementById('focus-edit-open');
 if(!core||!entry||!dialog)return;
 const el=(type,text)=>{const n=doc.createElement(type);if(text!==undefined)n.textContent=text;return n;};
 const button=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;return b;};
 const field=(label,input)=>{const wrap=el('label');wrap.append(el('span',label),input);input.setAttribute('aria-label',label);return wrap;};
 const time=t=>new Date(t).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(core.snapshot().settings?.timeFormat)});
 const date=t=>{const d=new Date(t);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const msLabel=ms=>+(ms/60000).toFixed(1)+' 分钟';
 const local=t=>date(t)+'T'+time(t).replace(/^24:/,'00:');
 const signal=el('small');signal.setAttribute('role','status');
 const taskPicker=(s,id)=>{const select=el('select');for(const [value,label] of [['','自由专注'],...s.todos.map(t=>[t.id,t.text])]){const o=el('option',label);o.value=value;select.append(o);}select.value=id||'';return select;};
 let opener=null,currentEntry=null;
 function close(){if(dialog.open)dialog.close();}
 dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus({preventScroll:true});opener=null;});
 dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();e.preventDefault();close();}});
 function form(title){
  if(!dialog.open)opener=doc.activeElement;
  const content=el('div'),head=el('header'),h=el('strong',title);h.id='focus-edit-title';
  const dismiss=button('×',close);dismiss.setAttribute('aria-label',uiText('关闭专注编辑'));head.append(h,dismiss);content.className='focus-edit-form';content.append(head);signal.textContent='';dialog.replaceChildren(content,signal);return content;
 }
 function done(result,onSuccess){if(result?.ok)onSuccess();else signal.textContent=result?.error||uiText('未能保存');}
 function show(detail={}){
  const s=core.snapshot();
  if(detail.mode==='manual'){
   const body=form('补记实际'),task=taskPicker(s,detail.taskId),start=el('input'),end=el('input');
   start.type=end.type='datetime-local';start.value=detail.date+'T'+detail.start;end.value=detail.date+'T'+detail.end;
   if(detail.end==='00:00'&&detail.start!=='00:00'){const next=new Date(detail.date+'T00:00');next.setDate(next.getDate()+1);end.value=date(next)+'T00:00';}
   const preview=el('small');preview.setAttribute('role','status');let overlap=0;
   function valid(){const a=new Date(start.value).getTime(),b=new Date(end.value).getTime();return Number.isFinite(a)&&Number.isFinite(b)&&a<b&&b<=Date.now();}
   const submit=button(uiText('保存补记'),()=>done(core.action('fx-manual',{taskId:task.value,start:new Date(start.value).getTime(),end:new Date(end.value).getTime(),overlap}),()=>{close();win.dispatchEvent(new win.CustomEvent('island-agenda-open',{detail:{date:start.value.slice(0,10)}}));}));
   function check(){submit.disabled=!valid();if(submit.disabled){preview.textContent=uiText('请选择已经过去的时段');return;}const a=new Date(start.value).getTime(),b=new Date(end.value).getTime();overlap=manualOverlapMs(core.snapshot(),a,b);preview.textContent=msLabel(b-a)+(overlap?uiText(' · 与计时重叠 ')+msLabel(overlap):uiText(' · 手工'));}
   start.oninput=end.oninput=check;check();body.append(field(uiText('任务'),task),field(uiText('开始'),start),field(uiText('结束'),end),preview,submit);
  }else{
   const r=s.activeFocus?.id===detail.id?s.activeFocus:s.focusRecords.find(x=>x.id===detail.id);
   if(!r)return;
   const body=form(r.source==='manual'?'手工记录':'本轮专注'),active=r.id===s.activeFocus?.id;
   const again=()=>show({id:r.id,agendaDate:detail.agendaDate});
   const run=(action,p,next=again)=>done(core.action(action,{id:r.id,...p}),()=>{
    if(detail.agendaDate)win.dispatchEvent(new win.CustomEvent('island-agenda-open',{detail:{date:detail.agendaDate,recordId:r.id}}));
    next();
   });
   const pause=active&&r.status==='paused'&&r.pauses?.at(-1);
   if(pause){
    const note=el('input');note.type='text';note.maxLength=120;note.value=pause.note||'';note.placeholder=uiText('从哪里继续？');
    body.append(field(uiText('恢复提示'),note),button(uiText('保存提示'),()=>run('fx-pause-note',{pause:pause.startedAt,note:note.value},close)));
   }
   for(const span of r.idleRanges||[]){
    const group=el('div');group.className='fx-row';group.append(el('span',uiText('空闲 ')+time(span.startedAt)+'–'+time(span.endedAt)+' · '+msLabel(span.endedAt-span.startedAt)));
    for(const [label,remove] of [['保留',false],['剔除',true]])group.append(button(label,()=>run('fx-idle-review',{start:span.startedAt,end:span.endedAt,remove})));
    body.append(group);
   }
   if(!active&&r.reason==='completed'&&r.timing!=='up'&&core.focusEditSummary().extendId===r.id){
    const mins=el('input');mins.type='number';mins.min='1';mins.max='60';mins.value='5';
    body.append(field(uiText('追加分钟'),mins),button(uiText('继续计时'),()=>run('fx-extend',{minutes:Number(mins.value)},close)));
   }
   const own=taskPicker(s,r.taskId);const change=button(uiText('确认改派'),()=>run('fx-reassign',{taskId:own.value,expected:r.taskId}));
   change.disabled=true;own.onchange=()=>change.disabled=own.value===(r.taskId||'');
   body.append(el('small',uiText('当前归属 · ')+(r.taskTitle||uiText('自由专注'))),field(uiText('改派至'),own),change);
   if(r.reassignment)body.append(button(uiText('撤回改派'),()=>run('fx-undo',{token:r.reassignment.token})));
   if(!active&&r.endedAt-r.startedAt>=60000){
    const more=el('details'),group=el('div'),cut=el('input'),target=taskPicker(s,r.taskId);
    more.append(el('summary',uiText('切分记录')));cut.type='datetime-local';cut.value=local(r.startedAt+(r.endedAt-r.startedAt)/2);
    group.append(field(uiText('切分时刻'),cut),field(uiText('后半段归属'),target),button(uiText('确认切分'),()=>run('fx-split',{at:new Date(cut.value).getTime(),taskId:target.value},close)));
    more.append(group);body.append(more);
   }
  }
  if(!dialog.open)dialog.showModal();
 }
 function sync(){
  const f=core.focusEditSummary();currentEntry=f.pendingId||f.activeId||f.extendId;
  entry.hidden=!currentEntry;entry.textContent=f.pendingId?uiText('核对空闲'):f.note|| (f.paused?uiText('恢复提示'):f.extendId?uiText('追加'):uiText('调整'));
  entry.title=f.note||entry.textContent;entry.setAttribute('aria-label',f.note?uiText('恢复提示 · ')+f.note:entry.textContent);
  sampleId=f.runningId;
  if(!sampling&&sampleId&&win.islandDesktop?.focusIdle){sampling=win.setInterval(sample,2000);void sample();}
 }
 let sampleId=null,sampling=0,busy=false,awaitingReturn=false;
 const observe=idleObserver();
 async function sample(){
  if(busy)return;
  if(!sampleId&&!awaitingReturn){win.clearInterval(sampling);sampling=0;return;}
  const id=sampleId;busy=true;
  try{
   const seconds=await win.islandDesktop.focusIdle();if(!Number.isFinite(seconds))return;
   const result=observe(id,seconds,Date.now());awaitingReturn=seconds>=300&&(!!id||awaitingReturn);
   if(result)core.action('fx-idle-detected',result);
  }catch{}finally{busy=false;}
 }
 entry.onclick=()=>show({id:currentEntry});win.addEventListener('island-focus-edit',e=>show(e.detail));
 win.addEventListener('island-state',sync);sync();
 win.addEventListener('unload',()=>win.clearInterval(sampling),{once:true});
 win.addEventListener('island-relay-session',e=>{if(e.detail?.locked)close();});
 win.addEventListener('island-weekly-review',e=>{
  const start=new Date(e.detail.anchor);start.setHours(0,0,0,0);start.setDate(start.getDate()-(start.getDay()-firstWeekday(core.snapshot().settings?.weekStart)+7)%7);
  const end=new Date(start);end.setDate(end.getDate()+7);
  const rows=weekFocusVariance(core.snapshot(),+start,+end),list=doc.getElementById('week-task-list');if(!list)return;
  doc.getElementById('week-focus-variance')?.remove();if(!rows.length)return;
  const root=el('details');root.id='week-focus-variance';root.append(el('summary',uiText('计划偏差')));
  root.addEventListener('toggle',()=>{if(!root.open||root.children.length>1)return;
  for(const row of rows){
   const wrap=el('details');wrap.append(el('summary',row.title+' · '+(row.delta>=0?'+':'−')+msLabel(Math.abs(row.delta))));
   wrap.addEventListener('toggle',()=>{if(!wrap.open||wrap.children.length>1)return;
   for(const p of row.plans)wrap.append(el('small',uiText('计划 ')+p.date.slice(5)+' '+String(Math.floor(p.start/60)).padStart(2,'0')+':'+String(p.start%60).padStart(2,'0')+' · '+(p.end-p.start)+uiText(' 分钟')));
   for(const p of row.parts)wrap.append(button((p.source==='manual'?uiText('手工 '):uiText('计时 '))+date(p.startedAt).slice(5)+' '+time(p.startedAt)+'–'+(date(p.startedAt)===date(p.endedAt)?'':date(p.endedAt).slice(5)+' ')+time(p.endedAt),()=>win.dispatchEvent(new win.CustomEvent('island-agenda-open',{detail:{date:date(p.startedAt),recordId:p.id}}))));
   });root.append(wrap);
  }});
  list.prepend(root);
 });
}
if(typeof window!=='undefined'){if(window.islandCore)mountFocusEdits(window);else window.addEventListener('island-core-ready',()=>mountFocusEdits(window),{once:true});}
