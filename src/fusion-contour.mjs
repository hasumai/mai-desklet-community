// Cache signed distances to the two real skins once per handoff. The animation
// samples them in logical pixels, independently of monitor density.
export function distanceTable(points){
 const left=Math.floor(Math.min(...points.map(p=>p.x)))-3;
 const top=Math.floor(Math.min(...points.map(p=>p.y)))-3;
 const w=Math.ceil(Math.max(...points.map(p=>p.x)))-left+4;
 const h=Math.ceil(Math.max(...points.map(p=>p.y)))-top+4;
 const table=new Float32Array(w*h);
 let deepest=0;
 for(let row=0;row<h;row++){
  const y=row+top;
  for(let col=0;col<w;col++){
   const x=col+left;let squared=Infinity,inside=false;
   for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[j],b=points[i],dx=b.x-a.x,dy=b.y-a.y;
    if((a.y>y)!==(b.y>y)&&x<a.x+(y-a.y)*dx/dy)inside=!inside;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
    const ex=x-a.x-t*dx,ey=y-a.y-t*dy;
    squared=Math.min(squared,ex*ex+ey*ey);
   }
   const index=row*w+col;
   table[index]=(inside?-1:1)*Math.sqrt(squared);
   if(table[index]<table[deepest])deepest=index;
  }
 }
 function sample(x,y){
  const u=x-left,v=y-top;
  const a=Math.max(0,Math.min(w-2,u)),b=Math.max(0,Math.min(h-2,v));
  const i=Math.floor(a),j=Math.floor(b),k=j*w+i,fx=a-i,fy=b-j;
  const upper=table[k]+fx*(table[k+1]-table[k]);
  const lower=table[k+w]+fx*(table[k+w+1]-table[k+w]);
  return upper+(lower-upper)*fy+Math.abs(u-a)+Math.abs(v-b);
 }
 sample.core={x:left+deepest%w,y:top+Math.floor(deepest/w)};
 return sample;
}

// Trace connected zero contours; all material has one boundary until it
// actually separates. Shared grid-edge IDs keep the saddle watertight.
export function contourSurface(left,right,depth,step=1.25){
 const cols=Math.ceil((right-left)/step)+1,rows=Math.ceil((depth+5)/step)+1;
 const field=new Float32Array(cols*rows),px=new Float32Array(2*field.length),py=new Float32Array(px.length);
 const first=new Int32Array(px.length),second=new Int32Array(px.length);
 const touched=[];
 function link(a,b){
  if(first[a]===-1){first[a]=b;touched.push(a);}else second[a]=b;
  if(first[b]===-1){first[b]=a;touched.push(b);}else second[b]=a;
 }
 return (rowField,materialCenters)=>{
  first.fill(-1);touched.length=0;
  for(let j=0;j<rows;j++){
   const y=j*step-4.75,at=rowField(y);
   for(let i=0;i<cols;i++)field[j*cols+i]=at(left+i*step);
  }
  for(let j=0;j<rows-1;j++)for(let i=0;i<cols-1;i++){
   const k=j*cols+i,a=field[k],b=field[k+1],c=field[k+cols+1],d=field[k+cols];
   const mask=(a<0?1:0)|(b<0?2:0)|(c<0?4:0)|(d<0?8:0);
   if(!mask||mask===15)continue;
   const x=left+i*step,y=j*step-4.75;
   const edges=[];
   function cross(id,u,v){
    px[id]=u;py[id]=v;edges.push(id);
   }
   if((a<0)!==(b<0))cross(2*k,x+step*a/(a-b),y);
   if((b<0)!==(c<0))cross(2*(k+1)+1,x+step,y+step*b/(b-c));
   if((c<0)!==(d<0))cross(2*(k+cols),x+step*d/(d-c),y+step);
   if((d<0)!==(a<0))cross(2*k+1,x,y+step*a/(a-d));
   if(edges.length===4){
    const alternate=(a*c-b*d)>0;
    if(alternate){link(edges[0],edges[1]);link(edges[2],edges[3]);}
    else{link(edges[0],edges[3]);link(edges[1],edges[2]);}
   }else link(edges[0],edges[1]);
  }
  const loops=[];
  for(const start of touched){
   if(first[start]===-1)continue;
   let id=start,prev=-1;
   const points=[];
   do{
    points.push({x:px[id],y:py[id]});
    const next=first[id]===prev?second[id]:first[id];
    first[id]=-1;prev=id;id=next;
   }while(id!==start&&id>=0&&first[id]!==-1);
   if(id===start&&points.length>=3)loops.push(points);
  }
  // A sub-grid pocket trapped between the bridge and body belongs to the
  // material. Keep all exterior components when the two bodies separate.
  const exterior=loops.filter((loop,i)=>!loops.some((outer,j)=>i!==j&&contains(outer,loop[0])));
  // Any extra component between two real masses is an isolated piece of
  // interpolated bridge. Keep only the components which own material.
  const surfaces=materialCenters&&exterior.length>1
   ?exterior.filter(loop=>materialCenters.some(point=>contains(loop,point))):exterior;
  return surfaces.map(roundedLoop).join(' ');
 };
}

function contains(loop,point){
 let inside=false;
 for(let i=0,j=loop.length-1;i<loop.length;j=i++){
  const a=loop[j],b=loop[i];
  if((a.y>point.y)!==(b.y>point.y)&&point.x<a.x+(point.y-a.y)*(b.x-a.x)/(b.y-a.y))inside=!inside;
 }
 return inside;
}

// Each quadratic lies inside its three-point triangle. Its two endpoint
// tangents are the incident grid edges, including at the closing seam.
// Short neighbouring edges pull the handle inward at narrow turning radii.
function roundedLoop(points){
 const number=v=>Number(v.toFixed(3));
 const pair=(x,y)=>number(x)+' '+number(y);
 let path='';
 let previous=points.at(-1);
 for(let i=0;i<points.length;i++){
  const p=points[i],next=points[(i+1)%points.length];
  const ax=previous.x-p.x,ay=previous.y-p.y,bx=next.x-p.x,by=next.y-p.y;
  const a=Math.hypot(ax,ay),b=Math.hypot(bx,by);
  const cut=.40*Math.min(a,b),before=cut/(a||1),after=cut/(b||1);
  path+=(i?'L':'M')+pair(p.x+ax*before,p.y+ay*before);
  path+='Q'+pair(p.x,p.y)+' '+pair(p.x+bx*after,p.y+by*after);
  previous=p;
 }
 return path+'Z';
}
