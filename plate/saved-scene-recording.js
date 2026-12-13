import {classicRecordingRooms,readClassicRecorder} from '../world/classic-recorder.js';
import {activityPose} from './activities-world.js';
import {worldToPlate} from './world-coordinates.js';
import {nativeInputNames,nativeMovementHistory} from './native-movement-history.js';
import {PLATE_HZ,PLATE_SCALE} from './plate-movement.js';

const nativeDependency='Native v1 omits the movement component revision, complete starting body, camera basis and per-step collision environment.';
const classicLabels={
  checkpoint:'Retained position · classic checkpoint',
  exact:'Reconstructed input replay · classic retained inputs',
  reconstructed:'Recording gap · compatible classic reconstruction available (inferred inputs)'
};

// Native v1 samples were captured only in the outer courtyard, even when
// the player saved the enclosing scene later from inside a different room.
function nativeFrame(tick,row,dependency,verified) {
  const source='native',room='world';
  if (!row) return {tick,source,room,mode:'gap',actor:null,label:'Recording gap · no native sample available',dependency};
  if (verified?.body) {
    const state=verified.body;
    const component=verified.componentId==='runner'?'Runner':'Gravy';
    const actor={x:state.x/PLATE_SCALE,y:state.y/PLATE_SCALE,z:state.z/PLATE_SCALE,
      vx:state.vx/PLATE_SCALE,vy:state.vy/PLATE_SCALE,vz:state.vz/PLATE_SCALE,lookX:state.lookX,lookZ:state.lookZ};
    return {tick,source,room,mode:'exact',actor,state,dependency:null,
      label:'Exact native input replay · '+component+' · ticks '+verified.start+'–'+tick+' · '+(nativeInputNames(row).join(', ')||'no buttons'),
      coordinates:[actor.x,actor.y,actor.z].join(', ')+' plate units'};
  }
  const [,x,y,z,vx,vy,vz,lookX,lookZ]=row;
  const actor={x:x/PLATE_SCALE,y:y/PLATE_SCALE,z:z/PLATE_SCALE,
    vx:vx/PLATE_SCALE,vy:vy/PLATE_SCALE,vz:vz/PLATE_SCALE,lookX,lookZ};
  const coordinates=[actor.x,actor.y,actor.z].join(', ')+' plate units';
  if (row.length===9) return {tick,source,room,mode:'checkpoint',actor,coordinates,
    label:'Retained position · native checkpoint',dependency:dependency??nativeDependency};
  const buttons=nativeInputNames(row).join(', ') || 'no buttons';
  const stick=row[12]?' · stick '+row.slice(10,13).join(', '):'';
  return {tick,source,room,mode:'detail',actor,coordinates,
    label:'Retained position · native input sample · '+buttons+stick,dependency:verified?.dependency??dependency??nativeDependency};
}

export function createSavedSceneRecording(scene) {
  const nativeSource=scene.sharedPlate?.nativeRecording;
  let native=null, nativeError=null, classic=null, classicError=null;
  if (nativeSource!==undefined) {
    try { native=nativeMovementHistory(nativeSource); }
    catch(error) {
      const version=String(nativeSource?.format??'unversioned').slice(0,80);
      nativeError='Native recorder '+version+' · '+error.message;
    }
  }
  const hasClassic=scene.format==='wf-local-scene-1';
  if (hasClassic) {
    try { classic=readClassicRecorder(scene,{playback:true}); }
    catch(error) { classicError=error.message; }
  }
  const through=classic?.through??scene.sharedPlate?.recorderThroughTick??scene.session.tick;
  const roomAt=hasClassic ? classicRecordingRooms(scene,through) : null;
  const range=native?.range();
  const firstNative=Math.min(range?.firstCheckpoint??Infinity,range?.firstDetail??Infinity);
  if (!classic && !Number.isFinite(firstNative)) throw Error(nativeError??classicError??'No retained recorder data in the selected scene.');
  const firstTick=0, lastTick=scene.session.tick;
  if (!Number.isSafeInteger(lastTick) || lastTick<0 || (native && native.latest>lastTick)) {
    throw Error('The recording extends beyond the saved scene.');
  }
  const firstClassic=classic?.firstTick;
  const firstVisible=Math.min(firstNative,firstClassic!==undefined && roomAt(firstClassic) ? firstClassic : Infinity);
  const startTick=Number.isFinite(firstVisible) ? firstVisible : firstClassic??0;

  function inspect(tick) {
    if (!Number.isSafeInteger(tick) || tick<firstTick || tick>lastTick) {
      throw Error('Choose a tick from '+firstTick+' to '+lastTick+'.');
    }
    const row=native?.inspect(tick);
    if (row || !hasClassic || tick>through) {
      const dependency=nativeSource?.format==='wf-courtyard-movement-2'
        ?nativeError??'Exact replay unavailable · missing retained input, seed or native admission at tick '+tick+'.'
        :nativeError;
      return nativeFrame(tick,row,dependency,native?.replay(tick));
    }
    const room=roomAt(tick), source='classic';
    try {
      if (classicError) throw Error(classicError);
      if (tick>classic.lastTick) throw Error('Original classic recorder endpoint missing at tick '+classic.through+'.');
      const {actor:pose,mode}=classic.inspect(tick);
      const coordinates=[pose.x,pose.y,pose.z].join(', ')+' mm';
      if (!room) {
        return {tick,source,room,mode,actor:null,coordinates,label:classicLabels[mode],
          dependency:'Original classic room missing for tick '+tick+'.'};
      }
      const position=room==='world' ? worldToPlate(pose.x/1000,pose.y/1000,pose.z/1000) : activityPose(room,pose);
      const inferred=mode==='reconstructed';
      return {tick,source,room,mode,coordinates,actor:inferred?null:position,witness:inferred?position:null,
        label:classicLabels[mode],dependency:null};
    } catch(error) {
      return {tick,source,room,mode:'gap',actor:null,label:'Recording gap · classic interval unavailable',dependency:error.message};
    }
  }
  return {firstTick,startTick,lastTick,hz:PLATE_HZ,inspect,nativeStarts:native?.starts()??[]};
}
