import {spawnPlateBody} from './plate-movement.js';
import {jungleSeats,occupiesStartingBlock} from './jungle-lineup.js';
import {raceWindow} from './rat-race-window.js';
import {raceDriver} from './rat-race-steering.js';
import {feet} from './runner-forecast.js';
import {jungleApproach} from './jungle-approach.js';
import {jungleGround} from './jungle-ground.js';
import {junglePilot} from './jungle-pilot.js';

const prepared=new WeakMap();
const near=(p,m,w,h)=>Math.abs(p.x-m.x)<=w&&Math.abs(p.y-m.y)<=h&&Math.abs(p.z-m.z)<=20;
const invalid=()=>{throw Error('Invalid Jungle field.');};

// Copy numbers into reusable field-local slots. Keep no pilot, body or
// movement references and allocate detached, frozen values only on read.
function copyStick(out,stick){
  out.x=stick?.x;out.z=stick?.z;out.strength=stick?.strength;
}
function copyBody(out,b){
  out.x=b.x;out.y=b.y;out.z=b.z;out.vx=b.vx;out.vy=b.vy;out.vz=b.vz;
  out.lookX=b.lookX;out.lookZ=b.lookZ;out.grounded=b.grounded;
  out.activeCode=b.motion?.activeCode??null;
  out.steering=b.motion?.steering??null;
  copyStick(out.activeStick,b.motion?.activeStick);
}
const readStick=s=>s.x===undefined?null:Object.freeze({...s});
const readBody=b=>Object.freeze({...b,activeStick:readStick(b.activeStick)});

export function prepareJungleRivals(map){
  if(prepared.has(map))return prepared.get(map);
  const course=map.sharedJungle,seats=course.lineup.seats;
  if(course.raceRecordId!=='rat-001/super-s9-r11-1'||map.space.radius!==16||
     map.space.terrainRevision!=='7ae4a028f3ea3c7b8dcf7b786540cdd1672d01a04af97f92d37c1268e0073048'||
     seats.length!==100||seats.some((s,i)=>s.number!==i+1||!occupiesStartingBlock(map.space,s,{...s,grounded:true})))invalid();
  const ground=jungleGround(map),approach=jungleApproach(map,ground.basin);
  const [x,y,z]=course.exit;
  const coins=course.coins.map((c,index)=>({...c,index})).sort((a,b)=>a.x-b.x||a.index-b.index);
  const profile={map,ground,approach,coins,seats,checkpoints:course.checkpoints,exit:{x,y,z},
    movement:raceDriver(map,raceWindow(map))};
  prepared.set(map,profile);
  return profile;
}

