import {buildCourseTerrain} from './course-terrain.js';
import {buildTeleportPads} from './zero-pad-mesh.js';
import {gravyGlobs} from './gravy-run.js';
import {drawGravyPickup,pickupLook} from './gravy-avatar.js';
import {cabinetScreenAspect,cabinetScreenFrame,createCabinetScreenView} from './cabinet-shell.js';
import {courseColors,sceneColors,swatchCss} from './arcade-palette.js';
import {actorInks} from './actor-inks.js';
import {addHollowSoulFloor} from './hollow-soul-floor.js';

const panelWidth=37,panelHeight=panelWidth/cabinetScreenAspect;
// A cabinet displays the entrance at miniature scale. Axes are fixed to its
// glass. The live optical eye supplies the off-axis pinhole for each image.
const courseUnits=6, yaw=.38, pitch=.21,sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
const axes={right:{x:cy,y:0,z:sy},up:{x:sy*sp,y:cp,z:-cy*sp},forward:{x:sy*cp,y:-sp,z:-cy*cp}};

export function buildDestinationGeometry(T,group,own,map,box,markers=[],showMaterials=false){
  const palette=new Map();
  function paint(color){
    if(!palette.has(color))palette.set(color,own(new T.MeshBasicMaterial({color})));
    return palette.get(color);
  }
  const block=(parent,x,y,z,w,h,d,color)=>{
    const mesh=new T.Mesh(box,paint(color));mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
    return mesh;
  };
  let roomFloor;
  if(map.room){
    const {width,depth,floor}=map.room;
    if(addHollowSoulFloor(T,group,own,map.room,paint))roomFloor=group.children[0];
    else roomFloor=block(group,width/2,-floor-6,depth/2,width,12,depth,courseColors.roomFloor);
    for(const mark of map.room.landmarks??[])block(group,mark.x,-floor+12,mark.z,6,24,6,courseColors.roomMark);
    for(const {from,to} of map.room.barriers??[]){
      const x=to.x-from.x,z=to.z-from.z;
      if(x || z)block(group,from.x+x/2,-floor+18,from.z+z/2,Math.hypot(x,z),6,6,courseColors.barrier)
        .rotation.y=Math.atan2(-z,x);
    }
    const lootMarks=markers.filter(marker=>marker.kind==='loot');
    if(lootMarks.length){
      const loot=own(new T.OctahedronGeometry(7));
      for(const marker of lootMarks){
        const mesh=new T.Mesh(loot,paint(actorInks.loot));
        mesh.position.set(marker.x,-marker.y+10,marker.z);group.add(mesh);
      }
    }
  }else{
    buildCourseTerrain(T,group,own,map,block,paint,undefined,showMaterials);
    buildTeleportPads(T,group,own,map);
  }
  return {roomFloor,paint};
}

