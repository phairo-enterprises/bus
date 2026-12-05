import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=void-20261202-1';
import {createRevivePractice, REVIVE_BOT_NAMES, REVIVE_HEIGHT, REVIVE_HZ, REVIVE_PLAYER,
  REVIVE_SCALE, REVIVE_WIDTH} from './revive/practice.js';
import {arenaFloor,reviveFlightTicks,reviveUfo} from './revive/arena-layout.js';
import {createEquipmentPractice,equipmentStations,equipmentStatus} from './revive/equipment-practice.js';

const floor = 430;
const width = REVIVE_WIDTH / REVIVE_SCALE;
const depth = REVIVE_HEIGHT / REVIVE_SCALE;
const map = {
  id:'revive:solo', name:'MAX! Level Revive', campaign:'MAX! Level Revive',
  platforms:[[0, floor, width]], spawn:[width / 2, floor],
  room:{floor, width, depth, landmarks:[], barriers:[], signature:'revive:solo',
    floorMesh:arenaFloor(floor,width,depth)}
};
const maxFrameSteps = 12;
const position = ({x,y}) => ({x:x / REVIVE_SCALE, y:floor, z:y / REVIVE_SCALE});
const closed = {visible:false, phase:'idle', status:'', result:null, plate:null};

const arenaMaps=new Map([['solo',map],...['round','combat'].map(mode=>{
  const id='revive:'+mode;
  return [mode,{...map,id,room:{...map.room,signature:id,floorMesh:mode==='round'?map.room.floorMesh:null}}];
})]);
const equipmentMapId='revive:equipment';
arenaMaps.set('equipment',{...map,id:equipmentMapId,name:'MAX! Level Revive · Equipment practice',
  spawn:[equipmentStations[0].x,floor],room:{...map.room,signature:equipmentMapId,
    floorMesh:arenaFloor(floor,width,depth,equipmentStations),
    landmarks:equipmentStations.map(({name,x,z})=>({x,z:z-20,label:name}))}});
const targetNames=Object.fromEntries(equipmentStations.map((station,i)=>[station.target,'Target '+(i+1)]));

export function projectRevive(state, names, mode, ownId, watching=false) {
  const {players, round, shots, tick} = state;
  const phase=state.phase??'playing',arena=arenaMaps.get(mode);
  const id=String(ownId??Object.keys(names)[0]??'');
  if(!players[id])throw new Error(watching?'No players in that Revive room.':'The Revive seat is unavailable.');
  const player=round?.players[id];
  const altitude=round?.stage==='ufo'?reviveUfo.height*Math.max(0,reviveFlightTicks-tick)/reviveFlightTicks:0;
  const actors = Object.entries(players).filter(([slot,body])=>Object.hasOwn(names,slot) && !(state.equipment && !body.hp)).map(([slot, body]) => ({
    ...position(body), id:'revive:'+slot, name:names[slot]??'P'+slot, role:round?.players[slot]?.role,
    lookX:body.dx * BASIS_SCALE, lookZ:body.dy * BASIS_SCALE,
    y:floor-altitude,facing:body.dx < 0 ? -1 : 1, grounded:!altitude,
    kind:(mode==='solo' || mode==='equipment') && slot!==id ? 'bot' : 'player'
  }));
  const markers = [
    ...(state.equipment?equipmentStations.map(({name,x,z},index)=>({
      id:'rack:'+index,kind:'loot',label:name,x,y:floor,z
    })):[]),
    ...(round?.loot??[]).filter(item => item.claimedBy === null).map(item => ({
      ...position(item), id:'loot:'+item.seat, kind:'loot', label:item.item, seat:item.seat
    })),
    ...(round?.drops??[]).map(item => ({
      ...position(item), id:'drop:'+item.item, kind:'drop', label:item.item
    })),
    ...shots.map(shot => ({...position(shot), id:'shot:'+shot.id, kind:'shot'}))
  ];
  const result = state.phase === 'finished' ? {
    winner:round.winner, winnerName:names[round.winner],
    standings:round.captures.map(({runner,place}) => ({id:runner, place, name:names[runner]}))
      .sort((a,b) => a.place - b.place)
  } : null;
  const role=player?.role==='chaser'?'Chaser':'Runner';
  const runners=round ? round.count-round.captures.length-1 : 0;
  const status=state.equipment ? equipmentStatus(state) :
    phase==='waiting' ? Object.keys(names).length+' / 3 ready · '+Object.values(names).join(', ') :
    phase==='interrupted' ? 'Round interrupted · A player left' :
    result ? result.winnerName+' wins.' : !round ? 'Combat arena · '+players[id].hp+' HP' :
    round.stage==='ufo' ? 'UFO launch' : role+' · '+runners+(runners===1?' runner':' runners')+' · '+player.ammo+' ammo';
  const actor=actors.find(a=>a.id==='revive:'+id);
  return {visible:true, phase, status:watching?'Watching '+actor.name+' · '+status:status, result, plate:{
    map:arena, mapId:arena.id, actor, peers:actors.filter(a=>a!==actor), markers, devices:[],
    mode:'play', tick:tick * PLATE_HZ / REVIVE_HZ, notice:status
  }};
}

export function createReviveScene(mode='solo') {
  let practice, playerName = 'Player', current = closed;
  let lastTime = null, elapsedSteps = 0;
  let fire = 0, grab = 0;

  function pause() {
    lastTime = null;
    elapsedSteps = fire = grab = 0;
  }

  function restart() {
    pause();
    practice = mode==='equipment'?createEquipmentPractice():createRevivePractice();
    current = projectPractice();
    return current;
  }

  function projectPractice() {
    const names=mode==='equipment'?targetNames:REVIVE_BOT_NAMES;
    return projectRevive(practice.state,{[REVIVE_PLAYER]:playerName,...names},mode,REVIVE_PLAYER);
  }

  function start(name = 'Player') {
    if (practice) return current;
    playerName = name;
    return restart();
  }

  function stop() {
    pause();
    practice = null;
    current = closed;
    return current;
  }

  function pulse(action) {
    if (current.phase !== 'playing') return false;
    if (action === 'fire') fire = 1;
    else if (action === 'grab') grab = 1;
    else return false;
    return true;
  }

  function advance(time, held) {
    if (current.phase !== 'playing' || !Number.isFinite(time)) return current;
    const elapsed = lastTime === null ? 0 : Math.max(0, time - lastTime);
    lastTime = time;
    elapsedSteps += Math.min(maxFrameSteps, elapsed * REVIVE_HZ / 1000);
    const steps = Math.min(maxFrameSteps, Math.floor(elapsedSteps + 1e-9));
    if (!steps) return current;
    elapsedSteps = Math.max(0, elapsedSteps - steps);
    for (let step = 0; step < steps && practice.state.phase === 'playing'; step++) {
      practice.step({...held, fire, grab});
      fire = grab = 0;
    }
    current = projectPractice();
    return current;
  }

  return {start, restart, stop, pause, pulse, advance, getState:() => current};
}
