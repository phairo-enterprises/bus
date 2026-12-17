import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {rehearsalComponent,rehearsalDraft,rehearsalPoint,rehearsalSeed,readRehearsal,rehearsalRun} from '../plate/rehearsal-actor.js';

const attract='max.local-demo.attract.v1',body='max.rehearsal.body.v1',defs='max.rehearsal.definition.v1/';
function device(data=new Map()){
  if(!data.has(attract))data.set(attract,'original demo');
  data.set('max.sandbox.v1.seed','318');
  return {data,clearTimeout,setTimeout,localStorage:{
    key:i=>[...data.keys()][i],get length(){return data.size;},
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }};
}
function session(t,browser=device()){
  const sandbox=createWorldSandbox(browser),camera=()=>({rightX:1024,rightZ:0}),notes=[];
  const game=createPlateGame(null,{cameraBasis:camera,stepSandbox:sandbox.step});
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,text=>notes.push(text),browser,sandbox);
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  const state=game.getState(),map=state.map,r=world.rehearsals;
  function lane(component='spring'){
    const row=rehearsalDraft(state,component);
    row.name='Counter';
    row.route=[rehearsalPoint(map,390,-207),rehearsalPoint(map,490,136)];
    return row;
  }
  return {game,world,sandbox,notes,device:browser,map,state,lane,r};
}

test('the saved rehearsal meets the cabinet on native ticks without taking over the player or local registry',t=>{
  const a=session(t),b=session(t);
  const draft=a.lane();draft.abilities.groundJump=false;
  const row=a.r.save(draft);
  assert.equal(a.r.status().actor,undefined);
  a.r.start(row);
  const start=a.r.status();
  assert.equal(start.ticks,0);
  for(const s of [a,b]){
    s.game.press('right');s.game.step(36);s.game.clearInput();s.game.step(60);
  }
  assert.notEqual(a.game.getState().actor.x,390);
  assert.equal(a.r.status().actor.z,-81); // Cabinet near face -120 + 23 half-depth + 16 radius.
  assert.equal(a.r.status().actor.x,390);
  assert.equal(a.r.status().ticks,96);
  assert.equal(a.r.status().actor.id,row.id);
  assert.deepEqual(a.game.getState().actor,b.game.getState().actor);
  assert.deepEqual(a.world.recorder.history.save(),b.world.recorder.history.save());
  assert.equal(JSON.stringify(a.world.capture()).includes(row.id),false);
  const view=a.world.view(a.game.getState());
  const control=b.world.view(b.game.getState()); // Resident jobs are sampled by view.
  assert.deepEqual(view.peers,control.peers);
  assert.equal(view.peers?.some(p=>p.id===row.id)??false,false);
  assert.equal(a.r.sample(view).id,row.id);
  assert.equal(a.r.sample({...view,demoSource:'bot'}),null);
  a.game.step(250);b.game.step(250);
  assert.equal(a.r.status().actor.z,-81);
  assert.equal(a.r.status().waypoint,0);
  assert.ok(a.r.status().blocked>=250);
  for(const {sandbox} of [a,b]){sandbox.population.checkpoint();sandbox.housing.checkpoint();sandbox.mobile.checkpoint();}
  assert.deepEqual([...a.device.data].filter(([k])=>!k.startsWith('max.rehearsal.')),[...b.device.data]);
  assert.equal(a.device.data.get(attract),'original demo');
  a.r.pause(row,true);const paused=a.r.status();a.game.step(72);
  assert.deepEqual(a.r.status(),paused);
  a.r.pause(row,false);a.game.step(9);
  assert.equal(a.r.status().ticks,355);
  a.r.start(row);assert.deepEqual(a.r.status(),start);
  a.r.remove(row);a.game.step(12);
  assert.equal(a.r.sample(a.game.getState()),null);
  assert.equal(a.device.data.has(body),false);
  assert.deepEqual(a.r.open(row.id),row);
});

