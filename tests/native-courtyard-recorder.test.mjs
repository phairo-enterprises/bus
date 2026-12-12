import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {nativeInputNames,nativeMovementHistory,nativeRecordingTick} from '../plate/native-movement-history.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';

function scene(){
  let sandboxTicks=0;
  const camera=()=>({rightX:1024,rightZ:0});
  const game=createPlateGame(null,{cameraBasis:camera,stepSandbox:()=>sandboxTicks++});
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,()=>{});
  return {game,world,get sandboxTicks(){return sandboxTicks;}};
}
test('held Crawl survives native capture, storage and restore without shifting earlier input bits',t=>{
  const a=scene();
  t.after(()=>a.game.destroy());
  a.game.press('crawl');a.game.press('left');a.game.step(45);
  assert.equal(a.game.getState().gear,1);
  a.game.press('crawl',false);a.game.step(45);
  assert.ok(a.game.getState().gear>1);
  const history=nativeMovementHistory(JSON.parse(JSON.stringify(a.world.recorder.history.save())));
  assert.deepEqual(nativeInputNames(history.inspect(45)),['left','crawl']);
  assert.deepEqual(nativeInputNames(history.inspect(46)),['left']);
  assert.equal(history.inspect(46)[9],1);
  const earlier=history.inspect(45);earlier[9]=(1<<13)+(1<<10)+1;
  assert.deepEqual(nativeInputNames(earlier),['left','clutch','switchMode']);
});
test('a native input recording forks the moving sphere on its terrain and returns its entire motion',()=>{
  const a=scene(), reference=scene();
  for(const replay of [a,reference]){
    replay.game.press('left');replay.game.step(24);replay.game.press('left',false);
  }
  const h=a.world.recorder, original=a.game.getState(), history=JSON.stringify(h.history.save());
  const sample=h.history.inspect(24);
  assert.deepEqual(nativeInputNames(sample),['left']);
  assert.deepEqual(sample.slice(1,7),['x','y','z','vx','vy','vz'].map(k=>original.actor[k]*PLATE_SCALE));
  assert.ok(h.freeze());a.game.step(80);
  assert.equal(a.game.getState().tick,original.tick);
  assert.equal(h.step('backward',12,true,true),12);
  const detached=a.game.getState();assert.equal(detached.tick,36);
  assert.notDeepEqual(detached.actor,original.actor);
  assert.equal(a.sandboxTicks,24);
  const saved=JSON.parse(JSON.stringify(a.world.capture()));
  assert.deepEqual(nativeInputNames(saved.sharedPlate.nativeRecording.details.at(-1)),['backward','jumpHeld','clutch']);
  assert.ok(h.run(true));a.game.press('right');a.game.step(12);
  assert.equal(a.game.getState().tick,48);assert.equal(a.sandboxTicks,24);
  h.run(false);a.game.step(100);assert.equal(a.game.getState().tick,48);
  assert.ok(h.return());
  assert.deepEqual(a.game.getState().actor,original.actor);
  assert.equal(a.game.getState().tick,original.tick);
  assert.equal(JSON.stringify(h.history.save()),history);
  for(const replay of [a,reference])replay.game.step(17);
  assert.deepEqual(a.game.getState().actor,reference.game.getState().actor);
  const fresh=scene();assert.ok(fresh.world.restore(saved));
  assert.deepEqual(fresh.world.recorder.history.inspect(36),saved.sharedPlate.nativeRecording.details.at(-1));
  fresh.game.step(1);assert.equal(fresh.world.recorder.history.latest,37);
  a.game.destroy();reference.game.destroy();fresh.game.destroy();
});
test('private detailed inputs expire, checkpoints stay bounded and malformed evidence cannot replace a scene',()=>{
  const body={x:100,y:0,z:0,vx:0,vy:0,vz:0,lookX:0,lookZ:1024};
  const h=nativeMovementHistory();
  for(let tick=1;tick<=4000;tick++)h.record(tick,body,{});
  assert.equal(h.range().details,3600);
  h.retention(5);assert.equal(h.range().details,600);
  h.expire(4700);assert.equal(h.range().details,0);
  h.retention(0);assert.equal(h.range().details,0);
  for(let tick=4001;tick<=80000;tick++)h.record(tick,body,{});
  assert.equal(h.range().checkpoints,600);
  const sparse=h.save();assert.deepEqual(nativeMovementHistory(sparse).save(),sparse);
  const a=scene();a.game.step(10);
  const invalid=a.world.capture();invalid.sharedPlate.nativeRecording.details[0][9]=-1;
  assert.equal(a.world.restore(invalid),false);
  assert.equal(a.world.recorder.history.inspect(1)[9],0);
  assert.equal(a.game.getState().tick,10);a.game.destroy();
});

