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

test('deleting a prior Android pin survives additive replay without leaving a selectable set',()=>{
  const {storage,data,open}=shared();data.clear();
  const saved={...pin,id:'f61303fa-64a3-4807-a51f-036e404272fe',name:'Pin 1'};
  const key='max.minimap-pin.v1/'+JSON.stringify([mapId,saved.id]);
  // Android confirms the old origin on a later launch, filling only absent keys.
  function replay(){if(storage.getItem(key)===null)storage.setItem(key,JSON.stringify(saved));}
  replay();
  const events=new EventTarget(),owner=createMinimapPins({storage,events}),stale=open();
  events.maxAndroid={directCar:true};
  assert.equal(owner.remove(mapId,saved.id),true);
  assert.equal(storage.getItem(key),'null');
  assert.throws(()=>stale.update(mapId,saved.id,{enabled:false}),/changed/i);
  replay();
  assert.deepEqual(open().exportSet(mapId),{...source,pins:[],angle:0});
  assert.equal(open().readStoredSet(mapId),null);
  assert.equal(open().hasStoredSet(mapId),false);
  open().importPin(saved);
  assert.deepEqual(open().exportPin(mapId,saved.id),saved);
});

test('ordinary deletions still remove new, private and non-Android pin rows',()=>{
  const {storage,data}=shared();data.clear();
  const android=new EventTarget(),id='f61303fa-64a3-4807-a51f-036e404272fe';
  android.maxAndroid={directCar:true};
  const open=events=>createMinimapPins({storage,events});
  for(const [map,key,events,fresh,name='Pin 1'] of [[mapId,id,android,true],['private-map',id,android],
      [mapId,'custom-id',android],[mapId,id,android,false,'Custom label'],[mapId,id,new EventTarget()]]){
    const store=open(events);
    store.importPin({...pin,mapId:map,id:key,name});
    assert.equal((fresh?store:open(events)).remove(map,key),true);
    assert.equal(data.size,0);
  }
});

test('only the secure top-level game in an Android WebView marks a prior pin before the native port arrives',()=>{
  const {storage,data}=shared();data.clear();
  const saved={...pin,id:'f61303fa-64a3-4807-a51f-036e404272fe',name:'Pin 1'};
  const key='max.minimap-pin.v1/'+JSON.stringify([mapId,saved.id]);
  const root='https://backupstrats.com/';
  const ua='Mozilla/5.0 (Linux; Android 10; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36';
  for(const [name,agent,href=root,expected=null] of [
    ['mobile',ua,root,'null'],['tablet',ua.replace(' Mobile',''),root,'null'],
    ['Android Chrome',ua.replace('; wv','').replace('Version/4.0 ', '')],
    ['old browser',ua.replace('; wv','')],['other engine',ua.replace('Version/4.0 ','')],
    ['Firefox','Mozilla/5.0 (Android 14; Mobile; rv:126.0) Gecko/126.0 Firefox/126.0'],
    ['Edge',ua.replace('; wv','')+' EdgA/130.0.0.0'],['custom',ua+' OtherApp/1'],
    ['desktop',ua.replace('Android 10','Windows NT 10.0')],['missing',''],
    ['insecure',ua],['child',ua],['foreign',ua,'https://backupstrats.com.example/'],
    ['non-title',ua,root+'plate/'],['desktop fragment',ua,root+'#max-desktop=0']
  ]){
    storage.setItem(key,JSON.stringify(saved));
    const events=Object.assign(new EventTarget(),{location:new URL(href),navigator:{userAgent:agent},isSecureContext:name!=='insecure'});
    events.top=name==='child'?{}:events;
    const store=createMinimapPins({storage,events});
    assert.equal(store.remove(mapId,saved.id),true);
    assert.equal(storage.getItem(key),expected,name);
    assert.equal(events.maxAndroid,undefined);
    assert.equal(data.size,expected?1:0);
  }
});
