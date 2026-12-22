import {terrainTemplate} from './terrain-templates.js';
import {WORKSHOP_DETAIL_METRES} from './object-lod.js';
import {rememberWorkshopMesh} from './geometry-inspection.js';
import {distanceGlass} from './plate-materials.js';
import {court} from './arcade-court.js';
import {buildPaving,buildLandmark,buildHollowCutDetails,worldSpace,WORLD_PLACES} from './world-landmarks.js';
import {cabinetBodies,cabinetGlass,cabinetScreenAspect,cabinetDetail} from './cabinet-shell.js';
import {cabinetArtwork} from './court-signage.js';
import {cockpitBody} from './arcade-district.js';
import {captureCourt,shapeDefaults} from './plate-workshop.js';
import {attachToCity} from './community-assembly.js';
import {arcadeColors,paintedFinish,mixSwatches,swatchCss,stoneTone,tesseractLook} from './arcade-palette.js';

import {graphicsEdition} from './graphics-edition.js';

// Count first so even an entire plate in one spatial bin can be written
// straight into its final float arrays without resizing multi-MB JS arrays.
function* mergeStatic(T,source,stage,own,plateId){
  const batches=new Map(),separate=[],point=new T.Vector3(),normal=new T.Vector3(),center=new T.Vector3(),normalMatrix=new T.Matrix3();
  function count(object){
    const geometry=object.geometry,m=object.material;
    if(!m)return;
    if(!geometry||!geometry.attributes.position||object.isSprite||m.map||Array.isArray(m)){
      separate.push(object);return;
    }
    const line=Boolean(object.isLineSegments),ground=Boolean(object.userData.staticGround);
    object.getWorldPosition(center);
    const key=[Math.floor(center.x/928),Math.floor(center.y/928),Math.floor(center.z/928),line,ground,m.type,m.roughness,m.metalness,m.opacity,m.transparent,m.depthWrite,m.side,m.flatShading,m.polygonOffset,m.polygonOffsetFactor,m.polygonOffsetUnits,m.userData.nearGlassOpacity].join('/');
    let batch=batches.get(key);
    if(!batch){batch={line,ground,origin:center.clone(),material:m,objects:[],count:0};batches.set(key,batch);}
    batch.objects.push(object);batch.count+=geometry.index?.count??geometry.attributes.position.count;
  }
  for(const child of source.children){
    child.updateMatrixWorld(true);child.traverse(count);yield;
  }
  for(const b of batches.values()){
    if(!b.count)continue;
    const geo=own(new T.BufferGeometry()),material=own(b.material.clone());material.color.setHex(0xffffff);material.vertexColors=true;
    const attribute=()=>new T.BufferAttribute(new Float32Array(3*b.count),3);
    const points=attribute(),colors=attribute(),directions=b.line?null:attribute();
    let offset=0;
    for(const object of b.objects){
      const geometry=object.geometry,c=object.material.color;
      const {position,normal:normals,color}=geometry.attributes,index=geometry.index;
      normalMatrix.getNormalMatrix(object.matrixWorld);
      for(let i=0,n=index?.count??position.count;i<n;i++){
        const j=index?index.getX(i):i;
        // Subtract in world precision before the local vertices become float32.
        point.fromBufferAttribute(position,j).applyMatrix4(object.matrixWorld).sub(b.origin);
        points.setXYZ(offset,point.x,point.y,point.z);
        if(directions){
          if(normals)normal.fromBufferAttribute(normals,j).applyNormalMatrix(normalMatrix);else normal.set(0,1,0);
          directions.setXYZ(offset,normal.x,normal.y,normal.z);
        }
        colors.setXYZ(offset,c.r*(color?color.getX(j):1),c.g*(color?color.getY(j):1),c.b*(color?color.getZ(j):1));
        if(++offset%3072===0)yield;
      }
    }
    geo.setAttribute('position',points);geo.setAttribute('color',colors);
    if(directions)geo.setAttribute('normal',directions);
    // Match computeBoundingBox + translate, including the second normal
    // normalization. Chunk both passes even when all pieces overlap.
    const box=geo.boundingBox=new T.Box3(),range=new T.Box3();
    function slice(attr,i){return new T.BufferAttribute(attr.array.subarray(i*3,(i+3072)*3),3);}
    for(let i=0;i<b.count;i+=3072){
      box.union(range.setFromBufferAttribute(slice(points,i)));yield;
    }
    box.getCenter(center);box.makeEmpty();
    const translate=new T.Matrix4().makeTranslation(-center.x,-center.y,-center.z);
    normalMatrix.getNormalMatrix(translate);
    for(let i=0;i<b.count;i+=3072){
      const position=slice(points,i);position.applyMatrix4(translate);
      if(directions)slice(directions,i).applyNormalMatrix(normalMatrix);
      box.union(range.setFromBufferAttribute(position));yield;
    }
    points.needsUpdate=true;if(directions)directions.needsUpdate=true;
    const mesh=b.line?new T.LineSegments(geo,material):new T.Mesh(geo,material);
    const nearOpacity=material.userData.nearGlassOpacity;
    if(nearOpacity!==undefined){
      delete material.userData.nearGlassOpacity;
      material.opacity=1;material.transparent=false;material.depthWrite=true;
      mesh.glassLod=distanceGlass(material,nearOpacity,own);mesh.material=mesh.glassLod[0];
    }
    mesh.position.copy(center).add(b.origin);mesh.userData.staticGround=b.ground;
    if(plateId)mesh.userData.plateId=plateId;
    stage.add(mesh);yield;
  }
  for(const o of separate){
    const copy=o.clone(false);o.matrixWorld.decompose(copy.position,copy.quaternion,copy.scale);
    if(plateId)copy.userData.plateId=plateId;
    stage.add(copy);yield;
  }
}

