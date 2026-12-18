// MAX surface polygons on the existing 10 by 10 index. The reduced views
// have no collision. Each copy uses one rigid rotation, translation and
// uniform scale, including the elevations of the climbing routes.
import {activeFaces,stage as survey} from '../projection.js';
import {paints} from '../block.js';
import {recordsHall} from './old-hall.js';
const segments=['abcdef','bc','abdeg','abcdg','bcfg','acdfg','acdefg','abc','abcdefg','abcdfg'];
const bars={a:[0,0,3,1],b:[2,0,1,4],c:[2,3,1,4],d:[0,6,3,1],e:[0,3,1,4],f:[0,0,1,4],g:[0,3,3,1]};
const models=new WeakMap();
const turn=([x,y,z],rotate)=>{
 const u=rotate?z:x,v=rotate?-x:z;
 return [-u,.8*v+.6*y,.8*y-.6*v];
};
function fit(corners,rotate){
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,back=-Infinity,front=Infinity;
 for(const p of corners){
  const [x,y,z]=turn(p,rotate);
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  back=Math.max(back,z);front=Math.min(front,z);
 }
 const scale=Math.min(49/(right-left),13/(bottom-top),22/(back-front));
 if(!(Number.isFinite(scale)&&scale>0))throw Error('Invalid miniature bounds');
 return {scale,rotate,cx:(left+right)/2,cy:(top+bottom)/2,back};
}
export function miniature(model,n){
 const hall=recordsHall(model);
 if(!hall||!Number.isInteger(n)||n<1||n>100)return null;
 if(!models.has(model))models.set(model,[]);
 const cache=models.get(model);
 if(cache[n])return cache[n];
 const bay=hall.bays[n-1],{slot,pad}=bay;
 const source=activeFaces(model.courses[n-1]).slice();
 if(n===1||n===99)for(const p of survey(model)){
  if(['wood','cup','wrap'].includes(p.kind)===(n===99))source.push(p);
 }
 const points=source.flatMap(p=>p.corners);
 const a=fit(points,false),b=fit(points,true);
 const {scale,rotate,cx,cy,back}=b.scale>a.scale?b:a;
 const project=p=>{
  const [x,y,z]=turn(p,rotate);
  return [pad.x-7+(x-cx)*scale,slot.floor+slot.thickness/2+(y-cy)*scale,slot.minZ-2-(back-z)*scale];
 };
 return cache[n]={...bay,scale,rotate,project,faces:source.map(({p,corners})=>({
  id:p.id,color:p.color,secondColor:p.secondColor,points:corners.map(project)
 }))};
}
// Keep the mounted scene lean. Ten local batches have independent bounds
// for frustum culling. Use the same coordinates and palette in both views.
export function mountCourseHall(T,stage,own,model,first=0,last=10){
 const hall=recordsHall(model);if(!hall)return null;
 // A projection is light in front of an opaque bay. Registering every
 // reduced cap as an opaque wall would cut the real room into fragments.
 const material=own(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,
  transparent:true,opacity:.97,depthWrite:false}));
 const palette=new Map(),meshes=[];
 let copies=0,plates=0;
 for(let column=first;column<last;column++){
  const pos=[],col=[],index=[];
  function polygon(points,paint){
   if(!palette.has(paint))palette.set(paint,new T.Color(paint));
   const c=palette.get(paint),i=pos.length/3;
   for(const [x,y,z]of points){pos.push(x,-y,z);col.push(c.r,c.g,c.b);}
   index.push(i,i+1,i+2);
   if(points.length===4)index.push(i,i+2,i+3);
  }
  function panel(x,y,z,w,h,tone,floor=false){
   const point=(a,b)=>floor?[x-a,y,z-b]:[x-a,y+b,z];
   polygon([point(0,0),point(w,0),point(w,h),point(0,h)],tone);
  }
  function label(n,x,y,z,tone,floor=false,ratio=1){
   const chars=String(n).padStart(2,'0').split('');
   let u=x+(chars.length*4-1)*ratio/2;
   for(const d of chars){
    for(const k of segments[+d]){
     const [a,b,w,h]=bars[k];
     panel(u-a*ratio,floor?y:y+b*ratio,floor?z-b*ratio:z,w*ratio,h*ratio,tone,floor);
    }
    u-=4*ratio;
   }
  }
  for(let j=0;j<10;j++){
   const q=miniature(model,column*10+j+1);
   const {slot,pad,number}=q,shade=(column+j)%2?paints.spray:paints.sun;
   const x=slot.maxX,z=slot.minZ,y=slot.floor;
   label(number,x-8,y+5,z-3,shade);
   for(const f of q.faces){
    if(f.secondColor==null)polygon(f.points,f.color);
    else{
     // Separate vertices along the shared diagonal keep each face flat.
     const [a,b,c,d]=f.points;
     polygon([a,b,c],f.color);
     polygon([a,c,d],f.secondColor);
    }
   }
   // Even the 87 street is narrower than a pixel at this distance. A
   // fine gold stroke follows the actual projected course bearings.
   const path=model.atlas.table[number-1].path.map(p=>q.project([p.x,p.y,p.z]));
   for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],u=b[0]-a[0],v=b[1]-a[1],d=Math.hypot(u,v);
    if(d<.01)continue;
    const edge=(p,side)=>[p[0]-side*.1*v/d,p[1]+side*.1*u/d,p[2]-.35];
    polygon([edge(a,-1),edge(a,1),edge(b,1),edge(b,-1)],paints.sun);
   }
   // The inset and digits are floor paint. There is no new walkable face.
   const edge=pad.y-.5;
   for(const end of [-1,1]){
    panel(pad.x+34,edge,pad.z+end*14+1,68,2,shade,true);
    panel(pad.x+end*33+1,edge,pad.z+13,2,26,shade,true);
   }
   label(number,pad.x,edge,pad.z+10,shade,true,2.8);
   copies++;plates+=q.faces.length;
  }
  const g=own(new T.BufferGeometry());
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(index);
  g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);
  mesh.name='Old Hall of Legends / gallery '+(column+1);
  mesh.userData.staticGround=true;mesh.userData.ratSurface=true;
  stage.add(mesh);meshes.push(mesh);
 }
 return {copies,plates,meshes};
}

// No geometry, traversal or bitmap allocation at the Jungle opening.
// Approach from either passage prepares the next gallery column each
// frame. A visitor already on the records floor can see all ten at once.
export function approachingHall(T,stage,own,model,register){
 const p=(model?.raceLine||model?.passages)&&model?.atlas&&model.courses[10]?.sites.records;
 if(!p)return null;
 const columns=new Set();
 return actor=>{
  if(columns.size===10||!actor)return false;
  const gap=Math.max(Math.abs(actor.x-p.x),Math.abs(actor.y-p.y),Math.abs(actor.z-p.z));
  if(gap>2400)return false;
  const {bays}=recordsHall(model);
  const order=bays.filter(q=>q.row===0&&!columns.has(q.column))
   .sort((a,b)=>Math.abs(actor.x-a.pad.x)-Math.abs(actor.x-b.pad.x));
  for(const {column}of order){
   const {meshes}=mountCourseHall(T,stage,own,model,column,column+1);
   for(const mesh of meshes){mesh.updateWorldMatrix(true,false);register(mesh);}
   columns.add(column);
   if(gap>700)break;
  }
  return true;
 };
}