function compileDestination(T,{map,actor,peers=[],markers=[]}){
  const group=new T.Group(),box=new T.BoxGeometry(1,1,1),resources=new Set([box]);
  const own=v=>{resources.add(v);return v;};
  const {roomFloor}=buildDestinationGeometry(T,group,own,map,box,markers);
  const pickups=[];
  let units=courseUnits,origin;
  if(map.room){
    const {width,depth,floor}=map.room;
    for(const body of actor?[actor,...peers]:peers){
      pickups.push({x:body.x,y:-body.y+16,z:body.z,kind:'avatar',radius:16});
    }
    units=Math.hypot(width,depth)/panelWidth;
    origin=new T.Vector3(width/2,-floor,depth/2);
    // Keep the arena behind the glass with its near edge just inside the pane.
    origin.addScaledVector(new T.Vector3(sy*cp,-sp,-cy*cp),-(width*sy+depth*cy)/2-6);
  }else{
    origin=new T.Vector3(map.spawn[0]+55,-map.spawn[1]+65,145+(map.surveyRevision?map.space.spawnZ:0));
    for(const p of gravyGlobs(map))pickups.push({x:p.x,y:-p.y+4,z:p.z??0,kind:'glob'});
    if(map.pickup)pickups.push({x:map.pickup.position[0],y:-map.pickup.position[1]+14,z:map.pickup.position[2]??0,kind:'move'});
    for(const p of map.coins??[])pickups.push({x:p.x,y:-p.y+14,z:p.z??0,kind:'coin'});
  }
  group.updateMatrixWorld(true);
  const portal=v=>{
    const x=v.x-origin.x,y=v.y-origin.y,z=v.z-origin.z;
    const lateral=x*sy-z*cy;
    return {x:(x*cy+z*sy)/units,y:(lateral*sp+y*cp)/units,d:(lateral*cp-y*sp)/units};
  };
  const faces=[],normal=new T.Vector3(),edge=new T.Vector3(),v=new T.Vector3(),swatch=new T.Color(),edgeColor=new T.Color();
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
    if((!obj.isMesh && !obj.isLineSegments) || !obj.visible || !obj.material?.visible)return;
    const pos=obj.geometry.getAttribute('position'),colors=obj.geometry.getAttribute('color'),indices=obj.geometry.index?.array;
    const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld));
    const transformed=points.map(portal),count=indices?.length??points.length;
    const line=obj.isLineSegments;
    for(let i=0;i<count;i+=line?2:3){
      const ia=indices?.[i]??i,ib=indices?.[i+1]??i+1,ic=indices?.[i+2]??i+2;
      if(line){
        let a=transformed[ia],b=transformed[ib];
        if(a.d<0 && b.d<0)continue;
        if(a.d<0 || b.d<0){
          const t=a.d/(a.d-b.d),p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,d:0};
          if(a.d<0)a=p;else b=p;
        }
        faces.push({poly:[a,b],line:true,fill:'#'+obj.material.color.getHexString(),
          opacity:obj.material.opacity,d:(a.d+b.d)/2});
        continue;
      }
      const poly=clipFace([transformed[ia],transformed[ib],transformed[ic]]);
      if(poly.length<3)continue;
      normal.subVectors(points[ib],points[ia]).cross(edge.subVectors(points[ic],points[ia])).normalize();
      swatch.copy(obj.material.color);
      if(colors && obj.material.vertexColors)swatch.multiply(edgeColor.fromBufferAttribute(colors,ia));
      swatch.multiplyScalar(.67+.32*Math.max(0,normal.y)+.15*Math.max(0,-normal.x));
      faces.push({poly,side:obj.material.side,opacity:obj.material.opacity,fill:'#'+swatch.getHexString(),d:obj===roomFloor?Infinity:poly.reduce((sum,p)=>sum+p.d,0)/poly.length});
    }
  });
  for(const p of pickups) {
    const at=portal(v.set(p.x,p.y,p.z??0));
    if(at.d>=0)faces.push({...at,kind:p.kind,radius:(p.radius??pickupLook[p.kind]?.radius??6)/units});
  }
  for(const r of resources)r.dispose();
  return {faces:faces.sort((a,b)=>b.d-a.d),projectPeer:body=>({
    ...portal(v.set(body.x,-body.y+16,body.z)),kind:'avatar',radius:16/units})};
}

