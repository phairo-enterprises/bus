import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createWorkspace} from '../plate/development-workspace.js';
import {pinWorkspaceOwners} from '../plate/workspace-pins.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {openMinimapPinControls} from '../plate/minimap-pin-controls.js';

const map='lacks-momentum',other='mark-bridge',key='pins/'+map;
const journal='max-development-restore-v1',area='max.minimap-set.v1/'+map;
const watch={mapId:map,id:'watch',name:'Landing',type:'directional',enabled:true,reach:260,
  position:{x:780,y:-322,z:96},yaw:Math.PI/2,pitch:-.2,roll:.02};
const point={...watch,id:'point',name:'Approach',type:'point',enabled:false,position:{x:320,y:-413,z:-101},reach:90};
const local={...watch,id:'local',name:'Local only'};
function device(){
  const data=new Map(),writes=[],reads=[],hooks={};
  const storage={get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem(k){reads.push(k);hooks.read?.(k);return data.get(k)??null;},
    setItem(k,v){
      if(hooks.skip?.(k,v))return;
      data.set(k,v);writes.push(k);hooks.saved?.(k,v);
    },
    removeItem(k){data.delete(k);writes.push(k);}};
  return {data,writes,reads,hooks,storage,open:()=>createMinimapPins({storage}),
    installs:()=>writes.filter(k=>k===area).length};
}
function session(d,store=d.open()){
  const view={map};
  const owners=pinWorkspaceOwners({store,currentMapId:()=>view.map});
  const workspace=createWorkspace({owners,storage:d.storage,factory:null});
  return {store,workspace,view,owner:owners[0]};
}
async function selection(angle=1.3,pins=[watch,point]){
  const from=device(),{store,workspace}=session(from);
  for(const p of pins)store.importPin(p);
  store.setAngle(map,angle);
  const text=await workspace.exportText([key]);
  return {text,payload:JSON.parse(text).rows[0].payload};
}
const decide=value=>({[key]:value});
const state=status=>[status.total,status.done,status.skipped,status.partial];

test('explicit export includes only stored pins and orientation on the active map',async()=>{
  const d=device(),{store,workspace:w,view}=session(d);
  store.importPin({...watch,mapId:other,name:'Private bridge'});store.setAngle(other,2.8);
  assert.deepEqual(await w.list(),[]);
  store.importPin(watch);store.importPin(point);store.setAngle(map,.87);
  const historical='wf-local-save-v1';d.data.set(historical,'historical reference');
  d.reads.length=0;
  const rows=await w.list();assert.deepEqual(rows.map(r=>r.key),[key]);
  const text=await w.exportText([key]),file=JSON.parse(text);
  assert.equal(file.partial,true);assert.equal(file.rows.length,1);
  assert.deepEqual(file.rows[0].payload,store.exportSet(map));
  assert.ok(!text.includes(other));assert.ok(!d.reads.some(k=>k.includes(other) || k===historical));
  view.map=other;assert.deepEqual((await w.list()).map(r=>r.key),['pins/'+other]);
  await assert.rejects(w.exportText([key]),/selection changed/i);
  view.map=null;assert.deepEqual(await w.list(),[]);
  assert.equal(d.data.get(historical),'historical reference');
});

test('an explicitly saved zero angle and an untouched map remain distinguishable across restart',async()=>{
  const {text,payload}=await selection(0,[]),d=device(),{workspace:w}=session(d);
  const r=await w.preview(text);assert.equal(r.rows[0].status,'add');
  assert.deepEqual(state(await w.restore(r)),[1,1,0,true]);
  const fresh=session(d);assert.deepEqual(await fresh.workspace.list().then(rows=>rows.map(r=>r.key)),[key]);
  assert.deepEqual(fresh.store.exportSet(map),payload);
  assert.equal((await fresh.workspace.preview(text)).rows[0].status,'same');
  assert.equal(d.installs(),1);
});

test('a memory-only view never claims a retained workspace record',async()=>{
  const d=device(),volatile=createMinimapPins();volatile.importPin(watch);
  const {workspace:w}=session(d,volatile);
  assert.deepEqual(await w.list(),[]);
  await assert.rejects(w.preview((await selection()).text),/unavailable/i);
  assert.equal(d.writes.length,0);
});

