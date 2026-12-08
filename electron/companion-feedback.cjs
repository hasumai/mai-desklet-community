'use strict';
const {actionBook}=require('../src/companion-actions.mjs');
const {version}=require('../package.json');
const {writeFile}=require('node:fs/promises');

const edgeNames=['顶部','右上角','右侧','右下角','底部','左下角','左侧','左上角'];
const states={island:'岛内',landing:'回落',idle:'驻足',walk:'巡视',corner:'过角',look:'跟视',touch:'触碰',dock:'落稳',depart:'出岛',return:'回岛'};
const known=new Set(Object.values(actionBook).flat());

function createFeedback(){
 const recent=[];
 function record(action,previous,angle,direction,now){
  if(!known.has(action)||!Number.isFinite(angle)||!Number.isSafeInteger(now))return;
  const gap=recent.length?now-recent.at(-1).at:0;
  if(gap<0||gap>300000)recent.length=0;
  const edge=edgeNames[((Math.round(angle/45)%8)+8)%8];
  recent.push({id:action.id,label:action.name,at:now,previous:Object.hasOwn(states,previous)?states[previous]:'驻足',direction:edge+' · '+(direction<0?'逆时针':'顺时针')});
  if(recent.length>32)recent.shift();
 }
 function snapshot(){
  const last=recent.at(-1);
  if(!last)return null;
  const card=entry=>['版本 '+version,'动作 '+entry.id,'方向 '+entry.direction,'上一状态 '+entry.previous].join('\n');
  // Entering the pet to report a corner can itself trigger a look.
  const earlier=recent.slice(-4,-1).reverse().map(entry=>({label:entry.label,card:card(entry)}));
  const actions=recent.map((entry,index)=>({id:entry.id,delayMs:index?entry.at-recent[index-1].at:0}));
  return {card:card(last),earlier,replay:{version,actions}};
 }
 return {record,snapshot};
}

function feedbackItems(snapshot,{clipboard,dialog}){
 const items=[
  {label:'复制动作反馈',enabled:Boolean(snapshot),click:()=>{if(snapshot)clipboard.writeText(snapshot.card);}},
  {label:'导出动作重播…',enabled:Boolean(snapshot),click:async()=>{
   if(!snapshot)return;
   try{
    const result=await dialog.showSaveDialog({title:'导出动作重播',defaultPath:'史莱姆动作重播.json',
     filters:[{name:'动作重播',extensions:['json']}]});
    if(!result.canceled&&result.filePath)await writeFile(result.filePath,JSON.stringify(snapshot.replay,null,2),'utf8');
   }catch{await dialog.showMessageBox({type:'error',message:'动作重播保存失败，请重新选择位置。'});}
  }}
 ];
 if(snapshot?.earlier.length)items.push({label:'之前的动作',submenu:snapshot.earlier.map(entry=>({
  label:entry.label,click:()=>clipboard.writeText(entry.card)
 }))});
 return items;
}
function favoriteMenu(policy,play){
 const {profile,favorites,guest,presentation}=policy(),{actions}=require('../src/joint-play.mjs');
 if(guest||presentation||!favorites?.length)return null;
 return {label:'收藏',submenu:favorites.filter(key=>Object.hasOwn(actions,key)).map(key=>({label:actions[key].label,click:()=>{
  const now=policy();
  if(now.profile===profile&&!now.guest&&!now.presentation&&now.favorites?.includes(key))play(key);
 }}))};
}
module.exports={createFeedback,feedbackItems,favoriteMenu};
