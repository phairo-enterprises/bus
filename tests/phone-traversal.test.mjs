import assert from 'node:assert/strict';
import test from 'node:test';
import {readPhoneTraversal} from '../plate/phone-traversal.js';
import {localAtlasDocument,mergeLocalAtlasPage} from '../plate/phone-atlas-import.js';
import {MOVEMENT_COMPONENTS, compileMovement, spawnPlateBody, stepPlateBody, PLATE_SCALE}
  from '../plate/plate-movement.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

const pt = (t,x,z,mode='walk') => ({t,x,z,mode});
const file = (...segments) => ({schema:'wf.phone.traversal.v1',segments:segments.map(samples=>({samples}))});

test('derived observations fit real native inputs on a turn and a stop', () => {
  const samples = [pt(0,0,0),pt(1000,1500,0),pt(2100,2500,-1700,'run'),pt(3100,2500,-1700,'still')];
  const {legs,maxError} = readPhoneTraversal(file(samples)).segments[0];
  assert.ok(maxError<10);
  const map={platforms:[[-10000,0,20000]],space:{spawnZ:0,minX:-10000,minZ:-10000,maxZ:10000,floor:0,radius:0,solids:[]}};
  const body=spawnPlateBody(0,0,map), plan=compileMovement(MOVEMENT_COMPONENTS.runner);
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
test('Atlas mesh import admits a native local plate and keeps only editor geometry',()=>{
  const part={asset:'shape/mesh',x:0,y:0,z:0,turn:0,color:0x334455,
    mesh:{vertices:[[0,0,0],[29,0,0],[0,29,0]],faces:[[0,1,2]]}};
  const doc={schema:1,id:'tile-1',name:'Local tile',items:[{id:'wall',name:'Wall',parts:[part]}],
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
