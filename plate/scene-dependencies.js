import {sceneEnvironment} from './scene-environment.js';
import {matchesEnvironment} from './world-drive-history.js';
import {activityMapId} from './activities-world.js?v=local-world-20261202-2';
import {resolveWorkshopPackage} from './workshop-package.js';
import {expandWorkshopParts} from './workshop-parts.js';
import {composeWorkshop,createPieceLibrary} from './plate-workshop.js';
import {replayDigest} from './replay-digest.js';
import {PLATE_DEVICES} from './plate-devices.js';
import {worldSpace,WORLD_PLACES,workshopSlabs} from './world-landmarks.js';
import {MOVEMENT_COMPONENTS} from './plate-movement.js';
import {resolvePinSet} from './minimap-pins.js';
import {prepareSavedTerrain,terrainTemplate} from './courtyard-stream.js';

const hub='backup-strats';
const fingerprint=value=>replayDigest(JSON.stringify(value));
const sceneMap=app=>app.room==='world'?hub:activityMapId(app.room);
const layoutKey=app=>fingerprint([app.room,app.linkPlates,app.support,app.cityTick,app.cityRoutes,
  app.museumRoutes,app.cityTectonics,app.platePresences?.roster]);
const keyOf=row=>(row?.community?'community/':'')+row?.packet?.source?.id;
const terrain=new Set(workshopSlabs.map(p=>p.id)),builtIn=new Set(worldSpace.plates.map(p=>p.id));
let architecture;
function checkAsset(asset,plate){
  const [type,id]=asset.split('/');
  if(type==='shape')return;
  if(type==='terrain' && terrain.has(id))return;
  if(type==='cabinet' && PLATE_DEVICES.some(d=>d.id===id))return;
  if(type==='landmark' && WORLD_PLACES.some(p=>p.id===id))return;
  if(type==='court' && globalThis.THREE){
    architecture??=new Set(createPieceLibrary(PLATE_DEVICES,globalThis.THREE).entries.map(e=>e.id));
    if(architecture.has(asset))return;
  }
  throw Error('Missing asset '+asset+' on workshop plate '+plate+'.');
}
function component(source){
  if(typeof source==='string' && Object.hasOwn(MOVEMENT_COMPONENTS,source))
    return {id:source,revision:fingerprint(MOVEMENT_COMPONENTS[source])};
  return {id:source?.id??source?.name,revision:fingerprint(source),external:true};
}
export {sceneMap,layoutKey,keyOf as workshopSourceKey,component as movementReference,fingerprint as sceneDigest};
// Early v1 files bind the entire pin packet in a single digest. Also keep
// per-pin revisions on new scenes so a missing pin can be named exactly.
export const dependencyContent=m=>fingerprint([m.workshop,m.gravity,m.movement,
  m.pinReferences===undefined?m.pins:[m.layout,m.pinReferences]]);
export const sceneGeometryRevision=m=>fingerprint([m.environment,m.layout,m.workshop,m.gravity]);
export function pinReferences(packet,m){
  return {mapId:packet.mapId,angle:packet.angle,revision:fingerprint(packet),geometry:sceneGeometryRevision(m),
    entries:packet.pins.map(pin=>({id:pin.id,revision:fingerprint(pin)}))};
}
export function resolveScenePins(m,mapId){
  const refs=m.pinReferences;
  if(refs===undefined)return m.pins===undefined?null:resolvePinSet(m.pins,mapId);
  if(!refs || refs.mapId!==mapId || !Array.isArray(refs.entries))throw Error('Invalid pin references for '+mapId+'.');
  if(m.pins===undefined)throw Error('Missing pin set for '+mapId+' · '+refs.revision+'.');
  const packet=resolvePinSet(m.pins,mapId);
  if(packet.angle!==refs.angle)throw Error('Changed pin display angle for '+mapId+' · expected '+refs.angle+'.');
  const actual=new Map(packet.pins.map(pin=>[pin.id,pin]));
  for(const ref of refs.entries){
    const pin=actual.get(ref?.id);
    if(!pin)throw Error('Missing or duplicate pin '+ref?.id+' · '+mapId+'.');
    if(fingerprint(pin)!==ref.revision)throw Error('Changed pin '+ref.id+' · expected '+ref.revision+'.');
    actual.delete(ref.id);
  }
  if(actual.size)throw Error('Unreferenced pin '+actual.keys().next().value+'.');
  if(fingerprint(packet)!==refs.revision || fingerprint(m.pins)!==refs.revision)
    throw Error('Changed pin set for '+mapId+' · expected '+refs.revision+'.');
  return packet;
}

