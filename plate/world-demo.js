import {PLATE_HZ,PLATE_SCALE,MOVEMENT_COMPONENTS,compileMovement,spawnPlateBody,stepPlateBody} from './plate-movement.js?v=void-20261202-1';
import {readAttractBot,writeAttractBot} from './attract-bot-state.js';
import {createResidentNavigation,residentPathBlocked} from './resident-navigation.js';
import {WORLD_PLACES,plateToWorld} from './world-landmarks.js?v=void-20261202-1';
import {createDemoAscent,leaveBasinShelf} from './demo-ascent.js';
import {restaurantCounter,restaurantServicePoint} from './restaurant-sections.js';
import {nookMouthAt} from './nook-ride.js';
import {plateFloorAt,plateFloorAtFixed,platesAtFixed} from './tectonic-plates.js?v=void-20261202-1';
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
    // Keep the four original waypoint numbers for existing checkpoints. On
    // return from Rat Race, visit open cabinet aisles before the next crossing.
    const aisles=(map.devices??[]).filter(d=>['hollow-soul','subgame-0','subgame-2',
      'backup-strats-card','backup-strats-pocket'].includes(d.id));
    const route=map.id==='backup-strats'?[[600,320,'spiral'],[600,610,'rat'],[600,320,'spiral'],[390,116,'backup-strats'],
      ...aisles.map(d=>[d.x+90*d.normalX,d.z+90*d.normalZ,'backup-strats'])]:
      map.worldActivity==='course'?PROOF_COURSE.gates.map(g=>{const p=proofPosition(g.x,g.z);return [p.x,p.z];}):
      [[midX,midZ+48],[midX+80,midZ],[midX,midZ-48],[midX-80,midZ]];
    targets=route.map(([x,z,plate])=>[bound(x,radius+3,maxX/scale-radius-3),bound(z,minZ+radius+3,maxZ-radius-3),plate]);
  }
  const localRun=local();
  const court=map.id==='backup-strats' && map.space?.plates;
  if(court && !body.grounded && body.y>650*scale && Number.isFinite(current.vy)){
    body.vy=Math.round(current.vy*scale);
  }
  function lostBelowCourt(){
    if(body.y<=650*scale)return false;
    if(!court)return true;
    if(body.grounded)return false;
    // A jump in the lower gravity region still has a valid landing.
    for(const p of platesAtFixed(map,body.x,body.z,scale)){
      if(plateFloorAtFixed(p,body.x,body.z,scale)>=body.y)return false;
    }
    return true;
  }
  const navigate=court && createResidentNavigation(court,map.space.solids??[]);
  const ascend=court && createDemoAscent(map,id=>navigate.connected(id,targets[0][2],
    {x:targets[0][0],y:430,z:targets[0][1]}));
  // A save can start behind the Peer counter, between the station and
  // the rear ramp. The walking graph has no edge across the counter.
  const peer=court && court.find(p=>p.id==='peer');
  const place=peer && (map.worldLayout?.places??WORLD_PLACES).find(p=>p.id==='peer');
  const service=place && restaurantCounter(restaurantServicePoint(place));
  const counter=service && map.space.solids?.find(s=>s.x===service.x && s.z===service.z && s.top===service.top);
  function leaveCounter(x,z){
    if(!counter)return;
    const left=Math.max(peer.minX,counter.x-counter.halfWidth-map.space.radius);
    // Older bot checkpoints can be parked just off the board after a
    // millimetre round trip. A normal vertical jump lets the sphere land
    // under physics without editing the checkpoint or inventing support.
    if(body.inVoid && !body.grounded && blocked>PLATE_HZ && !body.vy && !body.vx && !body.vz &&
        z>=peer.maxZ && plan.leap && abilities?.groundJump){
      const height=y=>Math.round(plateToWorld(x,y/scale,z).y*1000);
      for(const p of platesAtFixed(map,body.x,body.z,scale))if(p.id==='nook-peer-1-0' &&
          height(plateFloorAtFixed(p,body.x,body.z,scale))===height(body.y))return {jump:true};
    }
    // A local save or the final frame of a recent walk can be on the
    // sloping entry, outside the deck's graph. Line up on the actual board
    // and walk back to the deck before using the counter exit.
    const entry=body.grounded && z>=peer.maxZ && nookMouthAt(map,body,scale);
    if(entry?.id==='nook-peer-1-0'){
      const dx=entry.nookTrack.from[0]-x,align=Math.abs(dx)>3;
      const rim=peer.maxZ+map.space.radius;
      if(align || z>peer.maxZ)return {left:dx< -3,right:dx>3,
        backward:x>peer.maxX && z<rim,forward:!align || z>rim+Math.abs(dx),crawl:true};
    }
    if(x<left || x>peer.maxX ||
        z>peer.maxZ || z<=counter.z-counter.halfDepth-map.space.radius ||
        body.y>peer.floor*scale)return;
    const rear=counter.z+counter.halfDepth+map.space.radius;
    const floor=body.grounded && body.y===peer.floor*scale;
    if(body.grounded && !floor && body.y!==counter.top*scale)return;
    if(floor && (z<rear || !plan.leap || !abilities?.groundJump))return;
    // Reach the rear face on foot. A jump from the ramp can land short.
    // The saved pose alone determines the remaining input after a restart.
    return {forward:true,jump:floor && z===rear};
  }
  function approach(x,z,index){
    const [gx,gz,plate]=targets[index],target={x:gx,y:430,z:gz};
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
        // A close corner can still shield the next segment. Finish the bend
        // before taking a shortcut through the expanded face of a cabinet.
        const first=path[0].point,into=path[1]?.surface;
        if(next!==first && residentPathBlocked(start,next,map.space.solids??[])){
          next={...first,corner:true};
        }else if(next!==first && into && into!==p){
          // A join can be close without being crossed. Keep the missing
          // axis until the next slab can support the sphere.
          next={...next,enterX:x<into.minX || x>into.maxX,enterZ:z<into.minZ || z>into.maxZ};
        }
        // Use the existing crawl input for tight turns at an exposed edge.
        if(into===p && Math.hypot(first.x-x,first.z-z)<map.space.radius &&
            Math.min(first.x-p.minX,p.maxX-first.x,first.z-p.minZ,p.maxZ-first.z)<4){
          next={...next,crawl:true};
        }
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
  function tourInput(x,z){
    const exit=leaveCounter(x,z);
    if(exit)return exit;
    const uphill=ascend(body,x,z,blocked,plan.leap && abilities?.groundJump);
    if(uphill)return uphill;
    if(!body.grounded && body.tourJump)return {left:body.lookX<0,right:body.lookX>0,forward:body.lookZ<0,backward:body.lookZ>0};
    const [goalX,goalZ]=targets[index];
    const landed=body.grounded && body.y===430*scale;
    const reached=landed && Math.hypot(goalX-x,goalZ-z)<12;
    // Coast at the counter before returning. The saved stationary tick
    // count also resumes the pause exactly after a reload.
    const visiting=reached && (index===1 || index>=4) && blocked<PLATE_HZ/2;
    if(!visiting && (reached || landed && blocked>PLATE_HZ)){
      // Choose an open aisle from the saved simulation clock. Never consult
      // frame time or a fresh random draw when resuming a parked tour.
      const choice=Math.floor(elapsedTicks/(6*PLATE_HZ));
      index=index<3?index+1:index===3 && targets.length>4?4+choice%(targets.length-4):0;
      blocked=0;
    }
    const p=!visiting && approach(x,z,index);
    if(!p)return (!visiting && leaveBasinShelf(map,body)) || {};
    // The old single 38% threshold alternated adjacent digital headings
    // on consecutive ticks. Keep a held axis through small changes of angle.
    const dx=p.x-x,dz=p.z-z,span=Math.max(Math.abs(dx),Math.abs(dz));
    // A diagonal just outside the four-unit waypoint radius can have
    // both axes inside the ordinary three-unit steering dead zone.
    const slack=p.corner || span<=3?0:3;
    let sx=p.enterX?0:Math.max(slack,(body.lookX ? .30 : .46)*span);
    let sz=p.enterZ?0:Math.max(slack,(body.lookZ ? .30 : .46)*span);
    // Dropping the smaller component can turn a clear diagonal into a
    // direct collision when skimming a counter. Check the digital line.
    if(dx && dz && (Math.abs(dx)<=sx || Math.abs(dz)<=sz)){
      const start={x,y:body.y/scale,z},step=Math.min(span,map.space.radius);
      const end={x:x+(Math.abs(dx)>sx?Math.sign(dx)*step:0),y:start.y,
        z:z+(Math.abs(dz)>sz?Math.sign(dz)*step:0)};
      if(residentPathBlocked(start,end,map.space.solids??[]))sx=sz=0;
    }
    const jump=blocked===PLATE_HZ && plan.leap && abilities?.groundJump && body.grounded;
    if(jump)body.tourJump=true;
    return {left:dx< -sx,right:dx>sx,forward:dz< -sz,backward:dz>sz,crawl:p.crawl,jump};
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
    if(navigate)input=tourInput(x,z);
    else if(map.space) {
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
    stepPlateBody(body,input,plan,map,maxX,abilities,input.basis??null,nextTick++);
    if(body.boardExit && body.grounded)delete body.boardExit;
    if(body.tourJump && body.grounded)delete body.tourJump;
    elapsedTicks++;dirty=true;
    blocked=oldX===body.x && oldZ===body.z ? blocked+1 : 0;
    if(lostBelowCourt() || (!map.space && (body.x>=maxX || blocked>PLATE_HZ*2))) {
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
    if(source==='recent'){
      const first=clip[0].tick,duration=clip.at(-1).tick-first+sampleEvery;
      // A two-sample clip used to snap back to the first pose fifteen times
      // per second. Show the complete courtyard recording once, then walk
      // from its endpoint. This temporary tour must not read or overwrite a
      // separate saved bot, or write to the player's parked session.
      const finished=state.mapId==='backup-strats' && elapsed>=duration;
      const {tick,...pose}=finished?clip.at(-1):sampleAt(clip,first+elapsed%duration);
      actor=pose;
      if(finished){
        source='bot';lastView=started+duration;
        bot=makeBot({...state,actor,tick:lastView},browser,()=>false,()=>false);
      }
    }
    if(source==='bot'){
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
