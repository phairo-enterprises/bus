// Both renderers project from the actual cabinet. The reading face lies
// between its glass and the player's eye. No HUD-sized input rectangle is
// assumed. World corners are projected again to get the live picking UV.
import {projectFrame,activeFaces,stage} from './projection.js';
import {swatchCss} from '../arcade-palette.js';
import {paints} from './block.js';
const W=912,H=666,top=82,bottom=93;
const ratio=W/H;
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
export function cabinetLight(T,camera,pane){
 camera.updateMatrixWorld();
 const p=new T.Vector3(pane.x,pane.y,pane.z);
 const view=p.clone().applyMatrix4(camera.matrixWorldInverse),m=camera.projectionMatrix.elements;
 if(view.z>=-camera.near)return null;
 const center=view.multiplyScalar(.68),radius=-center.z;
 const vw=2*radius/m[0],vh=2*radius/m[5];
 const h=Math.min(vh*.78,vw*.89/ratio),w=h*ratio;
 center.x=clamp(center.x,(w-vw)*.45,(vw-w)*.45);
 center.y=clamp(center.y,(h-vh)*.45,(vh-h)*.45);
 const at=(u,v,z=0)=>new T.Vector3(center.x+(u-.5)*w,center.y+(.5-v)*h,-radius+z*w).applyMatrix4(camera.matrixWorld);
 const corners=[[0,0],[1,0],[1,1],[0,1]];
 const low=corners.map(([u,v])=>new T.Vector3(p.x+pane.rightX*(u-.5)*pane.width,
  p.y+(.5-v)*pane.height,p.z+pane.rightZ*(u-.5)*pane.width));
 const face=corners.map(([u,v])=>at(u,v));
 const uv=q=>{const a=q.clone().project(camera);return [(a.x+1)*.5,(1-a.y)*.5];};
 const [x,y]=uv(face[0]),[right,base]=uv(face[2]);
 const light={low,face,center:at(.5,.5),width:w,height:h,radius,at,uv,x,y,right,base,
  hit(u,v){if(u<x||u>right||v<y||v>base)return null;return {u:(u-x)/(right-x),v:(v-y)/(base-y)};}};
 return light;
}
// Raise the edges of the actual course faces above the ink. Keep captions,
// route markers and the center of each polygon unobscured. No particles.
export function relief(model,state){
 if(!model||state.placementOverview||!['glass','solid'].includes(state.layer))return [];
 const course=model.courses[state.selected-1],{point}=projectFrame(model,state,W,H-top-bottom);
 const {top:high,bottom:low}=course.extent;
 const pieces=[];
 // Project both the surveyed opening and the connecting streets.
 const plates=activeFaces(course,state.movement);
 const faces=course.number===1&&model.geometry?.registration?stage(model).concat(plates):plates;
 for(const {p,corners} of faces){
  const pts=corners.map(([x,y,z])=>{
   const [a,b]=point(x,y,z);
   return [a/W,(b+top)/H,.002+.023*clamp((low-y)/Math.max(1,low-high),0,1)];
  });
  if(pts.some(([u,v])=>u<.012||u>.988||v<(top+10)/H||v>1-(bottom+10)/H))continue;
  const sum=pts.reduce((a,[x,y],i)=>{const b=pts[(i+1)%4];return a+(x*b[1]-y*b[0]);},0);
  if(Math.abs(sum)*W*H<20)continue;
  pieces.push({id:p.id,color:p.color,secondColor:p.secondColor,pts});
 }
 return pieces;
}
const corners=[0,1,2,0,2,3];
function strips(low,high,draw,color,secondColor){
 // Change ink at the start of each pair of outside edges. The shared
 // diagonal has no wall. The four cabinet rays keep their own paint.
 for(let i=0;i<4;i++){
  const j=(i+1)%4;
  draw([low[i],low[j],high[j],high[i]],i===0?color:i===2?secondColor:undefined);
 }
}
export function projector(T,scene){
 let group,plane,fan,skin,feed,frame,window,profile,device,material,facet,geometry;
 function drop(){
  if(group)scene.remove(group);
  for(const p of [plane,fan,skin]){p?.geometry?.dispose();p?.material?.dispose();}
  feed?.dispose();
  group=plane=fan=skin=feed=frame=window=profile=device=material=facet=geometry=null;
 }
 function start(image){
  group=new T.Group();group.name='Rat Race / cabinet projection';
  scene.add(group);
  feed=new T.CanvasTexture(image);feed.minFilter=T.LinearFilter;feed.generateMipmaps=false;
  material=new T.MeshBasicMaterial({map:feed,side:T.DoubleSide,transparent:true,depthWrite:false});
  plane=new T.Mesh(new T.PlaneGeometry(1,1),material);plane.name='Rat Race / reading face';plane.renderOrder=181;
  group.add(plane);
  const frustum=new T.BufferGeometry();
  frustum.setAttribute('position',new T.Float32BufferAttribute(24*3,3));
  fan=new T.Mesh(frustum,new T.MeshBasicMaterial({color:paints.sky,transparent:true,opacity:.15,
   side:T.DoubleSide,depthWrite:false}));
  fan.name='Rat Race / glass rays';fan.frustumCulled=false;fan.renderOrder=180;group.add(fan);
  facet=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
  geometry=new T.BufferGeometry();
  skin=new T.Mesh(geometry,facet);skin.renderOrder=182;skin.frustumCulled=false;
  skin.name='Rat Race / polygon relief';group.add(skin);
 }
 function refresh(camera,state,source){
  if(!source?.image||!state?.pane||state.layer==='inside'){
   if(group)drop();return null;
  }
  window=cabinetLight(T,camera,state.pane);
  if(!window){if(group)group.visible=false;return null;}
  if(!group||feed.image!==source.image){
   if(group){const current=window;drop();window=current;}
   start(source.image);
  }
  device=state.device;
  group.visible=true;
  if(frame!==source.frame){feed.needsUpdate=true;frame=source.frame;}
  plane.position.copy(window.center);plane.quaternion.copy(camera.quaternion);plane.scale.set(window.width,window.height,1);
  const attr=fan.geometry.getAttribute('position');let i=0;
  strips(window.low,window.face,row=>{for(const k of corners){const p=row[k];attr.setXYZ(i++,p.x,p.y,p.z);}});
  attr.needsUpdate=true;
  const key=[state.layer,state.walk,state.challenge,state.selected,state.movement?.offset,state.movement?.revision].join('/');
  if(profile!==key){
   profile=key;
   const vertices=[],colors=[],tone=new T.Color();
   for(const {pts,color,secondColor} of relief(state.model,state)){
    const low=pts.map(([x,y])=>[x,y,.0001]);
    strips(low,pts,(row,ink)=>{
     if(ink!=null)tone.setHex(ink);
     for(const k of corners){
      const [x,y,z]=row[k];vertices.push(x-.5,(.5-y)/ratio,z);
      colors.push(tone.r,tone.g,tone.b);
     }
    },color,secondColor);
   }
   geometry.dispose();geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
   geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
   skin.geometry=geometry;skin.visible=!!vertices.length;facet.opacity=state.layer==='glass'?.18:.44;
  }
  skin.position.copy(window.center);skin.quaternion.copy(camera.quaternion);skin.scale.setScalar(window.width);
  group.updateMatrixWorld(true);
  return window;
 }
 return {refresh,drop,get device(){return device;},hit:(x,y)=>window?.hit(x,y),get group(){return group;}};
}
export function paintLight(T,ctx,camera,w,h,state,source){
 if(!source?.image||!state?.pane||state.layer==='inside')return null;
 const lens=cabinetLight(T,camera,state.pane);
 if(!lens)return null;
 const paint=(poly,ink)=>{
  if(ink!=null)ctx.fillStyle=swatchCss(ink);
  ctx.beginPath();let first=true;
  for(const p of poly){
   const [u,v]=lens.uv(p);
   if(first)ctx.moveTo(u*w,v*h);else ctx.lineTo(u*w,v*h);
   first=false;
  }
  ctx.closePath();ctx.fill();
 };
 ctx.save();ctx.globalAlpha=.15;ctx.fillStyle=swatchCss(paints.sky);
 strips(lens.low,lens.face,paint);
 ctx.globalAlpha=1;ctx.drawImage(source.image,lens.x*w,lens.y*h,(lens.right-lens.x)*w,(lens.base-lens.y)*h);
 ctx.globalAlpha=state.layer==='glass'?.18:.44;
 for(const {pts,color,secondColor}of relief(state.model,state)){
  strips(pts.map(([u,v])=>lens.at(u,v)),pts.map(([u,v,z])=>lens.at(u,v,z)),paint,color,secondColor);
 }
 ctx.restore();
 return {device:state.device,hit:(x,y)=>lens.hit(x/w,y/h)};
}
