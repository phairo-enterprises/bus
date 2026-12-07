import {arcadeColors,courtyardFinish} from './arcade-palette.js';
import {getArcadeLook} from './arcade-look.js';
import {demoLightTiles} from './demo-light-tiles.js';
import {lightRevision,BOUNCE_REACH} from './light-revision.js';
import {plateFloorAt,plateContains,supportBelow} from './tectonic-plates.js';
import {getLightExchange,lightingTrafficHeld} from './light-exchange.js';
import {textureTriangle} from './canvas-panorama.js';
import {TERRAIN_CELL_SIZE,TERRAIN_CELLS} from './courtyard-catalog.js';
import {authoredSurfaceProgram,depthPreservingHook} from './near-field-pass.js?v=bd36c08648c5';

const preference='max.world.bounce-lighting.v1';
export const lightingModes=[['auto','Automatic · share lighting during play'],['off','Off'],['demo','Demo lighting (local)'],['receive','Use saved lighting'],['contribute','Use and improve lighting']];
let mode='auto';
try{const saved=localStorage.getItem(preference);if(lightingModes.some(([id])=>id===saved))mode=saved;}catch{}
export const lightingMode=()=>mode;
export function setLightingMode(value){
  if(!lightingModes.some(([id])=>id===value))return;
  mode=value;
  try{localStorage.setItem(preference,value);}catch{}
  if(value!=='auto')getLightExchange().setMode(value==='demo'?'off':value);
}

// Four categorical votes fit in two bytes. Their visible ink is chosen from
// the same enamel finishes as cabinets. The undisturbed pixels retain their
// original surface, including markings and transparent area.
const colors=[0,...Object.values(arcadeColors)];
const finishes=colors.map(c=>courtyardFinish(c).enamel);
// Saved samples use the full shared palette. Local display settings only
// change the swatch selected when rebuilding the texture from those samples.
const inkOrder=['neutral','blue','red','green','wire','yellow','purple','cyan','orange','cave','ambient']
  .map(name=>colors.indexOf(arcadeColors[name]));
