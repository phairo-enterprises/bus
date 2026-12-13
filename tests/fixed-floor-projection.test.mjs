import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createAvatarClipPass} from '../plate/plate-render.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const bundle=readFileSync(new URL('../vendor/three-r128.min.js',import.meta.url),'utf8');
// Run the shipped clipping closure and the same closure with the removable
// extension stripped. Count actual transforms without mocking any plane math.
const source=bundle.slice(bundle.indexOf('function vi('),bundle.indexOf('function yi('));
const stock=source.replace(/\/\* MAX r128 fixed floor planes\.[\s\S]*?End MAX r128 fixed floor planes\. \*\//,'');
function clipper(code,materials){
  let transforms=0;
  class Plane extends T.Plane {
    applyMatrix4(...args){transforms++;return super.applyMatrix4(...args);}
  }
  const Clipping=runInNewContext('('+code+')',{Ne:Plane,yt:T.Matrix3,Float32Array,Float64Array});
  const states=new Map(materials.map(m=>[m,{}]));
  return {api:new Clipping(states),state:m=>states.get(m).clippingState,count:()=>transforms};
}

function withClip(isWebGL2,maxFragmentUniforms,check){
  const renderer={clippingPlanes:[],localClippingEnabled:false,capabilities:{isWebGL2,maxFragmentUniforms}};
  const scene=new T.Scene(),lens=new T.PerspectiveCamera();
  const materials=[new T.MeshBasicMaterial(),new T.MeshBasicMaterial(),new T.MeshBasicMaterial()];
  materials[2].userData.voidStars=true;
  for(const m of materials)scene.add(new T.Mesh(new T.BufferGeometry(),m));
  const plane=new T.Plane(new T.Vector3(0,1,0),2);
  const volume={planes:[plane],floorShadows:[[plane]],starShadows:[]};
  createAvatarClipPass(T,renderer,scene,volume)(lens,()=>check(materials,lens,renderer.clippingPlanes));
  for(const m of materials)assert.equal(m.clippingPlanes,null);
  assert.equal(renderer.localClippingEnabled,false);
}

test('only compatible fixed floor arrays opt in, including the separate star bank',()=>{
  for(const [gl2,limit,expected] of [[false,512,false],[true,231,false],[true,232,true]]){
    withClip(gl2,limit,materials=>{
      for(const m of materials)assert.equal(m.clippingPlanes.maxFixedFloor===true,expected);
      assert.notEqual(materials[0].clippingPlanes,materials[2].clippingPlanes);
    });
  }
});

test('reuse keeps the exact r128 material arrays, clipping flags and camera-space planes',()=>{
  assert.notEqual(stock,source);
  withClip(true,512,(materials,lens,world)=>{
    const [a,b,stars]=materials;
    const original=clipper(stock,materials),trial=clipper(source,materials);
    function call(name,...args){
      const old=materials.map(trial.state);
      original.api.uniform.needsUpdate=trial.api.uniform.needsUpdate=false;
      assert.equal(trial.api[name](...args),original.api[name](...args));
      for(const key of ['numPlanes','numIntersection'])assert.equal(trial.api[key],original.api[key]);
      assert.equal(trial.api.uniform.needsUpdate,original.api.uniform.needsUpdate);
      for(const [i,m] of materials.entries()){
        const x=trial.state(m),y=original.state(m);
        assert.equal(x===trial.api.uniform.value,y===original.api.uniform.value);
        if(x){
          assert.deepEqual(Buffer.from(x.buffer),Buffer.from(y.buffer));
          if(old[i] && old[i].length===x.length)assert.equal(x,old[i]);
        }
      }
    }
    const draw=(m,skip=false)=>call('setState',m,lens,skip);
    call('init',world,true,lens);
    draw(a);draw(b);
    assert.equal(trial.count(),original.count()); // Both cold allocations.
    assert.notEqual(trial.state(a),trial.state(b));
    draw(a);draw(b);
    assert.equal(original.count()-trial.count(),32);
    draw(a,true);draw(stars);draw(stars);draw(a);
    for(const pair of [original,trial])pair.state(b).fill(-30);
    draw(b);
    for(const x of [0,-0,.25,-.5]){
      a.clippingPlanes[31].normal.set(x,0,-1);
      a.clippingPlanes[31].constant=x;
      draw(a);draw(b);
      lens.rotation.set(.2,x,-.4);lens.updateMatrixWorld();
      draw(b);draw(a);
    }
    lens.matrixWorldInverse.makeScale(0,3,1);draw(a);draw(b);
    call('beginShadows');draw(a);b.clipShadows=true;draw(b);call('endShadows');
    call('init',[],false,lens);draw(a);
    call('init',world.concat(world),true,lens);draw(a);draw(b);
    const unmarked=a.clippingPlanes.slice();
    a.clippingPlanes=unmarked;
    const before=trial.count();draw(a);draw(a);
    assert.equal(trial.count()-before,64);
    const fresh=clipper(source,materials);
    fresh.api.init(world,true,lens);fresh.api.setState(b,lens,false);
    assert.equal(fresh.count(),world.length+32);
  });
});
