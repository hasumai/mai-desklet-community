'use strict';
const {version}=require('../package.json');
const limitMs=10000,limitSegments=8,limitSamples=3000;

function distribution(values){
 if(!values.length)return '无有效样本';
 const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);
 const median=sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
 return '中位 '+median.toFixed(1)+' ms · P95 '+sorted[Math.ceil(sorted.length*.95)-1].toFixed(1)+' ms';
}
function createDragMeasure(){
 const pending=new Map();
 let sequence=0,issued=0;
 let armed=false,started=null,segments=[],result='',deadline;
 function finish(reason){
  if(started===null)return;
  clearTimeout(deadline);
  result=['灵动岛 '+version+' · 拖动测量（'+reason+'）',...segments.map((s,i)=>{
   const timing=s.intervals.length<5?'样本不足，请持续拖动':distribution(s.intervals);
   const stages=[['采样后等待',s.wait],['几何计算',s.geometry],['SVG 提交',s.submit]];
   const ranked=stages.filter(([,v])=>v.length).map(([label,v])=>{
    const sorted=[...v].sort((a,b)=>a-b);return {label,p95:sorted[Math.ceil(.95*sorted.length)-1]};
   }).sort((a,b)=>b.p95-a.p95);
   const bottleneck=ranked.length?' · P95 max: '+ranked[0].label+' '+ranked[0].p95.toFixed(1)+' ms':'';
   return (i+1)+'. '+s.description+bottleneck+'\n刷新回调 '+s.frames+' 次 · 窗口更新 '+s.moves+' 次 · '+timing+'\n'+
    stages.map(([label,values])=>label+'（'+values.length+' 帧） '+distribution(values)).join('\n');
  }),'等待统计主进程采样后及渲染端收件至处理的排队时间。几何含窗口定位；SVG 提交统计界面写入。系统输入延迟、跨进程传输和显示器实际呈现未计入。'].join('\n');
  pending.clear();started=null;segments=[];
 }
 function segment(display){
  const id=display?.id,scale=display?.scaleFactor,size=display?.size||display?.bounds,hz=display?.displayFrequency;
  const resolution=size&&scale?[Math.round(size.width*scale),Math.round(size.height*scale)].join(' × '):'分辨率未知';
  const description=resolution+' · '+(scale?Math.round(scale*100)+'%':'缩放未知')+' · '+(hz>0?hz+' Hz':'刷新率未知');
  const last=segments.at(-1);
  if(last&&last.id===id&&last.description===description)return last;
  if(segments.length>=limitSegments){finish('达到屏段上限');return null;}
  const next={id,description,frames:0,moves:0,intervals:[],wait:[],geometry:[],submit:[],last:null};segments.push(next);return next;
 }
 return {
  get active(){return started!==null;},
  begin(now,display){
   if(!armed)return;
   armed=false;started=now;segments=[];issued=0;segment(display);
   deadline=setTimeout(()=>finish('10 秒结束'),limitMs);deadline.unref?.();
  },
  sample(now,display,moved,frame){
   if(started===null)return;
   if(now-started>=limitMs){finish('10 秒结束');return;}
   const part=segment(display);if(!part)return;
   if(frame)part.frames++;
   if(moved){if(part.last!==null)part.intervals.push(now-part.last);part.last=now;part.moves++;
    if(part.intervals.length>=limitSamples)finish('达到样本上限');}
  },
  issue(display,inputAt,geometryAt,sentAt){
   if(started===null)return;
   if(sentAt-started>=limitMs||issued>=limitSamples){finish(sentAt-started>=limitMs?'10 秒结束':'达到样本上限');return;}
   if(![inputAt,geometryAt,sentAt].every(Number.isFinite)||geometryAt<inputAt||sentAt<geometryAt)return;
   const part=segment(display);if(!part)return;
   // A renderer may coalesce several incoming poses into its next draw.
   if(pending.size>=64)pending.delete(pending.keys().next().value);
   issued++;pending.set(++sequence,{part,wait:geometryAt-inputAt,geometry:sentAt-geometryAt});
   return sequence;
  },
  submitted(sample){
   const issued=pending.get(sample?.id);
   if(!issued)return;
   const {wait,geometry,submit}=sample;
   if(![wait,geometry,submit].every(n=>Number.isFinite(n)&&n>=0&&n<=limitMs))return;
   pending.delete(sample.id);
   issued.part.wait.push(issued.wait+wait);
   issued.part.geometry.push(issued.geometry+geometry);
   issued.part.submit.push(submit);
  },
  finish,
  items(clipboard){
   const items=[{label:armed?'取消下次测量':'测量下次拖动',click:()=>{armed=!armed;}}];
   if(result)items.push({label:'复制上次拖动测量',click:()=>clipboard.writeText(result)});
   return items;
  }
 };
}
module.exports={createDragMeasure};

