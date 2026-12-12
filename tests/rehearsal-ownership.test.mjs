import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {rehearsalDraft,rehearsalPoint,rehearsalRun} from '../plate/rehearsal-actor.js';

const bodyKey='max.rehearsal.body.v1',turn=()=>new Promise(resolve=>setImmediate(resolve));

// Two isolated tabs use the real housing, sandbox and world-play owners.
// Each lock serializes its requests. Only one tab requests shared admission.
function device(t){
  const data=new Map([['max.sandbox.v1.seed','318']]),tails=new Map(),tabs=new Set();
  const locks={request(name,options,run){
    if(typeof options==='function'){run=options;options={};}
    if(options.ifAvailable&&tails.has(name))return Promise.resolve(run(null));
    const task=(tails.get(name)??Promise.resolve()).then(()=>run({name}));
    tails.set(name,task);
    return task.finally(()=>{if(tails.get(name)===task)tails.delete(name);});
  }};
  function tab({admission=false,readTerrainTile,fallback=false}={}){
    const browser=new EventTarget(),timers=new Set(),notes=[];
    const doc=Object.assign(new EventTarget(),{visibilityState:'visible',cookie:''});
    tabs.add(browser);
    function change(key,value){
      if(value===null)data.delete(key);else data.set(key,value);
      for(const other of tabs)if(other!==browser)other.dispatchEvent(Object.assign(new Event('storage'),{key}));
    }
    const storage={get length(){return data.size;},key:n=>[...data.keys()][n],getItem:k=>data.get(k)??null,
      setItem:change,removeItem:k=>change(k,null)};
    Object.assign(browser,{navigator:fallback?{}:{locks},localStorage:storage,document:doc,
      setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);}});
    if(admission){
      data.set('max.world.shared-host.v1','{"server":"https://fixture.invalid","database":"isolated-world"}');
      // Hand the normal seat its first admission and sync locally. No host.
      Object.assign(browser,{crypto:globalThis.crypto,performance,location:new URL('https://fixture.invalid/'),
        async fetch(url,request){
          const method=new URL(url).pathname.split('/').pop();
          if(method==='identity')return Response.json({identity:'fixture',token:'fixture'});
          const args=JSON.parse(request.body),reply=value=>Response.json(JSON.stringify(value));
          const frame=actor=>({tick:1,app:{room:'world'},actor});
          if(method==='world_join'){
            const pose=JSON.parse(args[2]);
            return reply({id:args[1],displayName:'Local',courtyardPose:1,admissionPose:pose,frame:frame(pose)});
          }
          if(method==='world_sync'){
            const command=JSON.parse(args[1]);
            return reply({accepted:command.seq,frame:frame(command.pose)});
          }
          assert.equal(method,'world_leave');return reply({ok:true});
        }});
    }
    let world;
    const sandbox=createWorldSandbox(browser);
    const game=createPlateGame(null,{maps:WORLD_ACTIVITY_MAPS,stepSandbox:sandbox.step,readTerrainTile,
      externalDriver:map=>world?.drives(map)});
    game.start({mode:'play'});
    world=createWorldPlay(game,()=>null,m=>notes.push(m),browser,sandbox);
    const r=world.rehearsals;
    function start(){
      const state=game.getState(),draft=rehearsalDraft(state,'runner');
      draft.name='Handoff';draft.route=[rehearsalPoint(state.map,570,116)];
      const row=r.save(draft);r.start(row);return row;
    }
    function visible(value){
      doc.visibilityState=value?'visible':'hidden';doc.dispatchEvent(new Event('visibilitychange'));
    }
    async function join(){
      await world.join('Local');
      const [sync]=timers;timers.delete(sync);await sync();await turn();
      assert.equal(world.status().mode,'live');
    }
    t.after(()=>{if(sandbox.online)world.leave();sandbox.housing.destroy();game.destroy();tabs.delete(browser);});
    return {r,game,world,sandbox,browser,storage,start,visible,join,notes};
  }
  return {data,tab,stored:()=>JSON.parse(data.get(bodyKey))};
}

