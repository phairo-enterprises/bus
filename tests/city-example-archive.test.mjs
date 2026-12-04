import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory} from 'fake-indexeddb';
import {captureCityExample,createCityArchive,verifyCityExample} from '../plate/city-example-archive.js';
import {WORLD_PLACES,worldSpace} from '../plate/world-landmarks.js';

const row={id:'lens-demo',title:'Two routes',destination:'museum-dark-souls',basis:'Source rationale',
  visits:[{id:'museum-dark-souls',label:'Parish'},{id:'museum-halo',label:'Landing'}]};
const place={exampleRow:row};
test('a compilation carries both original playable footprints and survives a round trip on another device',async()=>{
  const a=createCityArchive({indexedDB:new IDBFactory()}),b=createCityArchive({indexedDB:new IDBFactory()});
  const [saved,duplicate]=await Promise.all([a.remember(place),a.remember(place)]);
  assert.equal(saved.sha256,duplicate.sha256);
  assert.equal((await a.list()).length,1);
  assert.equal((await a.list())[0].basis,'Source rationale');
  const exported=JSON.parse(JSON.stringify(await a.get(saved.sha256)));
  assert.ok(exported.payload.visits.every(v=>v.available&&v.slabs.length>10));
  for(const v of exported.payload.visits)assert.deepEqual([v.arrival.x,v.arrival.z],[0,0]);
  await b.importRecord(exported);
  assert.deepEqual(await b.get(saved.sha256),saved);
  exported.payload.visits[0].slabs[0].floor+=1;
  await assert.rejects(b.importRecord(exported),/SHA-256/);
  assert.deepEqual(await b.get(saved.sha256),saved);
});
test('translation and changing attention leave geometry identity intact; changed geometry changes its digest',()=>{
  const captured=captureCityExample(place);
  const places=WORLD_PLACES.map(p=>({...p,arrival:p.arrival?{...p.arrival,x:p.arrival.x+300}:p.arrival,x:p.x+300}));
  const plates=worldSpace.plates.map(s=>({...s,minX:s.minX+300,maxX:s.maxX+300}));
  const scope={places,space:{...worldSpace,plates}};
  const moved=captureCityExample({exampleRow:{...row,usage:100}},scope);
  assert.equal(moved.sha256,captured.sha256);
  plates.find(p=>p.museumId==='museum-halo').floor++;
  assert.notEqual(captureCityExample(place,scope).sha256,captured.sha256);
  assert.equal(verifyCityExample(captured),captured.payload);
});
test('a community mesh retains face geometry in part space and contacts in its own visit frame',()=>{
  const id='community/cut',source={exampleRow:{id:'cut',title:'Cut',destination:id}};
  const part={plateId:id,placement:'p',serial:0,asset:'shape/mesh',turn:0,x:60,y:3,z:80,
    mesh:{vertices:[[0,0,0],[3,0,0],[0,4,4]],faces:[[0,1,2]]},community:{owner:'private'}};
  const space={plates:[],solids:[],roundSolids:[{workshop:id,shape:'triangle',x:61.5,z:82,top:423,bottom:427,
    halfWidth:1.5,halfDepth:2,vertices:[[60,427,80],[63,427,80],[60,423,84]]}]};
  const record=captureCityExample(source,{places:[],workshopParts:[part],space});
  const v=verifyCityExample(record).visits[0];
  assert.deepEqual(v.parts[0].mesh,part.mesh);
  assert.deepEqual(v.roundSolids[0].vertices,[[0,427,0],[3,427,0],[0,423,4]]);
  assert.equal(v.parts[0].community,undefined);
  const localId='private cut',route='workshop/'+encodeURIComponent(localId);
  const localPart={...part,community:undefined,plateId:localId};
  const localRecord=captureCityExample({exampleRow:{id:'practice',title:'Practice',destination:route}},{
    places:[],workshopParts:[localPart],space:{...space,roundSolids:space.roundSolids.map(s=>({...s,workshop:localId}))}});
  assert.equal(verifyCityExample(localRecord).visits[0].roundSolids.length,1);
});
