import {actorSceneTriangles,createNativeActorLight} from './actor-light-probes.js';
import {arcadeColors} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';
import {demoLightTiles} from './demo-light-tiles.js';
import {authoredSurfaceProgram} from './near-field-pass.js?v=bd36c08648c5';
import {lightRevision,BOUNCE_REACH} from './light-revision.js';
import {plateFloorAt,plateContains,supportBelow} from './tectonic-plates.js';
import {getLightExchange,lightingTrafficHeld} from './light-exchange.js';
import {addLightVote,lightInk} from './light-votes.js';
import {TERRAIN_CELL_SIZE,TERRAIN_CELLS} from './courtyard-catalog.js';

const preference='max.world.bounce-lighting.v1';
export const lightingModes=[['auto','Automatic · baked scene lighting'],['off','Off'],['demo','Demo lighting (local)'],['receive','Use saved lighting'],['contribute','Use and improve lighting']];
let mode='auto';
try{const saved=localStorage.getItem(preference);if(lightingModes.some(([id])=>id===saved))mode=saved;}catch{}
export const lightingMode=()=>mode;
export function setLightingMode(value){
  if(!lightingModes.some(([id])=>id===value))return;
  mode=value;
  try{localStorage.setItem(preference,value);}catch{}
  if(value!=='auto')getLightExchange().setMode(value==='demo'?'off':value);
}

// Each stored nibble names the measured incoming hue at a receiver.
const colors=[0,...Object.values(arcadeColors)];

// Saved samples use the full shared palette. Local display settings only
// change the swatch selected when baking the measured light onto vertices.
const inkOrder=['neutral','blue','red','green','wire','yellow','purple','cyan','orange','cave','ambient']
  .map(name=>colors.indexOf(arcadeColors[name]));
const paletteKey='max.world.bounce-palette.v1';
export const maxBounceColors=inkOrder.length;
let paletteSize=maxBounceColors,displayFinishes=colors;
export const bouncePaletteSize=()=>paletteSize;
function selectPalette(size){
  if(!Number.isInteger(size) || size<1 || size>maxBounceColors)return false;
  paletteSize=size;
  const allowed=inkOrder.slice(0,size);
  function distance(a,b){
    return ((a>>16)-(b>>16))**2+(((a>>8)&255)-((b>>8)&255))**2+((a&255)-(b&255))**2;
  }
  displayFinishes=colors.map(color=>colors[allowed.reduce((best,id)=>
    distance(colors[id],color)<distance(colors[best],color)?id:best)]);
  return true;
}
try{selectPalette(Number(globalThis.localStorage.getItem(paletteKey)));}catch{}
export function setBouncePaletteSize(size){
  if(!selectPalette(size))return false;
  try{globalThis.localStorage.setItem(paletteKey,String(size));}catch{}
  return true;
}
export function completeLightNeighborhood(plate,space){
  if(!space.terrainPreview)return true;
  const owners=space.installedTerrainOwners;
  if(!owners)return false;
  const cell=value=>Math.floor(value/TERRAIN_CELL_SIZE);
  for(let x=cell(plate.minX-BOUNCE_REACH);x<=cell(plate.maxX+BOUNCE_REACH);x++)
    for(let z=cell(plate.minZ-BOUNCE_REACH);z<=cell(plate.maxZ+BOUNCE_REACH);z++)
      for(const owner of TERRAIN_CELLS[x+','+z]??[])if(!owners.has(owner))return false;
  return true;
}
export function nearestBounceInk(color){
  const peak=Math.max(color.r,color.g,color.b);
  if(peak<=.003)return 0;
  const r=color.r/peak,g=color.g/peak,b=color.b/peak;
  let score=Infinity,choice=1;
  for(let i=1;i<colors.length;i++){
    const c=colors[i],cr=c>>16,cg=(c>>8)&255,cb=c&255,k=Math.max(cr,cg,cb);
    const distance=(r-cr/k)**2+(g-cg/k)**2+(b-cb/k)**2+.17*(peak-k/255)**2;
    if(distance<score){score=distance;choice=i;}
  }
  return choice;
}

