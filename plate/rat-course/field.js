// Choose a practice field before the signal. Each seat supplies only native
// input changes. Coins, order, physical contacts and exits remain live.
import {acceptedInput} from '../native-movement-history.js';
import {controls,departures} from './departures.js';
const bare=new Map();
const registered=k=>{
 if(!bare.has(k))bare.set(k,acceptedInput([0,0,0,0,0,0,0,0,0,k,0,0,0]));
 return bare.get(k);
};
export function controlsAt(a,i){
 if(a.length===2)return registered(a[1]);
 const input={jump:i===a[6]||i===a[7],dash:i===a[5]};
 if(i>=a[8]&&i<a[1]){
  const start=a.length>9&&i>=a[9]?10:2;
  if(a[start+2])input.stick={x:a[start],z:a[start+1],strength:a[start+2]};
 }
 return input;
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

export function linePractice(heat,driver,size,table){
 if(heat.level!==1||![1,5,100].includes(size))throw RangeError('Unknown opening field');
 const rows=size===1?[]:size===5?[26,51,75,100,1].filter(k=>k!==driver.number).slice(0,4):
  Array.from({length:100},(_,i)=>i+1).filter(k=>k!==driver.number);
 const participants=rows.map(n=>{
  const route=pilot(n);
  const racer=heat.enroll({owner:'Seat '+n,number:n,carry:route.carry});
  if(!racer)throw Error('Occupied practice seat '+n);
  if(table)racer.playback=table.passenger(racer);
  return {route,racer};
 });
 return {roster:participants.map(o=>o.racer),
  fill(inputs){
   for(const {route,racer} of participants){
    if(racer.phase!=='running'){inputs.delete(racer.owner);continue;}
    if(racer.playback?.complete||route.complete){heat.retire(racer);inputs.delete(racer.owner);continue;}
    if(!racer.playback)inputs.set(racer.owner,route.next());
   }
  }
 };
}
