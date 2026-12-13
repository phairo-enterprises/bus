import {standingOn} from './survey-support.js';
import {PLATE_SCALE} from './plate-movement.js';

// Changes below the original stage have separate ranked identities.
// The stage, 100 starting places, coins and gates match across R8–R10.
// Limit compatibility to local saves. New entries and times use the
// mounted revision, and an existing ticket keeps the original source.
export function acceptsJungleCheckpoint(course,source){
  if(source===course.raceRecordId)return true;
  const r8='rat-001/super-s9-r8-1',r9='rat-001/super-s9-r9-1';
  if(course.surveyRevision===9 && course.raceRecordId===r9)return source===r8;
  return course.surveyRevision===10 && course.raceRecordId==='rat-001/super-s9-r10-1' &&
    (source===r8 || source===r9);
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
