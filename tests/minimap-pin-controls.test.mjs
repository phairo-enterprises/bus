import test from 'node:test';
import assert from 'node:assert/strict';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {openMinimapPinControls,acceptPinSet} from '../plate/minimap-pin-controls.js';
import {PIN_REACH_DEFAULT,PIN_REACH_MAX} from '../plate/pin-range.js';

const pose={type:'directional',position:{x:100,y:32,z:400},yaw:.7,pitch:.2,roll:-.1};
function memory(){
  const entries=new Map();
  return {get length(){return entries.size;},key:index=>[...entries.keys()][index],
    getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
}
test('pin set import is one atomic map write, conflict choices preserve unrelated identities',()=>{
  const storage=memory(),store=createMinimapPins({storage});
  const mapId='hub',record={...pose,id:'first',mapId,name:'First'};
  store.importPin(record);store.importPin({...record,mapId:'race'});store.setAngle('race',.9);
  store.importPin({...record,id:'local'});
  const source=createMinimapPins();
  source.importPin({...record,yaw:2});
  source.importPin({...record,id:'second',type:'point',enabled:false});
  source.setAngle(mapId,.42);
  const packet=source.exportSet(mapId),before=store.exportSet(mapId),race=store.exportSet('race');
  let page;
  const open=()=>acceptPinSet({mapId,packet,store,show:next=>page=next,currentMap:()=>mapId,done:()=>{},back:()=>{}});
  open();assert.equal(page.id,'minimap-pin-conflict');assert.deepEqual(store.exportSet(mapId),before);
  page.items.find(key=>key.id==='keep').run();
  assert.equal(store.exportPin(mapId,'first').yaw,pose.yaw);
  assert.equal(store.forMap(mapId).length,3);
  open();page.items.find(key=>key.id==='replace').run();
  const fresh=createMinimapPins({storage});
  assert.equal(fresh.exportPin(mapId,'first').yaw,2);
  assert.equal(fresh.angle(mapId),.42);
  assert.deepEqual(fresh.exportSet('race'),race);
  assert.ok(fresh.importSet(mapId,packet).unchanged);
  const current=fresh.exportSet(mapId);
  assert.throws(()=>fresh.importSet('race',packet),/belongs to hub/);
  assert.throws(()=>fresh.importSet(mapId,{...packet,pins:[...packet.pins,packet.pins[0]]}),/Duplicate/);
  const write=storage.setItem;
  storage.setItem=()=>{throw Error('Quota exceeded');};
  assert.throws(()=>fresh.importSet(mapId,before,'replace'),/Quota/);
  assert.deepEqual(fresh.exportSet(mapId),current);
  assert.deepEqual(createMinimapPins({storage}).exportSet(mapId),current);
  storage.setItem=write;
  fresh.remove(mapId,'first');fresh.update(mapId,'second',{enabled:true});fresh.setAngle(mapId,1.25);
  assert.deepEqual(createMinimapPins({storage}).exportSet(mapId),fresh.exportSet(mapId));
});
test('expired minimap file read cannot change pins or reopen a page',async t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document');
  let input,page,finish;
  const store=createMinimapPins(),mapId='hub';
  const text=new Promise(resolve=>finish=resolve);
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>input={click(){},files:[{text:()=>text}]}}});
  t.after(()=>prior?Object.defineProperty(globalThis,'document',prior):delete globalThis.document);
  openMinimapPinControls({store,pose:()=>({...pose,mapId}),show:next=>page=next,onError:assert.fail});
  page.items.find(k=>k.id==='import-set').run();
  const read=input.onchange();page.onClose();
  finish(JSON.stringify({...store.exportSet(mapId),angle:1}));await read;
  assert.equal(store.angle(mapId),0);
});
test('pin identity, disabled state, edit and display angle survive reload and portable round trips',()=>{
  const storage=memory(),pins=createMinimapPins({storage,makeId:()=>'pin-a'});
  const pin=pins.create('hub',pose);
  pins.setAngle('hub',Math.PI/4);
  assert.equal(pin.reach,PIN_REACH_DEFAULT);
  pins.update('hub',pin.id,{reach:1e6,enabled:false});
  const loaded=createMinimapPins({storage});
  assert.equal(loaded.forMap('hub')[0].reach,PIN_REACH_MAX);
  assert.equal(loaded.forMap('hub')[0].enabled,false);
  assert.deepEqual(loaded.forMap('hub')[0].position,pose.position);
  assert.deepEqual(loaded.forMap('course'),[]);
  assert.ok(Math.abs(loaded.angle('hub')-Math.PI/4)<1e-10);
  const packet=JSON.parse(JSON.stringify(loaded.exportPin('hub',pin.id)));
  const stable=loaded.forMap('hub');
  assert.throws(()=>loaded.importPin({...packet,position:{x:NaN,y:5,z:0}}));
  assert.equal(loaded.forMap('hub'),stable);
  loaded.remove('hub',pin.id);
  assert.deepEqual(createMinimapPins({storage}).forMap('hub'),[]);
  loaded.importPin(packet);
  assert.deepEqual(loaded.exportPin('hub',pin.id),packet);
});
test('edits to independent pins in separate tabs survive an overlapping save',()=>{
  const storage=memory();
  let receive;
  const a=createMinimapPins({storage,makeId:()=>'one',events:{addEventListener(type,fn){receive=fn;}}});
  a.create('hub',pose);
  const b=createMinimapPins({storage,makeId:()=>'two'});
  b.create('hub',{...pose,type:'point'});
  a.update('hub','one',{enabled:false});
  const address=storage.key(1),before=a.revision;
  receive({storageArea:storage,key:address});
  assert.ok(a.revision>before);
  assert.equal(a.forMap('hub').length,2);
  assert.deepEqual(a.forMap('hub'),createMinimapPins({storage}).forMap('hub'));
});
test('the same keyboard places, edits, toggles and removes multiple viewpoints',()=>{
  let next=0,page,position={...pose.position};
  const store=createMinimapPins({makeId:()=>String(++next)}),mapId='hub',map={width:1200};
  openMinimapPinControls({store,pose:()=>({...pose,position,mapId,map}),show:value=>{page=value;},
    back:()=>{},onError:error=>assert.fail(error)});
  const press=id=>{const key=page.items.find(e=>e.id===id);assert.ok(key&&!key.disabled,id);key.run();};
  press('place-directional');press('right');press('larger');page.back();page.back();
  press('place-point');page.back();page.back();
  press('pin-1');
  let [first,second]=store.forMap(mapId);
  assert.equal(first.enabled,false);
  assert.equal(second.type,'point');
  assert.ok(first.yaw>pose.yaw);
  press('rotate-right');assert.ok(store.angle(mapId)>0);
  press('edit');press('pin-1');
  position={x:-8,y:15,z:19};press('move');
  [first]=store.forMap(mapId);
  assert.deepEqual(first.position,position);assert.equal(first.reach,PIN_REACH_DEFAULT*2);assert.equal(first.enabled,false);
  press('position');press('raise');press('east');
  assert.ok(store.forMap(mapId)[0].position.y>position.y);
  assert.deepEqual(store.forMap(mapId)[1].position,second.position);
  page.back();
  press('replace');assert.ok(Math.abs(store.forMap(mapId)[0].yaw-pose.yaw)<1e-10);
  press('delete');assert.deepEqual(store.forMap(mapId),[second]);
});

