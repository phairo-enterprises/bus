import test from 'node:test';
import assert from 'node:assert/strict';
import {createHousingDemo} from '../plate/housing-demo.js';
import {createPlateGame} from '../plate/plate-runtime.js';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function devices(){
  const data=new Map(),tabs=new Set(),active=new Map(),pending=new Map();
  function dequeue(key){
    if(active.has(key) || !pending.get(key)?.length)return;
    const run=pending.get(key).shift();active.set(key,true);
    Promise.resolve().then(()=>run.callback({name:key})).then(run.resolve,run.reject)
      .finally(()=>{active.delete(key);dequeue(key);});
  }
  const locks={request(key,options,callback){
    if(typeof options==='function'){callback=options;options={};}
    if(options.ifAvailable && active.has(key))return Promise.resolve(callback(null));
    return new Promise((resolve,reject)=>{
      if(!pending.has(key))pending.set(key,[]);
      pending.get(key).push({callback,resolve,reject});dequeue(key);
    });
  }};
  function tab(){
    const events=new EventTarget();
    function change(key,value){
      if(value===null)data.delete(key);else data.set(key,value);
      for(const t of tabs)if(t!==events){
        const e=new Event('storage');e.key=key;t.dispatchEvent(e);
      }
    }
    tabs.add(events);
    return {navigator:{locks},addEventListener:events.addEventListener.bind(events),
      removeEventListener:events.removeEventListener.bind(events),localStorage:{
        key:i=>Array.from(data.keys())[i],get length(){return data.size;},getItem:k=>data.get(k)??null,
        setItem:(k,v)=>change(k,v),removeItem:k=>change(k,null)
      }};
  }
  return {data,tab};
}
function court(){
  const game=createPlateGame(null);return game.start({mode:'play'}).map;
}
function run(d,ticks){for(let i=0;i<ticks;i+=120)d.advance(Math.min(120,ticks-i));}

test('founder residents carry furniture, keep titles and whole-plate commitments across restart',async()=>{
  const storage=devices(),first=createHousingDemo(storage.tab()),map=court();
  first.attach(map);await tick();
  assert.equal(first.view().homes.length,4);assert.equal(first.view().furniture.length,0);
  assert.ok(first.claimHome('local-player'));
  assert.ok(first.subscribe('local-player','Restore the old gardens'));
  first.advance(1);
  assert.ok(first.view().economy.accounts.filter(a=>a.id!=='local-player').every(a=>a.license===1));
  first.advance(45);
  const partial=first.view();
  assert.equal(partial.furniture.length,4);
  assert.ok(partial.furniture.some(i=>i.delivery?.plateMoved && !i.delivery.furnitureMoved));
  assert.ok(map.space.housingPlates.some(p=>p.furnitureId));
  first.destroy();
  const second=createHousingDemo(storage.tab());second.attach(court());await tick();
  assert.deepEqual(second.view(),partial);
  run(second,5100);
  const resumed=second.view();
  assert.equal(resumed.economy.edition,2);assert.ok(resumed.deliveries>=20);
  assert.ok(resumed.furniture.some(i=>i.secondhand && i.sales>1));
  assert.ok(resumed.residents.every(r=>r.deliveries>=5));
  assert.equal(resumed.homes.find(h=>h.ownerId==='local-player').subscriptionId,'Restore the old gardens');
  assert.ok(resumed.furniture.some(i=>i.edition===2));
  second.destroy();
});

