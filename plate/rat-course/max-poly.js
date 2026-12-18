// Panel construction in plate coordinates. The measured cap, its diagonal,
// and the opposite face stay intact, including a plank standing on edge.
import {arcadeColors as ink} from '../arcade-palette.js';
import {readFieldRadii} from '../plate-display.js';
import {vehicleFinish} from '../vehicle-finish.js';

const mix=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t);
const span=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const sample=([a,b,c,d],u,v)=>mix(mix(a,b,u),mix(d,c,u),v);
const cut=(q,u,v,w=1-u,h=1-v)=>[sample(q,u,v),sample(q,w,v),sample(q,w,h),sample(q,u,h)];
const colorAt=(part,i)=>Array.isArray(part.ink)?part.ink[i]:part.ink;

// Share vertices at a fold only when the two enamel colors agree.
function surface(){
 const points=[],colors=[],indices=[],seen=new WeakMap();
 function vertex(p,paint){
  let row=seen.get(p);
  if(!row)seen.set(p,row=new Map());
  let i=row.get(paint);
  if(i===undefined){
   i=points.length/3;row.set(paint,i);
   points.push(p[0],-p[1],p[2]);
   colors.push((paint>>16&255)/255,(paint>>8&255)/255,(paint&255)/255);
  }
  return i;
 }
 function quad([a,b,c,d],paint){
  const i=vertex(a,paint),k=vertex(c,paint);
  indices.push(i,vertex(b,paint),k,i,k,vertex(d,paint));
 }
 function band(outside,inside,paint){
  for(let i=0;i<4;i++){
   const j=(i+1)%4;
   quad([outside[i],outside[j],inside[j],inside[i]],paint[i]);
  }
 }
 function finish(T,own){
  if(!indices.length)return;
  const g=own(new T.BufferGeometry());
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeBoundingSphere();
  return g;
 }
 return {quad,band,finish};
}

// Fit the inset to the four actual rails.
// Crossing the thickness toward the opposite wall keeps the return inside
// a skewed slab. Short edges limit the depth on thin planks and wedges.
function panel({solid,glass,spines},q,opposite,first,second,window,clear){
 const w=Math.min(span(q[0],q[1]),span(q[3],q[2]));
 const h=Math.min(span(q[0],q[3]),span(q[1],q[2]));
 const depth=Math.min(...q.map((p,i)=>span(p,opposite[i])));
 const unit=Math.min(w,h,depth);
 if(!(unit>0))return q;
 const rail=Math.min(w,h);
 const reveal=Math.min(unit*.08,4);
 function step(u,v,d){
  const rim=q.map((p,i)=>mix(p,opposite[i],d*reveal/span(p,opposite[i])));
  return cut(rim,u,v);
 }
 const u=Math.min(.075,rail*.116/w),v=Math.min(.116,rail*.116/h);
 const rim=step(u,v,.16),returnEdge=step(u,v,1);
 const pane=step(u+.049*(1-2*u)*rail/w,v+.064*(1-2*v)*rail/h,window?1:.64);
 // Edges 0 and 1 border the first triangle, 2 and 3 the second. Continue
 // each original ink down its fold. The actual ledge normals catch light.
 const inks=[first,first,second,second];
 solid.band(q,rim,inks);
 solid.band(rim,returnEdge,inks);
 solid.band(returnEdge,pane,inks);
 if(!window)return pane;

 // The Ultimate Pylon and the vehicle door share this recessed pane,
 // folded enamel foot and narrow white spine behind the opening.
 const back=pane.map((p,i)=>mix(p,opposite[i],.44*reveal/span(q[i],opposite[i])));
 const roots=cut(pane,.25,0,.41,1),spine=cut(cut(back,.25,0,.41,1),.12,.06);
 solid.band(roots,spine,inks);
 spines.quad(spine,ink.wire);
 // A registered transparent wall already supplies the pane at its own
 // opacity. Only the framed screen needs an independent vehicle lens.
 if(clear)return pane;
 glass.quad(pane,first);
 const seat=back.map((p,i)=>mix(p,opposite[i],.32*reveal/span(q[i],opposite[i])));
 solid.band(pane,seat,inks);
 return seat;
}