// Live observations and the offline demo bake use the same 32 directions.
export function bounceDirection(vector,direction){
  const height=(direction+.5)/32,angle=direction*2.399963229728653;
  const radial=Math.sqrt(1-height);
  return vector.set(Math.cos(angle)*radial,Math.sqrt(height),Math.sin(angle)*radial);
}

// Store incident light on the mesh vertices. Positions, normals, authored paint
// and triangle boundaries stay intact. WebGL interpolates these colors directly.
function bakeGeometry(T,geometry,base,worldMatrix,plate,quadrants){
  const result=geometry.clone(),position=geometry.attributes.position;
  const baseColors=base.vertexColors && geometry.attributes.color;
  const paint=new Float32Array(3*position.count),point=new T.Vector3();
  const hues=quadrants.map(index=>new T.Color(index?displayFinishes[index]:0));
  const lo=new T.Color(),hi=new T.Color(),reflectance=new T.Color();
  for(let i=0;i<position.count;i++){
    point.fromBufferAttribute(position,i).applyMatrix4(worldMatrix);
    // Receiver samples are centered in the four quadrants. Extend the closest
    // sample to the plate edge and blend the measured irradiance between centers.
    const u=Math.min(1,Math.max(0,2*(point.x-plate.minX)/(plate.maxX-plate.minX)-.5));
    const v=Math.min(1,Math.max(0,2*(point.z-plate.minZ)/(plate.maxZ-plate.minZ)-.5));
    lo.copy(hues[0]).lerp(hues[1],u).lerp(hi.copy(hues[2]).lerp(hues[3],u),v);
    if(baseColors)reflectance.fromBufferAttribute(baseColors,i);else reflectance.setRGB(1,1,1);
    paint[3*i]=reflectance.r*(1+.55*lo.r);
    paint[3*i+1]=reflectance.g*(1+.55*lo.g);
    paint[3*i+2]=reflectance.b*(1+.55*lo.b);
  }
  result.setAttribute('color',new T.BufferAttribute(paint,3));
  return result;
}

