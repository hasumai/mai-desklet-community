// Minutes on a civil day. Finance stores work periods in seconds.
export function occupiedSpan(block) {
 return {start: Math.max(0, block.start - (block.bufferBefore || 0)), end: Math.min(1440, block.end + (block.bufferAfter || 0))};
}
export function overlaps(a,b) {
 const left=occupiedSpan(a), right=occupiedSpan(b);
 return left.start < right.end && right.start < left.end;
}
export function availableGaps(slots, plans, minimum=1, cutoff=0) {
 const busy=plans.map(occupiedSpan).sort((a,b)=>a.start-b.start);
 const result=[];
 for(const [from,to] of slots){
  let cursor=Math.max(from/60,cutoff);
  const end=to/60;
  for(const block of busy){
   if(cursor>=end||block.start>=end)break;
   if(block.end<=cursor)continue;
   if(block.start-cursor>=minimum)result.push([cursor,block.start]);
   cursor=Math.max(cursor,block.end);
  }
  if(end-cursor>=minimum)result.push([cursor,end]);
 }
 return result;
}
// Mark both members of each overlap without comparing every pair in the daily view.
export function overlappingBlocks(plans) {
 const rows=plans.map(block=>({block,...occupiedSpan(block)})).sort((a,b)=>a.start-b.start);
 const marked=new Set();
 let furthest=null;
 for(const row of rows){
  if(furthest && row.start<furthest.end){marked.add(furthest.block);marked.add(row.block);}
  if(!furthest || row.end>furthest.end)furthest=row;
 }
 return marked;
}
export function projectSwitches(plans) {
 let last='',count=0;
 for(const block of plans){
  if(!block.projectId)continue;
  if(last && last!==block.projectId)count++;
  last=block.projectId;
 }
 return count;
}
export function resizeSeparation(current,next,end){
 if(!next)return '';
 const gap=occupiedSpan(next).start-(end+(current.bufferAfter||0));
 return gap===0?'紧接下一段':gap<0?'重叠 '+(-gap)+' 分钟':'间隔 '+gap+' 分钟';
}

