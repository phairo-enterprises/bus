import { PLATE_HZ, PLATE_SCALE, MOVEMENT_COMPONENTS, compileMovement, spawnPlateBody, stepPlateBody, teleportBody } from './plate-movement.js?v=spatial1';
export { MOVEMENT_COMPONENTS };

const hubId = 'backup-strats';
const hub = {
  id:hubId, name:'Backup Strats', campaign:'World’s Fastest',
  description:'The Backup Strats arcade on the tectonic plate.',
  platforms:[[0,430,2200]], spawn:[252,430], exit:null, next:null
};
const slots = [
  ['Space Mystery Dungeon Spectacular','cabinet','playable',252],
  ['World’s Fastest','cabinet','locked',660],
  ['Rat Race','cabinet','playable',858],
  ['MAX! Level Revive','cabinet','server',1056],
  ['Super Jump Adventure','handheld','unavailable',1254],
  ['Super Jump Masters','cabinet','unavailable',1452],
  ['Max Jump Space Masters','cabinet','unavailable',1650],
  ['Super Jump Challenge for Kidz','handheld','unavailable',1848],
  ['Never Ending Tournament Battle','handheld','unavailable',2046]
];
export const PLATE_DEVICES = Object.freeze([
  ...slots.map(([name,kind,availability,x],slot) => ({
    id:'subgame-'+slot,slot,name,title:name,kind,availability,x,y:430
  })),
  {id:'backup-strats-card',slot:null,name:'Backup Strats',title:'Backup Strats',
    kind:'cabinet',availability:'unavailable',x:450,y:430},
  {id:'backup-strats-pocket',slot:null,name:'Backup Strats',title:'Backup Strats',
    kind:'handheld',availability:'unavailable',x:60,y:430}
].map(Object.freeze));
const deviceById = new Map(PLATE_DEVICES.map(device => [device.id,device]));
// Depth and cabinet positions match the existing rendered platform and devices.
hub.space = {minZ:-107, maxZ:63, radius:16, cabinetZ:-42,
  solids:PLATE_DEVICES.map(device => {
    const small=device.kind==='handheld';
    return {x:device.x, z:-42, halfWidth:small?28:27, halfDepth:small?12:23, top:device.y-(small?71:100)};
  })
};
const inputNames = new Set(['left','right','forward','backward','jump','teleport','dash']);
const cleanInput = () => ({left:false,right:false,forward:false,backward:false,jump:false,teleport:false,dash:false});
const noOp = () => {};

