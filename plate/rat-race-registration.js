import {pairedDemoMap} from './paired-starts.js';

// This opening belongs to one measured Level 1 revision. The resident
// course and all of its terrain stay untouched outside the Demo.
export const courseKey='rat-001/super-s9-r11-1';
const terrain='7ae4a028f3ea3c7b8dcf7b786540cdd1672d01a04af97f92d37c1268e0073048';
const formation='r11-pairs-2',registered=new WeakMap();

export function raceMap(resident){
  const c=resident?.sharedJungle;
  if(c?.raceRecordId!==courseKey||resident.space?.terrainRevision!==terrain||
      c.lineup?.seats?.length!==100||c.coins?.length!==27||c.checkpoints?.length!==3)return;
  if(c.lineup.formation)return c.lineup.formation===formation?resident:undefined;
  if(!registered.has(resident)){
    const map=pairedDemoMap(resident);
    if(map?.sharedJungle.lineup.formation!==formation)return;
    registered.set(resident,map);
  }
  return registered.get(resident);
}

export function startOrigins(lineup){
  return lineup.seats.map(({number,x,y,z,support})=>[number,x,y,z,support]);
}
