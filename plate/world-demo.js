import {PLATE_HZ,PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody} from './plate-movement.js?v=local-world-20261202-2';
import {PROOF_COURSE,PROOF_MAP,proofPosition,readProofReplay,sampleAt} from './demo-proof-course.js';
export {PROOF_COURSE,PROOF_MAP,proofPosition,buildProofCourseScene} from './demo-proof-course.js';

const scale=PLATE_SCALE;
const sampleEvery=PLATE_HZ/30, historySpan=PLATE_HZ*30-sampleEvery;
const sourceNames={course:'Personal course replay',recent:'Recent movement',bot:'Watching the bot'};
const plans=new Map(Object.entries(MOVEMENT_COMPONENTS).map(([id,value])=>[id,compileMovement(value)]));

function makeBot(state) {
  const map=state.map, current=state.actor;
  const plan=plans.get(state.movement)??plans.get('gravy');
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
  let index=0, blocked=0;
  function advance(tick) {
    const x=body.x/scale,z=body.z/scale;
    let input;
    if(map.space) {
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
    stepPlateBody(body,input,plan,map,maxX,state.abilities,null,tick);
    blocked=oldX===body.x && oldZ===body.z ? blocked+1 : 0;
    if(body.y>650*scale || (!map.space && (body.x>=maxX || blocked>PLATE_HZ*2))) {
      body=spawnPlateBody(...map.spawn,map);blocked=0;
    }
  }
  function pose() {
    return {...current,x:body.x/scale,y:body.y/scale,z:body.z/scale,
      vx:body.vx/scale,vy:body.vy/scale,vz:body.vz/scale,grounded:body.grounded,
      lookX:body.lookX,lookZ:body.lookZ,facing:body.facing};
  }
  return {advance,pose};
}

// This owns the observed ball. Watching the bot, a replay, or the previous
// movement clip never injects commands into a named session.
export function createWorldDemo() {
  let source=null,mapId=null,history=[],clip=[],lastSample=-Infinity,started=0,lastView=0;
  let best=null,summary=null,bot=null,shown=null;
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
    bot=makeBot(state);shown=null;
    source=best?'course':clip.length?'recent':'bot';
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
        if(source) { source='course';started=lastView;shown=null; }
      }
    }
    if(source==='course' && !best) { source=clip.length?'recent':'bot';started=lastView;shown=null; }
  }
  function stop() {
    const pose=source==='bot' || source==='recent' ? shown : null;
    source=null;shown=null;bot=null;lastSample=-Infinity;
    return pose;
  }
  function view(state) {
    if(!source) return state;
    if(mapId!==state.mapId) {
      resetHistory(state.mapId);bot=makeBot(state);started=lastView=state.tick;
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
      for(let t=from;t<state.tick;t++) bot.advance(t);
      actor=bot.pose();
    }
    lastView=state.tick;shown={...actor,mapId:state.mapId};
    return {...state,actor,demoSource:source,demoLabel:sourceNames[source]};
  }
  function reset() {
    stop();resetHistory(null);best=null;summary=null;
  }
  return {record,start,receive,view,stop,reset,get active(){return !!source;},get source(){return source;}};
}
