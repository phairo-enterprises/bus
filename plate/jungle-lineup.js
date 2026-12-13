import {standingOn} from './survey-support.js';
import {PLATE_SCALE} from './plate-movement.js';

// Only these measured revisions share the stage, all 100 starting places,
// the coins and the gates. Compatibility applies to local saves. A ticket
// retains its source, while a new entry or ranked time uses the active key.
const grids=[
  'rat-001/super-s9-r8-1','rat-001/super-s9-r9-1',
  'rat-001/super-s9-r10-1','rat-001/super-s9-r11-1',
  'rat-001/super-s9-r12-1'
];
export function acceptsJungleCheckpoint(course,source){
  if(source===course.raceRecordId)return true;
  const current=grids.indexOf(course.raceRecordId),saved=grids.indexOf(source);
  return saved>=0 && saved<current && course.surveyRevision===8+current;
}

// Use the same basis as the permanent ground mark. A foot on a steep
// surface rests above the mark's center because the sphere has width.
// Resolve the two surface coordinates from XZ, then check native support
// independently. No radius padding or time allowance applies at the signal.
export function occupiesStartingBlock(space,seat,actor){
  if(!seat || !actor?.grounded || ![actor.x,actor.y,actor.z].every(n=>Number.isSafeInteger(n*PLATE_SCALE)))return false;
  const [nx,ny,nz]=seat.normal,[fx,fy,fz]=seat.forward;
  const length=Math.hypot(nx,ny,nz);
  const rx=fy*nz-fz*ny,ry=fz*nx-fx*nz,rz=fx*ny-fy*nx;
  const across=Math.hypot(rx,ry,rz);
  const rightX=rx/across,rightZ=rz/across;
  const aheadX=(ny*rightZ-nz*ry/across)/length,aheadZ=(nx*ry/across-ny*rightX)/length;
  const det=rightX*aheadZ-rightZ*aheadX;
  if(!Number.isFinite(det) || !det)return false;
  const dx=actor.x-seat.surface[0],dz=actor.z-seat.surface[2];
  const lateral=(dx*aheadZ-dz*aheadX)/det,depth=(dz*rightX-dx*rightZ)/det;
  if(!(Math.abs(lateral)<=seat.width/2 && Math.abs(depth)<=seat.depth/2))return false;
  return standingOn(space,actor.x,actor.z,seat.support)?.[1]===actor.y;
}
