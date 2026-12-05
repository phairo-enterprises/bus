// Host adapter for the three-seat local fixture. The rules module owns conversion and placement.
import {room, step, S} from './combat.js';
import {start, apply, movementStatus} from './reverse-tag.js';
import {reviveUfo, reviveLandingPads, reviveFlightTicks} from './arena-layout.js';

export const SEATS = 3;
const HEAD = 7 * S;
// The body diameter plus a full chase step keeps edge contact reachable from fractional positions.
const CONTACT = 28 * S;
const STUN_TICKS = 30;
const LAUNCH = {x:reviveUfo.x*S,y:reviveUfo.z*S};
const PICKUP = 10*S;
const DROP_REACH = 30*S; // Local interaction radius, not a competitive rule.
// Seat, timing, endpoints, loot and shots are local fixture values, not production rules.
const LOOT = [['Carbine P1','weapon',2,154,100],['Carbine P2','weapon',2,486,100],['Field pack P3','gear',0,154,165]];

export function roundLobby() {
  return {...room(), phase: 'waiting', round: null};
}

export function startRound(state) {
  const rules = start(SEATS, 1, {stunTicks: STUN_TICKS, originalWeaponLockTicks:45});
  rules.stage = 'ufo';
  rules.loot = LOOT.map(([item,kind,ammo,x,y],i)=>({item,kind,ammo,x:x*S,y:y*S,seat:i+1,claimedBy:null}));
  for (const avatar of Object.values(state.players)) Object.assign(avatar, LAUNCH);
  state.round = rules;
  state.phase = 'playing';
}

export function advanceRound(state, inputs) {
  if (state.phase !== 'playing') return;
  const rules = state.round;
  if (rules.stage === 'ufo') {
    state.tick++;
    state.events = [];
    for (const [index,{x,z}] of reviveLandingPads.entries()) {
      const a = state.players[index+1];
      a.x = LAUNCH.x + Math.trunc((x*S-LAUNCH.x)*state.tick/reviveFlightTicks);
      a.y = LAUNCH.y + Math.trunc((z*S-LAUNCH.y)*state.tick/reviveFlightTicks);
    }
    if (state.tick === reviveFlightTicks) {
      rules.stage = 'loot';
      state.events.push({type:'ufo-dispersal-complete',tick:state.tick});
    }
    rules.tick = state.tick;
    return;
  }
  const players = rules.players.slice(1);
  const chasers = players.filter(p => p.role === 'chaser');

  // Movement, collision exclusions, projectile travel and cooldown run in the combat simulation.
  step(state, inputs, {
    moveSpeed(id, diagonal) {
      const slow = movementStatus(rules, id, state.tick).stunned;
      const speed = slow ? 1.5 : rules.players[id].role === 'chaser' ? 4 : 3;
      return Math.round(speed * S * (diagonal ? Math.SQRT1_2 : 1));
    },
    mayFire(id) {
      if (!apply(rules, {type: 'fire', actor: Number(id), tick: state.tick})) return false;
      state.events.push({type: 'fire', tick: state.tick, from: id, ammo: rules.players[id].ammo});
      return true;
    },
    hitRadius: HEAD,
    canHit(owner, target) {
      return rules.players[owner].role !== rules.players[target].role;
    },
    onHit(s, shot, target) {
      const startIndex = rules.drops.length;
      const event = {type: 'headshot', actor: Number(shot.owner), target: Number(target), tick: s.tick};
      if (!apply(rules, event)) return;
      const victim = rules.players[target];
      const {x, y} = s.players[target];
      for (const drop of rules.drops.slice(startIndex)) Object.assign(drop, {x, y});
      s.events.push({...event, shot: shot.id, stunUntil: victim.stunUntil});
    }
  });

  for (const item of rules.loot) {
    if (item.claimedBy !== null) continue;
    const a=state.players[item.seat];
    if ((a.x-item.x)**2+(a.y-item.y)**2>PICKUP**2) continue;
    if (!apply(rules,{type:'pickup',actor:item.seat,tick:state.tick,item:item.item,kind:item.kind,ammo:item.ammo})) continue;
    item.claimedBy=item.seat;
    state.events.push({type:'map-pickup',tick:state.tick,actor:item.seat,item:item.item,kind:item.kind,ammo:item.ammo});
  }

  // One reachable item per explicit request; stable seat order is a local tie-break only.
  for (const player of players) {
    const a=state.players[player.id], cmd=inputs[player.id];
    if (!cmd?.grab || a.last!==cmd.seq) continue;
    for (const drop of rules.drops) {
      if ((a.x-drop.x)**2+(a.y-drop.y)**2>DROP_REACH**2) continue;
      if (!apply(rules,{type:'recover-drop',actor:player.id,tick:state.tick,item:drop.item})) continue;
      state.events.push({type:'drop-pickup',tick:state.tick,actor:player.id,from:drop.from,item:drop.item,kind:drop.kind,ammo:drop.ammo});
      break;
    }
  }

  // Only the chasing team at the start of the tick can tag. Ascending seats settle simultaneous contacts.
  for (const chaser of chasers) {
    const a = state.players[chaser.id];
    for (const runner of players) {
      if (runner.role !== 'runner') continue;
      const b = state.players[runner.id];
      if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > CONTACT ** 2) continue;
      if (apply(rules, {type: 'validated-tag', actor: chaser.id, target: runner.id, tick: state.tick})) {
        state.events.push({type: 'capture', ...rules.captures.at(-1)});
      }
    }
  }
  rules.tick = state.tick;
  if (rules.winner !== null) state.phase = 'finished';
}
