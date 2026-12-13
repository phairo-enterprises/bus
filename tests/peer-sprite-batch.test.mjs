import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createNearFieldPass,NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from '../plate/near-field-pass.js';
import {centerRasterMode,setCenterRaster} from '../plate/plate-display.js';
import {createPeerSpriteBatch} from '../plate/peer-sprite-batch.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const shader=T.ShaderLib.sprite.vertexShader;
const sharedShader='attribute vec3 peerViewOrigin;\n'+shader.replace(
  'vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );',
  line=>line+'\nif(gl_InstanceID>0)mvPosition=vec4(peerViewOrigin,1.0);');
const values=(lens,o)=>Float32Array.from(new T.Matrix4().multiplyMatrices(lens.matrixWorldInverse,o.matrixWorld).elements);

function fixture(n=4){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,16/9,.2,30000);
  scene.autoUpdate=false;
  camera.position.set(32751.125,430,320);camera.rotation.y=.154;camera.updateMatrixWorld();
  const material=new T.SpriteMaterial({map:new T.CanvasTexture({}),transparent:false,alphaTest:.25});
  const items=[],calls=[];
  for(let i=0;i<n;i++){
    const root=new T.Group(),object=new T.Sprite(material);
    root.userData.plateOccupant={ghost:false};
    root.position.set(32750+(i%3)*.148,431.25,200+i%3);
    root.add(object);object.scale.set(34,34,1);
    scene.add(root);items.push({object,material,layers:1,near:false,geometry:object.geometry,group:null});
  }
  scene.updateMatrixWorld();
  const pv=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const depth=item=>new T.Vector3().setFromMatrixPosition(item.object.matrixWorld).applyMatrix4(pv).z;
  const opaque=[...items].sort((a,b)=>depth(a)-depth(b) || a.object.id-b.object.id);
  const renderer={capabilities:{isWebGL2:true,precision:'highp',maxAttributes:16},sortObjects:true,
    shadowMap:{enabled:false},xr:{isPresenting:false},renderLists:{get:()=>({opaque})},
    renderBufferDirect(lens,target,g,m,o,group){
      const program={instancing:!!o.isInstancedMesh,vertexShader:shader};
      batch.compile(program,m);
      calls.push({lens,g,m,o,group,program,color:m.colorWrite,depth:m.depthWrite});
    }};
  const batch=createPeerSpriteBatch(T,renderer,m=>m===material);
  function submit(target,lens){
    for(const item of opaque){
      const {object:o,geometry:g,material:m,group}=item;
      o.modelViewMatrix.multiplyMatrices(lens.matrixWorldInverse,o.matrixWorld);
      renderer.renderBufferDirect(lens,target,g,m,o,group);
    }
  }
  const plan=minimum=>batch.plan(items,scene,camera,minimum);
  function paint(draw=plan(),lens=camera){
    calls.length=0;
    if(draw)draw(scene,lens,submit);
    else submit(scene,lens);
    return calls;
  }
  return {batch,camera,scene,items,opaque,renderer,material,plan,paint,submit};
}

