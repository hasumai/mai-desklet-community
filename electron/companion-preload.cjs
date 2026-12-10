const {contextBridge,ipcRenderer}=require('electron');
let currentHandoff=0,frame=0,inFlight=false,until=0;
function present(now){
 frame=0;
 if(document.hidden||now>=until)return;
 if(!inFlight){
  inFlight=true;
  ipcRenderer.invoke('pet:presentation-frame',currentHandoff).catch(()=>{}).finally(()=>{inFlight=false;});
 }
 frame=requestAnimationFrame(present);
}
function updatePresentation(kind){
 if(kind==='carry'||kind==='landing'){
  until=performance.now()+160;
  if(!frame&&!document.hidden)frame=requestAnimationFrame(present);
 }else if(kind==='dock'||kind==='depart'||kind==='cancel-input'){
  until=0;cancelAnimationFrame(frame);frame=0;
 }
}
contextBridge.exposeInMainWorld('companion',{
 onDuet:fn=>ipcRenderer.on('pet:duet-pose',(_,data)=>fn(data)),
 onPose(fn){
  ipcRenderer.on('pet:pose',(_,pose)=>{
   if(pose.kind==='depart')currentHandoff=pose.handoff;
   updatePresentation(pose.kind==='visibility'&&pose.covered?'cancel-input':pose.kind);
   fn(pose);
  });
 },
 command:(kind,value)=>ipcRenderer.send('pet:command',kind,value,currentHandoff)
});
