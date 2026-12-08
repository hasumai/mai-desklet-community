import { uiText, uiLocale, regionLocale, timeOptions } from './locale.mjs';
import {medianFocusMinutes} from './focus-edits.mjs';
import {renderAgendaTools,timeMinute} from './agenda-tools.mjs';
import {nextGap} from './task-relay-model.mjs';
import {occupiedSpan,overlaps,projectSwitches,overlappingBlocks} from './agenda-availability.mjs';
import {previewDayReplan} from './agenda-replan.mjs';
import { createPager } from './pagination.mjs';
import { bindAgendaDrag } from './agenda-drag.mjs';
import { dateKey, scheduleForDate } from './model.mjs';
import { agendaRuler, currentPlanBlocks, dependencyWarning, plannedDay, actualDay, pendingDay, queueSchedule, workCapacity, minuteLabel, localDay } from './agenda-model.mjs';

export function createAgenda({document,core,onTask}){
 const win=document.defaultView,node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
 const button=(label,fn,icon)=>{const e=node('button',icon?'ow-icon ag-icon':'ow-button',icon?undefined:label);e.type='button';e.title=label;e.setAttribute('aria-label',label);if(icon){e.dataset.icon=icon;const paths={lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0"/>',replan:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/>','chevron-left':'<path d="m15 6-6 6 6 6"/>','chevron-right':'<path d="m9 6 6 6-6 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>'};const svg=core.icon(icon);if(paths[icon])svg.innerHTML=paths[icon];e.append(svg);}e.onclick=fn;return e;};
 const input=(type,label,value)=>{const e=node('input');e.type=type;e.setAttribute('aria-label',label);e.value=value;return e;};
 const field=(label,control)=>{const e=node('label','ow-field');e.append(node('span','',label),control);return e;};
 const root=node('section','ag-root'),toolbar=node('div','ag-toolbar'),editor=node('div','ag-editor'),summary=node('div','ag-summary'),scroll=node('div','ag-scroll'),board=node('div','ag-board'),foot=node('div','ag-foot');
 root.setAttribute('aria-label',uiText('每日时间轴'));scroll.append(board);const tray=node('div','ag-tray'),notice=node('span','ag-notice');
 notice.setAttribute('role','status');
 const content=node('div','ag-content');
 editor.setAttribute('role','region');editor.setAttribute('aria-label',uiText('日程详情'));
 const review=node('div','ag-day-review');
 review.id='agenda-day-review';review.hidden=true;
 const reviewButton=button(uiText('当日用时复盘'),()=>{
  review.hidden=!review.hidden;reviewButton.setAttribute('aria-expanded',String(!review.hidden));
  if(!review.hidden)refresh();
 });
 reviewButton.setAttribute('aria-controls',review.id);reviewButton.setAttribute('aria-expanded','false');
 content.append(scroll,editor);root.append(toolbar,tray,summary,review,content,foot);
 let projectId='',projectOptionsKey='',groupMinute=null,groupRecord='';
 const projectFilter=node('select','ag-project');projectFilter.setAttribute('aria-label',uiText('筛选日程项目'));
 const matchesProject=t=>!projectId||t.projectId===projectId;
 function syncProjects(s){
  const projects=s.projects||[],key=JSON.stringify(projects.map(p=>[p.id,p.name]));
  if(key!==projectOptionsKey){
   projectOptionsKey=key;
   if(!projects.some(p=>p.id===projectId))projectId='';
   projectFilter.replaceChildren();
   for(const [id,name] of [['','全部项目'],...projects.map(p=>[p.id,p.name])]){
    const option=node('option','',name);option.value=id;projectFilter.append(option);
   }
   projectFilter.value=projectId;projectFilter.hidden=!projects.length;
  }
 }
 projectFilter.onchange=()=>{
  projectId=projectFilter.value;selected='';groupMinute=null;groupRecord='';
  query='';filter.value='';notice.textContent='';gestures.cancel();paintEditor();refresh();
  core.expression?.('curious');
 };
 let selected='',dayMotion=null,scrollRequest=0;
 function positionScroll(top){
  win.cancelAnimationFrame(scrollRequest);scroll.scrollTop=top;
  scrollRequest=win.requestAnimationFrame(()=>{if(root.isConnected)scroll.scrollTop=top;});
 }
 const densities=[.5,1,1.5,2,3,4];
 const zoomKey='island-agenda-density';
 let density=2,foldGaps=false,ruler;
 try{const stored=Number(win.localStorage.getItem(zoomKey));if(densities.includes(stored))density=stored;}catch{}
 const zoom=node('div','ag-zoom');
 zoom.setAttribute('role','group');zoom.setAttribute('aria-label',uiText('时间轴缩放'));
 const smaller=button(uiText('缩小时间轴'),()=>setDensity(densities[densities.indexOf(density)-1]));
 const larger=button(uiText('放大时间轴'),()=>setDensity(densities[densities.indexOf(density)+1]));
 const resetZoom=button(uiText('恢复默认缩放'),()=>setDensity(2));
 smaller.textContent='−';larger.textContent='＋';
 function syncZoom(){resetZoom.textContent=Math.round(density*50)+'%';smaller.disabled=density===densities[0];larger.disabled=density===densities.at(-1);}
 function setDensity(value,clientY){
  if(!densities.includes(value)||value===density||gestures.active())return;
  const grid=board.querySelector('.ag-grid'),rect=grid?.getBoundingClientRect(),viewport=scroll.getBoundingClientRect();
  const anchor=clientY??(viewport.top+viewport.height/2);
  const fraction=rect?.height?Math.max(0,Math.min(1,(anchor-rect.top)/rect.height)):0;
  const minute=ruler?.minuteAt(ruler.height*fraction);
  density=value;syncZoom();try{win.localStorage.setItem(zoomKey,String(value));}catch{}
  refresh();
  const next=board.querySelector('.ag-grid').getBoundingClientRect();
  const scale=next.height/(board.querySelector('.ag-grid').offsetHeight||1);
  if(scale)positionScroll(scroll.scrollTop+(next.top+next.height*(minute==null?fraction:ruler.toY(minute)/ruler.height)-anchor)/scale);
 }
 // A trackpad gesture belongs to the timeline through the last inertial delta.
 scroll.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
 let wheelAt=-Infinity;
 scroll.addEventListener('wheel',e=>{
  if(!e.ctrlKey||!e.deltaY)return;e.preventDefault();
  if(e.timeStamp-wheelAt<90)return;wheelAt=e.timeStamp;
  setDensity(densities[densities.indexOf(density)-Math.sign(e.deltaY)],e.clientY);
 },{passive:false});
 syncZoom();zoom.append(smaller,resetZoom,larger);
 const workSlots=scheduleForDate;
 const compactGaps=button(uiText('折叠非工作空档'),()=>{foldGaps=!foldGaps;refresh();});compactGaps.className='ag-gap-toggle';compactGaps.textContent='↕';
 const gestures=bindAgendaDrag(root,{getRuler:()=>ruler,getDay:()=>date,getPlans:()=>plannedDay(core.snapshot(),date),place,editAt,signal:()=>core.expression?.('curious')});
 function place(taskId,id,slot,resize=false){
  const s=core.snapshot(),old=s.todos.find(t=>t.id===taskId)?.timeBlocks?.find(b=>b.id===id);
  if(old?.locked){notice.textContent=uiText('请先解除固定');return;}
  const block={...old,id:id||'schedule-'+win.crypto.randomUUID(),date,...slot};
  if(!resize&&plannedDay(s,date).some(b=>!(b.taskId===taskId&&b.id===id)&&overlaps(block,b))){
   notice.textContent=uiText('与已有安排重叠');openTool({mode:'insert',taskId,block,move:[]});return;
  }
  if(!commit('schedule-set',{taskId,block,expected:old}))return;
  selected='';draft=null;proposal=null;paintEditor();refresh();
  notice.textContent=minuteLabel(slot.start)+'–'+minuteLabel(slot.end)+uiText(' 已安排');
 }
 function editAt(start){
  if(selected&&draft&&!draft.blockId){
    const minutes=value=>{const [h,m]=value.split(':').map(Number);return h*60+m;};
    const duration=Math.max(5,minutes(draft.end)-minutes(draft.start)||30);
    draft.start=minuteLabel(start);draft.end=minuteLabel(Math.min(1440,start+duration));
    paintEditor();return;
   }
   editBlock(null,start);
 }
 const trayLabel=node('span','ag-tray-label',uiText('待安排')),list=node('div','ag-chips');
 const filter=input('search',uiText('搜索待安排任务'),'');filter.className='ag-tray-search';filter.placeholder=uiText('搜索待安排');
 tray.append(trayLabel,filter,list);
 let candidates=[],query='',composing=false;
 const normalized=text=>text.normalize('NFKC').trim().toLocaleLowerCase();
 function searchTray(){
  const next=normalized(filter.value);
  if(next!==query){query=next;paintCandidates(true);}
 }
 filter.addEventListener('compositionstart',()=>{composing=true;});
 filter.addEventListener('compositionend',()=>{composing=false;searchTray();});
 filter.addEventListener('input',e=>{if(!composing&&!e.isComposing)searchTray();});
 filter.addEventListener('keydown',e=>{
  if(e.isComposing||composing||e.keyCode===229){e.stopPropagation();return;}
  if(e.key==='Escape'&&filter.value){e.preventDefault();e.stopPropagation();filter.value='';searchTray();}
 });
 function renderTray(state){
  candidates=pendingDay(state,date).filter(matchesProject);
  if(!candidates.some(t=>t.id===selected))selected='';
  if(!candidates.length){query='';filter.value='';composing=false;}
  tray.hidden=!candidates.length;
  filter.hidden=candidates.length<8&&!query&&document.activeElement!==filter;
  trayLabel.hidden=!filter.hidden;
  paintCandidates(false);
 }
 function paintCandidates(resetScroll){
  const focusId=list.contains(document.activeElement)?document.activeElement.dataset.agTask:null;
  const scrollLeft=resetScroll?0:list.scrollLeft;
  list.replaceChildren();
  for(const t of candidates){
   if(query&&!normalized(t.text).includes(query))continue;
   const chip=button(t.text,()=>{
    selected=t.id;renderTray(core.snapshot());editBlock(null,undefined,t.id);
    editor.querySelector('input[type=time]')?.focus({preventScroll:true});
   });
   chip.className='ag-chip';chip.dataset.agTask=t.id;chip.dataset.minutes=String(t.estimateMinutes||30);chip.setAttribute('aria-pressed',String(selected===t.id));
   chip.title=t.text+uiText(' · 拖到时间轴，或点选后指定时间');list.append(chip);
  }
  if(query&&!list.childElementCount){const empty=node('span','ag-tray-label',uiText('无匹配任务'));empty.setAttribute('role','status');list.append(empty);}
  list.scrollLeft=scrollLeft;if(focusId)listFocus(focusId);
 }
 function listFocus(id){[...tray.querySelectorAll('button')].find(b=>b.dataset.agTask===id)?.focus({preventScroll:true});}

 let date=dateKey(),proposal=null,draft=null,lastKey='',initialScroll=true;
 const dateInput=input('date',uiText('日程日期'),date);dateInput.min='1900-01-01';dateInput.max='9998-12-31';
 const error=node('p','ag-error');error.setAttribute('role','alert');
 function changeDay(value){if(!localDay(value))return;const direction=value.localeCompare(date);
  if(direction){filter.value='';query='';composing=false;list.scrollLeft=0;}
  gestures.cancel();groupMinute=null;groupRecord='';selected='';notice.textContent='';date=value;dateInput.value=date;proposal=null;draft=null;initialScroll=true;paintEditor();refresh();
  win.dispatchEvent(new win.CustomEvent('island-agenda-date',{detail:{date}}));
  if(direction){core.expression?.('curious');dayMotion?.cancel();if(!win.matchMedia?.('(prefers-reduced-motion: reduce)').matches)dayMotion=board.animate?.([{opacity:.55,transform:'translateX('+Math.sign(direction)*8+'px)'},{opacity:1,transform:'none'}],{duration:160,easing:'ease-out'});}
 }
 function step(delta){const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+delta);changeDay(dateKey(d));}
 dateInput.onchange=()=>changeDay(dateInput.value);
 const replanButton=button(uiText('重排今天'),()=>{
  if(date!==dateKey())return;
  draft=null;selected='';proposal={replan:true};paintEditor();
 },'replan');
 toolbar.append(button(uiText('前一天'),()=>step(-1),'chevron-left'),dateInput,button(uiText('后一天'),()=>step(1),'chevron-right'),button(uiText('今天'),()=>changeDay(dateKey())),button(uiText('自动排程'),()=>{selected='';renderTray(core.snapshot());draft=null;proposal={minutes:30,result:null,durations:new Map(),skipped:new Set(),projectId};paintEditor();}),replanButton,button(uiText('添加时段'),()=>editBlock(),'plus'),zoom,compactGaps,projectFilter,button(uiText('日程工具'),()=>openTool({mode:'tools'}),'settings'));
 function openTool(tool){draft=null;selected='';proposal={tool};paintEditor();markSelection();}
 function finishTool(){closeDetail();refresh();}
 function commit(action,payload){const r=core.action(action,payload);if(!r.ok){error.textContent=r.error;notice.textContent=r.error;core.expression?.('curious');return false;}notice.textContent='';core.expression?.('happy');return r;}
 function editBlock(block,at,taskId,feedback=true){proposal=null;const s=core.snapshot(),tasks=s.todos.filter(t=>matchesProject(t)&&(!t.done||t.id===block?.taskId)),first=block?.taskId||taskId||selected||pendingDay(s,date).find(matchesProject)?.id||s.taskPlan?.queue?.find(id=>tasks.some(t=>t.id===id))||tasks[0]?.id;

  const slots=workSlots(s.finance,date),start=block?.start??at??Math.floor((slots[0]?.[0]??32400)/60);
  draft={taskId:first||'',newTitle:'',note:block?.note||'',bufferBefore:block?.bufferBefore||0,bufferAfter:block?.bufferAfter||0,original:block?{...block}:null,blockId:block?.id||'',date:block?.date||date,start:minuteLabel(start),end:minuteLabel(block?.end??Math.min(1440,start+30))};paintEditor();if(feedback)core.expression?.('curious');markSelection();
 }
 function markSelection(){
  for(const tile of board.querySelectorAll('[data-block-id]'))tile.classList.toggle('ag-selected',tile.dataset.blockId===draft?.blockId&&tile.dataset.agTask===draft?.taskId);
 }
 function closeDetail(){
  if(!editor.childElementCount)return false;
  if(groupMinute!==null&&groupRecord){showGroup(groupMinute,groupRecord);return true;}
  const marker=groupMinute!==null?board.querySelector('[data-ag-id="completion:'+groupMinute+'"]'):null;
  groupMinute=null;groupRecord='';
  const key=draft?.blockId,taskId=draft?.taskId;
  draft=null;proposal=null;selected='';paintEditor();markSelection();renderTray(core.snapshot());
  const target=[...board.querySelectorAll('[data-block-id]')].find(t=>t.dataset.blockId===key&&t.dataset.agTask===taskId);
  (target||marker||dateInput).focus({preventScroll:true});return true;
 }
 function taskContext(task){
  const box=node('div','ag-context');
  if(!task)return box;
  const project=core.snapshot().projects.find(p=>p.id===task.projectId);
  box.append(node('strong','ag-detail-title',task.text));
  const meta=[task.done?'已完成':'待完成',project?.name,task.dueDate?'截止 '+task.dueDate:''].filter(Boolean);
  box.append(node('small','ow-muted',meta.join(' · ')));
  if(task.notes){const notes=node('details','ag-task-note');notes.append(node('summary','',uiText('任务备注')),node('p','',task.notes));box.append(notes);}
  if(onTask)box.append(button(uiText('查看待办'),()=>onTask(task)));
  return box;
 }
 function duration(ms){
  const seconds=Math.max(0,Math.floor(ms/1000));
  return seconds<60?seconds+' 秒':Math.floor(seconds/60)+' 分钟'+(seconds%60?' '+seconds%60+' 秒':'');
 }
 function slotUsage(state,taskId,blockId){
  const linked=r=>r?.taskId===taskId&&r.planSlot?.id===blockId;
  const records=state.focusRecords.filter(linked);
  let elapsed=records.reduce((total,r)=>total+r.elapsedMs,0);
  const active=state.activeFocus;
  if(linked(active)){
   records.push(active);
   const end=Math.min(Date.now(),state.focus.endAt??Infinity);
   elapsed+=active.segments.reduce((total,part)=>total+Math.max(0,(part.endedAt??end)-part.startedAt),0);
  }
  return {elapsed,latest:records.at(-1),count:records.length,pauses:records.flatMap(r=>r.pauses||[])};
 }
 function pauseSummary(pauses){
  const box=node('details','ag-task-note');box.append(node('summary','',uiText('暂停记录 · ')+pauses.length));
  for(const p of pauses){
   const clock=new Date(p.startedAt).toLocaleTimeString(regionLocale(),{hour:'2-digit',minute:'2-digit',...timeOptions(core.snapshot().settings?.timeFormat)});
   box.append(node('p','',clock+' · '+(p.reason||uiText('暂停'))+' · '+duration((p.endedAt??Date.now())-p.startedAt)+(p.endedAt===null?uiText(' · 进行中'):'')));
  }
  return box;
 }
 function paintEditor(){
  groupMinute=null;groupRecord='';projectFilter.disabled=Boolean(draft||proposal);editor.toggleAttribute('data-editing',Boolean(draft||proposal));
  editor.replaceChildren();error.textContent='';
  if(proposal?.tool){
   renderAgendaTools({editor,node,button,input,field,commit,core,date,projectId,close:finishTool,changeTool:openTool,openAt:(a,b)=>{
    editBlock(null,a);draft.end=minuteLabel(Math.min(b,a+30));paintEditor();revealMinute(a);
   }},proposal.tool);
   editor.append(error);return;
  }
  if(proposal?.replan){
   const s=core.snapshot(),plan=previewDayReplan(s,date,workSlots(s.finance,date),Date.now(),projectId);
   const titles=new Map(s.todos.map(t=>[t.id,t.text]));
   const list=node('div','ag-proposal ag-replan'),append=(title,detail)=>{
    const line=node('div','ag-preview-row');line.append(node('span','ag-preview-title',title),node('small','ow-muted',detail));list.append(line);
   };
   for(const c of plan.items)append(titles.get(c.taskId),c.previous===null?uiText('待安排 → ')+minuteLabel(c.start)+'–'+minuteLabel(c.end):minuteLabel(c.previous)+' → '+minuteLabel(c.start));
   for(const id of plan.remaining)append(titles.get(id),uiText('保留在待安排'));
   if(!plan.items.length&&!plan.remaining.length)list.append(node('small','ow-muted',plan.error||uiText('今天的安排无需调整')));
   const apply=button(uiText('确认重排'),()=>{
    const r=core.action('schedule-replan',{date,projectId,signature:plan.signature});
    if(!r.ok){paintEditor();error.textContent=r.error;return;}
    proposal=null;paintEditor();refresh();notice.textContent=uiText('已重排');core.expression?.('happy');
   });
   apply.disabled=!plan.items.length;apply.className='ow-primary';
   const actions=node('div','ag-actions');actions.append(apply,button(uiText('取消'),()=>{proposal=null;paintEditor();}));
   editor.append(list,actions,error);return;
  }
  if(proposal){
   const batch=proposal,rows=new Map(),preview=node('div','ag-proposal'),pager=createPager(document),paging=node('div');
   const row=node('div','ag-form'),minutes=input('number',uiText('默认分钟'),batch.minutes);
   minutes.min='5';minutes.max='480';minutes.step='1';
   const apply=button(uiText('确认安排'),()=>{
    const previous=batch.result;
    show();
    if(apply.disabled)return;
    const signature=result=>JSON.stringify(result.items.map(({taskId,block})=>[taskId,block.start,block.end]));
    if(signature(previous)!==signature(batch.result)){error.textContent=uiText('日程已有变化，请核对新时段后确认');return;}
    if(commit('schedule-batch',{items:batch.result.items})){proposal=null;paintEditor();refresh();}
   });
   apply.className='ow-primary';
   function makeRow(t){
    const line=node('div','ag-preview-row'),include=input('checkbox',uiText('本次安排 ')+t.text,'');
    const title=node('span','ag-preview-title',t.text),time=node('small','ow-muted');
    const amount=input('number',t.text+uiText(' 本次分钟'),'');
    amount.min='5';amount.max='480';amount.step='1';
    if(batch.durations.has(t.id))amount.value=String(batch.durations.get(t.id));
    include.onchange=()=>{if(include.checked)batch.skipped.delete(t.id);else batch.skipped.add(t.id);show();};
    amount.oninput=()=>{
     if(amount.value===''&&!amount.validity.badInput)batch.durations.delete(t.id);
     else batch.durations.set(t.id,amount.valueAsNumber);
     show();
    };
    const label=node('label','ag-include');label.append(include,title);
    const duration=node('label','ag-duration');duration.append(amount,node('span','',uiText('分')));
    line.append(label,duration,time);preview.append(line);
    return {line,include,title,time,amount};
   }
   function show(){
    const s=core.snapshot(),pending=pendingDay(s,date).filter(matchesProject);
    batch.minutes=minutes.valueAsNumber;
    const result=queueSchedule(s,date,workSlots(s.finance,date),batch.minutes,Date.now(),batch);
    batch.result=result;error.textContent=result.error||'';
    const page=pager.page(pending,'agenda-proposal',40,show);
    paging.replaceChildren();if(page.controls)paging.append(page.controls);
    const blocks=new Map(),blocked=new Set(result.blocked||[]),ids=new Set(page.items.map(t=>t.id));
    for(const {taskId,block} of result.items){
     if(!blocks.has(taskId))blocks.set(taskId,[]);
     blocks.get(taskId).push(minuteLabel(block.start)+'–'+minuteLabel(block.end));
    }
    for(const [id,r] of rows)if(!ids.has(id)){r.line.remove();rows.delete(id);}
    for(const [index,t] of page.items.entries()){
     if(!rows.has(t.id))rows.set(t.id,makeRow(t));
     const r=rows.get(t.id),included=!batch.skipped.has(t.id);
     if(preview.children[index]!==r.line)preview.insertBefore(r.line,preview.children[index]||null);
     r.include.checked=included;r.amount.disabled=!included;r.line.classList.toggle('ag-skipped',!included);
     r.amount.placeholder=String(t.estimateMinutes||minutes.value||'');
     r.title.textContent=t.text;r.include.setAttribute('aria-label',uiText('本次安排 ')+t.text);r.amount.setAttribute('aria-label',t.text+uiText(' 本次分钟'));
     r.time.textContent=!included?uiText('本次跳过'):blocks.get(t.id)?.join(' / ')||(blocked.has(t.id)?uiText('等待前置'):uiText('待安排'));
    }
    apply.disabled=!result.items.length;
   }
   minutes.oninput=show;row.append(field(uiText('默认分钟'),minutes),apply,button(uiText('取消'),()=>{proposal=null;paintEditor();}));
   editor.append(row,preview,paging,error);show();return;
  }

  if(!draft)return;
  const s=core.snapshot(),row=node('form','ag-form'),task=node('select');task.setAttribute('aria-label',uiText('安排任务'));
  if(!draft.blockId){const o=node('option','',uiText('＋ 新建待办'));o.value='';task.append(o);}
  for(const t of s.todos.filter(t=>matchesProject(t)&&(!t.done||t.id===draft.taskId))){const o=node('option','',t.text);o.value=t.id;task.append(o);}
  task.value=draft.taskId;task.disabled=!!draft.blockId;
  task.onchange=()=>{draft.taskId=task.value;paintEditor();(row.isConnected?task:editor.querySelector('[data-new-task-name],select'))?.focus();};
  const title=input('text',uiText('新待办名称'),draft.newTitle);title.dataset.newTaskName='';title.maxLength=140;title.oninput=()=>draft.newTitle=title.value;
  const note=node('textarea');note.rows=2;note.maxLength=2000;note.value=draft.note;note.setAttribute('aria-label',uiText('时段备注'));note.oninput=()=>draft.note=note.value;
  const day=input('date',uiText('时段日期'),draft.date),start=input('time',uiText('开始时间'),draft.start),end=input('time',uiText('结束时间'),draft.end==='24:00'?'00:00':draft.end);day.required=start.required=end.required=true;end.title=uiText('00:00 表示当天结束的午夜');
  day.oninput=()=>draft.date=day.value;start.oninput=()=>draft.start=start.value;end.oninput=()=>draft.end=end.value;
  const parse=v=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
  function saveDraft(){
   const block={id:draft.blockId||'schedule-'+Date.now()+'-'+Math.random().toString(36).slice(2,9),date:draft.date,start:parse(start.value),end:end.value==='00:00'?1440:parse(end.value)};
   block.note=note.value;block.bufferBefore=draft.bufferBefore;block.bufferAfter=draft.bufferAfter;
   if(draft.original?.locked)block.locked=true;
   if(draft.original?.alternative)block.alternative={...draft.original.alternative};
   const result=draft.taskId?commit('schedule-set',{taskId:draft.taskId,block,expected:draft.original}):commit('schedule-create-task',{text:title.value,block,projectId});
   if(!result)return null;
   const taskId=draft.taskId||result.todo.id;
   selected='';
   if(date!==block.date)changeDay(block.date);
   editBlock({...block,taskId},undefined,undefined,false);refresh();revealMinute(block.start);
   notice.textContent=uiText('时段已保存');return taskId;
  }
  const save=button(uiText('保存'),saveDraft);save.className='ow-primary';row.onsubmit=e=>{e.preventDefault();save.click();};
  const header=node('div','ag-inspector-head');header.append(node('strong','',draft.blockId?uiText('时段详情'):uiText('安排时段')),button(uiText('关闭详情'),closeDetail,'close'));
  if(draft.original){
   const usage=slotUsage(s,draft.taskId,draft.blockId);
   const label=node('small','ow-muted',uiText('计划 ')+(draft.original.end-draft.original.start)+uiText(' 分钟 · 已专注 ')+duration(usage.elapsed));
   label.dataset.slotUsage='';header.firstChild.after(label);
  }
  if(draft.original){
   const wasLocked=!!draft.original.locked;
   const toggle=button(wasLocked?uiText('解除固定'):uiText('固定时段'),()=>{
    const previous=draft.original,block={...previous,id:draft.blockId,locked:!wasLocked};
    if(!commit('schedule-set',{taskId:draft.taskId,block,expected:previous}))return;
    draft.original={...previous,locked:!wasLocked};paintEditor();refresh();
    editor.querySelector('[data-slot-lock]')?.focus({preventScroll:true});
   },wasLocked?'lock':'unlock');
   toggle.dataset.slotLock='';toggle.setAttribute('aria-pressed',String(wasLocked));header.insertBefore(toggle,header.lastChild);
  }
  editor.append(header);
  if(draft.blockId)editor.append(taskContext(s.todos.find(t=>t.id===draft.taskId)));
  else{row.append(field(uiText('任务'),task));if(!draft.taskId)row.append(field(uiText('名称'),title));}
  // Keep the bound task available to keyboard and accessibility clients in the detail form.
  if(draft.blockId){const linked=field(uiText('任务'),task);linked.hidden=true;row.append(linked);}
  row.append(field(uiText('日期'),day),field(uiText('开始'),start),field(uiText('结束'),end),field(uiText('时段备注'),note));
  const buffers=node('details','ag-task-note ag-block-tools');buffers.append(node('summary','',draft.bufferBefore||draft.bufferAfter?uiText('缓冲 · ')+draft.bufferBefore+' / '+draft.bufferAfter+uiText(' 分钟'):uiText('前后缓冲')));
  for(const [key,label] of [['bufferBefore','开始前'],['bufferAfter','结束后']]){
   const control=input('number',label+uiText('缓冲分钟'),draft[key]);
   control.min='0';control.max='1440';control.step='1';control.oninput=()=>draft[key]=control.value===''?0:control.valueAsNumber;
   buffers.append(field(label+uiText('（分钟）'),control));
  }
  row.append(buffers);
  const actions=node('div','ag-actions');actions.append(save,button(uiText('取消'),closeDetail));row.append(actions);
  const typical=medianFocusMinutes(s,draft.taskId);
  if(typical)row.append(node('small','ow-muted',uiText('同类历史中位数 ')+typical.minutes+uiText(' 分钟 · ')+typical.count+uiText(' 次')));
  if(!draft.blockId)actions.append(button(uiText('补记实际'),()=>win.dispatchEvent(new win.CustomEvent('island-focus-edit',{detail:{mode:'manual',date:day.value,start:start.value,end:end.value,taskId:task.value}}))));
  if(!draft.blockId)actions.append(button(uiText('保存并专注'),()=>{
   const taskId=saveDraft();if(taskId)core.focus(taskId,draft.blockId);
  },'play'));
  if(draft.blockId){
   const t=s.todos.find(t=>t.id===draft.taskId),original=t?.timeBlocks?.find(b=>b.id===draft.blockId);
   const dirty=()=>original&&(original.date!==day.value||minuteLabel(original.start)!==start.value||minuteLabel(original.end)!==(end.value==='00:00'?'24:00':end.value)||(original.note||'')!==note.value||(original.bufferBefore||0)!==draft.bufferBefore||(original.bufferAfter||0)!==draft.bufferAfter);
   if(original&&!t.done){
    const tools=node('details','ag-task-note ag-block-tools'),options=node('div','ag-form');
    const canSplit=draft.original.end-draft.original.start>1;
    tools.append(node('summary','',canSplit?uiText('复制或拆分'):uiText('复制时段')),options);
    const next=new Date(draft.original.date+'T12:00:00');next.setDate(next.getDate()+1);
    const target=input('date',uiText('复制到日期'),dateKey(next));
    const midpoint=Math.floor((draft.original.start+draft.original.end)/2);
    const cut=input('time',uiText('拆分时刻'),minuteLabel(midpoint));
    cut.min=minuteLabel(draft.original.start+1);cut.max=minuteLabel(draft.original.end-1);
    function derive(action,extra){
     if(dirty()){error.textContent=uiText('请先保存时段修改');return;}
     const taskId=t.id,result=commit(action,{taskId,id:original.id,expected:draft.original,newId:'schedule-'+win.crypto.randomUUID(),...extra});
     if(!result)return;
     const block=result.block;if(date!==block.date)changeDay(block.date);
     editBlock({...block,taskId},undefined,undefined,false);refresh();revealMinute(block.start);
     notice.textContent=action==='schedule-copy'?uiText('时段已复制'):uiText('时段已拆分');
     editor.querySelector('.ag-inspector-head [data-icon="close"]')?.focus({preventScroll:true});
    }
    options.append(field(uiText('复制到'),target),button(uiText('复制时段'),()=>derive('schedule-copy',{date:target.value})));
    if(canSplit)options.append(field(uiText('拆分于'),cut),button(uiText('拆分时段'),()=>derive('schedule-split',{minute:parse(cut.value)})));
    row.append(tools);
    if(!original.locked){
     const alternatives=node('details','ag-task-note ag-block-tools'),alt=original.alternative;
     alternatives.append(node('summary','',alt?uiText('候选 · ')+alt.date+' '+minuteLabel(alt.start)+'–'+minuteLabel(alt.end):uiText('候选时段')));
     const altDate=input('date',uiText('候选日期'),alt?.date||original.date),altStart=input('time',uiText('候选开始'),minuteLabel(alt?.start??original.start)),altEnd=input('time',uiText('候选结束'),minuteLabel((alt?.end??original.end)%1440));
     const change=(mode)=>{
      if(dirty()){error.textContent=uiText('请先保存时段修改');return;}
      const candidate={date:altDate.value,start:timeMinute(altStart.value),end:altEnd.value==='00:00'?1440:timeMinute(altEnd.value)};
      if(mode==='use'&&(!alt||JSON.stringify(candidate)!==JSON.stringify(alt))){error.textContent=uiText('请先保存候选修改');return;}
      const block=mode==='use'?{...original,...alt,alternative:null}:{...original,alternative:mode==='save'?candidate:null};
      if(!commit('schedule-set',{taskId:t.id,expected:original,block}))return;
      if(date!==block.date)changeDay(block.date);editBlock({...block,taskId:t.id});refresh();revealMinute(block.start);
     };
     alternatives.append(field(uiText('日期'),altDate),field(uiText('开始'),altStart),field(uiText('结束'),altEnd),button(uiText('保存候选'),()=>change('save')));
     if(alt)alternatives.append(button(uiText('采用候选'),()=>change('use')),button(uiText('移除候选'),()=>change('remove')));
     row.append(alternatives);
     const finish=new Date(original.date+'T00:00:00').getTime()+original.end*60000;
     if(Date.now()>=finish){
      const gapBox=node('details','ag-task-note ag-block-tools');gapBox.append(node('summary','',uiText('下一处可用空档')));
      gapBox.ontoggle=()=>{
       if(!gapBox.open)return;
       const gap=nextGap(core.snapshot(),t.id,Date.now(),original.id);
       const info=node('span','ow-muted',gap?gap.date+' '+minuteLabel(gap.start)+'–'+minuteLabel(gap.end):uiText('近期没有能放下此时段的空档'));
       gapBox.replaceChildren(gapBox.firstChild,info);
       if(gap)gapBox.append(button(uiText('移到这个空档'),()=>{
        if(dirty()){error.textContent=uiText('请先保存时段修改');return;}
        if(!commit('relay-gap',{id:t.id,blockId:original.id,preview:gap}))return;
        changeDay(gap.date);const updated=core.snapshot().todos.find(task=>task.id===t.id).timeBlocks.find(b=>b.id===original.id);
        editBlock({...updated,taskId:t.id});refresh();revealMinute(gap.start);
       }));
      };row.append(gapBox);
     }
    }
   }
   actions.append(button(uiText('删除时段'),()=>{if(commit('schedule-remove',{taskId:draft.taskId,id:draft.blockId})){closeDetail();refresh();}},'trash'));
   const usage=slotUsage(s,draft.taskId,draft.blockId);
   if(usage.pauses.length)row.append(pauseSummary(usage.pauses));
   if(usage.latest)actions.append(button(uiText('回看专注 · ')+usage.count+uiText(' 轮'),()=>{
    if(dirty()&&!saveDraft())return;
    const record=usage.latest;openActualRecord(record.id,dateKey(record.startedAt));
   }));
   if(t&&!t.done)actions.append(button(s.activeFocus?.taskId===t.id&&s.activeFocus?.planSlot?.id===draft.blockId?uiText('回到专注'):uiText('开始专注'),()=>{if(!dirty()||saveDraft())core.focus(t.id,draft.blockId);},'play'),button(uiText('完成任务'),()=>{if(dirty()&&!saveDraft())return;if(commit('done',{id:t.id,done:true})){closeDetail();refresh();}},'check'));
  }
  editor.append(row,error);
 }
 function agendaKey(now,state){
  const bucket=date===dateKey(now)?Math.floor(now/30000):'past-or-future';
  if(core.revision)return date+'|'+core.revision()+'|'+bucket;
  const s=state||core.snapshot();
  return JSON.stringify([date,s.todos,s.taskPlan,s.focusRecords,s.activeFocus,s.taskCompletions,s.finance?.schedules,s.finance?.weeklySchedule,bucket]);
 }
 function renderDayReview(tasks,plans,actual){
  const rows=new Map();
  function entry(id,title){
   if(!rows.has(id))rows.set(id,{title:tasks.get(id)?.text||title||uiText('自由专注'),minutes:0,ms:0});
   return rows.get(id);
  }
  for(const plan of plans)entry(plan.taskId,plan.title).minutes+=plan.end-plan.start;
  for(const segment of actual.segments){const item=entry(segment.taskId,segment.title),ms=segment.endedAt-segment.startedAt;item.ms+=ms;if(segment.source==='manual')item.manual=(item.manual||0)+ms;}
  const table=node('table');table.setAttribute('aria-label',uiText('当日各任务的计划与实际专注时长'));
  const head=table.createTHead().insertRow();
  for(const label of ['任务','计划','实际专注']){const th=node('th','',label);th.scope='col';head.append(th);}
  const body=table.createTBody();
  for(const item of rows.values()){
   const row=body.insertRow(),title=node('th','',item.title);title.scope='row';row.append(title);
   row.insertCell().textContent=item.minutes?item.minutes+uiText(' 分钟'):'—';row.insertCell().textContent=duration(item.ms)+(item.manual?uiText('（手工 ')+duration(item.manual)+'）':'');
  }
  review.replaceChildren(rows.size?table:node('p','ow-muted',uiText('当天暂无安排或专注记录')));
 }
 function refresh(now=Date.now()){
  const s=core.snapshot();syncProjects(s);replanButton.hidden=date!==dateKey(now);
  const usageLabel=editor.querySelector('[data-slot-usage]');
  if(usageLabel&&draft?.original){
   usageLabel.textContent=uiText('计划 ')+(draft.original.end-draft.original.start)+uiText(' 分钟 · 已专注 ')+duration(slotUsage(s,draft.taskId,draft.blockId).elapsed);
  }
  const tasks=new Map(s.todos.map(t=>[t.id,t])),allPlans=plannedDay(s,date),plans=allPlans.filter(matchesProject),actual=actualDay(s,date,now,projectId),slots=workSlots(s.finance,date),active=document.activeElement?.dataset.agId;
  const capacity=workCapacity(slots,allPlans),conflicting=overlappingBlocks(allPlans);
  const workload=node('span','',projectId?uiText("项目班内已排 {0} · 全天空余 {1} 分钟", workCapacity(slots,plans).scheduled, capacity.free):uiText("班内已排 {0} · 空余 {1} 分钟", capacity.scheduled, capacity.free));
  workload.title=uiText("全天计划合计 {0} 分钟", allPlans.reduce((n,b)=>n+b.end-b.start,0));
  const hadReviewFocus=document.activeElement===reviewButton;
  reviewButton.textContent=uiText('专注 ')+duration(actual.focusMs)+' ›';
  if(!review.hidden)renderDayReview(tasks,plans,actual);
  renderTray(s);summary.replaceChildren(workload,reviewButton,node('span','',uiText("完成 {0} 项", new Set([...actual.completions.filter(c=>!c.undone),...actual.untimed].map(c=>c.taskId)).size)));
  const switches=projectSwitches(plans);const projectCount=node('span','',uiText("切换 {0} 次", switches));projectCount.title=uiText('当前日程范围内的跨项目切换');summary.append(projectCount,notice);if(hadReviewFocus)reviewButton.focus({preventScroll:true});
  const points=[...plans.flatMap(b=>[b.start,b.end]),...actual.segments.flatMap(b=>[b.start,b.end]),...actual.completions.map(c=>c.at),...slots.flat().map(x=>x/60)];
  const low=Math.max(0,Math.floor((points.length?Math.min(...points):540)/60)*60),high=Math.min(1440,Math.max(low+120,Math.ceil((points.length?Math.max(...points):1080)/60)*60));
  ruler=agendaRuler(low,high,density,slots,[...plans,...actual.segments],actual.completions,foldGaps);
  const {toY,gaps}=ruler;
  compactGaps.hidden=!gaps.length;compactGaps.setAttribute('aria-pressed',String(foldGaps));
  compactGaps.title=foldGaps?uiText('展开非工作空档'):uiText('折叠非工作空档');compactGaps.setAttribute('aria-label',compactGaps.title);
  board.replaceChildren();const header=node('div','ag-head');header.append(node('span'),node('strong','',uiText('计划')),node('strong','',uiText('实际')));board.append(header);
  const grid=node('div','ag-grid'),axis=node('div','ag-axis'),planned=node('div','ag-track ag-planned'),recorded=node('div','ag-track ag-recorded');planned.dataset.density=density;grid.style.setProperty('--ag-hour-size',60*density+'px');planned.dataset.low=low;planned.dataset.high=high;grid.style.height=ruler.height+'px';grid.append(axis,planned,recorded);board.append(grid);
  if(foldGaps&&gaps.length){
   grid.classList.add('ag-folded');
   for(const gap of gaps){
    const band=node('div','ag-fold-band');band.style.top=toY(gap.start)+'px';band.style.height=(toY(gap.end)-toY(gap.start))+'px';
    band.title=minuteLabel(gap.start)+'–'+minuteLabel(gap.end)+uiText(' 非工作空档');band.textContent='⋯';grid.append(band);
   }
  }
  for(let m=low;m<=high;m+=60){
   if(foldGaps&&gaps.some(g=>m>g.start&&m<g.end))continue;
   if(grid.classList.contains('ag-folded')){const line=node('div','ag-hour-line');line.style.top=toY(m)+'px';grid.append(line);}
   const label=node('span','ag-hour',minuteLabel(m));label.style.top=toY(m)+'px';axis.append(label);}
  for(const [a,b]of slots){const shade=node('div','ag-work');shade.style.top=toY(a/60)+'px';shade.style.height=(toY(b/60)-toY(a/60))+'px';planned.append(shade);}
  function tiles(parent,items,actualTrack){
   const ends=[],assigned=items.map(b=>{let lane=ends.findIndex(end=>end<=b.start);if(lane<0)lane=ends.length;ends[lane]=b.end;return {b,lane};}),lanes=Math.max(1,ends.length);
   for(const {b,lane}of assigned){const time=`${minuteLabel(b.start)}–${minuteLabel(b.end)}`,label=`${time} ${b.title}${b.done?' · 已完成':''}${b.live?' · 专注中':''}`,tile=button(label,()=>actualTrack?showActual(b):editBlock(b));tile.className='ag-block'+(actualTrack?' ag-actual':'')+(b.done?' ag-done':'');tile.dataset.agId=(actualTrack?'actual:':'plan:')+b.id;tile.style.top=toY(b.start)+'px';tile.style.height=Math.max(4,(toY(b.end)-toY(b.start))-2)+'px';tile.style.left=`calc(${lane/lanes*100}% + 5px)`;tile.style.width=`calc(${100/lanes}% - 10px)`;tile.replaceChildren(node('span','',b.title));if((toY(b.end)-toY(b.start))>=50)tile.append(node('small','',time+(b.live?uiText(' · 进行中'):'')));if(!actualTrack){
      const warning=dependencyWarning(tasks.get(b.taskId),tasks,date,b.start);
      if(warning){tile.title=warning;tile.append(node('span','ag-dep-flag','⚑'));tile.setAttribute('aria-label',label+' · '+warning);}
      const note=(b.note||tasks.get(b.taskId)?.notes||'').replace(/\s+/g,' ').trim();
      const excerpt=note.length>72?note.slice(0,71)+'…':note;
      if(b.locked){const mark=core.icon('lock');mark.innerHTML='<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>';mark.classList.add('ag-lock-mark');tile.firstChild.prepend(mark);}
      const clash=conflicting.has(b);
      if(clash)tile.classList.add('ag-overlap');
      if(b.bufferBefore||b.bufferAfter){
       const span=occupiedSpan(b),band=node('i','ag-buffer');band.title=uiText('缓冲 ')+(b.bufferBefore||0)+' / '+(b.bufferAfter||0)+uiText(' 分钟');
       band.style.top=toY(Math.max(low,span.start))+'px';band.style.height=(toY(Math.min(high,span.end))-toY(Math.max(low,span.start)))+'px';parent.append(band);
      }
      const description=[label,b.locked?'固定时段':'',clash?'与其他安排重叠':'',excerpt,warning].filter(Boolean).join(' · ');
      tile.title=description;tile.setAttribute('aria-label',description);tile.dataset.tooltip=description;
      // The resize grip shares the tile's hit area on five-minute blocks.
      tile.dataset.agTask=b.taskId;tile.dataset.blockId=b.id;tile.dataset.start=b.start;tile.dataset.end=b.end;
      const grip=node('i','ag-grip');if(toY(b.end)-toY(b.start)>=24)grip.title=uiText('拖动调整结束时间');grip.setAttribute('aria-hidden','true');tile.append(grip);
     }
     parent.append(tile);}
  }
  tiles(planned,plans,false);tiles(recorded,actual.segments,true);
  const groups=new Map();
  for(const c of actual.completions){
   const minute=Math.floor(c.at);
   if(!groups.has(minute))groups.set(minute,[]);
   groups.get(minute).push(c);
  }
  for(const [minute,entries] of groups){
   const c=entries[0],multiple=entries.length>1;
   const label=minuteLabel(minute)+' '+(multiple?entries.length+' 条完成记录':c.title+' · '+(c.undone?'完成后撤销':'已完成'));
   const dot=button(label,()=>multiple?showGroup(minute):showActual(c));
   dot.dataset.agId='completion:'+minute;
   dot.className='ag-completion'+(entries.every(item=>item.undone)?' ag-undone':'');
   if(multiple){dot.classList.add('ag-count');dot.setAttribute('aria-haspopup','true');}
   dot.style.top=toY(minute)+'px';dot.replaceChildren(node('span','',multiple?String(entries.length):'✓'));recorded.append(dot);
  }

  if(date===dateKey(now)){const d=new Date(now),m=d.getHours()*60+d.getMinutes();if(m>=low&&m<=high){const line=node('div','ag-now');line.title=uiText('当前时间');line.style.top=toY(m)+'px';grid.append(line);}}
  markSelection();foot.replaceChildren();
  if(!plans.length)foot.append(node('p','ow-muted',uiText('暂无安排')));if(!actual.segments.length&&!actual.completions.length&&!actual.untimed.length)foot.append(node('p','ow-muted',uiText('暂无实际记录')));
  for(const [minute,entries] of groups){
   const c=entries[0];
   if(entries.length===1)foot.append(button(minuteLabel(minute)+'  '+c.title+' · '+(c.undone?uiText('已撤销完成'):uiText('已完成')),()=>showActual(c)));
   else foot.append(button(minuteLabel(minute)+' · '+entries.length+uiText(' 条完成记录'),()=>showGroup(minute)));
  }
  for(const c of actual.untimed)foot.append(node('p','ow-muted',uiText("{0} · 已完成，未记录时间", c.title)));
  if(initialScroll){
   const d=new Date(now),current=d.getHours()*60+d.getMinutes();
   const anchor=date===dateKey(now)?Math.min(high-60,Math.max(low,current-30)):low;
   positionScroll(toY(anchor));initialScroll=false;
  }
  if(active){const target=[...board.querySelectorAll('[data-ag-id]')].find(e=>e.dataset.agId===active);target?.focus({preventScroll:true});}
  lastKey=agendaKey(now,s);
 }
 function revealMinute(minute){
  const track=board.querySelector('.ag-planned');
  if(track)positionScroll(Math.max(0,ruler.toY(minute)-45));
 }
 function minuteRecords(minute){
  return actualDay(core.snapshot(),date,Date.now(),projectId).completions.filter(c=>Math.floor(c.at)===minute);
 }
 function showGroup(minute,returnId=''){
  const records=minuteRecords(minute);
  if(!records.length){groupMinute=null;closeDetail();return;}
  proposal=null;draft=null;groupMinute=minute;groupRecord='';projectFilter.disabled=false;markSelection();
  const head=node('div','ag-inspector-head'),list=node('div','ag-completion-list');
  head.append(node('strong','',minuteLabel(minute)+' · '+records.length+uiText(' 条完成记录')),button(uiText('关闭详情'),closeDetail,'close'));
  for(const c of records){
   const entry=button(c.title+(c.undone?uiText(' · 已撤销'):uiText(' · 已完成')),()=>{showActual(c,minute);editor.querySelector('.ag-inspector-head [data-icon="chevron-left"]')?.focus({preventScroll:true});});
   entry.dataset.completionId=c.id;list.append(entry);
  }
  editor.replaceChildren(head,list);
  ([...list.children].find(b=>b.dataset.completionId===returnId)||list.firstChild)?.focus({preventScroll:true});
 }
 const reflectionDrafts=new Map();
 function appendReflection(record){
  const box=node('details','ag-task-note ag-reflection'),label=node('summary','',record.reflection?uiText('本轮小结'):uiText('写小结'));
  const text=node('textarea');text.maxLength=800;text.rows=3;text.setAttribute('aria-label',uiText('本轮小结'));
  const initial=record.reflection||'';
  text.value=reflectionDrafts.get(record.id)??initial;
  const status=node('small','ow-muted');status.setAttribute('role','status');
  let expected=initial;
  const saveButton=button(uiText('保存小结'),()=>{
   const result=core.action('focus-reflection',{id:record.id,text:text.value,expected});
   if(!result.ok){status.textContent=result.error;return;}
   expected=text.value.trim();text.value=expected;reflectionDrafts.delete(record.id);
   label.textContent=expected?uiText('本轮小结'):uiText('写小结');saveButton.disabled=true;status.textContent=uiText('已保存');
  });
  text.oninput=()=>{
   if(text.value===expected)reflectionDrafts.delete(record.id);else reflectionDrafts.set(record.id,text.value);
   saveButton.disabled=text.value===expected;status.textContent='';
  };
  text.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();if(!saveButton.disabled)saveButton.click();}};
  saveButton.disabled=text.value===expected;box.open=Boolean(initial||reflectionDrafts.has(record.id));
  box.append(label,text,saveButton,status);editor.append(box);
 }
 function showActual(b,minute=null){
  groupMinute=minute;groupRecord=minute===null?'':b.id;projectFilter.disabled=false;
  proposal=null;draft=null;markSelection();editor.replaceChildren();
  const head=node('div','ag-inspector-head');head.append(node('strong','',b.at!==undefined?uiText('完成记录'):uiText('专注详情')),minute!==null?button(uiText('返回完成记录'),closeDetail,'chevron-left'):button(uiText('关闭详情'),closeDetail,'close'));
  editor.append(head,node('strong','ag-detail-title',b.title));
  const info=b.unlocated?'该日没有带起止时间的片段':b.at!==undefined?minuteLabel(b.at)+' · '+(b.undone?'已撤销完成':'完成'):minuteLabel(b.start)+'–'+minuteLabel(b.end)+' · '+duration(b.endedAt-b.startedAt);
  editor.append(node('p','ow-muted',date+' · '+info));
  const state=core.snapshot(),task=state.todos.find(t=>t.id===b.taskId);
  const linkedSession=b.recordId&&(state.activeFocus?.id===b.recordId?state.activeFocus:state.focusRecords.find(r=>r.id===b.recordId));
  if(b.recordId){
   if(linkedSession)editor.append(button(linkedSession.source==='manual'?uiText('编辑手工记录'):uiText('调整本轮'),()=>win.dispatchEvent(new win.CustomEvent('island-focus-edit',{detail:{id:linkedSession.id,agendaDate:date}}))));
   if(linkedSession){
    const ms=linkedSession.planSlot?(linkedSession.planSlot.end-linkedSession.planSlot.start)*60000:linkedSession.plannedMs;
    const actual=linkedSession.segments.reduce((sum,p)=>sum+Math.max(0,(p.endedAt??Math.min(Date.now(),state.focus.endAt??Infinity))-p.startedAt),0);
    editor.append(node('p','ow-muted',(linkedSession.source==='manual'?uiText('手工补记'):ms?uiText('计划 ')+duration(ms):uiText('正计时'))+uiText(' · 实际 ')+duration(actual)));
    if(linkedSession.pauses?.length)editor.append(pauseSummary(linkedSession.pauses));
   }
   if(linkedSession?.endedAt!=null){
    if(linkedSession.reason==='finished-early')editor.append(node('p','ow-muted',uiText('提前结束 · 本轮 ')+duration(linkedSession.elapsedMs)));
    appendReflection(linkedSession);
   }
   const slot=linkedSession?.planSlot;
   if(slot){
    const current=task?.timeBlocks?.find(plan=>plan.id===slot.id);
    const stamp=slot.date+' '+minuteLabel(slot.start)+'–'+minuteLabel(slot.end);
    editor.append(node('p','ow-muted',uiText('开始时的计划 · ')+stamp));
    if(current){
     const linked={...current,taskId:task.id,title:task.text};
     editor.append(button(uiText('查看关联时段'),()=>{changeDay(linked.date);editBlock(linked);revealMinute(linked.start);}));
    }
   }
   const parts=actualDay(state,date).segments.filter(part=>part.recordId===b.recordId);
   if(parts.length>1){
    const list=node('details','ag-task-note');list.append(node('summary','',parts.length+uiText(' 段专注')));
    for(const part of parts)list.append(node('p','',minuteLabel(part.start)+'–'+minuteLabel(part.end)));
    editor.append(list);
   }
  }
  if(task){
   for(const plan of (linkedSession?.planSlot?[]:plannedDay(state,date).filter(p=>p.taskId===task.id))){
    const link=button(uiText('同任务时段 · ')+minuteLabel(plan.start)+'–'+minuteLabel(plan.end),()=>{editBlock(plan);revealMinute(plan.start);});
    editor.append(link);
   }
   if(onTask)editor.append(button(uiText('查看待办'),()=>onTask(task)));
  }
  core.expression?.('curious');
 }
 const timer=win.setInterval(()=>{if(gestures.active()||!root.isConnected||root.closest('.hidden'))return;const now=Date.now();if(agendaKey(now)!==lastKey)refresh(now);},1000);
 win.addEventListener('unload',()=>win.clearInterval(timer),{once:true});
 function currentPlans(now=new Date()){
  const today=dateKey(now),minute=now.getHours()*60+now.getMinutes();
  return {date:today,blocks:currentPlanBlocks(core.snapshot(),today,minute)};
 }
 function openActualRecord(recordId,value){
  changeDay(value);const state=core.snapshot();
  const segment=actualDay(state,date).segments.find(b=>b.recordId===recordId);
  if(segment){showActual(segment);revealMinute(segment.start);return;}
  const record=state.activeFocus?.id===recordId?state.activeFocus:state.focusRecords.find(r=>r.id===recordId);
  if(record)showActual({title:record.taskTitle||uiText('自由专注'),taskId:record.taskId,recordId,unlocated:true});
 }
 function openTaskToday(taskId,now=new Date()){
  const state=core.snapshot(),task=state.todos.find(item=>item.id===taskId);
  if(!task)return;
  projectId=task.projectId||'';syncProjects(state);projectFilter.value=projectId;
  query='';filter.value='';
  changeDay(dateKey(now));
  const minute=now.getHours()*60+now.getMinutes();
  const slots=plannedDay(state,date).filter(slot=>slot.taskId===taskId);
  const block=slots.find(slot=>slot.end>minute)||slots.at(-1);
  if(block){editBlock(block);revealMinute(block.start);}
  else if(!task.done){editBlock(null,undefined,taskId);}
  else{notice.textContent=uiText('这项已完成的任务今天没有安排');dateInput.focus({preventScroll:true});return;}
  editor.querySelector('.ag-inspector-head [data-icon="close"]')?.focus({preventScroll:true});
 }
 return {currentPlans,openTaskToday,closeDetail,render(){if(draft)paintEditor();refresh();return root;},setDate(value,taskId,recordId,blockId,fromProject){
  if(fromProject&&core.snapshot().todos.some(t=>t.id===taskId&&t.projectId===fromProject)){
   projectId=fromProject;syncProjects(core.snapshot());projectFilter.value=projectId;query='';filter.value='';
  }
  if(projectId&&(taskId||recordId)){
   const s=core.snapshot(),id=taskId||s.focusRecords.find(r=>r.id===recordId)?.taskId;
   if(s.todos.find(t=>t.id===id)?.projectId!==projectId){projectId='';projectFilter.value='';}
  }
  if(recordId){openActualRecord(recordId,value);return;}
  changeDay(value);
  if(!taskId)return;
  const state=core.snapshot(),block=plannedDay(state,date).find(b=>b.taskId===taskId&&(!blockId||b.id===blockId));
  if(blockId&&!block)return;
  if(block){editBlock(block);positionScroll(Math.max(0,ruler.toY(block.start)-40));}
  else if(state.todos.some(t=>t.id===taskId&&!t.done))editBlock(null,null,taskId);
 },refresh};
}
