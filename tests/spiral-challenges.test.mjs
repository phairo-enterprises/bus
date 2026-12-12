import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';
import {createRaceRecords} from '../plate/race-records.js';
import {createSpiralPortals} from '../plate/spiral-portals.js';
import {createSpiralChallenges} from '../plate/spiral-challenge-store.js';
import {openSpiralChallenges} from '../plate/spiral-challenges.js';

const full='1,600,320>1,716,320',short='1,600,320>1,690,320';
function device(){
  const values=new Map();
  return {get length(){return values.size;},key:i=>[...values.keys()][i],getItem:k=>values.get(k)??null,
    setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
}
function fixture(t,storage=device()){
  const finished=[],portals=createSpiralPortals(storage,createRaceRecords(storage),r=>finished.push(r));
  const game=createPlateGame(null,{spiralPortals:portals,cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0}),
    requestFrame:()=>0,cancelFrame:()=>{}});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const catalog=createSpiralChallenges(storage,()=>game.getState().map);
  let page,field,input,blob;
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const method=ui.slice(ui.indexOf('function openSpiralBoards(')).match(/^([ \t]*)startRun\(route\)\s*\{[\s\S]*?\n\1\}/m);
  assert.ok(method);
  const startRun=runInNewContext('({'+method[0]+'}).startRun',
    {game,spiralPortals:portals,closeDialog(){page=null;},takeControl(){},toast(){}});
  const browser={document:{createElement(tag){
    if(tag==='input')return input={click(){}};
    return {click(){}};
  }},URL:{createObjectURL(data){blob=data;return 'blob:local';},revokeObjectURL(){}},setTimeout:fn=>fn()};
  const ctx={game,show(next){page=next;field=null;},edit(label,initial,submit){page=null;field=submit;},
    currentVisit(){const a=page,b=field;return ()=>page===a&&field===b;},toast:assert.fail,back(){}};
  const open=()=>openSpiralChallenges(ctx,{portals,storage,actor:game.getState().actor,levelNumber:1,
    startRun,available:()=>true,formatTime:String,hasPlate:()=>false,claim:assert.fail,browser});
  function press(id){
    const item=page.items.find(k=>k.id===id);
    assert.ok(item&&!item.disabled,id);return item.run();
  }
  function walk(direction){
    assert.ok(portals.active);
    game.press(direction);
    for(let i=0;i<2400&&portals.active;i++)game.step();
    game.press(direction,false);
    assert.equal(portals.active,null);
  }
  function unearned(){
    assert.deepEqual(finished,[]);assert.equal(portals.visitedCount,0);
    assert.equal(portals.active,null);assert.equal(portals.earnedCount(),0);
    assert.equal(portals.rewardId(1),undefined);assert.equal(portals.extra(1),null);
    assert.equal(portals.best(full),undefined);assert.equal(portals.best(short),undefined);
    assert.deepEqual(portals.codes(),[]);
  }
  return {game,catalog,portals,finished,open,press,walk,unearned,submit:value=>field(value),
    get input(){return input;},get page(){return page;},get blob(){return blob;}};
}

