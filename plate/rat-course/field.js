// Input witnesses for historical audits. No registration or heat mutation.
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
