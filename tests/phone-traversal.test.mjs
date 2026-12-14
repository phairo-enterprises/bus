import {recordedRunner} from '../plate/archived-runner.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {lookupDriveAnchor,readPhoneTraversal} from '../plate/phone-traversal.js';
import {localAtlasDocument,mergeLocalAtlasPage} from '../plate/phone-atlas-import.js';
import {MOVEMENT_COMPONENTS, compileMovement, spawnPlateBody, stepPlateBody, PLATE_SCALE}
  from '../plate/plate-movement.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {appendTrailChunk,listTrailSegments,readTrailSamples} from '../plate/comma-trail-store.js';

const pt = (t,x,z,mode='walk') => ({t,x,z,mode});
const file = (...segments) => ({schema:'wf.phone.traversal.v1',segments:segments.map(samples=>({samples}))});

test('derived observations fit real native inputs on a turn and a stop', () => {
  const samples = [pt(0,0,0),pt(1000,1500,0),pt(2100,2500,-1700,'run'),pt(3100,2500,-1700,'still')];
  const {legs,maxError} = readPhoneTraversal(file(samples)).segments[0];
  assert.ok(maxError<10);
  const map={platforms:[[-10000,0,20000]],space:{spawnZ:0,minX:-10000,minZ:-10000,maxZ:10000,floor:0,radius:0,solids:[]}};
  const body=spawnPlateBody(0,0,map), plan=recordedRunner;
  for (const [i,leg] of legs.entries()) {
    for (let n=0;n<leg.ticks;n++) stepPlateBody(body,{stick:leg.stick},plan,map,10000*PLATE_SCALE);
    const mm=1000/(PLATE_SCALE*unitsPerMetre),target=samples[i+1];
    assert.ok(Math.abs(Math.hypot(body.x*mm-target.x,body.z*mm-target.z)-leg.errorMm)<0.02);
  }
});
test('segments isolate handoffs, unreachable speeds and sub-tick observations', () => {
  const v=file([pt(0,0,0),pt(1,1,1),pt(1001,90000,0,'vehicle'),pt(2001,1000000,0,'run'),
    pt(3001,1001000,0)], [pt(300000,30000000000,0),pt(301000,30000001000,0)]);
  v.handoff={trip:'a'.repeat(32),segment:3,sampleMs:1234,phoneT:1001};
  const out=readPhoneTraversal(v);
  assert.equal(out.handoff.segment,3);
  const legs=out.segments[0].legs;
  assert.match(legs[0].skip,/tick/);
  assert.match(legs[1].skip,/Car/);
  assert.equal(legs[2].breakAfter,true);
  assert.ok(legs[2].errorMm>800000);
  assert.ok(legs[3].errorMm<10);
  assert.ok(out.segments[1].maxError<10);
});
test('phone reader rejects extra fields, malformed chronologies and unbounded coordinates',()=>{
  const first=pt(0,0,0), end=pt(1,0,0);
  for(const invalid of [
    file([first,{...end,lat:0}]),file([first,first]),file([first,{...end,x:Infinity}]),
    { ...file([first]), wifi:[] },{ ...file([first]),handoff:{trip:'wrong'}},
    file([first,{...end,mode:'flying'}]),file([first,{...end,uncertaintyMm:-1}])
  ]) assert.throws(()=>readPhoneTraversal(invalid));
});
test('a GPS-only parking update creates no foot input; confirmed steps replay from the parked origin',()=>{
  const start=43200000;
  const {legs}=readPhoneTraversal(file([pt(start,0,0,'vehicle'),pt(start+500,6800,0,'still'),
    pt(start+1000,7500,0,'walk')])).segments[0];
  assert.match(legs[0].skip,/Waiting for foot/);
  assert.equal(legs[1].t,start+500);
  assert.ok(Math.abs(legs[1].dxMm-700)<10);
});
test('drive and phone handoff joins exact clocks in separate local frames, with bounded archive reads',async()=>{
  const trip='b'.repeat(32), count=0xffffffff, index=2136930321;
  const row={trip,segment:2,next:count,replayNext:count,firstMs:0,lastMs:(count-1)*50};
  const capture=file([pt(10,100,300)],[pt(5010,381,-34,'still'),pt(5510,400,-740)]);
  capture.handoff={trip,segment:2,sampleMs:index*50,phoneT:5010};
  const {handoff,phoneAnchor}=readPhoneTraversal(capture);
  assert.deepEqual(phoneAnchor,{segmentIndex:1,index:0,t:5010,east:381,south:-34,mode:'still'});
  let reads=0;
  async function read(id,segment,i,n) {
    reads++;assert.equal(n,1);assert.equal(id,trip);assert.equal(segment,2);
    return [{tMs:i*50,xMm:7200,yMm:-156,zMm:73}];
  }
  assert.deepEqual(await lookupDriveAnchor(handoff,async()=>[row],read),
    {state:'match',index,count,t:index*50,forward:7200,right:-156,up:73});
  assert.ok(reads<=32);
  reads=0;
  assert.deepEqual(await lookupDriveAnchor({...handoff,sampleMs:index*50+1},async()=>[row],read),{state:'missing'});
  assert.ok(reads<=32);
  reads=0;
  assert.equal((await lookupDriveAnchor(handoff,async()=>[],read)).state,'missing');
  assert.equal((await lookupDriveAnchor(handoff,async()=>[{...row,replayNext:0}],read)).state,'legacy');
  assert.equal(reads,0);
  const unmatched=readPhoneTraversal({...capture,handoff:{...handoff,phoneT:5011}});
  assert.equal(unmatched.phoneAnchor,null);
});
test('the same handoff resolves after local capture import through the native replay store',async()=>{
  if (!globalThis.indexedDB) await import('fake-indexeddb/auto');
  const trip='d0'.repeat(16), segment=11, reference={trip,segment,sampleMs:530,phoneT:1150};
  assert.equal((await lookupDriveAnchor(reference,listTrailSegments,readTrailSamples)).state,'missing');
  const samples=[30,280,530].map(tMs=>({tMs,xMm:350,yMm:-172,zMm:98,yawMrad:0,
    telemetry:{gear:'park',speedMmps:0,pitchMrad:0,standstill:true}}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  assert.deepEqual(await lookupDriveAnchor(reference,listTrailSegments,readTrailSamples),
    {state:'match',index:2,count:3,t:530,forward:350,right:-172,up:98});
});
test('Atlas mesh import admits a native local plate and keeps only editor geometry',()=>{
  const part={asset:'shape/mesh',x:0,y:0,z:0,turn:0,color:0x334455,
    mesh:{vertices:[[0,0,0],[29,0,0],[0,29,0]],faces:[[0,1,2]]}};
  const doc={schema:1,id:'tile-1',name:'Local tile',vertexBudget:3,polygonBudget:1,items:[{id:'wall',name:'Wall',parts:[part]}],
    placements:[{id:'surface',item:'wall',x:0,y:0,z:0,turn:0}]};
  const clean=localAtlasDocument(JSON.stringify({...doc,privateNotes:'unrelated'}));
  assert.deepEqual(clean,doc);
  const expanded=localAtlasDocument(JSON.stringify({...doc,placements:[...doc.placements,{...doc.placements[0],id:'second',z:29}]}));
  assert.equal(mergeLocalAtlasPage(clean,expanded),expanded);
  assert.equal(mergeLocalAtlasPage(expanded,clean),expanded);
  assert.throws(()=>mergeLocalAtlasPage({...clean,name:'Edited local title'},expanded));
  assert.throws(()=>localAtlasDocument(JSON.stringify({...doc,subscriptionId:'online'})));
  assert.throws(()=>localAtlasDocument(JSON.stringify({...doc,placements:[]})));
  assert.throws(()=>localAtlasDocument(JSON.stringify({...doc,items:[{id:'wall',name:'Wall',
    parts:[{...part,mesh:{vertices:part.mesh.vertices,faces:[[0,1,1]]}}]}]})));
});