test('detached steps, a paused visit and admission never advance or broadcast a rehearsal body',t=>{
  const a=session(t),row=a.r.save(a.lane('gravy'));
  a.r.start(row);a.game.step(22);
  const before=a.r.status();
  assert.ok(a.world.recorder.freeze());
  a.world.recorder.step('forward',12);
  assert.equal(a.r.sample(a.game.getState()),null);
  a.world.recorder.return();
  assert.deepEqual(a.r.status(),before);
  a.sandbox.setOnline(true);
  const retained=a.device.data.get(body);
  assert.equal(JSON.parse(retained).checkpoint.ticks,22);
  assert.equal(a.r.sample(a.game.getState()),null);
  assert.throws(()=>a.r.start(row));
  a.game.step(113);
  assert.equal(a.device.data.get(body),retained);
  assert.equal(a.r.status().ticks,22);
  a.sandbox.setOnline(false);a.game.step(1);
  assert.equal(a.r.status().ticks,23);
  a.game.setPaused(true);a.game.step(208);a.world.view(a.game.getState());
  assert.equal(a.r.status().ticks,23);
  a.game.setPaused(false);a.game.step(1);
  assert.equal(a.r.status().ticks,24);
});

test('a fresh process reopens the saved body and advances from the last admitted tick',t=>{
  for(const component of ['gravy','janky','dicey','spring']){
    const a=session(t),row=a.r.save(a.lane(component));
    a.r.start(row);a.game.step(97);
    assert.ok(a.r.checkpoint());
    const b=session(t,device(new Map(a.device.data)));
    assert.deepEqual(b.r.status(),a.r.status(),component);
    a.game.step(155);b.game.step(155);
    assert.deepEqual(b.r.status(),a.r.status(),component);
    a.r.pause(row,true);
    const c=session(t,device(new Map(a.device.data)));
    c.game.step(33);
    assert.deepEqual(c.r.status(),a.r.status(),component);
  }
});

test('stale route, component, checkpoint and layout cannot claim the prior waypoint or body',t=>{
  const {game,state,map,lane,r,device:browser}=session(t),row=r.save(lane());
  r.start(row);game.step(60);r.checkpoint();
  const old=JSON.parse(browser.data.get(body)).checkpoint;
  const next=r.save({...row,route:[rehearsalPoint(map,500,116)]},row);
  assert.equal(next.revision,2);
  assert.throws(()=>r.start(row),/changed/);
  r.reload();assert.equal(r.status().actor,undefined);assert.match(r.status().issue,/checkpoint changed/);
  assert.throws(()=>rehearsalRun(next,map,old),/checkpoint/);
  assert.throws(()=>rehearsalRun({...row,component:rehearsalComponent('gravy')},map,old),/checkpoint/);
  assert.throws(()=>rehearsalRun(row,map,{...old,waypoint:1}),/checkpoint/);
  const changed={...map,space:{...map.space,solids:[...map.space.solids,{x:391,z:117,halfWidth:5,halfDepth:5,top:400}]}};
  assert.throws(()=>rehearsalRun(row,changed,old),/geometry changed/);
  assert.throws(()=>rehearsalSeed(map,{...state.actor,z:-120}),/clear/);
  assert.throws(()=>rehearsalPoint(map,0.001,0),/exact native/);
  assert.throws(()=>readRehearsal({...row,route:[]},map),/waypoints/);
  assert.throws(()=>readRehearsal({...row,route:[{x:0,z:2**43}]},map),/outside/);
  assert.throws(()=>readRehearsal({...row,seed:{...row.seed,lookX:2000}},map),/pose/);
  r.start(next);assert.equal(r.status().ticks,0);assert.equal(r.status().actor.z,116);
});

test('quota and discarded writes preserve the prior definition and active state',t=>{
  const {r,lane,device:browser,game}=session(t),original=r.save(lane());
  r.start(original);game.step(30);r.checkpoint();
  const before=new Map(browser.data),prior=r.status(),save=browser.localStorage.setItem;
  browser.localStorage.setItem=()=>{throw new DOMException('quota','QuotaExceededError');};
  assert.throws(()=>r.save({...original,name:'Later'},original),/quota/);
  assert.throws(()=>r.pause(original,true),/quota/);
  assert.deepEqual(browser.data,before);
  assert.deepEqual(r.status(),prior);
  browser.localStorage.setItem=()=>{};
  assert.throws(()=>r.save({...original,name:'Lost'},original),/unconfirmed/);
  assert.throws(()=>r.start(original),/unconfirmed/);
  assert.deepEqual(browser.data,before);
  browser.localStorage.setItem=save;
  browser.data.set(defs+original.id,JSON.stringify({...original,name:'Competing edit'}));
  assert.throws(()=>r.save({...original,name:'Overwrite'},original),/changed/);
  assert.equal(r.open(original.id).name,'Competing edit');
});

