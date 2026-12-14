import {startRunner} from './recorded-runner.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {MAP_CATALOG,MAP_CHUNKS} from '../plate/map-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const realFetch=globalThis.fetch.bind(globalThis);
globalThis.location=new URL('https://example.test');
const course=id=>MAP_CATALOG.find(m=>m.id===id);
const cliff=course('rat-001'),peaks=course('rat-002');
const reference=MAP_CHUNKS[cliff.chunk];
const body=ref=>readFileSync(new URL('..'+ref.url,import.meta.url));
const answer=(bytes,options)=>realFetch('data:application/json;base64,'+Buffer.from(bytes).toString('base64'),options);

function mount(loadMap) {
  let complete;
  const exits=[];
  const game=createPlateGame(null,{maps:MAP_CATALOG,loadMap,canPrefetchCourse:()=>false,
    onExit:(...a)=>exits.push(a),onChange(s){
      if(!s.courseLoading && complete){const resolve=complete;complete=null;resolve(s);}
    }});
  const settled=()=>game.getState().courseLoading ? new Promise(resolve=>{complete=resolve;}) : Promise.resolve(game.getState());
  return {game,exits,settled};
}

// Recorded from the ordinary jump line in shared-jungle.test.mjs. No placement,
// pickup injection, gate mutation or time adjustment during a run.
function crossCliff(game){
  for(const [approach,jump] of [[36,19],[40,24],[39,19],[39,19],[40,24],[40,18],[40,19],[39,24],[40,18]]){
    game.press('right');game.step(approach);
    game.press('jump');game.step();game.press('jump',false);game.step(jump);
    game.press('right',false);game.step(150);
  }
  game.press('right');game.step(26);game.press('right',false);
}

test('Jungle Cliffside can reach Peaks from the downloaded chunk when storage and the connection are unavailable',async t=>{
  const {loadCourse}=await import('../plate/map-stream.js?race-transition');
  assert.equal(cliff.chunk,peaks.chunk);
  let connected=true;
  const requests=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url.pathname,reference.url);
    if(!connected)throw new TypeError('offline after entry');
    connected=false;
    return answer(body(reference),options);
  });
  const {game,exits,settled}=mount(loadCourse);
  startRunner(game,cliff.id);
  assert.equal((await settled()).mapId,cliff.id);
  crossCliff(game);
  const finish=game.getState();
  assert.equal(finish.race.coins,75);
  assert.equal(finish.race.gateIndex,3);
  assert.equal(finish.courseLoading,true);
  game.step(100);
  assert.equal(game.getState().tick,finish.tick);
  const arrival=await settled();
  assert.equal(arrival.mapId,peaks.id,arrival.notice);
  assert.equal(arrival.race.elapsedTicks,0);
  assert.deepEqual(exits,[[cliff.id,{ticks:1922,bestTicks:1922,gateCount:3,ranked:true}]]);
  assert.equal(requests.mock.callCount(),1);
  game.enterMap(cliff.id);
  assert.equal((await settled()).race.bestTicks,1922);
  game.destroy();
});

test('a changed course digest replaces the last chunk, with isolated results and no retained failures',async t=>{
  const {loadCourse}=await import('../plate/map-stream.js?race-revision');
  const edited=JSON.parse(body(reference));
  const next=edited.find(m=>m.id===peaks.id);
  next.name+=' updated';
  const revised=JSON.stringify(edited);
  const integrity='sha256-'+createHash('sha256').update(revised).digest('base64');
  let recovered=false;
  const requests=t.mock.method(globalThis,'fetch',async(url,options)=>
    answer(recovered ? revised : body(reference),options));
  const original=await loadCourse(peaks);
  original.spawn[0]=-999;
  const cached=await loadCourse(peaks);
  assert.deepEqual(cached.spawn,next.spawn);
  assert.equal(requests.mock.callCount(),1);
  MAP_CHUNKS[cliff.chunk]={...reference,integrity,bytes:Buffer.byteLength(revised)};
  t.after(()=>{MAP_CHUNKS[cliff.chunk]=reference;});
  await assert.rejects(loadCourse(peaks),TypeError);
  recovered=true;
  assert.equal((await loadCourse(peaks)).name,next.name);
  assert.equal(requests.mock.callCount(),4);
});

test('a late abandoned course cannot displace the newer playable chunk',async t=>{
  const {loadCourse}=await import('../plate/map-stream.js?race-superseded');
  const other=course('rat-017');
  const {promise,resolve}=Promise.withResolvers();
  const started=Promise.withResolvers();
  const requests=t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.pathname!==reference.url){
      started.resolve();await promise;
      return answer(body(MAP_CHUNKS[other.chunk]),options);
    }
    return answer(body(reference),options);
  });
  let abandoned;
  const {game,settled}=mount(m=>m.id===other.id ? (abandoned=loadCourse(m)) : loadCourse(m));
  game.start({mode:'play',mapId:other.id});
  await started.promise;
  game.enterMap(cliff.id);
  assert.equal((await settled()).mapId,cliff.id);
  resolve();await abandoned;await new Promise(done=>setImmediate(done));
  assert.equal(game.mapId,cliff.id);
  await loadCourse(peaks);
  assert.equal(requests.mock.callCount(),2);
  game.destroy();
});
