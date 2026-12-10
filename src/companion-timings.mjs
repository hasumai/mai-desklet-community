export const petRecallLabels=Object.freeze({assistant:'问一问',focus:'当前专注',task:'快速待办',claim:'认领下一项',agenda:'当前安排',project:'上次项目',shift:'班次时间',weather:'通勤天气'});
export function petTimings(settings={}){
 const delay=settings.petHoverDelay;
 return {
  petAnnounce:settings.petAnnounce===true,
  petSteady:settings.petSteady===true,petClickHint:settings.petClickHint!==false,
  petClock:settings.petClock!==false,petSideButton:[3,4].includes(settings.petSideButton)?settings.petSideButton:0,
  petHoverOpen:settings.petHoverOpen!==false,
  petHoverDelay:Number.isInteger(delay)&&delay>=350&&delay<=1500&&delay%50===0?delay:650,
  petHoldDelay:[480,800,1200].includes(settings.petHoldDelay)?settings.petHoldDelay:480
 };
}
