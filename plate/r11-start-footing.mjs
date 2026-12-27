import {survey} from './recovered-blocks.js';
import {feet} from './runner-forecast.js';
import {occupiesStartingBlock} from './jungle-lineup.js';

// Internal only. Supply the current registered World, the assigned mark number
// and its rider's committed native body. Never accept a peer pose as a body.
// Missing evidence is an input error, not evidence of leaving the mark.
export function occupiesR11Start(map,number,body){
  const course=map?.sharedJungle,space=map?.space;
  if(map?.worldFoundation!==true || map.id!=='backup-strats' ||
      course?.raceRecordId!=='rat-001/super-s9-r11-1' ||
      map.surveyRevision!==11 || course.surveyRevision!==11 || survey.revision!==11 ||
      course.lineup!==survey.lineup || course.lineup.seats.length!==100 ||
      !course.space || map.jungleGround?.measured!==course.space ||
      space?.terrainRevision!==survey.sha256 || space.radius!==16 ||
      !Array.isArray(space.plates) || space.plates.length<course.space.plates.length ||
      !Array.isArray(space.roundSolids) || space.roundSolids.length<course.space.roundSolids.length)
    throw TypeError('Current registered R11 World required.');
  const seat=Number.isSafeInteger(number) && course.lineup.seats[number-1];
  if(!seat || seat.number!==number)throw TypeError('Assigned R11 mark required.');
  if(typeof body?.grounded!=='boolean' || ![body.x,body.y,body.z].every(Number.isSafeInteger))
    throw TypeError('Native fixed-point rider required.');
  return occupiesStartingBlock(space,seat,feet(body));
}
