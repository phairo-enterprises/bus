import {createTrailPlayback} from './comma-trail-view.js';
import {recordedLAPath} from './la-routes.js';
import {readSavedDrive} from './pass-app-trail-load.js';
import {createSavedTrailRecord} from './pass-app-trail-record.js';

export async function loadLAGhost(group,current){
  const {trip,segment}=group.observed??group.replay;
  // The viewer may be inspecting a 512-point range. Always open the full
  // local segment, without requesting data from a car or extending a fit.
  const {observationRows,replayPages}=await readSavedDrive(group,null,current);
  if(!current())return null;
  const record=createSavedTrailRecord(observationRows,replayPages,{rangeOnly:true});
  return createLAGhost(record,{id:trip+'/'+segment,label:group.label?.name});
}

// One private playback clock per selected drive. No car.watch, recording
// writes, seat claims, drive forecasts or movement inputs on this path.
export function createLAGhost(record,{id,label}){
  const path=recordedLAPath(record);
  const playback=createTrailPlayback();
  const times=record.sampleTimes;
  if(!times?.length)throw Error('No recorded times for LA.');
  playback.receive({record:{sampleTimes:times,endTime:times.at(-1),at:record.at}});
  playback.toggle();
  function frame(now){
    const sample=playback.frame(now);
    const point=path.fitted?sample.state.fitted:(sample.car??sample.state.observed);
    const marker=point && Number.isFinite(point.xMm) && Number.isFinite(point.yMm)
      ?path.position(path.relative(point)):null;
    return {time:sample.time,playing:sample.playing,marker,ended:sample.time===sample.end};
  }
  return {id,label,path,frame,toggle:playback.toggle,suspend:playback.suspend};
}
