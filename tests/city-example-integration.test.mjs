import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory} from 'fake-indexeddb';
import {createCityAttention} from '../plate/city-attention.js';
import {authoredCityExamples,readCityExamples} from '../plate/gauge-city-roster.js';
import {newsroomForecast} from '../plate/newsroom-forecast.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {createTextNavigation} from '../plate/text-navigation.js';
import {createWorldPlay} from '../plate/world-play.js';
import {cityAttentionCommand} from '../spacetimedb/src/city-attention.mjs';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';

function openWorld(t,indexedDB,authority={}) {
  const browser=Object.assign(new EventTarget(),{indexedDB,crypto:globalThis.crypto,setTimeout,clearTimeout,
    setInterval,clearInterval});
  const game=createPlateGame(null);
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  const ledger=createCityAttention({browser,...authority});
  const navigation=createTextNavigation({game,world,maps:PLATE_MAPS,districtCourses:[],devices:PLATE_DEVICES,
    isOpen:()=>true,guestScene:()=>null,enterMap:game.enterMap,selectDevice:game.selectDevice});
  t.after(()=>{ledger.close();game.destroy();});
  const receipts=[],writes=[];
  browser.addEventListener('max-city-example-play',({detail})=>{
    receipts.push(detail);
    writes.push(ledger.visit(detail.id,detail.destination,detail.receiptId));
  });
  async function refresh(outsideEdition) {
    const rows=await readCityExamples({outsideEdition,readAttention:ids=>ledger.read(ids)});
    world.setCityExamples(rows,world.plateScope);
    return rows;
  }
  return {game,world,ledger,navigation,receipts,writes,refresh};
}

test('news, a participant and a later edition rotate stable works through the map without inventing playable anime',async t=>{
  const {game,world,ledger,navigation,receipts,refresh}=openWorld(t,new IDBFactory());
  await refresh(outsideNewsEdition({asOf:'2025-05-15'}));
  assert.equal(world.exampleCandidates.find(p=>p.exampleId==='jojo').exampleActive,false);
  assert.equal(world.places.some(p=>p.exampleId==='gears'),true);
  const issue=outsideNewsEdition(),rows=await refresh(issue);
  const jojo=rows.find(row=>row.id==='jojo');
  assert.equal(jojo.platePoints,issue.byWork.jojo.points);
  const map=()=>newsroomForecast(game.getState().map,{places:world.places}).places;
  assert(map().some(p=>p.exampleId==='gears')&&map().some(p=>p.exampleId==='jojo'));
  assert.equal(await world.playCityExample('jojo',null),false);
  assert.equal(await world.playCityExample('jojo','museum-halo'),false);
  const id='example/jojo';
  assert(navigation.read().destinations.some(p=>p.id==='place:'+id));
  assert(!navigation.read().destinations.some(p=>p.id==='play:'+id));
  await navigation.travel('place:'+id);
  const city=world.places.find(p=>p.exampleId==='jojo');
  assert.equal(game.getState().actor.x,city.arrival.x);
  assert.equal(receipts.length,0);
  await ledger.subscribe('jojo',true);await ledger.subscribe('jojo',true);
  const promoted=(await refresh(issue)).find(row=>row.id==='jojo');
  assert.equal(promoted.residentSubscribers,jojo.residentSubscribers);
  assert.equal(promoted.participantSubscribers,1);assert.equal(promoted.usage,0);
  assert.equal(promoted.platePoints,jojo.platePoints+1);
});

test('a successful excerpt entry and its subscription follow the compilation through rotation and reopen',async t=>{
  const db=new IDBFactory();
  const first=openWorld(t,db);
  const initial=await first.refresh();
  const work=initial.at(-1);
  const destination=work.visits[0].id;
  const alias='example/'+encodeURIComponent(work.id);
  const previousDock=first.world.places.find(p=>p.exampleId===work.id).id;
  assert.equal(first.world.setCityExamples([...initial].reverse(),{}),false);
  assert.equal(first.world.go({id:alias}),true);
  assert.equal(first.receipts.length,0);
  assert.equal(await first.world.playCityExample(work.id,'missing-destination'),false);
  assert.equal(await first.world.playCityExample('missing-compilation',destination),false);
  assert.equal(first.receipts.length,0);

  await first.ledger.subscribe(work.id,true);
  assert.equal(await first.world.playCityExample(work.id,destination),true);
  assert.equal(first.receipts.length,1);
  const [receipt]=first.receipts;
  assert.deepEqual([receipt.id,receipt.destination],[work.id,destination]);
  await Promise.all(first.writes);
  await first.ledger.visit(work.id,destination,receipt.receiptId);
  await first.ledger.subscribe(work.id,true);
  const [leader]=await first.refresh();
  assert.deepEqual([leader.id,leader.subscribers,leader.usage,leader.subscribed],[work.id,1,1,true]);
  const featured=first.world.places.find(p=>p.exampleId===work.id);
  assert.notEqual(featured.id,previousDock);
  assert.equal(featured.exampleRouteId,alias);
  assert.equal(first.world.go({id:alias}),true);
  assert.equal(first.game.getState().actor.x,featured.arrival.x);

  const reopened=openWorld(t,db);
  const [restored]=await reopened.refresh();
  assert.deepEqual([restored.id,restored.subscribers,restored.usage,restored.subscribed],[work.id,1,1,true]);
  assert.equal(reopened.receipts.length,0);
  await reopened.ledger.subscribe(work.id,false);
  const read=(await reopened.ledger.read([work.id])).get(work.id);
  assert.deepEqual([read.subscribers,read.usage,read.subscribed],[0,1,false]);
});

