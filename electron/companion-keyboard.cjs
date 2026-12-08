'use strict';
const edges=['top','right','bottom','left'];
function edgePosition(area,distance){
 const {width:w,height:h}=area,total=2*(w+h);
 const d=((distance%total)+total)%total;
 if(d<w)return {edge:'top',fraction:d/w};
 if(d<w+h)return {edge:'right',fraction:(d-w)/h};
 if(d<2*w+h)return {edge:'bottom',fraction:1-(d-w-h)/w};
 return {edge:'left',fraction:1-(d-2*w-h)/h};
}
function moveOnEdge(area,size,distance,action){
 const match=/^(nudge|edge)-(left|right|up|down)$/.exec(action);
 if(!match)return distance;
 const current=edgePosition(area,distance),dir=match[2],jump=match[1]==='edge';
 const edge=jump?({up:'top',down:'bottom',left:'left',right:'right'}[dir]):current.edge;
 const horizontal=edge==='top'||edge==='bottom',length=horizontal?area.width:area.height;
 if(!jump&&horizontal!==(dir==='left'||dir==='right'))return distance;
 const margin=Math.min(size/2,length/2);
 const step=jump?0:dir==='left'||dir==='up'?-8:8;
 const at=Math.max(margin,Math.min(length-margin,current.fraction*length+step));
 const {width:w,height:h}=area;
 return [at,w+at,2*w+h-at,2*(w+h)-at][edges.indexOf(edge)];
}
module.exports={edgePosition,moveOnEdge};