test('preserve actual depth order, ties, texture coordinates and origin bits in color and cropped depth',()=>{
  const f=fixture(78),{camera,scene,material,opaque,renderer}=f;
  const direct=renderer.renderBufferDirect,children=[...scene.children];
  const crop=camera.clone();crop.projectionMatrix.premultiply(new T.Matrix4().makeScale(1.6,1.5,1));
  const draw=f.plan();
  const [color]=f.paint(draw);
  material.colorWrite=false;
  const [depth]=f.paint(draw,crop);
  assert.ok(color.color && !depth.color && color.depth && depth.depth);
  assert.equal(depth.lens,crop);
  assert.equal(color.o,depth.o);
  for(const call of [color,depth]){
    assert.ok(call.g.isInstancedBufferGeometry && call.o.isSprite && !call.o.isInstancedMesh);
    const quad=opaque[0].geometry,origin=call.g.attributes.peerViewOrigin;
    assert.equal(call.g.index,quad.index);
    assert.equal(call.g.attributes.position,quad.attributes.position);
    assert.equal(call.g.attributes.uv,quad.attributes.uv);
    assert.equal(call.g.instanceCount,opaque.length);
    assert.equal(call.o.center,opaque[0].object.center);
    assert.equal(call.m,material);
    assert.equal(call.program.instancing,false);
    assert.equal(call.program.vertexShader,sharedShader);
    assert.ok(origin.isInstancedBufferAttribute);
    assert.equal(origin.itemSize,3);assert.equal(origin.meshPerAttribute,1);
    assert.deepEqual(Float32Array.from(call.o.modelViewMatrix.elements),values(call.lens,opaque[0].object));
    for(const [i,{object}] of opaque.entries()){
      assert.deepEqual(origin.array.slice(i*3,i*3+3),values(call.lens,object).slice(12,15));
    }
  }
  assert.equal(renderer.renderBufferDirect,direct);assert.deepEqual(scene.children,children);
  assert.equal(color.o.parent,null);
});

test('fallback when the final list omits, reorders or separates a draw, or a replay changes the view',()=>{
  for(const mutate of [
    f=>f.opaque.splice(1,1),f=>f.opaque.reverse(),f=>f.opaque.splice(1,0,{...f.opaque[1],material:f.material.clone()}),
    f=>f.opaque[1].group={start:0,count:3},f=>f.opaque[1].geometry=f.opaque[1].geometry.clone(),
    f=>f.opaque[1].object.matrixWorld.elements[0]*=-1,f=>f.opaque[1].object.matrixWorld.elements[12]+=2,
    f=>f.camera.matrixWorldInverse.elements[13]+=2,f=>f.camera.layers.mask=8,f=>f.renderer.xr.isPresenting=true,
    f=>f.material.map.onUpdate=()=>{},f=>f.material.transparent=true,f=>f.renderer.capabilities.precision='mediump'
  ]){
    const f=fixture(),draw=f.plan();
    assert.equal(f.paint(draw).length,1);
    mutate(f);
    const calls=f.paint(draw);
    assert.deepEqual(calls.map(c=>c.o),f.opaque.map(i=>i.object),String(mutate));
    assert.ok(calls.every(c=>!c.g.isInstancedBufferGeometry && !c.program.instancing));
  }
});

test('leave near sprites, dots, labels, ghosts, scripted draws and unsupported surfaces on the stock route',()=>{
  for(const mutate of [
    f=>f.renderer.sortObjects=false,f=>f.renderer.shadowMap.enabled=true,f=>f.scene.overrideMaterial=f.material,
    f=>f.scene.autoUpdate=true,f=>f.scene.onBeforeRender=()=>{},f=>f.camera.isArrayCamera=true,
    f=>f.items[1].near=true,f=>f.items[1].layers=8,f=>f.items[1].object.onAfterRender=()=>{},
    f=>f.items[1].object.userData.peerLabel=true,f=>f.items[1].object.parent.userData.plateOccupant.ghost=true,
    f=>f.items[1].object.center.x=.6,f=>f.items[1].object.customDepthMaterial=f.material,
    f=>f.items[1].object=new T.Points(),f=>f.material.opacity=.75,f=>f.material.alphaTest=.03,
    f=>f.material.map=new T.Texture(),f=>f.material.depthWrite=false,f=>f.material.onBuild=()=>{}
  ]){
    const f=fixture(2);mutate(f);assert.equal(f.plan(),undefined,String(mutate));
  }
  for(const cap of [{isWebGL2:false},{precision:'mediump'},{maxAttributes:5},{logarithmicDepthBuffer:true}]){
    const {renderer}=fixture();Object.assign(renderer.capabilities,cap);
    assert.equal(createPeerSpriteBatch(T,renderer,()=>true),undefined);
  }
  const f=fixture();
  assert.equal(createPeerSpriteBatch(T,f.renderer,()=>false).plan(f.items,f.scene,f.camera),undefined);
});

