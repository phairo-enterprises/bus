import test from 'node:test';
import assert from 'node:assert/strict';
import {createMinimapPins} from '../plate/minimap-pins.js';
const mapId='mark-bridge',area='max.minimap-set.v1/'+mapId;
const pin={id:'east',name:'East',mapId,type:'point',position:{x:1250,y:-385,z:100},
  yaw:.23,pitch:0,roll:0,reach:180,enabled:true};
const source={format:'max-minimap-pins',version:1,mapId,angle:.35,pins:[pin]};
function shared(){
  const data=new Map(),storage={get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:key=>data.get(key)??null,setItem:(key,val)=>data.set(key,val),removeItem:key=>data.delete(key)};
  const open=()=>createMinimapPins({storage});
  open().importSet(mapId,source);
  return {data,storage,open};
}

test('an unavailable selected set cannot be mistaken for an empty map and overwritten',()=>{
  const {data,storage,open}=shared(),read=storage.getItem,raw=data.get(area);
  storage.getItem=key=>{if(key===area)throw Error('Storage unavailable');return read(key);};
  const viewer=open();
  assert.throws(()=>viewer.importSet(mapId,{...source,angle:2},'replace'),/unavailable|changed|confirm/i);
  assert.equal(data.get(area),raw);
});

test('an undelivered tombstone in an imported set must survive an old editor',()=>{
  const {data,open}=shared(),a=open(),b=open();
  b.remove(mapId,pin.id);const backup=new Map(data);
  assert.throws(()=>a.update(mapId,pin.id,{enabled:false}),/changed/i);
  assert.deepEqual(data,backup);assert.deepEqual(open().forMap(mapId),[]);
});

test('a changed tab wins after a successful envelope write but before its first readback',()=>{
  const {storage,open}=shared(),a=open(),set=storage.setItem;
  storage.setItem=(key,text)=>{
    set(key,text);storage.setItem=set;
    open().update(mapId,pin.id,{name:'Newer tab'});
  };
  const before=a.exportSet(mapId);
  assert.throws(()=>a.importSet(mapId,{...source,angle:1}),/changed|confirm/i);
  assert.deepEqual(a.exportSet(mapId),before);
  const reopened=open();
  assert.equal(reopened.exportPin(mapId,pin.id).name,'Newer tab');assert.equal(reopened.angle(mapId),1);
});

test('an inaccessible pin on another map does not block this map’s confirmed restoration',()=>{
  const {storage,open}=shared(),a=open(),b=open();
  const other='mark-bridge,annex';
  b.importPin({...pin,mapId:other,name:'Other'});
  const read=storage.getItem,key='max.minimap-pin.v1/'+JSON.stringify([other,pin.id]);
  storage.getItem=k=>{if(k===key)throw Error('Unrelated row unavailable');return read(k);};
  const wanted={...source,angle:1.5};
  assert.equal(a.importSet(mapId,wanted).committed,true);
  storage.getItem=read;
  assert.deepEqual(open().exportSet(mapId),wanted);assert.equal(open().exportPin(other,pin.id).name,'Other');
});

test('a foreign set event cannot clear an already loaded map during a failed read',()=>{
  const {storage,open}=shared(),other='mark-bridge,annex',read=storage.getItem;
  let notify;
  const a=createMinimapPins({storage,events:{addEventListener(_,fn){notify=fn;}}});
  const foreign={...source,mapId:other,pins:[{...pin,mapId:other}]};
  open().importSet(other,foreign);
  storage.getItem=k=>{if(k===area)throw Error('Temporarily unavailable');return read(k);};
  notify({storageArea:storage,key:'max.minimap-set.v1/'+other});
  assert.deepEqual(a.exportSet(other),foreign);assert.deepEqual(a.exportSet(mapId),source);
});

test('a failed read of a replacement event keeps the last confirmed view until retry',()=>{
  const {storage,open}=shared(),read=storage.getItem;
  let notify;
  const a=createMinimapPins({storage,events:{addEventListener(_,fn){notify=fn;}}});
  const newer={...source,angle:.9};open().importSet(mapId,newer);
  storage.getItem=k=>{if(k===area)throw Error('Temporarily unavailable');return read(k);};
  notify({storageArea:storage,key:area});
  assert.deepEqual(a.exportSet(mapId),source);
  storage.getItem=read;
  assert.throws(()=>a.setAngle(mapId,.6),/changed/i);
  notify({storageArea:storage,key:area});
  assert.deepEqual(a.exportSet(mapId),newer);
});

test('a committed replacement with an interrupted readback can be recovered from another tab',()=>{
  const {storage,open}=shared(),original=open(),save=storage.setItem,read=storage.getItem;
  const desired={...source,angle:.62};
  storage.setItem=(key,value)=>{
    save(key,value);
    storage.getItem=k=>{if(k===area)throw Error('Interrupted readback');return read(k);};
  };
  assert.throws(()=>original.importSet(mapId,desired),/Interrupted readback/);
  assert.deepEqual(original.exportSet(mapId),source);
  storage.getItem=read;storage.setItem=save;
  assert.deepEqual(open().exportSet(mapId),desired);
  assert.throws(()=>original.remove(mapId,pin.id),/changed/i);
  assert.deepEqual(open().exportSet(mapId),desired);
});

test('separate pins and angle in one imported epoch remain independently editable before events arrive',()=>{
  const {open}=shared(),second={...pin,id:'west',name:'West',position:{x:190,y:-385,z:-110}};
  open().importSet(mapId,{...source,pins:[pin,second]});
  const a=open(),b=open();
  a.update(mapId,pin.id,{name:'East turn'});b.update(mapId,second.id,{enabled:false});
  a.setAngle(mapId,.42);
  assert.deepEqual(open().exportSet(mapId),{...source,angle:.42,pins:[{...pin,name:'East turn'},{...second,enabled:false}]});
  assert.throws(()=>b.importSet(mapId,source,'replace'),/changed/i);
});
