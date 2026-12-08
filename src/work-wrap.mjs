import { uiText } from './locale.mjs';
import {dateKey,nextWorkDate,scheduleForDate} from './model.mjs';
import {minuteLabel,plannedDay} from './agenda-model.mjs';
import {wrapRange,rangeLabel,wrapReview,wrapLine,handoffText,wrapDiff,resumeTargets} from './work-wrap-model.mjs';

export function createWorkWrap({document,core,node,button,field,input,select,openTask,openProject,openReview}){
 let range=wrapRange({day:dateKey()}),followToday=true,tab='收尾',draft=null,copyId='',checks=null,host;
 const clock=n=>minuteLabel(n),minutes=v=>{const [h,m]=(v||'').split(':').map(Number);return Number.isInteger(m)?h*60+m:NaN;};
 const fmt=n=>n<60000?Math.max(1,Math.round(n/1000))+' 秒':Math.round(n/60000)+' 分钟';
 const bar=()=>node('div','ow-toolbar'),sub=(name)=>node('h4','',name);
 function action(type,p){const result=core.action(type,p);if(!result.ok){core.toast(result.error);return null;}return result;}
 function changeRange(next){const valid=wrapRange(next);if(!valid){core.toast(uiText('班次起止时间须不同'));return false;}range=valid;followToday=range.day===dateKey();checks=null;draft=null;copyId='';return true;}
 function chooseTask(id){const task=core.snapshot().todos.find(t=>t.id===id);if(task)openTask(task);else core.toast(uiText('任务已移除'));}
 function projectOrTask(r){if(core.snapshot().todos.some(t=>t.id===r.taskId))return button(r.title,()=>chooseTask(r.taskId),'ow-chip');return node('span','',r.title);}
 function refresh(){if(host?.isConnected)paint();}
 function selectRange(v){if(changeRange(v))refresh();}
 function rangeControls(s){
  const box=bar(),d=input('date',range.day),mode=select([['day','自然日'],['shift','班次']],range.mode);
  d.setAttribute('aria-label',uiText('日结日期'));mode.setAttribute('aria-label',uiText('统计范围'));box.append(d,mode);
  function set(){const day=d.value,slots=scheduleForDate(s.finance,day);if(!day)return;const [a,b]=slots[0]||[9*3600,18*3600];selectRange({day,mode:mode.value,start:range.start??a/60,end:range.end??(b/60)%1440});}
  d.onchange=set;mode.onchange=set;
  if(range.mode==='shift'){
   const slots=scheduleForDate(s.finance,range.day);const pair=range.start+','+range.end;
   const choices=slots.filter(([a,b])=>a<b&&b-a<86400).map(([a,b])=>[a/60+','+(b/60)%1440,clock(a/60)+'–'+clock(b/60)]);
   const preset=select([['custom','自选班次'],...choices],choices.some(([k])=>k===pair)?pair:'custom');preset.setAttribute('aria-label',uiText('选择班次'));
   const a=input('time',clock(range.start)),b=input('time',clock(range.end));a.setAttribute('aria-label',uiText('班次开始'));b.setAttribute('aria-label',uiText('班次结束'));
   preset.onchange=()=>{if(preset.value==='custom'){a.focus();return;}const [start,end]=preset.value.split(',').map(Number);selectRange({...range,start,end});};
   a.onchange=b.onchange=()=>{if(!changeRange({...range,start:minutes(a.value),end:minutes(b.value)})){a.value=clock(range.start);b.value=clock(range.end);}refresh();};
   box.append(preset,a,b);if(range.end<range.start)box.append(node('small','ow-muted',uiText('次日结束')));
  }
  return box;
 }
 function noteEditor(task,day,carry){
  const box=node('form','ow-toolbar');const note=input('text','',uiText('一句开工提示'));note.maxLength=400;note.setAttribute('aria-label',uiText('开工提示'));
  const saved=core.snapshot().workWrap.notes.find(n=>n.id===task.id&&n.day===day);note.value=saved?.message||'';
  const commit=button(carry?uiText('确认续排'):uiText('保存提示'),()=>{});commit.type='submit';box.append(note,commit);
  box.onsubmit=e=>{e.preventDefault();const r=action(carry?'wrap-continue':'wrap-note',{taskId:task.id,day:carry?range.day:day,message:note.value});if(!r)return;core.toast(carry?uiText('续做已排至 ')+r.block.date+' '+clock(r.block.start):uiText('已保存开工提示'));refresh();};
  return box;
 }
 function line(r){const box=bar();box.append(projectOrTask(r));if(r.project)box.append(node('small','ow-muted',r.project));return box;}
 function showOverview(s,review){
  const active=s.activeFocus,pending=review.rows.filter(r=>r.kind==='risk');
  host.append(sub('未完计划 · '+pending.length));
  for(const r of pending){
   const task=s.todos.find(t=>t.id===r.taskId),row=line(r),box=node('div','ow-wrap-item');box.append(row);
   const reveal=(factory)=>{const old=box.querySelector('form');if(old)old.remove();const f=factory();box.append(f);f.querySelector('input')?.focus();};
   row.append(button(uiText('续排'),()=>reveal(()=>noteEditor(task,null,true)),'ow-chip'),button(uiText('记录阻碍'),()=>reveal(()=>{
    const f=node('form','ow-toolbar'),txt=input('text','',uiText('阻碍描述'));txt.maxLength=140;txt.required=true;txt.setAttribute('aria-label',uiText('阻碍描述'));const add=button(uiText('建立待办'),()=>{});add.type='submit';f.append(txt,add);f.onsubmit=e=>{e.preventDefault();if(action('wrap-blocker',{taskId:task.id,text:txt.value,range}))refresh();};return f;
   }),'ow-chip'));host.append(box);
  }
  const linked=s.workWrap.links.filter(l=>l.range.from===range.from&&l.range.to===range.to);
  if(linked.length){host.append(sub('阻碍'));for(const l of linked){const t=s.todos.find(t=>t.id===l.target),src=s.todos.find(t=>t.id===l.source);const b=bar();if(t)b.append(button(t.text,()=>chooseTask(t.id),'ow-chip'),node('small','ow-muted',t.done?uiText('已处理'):uiText('待处理')));else b.append(node('small','ow-muted',uiText('关联待办已移除')));if(src)b.append(button(uiText('来源 · ')+src.text,()=>chooseTask(src.id),'ow-chip'));host.append(b);}}
  const now=Date.now(),current=range.from<=now&&now<range.to;
  if(current){const a=bar();a.append(sub('未结专注 · '+(active?1:0)));if(active)a.append(button(active.taskTitle||uiText('自由专注'),()=>core.page('focus'),'ow-chip'));host.append(a);
   const files=core.wrapShelf?.()||[],f=bar();f.append(sub('待交付材料 · '+files.length));for(const file of files)f.append(button(file.name,()=>core.revealWrapFile(file.id),'ow-chip'));host.append(f);}
  const outputs=review.rows.filter(r=>r.kind==='output');host.append(sub('已完成 · '+outputs.length+'　专注 '+(review.ms?fmt(review.ms):'—')));
  for(const r of outputs){const row=line(r);row.append(node('small','ow-muted',r.ms==null?uiText('已完成、未记时'):fmt(r.ms)));host.append(row);}
  if(review.rows.length)host.append(button(uiText('归档日结'),()=>{const saved=action('wrap-archive',{range});if(saved){copyId=saved.id;tab='历史';refresh();}},'ow-chip'));
  const next=nextWorkDate(s.finance,range.day),first=next&&plannedDay(s,next).find(b=>!b.done);
  if(first){const t=s.todos.find(t=>t.id===first.taskId),more=node('details','ow-details');more.append(node('summary','',uiText('下次开工 · ')+t.text),noteEditor(t,next,false));host.append(more);}
  const last=resumeTargets(s);if(last.task||last.project){const group=node('details','ow-details');group.append(node('summary','',uiText('续上次工作')));const box=bar();if(last.project)box.append(button(last.project.name,()=>openProject(last.project.id)));if(last.task)box.append(button(last.task.text,()=>chooseTask(last.task.id),'ow-primary'));if(last.block)box.append(node('small','ow-muted',last.block.date+' '+clock(last.block.start)+'–'+clock(last.block.end)));group.append(box);host.append(group);}
 }
 function showHandoff(review){
  if(!checks)checks=new Set(review.rows.map(r=>r.key));
  if(!draft){
   for(const kind of ['output','risk']){
    const rows=review.rows.filter(r=>r.kind===kind);if(!rows.length)continue;host.append(sub(kind==='output'?'产出':'风险'));
    for(const r of rows){const c=input('checkbox');c.checked=checks.has(r.key);const label=node('label','ow-wrap-check');label.append(c,node('span','',wrapLine(r)));c.onchange=()=>{if(c.checked)checks.add(r.key);else checks.delete(r.key);make.disabled=!checks.size;};host.append(label);}
   }
   const make=button(uiText('生成交接稿'),()=>{const asOf=Date.now(),live=wrapReview(core.snapshot(),range,asOf),rows=live.rows.filter(r=>checks.has(r.key));if(!rows.length){core.toast(uiText('请先选择交接内容'));return;}draft={id:crypto.randomUUID(),asOf,rows,body:handoffText(rows)};refresh();},'ow-primary');
   make.disabled=!review.rows.some(r=>checks.has(r.key));host.append(make);return;
  }
  const area=node('textarea','ow-report');area.value=draft.body;area.setAttribute('aria-label',uiText('交接文本'));area.oninput=()=>draft.body=area.value;
  const buttons=bar();buttons.append(button(uiText('重选'),()=>{draft=null;refresh();}),button(uiText('复制'),async()=>{try{await document.defaultView.navigator.clipboard.writeText(area.value);core.toast(uiText('已复制交接稿'));}catch{core.toast(uiText('请选中文字复制'));}}),button(uiText('保存已发副本'),()=>{
   const x=action('wrap-copy',{id:draft.id,asOf:draft.asOf,range,keys:draft.rows.map(r=>r.key),baseline:JSON.stringify(draft.rows),body:area.value});if(!x)return;copyId=x.id;draft=null;tab='历史';refresh();
  },'ow-primary'));host.append(area,buttons);
 }
 function showHistory(s){
  const copies=s.workWrap.copies.slice().reverse(),picked=copies.find(c=>c.id===copyId);
  if(!picked){if(!copies.length)host.append(node('p','ow-muted',uiText('暂无日结记录')));for(const c of copies){const stamp=new Date(c.savedAt).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});host.append(button(rangeLabel(c.range)+' · '+(c.kind==='review'?uiText('日结'):uiText('交接'))+' '+stamp,()=>{copyId=c.id;refresh();}));}return;}
  const b=bar();b.append(button(uiText('全部副本'),()=>{copyId='';refresh();}),node('strong','',rangeLabel(picked.range)));host.append(b);
  const area=node('textarea','ow-report');area.value=picked.body;area.readOnly=true;area.setAttribute('aria-label',picked.kind==='review'?uiText('日结快照'):uiText('已发副本'));host.append(area);
  const old=node('details','ow-details');old.append(node('summary','',uiText('当时的任务 · ')+picked.rows.length));for(const r of picked.rows)old.append(node('p','',wrapLine(r)));host.append(old);
  const diffs=wrapDiff(picked,wrapReview(s,picked.range).rows),changes=node('details','ow-details');changes.append(node('summary','',uiText('后续差异 · ')+diffs.length));for(const d of diffs)changes.append(node('p','',d));host.append(changes);
 }
 function paint(){const s=core.snapshot(),tabs=bar();host.replaceChildren(tabs);for(const key of ['收尾','交接','历史']){const b=button(key,()=>{tab=key;refresh();},'ow-chip');b.setAttribute('aria-pressed',String(tab===key));tabs.append(b);}if(tab==='历史'){showHistory(s);return;}host.append(rangeControls(s));const report=wrapReview(s,range);if(tab==='交接')showHandoff(report);else showOverview(s,report);}
 function extras(form,t){
  const s=core.snapshot(),notes=s.workWrap.notes.filter(n=>n.id===t.id&&!n.read&&n.day<=dateKey()).sort((a,b)=>b.day.localeCompare(a.day));
  for(const n of notes){const b=bar();b.append(node('strong','',uiText('开工提示')),node('span','',n.message),button(uiText('已读'),()=>{if(action('wrap-read',{taskId:t.id,day:n.day}))b.remove();},'ow-chip'));form.prepend(b);}
  for(const l of s.workWrap.links.filter(l=>l.target===t.id)){const b=bar();b.append(button(uiText('查看来源复盘 · ')+rangeLabel(l.range),()=>{changeRange(l.range);tab='收尾';openReview();},'ow-chip'));form.append(b);}
 }
 return {render(){if(followToday&&!draft&&range.day!==dateKey())changeRange({...range,day:dateKey()});host=node('section','ow-form ow-wrap');paint();return host;},extras};
}
