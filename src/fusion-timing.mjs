// Epoch-relative monotonic time can be compared across Electron processes.
export function fusionDuration(away,speed){
 const v=Number.isFinite(speed)?Math.max(0,Math.min(1,speed)):.45;
 return away?745:Math.round(780-185*v);
}

export function fusionPhaseAt(timing,now){
 if(now<=timing.startsAt)return timing.initial;
 const t=Math.min(1,(now-timing.startsAt)/Math.max(1,timing.endsAt-timing.startsAt));
 return timing.initial+(1-timing.initial)*t;
}

export function fusionTiming(now,away,speed,sourceHz,targetHz,previous){
 const rate=hz=>Number.isFinite(hz)&&hz>=24&&hz<=500?hz:60;
 const step=1000/Math.min(rate(sourceHz??targetHz),rate(targetHz));
 const startsAt=Math.ceil(now/step)*step;
 const initial=previous&&previous.away!==away?1-fusionPhaseAt(previous,now):0;
 const frames=Math.max(1,Math.ceil(fusionDuration(away,speed)*(1-initial)/step));
 return {away,initial,startsAt,endsAt:startsAt+frames*step};
}
