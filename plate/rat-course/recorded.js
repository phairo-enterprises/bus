// The full field runs on the same numerical lattice and at the same rate
// as its local driver. These deltas have no authority over the race ledger.
import {PLATE_HZ,PLATE_SCALE as S} from '../plate-movement.js';
import {openingId,openingDigest} from './stage.js';
import {departures} from './departures.js';

function invalid(){throw Error('Incompatible Safe Side Jungle motion table');}
let loading;
export function prepareField(map){
 if(!map?.ratWorld||map.sharedJungle.raceRecordId!==openingId)return Promise.reject(Error('Practice map required'));
 if(!loading){
  loading=(async()=>{
   const {registration,data}=await import('./field-vectors.js');
   const zipped=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
   const archive=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
   const {course,bank,unit,hz,entries,count,total,checksum}=registration;
   const bytes=new Uint8Array(await new Response(archive).arrayBuffer());
   if(course!==openingId||bank!==openingDigest||unit!==S||hz!==PLATE_HZ||entries.length!==100||
      count<1||count>65536||bytes.length!==count*20+total*2)invalid();
   const buf=new DataView(bytes.buffer),offset=count*20;
   const rows=Array.from({length:count},(_,i)=>Array.from({length:5},(_,j)=>buf.getInt32((i+j*count)*4,true)));
   const keyAt=i=>bytes[offset+i]+256*bytes[offset+total+i];
   let cursor=0;
   for(const [i,[number,start,duration,from,length]]of entries.entries()){
    if(number!==i+1||start.length!==3||duration!==departures[i][1]||from!==cursor||length<1||from+length>total)invalid();
    let ticks=0;
    while(cursor<from+length){
     const step=rows[keyAt(cursor++)];
     if(!step||step[0]<1||step[4]<0||step[4]>1)invalid();
     ticks+=step[0];
    }
    if(ticks!==duration)invalid();
   }
   if(cursor!==total)invalid();
   function passenger(r){
    const b=r.body,[number,start,duration,from]=entries[r.number-1];
    if(number!==r.number||start[0]!==b.x||start[1]!==b.y||start[2]!==b.z)invalid();
    let n=0,k=0,left=0,row;
    return {
     get complete(){return n>=duration;},
     advance(t){
      if(t!==n+1||n>=duration)invalid();
      if(!left){row=rows[keyAt(from+k++)];left=row[0];}
      b.x+=row[1];b.y+=row[2];b.z+=row[3];b.grounded=Boolean(row[4]);
      b.vx=row[1];b.vy=row[2];b.vz=row[3];left--;n++;
     }
    };
   }
   return {checksum,passenger};
  })();
  loading.catch(()=>{loading=null;});
 }
 return loading;
}