test('failed or skipped submissions preserve dirty uploads, release callbacks and dispose once',()=>{
  const f=fixture(),{renderer,batch,scene,camera}=f;
  const draw=f.plan(),children=[...scene.children],direct=renderer.renderBufferDirect;
  assert.throws(()=>draw(scene,camera,()=>{throw Error('skipped');}),/skipped/);
  assert.deepEqual(scene.children,children);assert.equal(renderer.renderBufferDirect,direct);
  const [{o}]=f.paint();
  const origin=o.geometry.attributes.peerViewOrigin;
  const version=origin.version;
  batch.end();f.paint();assert.equal(origin.version,version);
  const fail=()=>{throw Error('interrupted');};
  renderer.renderBufferDirect=fail;
  assert.throws(()=>f.paint(),/interrupted/);
  assert.deepEqual(scene.children,children);assert.equal(renderer.renderBufferDirect,fail);
  renderer.renderBufferDirect=direct;
  const [first,last]=[f.opaque[0].object,f.opaque.at(-1).object];
  first.matrixWorld.elements[13]+=1;
  const old=last.matrixWorld.elements[13];last.matrixWorld.elements[13]=1e100;
  assert.equal(f.plan(),undefined);
  last.matrixWorld.elements[13]=old;
  f.plan();batch.end();
  assert.equal(f.paint()[0].o,o);
  assert.ok(origin.version>version);
  assert.deepEqual(origin.array.slice(0,3),values(camera,first).slice(12,15));
  let bytes=0,released=0;
  batch.allocations({buffer(kind,arr){assert.equal(kind,'geometry');bytes+=arr.byteLength;}});
  assert.equal(bytes,origin.array.byteLength);
  o.geometry.addEventListener('dispose',()=>released++);
  batch.dispose();batch.dispose();assert.equal(released,1);
});

test('use individual draws for a restored device outside the original capability requirements',()=>{
  for(const change of [{maxAttributes:5},{isWebGL2:false},{logarithmicDepthBuffer:true}]){
    const f=fixture(),draw=f.plan();
    f.renderer.capabilities={...f.renderer.capabilities,...change};
    assert.equal(f.paint(draw).length,f.opaque.length);
    assert.equal(f.plan(),undefined);
  }
});

test('reject incomplete render-list slots and stale replay masks or geometry',()=>{
  for(const mutate of [
    f=>f.rows.unshift(undefined),f=>delete f.rows[1],f=>f.rows[1]=null,f=>f.rows[1].id=-1,
    f=>f.renderer.renderLists=null,f=>f.renderer.renderLists.get=null,
    f=>{f.opaque[1].object.layers.mask=0;f.opaque.splice(1,1);},
    f=>{f.opaque[1].object.parent.visible=false;f.opaque.splice(1,1);},
    f=>{const slot=f.opaque[1];slot.object.geometry=slot.geometry=slot.geometry.clone();}
  ]){
    const f=fixture(),draw=f.plan();
    f.rows=f.opaque.map(slot=>({...slot,id:slot.object.id}));
    f.renderer.renderLists.get=()=>({opaque:f.rows});
    mutate(f);
    assert.deepEqual(f.paint(draw).map(c=>c.o),f.opaque.map(slot=>slot.object),String(mutate));
  }
});

test('release inside a submit unlinks the carrier and invalidates the pending depth replay',()=>{
  const f=fixture(),draw=f.plan(),children=[...f.scene.children],direct=f.renderer.renderBufferDirect;
  const [{o}]=f.paint(draw);
  let released=0;
  o.geometry.addEventListener('dispose',()=>{assert.equal(o.parent,null);released++;});
  draw(f.scene,f.camera,()=>f.batch.dispose());
  assert.equal(f.renderer.renderBufferDirect,direct);
  assert.equal(released,1);
  assert.equal(f.paint(draw).length,f.opaque.length);
  assert.deepEqual(f.scene.children,children);
});