// Local workshop documents are replaced on edit. Their derived geometry
// belongs to that exact projection, never to a plate ID or a shortened hash.
const preparedMeshes=new WeakMap();

// A second observer needs independent draw ranges, LOD, paint and disposal.
// As with terrain previews, only immutable attribute bytes are shared.
function* copyDisplay(T,roots,indexed,own,add){
  const copies=new Map();
  function geometry(g){
    if(!g)return null;
    if(copies.has(g))return copies.get(g);
    const clone=own(new T.BufferGeometry());copies.set(g,clone);
    const attribute=a=>new T.BufferAttribute(a.array,a.itemSize,a.normalized);
    for(const [name,a] of Object.entries(g.attributes))clone.setAttribute(name,attribute(a));
    if(g.index)clone.setIndex(attribute(g.index));
    clone.boundingBox=g.boundingBox?.clone()??null;clone.boundingSphere=g.boundingSphere?.clone()??null;
    clone.setDrawRange(g.drawRange.start,g.drawRange.count);
    for(const group of g.groups)clone.addGroup(group.start,group.count,group.materialIndex);
    return clone;
  }
  function paint(m){
    if(Array.isArray(m))return m.map(paint);
    if(copies.has(m))return copies.get(m);
    const copy=own(m.clone());copies.set(m,copy);
    if(m.map){
      if(!copies.has(m.map)){
        const texture=own(m.map.clone());texture.needsUpdate=true;copies.set(m.map,texture);
      }
      copy.map=copies.get(m.map);
    }
    return copy;
  }
  for(const source of roots){
    let object;
    if(indexed.has(source)){
      // Avoid Mesh.clone constructing and discarding a default geometry and
      // paint for every indexed occurrence in a second view.
      object=new T.Mesh(geometry(source.geometry),paint(source.material));
      object.position.copy(source.position);object.rotation.copy(source.rotation);
      if(source.userData.plateId)object.userData.plateId=source.userData.plateId;
      rememberWorkshopMesh(object,indexed.get(source));
      const lod=source.workshopLod;
      if(lod)object.workshopLod={...lod,base:object.geometry,detail:geometry(lod.detail),material:object.material};
    }else{
      object=source.clone(false);
      if(!source.isSprite)object.geometry=geometry(source.geometry);
      object.material=paint(source.material);
      if(source.glassLod)object.glassLod=source.glassLod.map(paint);
    }
    add(object);yield;
  }
}

