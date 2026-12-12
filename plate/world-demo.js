import {PLATE_HZ,PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody} from './plate-movement.js?v=void-20261202-1';
import {readAttractBot,writeAttractBot} from './attract-bot-state.js';
import {createResidentNavigation,residentPathBlocked} from './resident-navigation.js';
import {plateFloorAt,platesAtFixed} from './tectonic-plates.js?v=void-20261202-1';
import {PROOF_COURSE,PROOF_MAP,proofPosition,readProofReplay,sampleAt} from './demo-proof-course.js';
export {PROOF_COURSE,PROOF_MAP,proofPosition,buildProofCourseScene} from './demo-proof-course.js';

const scale=PLATE_SCALE;
const sampleEvery=PLATE_HZ/30, historySpan=PLATE_HZ*30-sampleEvery;
const sourceNames={course:'Personal course replay',recent:'Recent movement',bot:'Watching the bot'};
const plans=new Map(Object.entries(MOVEMENT_COMPONENTS).map(([id,value])=>[id,compileMovement(value)]));

function makeBot(state,browser,local,canWrite) {
  const map=state.map, current=state.actor;
  let plan=plans.get(state.movement)??plans.get('gravy'),abilities=state.abilities;
  const maxX=Math.max(...map.platforms.map(([x,,w])=>x+w))*scale;
  let body=spawnPlateBody(...map.spawn,map);
  for(const key of ['x','y','z']) body[key]=Math.round(current[key]*scale);
  body.grounded=current.grounded;
  // Use the plate's actual radius and safe aisle, including the amber road
  // from the arcade to Rat Race when the landscape is present.
  let targets=[];
  if(map.space) {
    const {minZ,maxZ,radius}=map.space;
    const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    const midX=maxX/(2*scale), midZ=(minZ+maxZ)/2;
    const route=map.id==='backup-strats'?[[600,320],[600,610],[600,320],[390,116]]:
      map.worldActivity==='course'?PROOF_COURSE.gates.map(g=>{const p=proofPosition(g.x,g.z);return [p.x,p.z];}):
      [[midX,midZ+48],[midX+80,midZ],[midX,midZ-48],[midX-80,midZ]];
    targets=route.map(([x,z])=>[bound(x,radius+3,maxX/scale-radius-3),bound(z,minZ+radius+3,maxZ-radius-3)]);
  }
  const localRun=local();
  const court=map.id==='backup-strats' && map.space?.plates;
  const navigate=court && createResidentNavigation(court,map.space.solids??[]);
  function approach(x,z,index){
    const [gx,gz]=targets[index],target={x:gx,y:430,z:gz};
    const plate=['spiral','rat','spiral','backup-strats'][index];
    const start={x,y:body.y/scale,z};
    // A physical contact is legal at the boundary of the expanded box.
    // Back off the contact before asking for a fresh unobstructed segment.
    for(const s of map.space.solids??[])if(residentPathBlocked(start,start,[s])){
      const dx=x-s.x,dz=z-s.z;
      return Math.abs(dx)-s.halfWidth>=Math.abs(dz)-s.halfDepth?{x:x+Math.sign(dx)*16,z}:{x,z:z+Math.sign(dz)*16};
    }
    let best=Infinity,next=null;
    for(const p of platesAtFixed(map,body.x,body.z,scale)){
      if(Math.abs(plateFloorAt(p,x,z)-start.y)>1)continue;
      const path=navigate(p,start,plate,target);
      if(!path)continue;
      let distance=0,prev=start;
      for(const {point} of path){distance+=Math.hypot(prev.x-point.x,prev.z-point.z);prev=point;}
      if(distance<best){
        best=distance;next=path.find(s=>Math.hypot(s.point.x-x,s.point.z-z)>4)?.point??target;
      }
    }
    return next;
  }
  let ownedLastTurn=canWrite();
  let index=0, blocked=0, elapsedTicks=0, nextTick=state.tick, dirty=false;
  function restore(){
    if(!localRun || !local())return;
    const saved=readAttractBot(browser,map,plans,targets.length);
    if(!saved)return;
    ({body,plan,abilities,waypoint:index,blocked,elapsedTicks,nextTick}=saved);
    dirty=false;
  }
  function checkpoint(){
    if(!dirty || !localRun || !local() || !canWrite())return;
    writeAttractBot(browser,map,plan,abilities,body,index,blocked,elapsedTicks,nextTick);
    dirty=false;
  }
  restore();
  function advance() {
    // A spectator can display the bot while the local engine belongs to a
    // different tab. Acquire its last durable turn before becoming the writer.
    const owned=localRun && local() && canWrite();
    if(owned && !ownedLastTurn)restore();
    ownedLastTurn=owned;
    const previousIndex=index;
    const x=body.x/scale,z=body.z/scale;
    let input;
    if(navigate){
      const [goalX,goalZ]=targets[index];
      if(body.grounded && Math.hypot(goalX-x,goalZ-z)<12 && body.y===430*scale){
        index=(index+1)%targets.length;blocked=0;
      }
      const p=approach(x,z,index);
      if(!p)input={};
      else{
        const dx=p.x-x,dz=p.z-z,threshold=Math.max(3,.38*Math.max(Math.abs(dx),Math.abs(dz)));
        input={left:dx< -threshold,right:dx>threshold,forward:dz< -threshold,backward:dz>threshold};
      }
    }else if(map.space) {
      const [destX,destZ]=targets[index], dx=destX-x,dz=destZ-z;
      if((Math.abs(dx)<=12 && Math.abs(dz)<=12) || blocked>PLATE_HZ) {
        index=(index+1)%targets.length;
        blocked=0;
      }
      input={left:dx< -8,right:dx>8,forward:dz< -8,backward:dz>8};
    } else {
      const edge=map.platforms.some(([left,top,w])=>body.y===top*scale && x>=left && x<=left+w && x+34>=left+w);
      input={right:true,jump:body.grounded && edge};
    }
    const oldX=body.x,oldZ=body.z;
    stepPlateBody(body,input,plan,map,maxX,abilities,null,nextTick++);
    elapsedTicks++;dirty=true;
    blocked=oldX===body.x && oldZ===body.z ? blocked+1 : 0;
    if(body.y>650*scale || (!map.space && (body.x>=maxX || blocked>PLATE_HZ*2))) {
      body=spawnPlateBody(...map.spawn,map);blocked=0;
    }
    if(index!==previousIndex || elapsedTicks%PLATE_HZ===0)checkpoint();
  }
  function pose() {
    return {...current,x:body.x/scale,y:body.y/scale,z:body.z/scale,
      vx:body.vx/scale,vy:body.vy/scale,vz:body.vz/scale,grounded:body.grounded,
      lookX:body.lookX,lookZ:body.lookZ,facing:body.facing};
  }
  return {advance,pose,restore,checkpoint,skip(ticks){nextTick+=ticks;elapsedTicks+=ticks;}};
}

