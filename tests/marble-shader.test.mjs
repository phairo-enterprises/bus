import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAvatarEyeMesh} from '../plate/gravy-avatar.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const eye=new T.Vector3(),actor={color:0xee9146,lookX:0,lookZ:-1};

function probe(){
  const owned=[],body=createAvatarEyeMesh(T,item=>{owned.push(item);return item;});
  const {material}=body.mesh,camera=new T.PerspectiveCamera();
  function frame(finish,angle=0,phase=.375,speed=.41){
    const current={...actor,marbleFinish:finish,spinAngle:angle,pixelPhase:phase,speedRatio:speed};
    camera.updateMatrixWorld();
    body.update(current,eye,.32,1,camera);
  }
  const shader={...T.ShaderLib.basic,uniforms:{}};
  function compile(){
    material.onBeforeCompile(shader,{capabilities:{isWebGL2:true,maxFragmentUniforms:224}});
    return shader.uniforms;
  }
  return {frame,material,camera,compile,owned};
}

test('turning the local eye and changing finish never allocates a texture or shares the next player’s bindings',()=>{
  const left=probe(),right=probe();
  left.frame('glass',.25);right.frame('glass',.65);
  for(const body of [left,right]){
    assert.equal(body.owned.some(item=>item.isTexture),false);
    assert.equal(body.material.map,null);
  }
  const a=left.compile(),b=right.compile(),rightBasis=[...b.marbleView.value];
  assert.notEqual(a.marbleView.value,b.marbleView.value);
  assert.equal(left.material.customProgramCacheKey(),right.material.customProgramCacheKey());
  const bounds=a.marbleBounds.value,original=bounds.slice();
  left.frame('glass',.25,.85,1);
  assert.ok(!('marbleSpin' in a || 'marbleMarker' in a || 'marbleTrail' in a));
  assert.equal(a.marbleView.value[0],Math.fround(Math.cos(.25)));
  assert.equal(bounds,a.marbleBounds.value);
  assert.deepEqual(bounds,original);
  left.camera.rotation.set(.49,.85,-.02);
  left.frame('glass',.25,.85,1);
  assert.notDeepEqual(bounds,original);
  for(const finish of ['crystal','glass','spiral','glass'])left.frame(finish,.81);
  assert.equal(bounds,a.marbleBounds.value);
  assert.equal(a.marbleCount.value[0],72);
  assert.deepEqual([...b.marbleView.value],rightBasis);
  assert.equal(right.material.map,null);
});

test('projected row bounds cover every spinning ribbon vertex on both halves of the glass',()=>{
  const body=probe();
  for(const finish of ['glass','spiral']){
    body.frame(finish);
    assert.equal(body.material.map,null);
    const uniforms=body.compile();
    const {marbleRing:ring,marbleProfile:profile,marbleBounds:bounds,marbleView:view,marbleCount:count}=uniforms;
    const [rows,faces]=count.value;
    for(const [pitch,yaw,roll] of [[0,0,0],[0,Math.PI/2,0],[-Math.PI/2,0,0],[.4,-.81,1.13],[-.231,1.6,-.78]]){
      body.camera.rotation.set(pitch,yaw,roll,'YXZ');
      body.frame(finish,yaw+roll-pitch);
      const m=view.value;
      for(let row=0;row<rows;row++){
        const direction=row<36?1:-1;
        for(const j of [row%36,row%36+1]){
          const [x,y,z]=ring.value.subarray(3*j,3*j+3);
          for(let p=0;p<=faces;p+=2){
            const width=profile.value[p],side=profile.value[p+1];
            const a=direction*(x*width-z*side),b=direction*(x*side+z*width);
            for(const axis of [0,1]){
              const f=m[axis]*a+m[axis+3]*y+m[axis+6]*b;
              assert.ok(f>=bounds.value[4*row+axis] && -f>=bounds.value[4*row+axis+2]);
            }
          }
        }
      }
    }
  }
});
