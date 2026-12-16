// Deliberate cabinet entry only. The arrival chart needs no engine imports.
// Native survey and course mounts produce fresh buffers for each view.
import {createCourtyardMap} from '../../plate-runtime.js';
import {sharedJungleWorld} from '../../shared-jungle-world.js';
import {levelOneMap} from '../level-one.js';
import {connectedGround} from './ground.js';
import {buildPaving} from '../../world-landmarks.js';

export function progressGround(id,mountHall,park){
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
 if(park){
  const approachPiece=p=>p.id.startsWith('rat-001-park-');
  const installed=model.pieces.filter(approachPiece);
  if(mountHall||park.status!=='candidate'||park.placed!==false||park.plates.length!==17||
     !park.plates.every(approachPiece)||new Set(park.plates.map(p=>p.id)).size!==17||
     (installed.length&&JSON.stringify(installed)!==JSON.stringify(park.plates)))
   throw Error('Mismatched Rat Race Land proposal');
  // Keep the candidate within this projection. Only its disposable
  // inspection avatar can step on the exact graded exterior faces.
  if(!installed.length){
   model.pieces=model.pieces.concat(park.plates);
   if(id==='arrival-park'){
    const [first,...others]=model.courses;
    model.courses=[{...first,plates:first.plates.concat(park.plates)},...others];
    for(const p of park.plates){plates.push(p);space.residentSupport.set(p.id,p);}
   }
  }
  const boards=prior.plates.filter(p=>p.region==='spiral-boards');
  model.approach=(T,stage,own)=>{
   buildPaving(T,stage,own,{plates:boards},[]);
   return boards.length;
  };
 }
 const tag='void/'+id+'/'+source.space.terrainRevision;
 return {...source,devices:[],ratWorld:model,space,sharedJungle:{...source.sharedJungle},
  jungleGround:{...source.jungleGround,exterior},worldLayout:{signature:tag,places:[],space:exterior,drifts:new Map()}};
}

export async function openRatProgress(T,{signal,mountHall,park}={}){
 if(signal?.aborted)return null;
 const [{mountRatTerrain},{mountRegisteredSurvey}]=await Promise.all([
  import('../terrain-mesh.js'),import('../../survey-stage.js')]);
 if(signal?.aborted)return null;
 const map=progressGround('progress',mountHall,park);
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
  const path=park?.trace.map(([,x,y,z])=>new T.Vector3(x,-y,z));
  const approach=park?{path,revision:park.revision,terrace:path.at(-1).clone(),status:park.status}:null;
  root.updateMatrixWorld(true);
  if(signal?.aborted){dispose();return null;}
  signal?.addEventListener('abort',dispose,{once:true});
  return {root,bounds:box(model.extent),focus,dispose,approach,counts:{spiralBoards:terrain.spiralBoards??0,
   courses:model.courses.length,plates:model.pieces.length,terrainFaces:terrain.faces,
   throughContacts:model.atlas.stops.length,miniatures:hall?.copies??0}};
 }catch(error){
  dispose();
  throw error;
 }
}
