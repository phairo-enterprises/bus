import {levelOneMap,levelOneId,levelOneFormation} from './rat-course/level-one.js';

// The playing field and the renderer must receive the same mounted terrain.
// Earlier R11 registrations remain the resident outside the Demo.
export const courseKey=levelOneId;
export function raceMap(resident){
  const map=levelOneMap(resident),course=map?.sharedJungle;
  const race=map?.ratWorld?.race;
  if(!race||course?.coins!==race.coins||course.checkpoints!==race.checkpoints||course.exit!==race.exit||
     course.raceRecordId!==courseKey||map.space.terrainRevision!==courseKey||
     course.lineup.formation!==levelOneFormation||course.lineup.seats.length!==100||
     course.coins.length!==27||course.checkpoints.length!==3)return;
  return map;
}

export function startOrigins(lineup){
  return lineup.seats.map(({number,x,y,z,support})=>[number,x,y,z,support]);
}
