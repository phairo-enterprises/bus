import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {supportBelow} from '../plate/tectonic-plates.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const world={space:worldSpace};
const actor=(x,z)=>({x,y:430,z,lookX:-1,lookZ:0});
const undercourt=z=>new T.Vector3(-300,-981,z);

test('west bridge hides the same undercourt top from either support while the parallel gap stays open',()=>{
  const volume=createVisionVolume(T);
  for(const [x,expectedSupport] of [[-20,'backup-strats'],[-25,'arcade-west-bridge']]){
    const body=actor(x,64),target=undercourt(64);
    assert.equal(supportBelow(world,body).id,expectedSupport);
    volume.update(body,world);
    assert.equal(volume.containsField(target),true);
    assert.equal(volume.contains(target),false,`buried ground leaked from ${expectedSupport}`);
    for(const observer of [new T.Vector3(160,70,64),new T.Vector3(-160,-1080,150)])
      assert.equal(volume.visibleFrom(observer,target),false);
    for(const y of [-430,-441])
      assert.equal(volume.contains(new T.Vector3(-30,y,64)),true,'bridge retains its top and underside');

    const open=actor(x,91);
    assert.equal(supportBelow(world,open).id,x===-20?'backup-strats':'undercourt-floor');
    volume.update(open,world);
    assert.equal(volume.contains(undercourt(91)),true,'the ray passes beyond the bridge edge');
    volume.update({...open,lookX:1},world);
    assert.equal(volume.contains(undercourt(91)),false,'turning east puts the opening behind the avatar');
  }
});

test('replacing the bridge footprint changes the west sightline while the avatar stays on the court',()=>{
  const volume=createVisionVolume(T),body=actor(-20,64),target=undercourt(64);
  const shortened={space:{...worldSpace,plates:worldSpace.plates.map(plate=>
    plate.id==='arcade-west-bridge'?{...plate,maxZ:60}:plate)}};
  volume.update(body,world);
  assert.equal(volume.contains(target),false);
  volume.update(body,shortened);
  assert.equal(volume.contains(target),true);
  volume.update(body,world);
  assert.equal(volume.contains(target),false);
});

test('Canvas trims a single undercourt line behind both adjoining decks and preserves its open end',()=>{
  const volume=createVisionVolume(T);
  volume.update(actor(-20,64),world);
  // At y=-526, the ray crosses the top deck at 1/7 of its length.
  // Its crossing runs from (-22,64) on the court through the bridge to
  // (-42,92) in the gap. It clears the bridge edge at 23/28 of the line.
  function endpoint(x,z,u){
    const p=new T.Vector3(x,-526,z);
    return Object.assign(screenPoint(10+80*u,50,1),{
      volume,inside:volume.contains(p),core:volume.insideCore(p),wx:x,wy:p.y,wz:z,u,v:0
    });
  }
  const visible=[];
  visiblePrimitive(endpoint(-34,64,0),endpoint(-174,260,1),null,100,100,
    (a,b)=>visible.push([Math.min(a.u,b.u),Math.max(a.u,b.u)]));
  assert.ok(visible.length>0,'the gap must retain part of the line');
  const first=Math.min(...visible.map(([start])=>start));
  assert.ok(Math.abs(first-23/28)<1e-6,`first visible texture coordinate was ${first}`);
  assert.ok(visible.some(([start,end])=>start<1 && Math.abs(end-1)<1e-6));
});
