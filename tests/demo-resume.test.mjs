import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createDemoTraffic} from '../plate/demo-traffic.js';
import {demoSave,entryDemoSave} from '../plate/demo-save.js';
import {networkKey,matchesGravyNetwork} from '../plate/demo-vortex.js';

test('only the measured Gravy tables preserve the original registered route checkpoints',()=>{
  const prior='bbf2dc0093ee9e3dea119daee9151aad2923bb3cae955c097528b94fa9553b77';
  const attached='3842b563fb4b2769bc6e1c9e4a4c87364dadae50e1f97bf1731454fab0b57675';
  const restored='d3dc83dc45544d00fc73720a7a00930b8ee7c36018f565719ee214f26dd86826';
  const polygonFleet='4de2834140dcaabfcafbc5d518b593dac97ae2aed59e43311cf2d72b06568cb2';
  const mainAtlas='087c3b40e2f2368920b8ca4700a00e432bcf14cd05ac10f9a845f46f7219d892';
  assert.equal(networkKey,'3d917fddcfa4828548191b60f122e0675007b4d9c22d0300f35addfdecc13011');
  assert.equal(matchesGravyNetwork(mainAtlas),true);
  assert.equal(matchesGravyNetwork(polygonFleet),true);
  assert.equal(matchesGravyNetwork(prior),true);
  assert.equal(matchesGravyNetwork(attached),true);
  assert.equal(matchesGravyNetwork(restored),true);
  assert.equal(matchesGravyNetwork(networkKey),true);
  assert.equal(matchesGravyNetwork('0'.repeat(64)),false);
});

const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
game.start({mode:'play'});game.setRatRaceActive(true);
const {map}=game.getState();
after(()=>game.destroy());
const advance=(a,n)=>{while(n>0){a.tick(Math.min(n,120));n-=120;}};
const copy=o=>JSON.parse(JSON.stringify(o));
function reopen(a){
  const checkpoint=copy(a.snapshot());
  const b=createDemoTraffic(map,checkpoint.seed,{checkpoint});
  assert.deepEqual(copy(b.status()),copy(a.status()));
  assert.deepEqual(copy(b.snapshot()),checkpoint);
  return b;
}

test('Paused detour, queue, prior routine, pending native span and pins survive an in-flight restore',()=>{
  const a=createDemoTraffic(map,91),id=a.status().id;
  a.tick(15);a.direct();a.fidelity('strawman');
  const p=a.graph.get('wingT'),q=a.graph.get('railT');
  const one=a.order({...p,z:p.z+5.5},'watch'),two=a.order({...q,x:q.x+5.5},'then');
  assert.ok(one&&two);a.tick(46);a.pause(true);
  const b=reopen(a);
  assert.ok(b.paused);assert.deepEqual(b.pins(),a.pins());assert.equal(b.status().queued.length,1);
  b.tick(90);assert.equal(b.clock,a.clock);
  for(const c of [a,b]){c.pause(false);c.fidelity('exact');c.tick();c.direct();advance(c,1060);}
  assert.deepEqual(copy(b.snapshot()),copy(a.snapshot()));
  assert.deepEqual(b.inspect(id).events.filter(e=>e.type==='arrived').map(e=>e.id),[one,two]);
  assert.equal(b.metrics().blocked,0);
});

test('Repeated client closures keep the current goal separate from its replacement and return',()=>{
  const a=createDemoTraffic(map,59);
  a.tick(50);const goal={...a.graph.get('wingT')};goal.z+=11;
  assert.ok(a.order(goal,'watch'));
  advance(a,82);
  const last=a.order(a.graph.get('tipT'),'go');assert.ok(last);
  let b=reopen(a);
  for(const span of [21,107,5,25,1,7,41,167,290]){
    advance(a,span);advance(b,span);assert.deepEqual(copy(b.snapshot()),copy(a.snapshot()));b=reopen(b);
  }
  assert.notEqual(b.status().task,last);assert.equal(b.metrics().blocked,0);
});

test('Selection, partial local witness and one counted proof survive restart without duplicating credit',()=>{
  let a=createDemoTraffic(map,2376);a.follow('demo-mica');
  for(const [mode,n] of [['strawman',37],['exact',93],['strawman',141],['auto',554]]){
    a.fidelity(mode);advance(a,n);a=reopen(a);
  }
  const id=a.status().mark.witness;
  assert.equal(a.audit(id).ok,true);
  const b=reopen(a);
  assert.equal(b.audit(id).ok,false);
  assert.equal(b.metrics().witnessed,1);
  const c=copy(b.snapshot());c.ledger.entries[0].record.end++;
  assert.throws(()=>createDemoTraffic(map,c.seed,{checkpoint:c}));
});

