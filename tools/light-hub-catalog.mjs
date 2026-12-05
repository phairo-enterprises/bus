import {createHash} from 'node:crypto';
import {LIGHT_CELL_SIZE,lightRevision} from '../plate/light-revision.js';

// Only tiny regional signatures ship to clients. The authority additionally
// receives the centers and revisions needed to validate and assign these plates.
export function lightHubCatalog(plates,landmarks,devices,solids,source){
  const entries=new Map();
  function add(minX,maxX,minZ,maxZ,feature){
    const descriptor=JSON.stringify(feature);
    for(let x=Math.floor(minX/LIGHT_CELL_SIZE);x<=Math.floor(maxX/LIGHT_CELL_SIZE);x++){
      for(let z=Math.floor(minZ/LIGHT_CELL_SIZE);z<=Math.floor(maxZ/LIGHT_CELL_SIZE);z++){
        const key=x+','+z;
        if(!entries.has(key))entries.set(key,[]);
        entries.get(key).push(descriptor);
      }
    }
  }
  const fixed=plates.filter(p=>!p.drifting && !p.continuouslyDynamic && !p.dynamic);
  for(const p of fixed)add(p.minX,p.maxX,p.minZ,p.maxZ,['slab',p.id,p.minX,p.maxX,p.minZ,p.maxZ,p.floor,
    p.thickness,p.gradeX,p.gradeZ,p.corners,p.color,p.exposed,p.lightingRevision]);
  for(const p of landmarks)if(!p.driftTarget)add(p.x,p.x,p.z,p.z,['landmark',p.id,p.x,p.y,p.z,p.type,p.color,p.museumGame]);
  for(const d of devices)add(d.x,d.x,d.z,d.z,['cabinet',d.id,d.x,d.y,d.z,d.kind,d.yaw,d.color]);
  for(const s of solids)if(!s.drifting && Number.isFinite(s.x+s.z+s.halfWidth+s.halfDepth)){
    add(s.x-s.halfWidth,s.x+s.halfWidth,s.z-s.halfDepth,s.z+s.halfDepth,['obstacle',s.x,s.z,s.halfWidth,s.halfDepth,s.top]);
  }
  const hub=Object.fromEntries([...entries].map(([key,descriptors])=>[key,
    createHash('sha256').update(JSON.stringify(descriptors.sort())).digest('hex').slice(0,16)]));
  const atlas={...source,hub};
  const rows=fixed.map(p=>[p.id,p.region??null,Math.round((p.minX+p.maxX)/2),
    Math.round((p.minZ+p.maxZ)/2),lightRevision(p,atlas)]);
  return {hub,rows};
}
