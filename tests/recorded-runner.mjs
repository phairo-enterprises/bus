import assert from 'node:assert/strict';

// The archived controls use Plate Runner's fixed stride and jump duration.
// Equip the recorded component before admission so the trial stays ranked.
export function startRunner(game,mapId,storyFile){
  game.start({mode:'play',storyFile});
  assert.ok(game.setMovement('runner'));
  if(mapId)assert.ok(game.enterMap(mapId));
  return game.getState();
}