test('rejected pin writes retain both the displayed set and the durable set',()=>{
  const storage=memory(),store=createMinimapPins({storage,makeId:()=>'a'});
  store.create('hub',pose);
  const before=store.exportSet('hub'),revision=store.revision;
  storage.setItem=storage.removeItem=()=>{};
  assert.throws(()=>store.importSet('hub',{...before,angle:1}),/confirmed/);
  assert.throws(()=>store.update('hub','a',{yaw:2}),/confirmed/);
  assert.throws(()=>store.remove('hub','a'),/confirmed/);
  assert.throws(()=>store.setAngle('hub',2),/confirmed/);
  assert.equal(store.revision,revision);
  assert.deepEqual(store.exportSet('hub'),before);
  assert.deepEqual(createMinimapPins({storage}).exportSet('hub'),before);
});

test('an old editor cannot hide a fresh edit behind a replaced set before the storage event arrives',()=>{
  const storage=memory(),first=createMinimapPins({storage,makeId:()=>'a'});
  first.create('hub',pose);
  const second=createMinimapPins({storage});
  second.importSet('hub',{...second.exportSet('hub'),angle:1});
  const middle=createMinimapPins({storage});
  second.importSet('hub',{...second.exportSet('hub'),angle:2});
  second.update('hub','a',{yaw:3});
  for(const stale of [first,middle]){
    assert.throws(()=>stale.update('hub','a',{name:'Stale'}),/changed/);
    assert.throws(()=>stale.setAngle('hub',0),/changed/);
  }
  assert.deepEqual(createMinimapPins({storage}).exportSet('hub'),second.exportSet('hub'));
});
