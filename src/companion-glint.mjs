// Three rays intersect the current cheek. A straight contact patch gets a
// shorter highlight. All control points are inset towards the face.
export function cheekGlint(points,face,angle){
 const turn=angle*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn);
 const ray=(x,y)=>{
  const dx=x*c-y*s,dy=x*s+y*c;
  let nearest=Infinity;
  for(let j=points.length-1,i=0;i<points.length;j=i++){
   const a=points[j],b=points[i],ex=b[0]-a[0],ey=b[1]-a[1];
   const cross=dx*ey-dy*ex;
   if(Math.abs(cross)<.00001)continue;
   const px=a[0]-face[0],py=a[1]-face[1];
   const along=(px*ey-py*ex)/cross,segment=(px*dy-py*dx)/cross;
   if(along>0&&segment>=0&&segment<=1)nearest=Math.min(nearest,along);
  }
  if(!Number.isFinite(nearest))return null;
  const inset=Math.max(0,nearest-Math.min(3.3,nearest*.4));
  return [face[0]+dx*inset,face[1]+dy*inset];
 };
 // Unit directions span the upper part of the free left cheek.
 const a=ray(-1,0),m=ray(-.984808,-.173648),b=ray(-.939693,-.342020);
 if(!a||!m||!b)return '';
 const dx=b[0]-a[0],dy=b[1]-a[1];
 const bow=Math.abs(dx*(m[1]-a[1])-dy*(m[0]-a[0]))/Math.max(.001,Math.hypot(dx,dy));
 const span=.45+.55*Math.min(1,bow/.26);
 const fmt=p=>p.map(v=>v.toFixed(2)).join(' ');
 const trim=p=>p.map((v,i)=>m[i]+span*(v-m[i]));
 return 'M'+fmt(trim(a))+' Q'+fmt(m)+' '+fmt(trim(b));
}