test('add, exact replay and continued keyboard editing preserve the other map and original file',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w,store}=session(d);
  store.importPin({...watch,mapId:other});store.setAngle(other,.2);
  const otherBefore=store.exportSet(other);
  const review=await w.preview(text);
  assert.equal(review.rows[0].status,'add');assert.equal(d.installs(),0);
  assert.deepEqual(state(await w.restore(review)),[1,1,0,true]);assert.equal(await w.pending(),null);
  assert.deepEqual(store.exportSet(map),payload);assert.deepEqual(d.open().exportSet(map),payload);
  const fresh=session(d),before=d.writes.length;
  const repeat=await fresh.workspace.preview(text);assert.equal(repeat.rows[0].status,'same');
  assert.deepEqual(state(await fresh.workspace.restore(repeat)),[1,0,1,true]);
  assert.equal(d.writes.length,before);assert.equal(d.installs(),1);
  let page;
  const current={id:map,width:1700};
  openMinimapPinControls({store:fresh.store,pose:()=>({...watch,map:current}),
    show:p=>page=p,back:assert.fail,onError:assert.fail});
  const press=id=>page.items.find(x=>x.id===id).run();
  press('edit');press('pin-watch');press('right');page.back();page.back();press('rotate-left');
  const edited=d.open().exportSet(map);
  assert.equal(edited.pins[0].yaw,watch.yaw+Math.PI/12);assert.equal(edited.angle,payload.angle-Math.PI/12);
  assert.deepEqual(edited.pins[1],payload.pins[1]);assert.deepEqual(d.open().exportSet(other),otherBefore);
  assert.deepEqual(JSON.parse(text).rows[0].payload,payload);
});

test('conflicts require a decision, Keep skips the whole set and Replace writes exactly the reviewed order',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w,store}=session(d);
  store.importPin(local);store.importPin({...point,enabled:true});store.importPin(watch);store.setAngle(map,2);
  store.importPin({...local,mapId:other});
  const initial=new Map(d.data),localSet=store.exportSet(map),foreign=store.exportSet(other);
  const r=await w.preview(text);assert.equal(r.rows[0].status,'conflict');
  assert.deepEqual(r.rows[0].choices,['keep','replace']);
  await assert.rejects(w.restore(r),/Choose a conflict resolution/);
  await assert.rejects(w.restore(r,decide('copy')),/Choose a conflict resolution/);
  assert.deepEqual(d.data,initial);
  assert.deepEqual(state(await w.restore(r,decide('keep'))),[1,0,1,true]);
  assert.deepEqual(d.data,initial);assert.deepEqual(store.exportSet(map),localSet);
  const again=await w.preview(text);
  assert.deepEqual(state(await w.restore(again,decide('replace'))),[1,1,0,true]);
  assert.equal(d.installs(),1);assert.deepEqual(d.open().exportSet(map),payload);
  assert.deepEqual(d.open().exportSet(other),foreign);
  assert.equal(store.exportPin(map,local.id),null);
  store.update(map,watch.id,{name:'Continued'});assert.equal(d.open().exportPin(map,watch.id).name,'Continued');
  // Normal file import still merges. The exact operation belongs only to the workspace.
  store.importPin(local);store.importSet(map,payload,'replace');
  assert.ok(d.open().exportPin(map,local.id));
});

test('review compares object fields by value and rejects lossy or cross-map packets before staging',async()=>{
  const {text}=await selection(),d=device(),{workspace:w}=session(d);
  const alternate=JSON.parse(text),row=alternate.rows[0];
  row.payload=Object.fromEntries(Object.entries(row.payload).reverse());
  row.payload.pins[0]=Object.fromEntries(Object.entries(row.payload.pins[0]).reverse());
  await w.restore(await w.preview(JSON.stringify(alternate)));
  assert.equal((await w.preview(text)).rows[0].status,'same');
  const before=new Map(d.data);
  for(const mutate of [
    r=>r.id=other,r=>r.payload.mapId=other,r=>r.payload.pins[0].mapId=other,
    r=>r.payload.angle=-1,r=>r.payload.pins.push(r.payload.pins[0]),
    r=>r.payload.pins[0].reach=99999,r=>r.payload.pins[0].yaw=-.25,
    r=>r.payload.pins[0].position.unexpected=11,r=>r.payload.unknown=true]){
    const file=JSON.parse(text);mutate(file.rows[0]);
    await assert.rejects(w.preview(JSON.stringify(file)));
  }
  assert.deepEqual(d.data,before);assert.equal(await w.pending(),null);
});

