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

  // Detached meshes have no light, collision, picking or visibility
  // registrations. Edge cuts need separate entries for different shapes.
  const dormant=new Map();
  const matches=(a,b)=>a.previews[0]===b.previews[0] && a.shape.length===b.shape.length &&
    a.shape.every((part,i)=>part===b.shape[i]);
  function dispose(entry){for(const resource of entry.resources)resource.dispose();}
  function remove(key,entry,retain=true){
    lighting.removeTerrain(entry.objects);
    fields.removeTerrain(key,entry.objects,entry.pass);
    for(const object of entry.mounted)stage.remove(object);
    groups.delete(key);
    if(!retain){dispose(entry);return;}
    dormant.set(entry,key);
    if(dormant.size>32){
      const oldest=dormant.keys().next().value;
      dormant.delete(oldest);dispose(oldest);
    }
  }
  function sync({next},space){
    const added=[];
    for(const [key,entry] of groups){
      const replacement=next.get(key);
      if(replacement && matches(entry,replacement))continue;
      remove(key,entry);
    }
    for(const [key,entry] of next){
      if(groups.has(key))continue;
      let cached;
      for(const [prior,id] of dormant)if(id===key && matches(prior,entry)){cached=prior;break;}
      if(cached){
        dormant.delete(cached);
        for(const object of cached.mounted)stage.add(object);
        fields.addTerrain(key,cached.objects,cached.own,cached.pass);
        added.push(...cached.objects);groups.set(key,cached);continue;
      }
      const resources=new Set(),own=value=>{resources.add(value);return value;};
      const start=stage.children.length;
      if(entry.previews.length)addTerrainPreviews(T,stage,own,entry.previews);
      if(entry.patches.length)buildPaving(T,stage,own,{paving:space.paving,plates:[]},entry.patches);
      const objects=stage.children.slice(start);
      const pass=fields.addTerrain(key,objects,own);added.push(...objects);
      groups.set(key,{...entry,resources,objects,own,pass,mounted:stage.children.slice(start)});
    }
    lighting.updateTerrain(space,added);
  }
  function accepts(previous,next){
    return next && next.base===previous.base && next.layout===previous.layout && next.revision!==previous.revision;
  }
  function refresh(previous,layout,space,cities){
    const next=space?.courtyardResidency;
    if(accepts(previous,next)){sync(plan(space),space);return true;}
    if(!next?.citySeries || previous?.citySeries!==next.citySeries || previous.base===next.base || !cities?.rebind)return false;
    const patches=plan(space);
    if(!cities.rebind(layout,patches.fixed))return false;
    // Recut paths crossing a newly moving foundation in authored order.
    sync(patches,space);
    return true;
  }
  return {plan,sync,accepts,refresh,clear(){
    for(const [key,entry] of groups)remove(key,entry,false);
    for(const entry of dormant.keys())dispose(entry);
    dormant.clear();
  }};
}