// One shared enamel and pane set per stage lifetime. A fresh stage can
// reuse the resource owner after the previous stage has been disposed.
const finishes=new WeakMap();
function finishFor(T,own){
 let paint=finishes.get(own);
 if(!paint){
  paint=vehicleFinish(T,own);
  paint.outer=readFieldRadii().outer;
  finishes.set(own,paint);
  paint.base.addEventListener('dispose',()=>finishes.delete(own));
 }
 return paint;
}
function indexed(T,own,g,indices){
 const copy=own(new T.BufferGeometry());
 for(const [name,attribute]of Object.entries(g.attributes))copy.setAttribute(name,attribute);
 copy.setIndex(indices);
 copy.boundingSphere=g.boundingSphere.clone();
 return copy;
}

// The existing field selector chooses the physical assembly as a unit.
// WebGL selects the root, Canvas also indexes its children individually.
// An empty far index keeps close folds out of the software occluder pass.
function mountDetails(T,own,mesh,{solid,glass,spines},far){
 const paint=finishFor(T,own),defaultMetres=paint.outer;
 mesh.workshopLod={base:mesh.geometry,detail:far,defaultMetres};
 mesh.geometry.computeBoundingBox();
 function layer(data,name,material,levels){
  const g=data.finish(T,own);
  if(!g)return;
  if(material.isMeshStandardMaterial)g.computeVertexNormals();
  // A small pane at the end of a long wall must change band with its
  // parent, even when the software view measures each layer separately.
  g.boundingBox=mesh.geometry.boundingBox.clone();
  const part=new T.Mesh(g,material);
  part.name=mesh.name+' / '+name;
  const {staticGround,translatedActivity,plateId}=mesh.userData;
  Object.assign(part.userData,{staticGround,translatedActivity,plateId});
  if(mesh.userData.surveySurface&&material===mesh.material)part.userData.surveySurface=true;
  if(levels)part.glassLod=levels;
  const empty=own(new T.BufferGeometry());
  empty.setAttribute('position',new T.Float32BufferAttribute([],3));
  empty.setIndex([]);
  part.workshopLod={base:g,detail:empty,defaultMetres};
  // A route already carries the complete distant shell. A measured
  // survey needs its returns beside the recessed panels during capture.
  const full=[0,g.index.count],hidden=[0,0],rest=mesh.userData.ratSurface?hidden:full;
  const range=()=>mesh.userData.renderLodVariant==='detail'||
    part.userData.renderLodVariant==='detail'?hidden:full;
  if(mesh.userData.ratSurface)part.previewRange=range;
  g.setDrawRange(...rest);
  part.onBeforeRender=()=>g.setDrawRange(...range());
  part.onAfterRender=()=>g.setDrawRange(...rest);
  mesh.add(part);
 }
 const clear=mesh.material.transparent;
 layer(solid,'enamel',clear?paint.base:mesh.material);
 layer(spines,'spine',paint.base);
 if(clear)layer(glass,'pane',mesh.material);
 else layer(glass,'pane',paint.glass[0],paint.glass);
}

const layers=()=>({solid:surface(),glass:surface(),spines:surface()});

// Standard captured box order. Opposing pairs 0/2, 4/6, 8/10 share
// a thickness axis. Each mask connects corresponding corners on that axis.
const across=[3,4,1];
export function fitMaxPolySurvey(T,own,mesh,parts,faces){
 const g=mesh.geometry,position=g.attributes.position;
 if(!parts.length||parts.every(p=>p.design==='housing'))return mesh;
 const batch=layers(),stride=faces.length*3;
 const far=indexed(T,own,g,Array.from({length:position.count},(_,i)=>i));
 far.setAttribute('position',position.clone());
 far.setAttribute('normal',g.attributes.normal.clone());
 for(const [n,part]of parts.entries()){
  if(part.design==='housing')continue;
  const {points,walkFace=0}=part;
  for(let f=0;f<faces.length;f+=2){
   if(f===walkFace||f===(walkFace^2))continue;
   const corners=[...faces[f],faces[f+1][2]],mask=across[f>>2];
   const q=corners.map(i=>points[i]),opposite=corners.map(i=>points[i^mask]);
   // Faces 4 and 6 are the broad sides. 8 and 10 are narrow end returns.
   const screen=part.id==='s9-tee-02-009'&&(f===4||f===6);
   const back=panel(batch,q,opposite,colorAt(part,f),colorAt(part,f+1),screen,false);
   // Keep the two authored triangles, including each triangle's own ink.
   // Only these wall vertices move inward. The original 36-vertex stride,
   // both caps, their normals and all offsets used by walk glass survive.
   let j=n*stride+3*f;
   for(const k of [0,1,2,0,2,3]){
    const [x,y,z]=back[k];
    position.setXYZ(j++,x,-y,z);
   }
  }
 }
 position.needsUpdate=true;
 g.computeVertexNormals();g.computeBoundingSphere();
 mountDetails(T,own,mesh,batch,far);
 return mesh;
}