test('switching maps invalidates a review and a staged restore waits for its own map',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w,view}=session(d);
  const review=await w.preview(text);
  view.map=other;await assert.rejects(w.restore(review),/Open lacks-momentum/);
  assert.equal(await w.pending(),null);assert.equal(d.writes.length,0);
  view.map=map;
  d.hooks.saved=k=>{if(k===journal)view.map=other;};
  await assert.rejects(w.restore(review),/Open lacks-momentum/);
  assert.deepEqual(state(await w.pending()),[1,0,0,true]);assert.equal(d.installs(),0);
  await assert.rejects(w.resume(),/Open lacks-momentum/);
  delete d.hooks.saved;
  const fresh=session(d);assert.deepEqual(state(await fresh.workspace.resume()),[1,1,0,true]);
  assert.deepEqual(d.open().exportSet(map),payload);assert.equal(d.installs(),1);
});

test('an undelivered edit to this map invalidates review, while a foreign edit remains independent',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w,store}=session(d);
  store.importPin(local);const b=d.open(),review=await w.preview(text);
  b.setAngle(map,2);const changed=new Map(d.data);
  await assert.rejects(w.restore(review,decide('replace')),/changed/i);
  assert.deepEqual(d.data,changed);assert.equal(await w.pending(),null);
  const next=session(d).workspace,accepted=await next.preview(text);
  b.setAngle(other,2.5);
  await next.restore(accepted,decide('replace'));
  assert.equal(d.open().angle(other),2.5);assert.deepEqual(d.open().exportSet(map),payload);
});

test('a competing edit at the final owner call cannot slip past an earlier workspace comparison',async()=>{
  const {text}=await selection(),d=device(),{workspace:w,owner,store}=session(d);
  store.importPin(local);const review=await w.preview(text),put=owner.put;
  owner.put=(...args)=>{store.update(map,local.id,{name:'Latest edit'});return put(...args);};
  await assert.rejects(w.restore(review,decide('replace')),/changed/i);
  assert.equal(d.installs(),0);assert.equal(d.open().exportPin(map,local.id).name,'Latest edit');
  const next=session(d).workspace;
  await assert.rejects(next.resume(),/changed/i);
  assert.deepEqual(state(await next.pending()),[1,0,0,true]);
  await next.discard();assert.equal(await next.pending(),null);
  assert.equal(d.open().exportPin(map,local.id).name,'Latest edit');
});

test('an unconfirmed journal leaves every pin untouched, and a rejected pin write can resume on restart',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w}=session(d);
  const review=await w.preview(text);
  d.hooks.skip=k=>k===journal;
  await assert.rejects(w.restore(review),/recovery was not retained/i);
  assert.equal(d.writes.length,0);assert.equal(await w.pending(),null);
  d.hooks.skip=k=>k===area;
  await assert.rejects(w.restore(review),/could not be confirmed/i);
  assert.equal(d.installs(),0);assert.deepEqual(d.open().forMap(map),[]);
  assert.deepEqual(state(await w.pending()),[1,0,0,true]);
  delete d.hooks.skip;
  const next=session(d).workspace;
  await next.resume();assert.equal(await next.pending(),null);
  assert.equal(d.installs(),1);assert.deepEqual(d.open().exportSet(map),payload);
});

for(const stop of ['owner readback','progress marker']){
  test('a restart after an interrupted '+stop+' verifies the committed set without another write',async()=>{
    const {text,payload}=await selection(),d=device(),{workspace:w}=session(d);
    if(stop==='owner readback'){
      d.hooks.saved=k=>{if(k===area)d.hooks.read=id=>{if(id===area)throw Error('Interrupted readback');};};
    }else d.hooks.skip=(k,v)=>k===journal && JSON.parse(v).status?.done===1;
    const r=await w.preview(text);
    await assert.rejects(w.restore(r),/Interrupted readback|recovery was not retained/i);
    delete d.hooks.read;delete d.hooks.saved;delete d.hooks.skip;
    assert.deepEqual(state(await w.pending()),[1,0,0,true]);assert.equal(d.installs(),1);
    const raw=d.data.get(area),next=session(d);
    assert.deepEqual(next.store.exportSet(map),payload);
    assert.deepEqual(state(await next.workspace.resume()),[1,1,0,true]);
    assert.equal(d.data.get(area),raw);assert.equal(d.installs(),1);assert.equal(await next.workspace.pending(),null);
    assert.equal((await next.workspace.preview(text)).rows[0].status,'same');
  });
}

