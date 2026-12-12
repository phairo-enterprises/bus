import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {preloadCourtyardPrograms} from '../plate/plate-render.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createNearFieldPass} from '../plate/near-field-pass.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(){
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(),volume=createVisionVolume(T);
  scene.add(stage,new T.HemisphereLight(),new T.DirectionalLight());
  const texture=new T.Texture(),geometry=new T.BoxGeometry(1,1,1),owned=[];
  texture.encoding=T.sRGBEncoding;
  const mesh=(params,data,Material=T.MeshBasicMaterial)=>{
    const o=new T.Mesh(geometry,new Material({side:T.DoubleSide,...params}));
    Object.assign(o.userData,data);
    stage.add(o);
  };
  mesh({flatShading:true},{staticGround:true},T.MeshStandardMaterial);
  mesh({map:texture,toneMapped:false},{newsroomChart:true});
  for(let i=0;i<8;i++)mesh({},{staticGround:true,surveySurface:true,spiralBoard:true});
  for(const alphaTest of [.03,0]){
    const label=new T.Sprite(new T.SpriteMaterial({map:texture,depthWrite:false,alphaTest}));
    label.userData.hitUv=[0,1,0,1];
    stage.add(label);
  }
  stage.visible=false;
  const active=[],renderer={autoClear:true,localClippingEnabled:false,clippingPlanes:[new T.Plane()],
    domElement:{addEventListener(){},removeEventListener(){}},
    capabilities:{isWebGL2:true,maxFragmentUniforms:256}};
  const near=createNearFieldPass(T,renderer);
  const run=()=>preloadCourtyardPrograms(T,renderer,scene,stage,camera,volume,
    {setEnabled:value=>active.push(value),patchShader(){}},near.bindRimMaterial,o=>{owned.push(o);return o;});
  return {run,renderer,stage,scene,texture,camera,volume,active,owned};
}

test('opening preloads five clipped programs without source vertices, scene edits or a clear',()=>{
  const {run,renderer,scene,stage,texture,camera,volume,active,owned}=fixture();
  const originals=stage.children.map(o=>[o,o.material,o.geometry,o.material.version,o.material.customProgramCacheKey()]);
  const previous=renderer.clippingPlanes;
  const samples=[];
  renderer.render=(world,view)=>{
    assert.notEqual(world,scene);
    assert.equal(view,camera);
    assert.equal(renderer.autoClear,false);
    assert.equal(renderer.localClippingEnabled,true);
    assert.equal(renderer.clippingPlanes.length,volume.environment.planes.length);
    assert.equal(world.children.filter(o=>o.isLight).length,2);
    for(const o of world.children){
      if(!o.material)continue;
      const m=o.material;
      assert.ok(owned.includes(m) && owned.includes(o.geometry));
      assert.equal(o.frustumCulled,false);
      assert.equal(o.geometry.attributes.position,undefined);
      assert.equal(o.geometry.index,null);
      if(m.vertexColors){
        assert.equal(o.geometry.attributes.color.itemSize,3);
        assert.equal(o.geometry.attributes.color.count,0);
      }
      assert.equal(m.clippingPlanes.length,32);
      assert.equal(m.clipIntersection,true);
      assert.match(m.customProgramCacheKey(),/\/center-rim\/avatar-surface\/[01](\/ground)?(\/barrier)?\/floor:fixed$/);
      if(m.map){
        assert.notEqual(m.map,texture);
        assert.equal(m.map.encoding,texture.encoding);
        assert.ok(owned.includes(m.map));
      }
      samples.push([m.type,m.customProgramCacheKey(),m.alphaTest]);
    }
  };
  assert.ok(run());
  assert.deepEqual(samples.map(r=>r[0]).sort(),['MeshBasicMaterial','MeshBasicMaterial','MeshStandardMaterial','PointsMaterial','SpriteMaterial']);
  assert.equal(samples.filter(([,key])=>key.includes('/ground/')).length,1);
  assert.equal(samples.filter(([,key])=>key.includes('/barrier/')).length,2);
  assert.ok(samples.some(([,key])=>key.startsWith('occupied-plate-points/')));
  assert.equal(samples.find(([type])=>type==='SpriteMaterial')[2],0);
  assert.deepEqual(active,[false,false]);
  assert.equal(stage.visible,false);
  assert.equal(renderer.clippingPlanes,previous);
  assert.equal(renderer.localClippingEnabled,false);
  assert.equal(renderer.autoClear,true);
  for(const [o,m,g,v,k] of originals){
    assert.equal(o.parent,stage);assert.equal(o.material,m);assert.equal(o.geometry,g);
    assert.equal(m.version,v);assert.equal(m.customProgramCacheKey(),k);
  }
  for(const resource of owned)resource.dispose();
});

test('variable clipping skips the preload without allocating resources',()=>{
  const {run,renderer,volume,owned}=fixture();
  renderer.capabilities.isWebGL2=false;
  assert.equal(run(),false);
  renderer.capabilities.isWebGL2=true;
  renderer.capabilities.maxFragmentUniforms=231;
  assert.equal(run(),false);
  renderer.capabilities.maxFragmentUniforms=232;
  volume.environment.floorShadows.push(Array(9).fill(new T.Plane()));
  assert.equal(run(),false);
  assert.equal(owned.length,0);
});

test('a failed preload restores automatic clears, floor clipping and the eye pass',()=>{
  const {run,renderer,active}=fixture(),planes=renderer.clippingPlanes;
  renderer.autoClear=false;
  renderer.render=()=>{throw Error('test program failure');};
  assert.throws(run,/test program failure/);
  assert.equal(renderer.autoClear,false);
  assert.equal(renderer.localClippingEnabled,false);
  assert.equal(renderer.clippingPlanes,planes);
  assert.deepEqual(active,[false,false]);
});
