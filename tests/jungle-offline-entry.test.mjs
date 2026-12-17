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

for(const kind of ['advance','spectator'])test('late Peaks bytes during pause keep the '+kind+' ticket on the original frame',async t=>{
  const key='max.local-demo.jungle.v1';
  const files=new Map();
  const storage={getItem:k=>files.get(k)??null,setItem:(k,v)=>files.set(k,v)};
  let deliver;
  const loaded=new Promise(resolve=>{deliver=resolve;});
  const {game,world,messages}=mount(t,()=>loaded);
  if(kind==='advance'){
    const player='Local player';
    const ticket={id:1,source:game.courtyardMap.sharedJungle.raceRecordId,kind:'race',phase:'finished',
      destination:'rat-001',number:1,owner:player,defender:null,absent:false,remaining:0,
      place:1,ticks:18067,full:true,coins:75,extra:0};
    files.set(key,JSON.stringify({version:1,schedule:{version:1,globs:75,claims:1,banked:0,issued:1,
      holder:player,winner:player,away:false,residents:[player],ticket}}));
  }
  world.openJungleDevice(storage);
  const j=world.jungle,entry=j.request(kind);
  assert.ok(entry);
  game.step(entry.remaining);
  assert.ok(game.getState().courseLoading);
  assert.equal(j.ticket.remaining,1);
  assert.equal(world.beginDemo,undefined);
  game.setPaused(true);
  assert.ok(j.persist());
  const paused=game.getState();
  const checkpoint=files.get(key);
  assert.equal(JSON.parse(checkpoint).schedule.ticket.remaining,1);
  deliver(JSON.parse(bytes).find(map=>map.id===second.id));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(game.getState().courseLoading,false);
  assert.equal(game.mapId,'backup-strats');
  assert.equal(j.ticket.phase,'reserved');
  assert.equal(j.ticket.remaining,1);
  assert.equal(j.status.banked,0);
  assert.equal(files.get(key),checkpoint);
  assert.ok(j.persist());
  game.step(20);
  assert.equal(game.getState().tick,paused.tick);
  assert.deepEqual(game.getState().actor,paused.actor);
  assert.equal(files.get(key),checkpoint);
  // Completing the map and roster reads cannot spend the final tick of a paused reservation.
  await j.prepare(kind);
  assert.equal(j.ticket.remaining,1);
  assert.equal(files.get(key),checkpoint);
  game.setPaused(false);
  game.step();
  assert.equal(game.mapId,'rat-002');
  assert.equal(j.ticket.id,entry.id);
  assert.equal(j.ticket.phase,'admitted');
  assert.equal(j.status.banked,kind==='advance'?75:0);
  assert.equal(j.watching,kind==='spectator');
  assert.equal(messages.filter(m=>m.startsWith('Level Two ·')).length,1);
  assert.deepEqual(JSON.parse(files.get(key)),{version:1,schedule:j.status});
  const next=mount(t,()=>loaded);
  next.world.openJungleDevice(storage);
  assert.equal(next.world.jungle.pendingResume,false);
  assert.deepEqual(next.world.jungle.status,j.status);
});
