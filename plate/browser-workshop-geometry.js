import {terrainTemplate} from './terrain-templates.js';
import {worldSpace,WORLD_PLACES,landmarkSolids} from './world-landmarks.js';
import {court} from './arcade-court.js';
import {PLATE_DEVICES} from './plate-devices.js';
import {measureCityAttachments as measure,terrainShape} from './community-workshop-geometry.js';

// Mounted workshop terrain has already passed the coordinate-stream integrity
// check. Unselected terrain needs no second catalogue in the browser.
let builtInSlabs;
export function workshopSources(devices=PLATE_DEVICES) {
  return {
    slab(id){
      builtInSlabs??=new Map(worldSpace.plates.map(p=>[p.id,p]));
      const p=terrainTemplate(id)??builtInSlabs.get(id);
      return p&&terrainShape(p,court.floor);
    },
    landmark(id){
      const p=WORLD_PLACES.find(p=>p.id===id);
      return p&&landmarkSolids({...p,x:0,y:0,z:0});
    },
    cabinet(id){
      const device=devices.find(d=>d.id===id);
      return device?device.kind==='handheld':undefined;
    }
  };
}
export function measureCityAttachments(parts,places){
  return measure(parts,places,workshopSources());
}