test('yield in the house preserves the last admitted tick across pause, reacquisition and removal',async t=>{
  const {tab,stored,data}=device(t),a=tab(),b=tab();await turn();
  const row=a.start();a.game.step(37);
  const held=a.r.status();
  a.world.action('enterHouse');a.game.step(9);
  assert.equal(a.game.getState().map.worldActivity,'house');
  assert.equal(stored().checkpoint.ticks,0);
  a.visible(false);await turn();
  assert.equal(stored().checkpoint.ticks,37);
  assert.deepEqual(b.r.status(),held);
  assert.equal(a.r.sample(a.game.getState()),null);
  b.game.step(1);b.r.pause(row,true);
  const paused=b.r.status(),raw=data.get(bodyKey);
  assert.equal(paused.ticks,38);assert.equal(paused.paused,true);
  a.visible(true);b.visible(false);await turn();
  a.game.step(7);a.world.action('leaveRoom');a.game.step(4);
  assert.deepEqual(a.r.status(),paused);
  assert.equal(data.get(bodyKey),raw);
  a.r.remove(row);
  b.visible(true);a.visible(false);await turn();
  b.game.step(3);
  assert.equal(b.r.status().actor,undefined);
  assert.equal(data.has(bodyKey),false);
  assert.deepEqual(b.r.open(row.id),row);
});

test('another tab entering shared play freezes the writer in Turn Cloud and resumes one body',async t=>{
  const {tab,stored,data}=device(t),a=tab(),b=tab({admission:true});await turn();
  a.start();a.game.step(43);const local=a.r.status();
  a.world.action('enterCloud');a.game.step(5);
  await b.join();
  assert.ok(b.sandbox.online&&!a.sandbox.housing.canAdvance&&!b.sandbox.housing.canAdvance);
  assert.equal(stored().checkpoint.ticks,43);
  const raw=data.get(bodyKey);
  a.visible(false);await turn();a.game.step(8);b.game.step(12);
  assert.equal(b.r.sample(b.game.getState()),null);
  assert.equal(data.get(bodyKey),raw);
  b.world.leave();await turn();
  assert.deepEqual(b.r.status(),local);
  b.game.step(1);
  assert.equal(b.r.status().ticks,44);
});

test('Rat Race handoff retries an interrupted confirmation and retains the safety pause',async t=>{
  const {tab,data,stored}=device(t),a=tab(),b=tab();await turn();
  const row=a.start();a.game.step(31);assert.ok(a.r.checkpoint());
  const prior=data.get(bodyKey),{getItem,setItem}=a.storage;
  let pending=false,interrupted=false;
  a.storage.setItem=(k,v)=>{setItem(k,v);if(k===bodyKey&&!interrupted)pending=true;};
  a.storage.getItem=k=>{
    if(k===bodyKey&&pending){pending=false;interrupted=true;throw Error('read interrupted');}
    return getItem(k);
  };
  a.game.step(89);
  assert.ok(interrupted);
  assert.equal(data.get(bodyKey),prior);
  assert.equal(a.r.status().paused,true);
  assert.equal(a.r.status().ticks,120);
  a.world.action('enterRace');
  a.browser.dispatchEvent(new Event('pagehide'));await turn();
  assert.equal(stored().checkpoint.ticks,120);
  assert.ok(stored().paused);
  b.game.step(4);
  assert.equal(b.r.status().ticks,120);assert.equal(b.r.status().issue,'');
  b.r.pause(row,false);b.game.step(1);
  assert.equal(b.r.status().ticks,121);
});

test('a transferred course checkpoint holds off-tile and advances once on real terrain return',async t=>{
  const {tab,stored,data}=device(t);
  const readTerrainTile=id=>JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url),'utf8'));
  const a=tab({readTerrainTile}),b=tab({readTerrainTile}),point={x:13012,y:604,z:-1024};
  await turn();a.game.step(1);b.game.step(1);await turn();a.game.step(1);b.game.step(1);
  a.game.placeActor(point,{arrival:true});await turn();a.game.step(1);
  assert.ok(a.game.getState().map.space.installedTerrainOwners.has('3,-1'));
  const row=a.start();a.game.step(9);
  a.world.action('enterCourse');a.visible(false);await turn();
  const raw=data.get(bodyKey),saved=stored().checkpoint;
  assert.equal(saved.ticks,9);
  assert.ok(!b.game.getState().map.space.installedTerrainOwners.has('3,-1'));
  b.r.reload();b.game.step(8);
  assert.equal(b.r.status().ticks,9);assert.ok(b.r.status().waiting);
  assert.equal(data.get(bodyKey),raw);
  b.game.placeActor(point,{arrival:true});await turn();b.game.step(1);
  const map=b.game.getState().map,reference=rehearsalRun(row,map,saved);
  assert.ok(reference.step(map));
  assert.equal(b.r.status().ticks,10);
  assert.deepEqual(b.r.status().actor,reference.pose());
  assert.ok(b.r.checkpoint());
  assert.deepEqual(stored().checkpoint,JSON.parse(JSON.stringify(reference.checkpoint())));
});

