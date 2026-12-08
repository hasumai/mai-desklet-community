import {beijingDate,dailySalary,isValidDateKey,moneyCents,monthlySavings,salaryMonthBasis,scheduleForDate,setWorkSchedule,slotTime,workCountdown} from './model.mjs';

function followingDay(date){
  const next=new Date(date+'T12:00:00Z');
  next.setUTCDate(next.getUTCDate()+1);
  return next.toISOString().slice(0,10);
}
export function previewDayChange(state,date,pairs,now=Date.now()){
  const finance={...state.finance,schedules:{...state.finance.schedules}};
  if(!isValidDateKey(date)||date<'1900-01-01'||date>'9998-12-31')return {ok:false,error:'请选择有效日期'};
  let slots=null;
  const spill=[];
  if(pairs!==null){
    slots=[];
    for(const [start,end] of pairs){
      if(start===end)return {ok:false,error:'时段开始和结束不能相同'};
      if(end<start){slots.push([start,86400]);if(end>0)spill.push([0,end]);}
      else slots.push([start,end]);
    }
  }
  const result=setWorkSchedule({finance},date,slots);
  if(!result.ok)return result;
  const days=[date];
  if(spill.length){
    const next=followingDay(date);
    const merged=[...scheduleForDate(state.finance,next),...spill].sort((a,b)=>a[0]-b[0]);
    const other=setWorkSchedule({finance},next,merged);
    if(!other.ok)return {ok:false,error:next+' 的原排班有重叠或超过三个时段'};
    days.push(next);
  }
  const target=Date.parse(date+'T12:00:00+08:00');
  const hours=f=>salaryMonthBasis(f,target).monthSeconds/3600;
  return {ok:true,schedules:finance.schedules,days,beforeHours:hours(state.finance),afterHours:hours(finance),
    beforeCents:dailySalary(state,now).todayCents,afterCents:dailySalary({...state,finance},now).todayCents,
    slots:days.map(d=>scheduleForDate(finance,d))};
}
export function dayPreview(finance,date){
  if(!isValidDateKey(date)||date<'1900-01-01'||date>'9998-12-31')return null;
  const at=Date.parse(date+'T12:00:00+08:00');
  return {slots:scheduleForDate(finance,date),hours:salaryMonthBasis(finance,at).monthSeconds/3600,total:workCountdown(at,finance).total};
}
export function formatSlots(slots){return slots.map(([a,b])=>slotTime(a)+'–'+(b===86400?'24:00':slotTime(b))).join('、')||'休息';}
export function reconciliation(state,month,paid,now=Date.now()){
  const cents=moneyCents(paid),summary=monthlySavings(state,month,now);
  if(cents===null||!summary||month>beijingDate(now).slice(0,7))return null;
  const adjusted=state.finance.entries.filter(e=>e.salaryMonth===month).reduce((sum,e)=>sum+(e.type==='income'?1:-1)*e.cents,0);
  return cents-summary.salaryCents-adjusted;
}