test('text travel, text play and newsroom pins follow stable compilations while independently named links retain their support',async t=>{
  const {world,game,navigation,receipts,writes}=openWorld(t,new IDBFactory());
  const rows=authoredCityExamples();
  const row=rows[0];
  const alias='example/'+encodeURIComponent(row.id);
  const link=world.addPlace('Cartographer club','https://example.org/cartographer');
  world.supportPlace(link);
  const support=world.placeSupport(link);
  for (const list of [rows,[...rows].reverse()]) {
    world.setCityExamples(list,world.plateScope);
    const place=world.places.find(p=>p.exampleId===row.id);
    const pin=newsroomForecast(game.getState().map,{places:world.places}).places.find(p=>p.exampleId===row.id);
    assert.deepEqual([pin.name,pin.x,pin.z],[row.title,place.x,place.z]);
    const options=navigation.read().destinations;
    assert.equal(options.filter(opt=>opt.id==='place:'+alias).length,1);
    assert.equal(options.filter(opt=>opt.id==='play:'+alias).length,1);
    const before=receipts.length;
    await navigation.travel('place:'+alias);
    assert.equal(receipts.length,before);
    assert.equal(game.getState().actor.x,place.arrival.x);
    await navigation.travel('play:'+alias);
    assert.equal(receipts.length,before+1);
    assert.deepEqual([receipts.at(-1).id,receipts.at(-1).destination],[row.id,row.destination]);
    const linked=world.places.find(entry=>entry.id===link);
    assert.equal(linked.name,'Cartographer club');
    assert.equal(linked.exampleId,undefined);
    assert.equal(world.placeSupport(link),support);
  }
  assert.notEqual(receipts[0].receiptId,receipts[1].receiptId);
  await Promise.all(writes);
});

test('confirmed inactive compilations leave the map, retain their archive and regain a physical entrance through a subscription or completed play',async t=>{
  const {world,game,ledger,refresh,receipts,writes}=openWorld(t,new IDBFactory());
  const [leader,subscribeAgain,playAgain]=await refresh();
  await ledger.subscribe(leader.id,true);
  await refresh();
  const pinned=()=>newsroomForecast(game.getState().map,{places:world.places}).places.filter(p=>p.exampleId);
  assert.deepEqual(pinned().map(p=>p.exampleId),[leader.id]);
  const archived=await world.cityArchive.list();
  for (const row of [subscribeAgain,playAgain]) {
    const candidate=world.exampleCandidates.find(p=>p.exampleId===row.id);
    assert.equal(candidate.exampleActive,false);
    assert.equal(candidate.arrival,undefined);
    assert.equal(world.go({id:candidate.exampleRouteId}),false);
    const entry=archived.find(p=>p.id===row.id);
    assert.ok(entry);
    const record=await world.cityArchive.get(entry.sha256);
    assert.equal(record.payload.id,row.id);
    assert.ok(record.payload.visits.some(v=>v.id===row.destination && v.available));
  }
  assert.equal(receipts.length,0);
  await ledger.subscribe(subscribeAgain.id,true);
  await refresh();
  assert.equal(world.exampleCandidates.find(p=>p.exampleId===subscribeAgain.id).exampleActive,true);
  assert.equal(world.exampleCandidates.find(p=>p.exampleId===playAgain.id).exampleActive,false);
  assert.equal(await world.playCityExample(playAgain.id,playAgain.destination),true);
  await Promise.all(writes);
  await refresh();
  assert.deepEqual(new Set(pinned().map(p=>p.exampleId)),new Set([leader.id,subscribeAgain.id,playAgain.id]));
  assert.equal(receipts.length,1);
});

test('two participants share host totals while a lost entry acknowledgement and a device-only subscription keep their own scope',async t=>{
  function table() {
    const values=new Map();
    const put=row=>{values.set(row.id,row);return row;};
    return {insert:put,id:{find:id=>values.get(id),update:put,delete:id=>values.delete(id)}};
  }
  const db={cityAttention:table(),citySubscriber:table(),axiomRequest:table()};
  const hostScope={},deviceDB=new IDBFactory();
  let active=null,drop=true;
  function authority(owner) {
    return {getScope:()=>active,
      callShared:async packet=>{
        const response=cityAttentionCommand(db,owner,packet);
        if(owner==='first'&&packet.type==='cityVisit'&&drop){drop=false;throw Error('Acknowledgement lost');}
        return response;
      }};
  }
  const session=openWorld(t,deviceDB,authority('first'));
  const first=session.ledger;
  const second=createCityAttention({browser:{crypto:globalThis.crypto},...authority('second')});
  t.after(()=>second.close());
  await first.subscribe('halo',true);
  active=hostScope;
  const games=authoredCityExamples();
  session.world.setCityExamples(games,session.world.plateScope);
  assert.equal(await session.world.playCityExample('hollow-soul','native-dock-crosswell'),true);
  await Promise.all(session.writes);
  const play=session.receipts[0];
  await Promise.all([first.subscribe(play.id,true),second.subscribe(play.id,true)]);
  const rows=await readCityExamples({readAttention:ids=>second.read(ids)});
  assert.deepEqual([rows[0].id,rows[0].usage,rows[0].subscribers],[play.id,1,2]);
  await assert.rejects(second.visit(play.id,'museum-halo',globalThis.crypto.randomUUID()),/known compilation|published excerpt/);
  await second.subscribe(play.id,false);
  assert.equal((await first.read([play.id])).get(play.id).subscribed,true);
  const other=(await second.read([play.id])).get(play.id);
  assert.deepEqual([other.usage,other.subscribers,other.subscribed],[1,1,false]);
  active=null;
  const local=await first.read(['halo',play.id]);
  assert.deepEqual([local.get('halo').subscribers,local.get(play.id).usage,local.get(play.id).subscribers],[1,0,0]);
});
