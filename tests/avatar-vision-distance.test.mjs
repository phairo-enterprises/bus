import assert from 'node:assert/strict';
import test from 'node:test';
import {createAvatarVision,observedDistance} from '../plate/avatar-vision.js';

test('the panoramic eye and the directional scope retain their range and bearing boundaries',()=>{
  const scope={x:0,y:1,z:0,heading:0,range:5};
  const eye={...scope,halfAngle:Math.PI};
  const rear={x:0,y:4,z:-4};
  assert.equal(observedDistance(rear,scope),Infinity);
  assert.equal(observedDistance(rear,eye),5);
  assert.equal(observedDistance({...rear,y:4.01},eye),Infinity);
  assert.equal(observedDistance({x:5,y:1,z:0},scope),5);
  assert.equal(observedDistance({x:0,y:5,z:0},scope),4);
  assert.equal(observedDistance(rear,{...eye,heading:NaN}),Infinity);

  const retained=createAvatarVision({retentionSeconds:2});
  assert.equal(retained.observe('landmark',rear,[scope,eye],0).distance,5);
  assert.deepEqual(retained.observe('landmark',rear,[scope],1),{visible:true,current:false,distance:5,alpha:.5});
  assert.equal(retained.observe('landmark',rear,[scope],2).visible,false);
});
