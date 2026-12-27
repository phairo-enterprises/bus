// Private ordinary digital movement on the admitted R11 Free Spawn branch.
// Repeat counts compress equal *observed* invocations, never elapsed wall time.
import {BASIS_SCALE,PLATE_SCALE,PLATE_HZ} from './plate-movement.js';
import {nativeInputNames,acceptedInput} from './native-movement-history.js';
import {replayDigest} from './replay-digest.js';

export const batchLimit=5*PLATE_HZ;
const ordinary=['left','right','forward','backward','jump','jumpHeld','crawl'];
const flags=ordinary.map(key=>{
  for(let i=0;i<15;i++)if(nativeInputNames({9:1<<i})[0]===key)return 1<<i;
  throw Error('Unknown native recording bit.');
});
const allowed=flags.reduce((a,b)=>a|b,0);
export function driveSample(row){
  if(!Array.isArray(row)||row.length!==5||!row.every(Number.isSafeInteger))throw Error('Invalid native run.');
  const [length,mask,rightX,rightZ,pitch]=row;
  if(length<1||length>batchLimit||mask<0||mask>allowed||(mask&~allowed)||
     (pitch!==0&&pitch!==1)||Math.abs(Math.hypot(rightX,rightZ)-BASIS_SCALE)>Math.SQRT1_2)
    throw Error('Unsupported input or basis.');
  const input=acceptedInput({9:mask});
  if(input.jump&&!input.jumpHeld)throw Error('Incomplete jump edge.');
  input.nookEngage=false;
  return {length,input,basis:{rightX,rightZ,invertedPitch:!!pitch}};
}
export function driveProof(previous,tick,row,body){
  return replayDigest(JSON.stringify([previous,tick,row[1],row[2],row[3],row[4],body]));
}

// One live actor, the same initial recording and the same Gravy plan. This
// transient queue cannot import a motion archive or write the stock recorder.
export function localDrive(visit,tick,hash){
  let from=tick,runs=[],pending=null,body=JSON.stringify(visit.actor),stopped=false;
  function stop(){stopped=true;runs=[];pending=null;}
  function prepare(actor,plan,map,limit,skills,basis,frame,next){
    if(stopped)return;
    if(pending||frame!==tick||actor.logicTick!==frame||next!==tick+1||
       actor!==visit.actor||body!==JSON.stringify(actor)||plan!==visit.plan||
       map.id!==visit.origin.world||map.surveyRevision!==visit.origin.surveyRevision||
       map.space?.terrainRevision!==visit.origin.terrainRevision||
       limit!==map.space.width*PLATE_SCALE||next-from>batchLimit||
       !['groundJump','airJump','groundDash','airDash'].every(key=>skills?.[key]===true)||
       Object.keys(skills).length!==4||typeof basis?.invertedPitch!=='boolean')return stop();
    pending=[1,0,basis.rightX,basis.rightZ,Number(basis.invertedPitch)];
    return pending;
  }
  function record(next,actor,input,sample){
    if(stopped)return;
    if(!pending||pending!==sample||next!==tick+1||actor!==visit.actor||actor.logicTick!==next||
       input.stick||input.dive||input.diveHeld||input.teleport||input.dash||input.clutch||
       input.shoot||input.shootHeld||input.switchMode||input.nookEngage)return stop();
    for(let i=0;i<ordinary.length;i++)if(input[ordinary[i]])pending[1]|=flags[i];
    driveSample(pending);
    const last=runs.at(-1);
    if(last&&pending.every((v,i)=>!i||v===last[i]))last[0]++;
    else runs.push(pending);
    tick=next;
    body=JSON.stringify(actor);
    hash=driveProof(hash,tick,pending,actor);
    pending=null;
  }
  function take(occurrence,number){
    if(stopped||pending||visit.actor.logicTick!==tick||body!==JSON.stringify(visit.actor))return stop();
    const out=[occurrence,number,from,tick,runs,hash];
    from=tick;runs=[];
    return out;
  }
  // An explicit Play → Use press samples the current committed rider. It
  // cannot choose a tick, supply a body or write to the ordinary recorder.
  function press(){
    if(stopped||pending||visit.actor.logicTick!==tick||body!==JSON.stringify(visit.actor))return null;
    return [tick,hash];
  }
  return {prepare,record,take,press,stop,get stopped(){return stopped;}};
}