const paletteKey='max.world.bounce-palette.v1';
export const maxBounceColors=inkOrder.length;
let paletteSize=maxBounceColors,displayFinishes=finishes;
export const bouncePaletteSize=()=>paletteSize;
function selectPalette(size){
  if(!Number.isInteger(size) || size<1 || size>maxBounceColors)return false;
  paletteSize=size;
  const allowed=inkOrder.slice(0,size);
  function distance(a,b){
    return ((a>>16)-(b>>16))**2+(((a>>8)&255)-((b>>8)&255))**2+((a&255)-(b&255))**2;
  }
  displayFinishes=colors.map(color=>finishes[allowed.reduce((best,id)=>
    distance(colors[id],color)<distance(colors[best],color)?id:best)]);
  return true;
}
try{selectPalette(Number(globalThis.localStorage.getItem(paletteKey)));}catch{}
export function setBouncePaletteSize(size){
  if(!selectPalette(size))return false;
  try{globalThis.localStorage.setItem(paletteKey,String(size));}catch{}
  return true;
}
const pattern=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const textureSize=8;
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
export function lightPixels(quadrants){
  const rgba=new Uint8Array(textureSize*textureSize*4);
  for(let y=0;y<textureSize;y++)for(let x=0;x<textureSize;x++){
    const index=quadrants[(x>>2)+2*(y>>2)];
    if(!index || pattern[(x%4)+4*(y%4)]>=3)continue;
    const ink=displayFinishes[index],i=(y*textureSize+x)*4;
    rgba[i]=ink>>16;rgba[i+1]=(ink>>8)&255;rgba[i+2]=ink&255;rgba[i+3]=255;
  }
  return rgba;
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

function patchMaterial(T,base,tile,plate,height){
  const material=base.clone();
  material.extensions={...material.extensions,derivatives:true};
  const {compile:previous,key}=authoredSurfaceProgram(base);
  const bounds=new T.Vector4(plate.minX,plate.minZ,1/(plate.maxX-plate.minX),1/(plate.maxZ-plate.minZ));
  material.onBeforeCompile=depthPreservingHook(function(shader,renderer){
    previous.call(this,shader,renderer);
    shader.uniforms.bouncePatch={value:tile};
    shader.uniforms.bounceArea={value:bounds};
    shader.uniforms.bounceHeight={value:new T.Vector2(height.min,height.scale)};
    shader.vertexShader='uniform vec4 bounceArea; uniform vec2 bounceHeight; varying vec3 bounceUVW; varying vec3 bounceNormal; varying vec3 bounceWorld;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
        vec3 bouncePosition=(modelMatrix*vec4(transformed,1.0)).xyz;
        bounceWorld=bouncePosition;
        bounceUVW=vec3((bouncePosition.xz-bounceArea.xy)*bounceArea.zw,(bouncePosition.y-bounceHeight.x)*bounceHeight.y);
        bounceNormal=inverseTransformDirection(normalMatrix*normal,viewMatrix);`);
    shader.fragmentShader='uniform sampler2D bouncePatch; varying vec3 bounceUVW; varying vec3 bounceNormal; varying vec3 bounceWorld;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 uvw=clamp(bounceUVW,0.0,0.99999);
        vec2 uvBounce=uvw.xy;
        vec3 faceNormal=bounceNormal;
        #if defined(GL_OES_standard_derivatives) || __VERSION__ >= 300
          faceNormal=cross(dFdx(bounceWorld),dFdy(bounceWorld));
        #endif
        if(abs(faceNormal.y)<0.2*length(faceNormal)){
          if(abs(faceNormal.x)>abs(faceNormal.z))uvBounce.x=(floor(2.0*uvw.x)+uvw.z)*0.5;
          else uvBounce.y=(floor(2.0*uvw.y)+uvw.z)*0.5;
        }
        vec4 bounce=texture2D(bouncePatch,uvBounce);
        diffuseColor.rgb=mix(diffuseColor.rgb,bounce.rgb,bounce.a);`);
  },()=>previous);
  material.customProgramCacheKey=()=>key+'/palette-bounce-1';
  return material;
}