export function* prepareWorkshopMeshes(T,parts,devices,doc,views){
  const local=parts.filter(p=>!p.community && !p.travel);
  if(!T || !local.length)return;
  const stage=new T.Group(),resources=new Set(),ready=[];
  const plan={T,parts:local,edition:graphicsEdition(),detail:cabinetDetail(),indexed:new Map(),roots:stage.children,ready};
  let complete=false;
  try{
    yield* compileMeshes(T,stage,r=>{resources.add(r);return r;},{workshopParts:local},devices,doc);
    // The builder emits the indexed pieces first in placement order.
    let i=0;
    for(const part of local)if(part.mesh)plan.indexed.set(stage.children[i++],part);
    // Prepare only the main view and sensors that are already drawing.
    for(let n=0;n<Math.min(3,views());n++){
      const view={objects:[],resources:[]};ready.push(view);
      yield* copyDisplay(T,plan.roots,plan.indexed,r=>{view.resources.push(r);return r;},object=>view.objects.push(object));
    }
    if(plan.edition!==graphicsEdition() || plan.detail!==cabinetDetail())return false;
    for(const part of local)preparedMeshes.set(part,plan);
    complete=true;return true;
  }finally{
    for(const r of resources)r.dispose();
    if(!complete)for(const view of ready)for(const r of view.resources)r.dispose();
  }
}

export function buildWorkshopMeshes(T,stage,own,layout,devices,doc){
  const job=compileMeshes(T,stage,own,layout,devices,doc);
  while(!job.next().done){}
}
function* compileMeshes(T,stage,own,layout,devices,doc){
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
      const {community,...source}=part;communities.get(key).push(community?source:part);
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
      yield* compileMeshes(T,stage,own,{workshopParts:parts},devices,doc);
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
      yield* compileMeshes(T,group,own,{workshopParts:parts},devices,doc);
    }
    return;
  }
  const plan=preparedMeshes.get(layout.workshopParts[0]);
  if(plan && plan.T===T && plan.edition===graphicsEdition() && plan.detail===cabinetDetail() &&
      layout.workshopParts.every(part=>preparedMeshes.get(part)===plan)){
    const selected=new Set(layout.workshopParts.map(part=>part.plateId));
    const expected=plan.parts.filter(part=>selected.has(part.plateId));
    const roots=plan.roots.filter(root=>selected.has(root.userData.plateId));
    if(expected.length===layout.workshopParts.length && expected.every((p,i)=>p===layout.workshopParts[i])){
      if(plan.ready.length && roots.length===plan.roots.length){
        const ready=plan.ready.pop();
        for(const r of ready.resources)own(r);
        for(const object of ready.objects)stage.add(object);
      }else{
        yield* copyDisplay(T,roots,plan.indexed,own,object=>stage.add(object));
      }
      return;
    }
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
      stage.add(mesh);yield;continue;
    }
    const key=JSON.stringify([part.asset,part.size,part.rise,part.color,Object.hasOwn(part,'baseColor')]);
    if(!cache.has(key))cache.set(key,build(part));
    const group=cache.get(key).clone(true);
    group.position.set(part.x,part.y-court.floor,part.z);group.rotation.y=part.turn*Math.PI/2;
    // Pieces sharing paint and a spatial bin may still travel or promote independently.
    if(!sources.has(part.plateId))sources.set(part.plateId,new T.Group());
    sources.get(part.plateId).add(group);yield;
  }
  for(const [plateId,source] of sources)yield* mergeStatic(T,source,stage,own,plateId);
}
