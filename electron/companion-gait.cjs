'use strict';
const ease=t=>t*t*(3-2*t);
function chooseDirection(random){return random()<.5?-1:1;}
// Random decisions are made only with both feet planted.
function createGait(random=Math.random){
 let sign=chooseDirection(random),duration,travel,elapsed=0,prior=0,rest=0,turn=0;
 function step(){duration=1450+random()*650;travel=7+random()*4;elapsed=prior=0;}
 function start(next){
  if(next!==sign)turn=240;
  sign=next;
  step();
 }
 step();
 function advance(dt){
  if(rest>0){
   rest=Math.max(0,rest-dt);
   if(!rest)start(chooseDirection(random));
   return {delta:0,stretch:0,rest:true,direction:sign,load:0};
  }
  if(turn>0){
   const used=Math.min(dt,turn);
   turn-=used;dt-=used;
   if(!dt){
    const phase=(240-turn)/240;
    // Unload the old leading end, then settle weight onto the new leader.
    const load=-sign*Math.sin(phase*2*Math.PI)*1.65;
    return {delta:0,stretch:0,rest:false,direction:sign,load};
   }
  }
  elapsed=Math.min(duration,elapsed+dt);
  const t=elapsed/duration;
  const lead=ease(Math.min(1,t/.48));
  const tail=ease(Math.min(1,Math.max(0,(t-.52)/.48)));
  const midpoint=travel*(lead+tail)/2;
  const result={delta:sign*(midpoint-prior),stretch:travel*(lead-tail)/2,rest:false,direction:sign,load:0};
  prior=midpoint;
  if(t===1){
   if(random()<.28)rest=1800+random()*4200;
   else start(random()<.12?-sign:sign);
  }
  return result;
 }
 advance.direction=()=>sign;
 advance.face=next=>{rest=0;start(next);};
 return advance;
}
// The last 460 ms of each breath are still, with zero speed at both joins.
function breathAt(seconds){
 const period=4,t=((seconds%period)+period)%period;
 if(t<1.38)return -1+2*ease(t/1.38);
 if(t<3.54)return 1-2*ease((t-1.38)/2.16);
 return -1;
}
function createBodyMotion(){
 let belly=0,speed=0,eyes=0,eyeSpeed=0,time=0;
 return function sample(dt,delta,stretch,breathWeight=1){
  const seconds=Math.max(0,Math.min(dt,100))/1000;
  const drive=seconds?Math.max(-1,Math.min(1,delta/seconds/14)):0;
  const steps=Math.max(1,Math.ceil(seconds/.012)),h=seconds/steps;
  for(let i=0;i<steps;i++){
   speed+=((-drive*4.2-belly)*68-speed*9)*h;belly+=speed*h;
   eyeSpeed+=((belly-eyes)*52-eyeSpeed*8.2)*h;eyes+=eyeSpeed*h;
  }
  time+=seconds;
  const breath=breathAt(time)*breathWeight;
  return {belly:belly+.62*breath,eyes:eyes+.38*breath,lift:1.6*breath-.33*stretch,breath};
 };
}
module.exports={createGait,chooseDirection,createBodyMotion,breathAt};
