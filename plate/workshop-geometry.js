import {terrainTemplate} from './courtyard-stream.js';
import {WORKSHOP_DETAIL_METRES} from './object-lod.js';
import {rememberWorkshopMesh} from './geometry-inspection.js';
import {distanceGlass} from './plate-materials.js';
import {court} from './arcade-court.js';
import {buildPaving,buildLandmark,buildHollowCutDetails,worldSpace,WORLD_PLACES} from './world-landmarks.js';
import {cabinetBodies,cabinetGlass,cabinetScreenAspect} from './cabinet-shell.js';
import {cabinetArtwork} from './court-signage.js';
import {cockpitBody} from './arcade-district.js';
import {captureCourt,shapeDefaults} from './plate-workshop.js';
import {attachToCity} from './community-assembly.js';
import {arcadeColors,paintedFinish,mixSwatches,swatchCss,stoneTone,tesseractLook} from './arcade-palette.js';

function mergeStatic(T,source,stage,own,plateId) {
  source.updateMatrixWorld(true);
  const batches=new Map(),separate=[],point=new T.Vector3(),normal=new T.Vector3(),center=new T.Vector3(),normalMatrix=new T.Matrix3();
  source.traverse(object=>{
    const geometry=object.geometry,m=object.material;
    if(!m)return;
    if(!geometry||!geometry.attributes.position||object.isSprite||m.map||Array.isArray(m)){
      separate.push(object);return;
    }
    const line=Boolean(object.isLineSegments),ground=Boolean(object.userData.staticGround);
    object.getWorldPosition(center);
    const key=[Math.floor(center.x/928),Math.floor(center.y/928),Math.floor(center.z/928),line,ground,m.type,m.roughness,m.metalness,m.opacity,m.transparent,m.depthWrite,m.side,m.flatShading,m.polygonOffset,m.polygonOffsetFactor,m.polygonOffsetUnits,m.userData.nearGlassOpacity].join('/');
    let batch=batches.get(key);
    if(!batch){batch={line,ground,origin:center.clone(),material:m,position:[],normal:[],color:[]};batches.set(key,batch);}
    const {position,normal:normals,color}=geometry.attributes,index=geometry.index;
    normalMatrix.getNormalMatrix(object.matrixWorld);
    for(let i=0,n=index?.count??position.count;i<n;i++){
      const j=index?index.getX(i):i;
      // Subtract in world precision before the local vertices become float32.
      point.fromBufferAttribute(position,j).applyMatrix4(object.matrixWorld).sub(batch.origin);
      batch.position.push(point.x,point.y,point.z);
      if(!line){
        if(normals)normal.fromBufferAttribute(normals,j).applyNormalMatrix(normalMatrix);else normal.set(0,1,0);
        batch.normal.push(normal.x,normal.y,normal.z);
      }
      const c=m.color;
      batch.color.push(c.r*(color?color.getX(j):1),c.g*(color?color.getY(j):1),c.b*(color?color.getZ(j):1));
    }
  });
  for(const b of batches.values()){
    if(!b.position.length)continue;
    const geo=own(new T.BufferGeometry()),material=own(b.material.clone());material.color.setHex(0xffffff);material.vertexColors=true;
    geo.setAttribute('position',new T.Float32BufferAttribute(b.position,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(b.color,3));
    if(b.normal.length)geo.setAttribute('normal',new T.Float32BufferAttribute(b.normal,3));
    geo.computeBoundingBox();geo.boundingBox.getCenter(center);geo.translate(-center.x,-center.y,-center.z);
    const mesh=b.line?new T.LineSegments(geo,material):new T.Mesh(geo,material);
    const nearOpacity=material.userData.nearGlassOpacity;
    if(nearOpacity!==undefined){
      delete material.userData.nearGlassOpacity;
      material.opacity=1;material.transparent=false;material.depthWrite=true;
      mesh.glassLod=distanceGlass(material,nearOpacity,own);mesh.material=mesh.glassLod[0];
    }
    mesh.position.copy(center).add(b.origin);mesh.userData.staticGround=b.ground;
    if(plateId)mesh.userData.plateId=plateId;
    stage.add(mesh);
  }
  for(const o of separate){
    const copy=o.clone(false);o.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
    if(plateId)copy.userData.plateId=plateId;
    stage.add(copy);
  }
}
export function buildWorkshopMeshes(T,stage,own,layout,devices,doc){
  if(!layout?.workshopParts?.length)return;
  const localVisits=new Set();
  for(const place of layout.places??[])for(const visit of place.exampleVisits??[]){
    if(visit.id.startsWith('workshop/')){
      try{localVisits.add(decodeURIComponent(visit.id.slice(9)));}catch{}
    }
  }
  if(layout.workshopParts.some(part=>part.community||localVisits.has(part.plateId))){
    const communities=new Map(),owners=new Map();
    for(const part of layout.workshopParts){
      const key=part.community||localVisits.has(part.plateId)?part.plateId:null;
      if(part.cityOwner)owners.set(part.plateId,part.cityOwner);
      if(!communities.has(key))communities.set(key,[]);
      const {community,...source}=part;communities.get(key).push(source);
    }
    const attached=new Map();
    for(const [id,owner] of owners){
      if(!attached.has(owner))attached.set(owner,[]);
      attached.get(owner).push(id);
    }
    for(const dock of stage.children)if(attached.has(dock.userData.cityExample))
      dock.userData.cityMembers=attached.get(dock.userData.cityExample);
    for(const [key,parts] of communities){
      const first=stage.children.length;
      buildWorkshopMeshes(T,stage,own,{workshopParts:parts},devices,doc);
      if(key)for(const root of stage.children.slice(first)){root.userData.citySource=key;root.userData.cityWorkshop=true;
        if(owners.has(key))root.userData.cityOwner=owners.get(key);}
    }
    return;
  }
  if(layout.workshopParts.some(part=>part.travel)){
    const groups=new Map();
    for(const {travel,...part} of layout.workshopParts){
      if(!groups.has(travel))groups.set(travel,[]);
      groups.get(travel).push(part);
    }
    for(const [travel,parts] of groups){
      const group=travel?new T.Group():stage;
      if(travel){group.userData.driftingCity=true;attachToCity(group.position,travel);stage.add(group);}
      buildWorkshopMeshes(T,group,own,{workshopParts:parts},devices,doc);
    }
    return;
  }
  const sources=new Map(),cache=new Map(),cabinet=cabinetBodies(T,own);
  const box=own(new T.BoxGeometry(1,1,1)),edges=own(new T.EdgesGeometry(box));
  const wire=own(new T.LineBasicMaterial({color:arcadeColors.wire,transparent:true,opacity:.36}));
  let architecture;
  function indexed(source){
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(source.vertices.flat(),3));
    geometry.setIndex(source.faces.flat());geometry.computeVertexNormals();geometry.computeBoundingBox();
    return geometry;
  }
  function build(part){
    const group=new T.Group(),[type,id,layer]=part.asset.split('/');
    const finish=Number.isInteger(part.color)?paintedFinish(part.color):null;
    if(type==='shape'){
      const defaults=shapeDefaults[id];if(!defaults)return group;
      const raw=part.color??defaults.color;
      const accents={box:arcadeColors.blue,ramp:arcadeColors.green,sphere:arcadeColors.cyan,column:arcadeColors.purple};
      const factoryPaint=tesseractLook && raw===defaults.color && !Object.hasOwn(part,'baseColor');
      const color=factoryPaint?stoneTone(raw,accents[id]):raw;
      const [w,h,d]=part.size??defaults.size,mat=own(new T.MeshStandardMaterial({color,roughness:.88,flatShading:true}));
      if(id==='box'||id==='ramp'){
        const geo=own(new T.BoxGeometry(w,h,d)),pos=geo.attributes.position,[rx,rz]=part.rise??defaults.rise??[0,0];
        for(let i=0;i<pos.count;i++){
          const x=pos.getX(i)+w/2,z=pos.getZ(i)+d/2;
          pos.setXYZ(i,x,pos.getY(i)-h/2+(id==='ramp'?rx*x/w+rz*z/d:0),z);
        }
        geo.computeVertexNormals();const mesh=new T.Mesh(geo,mat);mesh.userData.staticGround=true;group.add(mesh);
      }else{
        const geo=own(id==='sphere'?new T.SphereGeometry(.5,12,8):new T.CylinderGeometry(.5,.5,1,12));
        const mesh=new T.Mesh(geo,mat);mesh.scale.set(w,h,d);mesh.position.y=h/2;group.add(mesh);
      }
    }else if(type==='terrain'){
      const plate=terrainTemplate(id)??worldSpace.plates.find(row=>row.id===id);if(!plate)return group;
      const tinted=finish?{...plate,color:tesseractLook?part.color:mixSwatches(finish.enamel,finish.accent,.45)}:plate;
      buildPaving(T,group,own,{plates:[tinted],paving:finish?[finish.dark,finish.enamel,finish.enamel,finish.edge]:undefined});
      if(plate.supercutId)buildHollowCutDetails(T,group,own,[plate]);
      for(const m of group.children){m.position.x-=Math.round(plate.minX);m.position.y+=court.floor-Math.round(court.floor-plate.floor);m.position.z-=Math.round(plate.minZ);}
    }else if(type==='court'){
      architecture??=captureCourt(T,own);
      const element=architecture[Number(id)];if(!element)return group;
      const object=element.clone();
      if(finish)object.traverse(piece=>{
        if(!piece.material?.color)return;
        const mat=own(piece.material.clone()),source=mat.color;
        const light=.25*source.r+.50*source.g+.25*source.b;
        mat.color.setHex(mixSwatches(finish.shadow,finish.accent,Math.min(1,light*1.55)));
        piece.material=mat;
      });
      object.position.x-=Math.round(object.position.x);object.position.y+=court.floor-Math.round(object.position.y+court.floor);
      object.position.z-=Math.round(object.position.z);group.add(object);
    }else if(type==='cabinet'){
      const original=devices.find(row=>row.id===id);if(!original)return group;
      const device=finish?{...original,color:part.color}:original;
      const small=device.kind==='handheld';
      if(layer==='body'){
        group.add(cabinet(device,true,finish));
        if(device.form==='cockpit')group.add(cockpitBody(T,own,device,finish??undefined));
      }
      if(layer==='glass'){
        const tint=finish?own(wire.clone()):wire;
        if(finish)tint.color.setHex(mixSwatches(arcadeColors.wire,finish.lamp,.32));
        for(const [x,y,z,w,h,d] of cabinetGlass(small)){
          const mesh=new T.LineSegments(edges,tint);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);group.add(mesh);
        }
      }
      if(layer==='screen'){
        const mesh=new T.Mesh(own(new T.PlaneGeometry(1,1)),cabinetArtwork(T,doc,device,own)),width=small?29:37;
        mesh.scale.set(width,width/cabinetScreenAspect,1);mesh.position.set(0,small?49:75,12.22);group.add(mesh);
      }
    }else if(type==='landmark'){
      const target=WORLD_PLACES.find(row=>row.id===id);if(!target)return group;
      const object=buildLandmark(T,{...target,x:0,y:0,z:0,color:finish?swatchCss(finish.accent):target.color},own);
      for(const child of object.children.slice())if(Boolean(child.isSprite)!==(layer==='label'))object.remove(child);
      group.add(object);
    }
    return group;
  }
  for(const part of layout.workshopParts){
    if(part.mesh){
      const key=JSON.stringify([part.mesh,part.detail,part.color]);
      let template=cache.get(key);
      if(!template){
        template={base:indexed(part.mesh),detail:part.detail?indexed(part.detail):null,
          material:own(new T.MeshStandardMaterial({color:part.color??0x637b8a,roughness:.88,flatShading:true,side:T.DoubleSide}))};
        cache.set(key,template);
      }
      // Keep the indexed physical mesh intact. A painted replacement shares
      // its bounds and transform, and can be selected separately per observer.
      const mesh=new T.Mesh(template.base,template.material);
      rememberWorkshopMesh(mesh,part);
      if(part.plateId)mesh.userData.plateId=part.plateId;
      if(template.detail){
        const placement=part.placement??[part.x,part.y,part.z].join(',');
        const key='workshop/'+(part.plateId??'local')+'/'+placement+'/'+(part.serial??0);
        mesh.workshopLod={...template,key,label:'Workshop mesh · '+placement+' / '+(part.serial??0),
          defaultMetres:part.lodMetres??WORKSHOP_DETAIL_METRES};
      }
      mesh.position.set(part.x,part.y-court.floor,part.z);mesh.rotation.y=part.turn*Math.PI/2;
      stage.add(mesh);continue;
    }
    const key=JSON.stringify([part.asset,part.size,part.rise,part.color,Object.hasOwn(part,'baseColor')]);
    if(!cache.has(key))cache.set(key,build(part));
    const group=cache.get(key).clone(true);
    group.position.set(part.x,part.y-court.floor,part.z);group.rotation.y=part.turn*Math.PI/2;
    // Pieces sharing paint and a spatial bin may still travel or promote independently.
    if(!sources.has(part.plateId))sources.set(part.plateId,new T.Group());
    sources.get(part.plateId).add(group);
  }
  for(const [plateId,source] of sources)mergeStatic(T,source,stage,own,plateId);
}
