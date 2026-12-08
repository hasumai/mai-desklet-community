import { uiText } from './locale.mjs';
import {availableGaps} from './agenda-availability.mjs';
import {plannedDay,minuteLabel} from './agenda-model.mjs';
import {blockKey,previewAdjustment} from './agenda-adjust.mjs';
import {scheduleForDate} from './model.mjs';

const stamp=b=>minuteLabel(b.start)+'–'+minuteLabel(b.end);
export const timeMinute=value=>{
 if(value==='24:00')return 1440;
 return /^([01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):NaN;
};

export function renderAgendaTools(ctx,p){
 const {editor,node,button,input,field,commit,core,date,projectId,close,openAt,changeTool}=ctx;
 const s=core.snapshot(),slots=scheduleForDate(s.finance,date),plans=plannedDay(s,date);
 const name={tools:'日程工具',hours:'当日作息',gaps:'可用空档',shift:'平移时段',insert:'插入安排'};
 const head=node('div','ag-inspector-head');
 head.append(node('strong','',name[p.mode]),button(uiText('关闭详情'),close,'close'));editor.append(head);
 const box=node('div','ag-form'),message=node('p','ag-error');message.setAttribute('role','status');editor.append(box,message);
 if(p.mode==='tools'){
  for(const mode of ['gaps','shift','hours'])box.append(button(name[mode],()=>changeTool({mode})));
  return;
 }
 if(p.mode==='hours'){
  const periods=slots.map(pair=>pair.map(m=>minuteLabel(m/60)));
  const rows=node('div','ag-periods'),add=button(uiText('添加工作时段'),()=>{periods.push(['','']);show();});
  function show(){
   rows.replaceChildren();add.disabled=periods.length>=3;
   for(const [index,pair] of periods.entries()){
    const row=node('div','ag-actions');
    const start=input('time',uiText('上班 ')+(index+1),pair[0]),end=input('time',uiText('下班 ')+(index+1),pair[1]==='24:00'?'00:00':pair[1]);
    start.oninput=()=>pair[0]=start.value;end.oninput=()=>pair[1]=end.value;
    row.append(start,end,button(uiText('移除第 ')+(index+1)+uiText(' 段'),()=>{periods.splice(index,1);show();},'close'));rows.append(row);
   }
  }
  const apply=values=>{
   if(commit('schedule-day-hours',{date,expected:slots,slots:values}))close();
  };
  box.append(rows,add,button(uiText('设为休息日'),()=>apply([])),button(uiText('恢复常规作息'),()=>apply(null)),button(uiText('保存作息'),()=>apply(periods.map(([a,b])=>[timeMinute(a)*60,(b==='00:00'?1440:timeMinute(b))*60]))));show();return;
 }
 if(p.mode==='gaps'){
  const min=input('number',uiText('最短空档分钟'),p.minimum||20);min.min='1';min.max='1440';box.append(field(uiText('至少（分钟）'),min));
  const list=node('div','ag-proposal');
  const show=()=>{
   list.replaceChildren();
   if(!min.value||!min.validity.valid)return;
   for(const [a,b] of availableGaps(slots,plans,min.valueAsNumber)){
    const label=minuteLabel(a)+'–'+minuteLabel(b)+' · '+(b-a)+' 分钟';
    list.append(button(label,()=>openAt(a,b)));
   }
   if(!list.childElementCount)list.append(node('small','ow-muted',uiText('当天没有符合条件的空档')));
  };
  min.oninput=show;editor.append(list);show();return;
 }
 const preview=node('div','ag-proposal'),status=node('small','ow-muted');
 const accept=button(p.mode==='shift'?uiText('确认平移'):uiText('确认插入'),()=>{
  if(!current?.ok)return;
  if(commit('schedule-adjust',{...p,date,projectId,signature:current.signature}))close();
  else show();
 });
 function rangeSelect(label,entries){
  const select=node('select');select.setAttribute('aria-label',label);
  for(const b of entries){const opt=node('option','',stamp(b)+' '+b.title);opt.value=blockKey(b);select.append(opt);}
  return select;
 }
 if(p.mode==='shift'){
  const entries=plans.filter(b=>!projectId||b.projectId===projectId);
  const first=rangeSelect(uiText('起始时段'),entries),last=rangeSelect(uiText('结束时段'),entries),delta=input('number',uiText('平移分钟'),p.delta??30);
  delta.min='-1440';delta.max='1440';p.first??=first.value;p.last??=last.value;p.delta??=30;
  first.value=p.first;last.value=p.last;
  first.onchange=()=>{p.first=first.value;if(last.selectedIndex<first.selectedIndex){last.value=p.first;p.last=p.first;}show();};
  last.onchange=()=>{p.last=last.value;show();};delta.oninput=()=>{p.delta=delta.valueAsNumber;show();};
  box.append(field(uiText('从'),first),field(uiText('到'),last),field(uiText('移动（分钟）'),delta));
 }
 const choices=node('div','ag-proposal');editor.append(choices,preview,status,accept,button(uiText('取消'),close));
 let current;
 function show(){
  current=previewAdjustment(core.snapshot(),{...p,date,projectId},scheduleForDate(core.snapshot().finance,date));
  if(p.mode==='insert'){
   choices.replaceChildren();
   for(const b of current.affected){
    const check=input('checkbox',uiText('挪开 ')+b.title,''),id=blockKey(b);
    check.checked=p.move.includes(id);check.disabled=!!(b.locked||b.done);
    check.onchange=()=>{p.move=check.checked?[...p.move,id]:p.move.filter(key=>key!==id);show();};
    const label=node('label','ag-include');label.append(check,node('span','',b.title+' · '+stamp(b)+(b.locked?uiText(' · 固定'):'')));choices.append(label);
   }
  }
  preview.replaceChildren();accept.disabled=!current.ok;
  if(!current.ok){status.textContent=current.error;return;}
  for(const b of current.updates){
   const old=plans.find(plan=>blockKey(plan)===blockKey(b));
   preview.append(node('div','ag-preview-row',b.title+' · '+(old?stamp(old)+' → ':'')+stamp(b)));
  }
  status.textContent=current.conflicts.length?uiText('保留重叠 · ')+current.conflicts.map(([a,b])=>a.title+' / '+b.title).join('、'):'';
 }
 show();
}

