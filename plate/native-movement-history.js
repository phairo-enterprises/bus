import {nativeExactReplay,validateNativeSteps} from './native-exact-replay.js';

const hz=120, secondsOptions=[0,5,30], checkpointLimit=600;
// Recorded masks are append-only. Historic inputs keep their original bits.
const controls=['left','right','forward','backward','jump','jumpHeld','dive','diveHeld','teleport','dash','clutch','shoot','shootHeld','switchMode','crawl'];

export function nativeInputNames(row) {
  return controls.filter((_,index)=>row[9] & (1<<index));
}

export function acceptedInput(row) {
  const input=Object.fromEntries(controls.map((key,index)=>[key,Boolean(row[9] & (1<<index))]));
  input.stick=row[12]?{x:row[10],z:row[11],strength:row[12]}:null;
  return input;
}

function loadRows(map,rows,limit,length) {
  if(!Array.isArray(rows)||rows.length>limit)throw Error('Invalid native recording length.');
  let previous=-1;
  for(const row of rows) {
    if(!Array.isArray(row)||row.length!==length||!row.every(Number.isSafeInteger)||row[0]<=previous ||
        Math.abs(row[7])>1024 || Math.abs(row[8])>1024 ||
        length===13 && (row[9]<0 || row[9]>=(1<<controls.length) || Math.abs(row[10])>1024 || Math.abs(row[11])>1024 || row[12]<0 || row[12]>1024))
      throw Error('Invalid native recording sample.');
    map?.set(row[0],row.slice());previous=row[0];
  }
  return previous;
}

function loadTimeline(saved,checkpoints,details){
  if(!['wf-courtyard-movement-1','wf-courtyard-movement-2'].includes(saved?.format))
    throw Error('Unknown native movement recording.');
  const seconds=saved.retention;
  if(!secondsOptions.includes(seconds))throw Error('Choose checkpoints, five seconds or thirty seconds.');
  const last=loadRows(checkpoints,saved.checkpoints,checkpointLimit,9);
  const lastDetail=Math.max(0,loadRows(details,saved.details,seconds*hz,13));
  if(saved.details.length && saved.details[0][0]<=lastDetail-seconds*hz)
    throw Error('Native detail exceeds its retention window.');
  return {seconds,last,lastDetail};
}

// Timestamp checks need the same admission rules as reopening, without a
// writable replay or copies of every collision window. No replay claim here.
export function nativeRecordingTick(saved){
  const {last,lastDetail}=loadTimeline(saved);
  if(saved.format==='wf-courtyard-movement-2')validateNativeSteps(saved.exact?.steps);
  return Math.max(last,lastDetail);
}

// Coordinates and velocities are the actual fixed-point values from the player.
// Details have an input mask and stick vector after the nine checkpoint fields.
export function nativeMovementHistory(saved) {
  let seconds=30, nextCheckpoint=0;
  const checkpoints=new Map(), details=new Map();
  const latest=()=>Math.max(checkpoints.size?nextCheckpoint-hz:0,lastDetail);
  let lastDetail=0, exact;
  function trim(map,cutoff) {
    for(const key of map.keys()){if(key>=cutoff)break;map.delete(key);}
  }
  function expire(tick) {
    exact?.expire(tick-seconds*hz+1);
    trim(details,tick-seconds*hz+1);
    if(!details.size)lastDetail=0;
  }
  function retention(value) {
    if(!secondsOptions.includes(value))throw Error('Choose checkpoints, five seconds or thirty seconds.');
    seconds=value;
    expire(latest());
  }
  function record(tick,body,input,sample) {
    const checkpoint=tick>=nextCheckpoint;
    if(!checkpoint && !seconds)return;
    const row=[tick,body.x,body.y,body.z,body.vx,body.vy,body.vz,body.lookX,body.lookZ];
    if(checkpoint){
      if(checkpoints.size===checkpointLimit)checkpoints.delete(checkpoints.keys().next().value);
      checkpoints.set(tick,row);nextCheckpoint=tick+hz;
    }
    if(!seconds)return;
    let mask=0;
    for(let i=0;i<controls.length;i++)if(input[controls[i]])mask|=1<<i;
    const stick=input.stick;
    const detail=[...row,mask,stick?.x??0,stick?.z??0,stick?.strength??0];
    details.set(tick,detail);
    if(sample)exact.record(detail,body,input,sample);
    lastDetail=tick;
    expire(tick);
  }
  if(saved!==undefined){
    const info=loadTimeline(saved,checkpoints,details);
    seconds=info.seconds;
    nextCheckpoint=info.last===-1?0:info.last+hz;
    lastDetail=info.lastDetail;
  }
  exact=nativeExactReplay(saved,details,acceptedInput);
  return {record,retention,expire,get seconds(){return seconds;},get latest(){return latest();},
    prepare:(...args)=>seconds?exact.prepare(...args):null,
    replay:tick=>structuredClone(exact.inspect(tick)),starts:exact.starts,
    inspect(tick){const row=details.get(tick)??checkpoints.get(tick);return row?.slice();},
    range(){return {firstCheckpoint:checkpoints.keys().next().value,lastCheckpoint:nextCheckpoint?nextCheckpoint-hz:undefined,
      firstDetail:details.keys().next().value,lastDetail:details.size?lastDetail:undefined,
      checkpoints:checkpoints.size,details:details.size};},
    serializeScene:scene=>exact.serializeScene(scene,{retention:seconds,checkpoints:[...checkpoints.values()],details:[...details.values()]}),
    save(){return {...exact.save(),retention:seconds,checkpoints:Array.from(checkpoints.values(),row=>row.slice()),details:Array.from(details.values(),row=>row.slice())};}};
}