test('one writer advances the household, admission in another tab freezes it until logout',async()=>{
  const storage=devices(),a=createHousingDemo(storage.tab()),b=createHousingDemo(storage.tab());
  a.attach(court());b.attach(court());await tick();
  assert.equal(a.canAdvance,true);assert.equal(b.canAdvance,false);
  a.advance(65);b.advance(65);
  assert.equal(a.view().clock,65);
  b.setOnline(true);assert.ok(a.frozen);assert.ok(b.frozen);
  const before=a.view();
  a.advance(120);b.advance(120);
  assert.deepEqual(a.view(),before);
  assert.throws(()=>a.transact(e=>e.issue()));
  b.setOnline(false);await tick();a.advance(5);
  assert.equal(a.view().clock,70);
  a.destroy();await tick();
  assert.equal(b.canAdvance,true);assert.equal(b.view().clock,70);
  b.advance(1);assert.equal(b.view().clock,71);b.destroy();
});

test('an inconsistent saved household remains intact and cannot interrupt the world loop',()=>{
  const browser={localStorage:{getItem:()=>JSON.stringify({version:1,clock:1,offer:0,issuedAt:0,
    economy:{version:1},homes:[],residents:[{id:'sandbox-B0001',ordinal:0,deliveries:0,homeId:'missing',
    body:{x:0,y:0,z:0}}]}),setItem(){assert.fail('invalid data was overwritten');}}};
  const d=createHousingDemo(browser);d.attach(court());assert.equal(d.canAdvance,false);
  assert.doesNotThrow(()=>d.advance(1));d.destroy();
});

test('denied device storage keeps local households moving and detaching preserves their floor heights',()=>{
  const d=createHousingDemo({localStorage:{getItem(){throw Error('storage denied');}}}),map=court();
  d.attach(map);d.advance(80);const positions=d.view().furniture;
  assert.equal(d.view().persistent,false);assert.ok(d.canAdvance);
  assert.ok(positions.every(i=>i.y!==0 && i.plateY!==0));
  d.setOnline(true);d.detach();assert.equal(map.space.housingPlates,undefined);
  assert.deepEqual(d.view().furniture,positions);d.destroy();
});

test('the same housing lease owns a rehearsal across admission, handoff and pause',async t=>{
  const {createWorldSandbox}=await import('../plate/world-sandbox.js');
  const {createWorldPlay}=await import('../plate/world-play.js');
  const {rehearsalDraft,rehearsalPoint}=await import('../plate/rehearsal-actor.js');
  const storage=devices();
  function tab(){
    const browser={...storage.tab(),setTimeout,clearTimeout};
    const sandbox=createWorldSandbox(browser),game=createPlateGame(null,{stepSandbox:sandbox.step});
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,assert.fail,browser,sandbox);
    const close=()=>{sandbox.housing.destroy();game.destroy();};
    t.after(close);
    return {game,sandbox,close,r:world.rehearsals};
  }
  const a=tab(),b=tab();await tick();
  const state=a.game.getState(),draft=rehearsalDraft(state,'gravy');
  draft.name='Handoff';draft.route.push(rehearsalPoint(state.map,590,116));
  const row=a.r.save(draft);a.r.start(row);
  a.game.step(63);b.game.step(75);
  assert.throws(()=>b.r.start(row),/writer/);
  assert.equal(b.r.sample(b.game.getState()),null);
  b.sandbox.setOnline(true);
  const key='max.rehearsal.body.v1',parked=storage.data.get(key);
  assert.equal(JSON.parse(parked).checkpoint.ticks,63);
  a.game.step(53);b.game.step(12);
  assert.equal(storage.data.get(key),parked);
  assert.equal(a.r.sample(a.game.getState()),null);
  b.sandbox.setOnline(false);await tick();
  a.game.step(7);
  const before=a.r.status();
  assert.equal(before.ticks,70);
  a.close();await tick();
  assert.deepEqual(b.r.status(),before);
  b.game.step(3);
  assert.equal(b.r.status().ticks,73);
  b.r.pause(row,true);
  b.close();await tick();
  const c=tab();await tick();
  c.game.step(80);
  assert.equal(c.r.status().ticks,73);
  assert.equal(c.r.status().paused,true);
  c.r.pause(row,false);c.game.step(5);
  assert.equal(c.r.status().ticks,78);
});
