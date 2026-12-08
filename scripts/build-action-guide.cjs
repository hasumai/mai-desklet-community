'use strict';
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const destination=path.resolve(process.argv[3]||path.join(root,'docs/史莱姆动作手册.html'));
const actions=require(path.join(root,'src/companion-actions.mjs'));
const {routePoint}=require(path.join(root,'electron/companion-route.cjs'));
const {eyePose,eyeAxisCorrection,boundedGaze}=require(path.join(root,'src/companion-eyes.mjs'));
const times={idle:1100,walk:1100,corner:1100,look:1100,touch:480,dock:820,depart:1050,return:230};
const data={},closest=[];
function oldFace(score,t){
  const r=t*(score.poses.length-1),i=Math.min(Math.floor(r),score.poses.length-2),u=r-i,k=u*u*(3-2*u);
  const at=j=>score.poses[i][j]*(1-k)+score.poses[i+1][j]*k;
  return {x:at(3),y:at(4),height:at(5)};
}
for(const [group,items] of Object.entries(actions.actionBook)){
  const signatures=[];
  data[group]=items.map(action=>{
    const score=actions.playScore?actions.playScore(action,{watch:group==='look'?'resting':undefined}):action;
    const duration=times[group],steps=Math.max(20,Math.ceil(duration/14)),render=[],signature=[];
    for(let i=0;i<=steps;i++){
      const progress=i/steps;
      const body=actions.bodyPoseAt(score,progress);
      const face=actions.facePoseAt?actions.facePoseAt(score,progress):oldFace(score,progress);
      const route=routePoint({x:0,y:0,width:900,height:640},44,group==='corner'?900:260,0,{},body);
      const shape=route.shape,round=v=>Math.round(v*1000)/1000;
      const eyes=eyePose(action.name,face.height,progress,duration,{peak:score.offsets?.[score.peak]??.5});
      render.push([shape.path,...shape.face.map(round),round(shape.angle),...boundedGaze(face.x,face.y,3.4,2.75).map(round),round(face.height),shape.glint||'',round(eyeAxisCorrection(shape.angle)),...eyes.left.map(round),...eyes.right.map(round),round(eyes.anchor)]);
      const coords=shape.path.match(/-?[\d.]+/g).map(Number);
      signature.push(...coords,face.x*3,face.y*3,eyes.left[1]*11,eyes.right[1]*11,eyes.anchor*4);
    }
    signatures.push(signature);
    return {id:action.id,name:action.name,duration,peak:score.offsets?.[score.peak]??.5,render};
  });
  // The geometric score only selects candidate pairs. Human votes are tallied separately.
  const pairs=[];
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
    const a=signatures[i],b=signatures[j];
    const distance=Math.sqrt(a.reduce((n,v,k)=>n+(v-b[k])**2,0)/a.length);
    pairs.push({group,i,j,a:items[i].name,b:items[j].name,distance});
  }
  closest.push(...pairs.sort((a,b)=>a.distance-b.distance));
}
const rankings=closest.sort((a,b)=>a.distance-b.distance);
if(process.argv[4])fs.writeFileSync(process.argv[4],JSON.stringify(rankings,null,2));
if(process.argv.includes('--rank-only'))process.exit(0);
const {createPlaybackAudit}=require(path.join(root,'src/companion-director.mjs'));
const template=fs.readFileSync(path.join(__dirname,'action-guide.template.html'),'utf8');
const edges=[250,1100,1700,2600].map(distance=>{
  const {shape}=routePoint({x:0,y:0,width:900,height:640},44,distance);
  return [shape.path,...shape.face,shape.angle,0,0,1,shape.glint,eyeAxisCorrection(shape.angle),1,1,1,1,.5];
});
const cornerApproach=Array.from({length:41},(_,i)=>{
  const sample=routePoint({x:0,y:0,width:900,height:640},44,828+72*i/40);
  const {shape}=sample;
  return [(sample.x-856)*1.45,sample.y*1.45,[shape.path,...shape.face,shape.angle,0,0,1,shape.glint||'',eyeAxisCorrection(shape.angle),1,1,1,1,.5]];
});
const {buildManifest}=require('./action-library-manifest.cjs');
const library=buildManifest(actions);
const player=fs.readFileSync(path.join(__dirname,'action-guide-player.js'),'utf8');
const payload={edges,library,cornerApproach,version:require(path.join(root,'package.json')).version,data,pairs:rankings.map(({group,i,j})=>[group,i,j])};
fs.writeFileSync(destination,template.replace('ACTION_LIBRARY_DIGEST',library.digest).replace('/*MANUAL_PLAYER*/',()=>player).replace('/*ACTION_PAYLOAD*/',()=>JSON.stringify(payload)).replace('/*AUDIT_FACTORY*/',()=>createPlaybackAudit.toString()));