test('keyboard saves an unfinished definition, reopens, edits, exports and runs both native directions',async t=>{
  const store=device(),first=fixture(t,store);
  first.open();first.press('from');first.submit('1');first.press('start');
  first.press('to');first.submit('1');first.press('finish');first.press('save');first.submit('Bridge');
  const initial=first.catalog.list()[0];
  assert.equal(first.catalog.open(initial.id).code,full);first.unearned();
  const app=fixture(t,store);
  app.open();app.press('open');app.press('saved-'+initial.id);
  app.press('code');app.submit('  '+short+'  ');app.press('save');app.submit('Short');
  app.unearned();
  const current=app.catalog.open(initial.id);
  assert.equal(current.revision,2);assert.equal(current.code,short);
  app.press('export');const text=await app.blob.text();
  const peer=fixture(t);
  peer.open();
  for(let i=0;i<2;i++){
    peer.press('import');peer.input.files=[{text:async()=>text}];await peer.input.onchange();
    assert.deepEqual(peer.catalog.open(current.id),current);assert.equal(peer.catalog.list().length,1);
    peer.unearned();
  }
  peer.press('forward');peer.walk('right');
  assert.equal(peer.finished.length,1);assert.equal(peer.finished[0].regular,false);
  assert.equal(peer.portals.best(short),peer.finished[0].ticks);
  peer.open();peer.press('open');peer.press('saved-'+current.id);peer.press('reverse');peer.walk('left');
  assert.equal(peer.finished.length,2);
  assert.equal(peer.portals.best(short.split('>').reverse().join('>')),peer.finished[1].ticks);
  assert.equal(peer.portals.earnedCount(),0);assert.equal(peer.portals.best(full),undefined);
  peer.open();peer.press('forward');peer.walk('right');
  assert.ok(peer.finished[2].regular);assert.ok(peer.finished[2].newPortal);
  assert.equal(peer.finished[2].sessionOnly,false);assert.equal(peer.portals.earnedCount(),1);
});

test('stale actions, missing or changed surfaces, invalid endpoints and failed saves leave prior work intact',async t=>{
  const store=device(),f=fixture(t,store),c=f.catalog;
  const row=c.save({name:'Board',code:full});
  assert.throws(()=>c.save({name:'Invalid',code:'1,3,3>1,4,4'}),/valid Dev Spiral/);
  assert.throws(()=>c.save({...row,revision:8}),/changed/);
  const map=f.game.getState().map;
  for(const altered of [null,{...map.space.plates.find(p=>p.id==='spiral-board-1'),floor:0}]){
    const off=createSpiralChallenges(store,()=>({...map,space:{plates:altered?[altered]:[]}}));
    assert.throws(()=>off.open(row.id),altered?/Changed Dev Spiral surface/:/Missing Dev Spiral surface/);
    assert.throws(()=>off.importDefinition(row),/surface/);
  }
  const active=fixture(t);
  active.open();const run=active.page.items.find(k=>k.id==='forward').run;
  active.press('import');
  let finish;
  active.input.files=[{text:()=>new Promise(resolve=>{finish=resolve;})}];
  const pending=active.input.onchange();
  active.press('progress');const page=active.page;
  run();finish(JSON.stringify(row));await pending;
  assert.equal(active.page,page);assert.deepEqual(active.catalog.list(),[]);active.unearned();
  for(const set of [()=>{throw Error('quota');},()=>{}]){
    store.setItem=set;
    assert.throws(()=>c.save({...row,name:'Changed',code:short}),/unconfirmed/);
    assert.deepEqual(c.open(row.id),row);f.unearned();
  }
  f.open();f.press('forward');f.walk('right');
  assert.ok(f.finished[0].sessionOnly);assert.ok(f.portals.sessionOnly);
  assert.equal(f.portals.bestRetained(full),false);assert.ok(f.portals.earned(1));
  f.open();assert.match(f.page.description,/session only/);
  fixture(t,store).unearned();
});

test('editing after a finish cannot relabel a best, and definition exchange rejects conflicts',t=>{
  const store=device(),app=fixture(t,store);
  const first=app.catalog.save({code:short,name:'Bridge'});
  app.open();app.press('open');app.press('saved-'+first.id);app.press('forward');app.walk('right');
  const best=app.portals.best(short);
  assert.ok(best>0);assert.equal(app.portals.bestRetained(short),true);
  const edited=app.catalog.save({...first,code:full});
  assert.equal(app.portals.best(edited.code),undefined);
  assert.equal(app.portals.best(short),best);
  assert.throws(()=>app.catalog.importDefinition(first),/different challenge revision/);
  assert.deepEqual(app.catalog.open(first.id),edited);
  app.open();app.press('forward');app.game.step();
  assert.notEqual(app.portals.active.started,null);
  app.game.placeActor(app.portals.active.to,{arrival:true});app.game.step();
  assert.equal(app.portals.active,null);assert.equal(app.portals.best(full),undefined);
  assert.equal(app.portals.earnedCount(),0);
});