test('ordinary warmup and grouped origins share a stock sprite program',()=>{
  const f=fixture(),{renderer,material,batch}=f;
  const pass=createNearFieldPass(T,renderer);
  try{
    const warm=new T.SpriteMaterial({map:new T.CanvasTexture({}),transparent:false,alphaTest:.25});
    for(const m of [warm,material]){
      pass.bindRimMaterial(m);
      const enqueued={vertexShader:shader,fragmentShader:'void main(){}',uniforms:{},instancing:false};
      m.onBeforeCompile(enqueued,renderer);
      assert.equal(enqueued.vertexShader,sharedShader);
    }
    assert.equal(warm.customProgramCacheKey(),material.customProgramCacheKey());
    assert.equal(f.paint()[0].program.vertexShader,sharedShader);
    for(const [m,source,instancing] of [
      [warm,'void main(){}',false],[new T.MeshBasicMaterial(),shader,false],[warm,shader,true]
    ]){
      const program={vertexShader:source,instancing};
      batch.compile(program,m);
      assert.equal(program.vertexShader,source);
    }
  }finally{pass.dispose();batch.dispose();}
});

test('draw ranges, unfamiliar attributes, projective origins and replaced buffers retain individual submissions',()=>{
  for(const mutate of [
    g=>g.setDrawRange(0,3),g=>g.setDrawRange(3,Infinity),g=>g.addGroup(0,3,0),
    g=>g.isInstancedBufferGeometry=true,g=>g.setAttribute('peerViewOrigin',new T.BufferAttribute(new Float32Array(12),3)),
    g=>g.setAttribute('instanceMatrix',new T.BufferAttribute(new Float32Array(16),16))
  ]){
    const f=fixture(),g=f.items[0].geometry.clone();
    for(const row of f.items)row.geometry=row.object.geometry=g;
    mutate(g);assert.equal(f.plan(),undefined,String(mutate));
  }
  for(const mutate of [
    g=>g.setDrawRange(0,3),g=>g.setIndex(g.index.clone()),
    g=>g.setAttribute('uv',g.clone().attributes.uv),g=>g.setAttribute('position',g.clone().attributes.position)
  ]){
    const f=fixture(),g=f.items[0].geometry.clone();
    for(const row of f.items)row.geometry=row.object.geometry=g;
    const draw=f.plan();
    mutate(g);
    assert.equal(f.paint(draw).length,f.opaque.length,String(mutate));
  }
  const f=fixture(),object=f.opaque[1].object;
  object.matrixWorld.elements[15]=.5;
  assert.equal(f.plan(),undefined);
  object.matrixWorld.elements[15]=1;
  const draw=f.plan();
  object.matrixWorld.elements[15]=.25;
  assert.equal(f.paint(draw).length,f.opaque.length);
});

test('grow the private instance buffer and leave the shared quad alive across attribute revisions and disposal',()=>{
  const f=fixture(101),all=f.opaque.slice(),source=all[0].geometry.clone();
  for(const row of all)row.geometry=row.object.geometry=source;
  const {index,attributes:{position,uv}}=source;
  const set=n=>{
    f.items.splice(0,f.items.length,...all.slice(0,n));
    f.opaque.splice(0,f.opaque.length,...all.slice(0,n));
  };
  set(64);
  const [{g:first}]=f.paint(f.plan(64)),released=[];
  const probe=({target:g})=>{
    assert.equal(g.index,null);assert.ok(!g.attributes.position && !g.attributes.uv);
    released.push(g.attributes.peerViewOrigin.count);
  };
  first.addEventListener('dispose',probe);
  const origin=first.attributes.peerViewOrigin,version=origin.version;
  index.needsUpdate=true;
  (position.data??position).needsUpdate=true;
  (uv.data??uv).needsUpdate=true;
  f.material.map.needsUpdate=true;
  const [{g:next}]=f.paint(f.plan(64));
  assert.equal(next,first);assert.equal(origin.version,version);
  assert.equal(next.index,index);assert.equal(next.attributes.position,position);assert.equal(next.attributes.uv,uv);
  set(101);
  const [{g:large}]=f.paint(f.plan(64));
  assert.notEqual(large,first);assert.equal(large.instanceCount,101);
  assert.ok(large.attributes.peerViewOrigin.count>=101);
  large.addEventListener('dispose',probe);
  f.batch.dispose();
  assert.deepEqual(released,[100,101]);
  assert.equal(source.index,index);assert.equal(source.attributes.position,position);assert.equal(source.attributes.uv,uv);
  assert.ok(!source.attributes.peerViewOrigin);
});

