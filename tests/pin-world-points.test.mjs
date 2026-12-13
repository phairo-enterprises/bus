import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPinVisibilitySelector} from '../plate/pin-visibility.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('map points keep UV presence, values and independent triangle ownership',()=>{
  const vertices=[
    {x:-3,y:-3,z:20,u:0,v:0},
    {x:3,y:-3,z:20,u:1,v:.75},
    {x:3,y:3,z:20},
    {x:-3,y:3,z:20,u:.25,v:undefined}
  ];
  const part={mesh:{},geometry:{drawRange:{start:0,count:6}},vertices,
    indices:[0,1,2,0,2,3],step:3,paint:[],base:0x3174ca,
    material:{visible:true,side:T.DoubleSide,opacity:.84,transparent:true,depthWrite:false}};
  const read=createPinVisibilitySelector(T);
  const fragments=read({map:{},queryGeometry:()=>[part],
    local:{type:'point',position:{x:0,y:0,z:0}},localHologram:true,localOpacity:1,localExtent:384});
  assert.equal(fragments.length,2);
  for(const f of fragments){
    const start=3*f.primitive;
    assert.deepEqual(f.points,part.indices.slice(start,start+3).map(k=>vertices[k]));
  }
  assert.notEqual(fragments[0].points[0],fragments[1].points[0]);
  assert.notEqual(fragments[0].points[2],fragments[1].points[1]);
  assert.equal(Object.hasOwn(fragments[0].points[2],'u'),false);
  assert.equal(Object.hasOwn(fragments[1].points[2],'v'),true);
});
