const hz=120, secondsOptions=[0,5,30], checkpointLimit=600;
// Recorded masks are append-only. Historic inputs keep their original bits.
const controls=['left','right','forward','backward','jump','jumpHeld','dive','diveHeld','teleport','dash','clutch','shoot','shootHeld','switchMode','crawl'];

export function nativeInputNames(row) {
  return controls.filter((_,index)=>row[9] & (1<<index));
}

// Coordinates and velocities are the actual fixed-point values from the player.
// Details have an input mask and stick vector after the nine checkpoint fields.
export function nativeMovementHistory(saved) {
  let seconds=30, nextCheckpoint=0;
  const checkpoints=new Map(), details=new Map();
  const latest=()=>Math.max(checkpoints.size?nextCheckpoint-hz:0,lastDetail);
  let lastDetail=0;
  function trim(map,cutoff) {
    for(const key of map.keys()){if(key>=cutoff)break;map.delete(key);}
  }
  function expire(tick) {
    trim(details,tick-seconds*hz+1);
    if(!details.size)lastDetail=0;
  }
  function retention(value) {
    if(!secondsOptions.includes(value))throw Error('Choose checkpoints, five seconds or thirty seconds.');
    seconds=value;
    if(!seconds){details.clear();lastDetail=0;}
    else trim(details,latest()-seconds*hz+1);
  }
  function record(tick,body,input) {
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
    details.set(tick,[...row,mask,stick?.x??0,stick?.z??0,stick?.strength??0]);
    lastDetail=tick;
    expire(tick);
  }
  function loadRows(map,rows,limit,length) {
    if(!Array.isArray(rows)||rows.length>limit)throw Error('Invalid native recording length.');
    let previous=-1;
    for(const row of rows) {
      if(!Array.isArray(row)||row.length!==length||!row.every(Number.isSafeInteger)||row[0]<=previous ||
          Math.abs(row[7])>1024 || Math.abs(row[8])>1024 ||
          length===13 && (row[9]<0 || row[9]>=(1<<controls.length) || Math.abs(row[10])>1024 || Math.abs(row[11])>1024 || row[12]<0 || row[12]>1024))
        throw Error('Invalid native recording sample.');
      map.set(row[0],row.slice());previous=row[0];
    }
    return previous;
  }
  if(saved!==undefined){
    if(saved?.format!=='wf-courtyard-movement-1')throw Error('Unknown native movement recording.');
    retention(saved.retention);
    const last=loadRows(checkpoints,saved.checkpoints,checkpointLimit,9);
    nextCheckpoint=last===-1?0:last+hz;
    lastDetail=Math.max(0,loadRows(details,saved.details,seconds*hz,13));
    if(details.size && details.keys().next().value<=lastDetail-seconds*hz)throw Error('Native detail exceeds its retention window.');
  }
  return {record,retention,expire,get seconds(){return seconds;},get latest(){return latest();},
    inspect(tick){const row=details.get(tick)??checkpoints.get(tick);return row?.slice();},
    range(){return {firstCheckpoint:checkpoints.keys().next().value,lastCheckpoint:nextCheckpoint?nextCheckpoint-hz:undefined,
      firstDetail:details.keys().next().value,lastDetail:details.size?lastDetail:undefined,
      checkpoints:checkpoints.size,details:details.size};},
    save(){return {format:'wf-courtyard-movement-1',retention:seconds,checkpoints:Array.from(checkpoints.values(),row=>row.slice()),details:Array.from(details.values(),row=>row.slice())};}};
}