function nearField(n,alter=()=>{},passes){
  const f=fixture(n),{scene,camera,renderer,material,opaque}=f;
  const trigger=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial());
  trigger.position.set(0,0,-10).applyMatrix4(camera.matrixWorld);
  trigger.layers.set(NEAR_FIELD_LAYER);scene.add(trigger);
  const region={primary:camera.position.clone(),radius:400},draws=[];
  let target=null;
  Object.assign(renderer,{domElement:{clientWidth:1280,clientHeight:720},autoClear:true,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},clear(){},
    getDrawingBufferSize:v=>v.set(1280,720),setRenderTarget(t){target=t;},
    render(world,lens){
      if(world!==scene || (!passes && lens.layers.mask!==1))return;
      if(passes)renderer.renderLists.get=()=>({opaque:opaque.filter(row=>row.object.layers.test(lens.layers))});
      for(const {object:o,geometry:g,material:m,group} of opaque){
        if(!o.visible || !o.layers.test(lens.layers))continue;
        o.onBeforeRender(renderer,world,lens,g,m,group);
        o.modelViewMatrix.multiplyMatrices(lens.matrixWorldInverse,o.matrixWorld);
        renderer.renderBufferDirect(lens,world,g,m,o,group);
        o.onAfterRender(renderer,world,lens,g,m,group);
      }
    },
    renderBufferDirect(lens,world,g){
      const count=g.isInstancedBufferGeometry?g.instanceCount:1;
      if(passes)passes.push([lens.layers.mask,count]);
      else draws.push(count);
    }
  });
  material.userData.centerPeerMaterial=()=>{throw Error('unexpected sample');};
  alter(f);
  const pass=createNearFieldPass(T,renderer),mode=centerRasterMode();
  setCenterRaster('standard',false);
  try{
    for(const m of new Set(opaque.map(item=>item.material)))pass.bindRimMaterial(m);
    pass.draw(scene,camera,true,undefined,region,camera,false);
    assert.equal(target,null);assert.equal(camera.layers.mask,1);
    if(!passes)assert.equal(draws.reduce((a,b)=>a+b,0),n);
    return draws;
  }finally{pass.dispose();setCenterRaster(mode,false);}
}

test('ordinary billboards and a contiguous material run must both reach 64 in the actual near-field pass',()=>{
  assert.equal(nearField(63).length,63);
  assert.deepEqual(nearField(64),[64]);
  function second({opaque,material}){
    const row=opaque.at(-1),m=material.clone();
    m.userData.centerPeerMaterial=material.userData.centerPeerMaterial;
    row.material=row.object.material=m;
  }
  assert.equal(nearField(64,second).length,64);
  assert.deepEqual(nearField(65,second),[64,1]);
  let callbacks=0;
  assert.equal(nearField(65,({opaque})=>{
    opaque[32].object.onBeforeRender=()=>callbacks++;
  }).length,65);
  assert.equal(callbacks,1);
  assert.deepEqual(nearField(65,({opaque})=>{
    opaque.at(-1).object.onAfterRender=()=>callbacks++;
  }),[64,1]);
  assert.equal(callbacks,2);
  assert.equal(nearField(64,({material})=>{material.onBeforeCompile=()=>{};}).length,64);
});

