// Local native registration and adjudication. Nothing in this module writes a
// ranked result, updates the public wallet or casts metres into plate units.
import {PLATE_SCALE as S,PLATE_HZ,BASIS_SCALE,compileMovement,MOVEMENT_COMPONENTS,
 spawnPlateBody,stepPlateBody,bodyInVoid} from '../../plate-movement.js';
import {footing,crossed,cell,coinCells} from '../race.js';
export {footing};
import {occupiesStartingBlock} from '../../jungle-lineup.js';
import {missionRun,observeMission,winnerResidence} from './missions.js';

import {voyageStage} from './voyage.js';
import {ballPrograms} from './programs.js';
import {surveyWindow} from '../survey-window.js';
import {shunts} from './shunts.js';
import {registration} from './registration.js';
import {lane,gearFor,carried} from './open-road.js';
import {createObjectives} from './objectives.js';
export {registration};

// Same five-second earned boost as the existing Jungle companion.
const monkeyBurstPlan=compileMovement({id:'monkey-burst',name:'Monkey Ball',
 script:[['stride',66],['leap',106],['gravity',3],['blink',96]]});
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy);
const skills={groundJump:true,airJump:true,groundDash:true,airDash:true};
const front={rightX:BASIS_SCALE,rightZ:0,invertedPitch:false};
const natural=v=>Number.isSafeInteger(v)&&v>=0;
const xyz=b=>({x:b.x/S,y:b.y/S,z:b.z/S,grounded:b.grounded});
const near=(a,b,w=22,h=22,d=20)=>Math.abs(a.x-b.x)<=w&&Math.abs(a.y-b.y)<=h&&Math.abs(a.z-b.z)<=d;
const visit=(r,kind,fields={})=>observeMission(r.mission,{id:r.id,host:r.host,level:r.level,kind,...fields});
export function starter(map,where){
 const body=spawnPlateBody(where.x,where.y,{...map,space:{...map.space,spawnZ:where.z}});
 if(!body.grounded)throw Error('Unresolved native start');
 return body;
}
export function createHeat(map,{level=1,id,host,home,away=false,history=()=>{},objectives=null,paidDash,practiceOnly=false,fast=true,league=null,challenge=null,activity}){
 if(!id||!host)throw Error('Race and host required');
 objectives??=createObjectives({world:map,level,activity});
 const transport=objectives.scene??voyageStage(map,level,objectives.field?.sail);
 const rules=registration(map,level),{course,coins,checkpoints,exit}=rules;
 if(transport?.map)map=transport.map;
 const cells=coinCells(coins),players=new Map(),taken=new Map(),order=[],journal=[];
 const sites=map.ratWorld.ctx.blocks.get(level).sites;
 let started=false,clock=0,title=home??null,full=false,meeting=null;
 const log=(r,kind,detail={})=>journal.push({tick:clock,racer:r.owner,kind,...detail});
 const survey=surveyWindow(map),scripts=ballPrograms(log);
 const charge=rules.entryFee?true:paidDash;
 const contact=shunts(level,objectives,log,charge,!rules.entryFee),roads=lane(map.ratWorld,level);
 function enroll({owner,seatOwner=owner,number,body,carry=0,snack=0,ball='Gravy',contract=null,rival=null,equipment=null}){
  if(objectives.scene?.reserved||!owner||!seatOwner||started||!natural(carry)||!natural(snack)||snack>(objectives.scene?.inventory??0)||players.has(owner)||!Number.isInteger(number)||number<1||number>100||
    [...players.values()].some(p=>p.number===number||p.seatOwner===seatOwner))return null;
  if(rules.entryFee&&carry<rules.entryFee)return null;
  const seat=rules.seats[number-1];
  if(!seat)return null;
  if(!body)body=starter(map,seat);
  if([...players.values()].some(p=>p.body===body))return null;
  const ticket={id,owner,seatOwner,host,number,level,source:rules.id};
  const run={...ticket,body,seat,carry,snack,rival,bank:carry,phase:'registered',gate:0,count:0,
   place:null,physical:null,support:null,mission:missionRun({...ticket,ball}),contract,equipment};
  if(roads){run.fast=fast;run.gear=8;}
  players.set(owner,run);
  return run;
 }
 function begin(){
  if(started||!players.size)return false;
  started=true;
  for(const r of players.values()){
   const point=xyz(r.body);
   const admitted=occupiesStartingBlock(map.space,r.seat,point);
   r.phase=admitted?'running':'forfeit';
   if(admitted&&rules.entryFee){
    r.bank-=rules.entryFee;
    log(r,'entry',{seat:r.number,amount:rules.entryFee,bank:r.bank});
   }
   if(admitted)Object.assign(r,{physical:footing(map,r.body)?.area??level,support:footing(map,r.body)?.support??null});
   log(r,r.phase,{seat:r.number,at:[point.x,point.y,point.z]});
  }
  objectives.open?.(players,{id,host,log,visit});
  contact.open(players);scripts.open(players);
  full=players.size===100&&rules.seats.length===100&&[...players.values()].every(p=>p.phase==='running');
  meeting=league?.open({host,id,level,players,full,challenge})??null;
  if(league&&!practiceOnly)title=league.at(level);
  return true;
 }
 function collect(r,p){
  // Ownership is the race instance, never the mesh touched or the map viewed.
  if(taken.has(p.id)||p.course!==course||r.host!==host||r.id!==id||r.level!==level||r.phase!=='running')return false;
  taken.set(p.id,r.owner);r.bank+=p.value;r.count+=p.value;
  log(r,'coin',{id:p.id,value:p.value,bank:r.bank});
  if(scripts.installed)scripts.pickup(r);
  if(level===1&&r.gate===1&&p.z>checkpoints[1].z)visit(r,'far-pick');
  return true;
 }
 function finish(r,details={}){
  if(r.phase!=='running')return;
  order.push(r.owner);r.phase='finished';r.place=order.length;r.elapsed=clock;
  visit(r,'finish',{...details,place:r.place});
  log(r,'finish',{place:r.place,bank:r.bank,full});
  // Stand-ins keep the recorded drive, never the absent owner's win.
  if(r.seatOwner!==r.owner)r.mission.won=false;
  const result=meeting?.accept(r,details);
  const eligible=!practiceOnly&&full&&!details.exhibition&&!details.rehearsal&&
    (!meeting||meeting.eligible&&(r.place!==1||!!result));
  if(eligible&&r.place===1)title=result?.title??(league?league.at(level):winnerResidence(title,r.seatOwner,away));
  r.eligible=eligible;if(scripts.installed)scripts.award(r);objectives.after?.(r);
  // Forward to a caller-owned, isolated World's Fastest history sink only.
  history({owner:r.owner,heat:id,level,host,number:r.number,place:r.place,ticks:clock,hz:PLATE_HZ,
   registration:rules.id,eligible,practice:true,bank:r.bank,...(r.seatOwner!==r.owner?{seatOwner:r.seatOwner}:{})});
 }
 // After the finish the same local avatar may leave the venue on foot.
 // No race inventory, placement or title is attached to the walk.
 const walkers=new Set();
 function raid(r){
  if(level!==15||players.get(r.owner)!==r||r.phase!=='finished'||r.released||r.raidLost)return false;
  r.raiding=true;r.spoils??=0;return true;
 }
 function travel(r,input={},basis=front){
  if(!players.has(r.owner)||players.get(r.owner)!==r||r.phase!=='finished'||r.released)return null;
  if(!walkers.has(r))walkers.add(r);
  const t=r.travelClock??clock;
  stepPlateBody(r.body,{...input,teleport:false},plan,map,map.space.width*S,skills,basis,t,t+1);
  r.travelClock=t+1;
  const lost=r.body.warpSequence||bodyInVoid(map,r.body),f=lost?null:footing(map,r.body);
  if(f){r.support=f.support;r.physical=f.area;}
  if(level===15&&r.raiding){
   if(lost){r.raiding=false;r.raidLost=true;}
   for(const p of cells.get(cell(r.body.x/S,r.body.z/S))??[]){
    if(taken.has(p.id)||p.course!==course||p.support!==f?.support||!near(xyz(r.body),p))continue;
    taken.set(p.id,r.owner);r.spoils+=p.value;
    log(r,'raid',{id:p.id,value:p.value,spoils:r.spoils,at:r.travelClock});
   }
  }
  return {lost:!!lost,floor:f};
 }
 function retire(r){
  if(players.get(r.owner)!==r||r.phase!=='running')return false;
  r.phase='retired';log(r,'retired');objectives.after?.(r);return true;
 }
 function advance(inputs,basis=front,guests){
  if(!started)return;
  const collected=[],lines=[];
  clock++;
  // Share physical load and carriage only. Guest inputs, pickups and results
  // belong to their own registration in the same coordinate system.
  if(transport?.advance){
   let load=players;
   if(guests?.length){
    load=new Map(players);
    for(const r of guests)if(r.phase==='running'&&r.level!==level)load.set(r,r);
   }
   transport.advance(clock,load,log);
  }
  if(scripts.installed)scripts.begin();
  for(const r of players.values()){
   if(r.phase!=='running')continue;
   const b=r.body,before=xyz(b),key=inputs?.get(r.owner)??{};
   const entry=objectives.scene?.steer?.(r,key,log)??key;
   if(r.phase!=='running')continue;
   const intent=objectives.movement?.(r,entry)??entry,priorDash=b.dashTicks;
   const dir=basis instanceof Map?basis.get(r.owner)??front:basis;
   let at=survey(b);const sample=scripts.installed?scripts.drive(r,at,intent,dir,clock):null;
   const input=contact.steer(r,r.slipstream?carried(r,sample?.input??intent,dir):sample?.input??intent);
   const climbing=!r.kit?.silenced&&r.tree?.step(map.sharedJungle,b,input);
   const base=r.tree?.boosted&&!r.kit?.silenced?monkeyBurstPlan:sample?.plan??plan;
   const drive=roads||r.slipstream?gearFor(r,b,input,base,roads):base;
   if(!climbing)stepPlateBody(b,{...input,teleport:false},drive,
    sample?.map??at,map.space.width*S,skills,dir,clock-1,clock,sample?.outcome);
   if(sample)scripts.advanced(r,sample);
   if(transport?.recover?.(r,input,log,clock))at=survey(b);
   if(b.warpSequence||bodyInVoid(map,b)){
    r.phase='void';log(r,'void',{point:xyz(b)});objectives.after?.(r);continue;
   }
   contact.advanced(r,priorDash);
   const now=xyz(b),floor=footing(at,b);
   // Approaching the far plate from the return path is not a jump. Trace
   // takeoff and the very next grounded contact in this registered run.
   if(level===1&&r.gate===1&&!r.mission.cut){
    if(before.grounded&&!now.grounded){
     r.cutFlight=r.support===sites['cut-lip'].support&&now.z>before.z?{tick:clock,z:before.z}:null;
    }else if(now.grounded&&r.cutFlight){
     if(floor?.support===sites['cut-land'].support&&now.z>r.cutFlight.z){
      visit(r,'cut');log(r,'cut',{launched:r.cutFlight.tick,from:r.support,to:floor.support});
     }
     r.cutFlight=null;
    }
   }
   if(floor){
    if(floor.area!==r.physical)log(r,'arrival',{area:floor.area,support:floor.support,at:[now.x,now.y,now.z]});
    r.support=floor.support;r.physical=floor.area;
   }
   for(const coin of cells.get(cell(now.x,now.z))??[]){
    if(!taken.has(coin.id)&&near(now,coin)&&(coin.airborne?!now.grounded:floor?.support===coin.support))
     collected.push({r,coin,d:Math.hypot(now.x-coin.x,now.z-coin.z)});
   }
   for(const [i,gate] of checkpoints.entries()){
    const hit=crossed(before,now,gate);
    if(hit)lines.push({r,hit,number:i+1,gate});
   }
   if(exit){
    const hit=crossed(before,now,exit,32,60);
    if(hit)lines.push({r,hit});
   }
   objectives?.step?.(r,{before,now,input,floor,clock,finish,visit,log});
  }
  // Nearest first at the same tick, seat as the stable tie-break. Picks are
  // unique within this heat. The course file is never mutated by a race.
  collected.sort((a,b)=>a.d-b.d||a.r.number-b.r.number);
  for(const {r,coin} of collected)collect(r,coin);
  contact.apply();
  if(transport?.after)for(const r of players.values())if(r.phase==='running')transport.after(r,log);
  lines.sort((a,b)=>a.hit.fraction-b.hit.fraction||a.r.number-b.r.number);
  for(const {r,hit,number,gate} of lines){
   if(r.phase!=='running')continue;
   if(gate){
    const reason=number<=r.gate?'repeat':number!==r.gate+1?'order':
     gate.reverse===false&&hit.direction<0?'direction':r.bank<gate.requiredCoins?'balance':null;
    log(r,'gate',{number,...hit,accepted:reason===null,reason,bank:r.bank});
    if(reason===null){
     r.gate=number;
     visit(r,'gate',{number,accepted:true,direction:hit.direction});
    }
   }else if(r.gate===checkpoints.length&&hit.direction===1)finish(r);
   else log(r,'exit-denied',{...hit,gate:r.gate});
  }
  objectives.resolve?.({clock,finish,taken});
  for(const r of players.values())if(r.phase==='eliminated'&&!r.notified){
   r.notified=true;objectives.after?.(r);
  }
 }
 return {id,host,level,map,rules,objectives,contact,enroll,begin,advance,retire,travel,raid,players,taken,order,journal,
  get clock(){return clock;},get full(){return full;},get title(){return title;},get meeting(){return meeting&&{eligible:meeting.eligible,defended:meeting.defended,duplicate:meeting.duplicate};}};
}
