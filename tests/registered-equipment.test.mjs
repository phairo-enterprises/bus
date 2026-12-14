import {readFileSync} from 'node:fs';
import {recordedRunner,recordedRunnerSource} from '../plate/archived-runner.js';
import {MOVEMENT_COMPONENTS,compileMovement} from '../plate/plate-movement.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {nativeMovementHistory} from '../plate/native-movement-history.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';

// Unmodified #269 native capture. Includes locked and unlocked Runner steps.
const archive=JSON.parse(readFileSync(new URL('./fixtures/archived-runner-r11.json',import.meta.url),'utf8'));

function open(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  return game;
}

test('a held World direction and coasting Gravy gears survive race and display changes',t=>{
  const a=open(t),b=open(t);
  const history=nativeMovementHistory();
  const bodies=new Map();
  b.onMovementSample((tick,body,input,sample)=>{
    bodies.set(tick,structuredClone(body));
    history.record(tick,body,input,sample);
  },(...args)=>history.prepare(...args));
  for(const game of [a,b])game.press('left');
  let stopped;
  for(let tick=1;tick<=220;tick++){
    if(tick===3 || tick===95)assert.ok(b.setRatRaceActive(true));
    if(tick===68 || tick===183)assert.ok(b.setRatRaceActive(false));
    if(tick===43 || tick===133)assert.ok(b.setRaceExteriorVisible(false));
    if(tick===179){
      stopped=a.getState().actor;
      for(const game of [a,b])game.press('left',false);
    }
    a.step();b.step();
    const state=b.getState();
    assert.equal(state.movement,'gravy');
    assert.deepEqual(state.actor,a.getState().actor,'admission '+tick);
  }
  assert.equal(stopped.vx,-2.25);
  assert.equal(stopped.x-b.getState().actor.x,13.5);
  assert.deepEqual([...new Set([...bodies.values()].map(b=>b.motion?.gear).filter(Boolean))],[1,2,3,4]);
  const saved=nativeMovementHistory(structuredClone(history.save()));
  for(const [tick,body] of bodies)assert.deepEqual(saved.replay(tick).body,body,'replay '+tick);
});

test('sub-sector stick input and pending gear changes reopen at the same speed and position',t=>{
  const a=open(t),b=open(t),c=open(t);
  const w=createWorldPlay(a,()=>null,()=>{}),restored=createWorldPlay(c,()=>null,()=>{});
  assert.ok(a.setRatRaceActive(true));
  for(const game of [a,b]){game.setAnalog(-.785,.032);game.step(37);}
  assert.deepEqual(a.getState().actor,b.getState().actor);
  const save=JSON.parse(w.capture({asText:true})),raw=save.sharedPlate.registeredRace;
  assert.equal(raw.body.motion.activeCode,10);
  assert.equal(raw.body.motion.activeStick.strength,805);
  const bad=structuredClone(save);
  bad.sharedPlate.registeredRace.body.motion.activeStick.x=2048;
  assert.equal(restored.restore(bad),false);
  assert.ok(restored.restore(save));
  for(const game of [a,b])game.setAnalog(0,0);
  for(let n=0;n<32;n++){
    a.step();b.step();c.step();
    assert.equal(c.getMovementSource(),'gravy');
    assert.deepEqual(c.getState().actor,a.getState().actor);
    assert.deepEqual(a.getState().actor,b.getState().actor);
  }
});

test('the registered handoff retains intentional components and decodes a formerly parked kit',t=>{
  const game=open(t);
  assert.deepEqual(Object.keys(MOVEMENT_COMPONENTS).sort(),['dicey','gravy','janky','spring','teleport']);
  for(const name of Object.keys(MOVEMENT_COMPONENTS)){
    assert.ok(game.setMovement(name));
    assert.ok(game.setRatRaceActive(true));
    assert.equal(game.getMovementSource(),name);
    const save=game.captureRegisteredRace();
    assert.deepEqual([save.movement,save.freeMovement],[name,name]);
    assert.ok(game.setRatRaceActive(false));
    assert.equal(game.getMovementSource(),name);
    const reopened=open(t);
    reopened.readRegisteredRace(save,0).apply();
    assert.equal(reopened.getMovementSource(),name);
  }
});

test('no retired component selection, including imports and saved equipment',t=>{
  const game=open(t);
  assert.ok(game.setMovement('dicey'));
  for(const value of ['runner',recordedRunner,recordedRunnerSource,
    {...recordedRunnerSource,name:'Custom'},{...recordedRunnerSource,id:'custom'}]){
    assert.equal(game.setMovement(value),false);
    assert.throws(()=>compileMovement(value));
    assert.equal(game.getMovementSource(),'dicey');
  }
  for(const freeMovement of [undefined,'runner','gravy','spring','janky','dicey','teleport']){
    const saved={...archive.save,freeMovement};
    const expected=freeMovement && freeMovement!=='runner'?freeMovement:'gravy';
    const player=open(t);
    const before=structuredClone(saved);
    player.readRegisteredRace(saved,18).apply();
    assert.equal(player.getMovementSource(),expected);
    assert.deepEqual(saved,before);
    assert.equal(player.captureRegisteredRace().movement,expected);
    assert.ok(player.setRatRaceActive(false));
    assert.equal(player.getMovementSource(),expected);
  }
});

test('default Gravy reaches block 1, clears all three gates and retains the race result',async t=>{
  const game=open(t),world=createWorldPlay(game,()=>null,()=>{});
  const drive=seq=>{
    for(const [chord,n] of seq){
      const keys=[...chord].map(c=>({a:'left',s:'backward',d:'right',h:'dash'})[c]);
      for(const k of keys)game.press(k);
      game.step(n);
      for(const k of keys)game.press(k,false);
      assert.equal(game.getMovementSource(),'gravy');
    }
  };
  assert.ok(game.setRatRaceActive(true));
  await world.jungle.prepare();
  assert.equal(world.jungle.request('race').number,1);
  drive([['as',283],['s',538],['ds',122],['',2657]]);
  const {map,actor,tick}=game.getState();
  assert.equal(tick,3600);
  assert.ok(occupiesStartingBlock(map.space,map.sharedJungle.lineup.seats[0],actor));
  assert.equal(world.jungle.ticket.phase,'racing');
  drive([['ds',40],['as',820],['s',276],['as',888],['a',761],['as',516],['a',230],
    ['sh',1],['s',984],['ds',183],['s',1127],['as',117],['a',553],['as',268]]);
  assert.equal(game.getState().race.gateIndex,2);
  drive([['s',832]]);
  assert.equal(game.getState().race.gateIndex,3);
  assert.equal(world.jungle.ticket.phase,'racing');
  drive([['s',2]]);
  const {ticket,globs,claims}=world.jungle.status;
  assert.deepEqual([ticket.phase,ticket.ticks,ticket.coins,ticket.place,globs,claims],
    ['finished',7598,75,1,75,1]);
  const save=JSON.parse(world.capture({asText:true}));
  assert.ok(world.restore(save));
  assert.equal(world.jungle.status.claims,1);
  assert.equal(world.jungle.status.globs,75);
  assert.equal(game.getMovementSource(),'gravy');
});