test('scene timestamp admission matches native reopen without building another collision table',t=>{
  const a=scene();t.after(()=>a.game.destroy());
  a.game.step(24);
  const saved=a.world.capture().sharedPlate.nativeRecording;
  assert.equal(saved.exact.steps.length,24);
  const legacy={...saved,format:'wf-courtyard-movement-1',exact:null};
  for(const record of [saved,legacy,nativeMovementHistory().save(),
    {...legacy,retention:0,details:[]},{...legacy,checkpoints:[]}]){
    assert.equal(nativeRecordingTick(record),nativeMovementHistory(record).latest);
  }
  for(const change of [
    r=>{r.format='invalid';},r=>{r.retention=1;},r=>{r.retention=0;},r=>{r.checkpoints=null;},
    r=>{r.checkpoints[0][7]=1025;},r=>{r.details[0][9]=2**15;},r=>{r.details[1][11]=-1025;},
    r=>{r.details[2][12]=-1;},r=>{r.details[2][0]=0;},r=>{r.details.at(-1)[0]=3601;},
    r=>{r.exact.steps[0].tick=-1;},r=>{r.exact.steps[1].tick=1;},
    r=>{r.exact.steps=Array.from({length:3601},(_,tick)=>({tick}));}
  ]){
    const record=structuredClone(saved);change(record);
    let message;assert.throws(()=>nativeMovementHistory(record),e=>Boolean(message=e.message));
    assert.throws(()=>nativeRecordingTick(record),{message});
  }
  const clone=t.mock.method(globalThis,'structuredClone');
  assert.equal(nativeRecordingTick(saved),24);
  assert.equal(clone.mock.callCount(),0);
});

test('automatic checkpoints encode the exact same bytes without exposing writable history',t=>{
  const a=scene(),b=scene();t.after(()=>{a.game.destroy();b.game.destroy();});
  function roundTrip(world){
    const snapshot=world.capture({portable:false});
    const text=world.capture({portable:false,asText:true});
    assert.equal(typeof text,'string');
    assert.equal(text,JSON.stringify(snapshot));
    const recording=snapshot.sharedPlate.nativeRecording;
    if(recording.details.length)recording.details.at(-1)[1]++;
    if(recording.exact)recording.exact.steps[0].proof='edited';
    assert.equal(world.capture({portable:false,asText:true}),text);
    return JSON.parse(text);
  }
  roundTrip(a.world);
  a.game.press('left');a.game.step(35);
  const first=roundTrip(a.world);
  assert.equal(first.sharedPlate.nativeRecording.exact.steps.length,35);
  const mutable={toJSON(){this.nativeRecording.exact.steps[0].proof='changed';}};
  assert.throws(()=>a.world.recorder.history.serializeScene({sharedPlate:mutable}),/Invalid scene serializer/);
  assert.deepEqual(roundTrip(a.world),first);
  assert.ok(b.world.restore(first));
  b.game.step(8);
  const second=roundTrip(b.world);
  assert.equal(second.sharedPlate.nativeRecording.exact.steps.length,43);
  const history=nativeMovementHistory(second.sharedPlate.nativeRecording);
  assert.ok(history.replay(43).body);
  a.world.recorder.history.retention(0);
  assert.equal(roundTrip(a.world).sharedPlate.nativeRecording.format,'wf-courtyard-movement-1');
});
