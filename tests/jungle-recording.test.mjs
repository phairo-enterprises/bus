import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';

function recording(t,mount){
  const history=nativeMovementHistory(),expected=new Map();
  const game=createPlateGame(null,{sharedJungleGround:mount});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  game.onMovementSample((tick,body,input,sample)=>{
    expected.set(tick,JSON.parse(JSON.stringify(body)));
    history.record(tick,body,input,sample);
  },history.prepare);
  return {game,history,expected};
}

test('the shared Jungle preserves exact native World inputs, collision windows and reload at the original court',t=>{
  const bare=recording(t),registered=recording(t,sharedJungleWorld);
  for(const {game} of [bare,registered]){
    game.step();
    game.press('left');game.step(54);
    game.press('jump');game.step();game.press('jump',false);game.step(46);
    game.press('left',false);game.step(29);
    game.press('forward');game.step(109);
    game.press('forward',false);game.step(41);
  }
  const saved=registered.history.save();
  assert.equal(saved.exact.steps[0].boundary,undefined);
  assert.deepEqual(saved,bare.history.save());
  const opened=nativeMovementHistory(JSON.parse(JSON.stringify(saved)));
  for(const [tick,body] of registered.expected){
    const result=opened.replay(tick);
    assert.ok(result.body,result.dependency);
    assert.deepEqual(result.body,body);
  }
});

test('native windows reject a Jungle branch and admit a fresh seed after returning to plain ground',t=>{
  const {game,history}=recording(t,sharedJungleWorld);
  const {jungleTree}=game.getState().map.sharedJungle;
  game.placeActor({x:jungleTree.x,y:jungleTree.base-40,z:jungleTree.z+45},{arrival:true});
  game.step();
  assert.match(history.replay(1).dependency,/Unsupported native/);
  game.placeActor({x:390,y:430,z:116},{arrival:true});
  game.step();
  assert.ok(history.replay(2).body);
  const saved=history.save();
  assert.equal(saved.exact.steps[0].proof,undefined);
  assert.ok(saved.exact.steps[1].seed);
});

test('ordinary depth courses without the registered World contract remain unsupported',t=>{
  const {game,history}=recording(t,hub=>({...hub,depthCourse:{plates:[]}}));
  game.step();
  assert.match(history.replay(1).dependency,/Unsupported native/);
});
