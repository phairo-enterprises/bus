import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {createNearFieldPass} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(t){
  const scene=new T.Scene(),stage=new T.Group(),group=new T.Group();
  const box=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  const eye=new T.Vector3(),lens=new T.PerspectiveCamera(46,16/9,.1,5000);
  box.position.z=-12;group.add(box);stage.add(group);scene.add(stage);
  const frames=[];
  let products=0,target=null,face=0;
  const product=box.matrixWorld.multiplyMatrices;
  box.matrixWorld.multiplyMatrices=function(a,b){products++;return product.call(this,a,b);};
  const renderer={capabilities:{maxCubemapSize:512},xr:{enabled:false},autoClear:true,
    getClearColor(){},getClearAlpha:()=>1,setClearColor(){},clear(){},getRenderTarget:()=>target,
    getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>0,setRenderTarget(t,i=0){target=t;face=i;},
    render(world){
      if(world===scene){
        assert.equal(scene.autoUpdate,false);
        frames.push(['world',...box.matrixWorld.elements,box.matrixWorldNeedsUpdate]);
      }else for(const writer of world.children)frames.push([face,...writer.matrixWorld.elements]);
    }};
  const depth=createAvatarDepth(T,renderer,stage);
  const pass=createNearFieldPass(T,renderer,undefined,stage);
  const capture=world=>depth.capture(eye,5000,null,null,null,world);
  function draw(prepared){
    pass.draw(scene,lens,false,()=>[],null,lens,false,prepared);
    assert.equal(scene.autoUpdate,true);
    assert.equal(target,null);
  }
  t.after(()=>{pass.dispose();depth.dispose();box.geometry.dispose();box.material.dispose();});
  return {scene,stage,group,box,frames,capture,draw,products:()=>products,renderer};
}

test('detached depth and color share exact world products through motion, remounts and cached faces',t=>{
  const baseline=fixture(t),shared=fixture(t);
  for(const f of [baseline,shared]){
    const {scene,stage,box,group}=f;
    for(let i=0;i<8;i++){
      if(i===2){scene.position.x=1;stage.rotation.y=.1;group.position.x=.2;}
      if(i===3){group.visible=false;box.scale.set(2,1,2);}
      if(i===4){group.visible=true;box.matrixAutoUpdate=false;box.matrix.makeTranslation(-1,1,-15);}
      if(i===5)stage.remove(group);
      if(i===6)stage.add(group);
      if(i===7){box.matrixAutoUpdate=true;group.position.z=3;}
      const prepared=f.capture(f===shared?scene:undefined);
      assert.equal(prepared,f===shared?scene:undefined);
      f.draw(prepared);
    }
  }
  assert.deepEqual(shared.frames,baseline.frames);
  assert.equal(shared.frames.filter(([face])=>face==='world').length,8);
  assert.ok(shared.frames.some(([face])=>face===5));
  assert.equal(shared.products(),7);
  assert.equal(baseline.products(),14);
});

test('custom transforms, unknown preview callbacks and unrelated scenes keep independent updates',t=>{
  const {scene,stage,group,box,capture,draw,products,renderer}=fixture(t);
  const foreign=new T.Scene();
  assert.equal(capture(foreign),undefined);
  draw(foreign);
  assert.equal(products(),2);
  const custom=new T.Group();custom.visible=false;stage.add(custom);
  for(const method of ['updateMatrix','updateMatrixWorld','updateWorldMatrix']){
    custom[method]=function(...args){return T.Object3D.prototype[method].apply(this,args);};
    assert.equal(capture(scene),undefined);
    delete custom[method];
  }
  custom.previewRange=()=>[0,1];
  assert.equal(capture(scene),undefined);
  stage.remove(custom);
  const skin=new T.SkinnedMesh(box.geometry,box.material);
  skin.visible=false;stage.add(skin);
  assert.equal(capture(scene),undefined);
  stage.remove(skin);
  scene.matrixAutoUpdate=false;
  assert.equal(capture(scene),undefined);
  scene.matrixAutoUpdate=true;
  const prepared=capture(scene);
  assert.equal(prepared,scene);
  const mount=new T.Group();scene.add(mount);mount.add(stage);
  group.position.x=31;draw(prepared);
  assert.equal(box.matrixWorld.elements[12],31);
  assert.equal(capture(scene),undefined);
  scene.add(stage);
  const ready=capture(scene);
  renderer.render=()=>{throw Error('interrupted');};
  assert.throws(()=>draw(ready),/interrupted/);
  assert.equal(scene.autoUpdate,true);
});
