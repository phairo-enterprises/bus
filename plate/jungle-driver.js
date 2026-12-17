import {feet} from './runner-forecast.js';
import {occupiesStartingBlock} from './jungle-lineup.js';
import {prepareJungleRivals} from './jungle-rivals.js';
import {junglePlanner,chooseLine} from './jungle-planner.js';

const race={name:'Rat Race'};
const commitment=50; // The existing local racer's urgency scale.
const span=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const axesKey=b=>[b.rightX,b.rightZ,!!b.invertedPitch].join('/');
const matched=(a,e)=>a.x===e[0]&&a.y===e[1]&&a.z===e[2]&&
  a.vx===e[3]&&a.vy===e[4]&&a.vz===e[5]&&a.grounded===e[6];

// A tag is a location. Only checkRace and the ticket can grant passage,
// pick up a Glob or award a place.
function reached(p,{point:q}){
  const gate=q.requiredCoins!=null;
  return Math.abs(p.x-q.x)<=(gate?28:32)&&Math.abs(p.y-q.y)<=(gate?78:60)&&Math.abs(p.z-q.z)<=20;
}

// The local ticket already records this player's admitted input. Retain
// the same owner and body through Watch, Pilot and Hand back. Other seats
// continue to use their own drivers and the original pickup ledger.
export function jungleDriver(game,jungle,movementBasis,available){
  let live,held=false;
  function eligible(state,t){
    return t?.kind==='race'&&state.ratRaceActive&&state.mode==='play'&&
      (t.phase==='reserved'||t.phase==='racing'||(t.phase==='finished'&&same(t)))&&
      state.map===game.courtyardMap&&state.map.sharedJungle?.raceRecordId==='rat-001/super-s9-r11-1'&&
      jungle.active()&&!jungle.blocked&&!jungle.pendingResume&&jungle.fieldReady&&available()&&
      !state.arcadeRide&&!state.monkey?.equipped&&!game.archiveDependency&&
      state.hasCrawl&&game.getMovementSource()==='gravy';
  }
  function same(t){
    return live&&t&&live.id===t.id&&live.owner===t.owner&&live.number===t.number&&
      live.map===game.courtyardMap;
  }
  function release(){
    if(held)game.setAnalog(0,0);
    held=false;
    if(!live)return;
    live.inputs=[];
    live.expected=null;
    live.previous=null;
    live.route=null;
    live.stalls=0;
  }
  function stop(){
    release();
    live=null;
  }
  function watch(id){
    const t=jungle.ticket,state=game.getState();
    if(t?.id!==id||!eligible(state,t)||same(t))return false;
    const profile=prepareJungleRivals(state.map);
    const planner=junglePlanner(profile);
    const route=planner.route(state.actor,t,state.race);
    if(!route)return false;
    stop();
    live={id,owner:t.owner,number:t.number,map:state.map,planner,route,tasks:[race],
      manual:false,inputs:[],stalls:0};
    return true;
  }
  function pilot(id,manual){
    const t=jungle.ticket;
    if(!same(t)||id!==t.id||!eligible(game.getState(),t))return false;
    // There is no reset of motion, queued thoughts, ticket or recorder.
    release();
    live.manual=manual;
    return true;
  }
  function targets(id){
    const t=jungle.ticket,state=game.getState();
    if(!same(t)||id!==t.id||t.phase!=='racing'||!eligible(state,t))return [];
    return live.planner.targets(state.actor).filter(m=>!reached(state.actor,m));
  }
  function tag(id,marker,priority){
    if(!targets(id).includes(marker))return false;
    const tasks=live.tasks;
    if(priority==='command')tasks.splice(1,0,marker);
    else if(Number.isInteger(priority)&&priority>=1&&priority<=100){
      if(priority>commitment)tasks.unshift(marker);
      else tasks.push(marker);
    }else return false;
    // A thought can change the bot's next aim while a human is driving.
    // Only the explicit Hand back command can end Pilot.
    release();
    return true;
  }
  function status(t){
    const state=game.getState();
    if(!eligible(state,t))return null;
    if(!same(t))return {id:t.id};
    const task=live.tasks[0];
    if(!task)return null;
    const route=live.route??live.planner.route(state.actor,t,state.race,task===race?null:task);
    return {id:t.id,manual:live.manual,task:task.name,next:live.tasks.slice(1).map(t=>t.name),
      route,tag:t.phase==='racing',commitment};
  }

  function step(map,body){
    if(!live)return;
    const t=jungle.ticket;
    if(!body||!same(t)||map!==live.map||(live.body&&body!==live.body))return stop();
    live.body=body;
    const state=game.getState();
    if(!eligible(state,t))return stop();
    const p=feet(body),tasks=live.tasks;
    if(t.phase==='finished'&&tasks.includes(race)){
      tasks.splice(tasks.indexOf(race),1);
      release();
    }
    while(tasks.length&&tasks[0]!==race&&reached(p,tasks[0])){
      tasks.shift();
      release();
    }
    if(!tasks.length)return stop();
    if(live.manual)return;
    if(game.playTurn)return release(); // Committed turns own their complete input.
    if(t.phase==='reserved'&&!body.vx&&!body.vy&&!body.vz&&
       occupiesStartingBlock(map.space,map.sharedJungle.lineup.seats[t.number-1],p))return release();
    const basis=movementBasis(state.mapId,state.arrival)??game.eyeBasis();
    const progress=[t.phase,state.race?.gateIndex,state.race?.coins,axesKey(basis)].join('/');
    const pickup=live.route?.target.index;
    const missed=live.expected&&!matched(body,live.expected);
    if(!live.inputs.length||missed||progress!==live.progress||(pickup!=null&&jungle.taken(pickup))){
      const tag=tasks[0]===race?null:tasks[0];
      let route=live.planner.route(p,t,state.race,tag);
      // In a gap retain only a still-valid aim. Retry from actual contact.
      if(!route&&!p.grounded&&progress===live.progress&&
          (pickup==null||!jungle.taken(pickup)))route=live.route;
      if(!route)return release();
      // If the real gate refuses a short balance and the field has no
      // reachable pickup left, don't circle the gate or award passage.
      if(!tag&&route.target.requiredCoins>state.race?.coins&&reached(p,{point:route.target}))
        return release();
      const previous=live.previous;
      if(previous&&live.progress===progress&&live.route?.target===route.target&&
         span(p,previous.aim)>=previous.distance)live.stalls++;
      else live.stalls=0;
      live.previous={aim:route.aim,distance:span(p,route.aim)};
      live.route=route;
      live.progress=progress;
      live.inputs=chooseLine(body,state,basis,route,missed||live.stalls>=2);
    }
    const input=live.inputs.shift();
    live.expected=input.expected;
    game.setAnalog(input.x,input.y);
    held=!!(input.x||input.y);
    if(input.jump){
      game.press('jump',true);
      game.press('jump',false);
    }
  }
  // Refresh the open menu at a change of task or turn, not at every step.
  function routeKey(){
    if(!live)return '';
    const path=live.route?.points;
    return [live.id,live.manual,...live.tasks.map(t=>t.name),live.route?.name,
      path?.[0]?.x,path?.[0]?.z,path?.[1]?.x,path?.[1]?.z,
      live.route?.target.x,live.route?.target.z].join('/');
  }
  return {watch,pilot,tag,targets,status,step,routeKey};
}
