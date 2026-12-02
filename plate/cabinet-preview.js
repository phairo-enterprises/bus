import {buildCourseTerrain} from './course-terrain.js';
import {buildTeleportPads} from './zero-pad-mesh.js';
import {gravyGlobs} from './gravy-run.js';
import {drawGravyPickup,pickupLook} from './gravy-avatar.js';
import {cabinetScreenAspect} from './cabinet-shell.js';

const panelWidth=37,panelHeight=panelWidth/cabinetScreenAspect;
// A cabinet displays the entrance at miniature scale. Axes are fixed to its
// glass. The live optical eye supplies the off-axis pinhole for each image.
const courseUnits=6, yaw=.38, pitch=.21,sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
const axes={right:{x:cy,y:0,z:sy},up:{x:sy*sp,y:cp,z:-cy*sp},forward:{x:sy*cp,y:-sp,z:-cy*cp}};

function compileCourse(T,map){
  const group=new T.Group(),box=new T.BoxGeometry(1,1,1),resources=new Set([box]);
  const own=v=>{resources.add(v);return v;},palette=new Map();
  function paint(color){
    if(!palette.has(color))palette.set(color,own(new T.MeshBasicMaterial({color})));
    return palette.get(color);
  }
  const block=(parent,x,y,z,w,h,d,color)=>{
    const mesh=new T.Mesh(box,paint(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
  };
  buildCourseTerrain(T,group,own,map,block,paint);
  buildTeleportPads(T,group,own,map);
  group.updateMatrixWorld(true);
  const origin=new T.Vector3(map.spawn[0]+55,-map.spawn[1]+65,145);
  const portal=v=>{
    const x=v.x-origin.x,y=v.y-origin.y,z=v.z-origin.z;
    const lateral=x*sy-z*cy;
    return {x:(x*cy+z*sy)/courseUnits,y:(lateral*sp+y*cp)/courseUnits,d:(lateral*cp-y*sp)/courseUnits};
  };
  const faces=[],normal=new T.Vector3(),edge=new T.Vector3(),v=new T.Vector3(),swatch=new T.Color();
  function clipFace(points){
    const out=[];let a=points.at(-1);
    for(const b of points){
      if((a.d<0)!==(b.d<0)){
        const t=a.d/(a.d-b.d);out.push({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y),d:0});
      }
      if(b.d>=0)out.push(b);a=b;
    }
    return out;
  }
  group.traverse(obj=>{
    if(!obj.isMesh)return;
    const pos=obj.geometry.getAttribute('position'),colors=obj.geometry.getAttribute('color'),indices=obj.geometry.index?.array;
    const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld));
    const transformed=points.map(portal),count=indices?.length??points.length;
    for(let i=0;i<count;i+=3){
      const ia=indices?.[i]??i,ib=indices?.[i+1]??i+1,ic=indices?.[i+2]??i+2;
      const poly=clipFace([transformed[ia],transformed[ib],transformed[ic]]);
      if(poly.length<3)continue;
      normal.subVectors(points[ib],points[ia]).cross(edge.subVectors(points[ic],points[ia])).normalize();
      if(colors)swatch.fromBufferAttribute(colors,ia);else swatch.copy(obj.material.color);
      swatch.multiplyScalar(.67+.32*Math.max(0,normal.y)+.15*Math.max(0,-normal.x));
      faces.push({poly,fill:'#'+swatch.getHexString(),d:poly.reduce((sum,p)=>sum+p.d,0)/poly.length});
    }
  });
  const pickups=gravyGlobs(map).map(p=>({x:p.x,y:-p.y+4,kind:'glob'}));
  if(map.pickup)pickups.push({x:map.pickup.position[0],y:-map.pickup.position[1]+14,kind:'move'});
  for(const p of map.coins??[])pickups.push({x:p.x,y:-p.y+14,kind:'coin'});
  for(const p of pickups) {
    const at=portal(v.set(p.x,p.y,0));if(at.d>=0)faces.push({...at,kind:p.kind});
  }
  for(const r of resources)r.dispose();
  return faces.sort((a,b)=>b.d-a.d);
}

