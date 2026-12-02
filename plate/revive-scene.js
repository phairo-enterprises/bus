import {BASIS_SCALE, PLATE_HZ} from './plate-movement.js?v=local-world-20261202-2';
import {createRevivePractice, REVIVE_BOT_NAMES, REVIVE_HEIGHT, REVIVE_HZ, REVIVE_PLAYER,
  REVIVE_SCALE, REVIVE_WIDTH} from './revive/practice.js';

const floor = 430;
const width = REVIVE_WIDTH / REVIVE_SCALE;
const depth = REVIVE_HEIGHT / REVIVE_SCALE;
const map = {
  id:'revive:solo', name:'MAX! Level Revive', campaign:'MAX! Level Revive',
  platforms:[[0, floor, width]], spawn:[width / 2, floor],
  room:{floor, width, depth, landmarks:[], barriers:[], signature:'revive:solo'}
};
const maxFrameSteps = 12;
const position = ({x,y}) => ({x:x / REVIVE_SCALE, y:floor, z:y / REVIVE_SCALE});
const closed = {visible:false, phase:'idle', status:'', result:null, plate:null};

function project(state, playerName) {
  const {players, round, shots, tick} = state;
  const player = round.players[REVIVE_PLAYER];
  const names = {[REVIVE_PLAYER]:playerName, ...REVIVE_BOT_NAMES};
  const actors = Object.entries(players).map(([id, body]) => ({
    ...position(body), id:'revive:'+id, name:names[id], role:round.players[id].role,
    lookX:body.dx * BASIS_SCALE, lookZ:body.dy * BASIS_SCALE,
    facing:body.dx < 0 ? -1 : 1, grounded:true, kind:id === REVIVE_PLAYER ? 'player' : 'bot'
  }));
  const markers = [
    ...round.loot.filter(item => item.claimedBy === null).map(item => ({
      ...position(item), id:'loot:'+item.seat, kind:'loot', label:item.item, seat:item.seat
    })),
    ...round.drops.map(item => ({
      ...position(item), id:'drop:'+item.item, kind:'drop', label:item.item
    })),
    ...shots.map(shot => ({...position(shot), id:'shot:'+shot.id, kind:'shot'}))
  ];
  const result = state.phase === 'finished' ? {
    winner:round.winner, winnerName:names[round.winner],
    standings:round.captures.map(({runner,place}) => ({id:runner, place, name:names[runner]}))
      .sort((a,b) => a.place - b.place)
  } : null;
  const runners = round.count - round.captures.length - 1;
  const role = player.role === 'chaser' ? 'Chaser' : 'Runner';
  const status = result ? result.winnerName+' wins.' : round.stage === 'ufo' ? 'UFO launch' :
    role+' · '+runners+(runners === 1 ? ' runner' : ' runners')+' · '+player.ammo+' ammo';
  return {visible:true, phase:state.phase, status, result, plate:{
    map, mapId:map.id, actor:actors[0], peers:actors.slice(1), markers, devices:[],
    mode:'play', tick:tick * PLATE_HZ / REVIVE_HZ, notice:status
  }};
}

export function createReviveScene() {
  let practice, playerName = 'Player', current = closed;
  let lastTime = null, elapsedSteps = 0;
  let fire = 0, grab = 0;

  function pause() {
    lastTime = null;
    elapsedSteps = fire = grab = 0;
  }

  function restart() {
    pause();
    practice = createRevivePractice();
    current = project(practice.state, playerName);
    return current;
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
    current = project(practice.state, playerName);
    return current;
  }

  return {start, restart, stop, pause, pulse, advance, getState:() => current};
}
