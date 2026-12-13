import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createNearFieldPass,NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';
import {centerRasterMode,setCenterRaster} from '../plate/plate-display.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function capture(shift=false){
  const camera=new T.PerspectiveCamera(46,16/9,1,393708);
  if(shift)camera.setViewOffset(1920,1080,250,90,1280,720);
  const original=camera.projectionMatrixInverse.clone();
  const scene=new T.Scene(),mesh=new T.Mesh(new T.PlaneGeometry(1600,900),new T.MeshBasicMaterial());
  mesh.position.z=-400;mesh.layers.set(NEAR_FIELD_LAYER);scene.add(mesh);
  const field={primary:new T.Vector3(0,-58.271902769254,-312),radius:348};
  let target=null,inverse,quad;
  const renderer={domElement:{clientWidth:1280,clientHeight:720},autoClear:true,capabilities:{isWebGL2:true},
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},clear(){},
    getDrawingBufferSize:v=>v.set(1280,720),setRenderTarget(t){target=t;},
    render(world,lens){
      if(world!==scene)quad=world.children[0].material;
      else if(target)inverse=lens.projectionMatrixInverse.clone();
    }};
  const pass=createNearFieldPass(T,renderer),mode=centerRasterMode();
  setCenterRaster('standard',false);
  try{
    pass.draw(scene,camera,true,null,field);
    assert.deepEqual(camera.projectionMatrixInverse,original);
    assert.ok(quad && inverse);
    assert.match(quad.fragmentShader,/centerInverse\*vec4\(location\*2\.-1\.,depth-1\.,1\.\)/);
    return {inverse,uniforms:quad.uniforms};
  }finally{
    pass.dispose();mesh.geometry.dispose();mesh.material.dispose();setCenterRaster(mode,false);
  }
}

test('far-relative Center depth preserves the original lens in centered and shifted crops',()=>{
  for(const shifted of [false,true]){
    const {inverse,uniforms}=capture(shifted);
    for(const depth of [0,.5,.99,1-1/16777215,1])for(const x of [-1,.17,1]){
      const before=new T.Vector4(x,-.37,depth*2-1,1).applyMatrix4(inverse);
      const after=new T.Vector4(x,-.37,depth-1,1).applyMatrix4(uniforms.centerInverse.value);
      for(const k of ['x','y','z','w'])assert.ok(Math.abs(before[k]-after[k])<1e-14);
    }
  }
});

// Contracted and split float32 multiply-adds can round differently across
// fragment programs. Compare identical D24 samples across both evaluations.
function count(matrix,uniforms,x,y,d24,contract,rebase){
  const f=Math.fround,m=matrix.elements.map(f),eye=uniforms.centerEyes.value[0].toArray().map(f);
  const madd=(a,b,c)=>contract?f(a*b+c):f(f(a*b)+c);
  const depth=f(d24/16777215),z=rebase?f(depth-1):f(depth*2-1);
  const w=madd(m[11],z,m[15]);
  const X=f(2*f((x+.5)/1280)-1),Y=f(2*f((719.5-y)/720)-1);
  const dx=f(f(f(X*m[0])/w)-eye[0]),dy=f(f(f(Y*m[5])/w)-eye[1]),dz=f(f(m[14]/w)-eye[2]);
  const distance=f(Math.sqrt(madd(dz,dz,madd(dy,dy,f(dx*dx)))));
  const core=f(uniforms.centerPitch.value.x),r=Math.min(1,f(distance/uniforms.centerRadius.value));
  const pitch=f(core/madd(f(core-1),r,1));
  return Math.floor(f(f(uniforms.centerGrid.value.x/Math.max(1,pitch))+.5));
}

test('two depth evaluation orders agree at six reconstructed half-cell boundaries',()=>{
  const {inverse,uniforms}=capture();
  assert.deepEqual(uniforms.centerRegion.value.toArray(),[0,0,1280,720]);
  // Top-origin output coordinates, reconstructed D24 depth and cells per period.
  for(const [x,y,depth,cells] of [
    [746,339,16739340,39],[593,533,16727565,23],[27,493,16734826,57],
    [945,185,16736349,48],[230,478,16735291,46],[442,459,16746086,52]
  ]){
    const pair=(m,z,rebase)=>[false,true].map(fused=>count(m,uniforms,x,y,z,fused,rebase));
    assert.deepEqual(pair(inverse,depth,false),[cells,cells+1]);
    for(let step=-3;step<=3;step++){
      const expected=step>0?cells+1:cells;
      assert.deepEqual(pair(uniforms.centerInverse.value,depth+step,true),[expected,expected]);
    }
  }
});