// This owns the observed ball. Watching the bot, a replay, or the previous
// movement clip never injects commands into a named session.
export function createWorldDemo(browser=globalThis,local=()=>true,canWrite=()=>true) {
  let source=null,mapId=null,history=[],clip=[],lastSample=-Infinity,started=0,lastView=0;
  let best=null,summary=null,bot=null,shown=null;
  const openBot=state=>makeBot(state,browser,local,canWrite);
  const checkpoint=()=>{if(source==='bot')bot?.checkpoint();};
  function resetHistory(id) {
    mapId=id;history=[];clip=[];lastSample=-Infinity;
  }
  function record(state) {
    if(source || state.mode!=='play') return;
    if(mapId!==state.mapId || state.tick<lastSample) resetHistory(state.mapId);
    if(state.tick-lastSample<sampleEvery) return;
    const {tick,actor}=state;
    const last=history.at(-1);
    if(last && last.x===actor.x && last.y===actor.y && last.z===actor.z) {
      if(history.length===1) last.tick=tick;
    } else {
      if(last && tick-last.tick>historySpan) {
        history=tick-lastSample<=historySpan ? [{...last,tick:lastSample}] : [];
      }
      history.push({...actor,tick});
      while(history.length>1 && tick-history[0].tick>historySpan) history.shift();
    }
    lastSample=tick;
  }
  function start(state) {
    if(source) return false;
    if(mapId!==state.mapId) resetHistory(state.mapId);
    if(history.length>=2) clip=history;
    history=[];
    started=lastView=state.tick;
    shown=null;
    source=best?'course':clip.length?'recent':'bot';
    bot=source==='bot'?openBot(state):null;
    return !!summary && !best;
  }
  function receive(frame) {
    if(frame?.app && Object.hasOwn(frame.app,'courseReplay')) {
      summary=frame.app.courseReplay;
      if(!summary || best?.elapsedTicks!==summary.elapsedTicks) best=null;
    }
    if(frame?.replay && best?.elapsedTicks!==frame.replay.elapsedTicks &&
        (!summary || frame.replay.elapsedTicks===summary.elapsedTicks)) {
      const replay=readProofReplay(frame.replay);
      if(replay) {
        best=replay;
        if(source) { checkpoint();source='course';started=lastView;shown=null; }
      }
    }
    if(source==='course' && !best) { source=clip.length?'recent':'bot';started=lastView;shown=null; }
  }
  function stop() {
    checkpoint();
    const pose=source==='bot' || source==='recent' ? shown : null;
    source=null;shown=null;bot=null;lastSample=-Infinity;
    return pose;
  }
  function view(state) {
    if(!source) return state;
    if(mapId!==state.mapId) {
      checkpoint();resetHistory(state.mapId);bot=null;started=lastView=state.tick;
      if(source==='recent') source='bot';
    }
    const elapsed=Math.max(0,state.tick-started);
    if(source==='course') {
      const {x,y,z,lookX,lookZ,tick,gate}=best.sample(elapsed);
      lastView=state.tick;
      return {...state,map:PROOF_MAP,mapId:PROOF_MAP.id,devices:[],secret:null,pickup:null,sweeper:null,
        nearDeviceId:null,passage:null,peers:[],worldActivity:{completedGates:gate},
        demoSource:source,demoLabel:sourceNames[source],
        actor:{...state.actor,x,y,z,vx:0,vy:0,vz:0,grounded:true,lookX,lookZ},
        race:{elapsedTicks:Math.round(tick*PLATE_HZ/PROOF_COURSE.modelHz),gateIndex:gate,
          gateCount:PROOF_COURSE.gates.length,coins:0,pickups:[],ranked:false}};
    }
    let actor;
    if(source==='recent') {
      const first=clip[0].tick,duration=clip.at(-1).tick-first+sampleEvery;
      const {tick,...pose}=sampleAt(clip,first+elapsed%duration);
      actor=pose;
    } else {
      // Fixed-time physics remains bounded if a presentation frame is delayed.
      const from=Math.max(lastView,state.tick-PLATE_HZ);
      if(!bot)bot=openBot({...state,tick:lastView});
      bot.skip(from-lastView);
      for(let t=from;t<state.tick;t++) bot.advance();
      actor=bot.pose();
    }
    lastView=state.tick;shown={...actor,mapId:state.mapId};
    return {...state,actor,demoSource:source,demoLabel:sourceNames[source]};
  }
  function reset() {
    stop();resetHistory(null);best=null;summary=null;
  }
  return {record,start,receive,view,stop,reset,checkpoint,reload(){if(source==='bot' && bot){bot.restore();shown={...bot.pose(),mapId};}},get active(){return !!source;},get source(){return source;}};
}
