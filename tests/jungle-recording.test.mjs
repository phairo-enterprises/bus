import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {captureNativeWindow,nativeGeometry} from '../plate/native-replay-geometry.js';
import {solidsInBounds} from '../plate/tectonic-plates.js';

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

for(const [name,mount] of [['original court',undefined],['registered stage',sharedJungleWorld]]){
test('native World inputs, collision windows and reload at the '+name,t=>{
  const first=recording(t,mount),second=recording(t,mount);
  for(const {game} of [first,second]){
    game.step();
    game.press('left');game.step(54);
    game.press('jump');game.step();game.press('jump',false);game.step(46);
    game.press('left',false);game.step(29);
    game.press('forward');game.step(109);
    game.press('forward',false);game.step(41);
  }
  const saved=first.history.save();
  assert.equal(saved.exact.steps[0].boundary,undefined);
  assert.deepEqual(saved,second.history.save());
  const opened=nativeMovementHistory(JSON.parse(JSON.stringify(saved)));
  for(const [tick,body] of first.expected){
    const result=opened.replay(tick);
    assert.ok(result.body,result.dependency);
    assert.deepEqual(result.body,body);
  }
});
}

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

test('the registered opening retains all surveyed contacts in sweep order and reopens after movement',t=>{
  const {game,history,expected}=recording(t,sharedJungleWorld);
  assert.ok(game.enterMap('rat-001'));
  game.setMovement('gravy');
  game.press('left');game.step(96);game.press('left',false);
  game.press('backward');game.press('jump');game.step();game.press('jump',false);game.step(74);
  game.press('jump');game.press('dash');game.step();game.press('jump',false);game.press('dash',false);game.step(49);
  const saved=JSON.parse(JSON.stringify(history.save()));
  const opened=nativeMovementHistory(saved),map=game.getState().map;
  assert.ok(saved.exact.collisions.length>=2);
  for(const {data} of saved.exact.collisions){
    const original=[...solidsInBounds(map,...data.bounds,map.space.roundSolids)];
    assert.ok(original.length>256);
    assert.ok(data.space.roundSolids.boxes.length<=256);
    assert.ok(new TextEncoder().encode(JSON.stringify(data)).length<=65536);
    const replay=nativeGeometry(data,map.id).map.space.roundSolids;
    assert.deepEqual(replay,original.map(({owner,...shape})=>shape));
  }
  for(const [tick,body] of expected)assert.deepEqual(opened.replay(tick).body,body);
  saved.exact.collisions[0].data.space.roundSolids.boxes[0][0][0]++;
  assert.match(nativeMovementHistory(saved).replay(1).dependency,/Changed collision/);
});

test('the measured recording rejects invalid indices, excessive geometry and inconsistent bounds',t=>{
  const {game,history,expected}=recording(t,sharedJungleWorld);
  assert.ok(game.enterMap('rat-001'));game.setMovement('gravy');game.step();
  const map=game.getState().map,body=expected.get(1);
  const {data}=history.save().exact.collisions[0];
  const prior={data,raw:JSON.stringify(data)};
  for(const mutate of [
    a=>a.order[0]=-1,a=>a.order[0]=a.boxes.length*512,a=>a.order[0]=0,
    a=>a.boxes[0][0][0]=.5,a=>a.boxes[0]=Array(9).fill([0,0,0]),
    a=>a.boxes=Array(257).fill(a.boxes[0]),a=>a.order=Array(3073).fill(a.order[0]),
    a=>a.order.fill(a.order[0],0,13)
  ]){
    const row=structuredClone(data);mutate(row.space.roundSolids);
    assert.throws(()=>nativeGeometry(row,map.id),/Invalid native collision/);
  }
  const live=[...solidsInBounds(map,...data.bounds,map.space.roundSolids)];
  function trial(faces){
    const space={...map.space,roundSolids:faces};
    return {space,sharedJungle:{surveyRevision:7,space},jungleGround:{roundSolids:faces,measured:space}};
  }
  const capture=m=>captureNativeWindow(m,data.maxX,body,prior).layout;
  assert.equal(capture(map),prior.raw);
  assert.throws(()=>capture({space:map.space}),/recording limit/);
  for(const mutate of [f=>f.top--,f=>f.drifting=true,f=>f.owner='',f=>f.shape='column']){
    const faces=structuredClone(live);mutate(faces[0]);
    assert.throws(()=>capture(trial(faces)),/recording limit/);
  }
  const many=live.slice(0,257).map((f,i)=>({...f,owner:'s9-box-'+i}));
  assert.throws(()=>capture(trial(many)),/recording limit/);
});
