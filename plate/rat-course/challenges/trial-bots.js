// A local driver is an input producer for the ordinary cabinet, never an
// adjudicator. The two road games are connected in both directions. Level 1
// has its own physical exit to the canopy. Other transfers require immediate
// voluntary departure, never a fabricated on-foot arrival.
import {BASIS_SCALE as K,PLATE_SCALE as S,PLATE_HZ} from '../../plate-movement.js';
import {createBotThoughts} from '../../bot-thoughts.js';
import {occupiesStartingBlock} from '../../jungle-lineup.js';
import {guestDisplayName} from '../../online-profile.js?v=courtyard-20261202-1';
import {passage} from '../atlas/directions.js';
import {registration} from './registration.js';

import {liveField} from '../live-field.js';
import {trialJourney,canopy} from '../trial-journey.js';

const road=[21,57];
const feet=b=>({x:b.x/S,y:b.y/S,z:b.z/S,grounded:b.grounded});
const distance=(b,p)=>Math.hypot(p.x-b.x/S,p.z-b.z/S);

// Follow the driveable main surface back to the exchange. The optional
// haystack shortcut is a drop on the return from Slanted Meadows.
function between(model,from,to){
  const main=model.atlas.table[from-1].path,road=passage(model,from,to);
  const junction=road.exit.at(-1),join=main.findIndex(p=>p.id===junction?.id);
  if(join<0)return road.path;
  return main.slice(join+1).reverse().concat(road.path.slice(road.exit.length-1));
}

function towards(body,goal,stop=false){
  const x=goal.x-body.x/S,z=goal.z-body.z/S,d=Math.hypot(x,z);
  if(d<.001)return {input:{},basis:null};
  // Use the same view-relative stick as a human looking toward this spot.
  const basis={rightX:-Math.round(z*K/d),rightZ:Math.round(x*K/d),invertedPitch:false};
  return {basis,input:{stick:{x:0,z:-K,strength:stop?Math.round(Math.min(K,Math.max(210,d*20))):K}}};
}

function guide(entrant,path,walk=false){
  let i=0;
  return {
    get goal(){return path[i];},
    aim(){
      const b=entrant.body;
      while(i<path.length-1&&distance(b,path[i])<(walk?54:60))i++;
      const p=path[i];
      // The drag strip has parallel starts. Stay on that start's own line.
      const lane=!walk&&entrant.level===21&&i<path.length-1?{x:p.x,z:entrant.seat.z}:p;
      const move=towards(b,lane,walk&&i===path.length-1);
      if(!walk&&entrant.level===21&&!entrant.goal.active)move.input.never=true;
      return move;
    }
  };
}

