// Poses share one planted contact point. Values are skew, width, height, gaze X/Y and eye height.
const poses = {
 n:[0,1,1,0,0,1], b:[0,1,1,0,0,.12], d:[0,.93,1.15,0,2,.92], s:[0,1.12,.82,0,-1,.62],
 l:[-9,1,1,-2,0,.95], r:[9,1,1,2,0,.95], u:[0,.98,.96,0,-3,1.15], v:[0,1,1.06,0,3,1.1],
 a:[-4,1.05,.94,-4,-1,1.1], z:[4,1.05,.94,4,-1,1.1], h:[0,1.05,.94,0,1,.34],
 p:[0,.91,1.12,0,-1,1.25], k:[-6,1.08,.85,-1,0,.4], j:[6,1.08,.85,1,0,.4],
 t:[-3,.95,1.08,-2,2,.76], f:[3,.95,1.08,2,2,.76], w:[0,1,.98,-1,0,.48]
};
// Each score is a sequence of silhouettes and eye poses, with neutral endpoints.
const scores={
 idle:`浅呼吸:ds 慢眨眼:bnb 探头打盹:vdh 左侧伸懒腰:ltd 右侧伸懒腰:rfd 偷偷睁眼:hup 缩成小团:shs 睡意点头:uvh
双拍呼吸:dsds 歪头发呆:lau 小幅摇摆:lrh 打个哈欠:pdhs 听远处:ual 藏起下巴:svs 眯眼回望:wza 醒来抖抖:bsrl`,
 walk:`软步前探:zfd 左脚借力:lsk 右脚借力:rsj 贴边滑步:szr 慢爬拖尾:dstf 双步追赶:kfjf 踩住再弹:sdp 侧身挪步:lar
探路回望:zar 小跑两拍:srsr 轻踏刹车:rsb 蹭边前进:ltjr 停步张望:svaz 伸颈赶路:prf 抬身越缝:spds 滑步收尾:fdhs`,
 corner:`探角:auv 收肩过角:skf 翻腕换边:lpr 压低转身:svr 越角探底:pdf 贴角犹豫:azb 回头绕角:ral 摇尾入弯:lrj
短暂停靠:shb 两次试探:auzu 转身眨眼:rbk 扭腰换面:ktj 抱角回弹:slds 贴边翻身:dfku 探出半身:ptz 缓缓出弯:fjrh`,
 look:`向左偷看:bal 向右偷看:bzr 仰头找人:upb 低头打量:vdp 追视左移:zal 追视右移:azr 探近再退:pdn 远近对焦:uvp
迟疑回望:zwl 惊讶瞪眼:bpu 连续扫视:azaz 歪头确认:law 点头回应:uvuh 单侧探头:ltu 眼神绕圈:uzva 眯眼辨认:hpz`,
 touch:`左蹭手心:lkh 右蹭手心:rjh 抿眼微笑:bhw 挠痒缩身:ksj 轻拍弹起:spd 连蹭两下:kjkj 躲一下再看:kbz 靠过来:rfh
被摸眨眼:whb 抱住指尖:ksdh 仰脸回应:uph 害羞偏头:jwa 探回手边:atz 回蹭指尖:flh 舒服打盹:hvd 轻轻道别:wrw`,
 dock:`脚尖点岸:vsu 摊开贴稳:dsb 试试黏度:sdv 轻压落地:psh 倚左歇息:klh 倚右歇息:jrh 缓慢坐下:vsh 翘头站稳:sup
收回尾巴:ftk 抖去惯性:rls 稳住双脚:ksjs 落脚眨眼:dsw 低头检查:svb 往后靠靠:rup 贴面听声:lbh 舒展停驻:dph`,
 depart:`伸头出门:upz 蓄力启程:spr 回望时钟:alw 试迈半步:fjs 一跃出发:spdfr 蹬地侧滑:ksrf 放松起步:hdf 醒眼巡视:buz
探出左肩:kal 探出右肩:jzr 压扁钻出:sdsu 抬头选路:uaz 双拍热身:spsp 伸腰离岸:tdr 摇身出岛:ljrf 轻快起跑:jszf`,
 return:`闻声回头:zub 回身靠岸:rks 收拢轮廓:dsh 俯身入岛:vsk 带笑归位:whds 对准卡片:azu 平稳铺开:dsnh 偷看面板:abw
最后一跳:psdh 挥手回岛:lrwh 贴角融入:ksdu 小步归位:fjks 点头交班:uvbh 拉长合拢:pdsb 左肩着陆:tlsh 右肩着陆:frsh`
};
// Each return has a single silhouette held long enough for the 230 ms handoff.
// name -> [lean, width, height, gaze x, gaze y, eye height, shoulder, tail]
const returnPeaks={
 '闻声回头':[5,.98,1.04,4,-1,1.25,0,0],
 '回身靠岸':[-8,1.07,.90,-2,1,.82,0,0],
 '收拢轮廓':[0,.87,1.04,0,0,.64,0,0],
 '俯身入岛':[2,1.08,.82,0,3,.74,0,0],
 '带笑归位':[0,1.04,.94,0,-1,.32,0,0],
 '对准卡片':[-2,.96,1.02,4,-2,1.05,0,0],
 '平稳铺开':[0,1.12,.85,0,1,.82,0,0],
 '偷看面板':[-4,.99,.97,-3,-2,.54,0,0],
 '最后一跳':[0,.92,1.18,0,-3,1.08,0,0],
 '挥手回岛':[1,1,.99,1,-1,.65,5.2,0],
 '贴角融入':[-6,1.06,.87,-2,2,.68,0,0],
 '小步归位':[4,.97,1.06,2,1,.94,0,0],
 '点头交班':[0,1.01,.92,0,3,.50,0,0],
 '拉长合拢':[0,.89,1.14,0,1,.90,0,0],
 '左肩着陆':[-5,1.04,.94,-1,2,.84,-3.8,0],
 '右肩着陆':[5,1.04,.94,1,2,.84,3.8,0]
};
const easing={
 soft:'cubic-bezier(.333333,0,.666667,1)',
 launch:'cubic-bezier(.333333,0,.666667,.333333)',
 brake:'cubic-bezier(.333333,.666667,.666667,1)',
 through:'linear'
};
const neutral=poses.n;
const form=(key,shoulder=0,tail=0)=>[...poses[key],shoulder,tail];
const beat2=(first,strength)=>first.map((v,i)=>(neutral[i]??0)+(v-(neutral[i]??0))*strength);
const breathNames=new Set(['浅呼吸','双拍呼吸','打个哈欠']);
// Each record supplies the actual exposure of its readable gesture, including holds.
const accents={
 '摊开贴稳':{frames:[neutral,[0,1.05,.91,0,1,.98],[0,1.13,.79,0,1,.98],[0,1.13,.79,0,1,.98],neutral],offsets:[0,.21,.42,.74,1],peak:2},
 '落脚眨眼':{frames:[neutral,[1,1.02,.96,0,2,1],[1,1.02,.96,0,1,.12],[0,1,1,0,0,1],neutral],offsets:[0,.30,.59,.74,1],peak:2},
 '抿眼微笑':{frames:[neutral,[0,1.03,.98,0,-1,.67],[0,1.065,.96,0,-1,.31],[0,1.065,.96,0,-1,.31],neutral],offsets:[0,.19,.40,.73,1],peak:2},
 '被摸眨眼':{frames:[neutral,[2,.99,1.04,1,-1,1.13],[2,.99,1.04,1,-1,.09],[1,1,1.01,1,0,1.09],neutral],offsets:[0,.19,.36,.53,1],peak:2},
 '轻压落地':{frames:[neutral,[0,.96,1.08,0,1,1],[-1,1.075,.86,0,2,.82],[0,.995,1.025,0,1,.95],neutral],offsets:[0,.17,.39,.68,1],peak:2},
 '浅呼吸':{frames:[neutral,[0,.976,1.075,0,.4,.86],[0,.976,1.075,0,.4,.86],neutral],offsets:[0,.48,.60,1],peak:1},
 '软步前探':{frames:[neutral,[0,1,.98,1,0,.94,4.4,0],form('f',1.4),neutral],offsets:[0,.26,.69,1],peak:1},
 '探角':{frames:[neutral,form('a',-3),[-3,1.03,.87,-1,2,.80,-2.8,2.8],form('v'),neutral],offsets:[0,.18,.50,.78,1],peak:2},
 '向左偷看':{frames:[neutral,[0,1,1,-4,0,1],[-5,1,.98,-4,0,.94],neutral],offsets:[0,.17,.65,1],peak:2},
 '左蹭手心':{frames:[neutral,[-4,1.04,.97,-2,0,.75],[-7,1.10,.90,-1,0,.28,-2,0],neutral],offsets:[0,.23,.57,1],peak:2},
 '脚尖点岸':{frames:[neutral,[0,.96,1.04,0,2,1.06],[0,1.10,.80,0,1,.63],form('u'),neutral],offsets:[0,.12,.37,.74,1],peak:2},
 '伸头出门':{frames:[neutral,form('s'),[1,.91,1.17,0,-3,1.18,2.5,0],form('z'),neutral],offsets:[0,.32,.52,.74,1],peak:2},
 '打个哈欠':{frames:[neutral,[0,.92,1.17,0,-1,.40],[0,.92,1.17,0,-1,.40],neutral],offsets:[0,.56,.76,1],peak:1},
 '轻拍弹起':{frames:[neutral,form('s'),form('p'),neutral],offsets:[0,.13,.38,1],peak:1},
 '连续扫视':{frames:[neutral,[0,1,1,-4,0,1],neutral,[0,1,1,4,0,1],[0,1,1,4,0,1],neutral],offsets:[0,.20,.38,.56,.72,1],curves:['soft','launch','brake','through','soft'],peak:3},
 '摇尾入弯':{frames:[neutral,[0,1,1,0,0,.94,0,-4.8],[0,1,1,0,1,.94,0,3.8],neutral],offsets:[0,.28,.67,1],peak:1},
 '慢爬拖尾':{frames:[neutral,form('d',0,-2),form('t',0,-4.2),form('f',0,1.5),neutral],offsets:[0,.20,.49,.76,1],peak:2},
 '收回尾巴':{frames:[neutral,form('f',0,4.4),form('t',0,2.4),neutral],offsets:[0,.25,.53,1],peak:1}
};
for(const [name,key] of [['双拍呼吸','d'],['双步追赶','k'],['小跑两拍','r'],['连蹭两下','j'],['双拍热身','p']]){
 const first=form(key);
 accents[name]={frames:[neutral,first,neutral,neutral,beat2(first,.62),neutral],
  offsets:[0,.18,.34,.48,.64,1],peak:1};
}
const groupBeats={
 idle:[.37,.71],walk:[.22,.64],corner:[.18,.68],look:[.20,.74],
 touch:[.15,.59],dock:[.18,.61],depart:[.30,.72]
};
function buildAction(group,name,sequence){
 let design=accents[name];
 if(group==='return'){
  const peak=returnPeaks[name];
  design={frames:[neutral,peak,peak,neutral],offsets:[0,.30,.72,1],peak:1};
 }
 if(!design){
  const frames=[neutral,...Array.from(sequence,key=>poses[key]),neutral];
  const [arrive,leave]=groupBeats[group];
  const offsets=frames.map((_,i)=>i===0?0:i===frames.length-1?1:arrive+(leave-arrive)*(i-1)/(sequence.length-1));
  design={frames,offsets,peak:1+Math.floor((sequence.length-1)/2)};
 }
 const curves=design.frames.map((_,i)=>design.curves?.[i]??'soft');
 return {group,name,breath:breathNames.has(name),peak:design.peak,
  poses:design.frames.map(p=>p.slice(0,6)),local:design.frames.map(p=>[p[6]??0,p[7]??0]),
  offsets:design.offsets,curves,easings:curves.map(curve=>easing[curve])};
}
export const actionBook=Object.fromEntries(Object.entries(scores).map(([group,text])=>[group,text.trim().split(/\s+/).map((token,index)=>{
 const [name,sequence]=token.split(':');
 return {...buildAction(group,name,sequence),id:group+'-'+String(index+1).padStart(2,'0')};
})]));
export function makeDeck(group,random=Math.random,previousName){
 const deck=[...actionBook[group]];
 for(let i=deck.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
 if(deck.at(-1)?.name===previousName)[deck[0],deck[deck.length-1]]=[deck.at(-1),deck[0]];
 return deck;
}
const namedActions=new Map(Object.values(actionBook).flat().map(action=>[action.name,action]));
export function findAction(name){return namedActions.get(name);}

// Joining two walking scores uses the same planted mid-stride silhouette at
// either end. Every other entrance and every departure from walking settles.
const strideLink=[2,.996,1.018,.9,.2,.96],strideLocal=[1.7,0];
function lingerAtPeak(action){
 const peak=action.peak,hold=.16;
 const repeat=frames=>[...frames.slice(0,peak+1),frames[peak],...frames.slice(peak+1)];
 const offsets=action.offsets.map((t,i)=>t*(1-hold)+(i>peak?hold:0));
 offsets.splice(peak+1,0,offsets[peak]+hold);
 const curves=[...action.curves];curves.splice(peak,0,'through');
 return {...action,poses:repeat(action.poses),local:repeat(action.local),offsets,curves,easings:curves.map(c=>easing[c])};
}
export function playScore(action,{chainIn=false,chainOut=false,direction=1,watch}={}){
 if(action.group==='look'&&watch==='resting')action=lingerAtPeak(action);
 const walk=action.group==='walk';
 if(!(walk&&(chainIn||chainOut))&&direction!==-1)return action;
 const poses=action.poses.map(p=>[...p]),local=action.local.map(p=>[...p]);
 if(walk&&chainIn){poses[0]=strideLink;local[0]=strideLocal;}
 if(walk&&chainOut){poses[poses.length-1]=strideLink;local[local.length-1]=strideLocal;}
 if(direction===-1){
  for(let i=0;i<poses.length;i++){
   const [lean,width,height,x,y,lid]=poses[i];
   poses[i]=[-lean,width,height,-x,y,lid];
   local[i]=[-local[i][0],-local[i][1]];
  }
 }
 return {...action,poses,local};
}
function segmentAt(action,progress){
 const position=Math.max(0,Math.min(1,progress)),stops=action.offsets;
 let i=0;
 while(i<stops.length-2 && position>stops[i+1])i++;
 const t=(position-stops[i])/(stops[i+1]-stops[i]);
 let k=t;
 switch(action.curves[i]){
  case 'soft':k=t*t*(3-2*t);break;
  case 'launch':k=t*t;break;
  case 'brake':k=t*(2-t);break;
 }
 return {i,k};
}
const lerp=(frames,i,k,axis)=>frames[i][axis]+(frames[i+1][axis]-frames[i][axis])*k;
export function bodyPoseAt(action,progress){
 const {i,k}=segmentAt(action,progress),value=axis=>lerp(action.poses,i,k,axis);
 return {lean:value(0)*.58,width:value(1),height:value(2),
  shoulder:lerp(action.local,i,k,0),tail:lerp(action.local,i,k,1)};
}
export function facePoseAt(action,progress){
 const {i,k}=segmentAt(action,progress),value=axis=>lerp(action.poses,i,k,axis);
 return {x:value(3),y:value(4),height:value(5)};
}