test('resume protects a competing post-commit edit and leaves the selected historical source intact',async()=>{
  const {text,payload}=await selection(),d=device(),{workspace:w}=session(d);
  const old='wf-local-save-v1',value=JSON.stringify({pins:payload});d.data.set(old,value);
  d.hooks.skip=(k,v)=>k===journal && JSON.parse(v).status?.done===1;
  await assert.rejects(w.restore(await w.preview(text)),/recovery was not retained/i);
  delete d.hooks.skip;d.open().update(map,watch.id,{yaw:4});
  const next=session(d).workspace;
  await assert.rejects(next.resume(),/changed/i);
  assert.equal(d.open().exportPin(map,watch.id).yaw,4);assert.equal(d.installs(),1);
  await next.discard();assert.equal(d.data.get(old),value);assert.equal(d.open().exportPin(map,watch.id).yaw,4);
});

test('IndexedDB checkpoint abort after a pin commit recovers without repeating the owner write',async t=>{
  const {IDBFactory,IDBObjectStore}=createRequire(import.meta.url)('fake-indexeddb');
  const factory=new IDBFactory(),d=device(),{text,payload}=await selection();
  const fresh=()=>createWorkspace({factory,storage:d.storage,
    owners:pinWorkspaceOwners({store:d.open(),currentMapId:()=>map})});
  const put=IDBObjectStore.prototype.put;
  let interrupted=false;
  t.after(()=>{IDBObjectStore.prototype.put=put;});
  IDBObjectStore.prototype.put=function(value,id){
    const req=put.call(this,value,id);
    if(!interrupted && this.name==='restore' && id==='status' && value.done===1){
      interrupted=true;this.transaction.abort();
    }
    return req;
  };
  const original=fresh();
  await assert.rejects(original.restore(await original.preview(text)),/interrupted|abort/i);
  assert.ok(interrupted);assert.equal(d.installs(),1);
  assert.deepEqual(d.open().exportSet(map),payload);
  const reopened=fresh();
  assert.deepEqual(state(await reopened.pending()),[1,0,0,true]);
  assert.deepEqual(state(await reopened.resume()),[1,1,0,true]);
  assert.equal(await reopened.pending(),null);assert.equal(d.installs(),1);
});

test('IndexedDB recovery rechecks a later competing pin edit before any earlier remaining write',async()=>{
  const {IDBFactory}=createRequire(import.meta.url)('fake-indexeddb');
  const factory=new IDBFactory(),d=device(),from=device();
  from.open().importPin(watch);d.open().importPin(local);
  const source=new Map([['a','selected first'],['b','selected second'],['c','outside selection']]);
  const target=new Map([['history','prior immutable version']]);
  let interrupt=true;
  // A second fixture owner exercises the actual multi-record workspace journal.
  function workspace(device,entries){
    const fixture={kind:'fixture',
      list:()=>[...entries.keys()].map(id=>({id,label:'Item '+id})),read:id=>entries.get(id)??null,
      validate:value=>assert.equal(typeof value,'string'),put(id,value){
        if(id==='b' && interrupt)throw Error('Interrupted second fixture');
        entries.set(id,value);
      }};
    return createWorkspace({storage:device.storage,factory,owners:[fixture,
      ...pinWorkspaceOwners({store:device.open(),currentMapId:()=>map})]});
  }
  const text=await workspace(from,source).exportText(['fixture/a','fixture/b',key]);
  assert.ok(!text.includes('outside selection'));
  const first=workspace(d,target),review=await first.preview(text);
  await assert.rejects(first.restore(review),/Choose a conflict/);
  assert.equal(target.size,1);assert.equal(await first.pending(),null);
  await assert.rejects(first.restore(review,decide('replace')),/Interrupted second fixture/);
  assert.deepEqual(state(await first.pending()),[3,1,0,true]);
  assert.equal(target.get('a'),source.get('a'));assert.equal(d.installs(),0);
  interrupt=false;d.open().update(map,local.id,{name:'Other tab'});
  const next=workspace(d,target);
  await assert.rejects(next.resume(),/changed/i);
  assert.deepEqual(state(await next.pending()),[3,1,0,true]);
  assert.equal(target.has('b'),false);assert.equal(d.installs(),0);
  assert.equal(d.open().exportPin(map,local.id).name,'Other tab');
  await next.discard();
  assert.equal(target.get('history'),'prior immutable version');assert.equal(target.has('c'),false);
});
