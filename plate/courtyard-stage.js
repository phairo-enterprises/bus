import {TERRAIN_OVERVIEW} from './courtyard-catalog.js';
import {buildPaving,pavingPlates} from './world-landmarks.js?v=void-20261202-1';
import {platePatches} from './tectonic-plates.js';
import {addTerrainPreviews} from './terrain-preview.js';

const owners=new Map(TERRAIN_OVERVIEW.map(p=>[p.id,p.owner]));
const overlaps=(p,q)=>p.floor===q.floor && p.minX<q.maxX && q.minX<p.maxX && p.minZ<q.maxZ && q.minZ<p.maxZ;
// A newly installed earlier slab can change just one strip of a retained tile.
const crossingEdges=new Set();
const floors=new Map();
for(const p of TERRAIN_OVERVIEW){
  if(!floors.has(p.floor))floors.set(p.floor,[]);
  const earlier=floors.get(p.floor);
  if(earlier.some(q=>q.owner!==p.owner && overlaps(p,q)))crossingEdges.add(p.id);
  earlier.push(p);
}

// Evaluate overlap subtraction in the authored order across tile boundaries.
// A later unstreamed surface can also gain or lose a strip at a tile edge.
export function createCourtyardStage(T,stage,space,fields,lighting){
  const groups=new Map(),edges=new Set(crossingEdges);
  const foundations=new Set(space.plates.slice(0,space.foundationCount??0));
  for(const p of pavingPlates(space)){
    if(foundations.has(p) || owners.has(p.id) || p.drifting || p.gradeX || p.gradeZ)continue;
    if(TERRAIN_OVERVIEW.some(q=>overlaps(p,q)))edges.add(p.id);
  }

  function plan(space){
    const next=new Map(),fixed=[];
    function group(id){
      if(!next.has(id))next.set(id,{patches:[],previews:[],shape:[]});
      return next.get(id);
    }
    for(const p of platePatches(pavingPlates(space))){
      const owner=owners.get(p.id);
      if(!owner && !edges.has(p.id)){fixed.push(p);continue;}
      const entry=group(edges.has(p.id)?'edge/'+p.id:owner);
      entry.patches.push(p);
      entry.shape.push(p.id,p.minX,p.minZ,p.maxX,p.maxZ);
    }
    for(const batch of space.terrainPreview)group(batch.owner).previews.push(batch);
    return {next,fixed};
  }

  function remove(key,entry){
    lighting.removeTerrain(entry.objects);
    fields.removeTerrain(key,entry.objects);
    for(const object of entry.mounted)stage.remove(object);
    for(const resource of entry.resources)resource.dispose();
    groups.delete(key);
  }
  function sync({next},space){
    const added=[];
    for(const [key,entry] of groups){
      const replacement=next.get(key);
      if(replacement && entry.previews[0]===replacement.previews[0] && entry.shape.length===replacement.shape.length &&
        entry.shape.every((part,i)=>part===replacement.shape[i]))continue;
      remove(key,entry);
    }
    for(const [key,entry] of next){
      if(groups.has(key))continue;
      const resources=new Set(),own=value=>{resources.add(value);return value;};
      const start=stage.children.length;
      if(entry.previews.length)addTerrainPreviews(T,stage,own,entry.previews);
      if(entry.patches.length)buildPaving(T,stage,own,{paving:space.paving,plates:[]},entry.patches);
      const objects=stage.children.slice(start);
      fields.addTerrain(key,objects,own);added.push(...objects);
      groups.set(key,{...entry,resources,objects,mounted:stage.children.slice(start)});
    }
    lighting.updateTerrain(space,added);
  }
  function accepts(previous,next){
    return next && next.base===previous.base && next.layout===previous.layout && next.revision!==previous.revision;
  }
  return {plan,sync,accepts,clear(){for(const [key,entry] of groups)remove(key,entry);}};
}
