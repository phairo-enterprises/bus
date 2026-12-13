import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_SCALE as S,bodyInVoid} from '../plate/plate-movement.js';
import {plateContains} from '../plate/tectonic-plates.js';
import {modelPoint} from '../plate/recovered-terrain.js';
import {standingOn} from '../plate/survey-support.js';
import {captureNativeWindow,nativeGeometry} from '../plate/native-replay-geometry.js';

const hub=sharedJungleWorld(createCourtyardMap(null,true));
const {gravityFluid:fluid}=hub.space;
const c=fluid.chamber,[bend,ridge]=c.extensions;
const pose=([x,y,z])=>({x:x*S,y:y*S,z:z*S,grounded:false});
const at=(map,x,z,y)=>bodyInVoid(map,pose([x,y,z]));
const contacts=[
  [95.854815,-190.957760],[100.70,-195.232],[105.705,-200.229],
  [112.527,-207.089],[115.259,-209.868],[118.166,-212.732]
];
function section(x,z,id){
  const [u,,w]=modelPoint([x,0,z]);
  const f=standingOn(hub.space,u,w,id);
  assert.ok(f,id+' at '+[x,z]);
  return f;
}
const last=pose(section(118.166,-212.732,'s9-cup-04-001'));
const capture=map=>captureNativeWindow(map,hub.space.width,last);
const full=capture(hub);
const saved=JSON.parse(full.layout);
const reopened=data=>nativeGeometry(data,hub.id).map;

test('the R02 ridge contacts and the green bend remain in the measured gravity regions',()=>{
  const copy=reopened(saved);
  const off=sharedJungleWorld(createCourtyardMap(null,false));
  assert.equal(off.space.gravityFluid,null);
  assert.equal(fluid.bottom,430);
  assert.deepEqual(copy.space.gravityFluid.chamber,c);
  for(const [x,z] of contacts){
    const p=section(x,z,'s9-cup-04-001');
    assert.ok(plateContains(ridge,p[0],p[2]));
    assert.equal(bodyInVoid(hub,pose(p)),false);
    assert.equal(bodyInVoid(copy,pose(p)),false);
    assert.equal(bodyInVoid(off,pose(p)),true);
  }
  for(const [x,z,n] of [[121.358,-209.875,1],[117.804,-210.961,3],[116.24,-212.99,5]]){
    const p=section(x,z,'s9-cup-03-00'+n);
    assert.ok(plateContains(bend,p[0],p[2]));
    assert.equal(bodyInVoid(hub,pose(p)),false);
    assert.equal(bodyInVoid(copy,pose(p)),false);
  }
});

test('the bottom stays open, with no extension into the Spiral or remote stone',()=>{
  for(const map of [hub,reopened(saved)]){
    const [x,,z]=section(118.166,-212.732,'s9-cup-04-001');
    assert.ok(plateContains(bend,x,z)&&plateContains(c,x,z));
    assert.equal(at(map,x,z,ridge.bottom),false);
    assert.equal(at(map,x,z,ridge.bottom+1/S),true);
    const [a,,b]=section(121.358,-209.875,'s9-cup-03-001');
    assert.equal(at(map,a,b,bend.bottom),false);
    assert.equal(at(map,a,b,bend.bottom+1/S),true);
    for(const [u,w] of [[600,320],[1000,320],[195,845],[ridge.minX,ridge.minZ],[ridge.maxX,ridge.maxZ]]){
      assert.equal(at(map,u,w,430),false);
      assert.equal(at(map,u,w,430+1/S),true);
    }
    const [hx,,hz]=modelPoint([77,-147.841,-267.082]);
    assert.equal(at(map,hx,hz,430+1/S),true);
  }
});

test('replay retains R9 windows and only reuses matching R10 limits and corners',()=>{
  const prior={raw:full.layout,data:saved};
  const data=structuredClone(saved);
  data.surveyRevision=9;
  delete data.space.gravityFluid.chamber.extensions;
  const old=reopened(data);
  assert.equal(old.space.gravityFluid.chamber.extensions,undefined);
  assert.equal(bodyInVoid(old,last),true);
  assert.equal(bodyInVoid(reopened(saved),last),false);
  const record=p=>captureNativeWindow({...hub,space:{...hub.space,gravityFluid:{...fluid,chamber:p}}},
    hub.space.width,last,prior).layout;
  assert.equal(record(c),full.layout);
  for(const edit of [p=>p[0].bottom++,p=>p[1].bottom++,p=>p[1].corners[0][1]++]){
    const chamber=structuredClone(c);
    edit(chamber.extensions);
    const layout=record(chamber);
    assert.notEqual(layout,full.layout);
    assert.deepEqual(JSON.parse(layout).space.gravityFluid.chamber,chamber);
  }
  for(const edit of [p=>p.pop(),p=>p[0].bottom=430,p=>p[0].minX+=0.5,p=>p[1].corners.pop(),
      p=>p[1].corners[0][1]+=0.1,p=>p[1].corners[0]=p[1].corners[1],p=>p[1].minX--,
      p=>{const a=p[1].corners;[a[1],a[2]]=[a[2],a[1]];}]){
    const altered=structuredClone(saved);
    edit(altered.space.gravityFluid.chamber.extensions);
    assert.throws(()=>reopened(altered),/Invalid native collision geometry/);
  }
  assert.throws(()=>reopened({...saved,surveyRevision:9}),/Invalid native collision geometry/);
});
