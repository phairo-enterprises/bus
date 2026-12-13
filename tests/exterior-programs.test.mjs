import test from 'node:test';
import assert from 'node:assert/strict';
import {createExteriorPrograms} from '../plate/scene-programs.js';

function rig(){
  const T={REVISION:'128',DoubleSide:2,Material:class {
    onBeforeCompile(){}
    customProgramCacheKey(){return this.onBeforeCompile.toString();}
    dispose(){this.disposed=(this.disposed??0)+1;}
  }};
  const renderer={properties:new WeakMap(),debug:{checkShaderErrors:true},domElement:new EventTarget(),
    getContext(){return {isContextLost:()=>this.lost===true};}};
  const pool=createExteriorPrograms(T,renderer);
  const texture={isTexture:true};
  const shared={value:texture};
  function sample(card=false){
    const m=Object.assign(new T.Material(),card?{isShaderMaterial:true,
      uniforms:{image:{value:texture},depthImage:{value:texture},avatarDepthMap:shared}}:
      {isMeshDistanceMaterial:true,side:T.DoubleSide});
    m.onBeforeCompile=()=>texture;m.customProgramCacheKey=()=>texture.id;
    const p={program:{},cacheKey:card?'card':'distance',usedTimes:1};
    const state={currentProgram:p,programs:new Map([[p.cacheKey,p]]),uniforms:m.uniforms??{map:{value:null}}};
    renderer.properties.set(m,state);
    return {m,p,state};
  }
  return {T,renderer,pool,texture,shared,sample};
}

test('one retiring opaque card and one plain double-sided writer survive only the hidden interval',()=>{
  const {T,pool,sample,shared,texture}=rig(),writer=sample(),card=sample(true);
  assert.equal(pool.retire(card.m,true),false);
  pool.begin(true);
  assert.equal(pool.retire(writer.m),true);
  assert.equal(pool.retire(card.m,true),true);
  assert.equal(pool.retire(sample().m),false);
  assert.equal(pool.retire(sample(true).m,true),false);
  assert.deepEqual(card.state.uniforms,{});
  assert.equal(shared.value,texture);
  for(const item of [writer,card]){
    assert.equal(item.m.onBeforeCompile,T.Material.prototype.onBeforeCompile);
    assert.equal(item.m.customProgramCacheKey,T.Material.prototype.customProgramCacheKey);
    assert.equal(item.p.usedTimes,1);
  }
  pool.finish();pool.begin(false);
  assert.equal(card.m.disposed,undefined);
  pool.finish();pool.clear();pool.dispose();
  assert.equal(card.m.disposed,1);assert.equal(writer.m.disposed,1);
});

test('unsupported, shared, multi-key, uncertain and failed programs retain normal immediate disposal',()=>{
  for(const mutate of [
    ({T})=>T.REVISION='129', ({renderer})=>renderer.debug.checkShaderErrors=false,
    ({renderer})=>renderer.lost=true, ({p})=>p.program=null, ({p})=>p.diagnostics={runnable:false},
    ({p})=>p.usedTimes=2, ({state})=>state.programs.set('alternate',{}),
    ({p})=>p.cacheKey='another', ({state})=>state.uniforms=undefined
  ]){
    for(const card of [false,true]){
      const r=rig(),s=r.sample(card);mutate({...r,...s});r.pool.begin(true);
      assert.equal(r.pool.retire(s.m,card),false);
      if(card)assert.equal(s.m.uniforms.image.value,r.texture);
      r.pool.dispose();assert.equal(s.m.disposed,undefined);
    }
  }
});

test('texture, side, cutout, transparent, and custom-depth guards leave authored inputs intact',()=>{
  for(const [card,mutate] of [
    [false,s=>s.m.alphaTest=.25], [false,s=>s.m.side=0], [false,s=>s.m.map=s.texture],
    [false,s=>s.m.alphaMap=s.texture], [false,s=>s.m.displacementMap=s.texture],
    [false,s=>s.state.uniforms.map.value=s.texture], [false,s=>s.m.isMeshDistanceMaterial=false],
    [true,s=>s.m.transparent=true], [true,s=>s.state.uniforms={}], [true,s=>s.m.isShaderMaterial=false]
  ]){
    const r=rig(),s=r.sample(card);mutate({...r,...s});r.pool.begin(true);
    assert.equal(r.pool.retire(s.m,card),false);
    assert.equal(s.m.onBeforeCompile(),r.texture);
    if(card)assert.equal(s.m.uniforms.image.value,r.texture);
    r.pool.dispose();assert.equal(s.m.disposed,undefined);
  }
});

test('stage reset or teardown during a hidden interval releases both handles exactly once',()=>{
  for(const operation of [r=>r.pool.clear(),r=>r.pool.dispose()]){
    const r=rig(),a=r.sample(),b=r.sample(true);r.pool.begin(true);
    assert.equal(r.pool.retire(a.m),true);assert.equal(r.pool.retire(b.m,true),true);
    operation(r);assert.equal(a.m.disposed,1);assert.equal(b.m.disposed,1);
    r.pool.dispose();assert.equal(a.m.disposed,1);assert.equal(b.m.disposed,1);
  }
});

test('context loss abandons stale handles without driver calls on the lost or restored context',()=>{
  const r=rig(),a=r.sample(),b=r.sample(true);
  r.pool.begin(true);
  assert.equal(r.pool.retire(a.m),true);assert.equal(r.pool.retire(b.m,true),true);
  r.renderer.lost=true;
  r.renderer.domElement.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  assert.equal(r.pool.retire(r.sample().m),false);
  r.renderer.lost=false;
  r.renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));
  const c=r.sample(),d=r.sample(true);
  r.pool.begin(true);
  assert.equal(r.pool.retire(c.m),true);assert.equal(r.pool.retire(d.m,true),true);
  r.pool.dispose();
  assert.equal(a.m.disposed,undefined);assert.equal(b.m.disposed,undefined);
  assert.equal(c.m.disposed,1);assert.equal(d.m.disposed,1);
});
