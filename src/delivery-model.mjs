const identifier=value=>typeof value==='string'&&value.length>0&&value.length<=180;
const attachment=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);

export function deliveryReceipts(input){
 if(!Array.isArray(input))return [];
 return input.slice(-96).filter(r=>r&&identifier(r.id)&&identifier(r.taskId)&&Array.isArray(r.added)&&Array.isArray(r.assets)&&r.assets.length<=30&&r.added.length<=30&&r.assets.every(attachment)&&r.added.every(id=>r.assets.includes(id))).map(r=>({id:r.id,taskId:r.taskId,added:[...new Set(r.added)],assets:[...new Set(r.assets)],undone:r.undone===true}));
}

export function changeDelivery(state,action,p){
 const receipts=state.deliveryReceipts||[],existing=receipts.find(r=>r.id===p.id);
 if(!identifier(p.id))return {ok:false,error:'递交编号无效'};
 if(action==='delivery-undo'){
  if(!existing||existing.undone)return {ok:false,error:'这次关联已撤销或不存在'};
  const target=state.todos.find(t=>t.id===existing.taskId);
  const remove=new Set(existing.added);
  for(const id of existing.added){
   const owner=receipts.find(r=>r!==existing&&!r.undone&&r.taskId===existing.taskId&&r.assets.includes(id));
   if(owner){if(!owner.added.includes(id))owner.added.push(id);remove.delete(id);}
  }
  if(target)target.attachments=(target.attachments||[]).filter(id=>!remove.has(id));
  existing.undone=true;return {ok:true};
 }
 if(existing)return {ok:true,repeated:true,receipt:existing};
 const task=state.todos.find(t=>t.id===p.taskId&&!t.done);
 if(!task)return {ok:false,error:'任务已移除或已完成，请重选'};
 if((task.projectId||'')!==(p.projectId||'')||task.projectId&&!state.projects.some(x=>x.id===task.projectId&&!x.archived))
  return {ok:false,error:'项目已归档或位置已变化，请重选'};
 if(!Array.isArray(p.assets)||!p.assets.length||p.assets.length>30||!p.assets.every(attachment))return {ok:false,error:'附件无效'};
 const assets=[...new Set(p.assets)],prior=task.attachments||[],added=assets.filter(id=>!prior.includes(id));
 if(prior.length+added.length>30)return {ok:false,error:'任务最多保存 30 个附件'};
 task.attachments=[...prior,...added];
 const receipt={id:p.id,taskId:task.id,assets,added,undone:false};
 state.deliveryReceipts=[...receipts.slice(-95),receipt];return {ok:true,receipt};
}
