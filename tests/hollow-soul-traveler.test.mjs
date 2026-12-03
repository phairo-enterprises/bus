import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createHollowSoulTraveler} from '../plate/hollow-soul-traveler.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('only the campaign projection displays the authored traveler and mounted bike',()=>{
  const scene=new T.Scene(),traveler=createHollowSoulTraveler(T,group=>scene.add(group));
  const court={x:32,y:430,z:56};
  const pose={heading:Math.PI/2,seated:false,seatHeading:0};
  const actor={...court,hollowSoulTraveler:pose};
  assert.equal(traveler.update(court,'follow',1),null);
  assert.equal(scene.children.length,0);

  const group=traveler.update(actor,'follow',1);
  const rig=group.getObjectByName('original-neutral-ik-avatar');
  const bike=group.getObjectByName('original-neutral-hover-bike');
  assert.equal(rig.children.filter(mesh=>mesh.isMesh).length,10);
  assert.equal(rig.rotation.y,pose.heading);
  assert.equal(rig.children[1].position.y,1.67);
  assert.deepEqual(group.position.toArray(),[32,-430,56]);
  assert.deepEqual(group.scale.toArray(),[8,8,8]);
  assert.equal(bike.visible,false);

  pose.seated=true;
  pose.seatHeading=-Math.PI/4;
  actor.x=80;
  assert.equal(traveler.update(actor,'close',2),group);
  assert.equal(group.position.x,80);
  assert.equal(rig.rotation.y,pose.seatHeading);
  assert.equal(rig.children[1].position.y,1.52);
  assert.equal(rig.children[1].rotation.y,pose.heading-pose.seatHeading);
  assert.equal(bike.rotation.y,pose.seatHeading);
  assert.equal(bike.visible,true);
  assert.equal(bike.children.filter(mesh=>mesh.isMesh).length,8);
  assert.ok(bike.getObjectByName('neutral-bike-handlebar'));

  for (const [view,zoom] of [['first',1],['follow',5],['close',5],['wide',5]]) {
    assert.equal(traveler.update(actor,view,zoom),null);
    assert.equal(group.visible,false);
  }
  assert.equal(traveler.update(actor,'free',5),group);
  assert.equal(group.visible,true);
  assert.equal(traveler.update(court,'follow',1),null);
  assert.equal(group.visible,false);

  const resources=new Set();
  group.traverse(part=>{if(part.isMesh){resources.add(part.geometry);resources.add(part.material);}});
  let releases=0;
  for (const resource of resources) resource.addEventListener('dispose',()=>{releases++;});
  traveler.dispose();
  traveler.dispose();
  assert.equal(scene.children.length,0);
  assert.equal(releases,resources.size);
});
