import {worldSpace,WORLD_PLACES,landmarkSolids} from '../plate/world-landmarks.js';
import {PLATE_DEVICES} from '../plate/plate-devices.js';
import {court} from '../plate/arcade-court.js';
import {terrainShape} from '../plate/community-workshop-geometry.js';

// Normalize each reusable terrain slab to its editor origin. Immutable source
// geometry is shared by ID, including uncached terrain in a remote workshop.
export function workshopSourceShapes() {
  const slabs=worldSpace.plates.map(p=>[p.id,terrainShape(p,court.floor)]);
  const solids=WORLD_PLACES.map(p=>[p.id,landmarkSolids({...p,x:0,y:0,z:0})]).filter(([,rows])=>rows.length);
  const cabinets=PLATE_DEVICES.map(d=>[d.id,d.kind==='handheld']);
  return '// Generated from playable workshop assets by tools/build-map-stream.mjs.\n'+
    'const slabs=new Map('+JSON.stringify(slabs)+');\n'+
    'const landmarks=new Map('+JSON.stringify(solids)+');\n'+
    'const cabinets=new Map('+JSON.stringify(cabinets)+');\n'+
    'export const workshopSources={slab:id=>slabs.get(id),landmark:id=>landmarks.get(id),cabinet:id=>cabinets.get(id)};\n';
}
