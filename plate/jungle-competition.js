import {createTraversal,sampleTraversal} from './vector-traversal.js';
import {PLATE_SCALE as unit} from './plate-movement.js';
import {occupiesStartingBlock} from './jungle-lineup.js';
import {data} from './jungle-field-data.js';

const invalid=()=>{throw Error('The recorded field does not match the Jungle course.');};
const profiles=new WeakMap();
const framePoint=p=>({x:p.x/unit,y:p.y/unit,z:p.z/unit});
const whole=n=>Number.isSafeInteger(n)&&n>=0;

// Every displayed sample is a native integer position. A leg covers only
// identical consecutive steps. Sparse input masks remain available for replay.
export function recordedRun(run,vectors,map){
  let [x,y,z]=run.start,until=0;
  const points=[{x,y,z}],ends=[];
  for(const key of run.legs){
    const [steps,dx,dy,dz]=vectors[key];
    if(!whole(steps) || !steps || ![dx,dy,dz].every(Number.isSafeInteger))invalid();
    x+=dx*steps;y+=dy*steps;z+=dz*steps;
    points.push({x,y,z});
    ends.push(until+=steps);
  }
  if(!until || until!==run.finish || run.commands.some(([m,n])=>!whole(m)||m>63||!whole(n)||!n) ||
      run.commands.reduce((total,[,n])=>total+n,0)!==until)invalid();
  const path=createTraversal({space:'simulated',frame:map.id,unit:'plate-fixed',
    mover:'Space Ghost',mode:'runner',points});
  function locate(step){
    if(step<=0)return path.points[0];
    if(step>=until)return path.points.at(-1);
    let lo=0,hi=ends.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(ends[mid]<step)lo=mid+1;else hi=mid;
    }
    const first=ends[lo-1]??0,duration=ends[lo]-first;
    return sampleTraversal(path,lo*duration+(step-first),ends.length*duration);
  }
  const {x:firstX,y:firstY,z:firstZ}=framePoint(path.points[0]);
  return {number:run.number,finish:until,at:tick=>tick===0?{x:firstX,y:firstY,z:firstZ}:framePoint(locate(tick))};
}

export function jungleRun(run,vectors,map){
  const course=map.sharedJungle,seat=course.lineup.seats[run.number-1];
  const [x,y,z]=run.start;
  if(!seat || seat.number!==run.number || x!==seat.x*unit || y!==seat.y*unit || z!==seat.z*unit ||
      !occupiesStartingBlock(map.space,seat,{...seat,grounded:true}))invalid();
  const path=recordedRun(run,vectors,map);
  const until=path.finish;
  const near=(a,b,w,h)=>Math.abs(a.x-b.x)<=w && Math.abs(a.y-b.y)<=h && Math.abs(a.z-b.z)<=20;
  const taken=new Set(),gates=[];
  let coins=0,previous=0;
  for(const [tick,event,index] of run.events){
    if(!whole(tick)||tick<previous||tick>until)invalid();
    previous=tick;
    const p=path.at(tick);
    if(event==='c'){
      const c=course.coins[index];
      if(!c || taken.has(index) || !near(p,c,22,22))invalid();
      coins+=c.value;taken.add(index);
    }else{
      const g=course.checkpoints[gates.length];
      if(event!=='g' || !g || index!==gates.length+1 || coins<g.requiredCoins || !near(p,g,28,78))invalid();
      gates.push(tick);
    }
  }
  const [fx,fy,fz]=course.exit;
  if(gates.length!==course.checkpoints.length || !near(path.at(until),{x:fx,y:fy,z:fz},32,60))invalid();
  return {...path,gates,coins};
}

export async function unpackField(data,map){
  const course=map.sharedJungle;
  const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const file=await new Response(stream).json();
  if(file.origin!=='synthetic' || file.component!=='runner' || file.course!==course.raceRecordId ||
      file.terrain!==map.space.terrainRevision || file.runs.length!==100)invalid();
  return file;
}

export function prepareJungleField(map){
  const course=map.sharedJungle;
  if(profiles.has(course))return profiles.get(course);
  const loading=(async()=>{
    const file=await unpackField(data,map);
    return file.runs.map((run,i)=>{
      if(run.number!==i+1)invalid();
      return jungleRun(run,file.vectors,map);
    });
  })();
  profiles.set(course,loading);
  loading.catch(()=>profiles.delete(course));
  return loading;
}

// A seat and its driver need not have the same identity. Move a defending
// titleholder to the first chair without counting the former chair twice.
export function competingField(runs,ticket,holder,away){
  const assignments=runs.map(run=>'jungle-'+run.number);
  if(ticket.number===2){
    const earlier=assignments.indexOf(holder);
    if(earlier<0)invalid();
    assignments[earlier]=assignments[0];
    assignments[0]=holder;
  }
  assignments[ticket.number-1]=ticket.owner;
  if(new Set(assignments).size!==100)invalid();
  const rivals=[];
  for(const r of runs){
    if(r.number===ticket.number)continue;
    const owner=assignments[r.number-1];
    // An absent owner retains the seat. No human attendance or interaction
    // is inferred from a substitute's synthetic trajectory.
    const driver=owner===holder && away?'stand-in-'+r.number:owner;
    rivals.push({run:r,owner,driver});
  }
  return playbackField(rivals,ticket.owner,assignments.length);
}

export function playbackField(rivals,competitor,entries){
  const ordered=rivals.slice().sort((a,b)=>a.run.finish-b.run.finish);
  function view(tick){
    const rows=[];
    for(const {run,driver} of rivals){
      if(tick>run.finish)continue;
      rows.push({id:driver,...run.at(tick),kind:'strawman',strawman:true,
        gate:run.gates.filter(t=>tick>=t).length});
    }
    return rows;
  }
  function order(ticks){
    if(!competitor)return null;
    const ahead=ordered.filter(r=>r.run.finish<ticks);
    return {entries,order:[...ahead.map(r=>r.owner),competitor]};
  }
  return {view,order};
}