test('nonresident tiles hold the body without skipping simulation ticks and never block the main player',t=>{
  const {r,lane,map,game}=session(t),row=r.save(lane('gravy'));
  r.start(row);
  const ref=rehearsalRun(row,map);
  map.space.installedTerrainOwners=new Set();
  game.press('right');game.step(61);game.clearInput();
  assert.notEqual(game.getState().actor.x,390);
  assert.equal(r.status().ticks,0);assert.equal(r.status().waiting,true);
  delete map.space.installedTerrainOwners;
  game.step(1);ref.step(map);
  assert.deepEqual(r.status().actor,ref.pose());
  assert.equal(r.status().ticks,1);
  r.pause(row,true);
  const changed={...map,space:{...map.space,gravityFluid:null}};
  assert.equal(r.sample({...game.getState(),map:changed}),null);
  assert.match(r.status().issue,/geometry changed/);
});

test('a failed confirmation restores the exact prior bytes only while the same proposal remains',t=>{
  for(const op of ['new','edit','pause','remove','compete','throw']){
    const {r,lane,device:browser,game}=session(t),row=r.save(lane());
    r.start(row);game.step(30);r.checkpoint();
    const before=new Map(browser.data),status=r.status(),storage=browser.localStorage;
    const other=lane(),change={...row,name:'Changed'};
    const key=op==='new'?defs+other.id:['pause','remove'].includes(op)?body:defs+row.id;
    const competitor=JSON.stringify({...row,name:'Newer edit',revision:2});
    const read=storage.getItem,write=storage.setItem,erase=storage.removeItem;
    let fail=false,observed=false;
    function after(k){if(k===key&&!observed)fail=true;}
    storage.setItem=(k,v)=>{write(k,v);after(k);};
    storage.removeItem=k=>{erase(k);after(k);};
    storage.getItem=k=>{
      if(!fail||k!==key)return read(k);
      fail=false;observed=true;
      if(op==='compete')write(k,competitor);
      if(op==='throw')throw Error('read error');
      return before.get(k)??null;
    };
    assert.throws(()=>op==='new'?r.save(other):op==='remove'?r.remove(row):
      op==='pause'?r.pause(row,true):r.save(change,row),op==='compete'?/changed/:/unconfirmed/,op);
    assert.ok(observed,op);
    if(op==='compete')before.set(key,competitor);
    assert.deepEqual(browser.data,before,op);
    assert.deepEqual(r.status(),status,op);
  }
});

test('Saved work creates and controls one local rehearsal through the shared keyboard',async t=>{
  const {createFeatureKeyboard}=await import('../plate/feature-keyboard.js');
  const {openDevelopmentCommands}=await import('../plate/development-commands.js');
  const {world,r,game}=session(t);
  const original=Object.getOwnPropertyDescriptor(globalThis,'window'),errors=[],timers=new Set();
  let page,field,submit,cancel;
  const doc={createElement:()=>Object.assign(new EventTarget(),{append(){},setAttribute(){},remove(){},select(){}})};
  const browser={document:doc,setInterval(fn){timers.add(fn);return fn;},clearInterval(fn){timers.delete(fn);}};
  const deck={
    get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input,back,accept){field=input;cancel=back;submit=accept;},
    openApps(){page?.onClose();page=field=null;}
  };
  Object.defineProperty(globalThis,'window',{configurable:true,value:browser});
  t.after(()=>{deck.openApps();if(original)Object.defineProperty(globalThis,'window',original);else delete globalThis.window;});
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,e=>errors.push(e));
  function press(id){
    const key=page.items.find(e=>e.id===id);
    assert.ok(key&&!key.disabled,page.id+' / '+id+' / '+errors.join(' '));
    return key.run();
  }
  function enter(id,value){press(id);assert.ok(field);field.value=value;submit();}
  async function open(){
    openDevelopmentCommands({...keyboard.begin('Saved work'),world,game,pinsAvailable:()=>true,returnTo3D:()=>deck.openApps()});
    await press('rehearsal');
    assert.equal(page.id,'rehearsal-home',errors.join(' '));
  }
  await open();enter('new','Doorway');
  press('component');press('preset-spring');press('capture');
  enter('seed','390 430 -120');assert.match(errors.pop(),/clear/);cancel();
  press('route');const old=submit;field.value='500 136';cancel();
  enter('route','390 -207, 490 136');old();press('save');
  const [saved]=r.list(),row=r.open(saved.id);
  assert.equal(row.component.source,'spring');
  assert.equal(row.route.length,2);
  assert.equal(game.getState().movement,'gravy');
  assert.equal(r.status().actor,undefined);
  press('start');game.step(91);press('pause');
  assert.equal(timers.size,1);assert.equal(r.status().paused,true);
  press('play');assert.equal(timers.size,0);
  game.step(60);await open();
  assert.equal(r.status().ticks,91);
  press('pause');game.step(30);assert.equal(r.status().ticks,121);
  press('start');assert.equal(r.status().ticks,0);
  press('remove');press('play');await open();
  press('choose');press(saved.id);press('edit');press('add');press('save');
  assert.equal(r.open(saved.id).revision,2);
  assert.equal(r.open(saved.id).route.length,3);
  assert.equal(r.status().actor,undefined);
  assert.deepEqual(errors,[]);
});

