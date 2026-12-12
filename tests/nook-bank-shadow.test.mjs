import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {pixelPose} from '../plate/plate-camera.js';
import {plateFloorAt,supportBelow} from '../plate/tectonic-plates.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const map={id:'backup-strats',space:worldSpace};
const branch=worldSpace.plates.find(p=>p.id==='nook-backup-strats-1-fork-2');
// Last recorded step on the apron before walking up the left branch.
const apron=pixelPose({x:131.5,y:1172.003662109375,z:1911.0625,lookX:-.8,lookZ:-.6});
const uphill={x:82,y:1136,z:1860,lookX:-.8,lookZ:-.6};
function point(x,z,drop=0){
  return new T.Vector3(x,-plateFloorAt(branch,x,z)-drop,z);
}

test('both halves of the bank stay visible from the apron and from the branch',()=>{
  const volume=createVisionVolume(T);
  for(const [actor,id] of [[apron,'nook-backup-strats-1-6'],[uphill,branch.id]]){
    assert.equal(supportBelow(map,actor).id,id);
    volume.update(actor,map);
    volume.setWorldNear(-actor.y,true);
    // One A-B-C control and two A-C-D points. Extending A-B-C across
    // the diagonal puts its underside above the second running surface.
    for(const [x,z] of [[20.7,1846],[-75,1743.4],[-49.8,1735.4]]){
      for(const drop of [0,branch.thickness,branch.thickness+1]){
        const p=point(x,z,drop);
        assert.ok(volume.containsField(p));
        const visible=drop<=branch.thickness;
        assert.equal(volume.contains(p),visible,id+' at depth '+drop);
        assert.equal(volume.visibleFrom(volume.origin,p),visible);
        assert.equal(volume.environment.floorShadows.some(group=>
          group.every(plane=>plane.distanceToPoint(p)>0)),!visible);
      }
    }
    assert.ok(volume.floorShadows.length<=3 && volume.floorShadows.every(g=>g.length<=8));
  }
});

test('Canvas keeps an interior patch of the bank and clips the ground behind it',()=>{
  const volume=createVisionVolume(T);
  volume.update(apron,map);
  function fragments(drop){
    const points=[[-75,1743.4],[-49.8,1735.4],[-94.56,1721.96]].map(([x,z],i)=>{
      const p=point(x,z,drop);
      return Object.assign(screenPoint(i===1?70:15,i===2?70:15,1),{
        volume,inside:volume.containsField(p),core:volume.insideCore(p),wx:p.x,wy:p.y,wz:p.z
      });
    });
    let count=0;
    visiblePrimitive(...points,100,100,()=>count++);
    return count;
  }
  assert.ok(fragments(0)>0);
  assert.ok(fragments(branch.thickness)>0);
  assert.equal(fragments(branch.thickness+1),0);
});

test('a reused shadow slot follows a switch to a flat deck and back at the same eye',()=>{
  const volume=createVisionVolume(T);
  const flat={...branch,nookTrack:{...branch.nookTrack,to:[156,1010,1912]}};
  const isolated={space:{plates:[]}},sample=point(-75,1743.4);
  volume.update(uphill,isolated,branch);
  assert.ok(volume.contains(sample));
  const pass=volume.cutGeometry.attributes.position.version;
  volume.update(uphill,isolated,branch);
  assert.equal(volume.cutGeometry.attributes.position.version,pass);
  volume.update(uphill,isolated,flat);
  assert.equal(volume.floorShadowPlanes.length,5);
  volume.update(uphill,isolated,branch);
  assert.ok(volume.contains(sample));
  assert.equal(volume.contains(point(-75,1743.4,9)),false);
});
