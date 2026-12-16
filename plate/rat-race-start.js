import {PLATE_HZ,PLATE_SCALE,GRAVY_PHYSICS_REVISION} from './plate-movement.js';

import {raceMap,startOrigins} from './rat-race-registration.js';

// Local Gravy recordings cover only the crowded descent. No item, coin,
// gate, place or finish comes from this file. The subject runs live.
export const focusSeat=7;
export const startTicks=20*PLATE_HZ;
export const startRevision=GRAVY_PHYSICS_REVISION;
const invalid=()=>{throw Error('Incompatible starting field');};
export async function decodeStart(data,resident){
  const map=raceMap(resident);
  if(!map)invalid();
  const zipped=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
  const stream=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
  const length=new DataView(bytes.buffer).getUint32(0,true);
  const {level,terrain,hz,ticks,end,revision,formation,origins}=JSON.parse(new TextDecoder().decode(bytes.subarray(4,4+length)));
  const course=map.sharedJungle;
  if(level!==course.raceRecordId||terrain!==map.space.terrainRevision||hz!==PLATE_HZ||
      formation!==course.lineup.formation||JSON.stringify(origins)!==JSON.stringify(startOrigins(course.lineup))||
      ticks!==startTicks||revision!==startRevision||end.length!==course.lineup.seats.length)invalid();
  let pos=length+4;
  function read(){
    let n=0;
    for(let i=0;i<=28;i+=7){
      if(pos>=bytes.length)invalid();
      const c=bytes[pos++];n|=(127&c)<<i;
      if(c<128)return (n>>>1)^-(n&1);
    }
    invalid();
  }
  const rows=end.map((last,i)=>{
    const seat=course.lineup.seats[i];
    if(seat.number===focusSeat){
      if(last!==null)invalid();
      return null;
    }
    let x=seat.x*PLATE_SCALE,y=seat.y*PLATE_SCALE,z=seat.z*PLATE_SCALE;
    let dx=0,dy=0,dz=0,t=0;
    const path=new Int32Array(ticks*4);
    while(t<ticks){
      const code=read(),n=code>>1;
      if(n<1||t+n>ticks)invalid();
      dx+=read();dy+=read();dz+=read();
      for(let j=0;j<n;j++,t++){
        path[t*4]=x+=dx;path[t*4+1]=y+=dy;path[t*4+2]=z+=dz;path[t*4+3]=code&1;
      }
    }
    if(last.number!==seat.number||!Number.isInteger(last.air)||!Number.isInteger(last.last)||
       x!==last.body.x||y!==last.body.y||z!==last.body.z||
       z>=course.coins[0].z*PLATE_SCALE)invalid();
    return {path,last};
  });
  if(pos!==bytes.length)invalid();
  originsByField.set(rows,JSON.stringify(origins));
  return rows;
}
const loading=new WeakMap(),originsByField=new WeakMap();
export function compatible(field,map){
  return !!field&&originsByField.get(field)===JSON.stringify(startOrigins(map.sharedJungle.lineup));
}
export function loadStart(resident){
  const map=raceMap(resident);
  if(!map)return Promise.resolve(null);
  if(!loading.has(map))loading.set(map,import('./rat-race-start-data.js')
    .then(({data})=>decodeStart(data,map)).catch(()=>{loading.delete(map);return null;}));
  return loading.get(map);
}
export function followStart(driver,path,tick){
  const b=driver.body;
  if(tick===startTicks){
    driver.body=structuredClone(path.last.body);
    driver.stage=path.last.stage;driver.stuck=path.last.stuck;
    driver.air=path.last.air;driver.last=path.last.last;
    return;
  }
  const offset=(tick-1)*4,track=path.path;
  b.vx=track[offset]-b.x;b.vy=track[offset+1]-b.y;b.vz=track[offset+2]-b.z;
  b.x=track[offset];b.y=track[offset+1];b.z=track[offset+2];b.grounded=!!track[offset+3];
}