// Sample static geometry with the same signed ray tests on either backend.
// The draw loop only reads the baked vertex colors after a survey completes.
export function createBounceLighting(T,{exchange=getLightExchange,settings=lightingMode,actorLighting=false,fetchNative=null}={}){
  let mapRef=null,stageRef=null,previousMode='off',last=-Infinity,position=0,phase=Math.floor(Math.random()*32);
  let displayedPalette=paletteSize,bakedDemo=false;
  let plates=new Map(),meshes=new Map(),pending=[],wide=[],rayId=0,demoQueue=[];
  const measuredLook=getArcadeLook()==='tesseract';
  const cells=new Map(),worldBounds=new T.Box3(),cell=v=>Math.floor(v/512);
  const receiverOf=new WeakMap(),indexedCells=new WeakMap();
  const applied=new Map(),revisions=new Map(),localSurveys=new Map(),actorProbes=new Map();
  let lastProbe=-Infinity,heldProbe=null;
  const native=actorLighting && fetchNative && createNativeActorLight(T,fetchNative,point=>actorSceneTriangles(T,point,neighbors));
  const caster=new T.Raycaster(),at=new T.Vector3(),tint=new T.Color(),vertexColor=new T.Color();
  caster.layers.enableAll();
  function markCaptureRoots(object,delta){
    for(let owner=object;owner && owner!==stageRef;owner=owner.parent){
      owner.bounceSurfaceCount=(owner.bounceSurfaceCount??0)+delta;
      owner.bounceEdition=(owner.bounceEdition??0)+1;
    }
  }
  function release(id){
    const entry=applied.get(id);
    if(!entry)return;
    for(const [object,source] of entry.originals){
      if(object.geometry===source.lit)object.geometry=source.geometry;
      if(object.material===entry.materials.get(source.material))object.material=source.material;
      delete object.bounceLightBake;
      source.lit.dispose();
      markCaptureRoots(object,-1);
    }
    for(const material of entry.materials.values())material.dispose();
    applied.delete(id);
  }
  function clear(){
    native?.clear?.();
    for(const id of applied.keys())release(id);
    cells.clear();worldBounds.makeEmpty();wide=[];pending=[];demoQueue=[];plates.clear();meshes.clear();revisions.clear();localSurveys.clear();actorProbes.clear();lastProbe=-Infinity;heldProbe=null;mapRef=stageRef=null;last=-Infinity;
  }
  function index(source,stage,local){
    clear();mapRef=source;stageRef=stage;bakedDemo=local;
    plates=new Map(mapRef.map(p=>[p.id,p]));
    if(local)demoQueue=Object.keys(demoLightTiles).filter(id=>plates.has(id) && lightRevision(plates.get(id))===demoLightTiles[id][0]);
    pending.push({children:stage.children.slice(),index:0,support:null});
  }
  function indexSlice(map){
    const until=performance.now()+1;
    for(let n=0;pending.length && n<96 && performance.now()<until;n++){
      const item=pending.at(-1);
      if(item.index>=item.children.length){pending.pop();continue;}
      const object=item.children[item.index++],data=object.userData;
      if(!object.parent || data.driftingCity || data.translatedActivity || data.plateOccupant || data.terrainPreview)continue;
      let support=plates.get(data.plateId)??item.support;
      if(data.cabinetId || data.landmarkId){
        object.getWorldPosition(at);
        support=supportBelow(map,{x:at.x,y:-at.y-.1,z:at.z});
      }
      if(object.children.length)pending.push({children:object.children,index:0,support});
      // A cabinet screen starts as solid backing and can switch to a live
      // feed or a colorless pixel shader after indexing. Only its housing
      // belongs to the static lighting survey.
      if(!object.isMesh || data.cabinetPane || !object.geometry?.attributes.position || !object.material?.color)continue;
      const p=plates.get(data.plateId)??support;
      if(!p || p.drifting || p.dynamic || p.continuouslyDynamic || !plates.has(p.id))continue;
      const geometry=object.geometry;
      object.updateWorldMatrix(true,false);
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const box=geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
      {
        const itemBounds={object,plate:data.surveySurface||data.staticGround?p:null,box,ray:0};
        worldBounds.union(box);
        const x0=cell(box.min.x),x1=cell(box.max.x),z0=cell(box.min.z),z1=cell(box.max.z);
        const bins=[];indexedCells.set(object,{bins,itemBounds});
        if((x1-x0+1)*(z1-z0+1)>64){wide.push(itemBounds);bins.push(wide);}
        else for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          const key=x+','+z;
          if(!cells.has(key))cells.set(key,[]);
          const bin=cells.get(key);bin.push(itemBounds);bins.push(bin);
        }
      }
      if(p.maxX>p.minX && p.maxZ>p.minZ && !object.workshopLod && !object.glassLod &&
          !object.material.map && !object.material.isShaderMaterial && !object.terrainMarking && !data.terrainPreview){
        receiverOf.set(object,p);
        if(!meshes.has(p.id))meshes.set(p.id,[]);
        meshes.get(p.id).push(object);
      }
    }
  }
  function removeTerrain(objects){
    if(!stageRef)return;
    for(const object of objects){
      const p=receiverOf.get(object),index=indexedCells.get(object);
      if(p){
        release(p.id);receiverOf.delete(object);
        const surfaces=meshes.get(p.id);
        if(surfaces){const i=surfaces.indexOf(object);if(i>=0)surfaces.splice(i,1);if(!surfaces.length)meshes.delete(p.id);}
        localSurveys.delete(p.id);revisions.delete(p.id);
      }
      if(index){
        for(const bin of index.bins){const i=bin.indexOf(index.itemBounds);if(i>=0)bin.splice(i,1);}
        indexedCells.delete(object);
      }
    }
  }
  function updateTerrain(space,objects){
    if(!stageRef)return;
    mapRef=space.plates;plates=new Map(mapRef.map(p=>[p.id,p]));
    if(objects.length){
      pending.push({children:objects,index:0,support:null});
      if(bakedDemo){
        const addedIds=new Set(objects.map(object=>object.userData.plateId));
        for(const id of addedIds)if(demoLightTiles[id] && plates.has(id) && lightRevision(plates.get(id))===demoLightTiles[id][0] && !demoQueue.includes(id))demoQueue.push(id);
      }
    }
    native?.clear?.();actorProbes.clear();heldProbe=null;lastProbe=-Infinity;
  }
  function neighbors(center,radius){
    const items=new Set(wide);
    for(let x=cell(center.x-radius);x<=cell(center.x+radius);x++){
      for(let z=cell(center.z-radius);z<=cell(center.z+radius);z++){
        for(const item of cells.get(x+','+z)??[])items.add(item);
      }
    }
    return [...items];
  }
  const lightSource=object=>object.bounceLightBake?.originals.get(object)??object.environmentLod??object;
  function firstHit(omit){
    const {origin,direction}=caster.ray;
    if(worldBounds.isEmpty() || !caster.ray.intersectBox(worldBounds,at))return null;
    const entry=worldBounds.containsPoint(origin)?0:origin.distanceTo(at);
    if(entry>caster.far)return null;
    let nearest=null,limit=caster.far;
    for(const axis of ['x','y','z'])if(direction[axis]){
      const edge=direction[axis]>0?worldBounds.max:worldBounds.min;
      limit=Math.min(limit,(edge[axis]-origin[axis])/direction[axis]+.001);
    }
    rayId++;
    function visit(item){
      if(item.ray===rayId)return;
      item.ray=rayId;
      const {object,box}=item;
      if((omit && item.plate===omit) || !object.visible || !object.material?.visible)return;
      if(!caster.ray.intersectBox(box,at) || (!box.containsPoint(origin) && at.distanceTo(origin)>limit))return;
      // Material changes can outlive the index. Reject a non-pigmented
      // source before shortening the ray, so a wall behind it still counts.
      if(!lightSource(object).material?.color)return;
      const hits=caster.intersectObject(object,false);
      if(hits.length && hits[0].distance<limit){nearest=hits[0];limit=nearest.distance;}
    }
    for(const item of wide)visit(item);
    const dx=Math.sign(direction.x),dz=Math.sign(direction.z);
    let x=cell(origin.x+entry*direction.x),z=cell(origin.z+entry*direction.z);
    let tx=dx?((x+Number(dx>0))*512-origin.x)/direction.x:Infinity;
    let tz=dz?((z+Number(dz>0))*512-origin.z)/direction.z:Infinity;
    const stepX=dx?512/Math.abs(direction.x):Infinity,stepZ=dz?512/Math.abs(direction.z):Infinity;
    while(true){
      const bucket=cells.get(x+','+z);
      if(bucket)for(const item of bucket)visit(item);
      if(Math.min(tx,tz)>limit)break;
      if(tx<=tz){x+=dx;tx+=stepX;}else{z+=dz;tz+=stepZ;}
    }
    return nearest;
  }
  function hitColor(hit){
    const object=hit.object;
    const {material,geometry}=lightSource(object);
    tint.copy(material.color);
    if(material.vertexColors && geometry.attributes.color && hit.face)
      tint.multiply(vertexColor.fromBufferAttribute(geometry.attributes.color,hit.face.a));
    return tint;
  }
  function sample(p,direction){
    bounceDirection(caster.ray.direction,direction);
    caster.near=.01;caster.far=BOUNCE_REACH;
    return Array.from({length:4},(_,sector)=>{
      const x=p.minX+((sector%2+.5)/2)*(p.maxX-p.minX),z=p.minZ+((Math.floor(sector/2)+.5)/2)*(p.maxZ-p.minZ);
      if(!plateContains(p,x,z))return 0;
      const elevation=p.receiverFloors ? Math.min(...p.receiverFloors.filter(f=>plateContains(f,x,z)).map(f=>plateFloorAt(f,x,z))) : plateFloorAt(p,x,z);
      if(!Number.isFinite(elevation))return 0;
      caster.ray.origin.set(x,-elevation+.1,z);
      const hit=firstHit(p);
      if(!hit)return 0;
      return nearestBounceInk(hitColor(hit));
    });
  }
  function apply(p,record){
    const previous=applied.get(p.id),key=record.quadrants.join(',');
    if(previous?.key===key)return;
    release(p.id);
    if(!record.quadrants.some(Boolean))return;
    if(applied.size>=64)release(applied.keys().next().value);
    const entry={key,quadrants:[...record.quadrants],materials:new Map(),originals:new Map(),plate:p};
    for(const object of meshes.get(p.id)){
      const {material,geometry}=lightSource(object);
      if(!material?.color || material.map || material.isShaderMaterial)continue;
      if(!entry.materials.has(material)){
        const lit=material.clone();
        lit.vertexColors=true;
        const program=authoredSurfaceProgram(material);
        lit.onBeforeCompile=program.compile;
        lit.customProgramCacheKey=()=>program.key;
        entry.materials.set(material,lit);
      }
      const lit=bakeGeometry(T,geometry,material,object.matrixWorld,p,record.quadrants);
      entry.originals.set(object,{geometry,material,lit});
      if(object.environmentLod)object.environmentLod.active=false;
      object.geometry=lit;object.material=entry.materials.get(material);
      object.bounceLightBake=entry;
      markCaptureRoots(object,1);
    }
    applied.set(p.id,entry);
  }
  function frame(map,stage,camera,now,displayGap,inDemo=false){
    if(displayedPalette!==paletteSize){clear();displayedPalette=paletteSize;}
    const mode=settings();
    const local=mode==='demo' || mode==='auto';
    if(mode!==previousMode){
      if(local || previousMode==='demo' || previousMode==='auto')clear();
      if(mode==='receive' || mode==='contribute' || previousMode==='receive' || previousMode==='contribute')exchange().setMode(local?'off':mode);
      previousMode=mode;
    }
    const courtyard=map?.id==='backup-strats',tutorial=map?.id==='engine-tutorial' && map.engineTutorial;
    const exhibit=map?.id==='cabinet-exhibit' && map.cabinetExhibit;
    const room=map?.room?.lightPlates;
    const source=exhibit?exhibit.sourcePlates:room??map?.space?.plates;
    const defaultDemo=courtyard && measuredLook && /^(courtyard)?(;terrain:[^;]*)?$/.test(map?.worldLayout?.signature??'');
    if(mode==='off' || (mode==='demo' && !inDemo) || !(courtyard || tutorial || exhibit || room) || !source?.length || !stage){
      if(stageRef)clear();
      return;
    }
    if(source!==mapRef || stage!==stageRef)index(source,stage,local && defaultDemo);
    if(pending.length){indexSlice(map);if(pending.length)return;}
    if(local && demoQueue.length){
      const id=demoQueue.shift();
      if(meshes.has(id)){
        const ink=demoLightTiles[id][1],quadrants=[0,4,8,12].map(shift=>(ink>>shift)&15);
        apply(plates.get(id),{quadrants});
      }
      return;
    }
    if((!local && lightingTrafficHeld()) || now-last<(displayGap>65?1000:200))return;
    last=now;
    // Visit screen sectors at a bounded rate, with the center first.
    const i=position++%9;
    caster.setFromCamera({x:[0,-.6,.6][i%3],y:[-.28,-.7,.25][Math.floor(i/3)]},camera);
    caster.near=camera.near;caster.far=camera.far;
    const hit=firstHit(null),p=receiverOf.get(hit?.object);
    if(!p || !meshes.has(p.id))return;
    const revision=p.lightRevision??lightRevision(p,tutorial?'engine-tutorial':undefined);
    if(local){
      if(defaultDemo && demoLightTiles[p.id]?.[0]===revision){
        if(!applied.has(p.id)){
          const ink=demoLightTiles[p.id][1];
          if(ink)apply(p,{quadrants:[0,4,8,12].map(shift=>(ink>>shift)&15)});
        }
        return;
      }
      if(courtyard && !completeLightNeighborhood(p,map.space))return;
      let survey=localSurveys.get(p.id);
      if(survey?.revision!==revision){
        release(p.id);survey={revision,direction:0,votes:new Uint8Array(48)};localSurveys.set(p.id,survey);
      }
      if(survey.direction<32){
        const bins=sample(p,survey.direction++);
        addLightVote(survey.votes,bins.reduce((v,ink,i)=>v|(ink<<(4*i)),0));
        if(survey.direction===32)survey.ink=lightInk(survey.votes);
      }
      if(survey.ink!==undefined)apply(p,{quadrants:[0,4,8,12].map(shift=>(survey.ink>>shift)&15)});
      return;
    }
    const client=exchange();
    if(revisions.get(p.id)!==revision){release(p.id);revisions.set(p.id,revision);}
    const plateId=tutorial?'engine-tutorial/'+p.id:p.id;
    const target={plateId,revision,position:{x:(p.minX+p.maxX)/2,z:(p.minZ+p.maxZ)/2}};
    client.see(target);
    const record=client.lookup(plateId,revision);
    if(record?.quadrants)apply(p,record);
    if(mode!=='contribute' || exhibit || record?.saturated || (courtyard && !completeLightNeighborhood(p,map.space)))return;
    let direction=phase++&31;
    for(let i=0;i<32 && ((record?.directions??0)>>>direction&1);i++)direction=(direction+1)&31;
    if((record?.directions??0)>>>direction&1)return;
    client.observe({...target,direction,quadrants:sample(p,direction)});
  }
  // A moving character can reuse a local irradiance probe until crossing a cell.
  // Bound new probes independently of character count and frame rate.
  function actorLight(point,now,allowCpu=true){
    if(!actorLighting || !stageRef || pending.length || previousMode==='off')return null;
    const key=[point.x,point.y,point.z].map(value=>Math.floor(value/32)).join(',');
    if(native){
      const traced=native.sample(point,key,now);
      if(traced)return traced;
    }
    if(!allowCpu)return heldProbe;
    if(actorProbes.has(key)){heldProbe=actorProbes.get(key);return heldProbe;}
    if(now-lastProbe<120)return heldProbe;
    lastProbe=now;
    const light=new T.Color(1,1,1);
    caster.ray.origin.copy(point);caster.near=.05;caster.far=BOUNCE_REACH;
    for(const [x,y,z] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){
      caster.ray.direction.set(x,y,z);
      const hit=firstHit(null);
      if(hit){
        const power=(1-hit.distance/BOUNCE_REACH)*.55/6,source=hitColor(hit);
        light.r+=power*source.r;light.g+=power*source.g;light.b+=power*source.b;
      }
    }
    if(actorProbes.size>=128)actorProbes.delete(actorProbes.keys().next().value);
    actorProbes.set(key,light);heldProbe=light;
    return light;
  }
  return {frame,clear,removeTerrain,updateTerrain,actorLight,inspect:()=>native?native.inspect():{backend:actorLighting?'cpu-rays':'off'}};
}
