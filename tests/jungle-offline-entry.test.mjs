import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {MAP_CATALOG,MAP_CHUNKS} from '../plate/map-catalog.js';
import {assetCache,cacheAddress,readMapResource} from '../plate/map-storage.js';

const second=MAP_CATALOG.find(course=>course.id==='rat-002');
const ref=MAP_CHUNKS[second.chunk];
const bytes=readFileSync(new URL('..'+ref.url,import.meta.url));
const realFetch=fetch;
globalThis.location=new URL('https://example.test');
function mount(t,loadMap){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,maps:MAP_CATALOG,loadMap});
  const messages=[];
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,notice=>messages.push(notice));
  game.start({mode:'play'});
  game.setRatRaceActive(true);
  return {game,world,messages};
}

test('a first offline spectator visit uses the verified title cache, and only that visit has no clock',async t=>{
  const manifest=JSON.parse(readFileSync(new URL('../map-stream-manifest.json',import.meta.url)));
  assert.equal(ref.startup,true);
  assert.deepEqual(MAP_CHUNKS.filter(c=>c.startup),[ref]);
  assert.ok(manifest.startup.includes(ref.url));
  const stored=new Map();
  const cache={match:async key=>stored.get(key)?.clone(),put:async(key,r)=>stored.set(key,r),
    delete:async key=>stored.delete(key)};
  const original=Object.getOwnPropertyDescriptor(globalThis,'caches');
  Object.defineProperty(globalThis,'caches',{value:{open:async name=>{
    assert.equal(name,assetCache);
    return cache;
  }},configurable:true});
  t.after(()=>original?Object.defineProperty(globalThis,'caches',original):delete globalThis.caches);
  const requests=t.mock.method(globalThis,'fetch',async(url,options)=>{
    assert.equal(url.pathname,ref.url);
    assert.equal(options.integrity,ref.integrity);
    return realFetch('data:application/json;base64,'+bytes.toString('base64'),options);
  });
  await readMapResource(ref.url,manifest.files[ref.url]);
  assert.equal(requests.mock.callCount(),1);
  assert.equal(stored.size,1);
  assert.equal(stored.get(cacheAddress(ref.integrity)).status,200);
  requests.mock.mockImplementation(()=>{throw new TypeError('offline');});
  const {loadCourse}=await import('../plate/map-stream.js?peaks-offline');
  const {game,world,messages}=mount(t,loadCourse);
  const origin=game.getState().actor;
  await world.jungle.prepare('spectator');
  assert.equal(world.jungle.request('spectator').remaining,3600);
  game.step(3599);
  assert.equal(game.mapId,'backup-strats');
  assert.equal(messages.filter(m=>m==='Level Two · Spectator').length,0);
  game.step();
  assert.equal(game.mapId,'rat-002');
  const {x,y,z,grounded}=game.getState().actor;
  assert.deepEqual([x,y,z,grounded],[49,454,0,true]);
  assert.equal(world.jungle.ticket.phase,'admitted');
  assert.equal(world.jungle.status.globs,1);
  assert.equal(world.jungle.status.claims,0);
  assert.equal(messages.filter(m=>m==='Level Two · Spectator').length,1);
  game.step(90);
  assert.equal(game.getState().race,null);
  assert.ok(game.enterMap('backup-strats'));
  const returned=game.getState().actor;
  for(const axis of ['x','y','z'])assert.equal(returned[axis],origin[axis]);
  assert.ok(game.enterMap('rat-002'));
  game.step(8);
  assert.equal(game.getState().race.elapsedTicks,8);
  assert.equal(world.jungle.watching,false);
  assert.equal(requests.mock.callCount(),1);
});

test('a missing Peaks chunk cannot report arrival or spend a second ticket',async t=>{
  let ready=false,attempts=0;
  const {game,world,messages}=mount(t,async metadata=>{
    attempts++;
    if(!ready)throw Error('No local copy');
    return JSON.parse(bytes).find(map=>map.id===metadata.id);
  });
  await assert.rejects(world.jungle.prepare('spectator'),/No local copy/);
  assert.equal(world.jungle.status.issued,0);
  assert.equal(world.jungle.request('spectator').id,1);
  game.step(3600);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(game.mapId,'backup-strats');
  assert.equal(world.jungle.ticket.phase,'reserved');
  assert.equal(messages.includes('Level Two · Spectator'),false);
  game.step(60);
  assert.equal(attempts,2);
  ready=true;
  await world.jungle.prepare('spectator');
  game.step();
  assert.equal(game.mapId,'rat-002');
  assert.equal(world.jungle.ticket.phase,'admitted');
  assert.equal(world.jungle.ticket.id,1);
  assert.equal(world.jungle.status.issued,1);
  assert.equal(messages.filter(m=>m==='Level Two · Spectator').length,1);
});