// Core state is independent of browser frames. A paused tab discards wall time,
// and a manual driver can advance the identical simulation with step(ticks).
export function createPlateGame(canvas, options={}) {
  const {maps=[], onChange=noOp, onDevice=noOp, onExit=noOp, onSecret=noOp} = options;
  const catalog = new Map([[hubId,hub], ...maps.filter(m=>m.id!==hubId).map(m=>[m.id,m])]);
  const scale = PLATE_SCALE;
  let map=hub, actor=spawnPlateBody(...hub.spawn,hub);
  let controller='demo', actorName='Gravy Guy', tick=0, mapTick=0;
  let selected=deviceById.get('subgame-0');
  let movement=compileMovement(MOVEMENT_COMPONENTS.runner), parked=null;
  let unlocked=false, hasDash=false, active=false, paused=false, frame=null, lastTime=null, accumulator=0;
  let held=cleanInput(), edges=cleanInput(), notice='', finishReported=false;
  let race=null;
  const bestTimes=new Map();
  let limitX=2200*scale;
  const getFrame = options.requestFrame ?? globalThis.requestAnimationFrame?.bind(globalThis);
  const cancelFrame = options.cancelFrame ?? globalThis.cancelAnimationFrame?.bind(globalThis);
  let revision=0;
  const clearInput = () => {held=cleanInput(); edges=cleanInput();};

  function closestDevice() {
    if (map.id !== hubId) return null;
    let best = null, distanceSquared = (69*scale)**2;
    for (const device of PLATE_DEVICES) {
      const dx=actor.x-device.x*scale, dz=actor.z-hub.space.cabinetZ*scale;
      const d2=dx*dx+dz*dz;
      if (d2 < distanceSquared && Math.abs(actor.y-device.y*scale) <= 58*scale) {
        distanceSquared=d2; best=device;
      }
    }
    return best;
  }
  function currentSecret() {
    if (unlocked || !map.secret) return null;
    return {x:map.secret[0],y:map.secret[1]};
  }
  function currentSweeper() {
    const hazard=map.sweeper;
    if (!hazard) return null;
    const period=Math.max(2,hazard.periodTicks||180), phase=mapTick%period;
    const phase2=Math.min(phase,period-phase)*2;
    const axis=(from,to)=>from+Math.trunc((to-from)*phase2/period);
    return {x:axis(hazard.from[0],hazard.to[0]),y:axis(hazard.from[1],hazard.to[1])};
  }
  function currentPickup() {
    return map.pickup?.kind === 'dash' && !hasDash ? map.pickup : null;
  }
  function prepareRace() {
    race=null;
    if (map.campaign!=='Dev Spiral' && map.campaign!=='Rat Race') return;
    race={start:tick,ranked:controller==='play',gateIndex:0,coins:0,found:new Set()};
  }
  function raceDisplay() {
    if (!race) return null;
    const checkpoints=map.checkpoints??[], pickups=map.coins??[];
    return {elapsedTicks:tick-race.start,bestTicks:bestTimes.get(map.id)??null,
      gateIndex:race.gateIndex,gateCount:checkpoints.length,coins:race.coins,ranked:race.ranked,
      checkpoints,pickups:pickups.filter((_,index)=>!race.found.has(index))};
  }
  function checkRace() {
    if (!race) return;
    for (const [index,coin] of (map.coins??[]).entries()) {
      if (!race.found.has(index) && near(coin.x,coin.y,22,22)) {
        race.coins+=coin.value;
        race.found.add(index);
      }
    }
    const gate=map.checkpoints?.[race.gateIndex];
    if (gate && near(gate.x,gate.y,28,78)) {
      if (race.coins >= (gate.requiredCoins??0)) {
        race.gateIndex++;
        notice='Gate '+race.gateIndex+' cleared';
      } else notice=(gate.requiredCoins-race.coins)+' more coins for gate '+(race.gateIndex+1);
    }
  }
  function getState() {
    const closest=closestDevice();
    return {
      map, mapId:map.id, mode:controller, tick, mapTick, revision,
      actor:{x:actor.x/scale,y:actor.y/scale,z:actor.z/scale,vx:actor.vx/scale,vy:actor.vy/scale,
        vz:actor.vz/scale,lookX:actor.lookX,lookZ:actor.lookZ,
        grounded:actor.grounded,facing:actor.facing,name:actorName},
      movement:movement.id, movementName:movement.name, selectedDevice:selected,
      selectedDeviceId:selected.id, nearDeviceId:closest?.id??null,
      devices:map.id===hubId ? PLATE_DEVICES : [], unlocked, secret:currentSecret(),
      pickup:currentPickup(), sweeper:currentSweeper(), hasDash, race:raceDisplay(), notice
    };
  }
  function emit() { revision++; onChange(getState()); }
  function moveToMap(id, keepInput=false) {
    const target=catalog.get(id);
    if (!target) return false;
    if (map.id===hubId && target.id!==hubId) parked={actor:{...actor},movement};
    map=target;
    limitX=Math.max(1,...map.platforms.map(([x,,w])=>x+w),map.exit?.[0]??0)*scale;
    if (map.id===hubId && parked) {
      actor=parked.actor;
      movement=parked.movement;
      parked=null;
    } else {
      actor=spawnPlateBody(...map.spawn,map);
    }
    mapTick=0; finishReported=false;
    prepareRace();
    if (!keepInput) clearInput();
    notice=map.name;
    return true;
  }
  function enterMap(id) {
    if (!catalog.has(id)) return false;
    if (map.id===hubId && id!==hubId && catalog.get(id).campaign==='Subgame Zero') {
      moveToMap(id);
      movement=compileMovement(MOVEMENT_COMPONENTS.gravy);
    } else moveToMap(id);
    emit();
    return true;
  }
  function selectDevice(id) {
    const device=deviceById.get(id);
    if (!device) return false;
    if (map.id!==hubId) moveToMap(hubId);
    selected=device;
    teleportBody(actor,device.x*scale,device.y*scale);
    actor.z=18*scale; actor.vx=0; actor.vy=0; actor.vz=0; actor.grounded=true;
    actor.lookX=0; actor.lookZ=-1;
    mapTick=0; clearInput();
    notice=device.name;
    emit(); return true;
  }
  function setMovement(id) {
    const component=typeof id==='string' ? (Object.hasOwn(MOVEMENT_COMPONENTS,id) ? MOVEMENT_COMPONENTS[id] : null) : id;
    if (!component) return false;
    movement=compileMovement(component);
    actor.vy=0; actor.vx=0; actor.vz=0;
    notice=movement.name; emit(); return true;
  }
  function near(x,y,radiusX=27,radiusY=48) {
    return Math.abs(actor.x-x*scale)<=radiusX*scale && Math.abs(actor.y-y*scale)<=radiusY*scale;
  }
  function finish() {
    if (!map.exit || finishReported || !near(...map.exit,32,60)) return false;
    if (race && race.gateIndex<(map.checkpoints?.length??0)) {
      notice='Clear gate '+(race.gateIndex+1)+' before the finish';
      return false;
    }
    const oldMap=map;
    finishReported=true;
    let result=null;
    if (race) {
      const elapsed=tick-race.start;
      if (race.ranked && elapsed>0) bestTimes.set(map.id,Math.min(bestTimes.get(map.id)??Infinity,elapsed));
      result={ticks:elapsed,bestTicks:bestTimes.get(map.id)??null,gateCount:race.gateIndex,ranked:race.ranked};
    }
    if (map.next && catalog.has(map.next)) moveToMap(map.next,true);
    else {
      moveToMap(hubId);
      notice=oldMap.name+' complete';
    }
    onExit(oldMap.id,result);
    return true;
  }
  function findSecret() {
    const point=currentSecret();
    if (!point || !near(point.x,point.y,24,38)) return false;
    unlocked=true; notice='Secret found · World’s Fastest unlocked'; onSecret(); return true;
  }
  function interact() {
    if (!active || controller!=='play') return false;
    const device=closestDevice();
    if (device) {selected=device; emit(); onDevice(device); return true;}
    if (findSecret() || finish()) {emit(); return true;}
    return false;
  }
  function press(action,down=true) {
    if (paused || controller!=='play' || !inputNames.has(action)) return;
    if (down && !held[action]) edges[action]=true;
    held[action]=Boolean(down);
  }
  function demoInput() {
    // The title actor watches the selected cabinet. Its live screen may carry
    // an OBS feed. Taking control continues from that same position.
    if (map.id===hubId) return cleanInput();
    // Attract input is put through the same program and collision rules.
    const x=actor.x/scale;
    const edge=map.platforms.find(([left,top,width]) => actor.y===top*scale &&
      x>=left-4 && x<=left+width+4 && x+34>=left+width);
    return {...cleanInput(),right:true,jump:actor.grounded&&!!edge};
  }
  function oneTick() {
    tick++; mapTick++;
    const input=controller==='demo' ? demoInput() :
      {...held,jump:edges.jump,teleport:edges.teleport,dash:edges.dash};
    edges=cleanInput();
    stepPlateBody(actor,input,movement,map,limitX,hasDash);
    const hazard=currentSweeper();
    if (actor.y>650*scale || (hazard && near(hazard.x,hazard.y,9,22))) {
      const previous=map.id;
      moveToMap(map.fallTo&&catalog.has(map.fallTo) ? map.fallTo : map.id,true);
      if (previous!==map.id) notice='Fell to '+map.name;
      return;
    }
    if (controller==='play') {
      checkRace();
      const pickup=currentPickup();
      if (pickup && near(...pickup.position,30,64)) {
        hasDash=true; notice='Dash acquired';
      }
      findSecret();
      finish();
    } else if (map.exit && near(...map.exit,32,60)) moveToMap(map.next&&catalog.has(map.next)?map.next:map.id);
  }
  function step(count=1) {
    if (!active || paused || !Number.isSafeInteger(count) || count<0) return;
    for (let n=0;n<count;n++) oneTick();
    emit();
  }
  function animate(now) {
    frame=null;
    if (!active || paused) return;
    if (lastTime!==null) accumulator+=Math.max(0,Math.min(100,now-lastTime))*PLATE_HZ;
    lastTime=now;
    while (accumulator>=1000) {oneTick();accumulator-=1000;}
    emit();
    if (active && !paused && getFrame) frame=getFrame(animate);
  }
  function start({mapId=hubId,actorName:name='Gravy Guy',mode='demo',deviceId,unlocked:found=false,records}={}) {
    if (frame!==null && cancelFrame) cancelFrame(frame);
    clearInput(); parked=null; map=hub;
    actorName=name; selected=deviceById.get(deviceId)??PLATE_DEVICES[0];
    actor=spawnPlateBody(selected.x,selected.y,hub);
    controller=mode==='play'?'play':'demo'; unlocked=Boolean(found); hasDash=false;
    active=true; paused=false; tick=0; lastTime=null; accumulator=0;
    if (records && typeof records==='object') {
      for (const [id,time] of Object.entries(records)) {
        if (catalog.has(id) && Number.isSafeInteger(time) && time>0)
          bestTimes.set(id,Math.min(bestTimes.get(id)??Infinity,time));
      }
    }
    movement=compileMovement(MOVEMENT_COMPONENTS.runner);
    moveToMap(catalog.has(mapId)?mapId:hubId);
    if (map.campaign==='Subgame Zero') movement=compileMovement(MOVEMENT_COMPONENTS.gravy);
    if (deviceId && map.id===hubId) selectDevice(selected.id);
    else emit();
    if (getFrame) frame=getFrame(animate);
    return getState();
  }
  function takeControl() {
    controller='play'; clearInput(); emit();
  }
  function demo() {
    if (race) race.ranked=false;
    controller='demo'; clearInput(); emit();
  }
  function setPaused(value) {
    if (!active || paused===Boolean(value)) return;
    paused=Boolean(value); clearInput(); lastTime=null; accumulator=0;
    if (frame!==null && cancelFrame) cancelFrame(frame);
    frame=paused || !getFrame ? null : getFrame(animate);
  }
  function destroy() {
    active=false; clearInput(); if (frame!==null && cancelFrame) cancelFrame(frame); frame=null;
  }
  function setHasDash(value) {hasDash=value===true;emit();}
  return {start,step,press,enterMap,selectDevice,interact,takeControl,demo,setMovement,setHasDash,getState,destroy,clearInput,setPaused};
}
