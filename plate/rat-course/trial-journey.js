// Cross the public walking routes with the same grounded player. Merely
// selecting a new practice start never transfers a mission, stake or prize.
import {directions} from './atlas/directions.js';
import {registration} from './challenges/registration.js';
import {occupiesStartingBlock} from '../jungle-lineup.js';
import {steer} from '../rat-race-steering.js';
import {PLATE_SCALE as S} from '../plate-movement.js';
import {feet} from '../runner-forecast.js';

export function trialJourney(heat,r,level){
  if(r.phase!=='finished'||r.attempt||r.raiding||r.released)return null;
  const {map}=heat,{ratWorld:model}=map,{table}=model.atlas;
  const goal=registration(map,level);
  const via=r.level===1&&level===23&&r.support===table[0].terminal.support?
    [table[0].terminal,model.ctx.sites.get('rat-001/low-finish'),table[22].entry]:null;
  const route=directions(model,level,{spot:feet(r.body),physical:r.physical,support:r.support,via});
  const stop=route.plan.findIndex(p=>p===table[level-1].entry);
  const seat=goal.seats[0];
  if(!seat||stop<0)return null;
  let distance=0,arrived=false;
  function advance(input,basis,manual){
    const before=feet(r.body);
    const next=route.follow(before,r.body.grounded?r.support:null);
    const point=route.index>=stop?seat:next;
    const dx=point.x-before.x,dz=point.z-before.z,d=Math.hypot(dx,dz);
    const motion=d<4?{}:steer(dx,dz,Math.min(1,d/45));
    const moved=manual?heat.travel(r,input,basis):heat.travel(r,motion);
    if(!moved||moved.lost)return {lost:true};
    const p=feet(r.body);
    distance+=Math.hypot(p.x-before.x,p.y-before.y,p.z-before.z);
    if(!manual&&distance>0&&r.body.grounded&&!r.body.vx&&!r.body.vz&&moved.floor?.support===seat.support&&
       occupiesStartingBlock(map.space,seat,p)){
      arrived=true;return {body:r.body,number:seat.number,level};
    }
    return null;
  }
  return {level,route,advance,get goal(){return route.index>=stop?seat:route.target;},get arrived(){return arrived;},get distance(){return distance;}};
}

// The canopy is a series of open jumps. Aim anew after each grounded
// contact, coasting toward the pad using observed Gravy stopping distance.
// Steering advice only. No forced landings, route clocks or pose samples.
export function canopy(r,path){
 const bySupport=new Map(path.map((p,i)=>[p.support,i]));
 let next=1,air=0,high=false;
 return ()=>{
  const b=r.body,p=feet(b);
  if(p.grounded&&bySupport.has(r.support)){
   const at=bySupport.get(r.support);
   const d=Math.hypot(path[at].x-p.x,path[at].z-p.z);
   next=d<8&&!b.vx&&!b.vz?at+1:at;
  }
  const goal=path[next];
  if(!goal)return {};
  const dx=goal.x-p.x,dz=goal.z-p.z,d=Math.hypot(dx,dz);
  const speed=Math.hypot(b.vx,b.vz)/S,toward=(dx*b.vx+dz*b.vz)/(d||1)/S;
  if(p.grounded){
   if(r.support===goal.support)return d>5&&toward<1.8?steer(dx,dz,Math.min(1,d/21)):{};
   air=0;high=p.y-goal.y>82;
   return {...steer(dx,dz),jump:true,dash:true};
  }
  const input=d>Math.max(0,2*speed*toward)+4?steer(dx,dz):{};
  if(++air===2&&high)input.jump=true;
  return input;
 };
}