export function createCabinetPreview(doc,destination,load) {
  const T=globalThis.THREE,pin=new T.Vector3(),screen=new T.Vector3(),image=doc.createElement('canvas');
  image.width=192;image.height=Math.round(image.width/cabinetScreenAspect);
  const ctx=image.getContext('2d',{alpha:false});
  let current=null,course=null,pending=null,failed=null,lastEye='',lastPaint=-Infinity,frame=0,visible=false;
  function paint(eyeX,eyeY,eyeDepth){
    const w=image.width,h=image.height;
    ctx.fillStyle='#101926';ctx.fillRect(0,0,w,h);
    const sx=w/panelWidth,sy=h/panelHeight;
    const project=p=>({x:w/2+sx*(p.x*eyeDepth+eyeX*p.d)/(eyeDepth+p.d),
      y:h/2-sy*(p.y*eyeDepth+eyeY*p.d)/(eyeDepth+p.d)});
    for(const face of course.faces){
      if(face.kind){
        const p=project(face),radius=(pickupLook[face.kind]?.radius??6)*sx/courseUnits*eyeDepth/(eyeDepth+face.d);
        if(p.x<-radius || p.x>w+radius || p.y<-radius || p.y>h+radius)continue;
        if(face.kind==='coin'){
          ctx.fillStyle='#ffce74';ctx.beginPath();ctx.moveTo(p.x,p.y-radius);ctx.lineTo(p.x+radius,p.y);
          ctx.lineTo(p.x,p.y+radius);ctx.lineTo(p.x-radius,p.y);ctx.fill();
        }else drawGravyPickup(ctx,p.x,p.y,radius,axes,face.kind);
        continue;
      }
      const pts=face.poly.map(project);
      if(pts.every(p=>p.x<0)||pts.every(p=>p.x>w)||pts.every(p=>p.y<0)||pts.every(p=>p.y>h))continue;
      const [a,b,c]=pts;
      if((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)>=0)continue;
      ctx.fillStyle=face.fill;ctx.beginPath();ctx.moveTo(a.x,a.y);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
      ctx.closePath();ctx.fill();
    }
  }
  return {
    observe(state,camera,height,hasFeed) {
      const d=state.mapId==='backup-strats' && state.devices.find(d=>d.id===state.nearDeviceId);
      const id=d && !hasFeed(d.id) && destination(d.id);
      current=null;visible=false;
      if(!id || !ctx){pending=null;failed=null;return;}
      pin.set(d.x+d.normalX*12.22,-d.y+75,d.z+d.normalZ*12.22);
      const dx=camera.position.x-pin.x,dy=camera.position.y-pin.y,dz=camera.position.z-pin.z;
      const distance=dx*d.normalX+dz*d.normalZ;
      screen.copy(pin).project(camera);
      if(distance<=.1 || Math.abs(state.actor.y-d.y)>105 || Math.abs(screen.x)>1.15 || Math.abs(screen.y)>1.15 ||
        screen.z< -1 || screen.z>1 || height*panelWidth*camera.projectionMatrix.elements[5]/(2*Math.hypot(dx,dy,dz))<9)return;
      current=d.id;
      if(pending && pending!==id)pending=null;
      if(course?.id!==id){
        if(pending!==id && failed!==id){
          pending=id;
          Promise.resolve(load(id)).then(map=>{
            if(pending!==id)return;
            course={id,faces:compileCourse(T,map)};pending=null;lastEye='';
          }).catch(()=>{if(pending===id){failed=id;pending=null;}});
        }
        return;
      }
      const side=dx*d.normalZ-dz*d.normalX,key=[side,dy,distance].map(v=>Math.round(v*3)).join('/');
      const now=performance.now();
      if(key!==lastEye && (!lastEye || now-lastPaint>=65)){
        paint(side,dy,distance);lastPaint=now;lastEye=key;frame++;
      }
      visible=Boolean(lastEye);
    },
    drawable:id=>visible && current===id?{image,frame,destination:true}:null,
    revision:id=>visible && current===id?'course/'+course.id+'/'+frame:''
  };
}
