import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createPieceLibrary,createWorkshop,composeWorkshop} from '../plate/plate-workshop.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createLocalAxiom} from '../plate/axiom-local.js';
import {readCityExamples} from '../plate/gauge-city-roster.js';
import {reviewableWorkshopGames} from '../plate/workshop-city-games.js';
import {createCityAttention} from '../plate/city-attention.js';

test('a practice builder can qualify and enter the actual mounted floor while public candidates stay isolated',async t=>{
  const storage=new Map(),library=createPieceLibrary([],null);
  const workshop=createWorkshop({library,storage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
  const id='named-canyon';
  workshop.newPlate('Canyon Relay',id);
  const game=createPlateGame(null,{composeWorldLayout:base=>composeWorkshop(base,workshop.projected(),library,[],'practice')});
  const browser=Object.assign(new EventTarget(),{crypto,indexedDB:new IDBFactory(),setTimeout,clearTimeout,setInterval,clearInterval});
  const world=createWorldPlay(game,()=>null,()=>{},browser),call=createLocalAxiom(browser);
  const attention=createCityAttention({browser}),receipts=[];
  browser.addEventListener('max-city-example-play',event=>{
    const {id,destination,receiptId}=event.detail;receipts.push(attention.visit(id,destination,receiptId));
  });
  t.after(()=>{game.destroy();call.close();attention.close();});
  game.start({mode:'play'});
  const candidates=scope=>reviewableWorkshopGames(game.getState().map,workshop.documents,scope);
  assert.deepEqual(candidates('device'),[],'An empty document is not a city candidate');
  workshop.place(library.entries.find(p=>p.id==='shape/box'),{x:200,y:9,z:630,turn:0});
  game.refreshWorldLayout();
  assert.deepEqual(candidates('device'),[{id,title:'Canyon Relay',destination:'workshop/named-canyon',sourceScope:'device'}]);
  assert.deepEqual(candidates('shared'),[],'A personal draft never enters the host roster');
  const roster=()=>readCityExamples({call,getScope:()=>world.plateScope,communityGames:candidates('device'),readAttention:ids=>attention.read(ids)});
  assert(!(await roster()).some(row=>row.id===id),'Creating a map alone does not qualify it');
  const send=(type,fields)=>call({type,id:crypto.randomUUID(),...fields});
  await send('view',{targetId:'sample-replayability'});
  await send('subscribe',{targetId:'sample-replayability'});
  await send('review',{categoryId:'sample-replayability',subject:'museum:game/'+id,title:'Canyon return',
    description:'Reached the landing on a second pass.',timely:3,timeless:null,
    source:{outlet:'Device log',reference:'canyon-return-run'}});
  const rows=await roster(),selected=rows.find(row=>row.id===id);
  assert.equal(selected.title,'Canyon Relay');assert.equal(selected.scope,'device');
  assert(world.setCityExamples(rows,world.plateScope));
  assert(world.go({id:world.places.find(p=>p.exampleId===id).exampleRouteId}));
  await attention.subscribe('halo',true);
  world.setCityExamples(await roster(),world.plateScope);
  const candidate=()=>world.exampleCandidates.find(place=>place.exampleId===id);
  assert.equal(candidate().exampleActive,false);assert(!world.places.some(place=>place.exampleId===id));
  await attention.subscribe(id,true);
  world.setCityExamples(await roster(),world.plateScope);
  assert.equal(candidate().exampleActive,true);
  await attention.subscribe(id,false);
  world.setCityExamples(await roster(),world.plateScope);
  assert.equal(candidate().exampleActive,false);
  assert(world.playCityExample(id,selected.destination));
  await Promise.all(receipts);
  assert.equal((await attention.read([id])).get(id).usage,1);
  world.setCityExamples(await roster(),world.plateScope);
  assert.equal(candidate().exampleActive,true,'Playing a dormant compilation restores its entrance');
  const map=game.getState().map,slab=map.space.plates.find(p=>p.workshop===id),actor=game.getState().actor;
  assert(actor.x>=slab.minX && actor.x<=slab.maxX && actor.z>=slab.minZ && actor.z<=slab.maxZ,
    'The player reaches the selected build, not the display berth');
  workshop.rename('Canyon Relay II');game.refreshWorldLayout();
  assert.equal(candidates('device')[0].id,id);assert.equal(candidates('device')[0].title,'Canyon Relay II');
});
