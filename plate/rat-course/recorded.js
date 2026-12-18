// Archived deltas apply only to isolated bodies from this registration.
// No live map, assigned ticket or passenger enters the decoder.
import {PLATE_HZ,PLATE_SCALE as S} from '../plate-movement.js';
import {controlsAt} from './field.js';
import {controls,departures} from './departures.js';
const courseId='rat-001/safe-side-practice-1';
const bankId='fd2fc945f569de442f276812ec5f604d9ab5b9b5a077b343c4f88cfe2d249eca';

function invalid(){throw Error('Incompatible Safe Side Jungle motion table');}
let loading;
export function practiceArchive(){
 if(!loading){
  loading=(async()=>{
   const {registration,data}=await import('./field-vectors.js');
   const zipped=Uint8Array.from(atob(data),s=>s.charCodeAt(0));
   const archive=new Blob([zipped]).stream().pipeThrough(new DecompressionStream('gzip'));
   const {course,bank,unit,hz,entries,count,total,checksum}=registration;
   const bytes=new Uint8Array(await new Response(archive).arrayBuffer());
   if(course!==courseId||bank!==bankId||unit!==S||hz!==PLATE_HZ||entries.length!==100||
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
   function passenger(number){
    if(!Number.isInteger(number)||number<1||number>entries.length)invalid();
    const [,start,duration,from]=entries[number-1];
    const b={x:start[0],y:start[1],z:start[2],grounded:true};
    let n=0,k=0,left=0,row;
    return {
     body:b,
     get complete(){return n>=duration;},
     advance(t){
      if(t!==n+1||n>=duration)invalid();
      if(!left){row=rows[keyAt(from+k++)];left=row[0];}
      b.x+=row[1];b.y+=row[2];b.z+=row[3];b.grounded=Boolean(row[4]);
      b.vx=row[1];b.vy=row[2];b.vz=row[3];left--;n++;
     }
    };
   }
   return {course,bank,checksum,count:entries.length,passenger};
  })();
  loading.catch(()=>{loading=null;});
 }
 return loading;
}

export function pilot(number){
 const entry=departures[number-1];
 if(!entry)throw RangeError('Unknown practice seat');
 const [carry,duration,variant,launch,lane,stream]=entry;
 let leg=0,frames=0,ticks=0;
 return {number,carry,duration,variant,launch,lane,
  get ticks(){return ticks;},
  get complete(){return leg>=stream.length;},
  next(){
   if(leg>=stream.length)return {};
   const a=controls[stream[leg]],input=controlsAt(a,frames++);
   ticks++;
   if(frames===a[0]){leg++;frames=0;}
   return input;
  }
 };
}
