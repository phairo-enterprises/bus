import {nativeMovementHistory,nativeInputNames} from './native-movement-history.js';
import {poseKeys} from './native-exact-replay.js';
import {nativeLayouts,readNativeGeometry} from './native-replay-geometry.js';
import {replayDigest} from './replay-digest.js';
import {PLATE_HZ} from './plate-movement.js';

// Limit the search to retained detailed ticks. Earlier sparse checkpoints
// establish positions only. A fresh seed after a gap starts a new interval.
export function inspectNativeReplay(scene) {
  const record=scene?.sharedPlate?.nativeRecording;
  if(!record)throw Error('No retained native recording.');
  const history=nativeMovementHistory(record);
  if(!Number.isSafeInteger(scene?.session?.tick) || history.latest>scene.session.tick)throw Error('Native recording extends beyond the saved scene.');
  const range=history.range();
  if(!range.details)throw Error('No retained detailed inputs. Checkpoints contain positions only.');
  const exact=record.format==='wf-courtyard-movement-2'?structuredClone(record.exact):null;
  const steps=new Map();
  if(Array.isArray(exact?.steps) && exact.steps.length<=PLATE_HZ*30)
    for(const step of exact.steps)if(Number.isSafeInteger(step?.tick))steps.set(step.tick,step);
  const collisions=new Map(),layouts=nativeLayouts(exact);
  if(Array.isArray(exact?.collisions) && exact.collisions.length<=PLATE_HZ*30)
    for(const value of exact.collisions)if(typeof value?.digest==='string')
      collisions.set(value.digest,collisions.has(value.digest)?null:value.data);
  // Exact simulation already validated each reached window. After a gap,
  // check the window and any shared layout before displaying environment data.
  const verifiedWindows=new Set();
  function environment(digest){
    const source=collisions.get(digest);
    if(!source)return;
    if(!verifiedWindows.has(digest)){
      try{
        if(replayDigest(JSON.stringify(source))!==digest)return;
        readNativeGeometry(source,exact.identity?.environment?.mapId,layouts);
        verifiedWindows.add(digest);
      }catch{return;}
    }
    return source.layout===undefined?source:layouts.get(source.layout)?.data;
  }
  // An input can be lost at either edge, including a tick still represented
  // by a nine-field checkpoint. Never use the checkpoint as an admission.
  const first=Math.min(range.firstDetail,...steps.keys()),last=Math.max(range.lastDetail,...steps.keys());
  if(last>scene.session.tick || last-first>=record.retention*PLATE_HZ)throw Error('Invalid native admission range.');
  function frame(tick){
    if(!Number.isSafeInteger(tick) || tick<first || tick>last)throw Error('Enter a tick from '+first+' to '+last+'.');
    const step=steps.get(tick),row=history.inspect(tick),result=history.replay(tick);
    const divergence=result?.divergence?.tick===tick?result.divergence:null;
    const replay=divergence?.pose??(result?.body && poseKeys.map(key=>result.body[key]));
    const fields=poseKeys.map((name,i)=>({name,recorded:row?.[i+1],replayed:replay?.[i]}));
    const differences=fields.filter(f=>replay && f.recorded!==f.replayed).map(f=>f.name);
    const dependency=row?.length!==13?'Missing retained native input at tick '+tick+'.':
      !exact?'Missing v2 native seed, component, basis and collision history.':
      result?.dependency??(!result?'Missing admission step at tick '+tick+'.':null);
    const status=result?.body?'agrees':divergence?'diverged':'unavailable';
    const data=environment(step?.collision),space=data?.space;
    const previous=steps.get(tick-1);
    return {tick,status,dependency,differences,fields,
      component:structuredClone(step?.boundary && step.component?step.component:exact?.identity?.component),
      admitted:row?.length===13?{mask:row[9],buttons:nativeInputNames(row),stick:row.slice(10,13)}:null,
      events:structuredClone({seed:Boolean(step?.seed),frame:step?.frame,worldTick:step?.worldTick,
        basis:step?.basis,nookEngage:step?.nookEngage,view:step?.view,boundary:step?.boundary,
        collision:step?.collision,sweepChanged:previous?.collision && step?.collision?previous.collision!==step.collision:null,
        ...result?.events,...divergence?.events,grounded:result?.body?.grounded,
        bounds:data?.bounds,shapes:space?.roundSolids?.length,gravity:space?.gravityFluid,terrain:space?.plates?.length,housing:space?.housingPlates?.length,
        moving:space?.movingPlates?.length,solids:space?.solids?.length}),
      proof:step?.proof,replayedProof:divergence?.proof??(result?.body?step?.proof:undefined)};
  }
  let prefixEnd=null,firstDifference=null,firstUnavailable=null;
  const starts=[],intervals=[];
  for(let tick=first;tick<=last;tick++){
    const result=history.replay(tick);
    if(result?.body || result?.divergence?.tick===tick)verifiedWindows.add(steps.get(tick).collision);
    if(result?.body){
      if(result.start===tick){
        starts.push(tick);intervals.push({first:tick,last:tick});
      }else intervals.at(-1).last=tick;
      if(firstDifference===null && firstUnavailable===null)prefixEnd=tick;
    }else if(result?.divergence?.tick===tick)firstDifference??=tick;
    else if(!result?.divergence)firstUnavailable??=tick;
  }
  return {first,last,prefixEnd,firstDifference,firstUnavailable,starts,intervals,frame,identity:structuredClone(exact?.identity)};
}