test('a changed courtyard between the last tick and an activity cannot authorize a new write',async t=>{
  const {tab,data}=device(t),a=tab();await turn();
  const row=a.start(),raw=data.get(bodyKey);
  a.game.step(19);a.game.setCourtyardGravity(false);
  assert.throws(()=>a.r.open(row.id),/geometry changed/);
  a.world.action('enterHouse');a.visible(false);await turn();
  assert.equal(JSON.parse(data.get(bodyKey)).checkpoint.ticks,0);
  assert.equal(data.get(bodyKey),raw);
});

test('an expired storage lease cannot publish an uncommitted tick over the next writer',async t=>{
  let now=Date.now();t.mock.method(Date,'now',()=>now);
  const {tab,stored,data}=device(t),a=tab({fallback:true});await turn();
  const row=a.start();a.game.step(12);assert.ok(a.r.checkpoint());
  const confirmed=data.get(bodyKey);
  a.game.step(4);a.world.action('enterHouse');
  now=JSON.parse(data.get('max.housing.lease.max.sandbox.housing.v1.writer')).until;
  const b=tab({fallback:true});await turn();
  assert.equal(a.sandbox.housing.canAdvance,false);
  assert.equal(b.sandbox.housing.canAdvance,true);
  assert.equal(a.r.checkpoint(),false);
  assert.throws(()=>a.r.pause(row,true),/writer/);
  a.visible(false);
  assert.equal(data.get(bodyKey),confirmed);
  assert.equal(b.r.status().ticks,12);
  b.game.step(1);assert.ok(b.r.checkpoint());
  assert.equal(stored().checkpoint.ticks,13);
});

test('activity yield respects a changed definition and a competing body',async t=>{
  for(const change of ['definition','body']){
    const {tab,data}=device(t),a=tab(),b=tab();await turn();
    const row=a.start(),definition='max.rehearsal.definition.v1/'+row.id;
    a.game.step(21);a.world.action('enterHouse');
    if(change==='definition')data.set(definition,JSON.stringify({...row,revision:row.revision+1}));
    else data.set(bodyKey,JSON.stringify({...JSON.parse(data.get(bodyKey)),paused:true}));
    const raw=data.get(bodyKey),def=data.get(definition);
    a.visible(false);await turn();
    assert.match(a.r.status().issue,/changed/);
    assert.equal(data.get(bodyKey),raw);assert.equal(data.get(definition),def);
    b.game.step(2);
    if(change==='definition'){
      assert.equal(b.r.status().actor,undefined);assert.match(b.r.status().issue,/checkpoint changed/);
    }else{
      assert.equal(b.r.status().ticks,0);assert.equal(b.r.status().paused,true);
    }
    assert.equal(data.get(bodyKey),raw);
  }
});

test('an interrupted final write restores only the confirmed body on the returning tab',async t=>{
  const {tab,data}=device(t),a=tab(),b=tab();await turn();
  const row=a.start();a.game.step(29);assert.ok(a.r.checkpoint());
  const raw=data.get(bodyKey),write=a.storage.setItem;
  a.game.step(12);a.world.action('enterCourse');
  a.storage.setItem=(k,v)=>{if(k===bodyKey)throw new DOMException('full','QuotaExceededError');write(k,v);};
  a.browser.dispatchEvent(new Event('pagehide'));await turn();
  assert.match(a.r.status().issue,/storage needs space/);
  assert.equal(data.get(bodyKey),raw);
  assert.equal(b.r.status().ticks,29);
  b.r.pause(row,true);
  a.storage.setItem=write;
  a.browser.dispatchEvent(Object.assign(new Event('pageshow'),{persisted:true}));
  b.visible(false);await turn();
  a.world.action('leaveRoom');a.game.step(4);
  assert.equal(a.r.status().ticks,29);assert.equal(a.r.status().paused,true);
  assert.equal(a.r.status().issue,'');
});
