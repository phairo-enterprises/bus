import {PLATE_HZ,PLATE_SCALE} from './plate-movement.js';

const empty=Object.freeze([]);
const tickValue=n=>Number.isSafeInteger(n)&&n>=0;
const decimal=n=>Number.isFinite(n)&&Number.isSafeInteger(Math.round(n*PLATE_SCALE));
const snapped=n=>Math.round(n*PLATE_SCALE)/PLATE_SCALE;
function samePublication(previous,incoming){
  return previous.length===incoming.length&&previous.every((a,i)=>{
    const b=incoming[i];
    return a===b||a&&b&&a.readerId===b.readerId&&a.phase===b.phase&&a.compilationId===b.compilationId&&
      a.plateId===b.plateId&&a.title===b.title&&a.readTick===b.readTick&&a.arrivalTick===b.arrivalTick&&
      a.position?.x===b.position?.x&&a.position?.y===b.position?.y&&a.position?.z===b.position?.z&&
      (a.motion===b.motion||Array.isArray(a.motion)&&Array.isArray(b.motion)&&
        a.motion.length===b.motion.length&&a.motion.every((value,j)=>value===b.motion[j]));
  });
}
function routeFor(row,tick){
  const m=row.motion;
  if(!['visiting','returning'].includes(row.phase)||!Array.isArray(m)||m.length<8||m.length>80||
    m.length%4||!tickValue(m[0])||m[0]>tick||!m.slice(1,4).every(decimal))return null;
  let end=m[0];
  for(let i=4;i<m.length;i+=4){
    if(!tickValue(m[i])||!m[i]||![m[i+1],m[i+2],m[i+3]].every(decimal))return null;
    end+=m[i];
  }
  return tick<end&&tickValue(end)?{motion:m,end}:null;
}
function positionAt({motion:m},tick){
  let t=tick-m[0],x=m[1],y=m[2],z=m[3];
  for(let i=4;i<m.length;i+=4){
    const duration=m[i],dx=m[i+1],dy=m[i+2],dz=m[i+3];
    if(t<=duration)return {x:snapped(x+dx*t/duration),y:snapped(y+dy*t/duration),z:snapped(z+dz*t/duration)};
    x+=dx;y+=dy;z+=dz;t-=duration;
  }
  return {x,y,z};
}

// Draw only geometry already committed by the host. Reaching the last sample
// holds the travelling icon there until the host reports arrival or rerouting.
export function createSharedNewsReaders(){
  let publication=-1,sourceTick=-1,received=0,presented=-1,displayFloor=-1,end=-1,seed=null;
  let entries=empty,visible=empty,wire=empty,held=false;
  function clear(){
    publication=sourceTick=presented=displayFloor=end=-1;seed=null;entries=visible=wire=empty;held=false;
  }
  function receive(sample,time){
    if(!Array.isArray(sample?.newsReaders)||!tickValue(sample.tick))return;
    const stamp=tickValue(sample.newsTick)?sample.newsTick:sample.tick;
    if(seed!==sample.seed)clear();
    if(stamp<publication||stamp===publication&&sample.tick<sourceTick)return;
    if(stamp===publication&&samePublication(wire,sample.newsReaders)){
      // Several seat frames can carry one desk publication. Updating the
      // observer clock preserves the displayed pose when a heartbeat is late.
      if(sample.tick>sourceTick){sourceTick=sample.tick;received=time;held=false;}
      return;
    }
    displayFloor=held?stamp:Math.max(stamp,presented);
    seed=sample.seed;publication=stamp;sourceTick=sample.tick;received=time;held=false;
    wire=sample.newsReaders;
    entries=wire.flatMap(raw=>{
      if(!raw?.position||![raw.position.x,raw.position.y,raw.position.z].every(decimal))return [];
      const {motion,...row}=raw;
      return [{row,route:routeFor(raw,stamp)}];
    });
    end=entries.reduce((largest,e)=>Math.max(largest,e.route?.end??stamp),stamp);
    visible=entries.map(({row})=>row);presented=stamp;
  }
  function view(time,connected){
    if(!connected){held=true;return visible;}
    if(held||!entries.length||presented>=end)return visible;
    const elapsed=Math.max(0,Math.floor((time-received)*PLATE_HZ/1000));
    const tick=Math.min(end,Math.max(displayFloor,Math.max(publication,sourceTick)+elapsed));
    if(tick<=presented)return visible;
    visible=entries.map(({row,route},i)=>!route||route.end<=presented?visible[i]:{...row,position:positionAt(route,tick)});
    presented=tick;return visible;
  }
  return {receive,view,clear};
}