// A ticket owns one field. The caller handles the player's body, entry
// charge and settlement. A substitute drives against the owner's wallet.
export function jungleRivals(profile,ticket,point,balances=new Map()){
  const {map,movement,seats,coins,checkpoints,exit}=profile;
  const taken=new Set(),contacts=[],places=[],pilot=junglePilot(profile,taken);
  const racers=jungleSeats(seats,ticket).map(({run:s,owner,driver})=>{
    const bank=balances.get(owner)??0;
    if(!Number.isSafeInteger(bank)||bank<0)invalid();
    const body=spawnPlateBody(s.x,s.y,{...map,space:{...map.space,spawnZ:s.z}});
    return {owner,driver,body,bank,number:s.number,gate:0,stuck:0,finish:0};
  });
  let tick=0;
  function collect(index,at=tick+1){
    if(!Number.isInteger(index)||index<0||index>=coins.length||taken.has(index))invalid();
    taken.add(index);
    contacts.push([at,index]);
  }
  // Same post-movement contacts as the player's checkRace. The local
  // step runs first, followed by the field in stable grid order.
  function score(racer,p){
    if(taken.size<coins.length){
      let lo=0,hi=coins.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(coins[mid].x<p.x-22)lo=mid+1;else hi=mid;
      }
      for(let i=lo;i<coins.length&&coins[i].x<=p.x+22;i++){
        const c=coins[i];
        if(taken.has(c.index)||!near(p,c,22,22))continue;
        if(!Number.isSafeInteger(racer.bank+c.value))invalid();
        taken.add(c.index);
        racer.bank+=c.value;
      }
    }
    const gate=checkpoints[racer.gate];
    if(gate&&near(p,gate,28,78)){
      racer.denied=racer.bank<gate.requiredCoins;
      if(!racer.denied)racer.gate++;
    }
    if(racer.gate===checkpoints.length&&near(p,exit,32,60)){
      racer.finish=tick;
      places.push(racer);
      pilot.release(racer);
    }
  }
  const latest=new Map();
  function rivalInput(driver,sceneTick){
    const row=latest.get(driver);
    if(!row || row.fieldTick!==tick || row.sceneTick!==sceneTick)return null;
    const {id,source,number,owner,defender,absent}=ticket;
    const {rightX,rightZ,invertedPitch,frame,worldTick,fieldTick}=row;
    const command={};
    if(row.stick.x!==undefined)command.stick=readStick(row.stick);
    if(row.jump)command.jump=true;
    return Object.freeze({
      ticket:Object.freeze({id,source,number,owner,defender,absent}),
      driver,owner:row.owner,seat:row.seat,sceneTick,fieldTick,frame,worldTick,
      command:Object.freeze(command),basis:Object.freeze({rightX,rightZ,invertedPitch}),
      before:readBody(row.before),after:readBody(row.after)
    });
  }
  // Only the mounted racing call supplies a scene tick. Rebuilding a saved
  // position below runs the identical simulation without publishing inputs.
  function step(sceneTick){
    tick++;
    for(const racer of racers){
      if(racer.finish)continue;
      const p=feet(racer.body),input=pilot.input(racer,tick);
      let row;
      if(sceneTick!==undefined){
        row=latest.get(racer.driver);
        if(!row){
          row={owner:racer.owner,seat:racer.number,stick:{},before:{activeStick:{}},after:{activeStick:{}}};
          latest.set(racer.driver,row);
        }
        copyBody(row.before,racer.body);
        copyStick(row.stick,input.stick);
        row.jump=input.jump===true;
      }
      movement.move(racer,input,tick,undefined,row);
      if(row){
        copyBody(row.after,racer.body);
        row.sceneTick=sceneTick;row.fieldTick=tick;
      }
      movement.observe(racer,p);
      score(racer,feet(racer.body));
    }
  }
  function view(){
    const result=[];
    for(const r of racers){
      if(r.finish&&r.finish<tick)continue;
      const {x,y,z}=feet(r.body);
      result.push({id:r.driver,x,y,z,kind:'strawman',strawman:true,bot:true,gate:r.gate});
    }
    return result;
  }
  function order(ticks){
    const ahead=places.filter(p=>p.finish<ticks).map(p=>p.owner);
    return {entries:racers.length+1,order:[...ahead,ticket.owner]};
  }
  // Recreate the field from the issued grid and accepted player contacts.
  // Older checkpoints contain only a personal found set. Reserve it from
  // tick zero. Never feed the player's starting money through a pickup.
  if(point&&ticket.phase==='racing'){
    const ledger=point.pickups??point.found.map(i=>[0,i]);
    let index=0;
    while(index<ledger.length&&ledger[index][0]===0)collect(ledger[index++][1],0);
    while(tick<point.elapsedTicks){
      while(index<ledger.length&&ledger[index][0]===tick+1)collect(ledger[index++][1]);
      step();
    }
    if(index!==ledger.length)invalid();
  }
  return {step,view,order,collect,rivalInput,
    balances:()=>new Map(racers.map(r=>[r.owner,r.bank])),
    has:i=>taken.has(i),pickups:()=>contacts.map(entry=>entry.slice()),racers};
}
