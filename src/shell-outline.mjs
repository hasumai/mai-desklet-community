const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const n=v=>Number(v.toFixed(4)), pair=p=>`${n(p.x)} ${n(p.y)}`;
export function shellGeometry(width,height,radius=24,horn=26,edge='top'){
 const side=edge==='left'||edge==='right';
 const w=Math.max(1,side?height:width),h=Math.max(1,side?width:height);
 const rotation={top:0,right:Math.PI/2,bottom:Math.PI,left:-Math.PI/2}[edge]||0;
 function orient(x,y){
  if(edge==='right')return [width-y,x];
  if(edge==='bottom')return [width-x,height-y];
  if(edge==='left')return [y,height-x];
  return [x,y];
 }
 const r=clamp(radius,.1,Math.min(w/2,h/2));horn=Math.min(horn,h-r);
 const segments=[];let length=0;
 function add(segment){segment.start=length;length+=segment.length;segments.push(segment);}
 function line(x,y,ex,ey,region){[x,y]=orient(x,y);[ex,ey]=orient(ex,ey);const dx=ex-x,dy=ey-y,len=Math.hypot(dx,dy);if(!len)return;add({length:len,region,at:u=>({x:x+dx*u,y:y+dy*u,nx:dy/len,ny:-dx/len}),project:(px,py)=>clamp(((px-x)*dx+(py-y)*dy)/(len*len),0,1),command:` L ${n(ex)} ${n(ey)}`});}
 function arc(cx,cy,r,a,delta,region){[cx,cy]=orient(cx,cy);a+=rotation;const sign=Math.sign(delta),len=r*Math.abs(delta),at=u=>{const t=a+delta*u;return {x:cx+r*Math.cos(t),y:cy+r*Math.sin(t),nx:sign*Math.cos(t),ny:sign*Math.sin(t)};};add({length:len,region,at,project:(x,y)=>{const angle=((Math.atan2(y-cy,x-cx)-a)*sign%TAU+TAU)%TAU;if(angle<=Math.abs(delta))return angle/Math.abs(delta);const p=at(0),q=at(1);return Math.hypot(x-p.x,y-p.y)<Math.hypot(x-q.x,y-q.y)?0:1;},command:` A ${n(r)} ${n(r)} 0 0 ${sign>0?1:0} ${pair(at(1))}`});}
 line(-horn,0,w+horn,0,'workspace');arc(w+horn,horn,horn,-Math.PI/2,-Math.PI/2,'right');
 line(w,horn,w,h-r,'right');arc(w-r,h-r,r,0,Math.PI/2,'corner');line(w-r,h,r,h,'workspace');arc(r,h-r,r,Math.PI/2,Math.PI/2,'corner');line(0,h-r,0,horn,'left');arc(-horn,horn,horn,0,-Math.PI/2,'left');
 function at(s){s=((s%length)+length)%length;const seg=segments.find(g=>s<=g.start+g.length)||segments.at(-1),u=(s-seg.start)/seg.length;
  // The top attachment has opposing normals. Pin it, then ease the deformation
  // into the concave horns instead of displacing across that cusp.
  const gain=seg===segments[0]?0:seg===segments[1]?Math.sin(u*Math.PI/2)**2:seg===segments.at(-1)?Math.cos(u*Math.PI/2)**2:1;
  return {...seg.at(u),region:seg.region,gain};}
 function closest(x,y){let best;for(const seg of segments){const u=seg.project(x,y),p=seg.at(u),distance=Math.hypot(x-p.x,y-p.y);if(!best||distance<best.distance){let region=seg.region;if(region==='corner'||edge!=='top')region=Math.abs(p.nx)>Math.abs(p.ny)?(p.nx>0?'right':'left'):'workspace';best={...p,distance,region,s:seg.start+u*seg.length};}}return best;}
 const start=orient(-horn,0);
 const base=`M ${n(start[0])} ${n(start[1])}`+segments.map(s=>s.command).join('')+' Z';
 return {width:Math.max(1,width),height:Math.max(1,height),length,segments,at,closest,base};
}
export function contourDelta(a,b,length){return ((b-a+length/2)%length+length)%length-length/2;}
export function displacedPoint(g,s,center,depth,reach=82){const p=g.at(s),t=contourDelta(center,s,g.length)/reach,amount=Math.abs(t)>=1?0:depth*p.gain*Math.cos(Math.PI*t/2)**4;return {x:p.x+p.nx*amount,y:p.y+p.ny*amount};}
export function shellPath(g,center=0,depth=0,reach=82){
 if(!depth)return g.base;
 const point=s=>displacedPoint(g,s,center,depth,reach);
 // Shared derivatives on both sides of a join keep the deformed straight and arc tangent-continuous.
 const derivative=(s,seg)=>{const topEnd=g.segments[0].length;
  // At the two top cusps each segment keeps its own tangent. Averaging opposite
  // tangents or displaced normals here creates long cubic control handles.
  if(Math.abs(s)<.00001||Math.abs(s-g.length)<.00001||Math.abs(s-topEnd)<.00001){const u=s===seg.start?0:1,e=.0001,a=seg.at(u?1-e:0),b=seg.at(u?1:e);return {x:(b.x-a.x)/(e*seg.length),y:(b.y-a.y)/(e*seg.length)};}
  const a=point(s-.02),b=point(s+.02);return {x:(b.x-a.x)/.04,y:(b.y-a.y)/.04};};
 let path='M '+pair(point(0));
 for(const seg of g.segments){const start=seg.start,end=start+seg.length;
  const centers=[center-g.length,center,center+g.length];
  if(seg===g.segments[0]||!centers.some(c=>c+reach>start&&c-reach<end)){path+=seg.command;continue;}
  const samples=[start,end];for(const c of centers)if(c+reach>start&&c-reach<end){const lo=Math.max(start,c-reach),hi=Math.min(end,c+reach),count=Math.ceil((hi-lo)/6);for(let i=0;i<=count;i++)samples.push(lo+(hi-lo)*i/count);if(c>start&&c<end)samples.push(c);}
  const sorted=[...new Set(samples)].sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>.00001);
  for(let i=1;i<sorted.length;i++){const a=sorted[i-1],b=sorted[i],step=(b-a)/3,p=point(a),q=point(b),u=derivative(a,seg),v=derivative(b,seg);path+=' C '+pair({x:p.x+u.x*step,y:p.y+u.y*step})+' '+pair({x:q.x-v.x*step,y:q.y-v.y*step})+' '+pair(q);}
 }
 return path+' Z';
}
