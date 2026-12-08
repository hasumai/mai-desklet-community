import {actionBook} from './companion-actions.mjs';

// Catalogue cues are authored by name so reordering a group cannot change its mix.
const gaze=new Set((
 '慢眨眼 偷偷睁眼 听远处 歪头发呆 眯眼回望 探路回望 停步张望 '+
 '探角 贴角犹豫 回头绕角 转身眨眼 '+
 '向左偷看 向右偷看 追视左移 追视右移 惊讶瞪眼 眯眼辨认 眼神绕圈 '+
 '抿眼微笑 被摸眨眼 仰脸回应 舒服打盹 落脚眨眼 低头检查 贴面听声 '+
 '回望时钟 醒眼巡视 抬头选路 闻声回头 偷看面板 带笑归位 对准卡片'
).split(' '));
const rhythm=new Set((
 '浅呼吸 睡意点头 双拍呼吸 小幅摇摆 醒来抖抖 '+
 '右脚借力 左脚借力 双步追赶 小跑两拍 轻踏刹车 蹭边前进 '+
 '短暂停靠 两次试探 抱角回弹 缓缓出弯 '+
 '远近对焦 连续扫视 点头回应 迟疑回望 '+
 '轻拍弹起 连蹭两下 躲一下再看 回蹭指尖 轻轻道别 '+
 '脚尖点岸 试试黏度 抖去惯性 稳住双脚 舒展停驻 '+
 '试迈半步 一跃出发 放松起步 双拍热身 轻快起跑 '+
 '最后一跳 小步归位 点头交班 平稳铺开'
).split(' '));
const handed=new Map([
 ['倚左歇息',-1],['倚右歇息',1],['探出左肩',-1],['探出右肩',1],
 ['左肩着陆',-1],['右肩着陆',1]
]);
export function mainCue(action){if(gaze.has(action.name))return 'gaze';if(rhythm.has(action.name))return 'rhythm';return 'shape';}
export function horizontalSide(angle,travel=false){
 if(!Number.isFinite(angle))return 0;
 const radians=angle*Math.PI/180;
 const x=travel?Math.cos(radians):Math.sin(radians);
 return Math.abs(x)<.25?0:Math.sign(x);
}
function canComplete(cards,tail){
 const counts={};
 for(const a of cards){const tag=mainCue(a);counts[tag]=(counts[tag]||0)+1;}
 for(const [tag,n] of Object.entries(counts)){
  const run=tail.at(-1)===tag?(tail.at(-2)===tag?2:1):0;
  if(n>2*(1+cards.length-n)-run)return false;
 }
 return true;
}
function shuffled(list,random){
 const result=[...list];
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(random()*(i+1));
  [result[i],result[j]]=[result[j],result[i]];
 }
 return result;
}
export function createActionDirector(random=Math.random,startedAt=0){
 const bags=new Map();
 let lastAttention=startedAt,untilLook=2+Math.floor(random()*2);
 const touchByName=new Map(actionBook.touch.map(a=>[a.name,a]));
 const neutralStroke=['抿眼微笑','被摸眨眼','仰脸回应'];
 const quickTouch=['轻拍弹起','挠痒缩身','被摸眨眼','躲一下再看','害羞偏头'];
 const normalStroke=actionBook.touch.filter(a=>!quickTouch.includes(a.name)&&!['左蹭手心','右蹭手心'].includes(a.name));
 function pick(group,side){
  let bag=bags.get(group);
  if(!bag){bag={cards:[],tail:[],first:true,firstCues:new Set(),lastName:null};bags.set(group,bag);}
  if(!bag.cards.length)bag.cards=shuffled(actionBook[group],random);
  const allowed=a=>side===undefined||!handed.has(a.name)||handed.get(a.name)===side;
  // Hold incompatible shoulders for a later approach. When only those remain,
  // a neutral filler lets the current docking gesture complete safely.
  const available=bag.cards.filter(allowed);
  const fromBag=available.length>0;
  const pool=fromBag?available:shuffled(actionBook[group].filter(a=>!handed.has(a.name)),random);
  const noTriple=pool.filter(a=>bag.tail[0]!==mainCue(a)||bag.tail[1]!==mainCue(a));
  const possible=(fromBag?noTriple.filter(a=>canComplete(
   bag.cards.filter(other=>other!==a),[...bag.tail,mainCue(a)].slice(-2))):noTriple);
  const candidates=possible.length?possible:(noTriple.length?noTriple:pool);
  const fresh=candidates.filter(a=>a.name!==bag.lastName);
  const choices=fresh.length?fresh:candidates;
  const action=(bag.first&&choices.find(a=>!bag.firstCues.has(mainCue(a))))||choices[0];
  const cue=mainCue(action);
  if(fromBag)bag.cards.splice(bag.cards.indexOf(action),1);
  bag.lastName=action.name;bag.tail=[...bag.tail,cue].slice(-2);
  if(bag.first){bag.firstCues.add(cue);if(!bag.cards.length)bag.first=false;}
  return action;
 }
 return {
  pick,
  tap(){return touchByName.get(quickTouch[Math.floor(random()*quickTouch.length)]);},
  stroke(tangent){
   const side=Math.abs(tangent)>=.35?Math.sign(tangent):0;
   if(!side)return normalStroke[Math.floor(random()*normalStroke.length)];
   if(random()<.8)return touchByName.get(side<0?'左蹭手心':'右蹭手心');
   return touchByName.get(neutralStroke[Math.floor(random()*neutralStroke.length)]);
  },
  attention(now){lastAttention=now;},
  pause(now){
   const unattended=Math.max(0,Math.min(1,(now-lastAttention-45000)/255000));
   return (1750+random()*550)*(1+unattended*4);
  },
  ambient(group){
   if(group!=='idle'&&group!=='walk')return group;
   if(--untilLook>0)return group;
   untilLook=2+Math.floor(random()*4);
   return 'look';
  }
 };
}

// This counter also runs in the offline review sheet. It keeps no history or identifiers.
export function createPlaybackAudit(){
 const groups=new Map();
 let active=null,seen=false;
 function interrupt(){if(active)active.interrupted++;active=null;seen=false;}
 return {
  start(group){interrupt();if(!groups.has(group))groups.set(group,{started:0,primary:0,interrupted:0,finished:0});
   active=groups.get(group);active.started++;seen=false;},
  primary(){if(active&&!seen){active.primary++;seen=true;}},
  finish(){if(active&&seen)active.finished++;active=null;seen=false;},
  interrupt,
  snapshot(){return Object.fromEntries([...groups].map(([g,c])=>[g,{...c}]));}
 };
}