export function createCabinetPreview(doc,destination,load) {
  const T=globalThis.THREE,screenView=createCabinetScreenView(T),image=doc.createElement('canvas');
  image.width=192;image.height=Math.round(image.width/cabinetScreenAspect);
  const ctx=image.getContext('2d',{alpha:false});
  let current=null,course=null,pending=null,failed=null,lastEye='',lastPaint=-Infinity,frame=0,visible=false;
  function paint(eyeX,eyeY,eyeDepth,peers){
    const w=image.width,h=image.height;
    ctx.fillStyle=swatchCss(sceneColors.void);ctx.fillRect(0,0,w,h);
    const sx=w/panelWidth,sy=h/panelHeight;
    const project=p=>({x:w/2+sx*(p.x*eyeDepth+eyeX*p.d)/(eyeDepth+p.d),
      y:h/2-sy*(p.y*eyeDepth+eyeY*p.d)/(eyeDepth+p.d)});
    const faces=peers.length?course.faces.concat(peers.map(course.projectPeer).filter(p=>p.d>=0)).sort((a,b)=>b.d-a.d):course.faces;
    for(const face of faces){
      ctx.globalAlpha=face.opacity??1;
      if(face.kind){
        const p=project(face),radius=face.radius*sx*eyeDepth/(eyeDepth+face.d);
        if(p.x<-radius || p.x>w+radius || p.y<-radius || p.y>h+radius)continue;
        if(face.kind==='coin'){
          ctx.fillStyle=swatchCss(actorInks.coin);ctx.beginPath();ctx.moveTo(p.x,p.y-radius);ctx.lineTo(p.x+radius,p.y);
          ctx.lineTo(p.x,p.y+radius);ctx.lineTo(p.x-radius,p.y);ctx.fill();
        }else drawGravyPickup(ctx,p.x,p.y,radius,axes,face.kind);
        continue;
      }
      const pts=face.poly.map(project);
      if(pts.every(p=>p.x<0)||pts.every(p=>p.x>w)||pts.every(p=>p.y<0)||pts.every(p=>p.y>h))continue;
      const [a,b,c]=pts;
      if(face.line){ctx.strokeStyle=face.fill;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();continue;}
      const area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      if(face.side!==T.DoubleSide && (face.side===T.BackSide?area<=0:area>=0))continue;
      ctx.fillStyle=face.fill;ctx.beginPath();ctx.moveTo(a.x,a.y);
      for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i].x,pts[i].y);
      ctx.closePath();ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  return {
    observe(state,camera,height,hasFeed) {
      const d=state.mapId==='backup-strats' && state.devices.find(d=>d.id===state.nearDeviceId);
      const id=d && !hasFeed(d.id) && destination(d.targetId??d.id);
      current=null;visible=false;
      if(!id || !ctx){pending=null;failed=null;return;}
      const pane=cabinetScreenFrame(d);
      const dx=camera.position.x-pane.x,dy=camera.position.y-pane.y,dz=camera.position.z-pane.z;
      const distance=dx*d.normalX+dz*d.normalZ;
      screenView.update(camera);
      if(distance<=.1 || Math.abs(state.actor.y-d.y)>105 || !screenView.intersects(pane) ||
        height*pane.width*camera.projectionMatrix.elements[5]/(2*Math.hypot(dx,dy,dz))<9)return;
      current=d.id;
      if(pending && pending!==id)pending=null;
      if(course?.id!==id){
        if(pending!==id && failed!==id){
          pending=id;
          Promise.resolve(load(id)).then(scene=>{
            if(pending!==id)return;
            course={id,...compileDestination(T,scene),livePeers:scene.livePeers};pending=null;lastEye='';
          }).catch(()=>{if(pending===id){failed=id;pending=null;}});
        }
        return;
      }
      const side=dx*d.normalZ-dz*d.normalX,peers=course.livePeers?.()??[];
      const key=[side,dy,distance].map(v=>Math.round(v*3)).join('/')+peers.map(p=>'|'+p.id+'/'+p.x+'/'+p.z).join('');
      const now=performance.now();
      if(key!==lastEye && (!lastEye || now-lastPaint>=65)){
        const modelScale=panelWidth/pane.width;
        paint(side*modelScale,dy*modelScale,distance*modelScale,peers);lastPaint=now;lastEye=key;frame++;
      }
      visible=Boolean(lastEye);
    },
    drawable:id=>visible && current===id?{image,frame,destination:true}:null,
    revision:id=>visible && current===id?'course/'+course.id+'/'+frame:''
  };
}
