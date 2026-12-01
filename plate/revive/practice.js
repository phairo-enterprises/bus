import {join, validInput, S} from './combat.js';
import {advanceRound, roundLobby, startRound} from './round-arena.js';

export {H as REVIVE_HEIGHT, R as REVIVE_RADIUS, S as REVIVE_SCALE, W as REVIVE_WIDTH} from './combat.js';

export const REVIVE_HZ = 30;
export const REVIVE_PLAYER = '1';
export const REVIVE_BOT_NAMES = Object.freeze({'2':'Copper Bot', '3':'Slate Bot'});

// This is the solo policy from the combined MAX Engine worker.
function botInputs(state, commands) {
  if (state.round.stage === 'ufo') return;
  for (const id of Object.keys(REVIVE_BOT_NAMES)) {
    const self = state.players[id], role = state.round.players[id].role;
    const candidates = Object.entries(state.players)
      .filter(([other]) => other !== id && state.round.players[other].role !== role);
    const distance = ([, target]) => (target.x - self.x) ** 2 + (target.y - self.y) ** 2;
    candidates.sort((a, b) => distance(a) - distance(b));
    if (!candidates.length) continue;

    const [, target] = candidates[0];
    let dx = Math.sign(target.x - self.x), dy = Math.sign(target.y - self.y);
    if (role === 'runner') {
      if ((state.tick + Number(id) * 7) % 10 >= 5) continue;
      dx = -dx;
      dy = -dy;
      if ((self.x < 20 * S && dx < 0) || (self.x > 620 * S && dx > 0)) {
        dx = 0;
        if (!dy) dy = id === '2' ? 1 : -1;
      }
      if ((self.y < 20 * S && dy < 0) || (self.y > 380 * S && dy > 0)) {
        dy = 0;
        if (!dx) dx = id === '2' ? -1 : 1;
      }
    }
    commands[id] = {seq:state.tick + 1, x:dx, y:dy, dx, dy, fire:0, grab:0};
  }
}

export function createRevivePractice() {
  const state = roundLobby();
  for (const id of [REVIVE_PLAYER, ...Object.keys(REVIVE_BOT_NAMES)]) join(state, id);
  startRound(state);
  let sequence = 0;

  // Call once per simulation tick; x/y move and dx/dy aim independently.
  function step({x = 0, y = 0, dx = 0, dy = 0, fire = 0, grab = 0} = {}) {
    if (state.phase !== 'playing') return state;
    const commands = {};
    if (x || y || dx || dy || fire || grab) {
      const command = {seq:sequence + 1, x, y, dx, dy, fire, grab};
      if (validInput(command, true)) {
        sequence = command.seq;
        commands[REVIVE_PLAYER] = command;
      }
    }
    botInputs(state, commands);
    advanceRound(state, commands);
    return state;
  }

  return {state, step};
}