export function trialBots(rawName,admitted,local=null){
  const supported=local?[1,23,...road]:road;
  const external=new Map([['free','World’s Fastest']]);
  const allows=n=>supported.includes(n)||!!(local&&external.has(n)&&local.available(n));
  const name=guestDisplayName(rawName);
  if(!name||typeof admitted!=='function')throw Error('A local name and cabinet are required.');
  const brain=createBotThoughts({owner:name,game:supported[0],allows});
  let heat,driver,guideMe,walk=null,closed=false,stop=false,why='';
  const allowed=()=>!closed&&admitted();
  const title=n=>external.get(n)??heat.map.ratWorld.atlas.table[n-1].area;
  const connected=n=>heat.level===1&&n===23||road.includes(heat.level)&&road.includes(n);
  let control=null,missingGate=null;
  const fieldInput={read:()=>control,recover:gate=>{missingGate=gate+1;}};
  function lineUp(h,r){
    if(!allows(h.level)||!allowed()||r.owner!==name)return null;
    if(h.level===1)return liveField(h,r,5,fieldInput);
    if(h.level===23)return {roster:[],fill(){}};
    const path=h.map.ratWorld.atlas.table[h.level-1].path;
    const peers=[1,3].map(number=>{
      const owner='Bot #'+number;
      const rider=h.enroll({owner,number,rival:name});
      if(!rider)throw Error('Local seat unavailable.');
      return {rider,plan:guide(rider,path),mind:createBotThoughts({owner,game:h.level,allows})};
    });
    return {roster:peers.map(p=>p.rider),fill(inputs,t,bases){
      for(const {rider,plan,mind} of peers){
        if(rider.phase!=='running'){inputs.delete(rider.owner);bases.delete(rider.owner);continue;}
        const thought=mind.decide({});
        const move=thought.kind==='play'?plan.aim():thought;
        inputs.set(rider.owner,move.input);bases.set(rider.owner,move.basis);
      }
    }};
  }
  function bind(h,r){
    if(!allows(h.level)||h.players.get(name)!==r||r.phase!=='running')return false;
    heat=h;driver=r;walk=null;why='';
    const path=h.map.ratWorld.atlas.table[h.level-1].path;
    control=null;missingGate=null;
    if(h.level===23){
      const climb=canopy(r,path);
      guideMe={aim:()=>({input:climb(),basis:null})};
    }else guideMe=h.level===1?null:guide(r,path);
    return brain.entered(h.level);
  }
  function advance(input,basis){
    if(!allowed())return null;
    const finished=driver.phase==='finished';
    let task=brain.decide(input,finished);
    if(finished&&task?.kind==='play'&&!road.includes(heat.level))return {walk:true};
    if(finished&&task?.kind==='play'){
      // Idle locals pick another connected game and walk there. A visitor's
      // queued request, an action or a held control always wins.
      brain.request(road.find(n=>n!==heat.level),0);
      task=brain.decide({},true);
    }
    if(!task)return null;
    if(task.kind==='game'&&task.immediate){
      if(external.has(task.target)){
        if(!allows(task.target)||!local.go(task.target))brain.clear();
        return null;
      }
      return {enter:task.target};
    }
    if(driver.phase==='running'&&heat.level===1){
      // The field fills every live seat in one pass. A direct action replaces
      // exactly this seat's AI instead of advancing a second copy of the body.
      missingGate=null;
      control=task.kind==='play'?null:{manual:true,input:task.input};
      return {input:task.input??{},basis};
    }
    if(driver.phase!=='running'&&!finished)return null;
    if(finished&&!road.includes(heat.level)){
      if(!walk&&task.kind==='game'&&connected(task.target)){
        const plan=trialJourney(heat,driver,task.target);
        walk={target:task.target,plan,lost:!plan};
      }
      if(!walk||walk.lost)return {walk:true};
      const manual=task.kind==='control'||task.kind==='action';
      const reached=walk.plan.advance(manual?task.input:{},basis,manual);
      if(reached?.lost){
        walk.lost=true;why='Off the path. Choose an immediate start or return to World’s Fastest.';
      }else if(reached)return {enter:walk.target,arrival:reached};
      return {walk:true};
    }
    if(finished){
      const n=task.kind==='game'?task.target:road.find(n=>n!==heat.level);
      if(!walk){
        const path=between(heat.map.ratWorld,heat.level,n);
        const seat=registration(heat.map,n).seats[1];
        walk={seat,target:n,plan:guide(driver,[...path.slice(0,-1),seat],true),
          lastStop:stop&&path.find(p=>p.id.startsWith('rat-087/'))};
      }
      if(walk.lost)return null;
      if(task.kind==='game'&&occupiesStartingBlock(heat.map.space,walk.seat,feet(driver.body)))
        return {enter:n,arrival:{body:driver.body,number:walk.seat.number}};
      if(task.kind==='game'&&walk.lastStop&&distance(driver.body,walk.lastStop)<54){
        walk.lastStop=null;
        brain.command([{action:'wait',ticks:PLATE_HZ}]);
      }
    }
    const move=task.kind==='play'?guideMe.aim():task.kind==='game'?walk.plan.aim():{input:task.input,basis};
    if(!finished)return move;
    const moved=heat.travel(driver,move.input,move.basis);
    if(!moved||moved.lost){
      walk.lost=true;why='Off the path. Choose an immediate start or return to World’s Fastest.';
    }
    return {walk:true};
  }
  function status(detail=true){
    const state=brain.status(detail);
    const options=detail?[...supported,...(local?[...external.keys()].filter(allows):[])]:null;
    const recovery=!state.manual&&driver.phase==='running'&&missingGate===driver.gate+1?
      'Take control to reach Gate '+missingGate:'';
    const action=why||recovery||(state.manual?'Pilot':walk?'Place '+driver.place+' · Walking to '+title(walk.target):
      driver.phase==='finished'?'Place '+driver.place:driver.phase!=='running'?driver.phase:'Watching');
    return {...state,stop,walking:!!walk,action,phase:driver.phase,title:title(heat.level),
      junction:road.includes(heat.level),options:options?.map(n=>({level:n,name:title(n),
        immediate:!connected(n)||!!walk?.lost})),goal:walk?.plan?.goal};
  }
  function request(n,urgency){
    if(!allowed()||!allows(n)||n===heat.level||!Number.isFinite(urgency))return false;
    const canWalk=connected(n)&&!walk?.lost&&['running','finished'].includes(driver.phase);
    if((!canWalk&&urgency<=brain.status(false).commitment)||!brain.request(n,urgency))return false;
    // Queued travel keeps Pilot. For immediate travel, decide() still
    // honors a held movement input until the player lets go.
    if(heat.level!==1||urgency>brain.status(false).commitment)brain.release();
    return true;
  }
  return {name,level:supported[0],seatFor:n=>n===1?7:n===23?1:2,rival:'Bot #1',lineUp,bind,advance,status,request,allowed,
    act:(steps,suggestion=false)=>allowed()&&(suggestion?brain.suggest(steps):brain.command(steps)),
    respond:mode=>allowed()&&brain.respond(mode),accept:()=>allowed()&&brain.accept(),
    pilot:on=>allowed()&&brain.pilot(on),
    rest:on=>{if(!allowed()||typeof on!=='boolean')return false;stop=on;return true;},
    close(){closed=true;brain.close();}};
}
