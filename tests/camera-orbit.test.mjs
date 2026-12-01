import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createCameraAim} from '../plate/camera-aim.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const origin=new T.Vector3();
const tau=2*Math.PI;

function verifyFrame(camera,target) {
  const right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  const up=new T.Vector3(0,1,0).applyQuaternion(camera.quaternion);
  const back=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion);
  const sight=camera.position.clone().sub(target).normalize();
  assert.ok([...camera.quaternion.toArray(),...right.toArray(),...up.toArray(),...back.toArray()].every(Number.isFinite));
  assert.ok(Math.abs(camera.quaternion.lengthSq()-1)<1e-12);
  assert.ok(back.dot(sight)>1-1e-12,'camera still aims at its target');
  assert.ok(new T.Vector3().crossVectors(right,up).dot(back)>1-1e-12,'proper right-handed frame');
  return {right,up,back};
}

test('two full vertical orbits cross exact poles with no roll jump or ground-strafe reversal',()=>{
  const increment=Math.PI/360;
  for(const yaw of [0,.91,Math.PI/2,-2.4]) {
    const camera=new T.PerspectiveCamera(), aim=createCameraAim(T,camera);
    const groundRight=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    let previous;
    for(let i=0;i<=1440;i++) {
      const pitch=i*increment;
      camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
      aim(origin,yaw);
      const frame=verifyFrame(camera,origin);
      assert.ok(frame.right.dot(groundRight)>1-1e-12,'A/D screen-right basis does not flip');
      if(previous)assert.ok(previous.angleTo(camera.quaternion)<increment+1e-7,'continuous through vertical poles');
      if(i===360)assert.ok(frame.up.y<-1+1e-12,'half a turn leaves the image inverted');
      if(i===720 || i===1440)assert.ok(frame.up.y>1-1e-12,'a complete turn restores orientation naturally');
      previous=camera.quaternion.clone();
    }
  }
});

test('first-person sight lines remain continuous through vertical poles in both renderers',()=>{
  const yaw=.73, increment=Math.PI/720;
  for(const eyeOffset of [.35,.20,.33]) {
    const camera=new T.PerspectiveCamera(), aim=createCameraAim(T,camera);
    camera.position.set(17,31,-9);
    const groundRight=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    let previous;
    for(let i=-1440;i<=1440;i++) {
      const pitch=i*increment;
      const target=camera.position.clone().add(new T.Vector3(-Math.sin(yaw)*Math.cos(pitch),
        Math.sin(pitch-eyeOffset),-Math.cos(yaw)*Math.cos(pitch)));
      aim(target,yaw);
      const frame=verifyFrame(camera,target);
      assert.ok(frame.right.dot(groundRight)>1-1e-12);
      if(previous)assert.ok(previous.angleTo(camera.quaternion)<.008,'no 180-degree world-up correction');
      previous=camera.quaternion.clone();
    }
  }
});

test('upright framing matches the previous camera while cinematic target tracking crosses poles',()=>{
  const camera=new T.PerspectiveCamera(), legacy=new T.PerspectiveCamera();
  const aim=createCameraAim(T,camera), yaw=.43;
  for(const pitch of [-1.4,-.5,0,.35,1.4]) {
    camera.position.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch));
    legacy.position.copy(camera.position);legacy.lookAt(origin);
    aim(origin,yaw);
    assert.ok(Math.abs(camera.quaternion.dot(legacy.quaternion))>1-1e-12);
  }
  let previous;
  for(let i=0;i<=1440;i++) {
    const pitch=i*tau/1440;
    camera.position.set(0,Math.sin(pitch),Math.cos(pitch));
    aim(origin,0,true);
    verifyFrame(camera,origin);
    if(previous)assert.ok(previous.angleTo(camera.quaternion)<.005,'cinematic sight-line transport remains continuous');
    previous=camera.quaternion.clone();
  }
});

test('cinematic framing retains a valid orientation when a station temporarily meets its target',()=>{
  const camera=new T.PerspectiveCamera(), aim=createCameraAim(T,camera);
  camera.position.set(0,1,0);aim(origin,0,true);
  verifyFrame(camera,origin);
  const previous=camera.quaternion.clone();
  camera.position.copy(origin);aim(origin,0,true);
  assert.deepEqual(camera.quaternion.toArray(),previous.toArray());
  camera.position.set(0,1,.001);aim(origin,0,true);
  verifyFrame(camera,origin);
  assert.ok(previous.angleTo(camera.quaternion)<.002);
});