// Inspection and scene installation must agree on the exact package and assets.
export function resolveWorkshopReference(ref,row,templates=new Set()){
  const id=ref?.id;
  if(!row)throw Error('Missing workshop plate '+id+'.');
  if(fingerprint(row)!==ref.revision)throw Error('Changed workshop plate '+id+' · expected '+ref.revision+'.');
  let doc;
  try{doc=resolveWorkshopPackage(row.packet);}
  catch(error){throw Error('Invalid workshop plate '+id+' · '+error.message);}
  const meta=row.community;
  if(meta && (typeof meta.title!=='string'||!Number.isSafeInteger(meta.ordinal)||
     (meta.handle!=null && typeof meta.handle!=='string')))throw Error('Invalid community reference for '+id+'.');
  // Unplaced library entries stay portable without requiring the editor
  // to load an unused terrain tile into the active courtyard.
  const placed=expandWorkshopParts(doc,meta);
  for(const part of placed){
    checkAsset(part.asset,id);
    if(part.asset.startsWith('terrain/') && !builtIn.has(part.asset.slice(8)))templates.add(part.asset.slice(8));
  }
  return placed;
}
// Resume reuses the resolved packet. A device export is a new packet even
// when its pins match, so it must not inherit a saved replacement's history.
const restoredPinSources=new WeakMap();
export function captureSceneDependencies(app,{packages,parts,movement,gravity,pins}){
  const mapId=sceneMap(app);
  if(!mapId)throw Error('Unavailable scene map for room '+app.room+'.');
  const plates=structuredClone(packages);
  const manifest={format:'max-scene-dependencies',version:1,environment:sceneEnvironment(mapId),
    layout:layoutKey(app),movement:component(movement),gravity,
    workshop:plates.map(row=>({id:keyOf(row),revision:fingerprint(row)})),plates,
    ...(pins?{pins:resolvePinSet(pins,mapId)}:{})};
  if(manifest.pins){
    const refs=pinReferences(manifest.pins,manifest),source=restoredPinSources.get(pins);
    if(source?.revision===refs.revision)refs.sourceGeometry=source.geometry;
    manifest.pinReferences=refs;
  }
  const scene={app,dependencyVersion:1,dependencies:manifest};
  manifest.content=dependencyContent(manifest);
  const resolved=resolveSceneDependencies(scene);
  if(parts && fingerprint(parts)!==fingerprint(resolved.parts))
    throw Error('Workshop layout still loading. Finish loading before saving.');
  return manifest;
}
export function resolveSceneDependencies(scene,{preparing=false}={}){
  if(scene.dependencyVersion===undefined && scene.dependencies===undefined)return null;
  const m=scene.dependencies,mapId=sceneMap(scene.app);
  if(!mapId)throw Error('Unavailable scene map for room '+scene.app.room+'.');
  if(scene.dependencyVersion!==1 || m?.format!=='max-scene-dependencies' || m.version!==1)
    throw Error('Missing or unsupported scene dependency manifest.');
  if(!matchesEnvironment(m.environment,sceneEnvironment(mapId)))
    throw Error('Unavailable map '+mapId+' · recorded '+(m.environment?.mapId??'missing')+' revision '+(m.environment?.revision??'missing')+'.');
  if(m.layout!==layoutKey(scene.app))throw Error('Changed saved city or plate layout for '+mapId+'.');
  if(typeof m.gravity!=='boolean')throw Error('Missing courtyard gravity setting.');
  const move=m.movement;
  if(!move?.id || typeof move.revision!=='string' || (!move.external &&
      (!Object.hasOwn(MOVEMENT_COMPONENTS,move.id) || component(move.id).revision!==move.revision)))
    throw Error('Missing or changed movement component '+(move?.id??'unknown')+'.');
  if(!Array.isArray(m.workshop) || !Array.isArray(m.plates))throw Error('Missing workshop document list.');
  const packages=new Map(m.plates.map(row=>[keyOf(row),row]));
  const parts=[],ids=new Set(),templates=new Set();
  for(const ref of m.workshop){
    const id=ref?.id,row=packages.get(id);
    if(ids.has(id))throw Error('Duplicate workshop plate '+id+'.');
    ids.add(id);
    const placed=resolveWorkshopReference(ref,row,templates);
    parts.push(...placed);
  }
  if(ids.size!==m.plates.length)throw Error('Unreferenced or duplicate workshop document.');
  if(m.content!==dependencyContent(m))
    throw Error('Changed workshop references, gravity, movement or pin set.');
  if(!preparing)for(const id of templates)if(!terrainTemplate(id))throw Error('Missing workshop terrain '+id+'.');
  const pins=resolveScenePins(m,mapId);
  if(m.pinReferences && m.pinReferences.geometry!==sceneGeometryRevision(m))
    throw Error('Pin layout does not match the recorded map, city or workshop revisions.');
  if(m.pinReferences?.sourceGeometry)restoredPinSources.set(pins,{
    revision:m.pinReferences.revision,geometry:m.pinReferences.sourceGeometry
  });
  const serial=fingerprint(parts);
  return {parts,pins,templates:[...templates],gravity:m.gravity,packages:m.plates,
    compose:base=>composeWorkshop(base,parts,null,PLATE_DEVICES,serial),
    checkMovement(current){
      if(move.external && ((current?.id??current?.name)!==move.id || component(current).revision!==move.revision))
        throw Error('Load movement component '+move.id+' · revision '+move.revision+' before resuming.');
    },
    restoreMovement(game){
      game.setCourtyardGravity(m.gravity);
      if(!move.external)game.setMovement(move.id);
    }
  };
}
export async function prepareSceneDependencies(scene){
  const resolved=resolveSceneDependencies(scene,{preparing:true});
  if(resolved?.templates.length)await prepareSavedTerrain(resolved.templates);
  resolveSceneDependencies(scene);
}