// CPU ray intersections work on WebGL and Canvas. The shader displays the
// baked result; sampling does not require driver-specific ray-tracing support.
export function createBounceLighting(T,{canvasOnly=false,document:doc,exchange=getLightExchange,settings=lightingMode}={}){
  let mapRef=null,stageRef=null,previousMode='off',last=-Infinity,position=0,phase=Math.floor(Math.random()*32);
  let displayedPalette=paletteSize;
  let plates=new Map(),meshes=new Map(),heights=new Map(),pending=[],wide=[],rayId=0,demoQueue=[];
  const measuredLook=getArcadeLook()==='tesseract';
  const cells=new Map(),worldBounds=new T.Box3(),cell=v=>Math.floor(v/512);
  const receiverOf=new WeakMap();
  const applied=new Map(),revisions=new Map();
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
    for(const [object,base] of entry.originals){
      if(entry.materials.get(base)===object.material)object.material=base;
      delete object.bounceLightTile;
      markCaptureRoots(object,-1);
    }
    for(const value of entry.materials.values())value.dispose();
    entry.texture?.dispose();applied.delete(id);
  }
  function clear(){
    for(const id of applied.keys())release(id);
    cells.clear();worldBounds.makeEmpty();wide=[];pending=[];demoQueue=[];plates.clear();meshes.clear();heights.clear();revisions.clear();mapRef=stageRef=null;last=-Infinity;
  }
  function index(source,stage,local){
    clear();mapRef=source;stageRef=stage;
    plates=new Map(mapRef.map(p=>[p.id,p]));
    if(local)demoQueue=Object.keys(demoLightTiles).filter(id=>plates.has(id) && lightRevision(plates.get(id))===demoLightTiles[id][0]);
    pending.push({children:[stage],index:0,support:null});
  }
  function indexSlice(map,local){
    const until=performance.now()+1;
    for(let n=0;pending.length && n<96 && performance.now()<until;n++){
      const item=pending.at(-1);
      if(item.index>=item.children.length){pending.pop();continue;}
      const object=item.children[item.index++],data=object.userData;
      if(data.driftingCity || data.translatedActivity || data.plateOccupant || data.terrainPreview)continue;
      let support=plates.get(data.plateId)??item.support;
      if(data.cabinetId || data.landmarkId){
        object.getWorldPosition(at);
        support=supportBelow(map,{x:at.x,y:-at.y-.1,z:at.z});
      }
      if(object.children.length)pending.push({children:object.children,index:0,support});
      if(!object.isMesh || !object.geometry?.attributes.position || !object.material.color)continue;
      const p=plates.get(data.plateId)??support;
      if(!p || p.drifting || !plates.has(p.id) || (local && !demoQueue.includes(p.id)))continue;
      const geometry=object.geometry;
      object.updateWorldMatrix(true,false);
      if(!geometry.boundingBox)geometry.computeBoundingBox();
      const box=geometry.boundingBox.clone().applyMatrix4(object.matrixWorld);
      if(!local){
        const itemBounds={object,plate:data.surveySurface||data.staticGround?p:null,box,ray:0};
        worldBounds.union(box);
        const x0=cell(box.min.x),x1=cell(box.max.x),z0=cell(box.min.z),z1=cell(box.max.z);
        if((x1-x0+1)*(z1-z0+1)>64)wide.push(itemBounds);
        else for(let x=x0;x<=x1;x++)for(let z=z0;z<=z1;z++){
          const key=x+','+z;
          if(!cells.has(key))cells.set(key,[]);
          cells.get(key).push(itemBounds);
        }
      }
      if(p.maxX>p.minX && p.maxZ>p.minZ && !object.environmentLod && !object.glassLod &&
          !object.material.map && !object.material.isShaderMaterial && !object.terrainMarking && !data.terrainPreview){
        receiverOf.set(object,p);
        if(!meshes.has(p.id))meshes.set(p.id,[]);
        meshes.get(p.id).push(object);
        const h=heights.get(p.id)??{min:Infinity,max:-Infinity};
        h.min=Math.min(h.min,box.min.y);h.max=Math.max(h.max,box.max.y);heights.set(p.id,h);
      }
    }
  }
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
      if((omit && item.plate===omit) || !object.visible || !object.material.visible)return;
      if(!caster.ray.intersectBox(box,at) || (!box.containsPoint(origin) && at.distanceTo(origin)>limit))return;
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
      const {material,geometry}=hit.object;
      tint.copy(material.color);
      if(material.vertexColors && geometry.attributes.color && hit.face)tint.multiply(vertexColor.fromBufferAttribute(geometry.attributes.color,hit.face.a));
      return nearestBounceInk(tint);
    });
  }
  function apply(p,record){
    const previous=applied.get(p.id),key=record.quadrants.join(',');
    if(previous?.key===key)return;
    release(p.id);
    if(!record.quadrants.some(Boolean))return;
    if(applied.size>=64)release(applied.keys().next().value);
    const rgba=lightPixels(record.quadrants);
    const {min,max}=heights.get(p.id),height={min,scale:1/Math.max(1,max-min)};
    const entry={key,materials:new Map(),originals:new Map(),plate:p,height};
    if(canvasOnly){
      const image=doc.createElement('canvas');image.width=image.height=textureSize;
      const ctx=image.getContext('2d'),data=ctx.createImageData(textureSize,textureSize);
      data.data.set(rgba);ctx.putImageData(data,0,0);entry.image=image;
    }else{
      entry.texture=new T.DataTexture(rgba,textureSize,textureSize,T.RGBAFormat);
      entry.texture.minFilter=entry.texture.magFilter=T.NearestFilter;
      entry.texture.generateMipmaps=false;entry.texture.needsUpdate=true;
    }
    for(const object of meshes.get(p.id)){
      const base=object.material;
      entry.originals.set(object,base);
      if(!canvasOnly){
        if(!entry.materials.has(base))entry.materials.set(base,patchMaterial(T,base,entry.texture,p,height));
        object.material=entry.materials.get(base);
      }
      object.bounceLightTile=entry;
      markCaptureRoots(object,1);
    }
    applied.set(p.id,entry);
  }
  function frame(map,stage,camera,now,displayGap,inDemo=false){
    if(displayedPalette!==paletteSize){clear();displayedPalette=paletteSize;}
    const preference=settings();
    const mode=preference==='auto'?(inDemo?'demo':'contribute'):preference;
    const local=mode==='demo';
    if(mode!==previousMode){
      if(local || previousMode==='demo')clear();
      if(mode==='receive' || mode==='contribute' || previousMode==='receive' || previousMode==='contribute')exchange().setMode(local?'off':mode);
      previousMode=mode;
    }
    const courtyard=map?.id==='backup-strats',tutorial=map?.id==='engine-tutorial' && map.engineTutorial;
    const exhibit=map?.id==='cabinet-exhibit' && map.cabinetExhibit;
    const room=map?.room?.lightPlates;
    const source=exhibit?exhibit.sourcePlates:room??map?.space?.plates;
    const defaultDemo=inDemo && courtyard && measuredLook && /^(courtyard)?(;terrain:[^;]*)?$/.test(map?.worldLayout?.signature??'');
    if(mode==='off' || (local && !defaultDemo) || !(courtyard || tutorial || exhibit || room) || !source?.length || !stage){
      if(stageRef)clear();
      return;
    }
    if(source!==mapRef || stage!==stageRef)index(source,stage,local);
    if(pending.length){indexSlice(map,local);if(pending.length)return;}
    if(local){
      const id=demoQueue.shift();
      if(meshes.has(id)){
        const ink=demoLightTiles[id][1],quadrants=[0,4,8,12].map(shift=>(ink>>shift)&15);
        apply(plates.get(id),{quadrants});
      }
      return;
    }
    if(lightingTrafficHeld() || now-last<(displayGap>65?1000:200))return;
    last=now;
    // Visit screen sectors at a bounded rate, with the center first.
    const i=position++%9;
    caster.setFromCamera({x:[0,-.6,.6][i%3],y:[-.28,-.7,.25][Math.floor(i/3)]},camera);
    caster.near=camera.near;caster.far=camera.far;
    const hit=firstHit(null),p=receiverOf.get(hit?.object);
    if(!p || !meshes.has(p.id))return;
    const revision=p.lightRevision??lightRevision(p,tutorial?'engine-tutorial':undefined),client=exchange();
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
  return {frame,clear};
}

