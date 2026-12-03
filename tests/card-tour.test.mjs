import test from 'node:test';
import assert from 'node:assert/strict';
import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {createArcadeTourSimulation,createArcadeTourPlayback} from '../plate/card-tour-playback.js';

test('both local tour bots autonomously reach both original paired saves',async()=>{
  const sim=await createArcadeTourSimulation('fresh');
  for(const [target,turn,revision] of [['original-28',218,1],['continued-32',290,3]]){
    const archived=await createArcadeTourSimulation(target);
    while(sim.save().elapsed<turn)await sim.step();
    const actual=sim.save(),expected=archived.save();
    assert.equal(sim.read().cardRevision,revision);
    assert.equal(canonicalJson(actual.card),canonicalJson(expected.card));
    assert.deepEqual(actual.platform,expected.platform);
    assert.deepEqual(actual.entities,expected.entities);
  }
  let moving=sim.read();
  while(moving.entities[1].game==='backup-strats' && sim.save().elapsed<500)moving=await sim.step();
  assert.equal(moving.entities[1].game,'platformer');
  assert.equal(moving.entities[1].status,'moving');
  const saved=sim.save(),restored=await createArcadeTourSimulation('fresh',saved);
  for(let i=0;i<22;i++){await sim.step();await restored.step();}
  assert.deepEqual(sim.save(),restored.save());
});

test('the optional tour parks and restores its own storage without taking a World seat',async()=>{
  let timer;
  const entries=new Map([['max.named-world.example','unchanged']]);
  const env={localStorage:{getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)},
    setTimeout:fn=>(timer=fn,1),clearTimeout:()=>{timer=null;},fetch(){throw Error('unexpected network');}};
  const player=createArcadeTourPlayback(()=>{},env);
  assert.equal(player.hasSave(),false);await player.start('original-28');
  const first=player.read();assert.equal(first.platformerTick,28);
  await timer();player.pause();assert.equal(player.read().status,'paused');assert.equal(timer,null);
  const parked=player.read();player.close();assert.equal(player.read(),null);assert.equal(player.hasSave(),true);
  const resumed=await player.start('resume');assert.deepEqual(resumed,{...parked,status:'playing'});
  assert.equal(entries.get('max.named-world.example'),'unchanged');assert.deepEqual([...entries.keys()].sort(),[
    'max.local-demo.card-courtyard-tour.v1','max.named-world.example']);
  player.close();
});
