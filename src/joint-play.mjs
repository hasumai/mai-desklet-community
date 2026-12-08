import { uiText } from './locale.mjs';
export const actions=Object.freeze({
 hello:{label:uiText('打招呼'),pose:'hello'},knock:{label:uiText('敲敲岛'),pose:'knock'},stretch:{label:uiText('一起伸懒腰'),pose:'stretch'},breathe:{label:uiText('同步呼吸'),pose:'breathe'},
 left:{label:uiText('看左边'),pose:'left'},right:{label:uiText('看右边'),pose:'right'},quiet:{label:uiText('安静陪伴'),pose:'quiet'},wake:{label:uiText('结束陪伴'),pose:'hello'},blink:{label:uiText('一起眨眼'),pose:'blink'}
});
export function createDuet({emit,credit,schedule=setTimeout,unschedule=clearTimeout}){
 let timers=[],generation=0,quiet=false,active=false,current=null,saved=null;
 function cancel(){
  generation++;for(const id of timers)unschedule(id);timers=[];
  if(active){active=false;emit({phase:'clear',quiet});}
 }
 function start(key,first='island',resume=null){
  saved=null;
  if(key==='cancel'){cancel();return true;}
  if(!Object.hasOwn(actions,key)||!['island','pet'].includes(first))return false;
  cancel();active=true;
  if(key==='quiet'||key==='wake')quiet=key==='quiet';
  const epoch=generation,beat=key==='breathe'?720:key==='stretch'?570:360,second=first==='pet'?'island':'pet';
  const play=(actor,phase)=>{current={key,first,phase};emit({actor,phase,key,pose:actions[key].pose,quiet,beat});};
  const after=(ms,fn)=>timers.push(schedule(()=>{if(active&&generation===epoch)fn();},ms));
  if(resume==='reply'){current={key,first,phase:'reply'};}
  else if(resume==='call')play(second,'reply');
  else{play(first,'call');after(beat,()=>play(second,'reply'));}
  after((resume?beat:beat*2)+180,()=>{cancel();if(!['quiet','wake'].includes(key))credit();});
  return true;
 }
 return {start,cancel,pause(){if(active){saved=current;cancel();}return !!saved;},resume(){if(!saved)return false;const {key,first,phase}=saved;return start(key,first,phase);},get paused(){return !!saved;},get quiet(){return quiet;},get active(){return active;}};
}