test('city motion and reader arrivals preserve authored routes, but changing fixed foundations still invalidates the checkpoint',async t=>{
  const {createLocalPlates}=await import('../plate/local-link-plates.js');
  const {authoredCityExamples}=await import('../plate/gauge-city-roster.js');
  const {game,r}=session(t),cities=createLocalPlates();
  cities.setExamples(authoredCityExamples());
  const rebuild=()=>{game.setWorldLayout(cities.layout,true);return game.getState();};
  const start=rebuild(),row=rehearsalDraft(start,'gravy');
  row.name='North Crest';row.route=[rehearsalPoint(start.map,390,-207)];
  const city=cities.places.find(p=>p.type==='city'&&p.exampleId);
  const arrive=n=>assert.ok(cities.recordNewsArrival({compilationId:city.exampleId,plateId:city.id,
    readerId:'news-bot-'+n,readTick:n*120,arrivalTick:n*120+1}));
  arrive(0);rebuild();
  const saved=r.save(row);
  r.start(saved);game.step(32);r.checkpoint();
  const held=r.status();
  cities.advance(92);arrive(1);rebuild();
  r.reload();assert.deepEqual(r.status(),held);
  game.step(12);assert.equal(r.status().ticks,44);
  const map=game.getState().map,court=map.space.plates[0];
  const replace=p=>({...map,space:{...map.space,plates:[p,...map.space.plates.slice(1)]}});
  assert.throws(()=>readRehearsal(saved,replace({...court,maxX:court.maxX-1})),/geometry changed/);
  assert.throws(()=>readRehearsal(saved,{...map,worldLayout:{...map.worldLayout,workshopParts:[{plateId:'changed'}]}}),/geometry changed/);
  assert.throws(()=>readRehearsal(saved,{...map,space:{...map.space,solids:map.space.solids.map((s,i)=>i?s:{...s,top:s.top+1})}}),/geometry changed/);
});

test('a saved body waits for the correct startup layout without advancing, rewriting or accepting a different revision',async t=>{
  const {createRehearsals}=await import('../plate/rehearsal-store.js');
  for(const stale of [false,true]){
    const {r,lane,map,game,device:browser}=session(t),saved=r.save(lane());
    r.start(saved);game.step(43);r.pause(saved,true);
    const before=browser.data.get(body),held=r.status();
    let live={...map,space:{...map.space,gravityFluid:null}};
    const reports=[];
    const reopened=createRehearsals({storage:browser.localStorage,map:()=>live,report:m=>reports.push(m),
      canWrite:()=>true,available:()=>true});
    for(let i=0;i<24;i++)reopened.step(live);
    assert.equal(reopened.status().actor,undefined);
    assert.equal(reopened.sample({...game.getState(),map:live}),null);
    assert.equal(browser.data.get(body),before);
    if(stale)browser.data.set(defs+saved.id,JSON.stringify({...saved,revision:saved.revision+1}));
    live=map;
    reopened.step(live);
    if(stale){
      assert.equal(reopened.status().actor,undefined);
      assert.match(reopened.status().issue,/checkpoint changed/);
    }else{
      assert.deepEqual(reopened.status(),held);
      assert.deepEqual(reports,[]);
    }
    assert.equal(browser.data.get(body),before);
  }
});
