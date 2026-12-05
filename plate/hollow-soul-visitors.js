import {stationApproach} from './arcade-district.js';
import {residentPathBlocked} from './bot-dining.js';
import {exhibitReturnPath,exhibitWalkFloor} from './cabinet-exhibit.js';
import {createHollowWalk,hollowWalkExits,stepHollowWalk} from './hollow-soul-walk.js';

const inputs=['north','east','south','west'];
const inputTicks=12, playSteps=48;
const distance=(a,b)=>Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z));
const lerp=(a,b,time,ticks)=>a+Math.trunc((b-a)*time/ticks);

function walkingLegs(points){
  return points.slice(1).map((to,i)=>({from:points[i],to,ticks:Math.max(1,Math.ceil(distance(points[i],to)/2))}));
}
const walkTime=legs=>legs.reduce((n,leg)=>n+leg.ticks,0);
function walkPose(legs,t){
  for(const {from,to,ticks} of legs){
    if(t<=ticks)return {x:lerp(from.x,to.x,t,ticks),y:lerp(from.y,to.y,t,ticks),z:lerp(from.z,to.z,t,ticks)};
    t-=ticks;
  }
  return legs.at(-1).to;
}

// The visit occupies one resident's home-duty interval. Existing meal departure,
// payment, return, ownership and active-clock checkpoints keep their schedule.
export function createHollowVisit(entry,cabinet,solids,seed){
  const dining=entry.dining;
  if(!cabinet || !dining || entry.home.id!=='backup-strats')return null;
  const home=dining.base,door={...stationApproach(cabinet),y:cabinet.y};
  const bends=[[],[{x:home.x,y:home.y,z:door.z}],[{x:door.x,y:home.y,z:home.z}]];
  let legs;
  for(const bend of bends){
    const points=[home,...bend,door];
    if(points.some((p,i)=>i>0 && residentPathBlocked(points[i-1],p,solids)))continue;
    legs=walkingLegs(points);
    break;
  }
  if(!legs)return null;
  const returnPath=exhibitReturnPath(cabinet,entry.ordinal%2?1:-1);
  const inward=walkingLegs([door,returnPath[0]]),outward=walkingLegs(returnPath);
  const approach=walkTime(legs),enterTick=approach+walkTime(inward),exitTicks=walkTime(outward);
  // Leave enough time to walk home before the existing meal departure.
  const available=dining.duty-enterTick-exitTicks-approach;
  const stepsPerVisit=Math.min(playSteps,Math.floor(available/inputTicks)-1);
  if(stepsPerVisit<1)return null;
  const returnTick=enterTick+(stepsPerVisit+1)*inputTicks,courtTick=returnTick+exitTicks;
  function chamberPose(path,t,exhibit){
    const p=walkPose(path,t),z=exhibit.z+(p.z-cabinet.z);
    return {x:exhibit.x+(p.x-cabinet.x),y:path===inward?exhibitWalkFloor(exhibit,z):exhibit.y+(p.y-cabinet.y),z};
  }
  let lastCycle=-1,walks=[],previousRoom=null,goal=null;
  function explored(cycle,count){
    if(lastCycle!==cycle){
      lastCycle=cycle;
      walks=[createHollowWalk('starter:K0')];
      previousRoom=null;goal=null;
    }
    while(walks.length<=count){
      const i=walks.length-1,before=walks[i];
      if(!goal){
        const exits=hollowWalkExits(before.room);
        const onward=exits.filter(e=>e.target!==previousRoom);
        const choices=onward.length?onward:exits;
        goal=choices.length?choices[(entry.ordinal+cycle)%choices.length]:null;
      }
      let next=goal?stepHollowWalk(before,goal.action):before;
      if(next===before && goal){
        const dx=goal.x-before.x,dy=goal.y-before.y;
        const across=dx?(dx>0?'east':'west'):null,along=dy?(dy>0?'north':'south'):null;
        const movement=Math.abs(dx)>=Math.abs(dy)?[across,along]:[along,across];
        for(const action of movement){
          if(action && next===before)next=stepHollowWalk(before,action);
        }
      }
      for(let turn=0;turn<4 && next===before;turn++)next=stepHollowWalk(before,inputs[(entry.ordinal+i+turn)%4]);
      if(next.room!==before.room){previousRoom=before.room;goal=null;}
      walks.push(next);
    }
    return walks[count];
  }
  function sample(clock,exhibit=cabinet){
    const time=clock+dining.offset,cycle=Math.floor(time/dining.period),t=time%dining.period;
    // After the visit the resident waits at the departure point until the meal trip.
    if(t>=dining.duty)return null;
    const info={residentId:entry.id,ordinal:entry.ordinal,visitId:[seed,entry.id,cycle].join('/'),space:'courtyard'};
    if(t<approach)return {...info,phase:'Walking to Hollow Soul',position:walkPose(legs,t)};
    if(t<enterTick)return {...info,space:'chamber',phase:'Crossing the Hollow Soul pill',position:chamberPose(inward,t-approach,exhibit)};
    const steps=Math.min(stepsPerVisit,Math.floor((t-enterTick)/inputTicks));
    const walk=explored(cycle,steps);
    // Only a movement the shared map walker actually admitted counts as play.
    const accepted=walk.revision-walks[0].revision;
    const receipt=accepted>0?{kind:'map-exploration',id:info.visitId,game:'hollow-soul',residentId:entry.id,
      accepted,room:walk.room}:null;
    if(t<returnTick)return {...info,space:'exploration',phase:'Exploring Hollow Soul',walk,receipt};
    if(t<courtTick)return {...info,space:'chamber',phase:'Walking to the courtyard return gate',
      position:chamberPose(outward,t-returnTick,exhibit),receipt};
    if(t<courtTick+approach)return {...info,phase:'Returning from Hollow Soul',position:walkPose(legs,approach-(t-courtTick)),receipt};
    return {...info,phase:'At home after Hollow Soul',atHome:true,position:home,receipt};
  }
  return {sample};
}
