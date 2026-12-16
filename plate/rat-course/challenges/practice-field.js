// These drivers rehearse conditions that cannot complete with one entrant.
// All directions are inputs to the same Gravy step. They have no target
// poses, direct finish calls, substitutions for a heat or leaderboard writes.
import {wings,starts,branches} from './wings.js';
import {relayField} from './relay.js';
import {paceField} from './pace.js';
import {linePractice,controlsAt} from '../field.js';
import {PLATE_SCALE as S,BASIS_SCALE as K} from '../../plate-movement.js';
const running=r=>r.phase==='running';
const distance=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);
function towards(x,z,strength=1){
 const d=Math.hypot(x,z);
 return d<1?{}:{stick:{x:Math.round(x*K/d),z:Math.round(z*K/d),strength:Math.round(K*strength)}};
}
export function practiceField(heat,driver,openingSize=1,opponent=0){
 if(opponent){
  const field=paceField(heat,driver,opponent);
  if(field)return field;
 }
 const relay=relayField(heat,driver,!!opponent);
 if(relay)return relay;
 if(heat.level===100)return spiralField(heat,driver,openingSize);
 if(heat.level===1)return linePractice(heat,driver,openingSize);
 const n=heat.level,roster=[],focus=driver.number;
 const add=(number,name)=>{
  const entrant=heat.enroll({owner:name,number});
  if(!entrant)throw Error('Practice participant not seated');
  roster.push(entrant);return entrant;
 };
 if(n===21)add(focus===1?2:1,driver.rival);
 if([32,91,95,99].includes(n)){
  const other=heat.rules.seats.filter(k=>k.number!==focus)
   .sort((a,b)=>distance(b,driver.seat)-distance(a,driver.seat))[0];
  add(other.number,'Practice challenger');
 }
 if(n===94){
  const team=Math.floor((focus-1)/5),opp=team===0?1:0;
  for(const base of [team,opp])for(let i=1;i<=5;i++){
   const seat=base*5+i;
   if(seat!==focus)add(seat,(team===base?'Team ':'Opposition ')+seat);
  }
 }
 const points=heat.rules.level===91?heat.map.ratWorld.courses[90]:null;
 const course=points?.routes.find(r=>r.role==='primary').sites.map(id=>heat.map.ratWorld.ctx.sites.get(id));
 let goal=1;
 function aim(r,t){
  if(n===21)return {right:true};
  if(t<45)return {};
  const b=r.body;
  if(n===91){
   if(goal>=course.length)goal=0;
   let p=course[goal];
   if(Math.hypot(p.x-b.x/S,p.z-b.z/S)<62){goal=(goal+1)%course.length;p=course[goal];}
   return {...towards(p.x-b.x/S,p.z-b.z/S),jump:t%270===0,dash:t%210===0};
  }
  const rivals=[...heat.players.values()].filter(q=>running(q)&&r.goal.team!==q.goal.team);
  const enemy=rivals.sort((u,v)=>distance(u.body,b)-distance(v.body,b)||u.number-v.number)[0];
  if(!enemy)return {};
  const x=(enemy.body.x-b.x)/S,z=(enemy.body.z-b.z)/S;
  const d=Math.hypot(x,z),u=(t+7*r.number)%180;
  const angle=u<36?.46:u<94?-.18:.19;
  if(d<10)return towards(80*Math.cos(r.number),80*Math.sin(r.number),.72);
  const shift=t%72===r.number%72;
  return {...towards(x-z*angle,z+x*angle,d<100?.64:1),dash:shift&&d<=115&&r.bank>=3};
 }
 return {roster,fill(inputs,t){
  for(const r of roster){
   if(running(r))inputs.set(r.owner,aim(r,t));
   else inputs.delete(r.owner);
  }
 }};
}

export function wingPilot(number){
 const [side,...first]=starts[number-1];
 const route=[...first,...branches[side]];
 let ix=0,t=0;
 return {side,get complete(){return ix>=route.length;},next(){
  const step=wings[route[ix]];
  if(!step)return {};
  const key=controlsAt(step,t++);
  if(t===step[0]){ix++;t=0;}
  return key;
 }};
}
export function spiralField(heat,driver,size){
 if(heat.level!==100||![1,5,100].includes(size))throw RangeError('Unknown duel size');
 const seats=(size===1?[]:size===5?[1,2,26,51,100,74]:Array.from({length:100},(_,i)=>i+1))
  .filter(k=>k!==driver.number).slice(0,size-1);
 const side=seats.map(n=>{
  const racer=heat.enroll({number:n,owner:n===1?'Solo':'Wing '+n});
  if(!racer)throw Error('Occupied duel seat '+n);
  return {racer,pilot:wingPilot(n)};
 });
 return {roster:side.map(a=>a.racer),fill(inputs){
  for(const {racer,pilot} of side){
   if(racer.phase!=='running'){inputs.delete(racer.owner);continue;}
   if(pilot.complete){heat.retire(racer);inputs.delete(racer.owner);continue;}
   inputs.set(racer.owner,pilot.next());
  }
 }};
}
