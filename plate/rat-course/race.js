// Safe Side Jungle. Native Gravy, separate start list and finite pickups.
// This is a local practice result. Booking, storage and titles stay in World.
import {PLATE_SCALE as S,PLATE_HZ,BASIS_SCALE,compileMovement,MOVEMENT_COMPONENTS,
 spawnPlateBody,stepPlateBody,bodyInVoid} from '../plate-movement.js';
import {plateFloorAtFixed,platesAtFixed,solidsInBounds} from '../tectonic-plates.js';
import {workshopVerticalSpan} from '../workshop-contacts.js';
import {occupiesStartingBlock} from '../jungle-lineup.js';
import {surveyWindow} from './survey-window.js';
import {openingId} from './stage.js';
import {levelOneId} from './level-one-stage.js';

const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
const front={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const xyz=b=>({x:b.x/S,y:b.y/S,z:b.z/S,grounded:b.grounded});
const near=(a,b)=>Math.abs(a.x-b.x)<=22&&Math.abs(a.y-b.y)<=22&&Math.abs(a.z-b.z)<=20;
export function crossed(a,b,g,width=28,height=78){
 if((a.z<g.z)===(b.z<g.z))return null;
 const fraction=(g.z-a.z)/(b.z-a.z);
 const x=a.x+fraction*(b.x-a.x),y=a.y+fraction*(b.y-a.y);
 if(Math.abs(x-g.x)>width||Math.abs(y-g.y)>height)return null;
 return {direction:Math.sign(b.z-a.z),at:[x,y,g.z],fraction};
}
export function footing(map,body){
 if(!body.grounded)return null;
 for(const p of platesAtFixed(map,body.x,body.z,S))if(plateFloorAtFixed(p,body.x,body.z,S)===body.y)
  return {support:p.id,area:p.id.startsWith('rat-')?Number(p.id.slice(4,7)):p.id.startsWith('s9-')?1:null};
 // Only the exact current top is a standing contact. Distant coil faces
 // in the same column cannot provide it. Keep native order on a tie.
 const x=body.x/S,z=body.z/S,y=body.y/S,d=map.space.radius;
 for(const f of solidsInBounds(map,x-d,x+d,z-d,z+d,map.space.roundSolids)){
  if(f.top>y||f.bottom<y)continue;
  if(workshopVerticalSpan(f,body.x,body.z,d*S,S)?.top===body.y)
   return {support:f.owner,area:f.owner?.startsWith('s9-')?1:null};
 }
 return null;
}
export const cell=(x,z)=>Math.floor(x/128)+','+Math.floor(z/128);
export function coinCells(coins){
 const cells=new Map();
 for(const coin of coins){
  const keys=new Set();
  for(const x of [coin.x-22,coin.x+22])for(const z of [coin.z-20,coin.z+20])keys.add(cell(x,z));
  for(const key of keys){
   if(!cells.has(key))cells.set(key,[]);
   cells.get(key).push(coin);
  }
 }
 return cells;
}
export function practiceRace(map,id,history=()=>{}){
 const registration=map?.sharedJungle?.raceRecordId;
 if(!id||![openingId,levelOneId].includes(registration)||!map.ratWorld)throw Error('Missing practice registration');
 const {coins,checkpoints,exit:[x,y,z],lineup}=map.sharedJungle;
 const host='Safe Side Jungle',level=1,exit={x,y,z},seats=lineup.seats;
 const cells=coinCells(coins),players=new Map(),taken=new Map(),order=[],journal=[];
 const survey=surveyWindow(map);
 let started=false,clock=0,full=false;
 const log=(r,kind,detail={})=>{
  if(kind==='gate'||kind==='exit-denied')r.last={tick:clock,kind,...detail};
  journal.push({tick:clock,racer:r.owner,kind,...detail});
 };
 function enroll({owner,number,carry=0}){
  if(!owner||started||players.has(owner)||!Number.isInteger(number)||number<1||number>100||
     ![0,25,50,75].includes(carry)||[...players.values()].some(p=>p.number===number))return null;
  const seat=seats[number-1];
  const body=spawnPlateBody(seat.x,seat.y,{...map,space:{...map.space,spawnZ:seat.z}});
  const run={id,host,owner,number,seat,level,carry,bank:carry,body,phase:'registered',
   gate:0,count:0,place:null,physical:null,support:null};
  players.set(owner,run);return run;
 }
 function begin(){
  if(started||!players.size)return false;
  started=true;
  for(const r of players.values()){
   const p=xyz(r.body),ok=occupiesStartingBlock(map.space,r.seat,p);
   r.phase=ok?'running':'forfeit';
   if(ok)Object.assign(r,{physical:level,support:r.seat.support});
   log(r,r.phase,{seat:r.number,at:[p.x,p.y,p.z]});
  }
  full=players.size===100&&[...players.values()].every(p=>p.phase==='running');
  return true;
 }
 function retire(r){
  if(players.get(r.owner)!==r||r.phase!=='running')return false;
  r.phase='retired';log(r,'retired');return true;
 }
 function finish(r){
  order.push(r.owner);r.phase='finished';r.place=order.length;r.elapsed=clock;
  log(r,'finish',{place:r.place,bank:r.bank,full});
  history({owner:r.owner,heat:id,level,host,number:r.number,place:r.place,ticks:clock,hz:PLATE_HZ,
    registration,eligible:false,practice:true,bank:r.bank});
 }
 function advance(inputs,basis=front){
  if(!started)return;
  const collected=[],lines=[];
  clock++;
  for(const r of players.values()){
   if(r.phase!=='running')continue;
   const b=r.body,before=xyz(b),input=inputs?.get(r.owner)??{};
   const dir=basis instanceof Map?basis.get(r.owner)??front:basis;
   const at=survey(b);
   stepPlateBody(b,{...input,teleport:false},plan,at,map.space.width*S,skills,dir,clock-1,clock);
   if(b.warpSequence||bodyInVoid(map,b)){
    r.phase='void';log(r,'void',{point:xyz(b)});continue;
   }
   const now=xyz(b),floor=footing(at,b);
   if(floor){
    if(floor.area!==r.physical)log(r,'arrival',{area:floor.area,support:floor.support,at:[now.x,now.y,now.z]});
    r.support=floor.support;r.physical=floor.area;
   }
   for(const coin of cells.get(cell(now.x,now.z))??[]){
    if(!taken.has(coin.id)&&near(now,coin)&&floor?.support===coin.support)
     collected.push({r,coin,d:Math.hypot(now.x-coin.x,now.z-coin.z)});
   }
   for(const [i,gate] of checkpoints.entries()){
    const hit=crossed(before,now,gate);
    if(hit)lines.push({r,hit,number:i+1,gate});
   }
   const hit=crossed(before,now,exit,32,60);
   if(hit)lines.push({r,hit});
  }
  // The nearest contact wins a shared pickup. The seat breaks an exact tie.
  collected.sort((a,b)=>a.d-b.d||a.r.number-b.r.number);
  for(const {r,coin} of collected){
   if(taken.has(coin.id)||coin.course!==map.sharedJungle.id||r.host!==host||r.id!==id||r.level!==level)continue;
   taken.set(coin.id,r.owner);r.bank+=coin.value;r.count+=coin.value;
   log(r,'coin',{id:coin.id,value:coin.value,bank:r.bank});
  }
  lines.sort((a,b)=>a.hit.fraction-b.hit.fraction||a.r.number-b.r.number);
  for(const {r,hit,number,gate} of lines){
   if(r.phase!=='running')continue;
   if(gate){
    const reason=number<=r.gate?'repeat':number!==r.gate+1?'order':r.bank<gate.requiredCoins?'balance':null;
    log(r,'gate',{number,...hit,accepted:reason===null,reason,bank:r.bank});
    if(!reason)r.gate=number;
   }else if(r.gate===checkpoints.length&&hit.direction===1)finish(r);
   else log(r,'exit-denied',{...hit,gate:r.gate});
  }
 }
 return {id,host,level,map,coins,checkpoints,exit,players,taken,order,journal,enroll,begin,advance,retire,
  get clock(){return clock;},get full(){return full;}};
}
