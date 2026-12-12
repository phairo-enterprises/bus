import test from 'node:test';
import assert from 'node:assert/strict';
import {createRaceRecords} from '../plate/race-records.js';
import {createSpiralChallenges} from '../plate/spiral-challenge-store.js';
import {createSpiralPortals,routeFromCode} from '../plate/spiral-portals.js';
import {spiralPlates} from '../plate/dev-spiral-path.js';
import {plateFloorAtFixed} from '../plate/tectonic-plates.js';
import {PLATE_SCALE as scale} from '../plate/plate-movement.js';

const code='1,600,320>2,940,320',other='1,640,320>1,712,320',course='spiral/'+other;
function fixture(){
  const data=new Map(),plates=spiralPlates.slice(0,3).map(p=>structuredClone(p));
  const store={get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const catalog=createSpiralChallenges(store,()=>({id:'backup-strats',space:{plates}}));
  const row=catalog.save({name:'Two supports',code}),[key]=data.keys();
  return {catalog,data,key,plates,row,store};
}

test('a changed native floor at the second endpoint is incompatible even with unchanged bounding coordinates',()=>{
  const {catalog,plates,row}=fixture(),p=plates[1],at=routeFromCode(code).to;
  const height=()=>plateFloorAtFixed(p,at.x*scale,at.z*scale,scale),prior=height();
  p.nookTrack={from:[0,110,0],to:[0,180,0]};
  assert.notEqual(height(),prior);
  assert.throws(()=>catalog.open(row.id),/Changed Dev Spiral surface on level 2/);
  assert.throws(()=>catalog.route(code,row),/level 2/);
});

test('an ambiguous support is rejected and a change to an unrelated surface is harmless',()=>{
  const {catalog,plates,row}=fixture();
  plates[2].floor+=1;assert.deepEqual(catalog.open(row.id),row);
  plates.push({...plates[0],floor:1});
  assert.throws(()=>catalog.open(row.id),/surface on level 1/);
});

test('challenge import rejects non-string environment digests and non-array support references before storage',()=>{
  const {store,data,row,plates}=fixture();data.clear();
  const catalog=createSpiralChallenges(store,()=>({id:'backup-strats',space:{plates}}));
  assert.throws(()=>catalog.importDefinition({...row,environment:{mapId:'backup-strats',revision:[row.environment.revision]}}),/Invalid/);
  assert.throws(()=>catalog.importDefinition({...row,surfaces:{...row.surfaces}}),/Invalid/);
  assert.throws(()=>catalog.importDefinition({...row,surfaces:[...row.surfaces,row.surfaces[0]]}),/Invalid/);
  assert.equal(data.size,0);
});

test('failed verification restores exact prior bytes including whitespace and never claims confirmation',()=>{
  const {catalog,data,row,key,store}=fixture(),pretty=JSON.stringify(row,null,2)+'\n';data.set(key,pretty);
  let lost=false;const write=store.setItem;
  store.setItem=(k,v)=>{write(k,v);lost=true;};
  store.getItem=k=>{if(lost){lost=false;throw Error('busy');}return data.get(k)??null;};
  assert.throws(()=>catalog.save({...row,name:'Pending'}),/unconfirmed/);
  assert.equal(data.get(key),pretty);
});

test('a competing revision survives a readback error without being overwritten by rollback',()=>{
  const {catalog,data,row,key,store}=fixture();
  const competitor=JSON.stringify({...row,name:'Other window',revision:row.revision+1});
  let lost=false;const write=store.setItem;
  store.setItem=(k,v)=>{write(k,v);lost=true;};
  store.getItem=k=>{if(lost){lost=false;data.set(k,competitor);throw Error('busy');}return data.get(k)??null;};
  assert.throws(()=>catalog.save({...row,name:'Pending'}),/unconfirmed|changed/);
  assert.equal(data.get(key),competitor);
});

test('interrupted reads during save are reported as session-only and the old entry remains usable',()=>{
  const {catalog,data,row,key,store}=fixture(),read=store.getItem,original=data.get(key);
  store.getItem=()=>{throw Error('blocked');};
  assert.throws(()=>catalog.save({...row,name:'Pending'}),/session.only/i);
  store.getItem=read;assert.equal(data.get(key),original);assert.deepEqual(catalog.open(row.id),row);
});

test('a dropped faster Spiral result keeps the retained best until a confirmed retry',()=>{
  const {store}=fixture(),r=createRaceRecords(store),write=store.setItem;
  r.set(course,170);assert.equal(r.retained(course),true);store.setItem=()=>{};
  r.set(course,140);assert.equal(r.get(course),140);assert.equal(r.retained(course),false);
  assert.equal(createRaceRecords(store).get(course),170);
  store.setItem=write;r.set(course,190);
  assert.equal(createRaceRecords(store).get(course),140);assert.equal(r.retained(course),true);
});

test('a retained time and link do not mask failed point visits on completion',()=>{
  const {store}=fixture(),write=store.setItem;
  store.setItem=(k,v)=>{if(!k.includes('/visit/'))write(k,v);};
  const finished=[],portals=createSpiralPortals(store,createRaceRecords(store),row=>finished.push(row));
  const route=routeFromCode(other);portals.arm(route);portals.step(route.from,1,6,0,0);portals.step(route.to,1,18,0,0);
  assert.equal(portals.bestRetained(other),true);assert.equal(portals.sessionOnly,true);
  assert.equal(finished.length,1);assert.equal(finished[0].sessionOnly,true);
  const next=createSpiralPortals(store,createRaceRecords(store));
  assert.equal(next.visitedCount,0);assert.equal(next.codes()[0].code,other);assert.equal(next.best(other),12);
});

test('selected challenge staging is read-only, rechecks conflicts and strips unrelated progress',()=>{
  const {catalog,data,key,row}=fixture();data.clear();
  const input={...row,attempt:{ticks:1},earned:true,best:1,portals:[1],rewardId:'invalid'};
  const staged=catalog.stageImport(input);
  assert.equal(staged.status,'new');assert.deepEqual(staged.row,row);assert.equal(data.size,0);
  const newer={...row,name:'Newer',revision:row.revision+1};data.set(key,JSON.stringify(newer));
  assert.equal(catalog.stageImport(row).status,'conflict');
  assert.throws(()=>catalog.importDefinition(staged.row),/different challenge revision/);
  assert.deepEqual(catalog.open(row.id),newer);assert.equal(data.size,1);
  data.clear();catalog.importDefinition(staged.row);
  assert.equal(catalog.stageImport(row).status,'same');assert.deepEqual(catalog.exportDefinition(row.id),row);
  assert.deepEqual([...data],[[key,JSON.stringify(row)]]);
});

test('new definitions do not overwrite an intervening save between staging and retention',()=>{
  const {catalog,store,row,key,data}=fixture();data.clear();
  const peer=JSON.stringify({...row,name:'Independent edit'});
  const original=store.getItem;let reads=0;
  store.getItem=k=>{if(++reads===2)data.set(key,peer);return original(k);};
  assert.throws(()=>catalog.importDefinition(row),/changed/);
  assert.equal(data.get(key),peer);
});

test('the exact loaded definition guards save and export across same-number revision conflicts',()=>{
  const {catalog,data,row,key}=fixture(),peer={...row,name:'Other retained route'};
  data.set(key,JSON.stringify(peer));
  assert.equal(catalog.retained(row),false);
  assert.throws(()=>catalog.exportDefinition(row.id,row),/changed/);
  assert.throws(()=>catalog.save({...row,code:other},row),/changed/);
  assert.deepEqual(catalog.open(row.id),peer);assert.equal(catalog.retained(peer),true);
});

test('a stale verification read cannot leave an unconfirmed replacement saved underneath the editable draft',()=>{
  const {catalog,data,row,key,store}=fixture(),before=data.get(key);
  const read=store.getItem,write=store.setItem;let lag=false;
  store.setItem=(k,v)=>{write(k,v);lag=true;};
  store.getItem=k=>{if(lag){lag=false;return before;}return read(k);};
  assert.throws(()=>catalog.save({...row,name:'Unconfirmed'}),/unconfirmed/);
  assert.equal(data.get(key),before);assert.deepEqual(catalog.open(row.id),row);
});

test('a stale read on first import keeps no invisible challenge and a later retry succeeds',()=>{
  const {catalog,data,row,store}=fixture();data.clear();
  const read=store.getItem,write=store.setItem;let lag=false;
  store.setItem=(k,v)=>{write(k,v);lag=true;};
  store.getItem=k=>{if(lag){lag=false;return null;}return read(k);};
  assert.throws(()=>catalog.importDefinition(row),/unconfirmed/);
  assert.equal(data.size,0);store.setItem=write;
  assert.deepEqual(catalog.importDefinition(row),row);assert.equal(data.size,1);
});
