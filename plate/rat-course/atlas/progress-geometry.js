// Deliberate cabinet entry only. The arrival chart needs no engine imports.
// Native survey and course mounts produce fresh buffers for each view.
import {createCourtyardMap} from '../../plate-runtime.js';
import {sharedJungleWorld} from '../../shared-jungle-world.js';
import {levelOneMap} from '../level-one.js';
import {connectedGround} from './ground.js';

export function progressGround(id,mountHall){
 const source=connectedGround(levelOneMap(sharedJungleWorld(createCourtyardMap(null,true))));
 const prior=source.jungleGround.exterior;
 // Only surveyed and atlas ground. Do not bring local cities, workshop
 // geometry, installed devices, other players or their records into the Void.
 const exterior={...prior,plates:[],solids:[],roundSolids:[],populationSites:[],residentSupport:new Map()};
 const hide=new Set([...prior.plates,...prior.solids,...prior.roundSolids]);
 const ground=rows=>rows.filter(p=>!hide.has(p));
 const plates=ground(source.space.plates);
 const space={...source.space,plates,solids:ground(source.space.solids),roundSolids:ground(source.space.roundSolids),
  residentSupport:new Map(plates.map(p=>[p.id,p])),populationSites:plates};
 const model={...source.ratWorld};
 if(mountHall)model.gallery=mountHall;
 const tag='void/'+id+'/'+source.space.terrainRevision;
 return {...source,devices:[],ratWorld:model,space,sharedJungle:{...source.sharedJungle},
  jungleGround:{...source.jungleGround,exterior},worldLayout:{signature:tag,places:[],space:exterior,drifts:new Map()}};
}

export async function openRatProgress(T,{signal,mountHall}={}){
 if(signal?.aborted)return null;
 const [{mountRatTerrain},{mountRegisteredSurvey}]=await Promise.all([
  import('../terrain-mesh.js'),import('../../survey-stage.js')]);
 if(signal?.aborted)return null;
 const map=progressGround('progress',mountHall);
 const model=map.ratWorld,root=new T.Group(),resources=new Set();
 root.name='Rat Race / progress';
 const own=item=>{resources.add(item);return item;};
 const vector=({x,y,z})=>new T.Vector3(x,-y,z);
 const box=b=>new T.Box3(new T.Vector3(b.minX,-b.bottom,b.minZ),new T.Vector3(b.maxX,-b.top,b.maxZ));
 let closed=false;
 function dispose(){
  if(closed)return;
  closed=true;
  signal?.removeEventListener('abort',dispose);
  root.parent?.remove(root);
  root.clear();
  for(const item of resources)item.dispose();
  resources.clear();
 }
 function focus(n){
  if(closed||!Number.isInteger(n)||n<1||n>model.atlas.table.length)return null;
  const {entry,terminal,path,extent,adjacent}=model.atlas.table[n-1];
  return {level:n,entry:vector(entry),exit:vector(terminal),path:path.map(vector),
   bounds:box(extent),adjacent:adjacent.slice()};
 }
 try{
  const terrain=mountRatTerrain(T,root,own,model);
  if(!mountRegisteredSurvey(T,root,own,map.sharedJungle,false,true))throw Error('Missing Jungle survey');
  const hall=terrain.gallery;
  root.updateMatrixWorld(true);
  if(signal?.aborted){dispose();return null;}
  signal?.addEventListener('abort',dispose,{once:true});
  return {root,bounds:box(model.extent),focus,dispose,counts:{
   courses:model.courses.length,plates:model.pieces.length,terrainFaces:terrain.faces,
   throughContacts:model.atlas.stops.length,miniatures:hall?.copies??0}};
 }catch(error){
  dispose();
  throw error;
 }
}