test('Local slot rejects corrupt or incompatible sessions, refuses stale owners and leaves World data alone',()=>{
  const keys=new Map([['world','prior']]);
  const storage={getItem:k=>keys.get(k)??null,setItem:(k,v)=>keys.set(k,v),removeItem:k=>keys.delete(k)};
  const a=createDemoTraffic(map,55);a.tick(1);
  const one=demoSave('entry',storage);
  assert.equal(one.write({traffic:a.snapshot()}),true);
  const pair=demoSave('entry',storage);
  assert.ok(pair.read());assert.equal(demoSave('new',storage).read(),undefined);
  const old=pair.read().traffic;old.networkKey='old';
  assert.throws(()=>createDemoTraffic(map,old.seed,{checkpoint:old}));
  assert.ok(pair.write({traffic:old}));
  assert.equal(one.clear(),false);assert.equal(one.write({traffic:a.snapshot()}),false);
  const key=[...keys.keys()][1],raw=keys.get(key);
  assert.ok(raw.length<64000);assert.ok(!raw.includes('steps'));
  for(const bad of [raw.replace('demo-cedar','demo-not-a-bot'),'x'.repeat(200000),'{']){
    keys.set(key,bad);assert.equal(demoSave('entry',storage).read(),undefined);
  }
  assert.equal(demoSave('entry',storage).clear(),true);
  assert.deepEqual([...keys],[['world','prior']]);
  const denied=demoSave('entry',{getItem(){throw Error('Storage denied');}});
  assert.equal(denied.write({traffic:a.snapshot()}),false);
});

test('entry reopens only known R11 titles and the current title without bypassing a rejected checkpoint',()=>{
  const src=createDemoTraffic(map,72);
  src.tick(9);
  src.order(src.graph.get('wingT'),'watch');
  src.order(src.graph.get('railT'),'then');
  src.tick(20);src.pause(true);
  const session=copy({traffic:src.snapshot()});
  const key='max:demo:continuation', keys=new Map([['world','retained']]);
  const storage={getItem:k=>keys.get(k)??null,setItem:(k,v)=>keys.set(k,v),removeItem:k=>keys.delete(k)};
  for(const build of ['5d302a9edc41','cee3aff156e6','2513e36f5a53','2fccf453422c','d37b71c49c12','ab58b8f4da2f','6ed9b7fe8719','94caf149cedc','8596f571f1d1','a76d5e0275f9','d66e46e47d2e','ff9425683ea9','4663738a4d5e','99bdea205d74','8a6fea737ae3','03d97e48560e','e2acaa88f240','3f4837e9fc6b','35d3618f7f68','f19b464a5202','3c580f1a92c9','12783c08b6df','f85d305e8679','e9d7fd73a0c1','a2eb1240058a','current']){
    const earlier=demoSave(build,storage);
    assert.ok(earlier.write(session));
    const before=keys.get(key);
    const current=entryDemoSave('current',storage);
    const checkpoint=current.read().traffic;
    assert.equal(keys.get(key),before);
    const runner=createDemoTraffic(map,checkpoint.seed,{checkpoint});
    assert.ok(runner.paused);assert.equal(runner.status().queued.length,1);
    assert.deepEqual(copy(runner.snapshot()),session.traffic);
    runner.pause(false);runner.tick();
    assert.ok(current.write({traffic:runner.snapshot()}));
    assert.equal(earlier.clear(),false);
    assert.equal(current.read().traffic.clock,30);
    assert.ok(current.clear());
    assert.deepEqual([...keys],[['world','retained']]);
  }
  assert.ok(demoSave('99bdea205d75',storage).write(session));
  assert.equal(entryDemoSave('current',storage).read(),undefined);
  assert.ok(demoSave('99bdea205d74',storage).write(session));
  keys.set(key,keys.get(key).replace('99bdea205d74','03d97e48560e'));
  assert.equal(entryDemoSave('current',storage).read(),undefined);
  const bad=copy(session);bad.traffic.networkKey='unrelated';
  assert.ok(demoSave('8a6fea737ae3',storage).write(bad));
  const checkpoint=entryDemoSave('current',storage).read().traffic;
  assert.throws(()=>createDemoTraffic(map,checkpoint.seed,{checkpoint}));
  assert.equal(keys.get('world'),'retained');
});

test('an explicit compatibility override accepts only the designated previous release and protects the saved clock',()=>{
  let value=null;
  const storage={getItem:()=>value,setItem:(k,v)=>{value=v;}};
  const traffic=createDemoTraffic(map,77);
  traffic.tick(8);
  const previous='99bdea205d74', old=demoSave(previous,storage);
  const prior={traffic:traffic.snapshot()};
  assert.ok(old.write(prior));
  const untouched=value;
  assert.equal(demoSave('current',storage,'unrelated').read(),undefined);
  const updated=demoSave('current',storage,previous);
  const saved=updated.read();
  assert.equal(value,untouched);
  assert.equal(saved.traffic.clock,8);
  const resumed=createDemoTraffic(map,saved.traffic.seed,{checkpoint:saved.traffic});
  assert.deepEqual(resumed.snapshot(),prior.traffic);
  assert.ok(updated.write({traffic:resumed.snapshot()}));
  assert.equal(old.clear(),false);
  assert.equal(demoSave(previous,storage).read(),undefined);
  assert.equal(demoSave('current',storage).read().traffic.clock,8);
});
