// Neighboring practice traffic from actual accepted control streams.
// Every entry is advanced from its own registered contact. No peer has
// write access to the other heat's gate, coin, placement or mission state.
import {PLATE_SCALE as S,BASIS_SCALE as K} from '../../plate-movement.js';
import {createHeat} from './race.js';
import {trafficLines} from './neighbors.js';
const live=r=>r.phase==='running';
const speed=r=>Math.hypot(r.body.vx,r.body.vz)/S;
const pos=r=>[r.body.x/S,r.body.y/S,r.body.z/S];
const separation=(a,b)=>Math.hypot(a.body.x-b.body.x,a.body.y-b.body.y,a.body.z-b.body.z)/S;
const meetingAt=[19,87,27,1];
export const otherRace=level=>meetingAt.includes(level)?({1:99,19:87,27:17,87:19})[level]:null;

export function sharedCrossing(a,b){
 if(!a||!b||a===b||a.map.ratWorld.ctx!==b.map.ratWorld.ctx||a.level===b.level||
  a.id===b.id&&a.host===b.host)throw Error('Distinct entries in the same connected terrain required');
 const road=a.level===87?a:b.level===87?b:null,visitor=a===road?b:a;
 let first=a.clock,second=b.clock;
 const recent=new Map(),reports=[];
 function settle(){
  // Only one simultaneous movement earns an encounter.
  if(a.clock<=first||b.clock<=second)return false;
  first=a.clock;second=b.clock;
  if(!road)return true;
  for(const car of road.players.values())if(live(car))for(const local of visitor.players.values())if(live(local)){
   const key=car.number+'/'+local.number,d=separation(car,local);
   if(d>74){recent.delete(key);continue;}
   if(d>32||recent.has(key)||speed(car)<6)continue;
   if(car.drag||local.slipstream?.ticks)continue;
   recent.set(key,true);
   const n=speed(car)*S;
   local.slipstream={duration:120,ticks:120,x:Math.round(car.body.vx*K/n),z:Math.round(car.body.vz*K/n)};
   car.drag=12;
   reports.push({road:{heat:road.id,host:road.host,owner:car.owner,tick:road.clock,feet:pos(car),speed:speed(car)},
    local:{heat:visitor.id,host:visitor.host,owner:local.owner,tick:visitor.clock,feet:pos(local),speed:speed(local)},
    distance:d,delay:car.drag,boost:local.slipstream.ticks});
  }
  return true;
 }
 return {settle,reports};
}

export function pilot(rows,rider){
 let i=0,t=0,lift=0;
 return ()=>{
  if(i===rows.length)return null;
  const [duration,hold,x,z,p,dash,j1,j2,delay,shift,tx,tz,tp]=rows[i];
  // At the high turn an actual knock shortens the powered approach.
  if(!t)lift=rider.level===19&&i===6&&rider.slipstream?.ticks>=100?56:0;
  const input={dash:t===dash,jump:t===j1||t===j2};
  if(t>=delay&&t<hold-lift&&p)input.stick=shift&&t>=shift?{x:tx,z:tz,strength:tp}:{x,z,strength:p};
  if(++t===duration-lift){t=0;i++;}
  return input;
 };
}
export function traffic(heat,stagger){
 const level=otherRace(heat.level);
 if(!level)return null;
 const world=heat.map,other=createHeat(world,{id:heat.id+'/passing-'+level,level,host:'nearby-'+level,practiceOnly:true});
 const driver=other.enroll({owner:'Passing '+level,number:1,carry:level===99?18:0});
 if(level===99)other.enroll({owner:'Lower challenger',number:59,carry:10});
 const inputs=new Map(),read=pilot(trafficLines[level],driver);
 let delay=stagger??(heat.level===87?3106:heat.level===19?-3106:0),started=false;
 const begin=()=>{
  if(started)return;
  if(!other.begin()||!live(driver))throw Error('Unregistered passing practice');
  started=true;
 };
 function advance(){
  if(delay<0){delay++;return;}
  begin();
  if(!live(driver))return;
  const frame=read();
  if(frame){inputs.set(driver.owner,frame);other.advance(inputs);}
  else if(level===99&&other.clock<120*40){inputs.clear();other.advance(inputs);}
  else other.retire(driver);
 }
 // Heat 19 can already be approaching the shared turn at signal time.
 // Its earlier departure is driven with the same controls, never teleported.
 while(delay>0){advance();delay--;}
 const meet=sharedCrossing(heat,other);
 return {level,other,driver,meet,advance(){advance();meet.settle();},
  active(){return started?[...other.players.values()].filter(live):[];},
  close(){for(const p of other.players.values())if(live(p))other.retire(p);}
 };
}