const fields={near:1<<NEAR_FIELD_LAYER,rim:1<<NEAR_RIM_LAYER};
function nearCrowd(count,crossing,ordinary=0,alter=()=>{}){
  const passes=[];
  nearField(count+ordinary,f=>{
    const {items,camera,opaque,scene}=f;
    for(const [i,{object}] of items.entries()){
      if(i>=count)continue;
      object.layers.set(NEAR_FIELD_LAYER);
      object.parent.position.z=camera.position.z-(i<crossing?384:120);
    }
    alter(f);
    scene.updateMatrixWorld(true);
    const depth=({object:o})=>new T.Vector3().setFromMatrixPosition(o.matrixWorld).project(camera).z;
    opaque.sort((a,b)=>depth(a)-depth(b) || a.object.id-b.object.id);
  },passes);
  return passes;
}

test('near crop and full or partial rim keep the same actor count on each pass',()=>{
  const {near,rim}=fields;
  assert.deepEqual(nearCrowd(64,0),[[near,64]]);
  assert.deepEqual(nearCrowd(100,100),[[near,100],[rim,100]]);
  assert.deepEqual(nearCrowd(100,94),[[near,100],[rim,94]]);
  assert.deepEqual(nearCrowd(100,2),[[near,100],[rim,1],[rim,1]]);
  assert.equal(nearCrowd(63,63).length,126);
  // The ordinary plan must remain available for the cropped glass replay.
  const mixed=nearCrowd(64,64,64);
  assert.deepEqual(mixed[0],[1,64]);
  assert.equal(mixed.length,129);
  assert.ok(mixed.slice(1).every(([mask,n])=>(mask===near || mask===rim) && n===1));
  let callbacks=0;
  const scripted=nearCrowd(64,64,0,f=>{f.items[1].object.onBeforeRender=()=>callbacks++;});
  assert.equal(scripted.length,128);assert.equal(callbacks,2);
});

test('the rim rechecks final order, camera, transforms and masks after a near crop',()=>{
  const {near,rim}=fields;
  for(const change of [
    f=>f.camera.layers.mask=1,
    f=>f.opaque.reverse(),
    f=>f.opaque[5].object.layers.mask=near,
    f=>f.opaque[5].object.matrixWorld.elements[13]++,
    f=>f.opaque[5].object.parent.userData.plateOccupant.ghost=true,
    f=>f.material.transparent=true
  ]){
    const f=fixture(64);
    f.camera.layers.mask=near;
    for(const item of f.items){
      Object.assign(item,{near:true,original:near,layers:near|rim,spanning:true});
      item.object.layers.mask=near|rim;
    }
    const draw=f.batch.plan(f.items,f.scene,f.camera,64,fields);
    assert.ok(draw);
    const crop=f.camera.clone();crop.projectionMatrix.premultiply(new T.Matrix4().makeScale(1.6,1.5,1));
    const [call]=f.paint(draw,crop);
    const data=call.g.attributes.peerViewOrigin;
    for(const [i,{object}] of f.opaque.entries())
      assert.deepEqual(data.array.slice(i*3,i*3+3),values(crop,object).slice(12,15));
    f.camera.layers.mask=rim;
    assert.equal(f.paint(draw).length,1);
    change(f);
    assert.deepEqual(f.paint(draw).map(c=>c.o),f.opaque.map(row=>row.object),String(change));
    f.batch.dispose();
  }
});

test('a partial rim cannot start alone or revive a released near carrier',()=>{
  const f=fixture(65),{near,rim}=fields;
  for(const [i,item] of f.items.entries()){
    const layers=i===0?near:near|rim;
    Object.assign(item,{near:true,original:near,layers,spanning:i!==0});
    item.object.layers.mask=layers;
  }
  const plan=()=>f.batch.plan(f.items,f.scene,f.camera,64,fields);
  f.camera.layers.mask=rim;
  assert.equal(plan(),undefined);
  f.camera.layers.mask=near;
  const draw=plan();
  assert.equal(f.paint(draw).length,1);
  draw(f.scene,f.camera,()=>f.batch.dispose());
  f.camera.layers.mask=rim;
  assert.equal(plan(),undefined);
  f.batch.allocations({buffer(){assert.fail('disposed carrier reallocated');}});
});