// A vertical face occupies a line in the overhead survey. Unroll that line
// inside its existing sector using the surface height, as the shader does.
export function paintBounceTriangle(ctx,entry,a,b,c){
  const p=entry.plate;
  if(!Number.isFinite(a.wx+b.wx+c.wx+a.wz+b.wz+c.wz))return;
  const ax=b.wx-a.wx,ay=b.wy-a.wy,az=b.wz-a.wz,bx=c.wx-a.wx,by=c.wy-a.wy,bz=c.wz-a.wz;
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx;
  const wall=Math.abs(ny)<.2*Math.hypot(nx,ny,nz);
  const clamp=value=>Math.max(0,Math.min(.99999,value));
  function sample(point){
    let u=clamp((point.wx-p.minX)/(p.maxX-p.minX)),v=clamp((point.wz-p.minZ)/(p.maxZ-p.minZ));
    if(wall){
      const h=clamp((point.wy-entry.height.min)*entry.height.scale);
      if(Math.abs(nx)>Math.abs(nz))u=(Math.floor(2*u)+h)/2;
      else v=(Math.floor(2*v)+h)/2;
    }
    return {...point,u:textureSize*u,v:textureSize*v};
  }
  ctx.save();ctx.imageSmoothingEnabled=false;
  textureTriangle(ctx,entry.image,sample(a),sample(b),sample(c));ctx.restore();
}