// Route plates reuse eight vertices in the atlas. Preserve those corners
// and the two exact contact triangles. Near the player only the end caps
// use the original buffer. The fitted walls fill the whole distance
// between them, without a second solid across a glass aperture.
export function fitMaxPolyTerrain(T,own,mesh,parts){
 const g=mesh.geometry,index=g.index?.array,batch=layers();
 const caps=[],walls=[],clear=mesh.material.transparent;
 for(const [n,{top,thickness,paint}]of parts.entries()){
  const bottom=top.map(([x,y,z])=>[x,y+thickness,z]);
  for(let k=0;k<36;k++){
   const j=n*36+k;
   (k<12?caps:walls).push(index?index[j]:j);
  }
  for(let a=0;a<4;a++){
   const b=(a+1)%4,c=(a+2)%4,d=(a+3)%4;
   const wall=[top[a],bottom[a],bottom[b],top[b]];
   const opposite=[top[d],bottom[d],bottom[c],top[c]];
   const inner=panel(batch,wall,opposite,paint,paint,clear,clear);
   (clear?batch.glass:batch.solid).quad(inner,paint);
  }
 }
 const order=caps.concat(walls);
 g.setIndex(order);
 const far=indexed(T,own,g,g.index);
 const close=[0,caps.length],distant=[0,order.length];
 // The same prefix works for both render paths. Leave the complete shell
 // available for a remote panorama and for the course inspection tools.
 g.setDrawRange(...distant);
 mesh.previewRange=()=>mesh.userData.renderLodVariant==='detail'?distant:close;
 mesh.onBeforeRender=()=>g.setDrawRange(...mesh.previewRange());
 mesh.onAfterRender=()=>g.setDrawRange(...distant);
 mountDetails(T,own,mesh,batch,far);
 return mesh;
}

// Fresh Level One measurements can also mount directly without a resident
// survey. Each part is already registered once by the course owner.
export function mountMaxPolyLevelOne(T,stage,own,parts,faces){
 const batches=new Map(),result=[];
 for(const part of parts){
  const [x,,z]=part.points[0],id=[part.plateId,Math.floor(x/1024),Math.floor(z/1024)].join('/');
  if(!batches.has(id))batches.set(id,[]);
  batches.get(id).push(part);
 }
 const material=own(new T.MeshStandardMaterial({vertexColors:true,flatShading:true}));
 for(const [id,group]of batches){
  const size=group.length*faces.length*9;
  const position=new T.Float32BufferAttribute(size,3),color=new T.Float32BufferAttribute(size,3);
  let i=0;
  for(const part of group)for(const [f,tri]of faces.entries()){
   const c=colorAt(part,f);
   for(const k of tri){
    const [x,y,z]=part.points[k];
    position.setXYZ(i,x,-y,z);
    color.setXYZ(i++,(c>>16&255)/255,(c>>8&255)/255,(c&255)/255);
   }
  }
  const g=own(new T.BufferGeometry());
  g.setAttribute('position',position);g.setAttribute('color',color);
  g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);
  mesh.name='Level One / '+id;
  Object.assign(mesh.userData,{staticGround:true,surveySurface:true,plateId:group[0].plateId});
  fitMaxPolySurvey(T,own,mesh,group,faces);
  stage.add(mesh);result.push(mesh);
 }
 return result;
}
