import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createCourtBatches} from '../plate/court-batches.js';
import {addNookTrackDetails} from '../plate/nook-track-view.js';
import {nookTrackPlates} from '../plate/nook-tracks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const packed=root=>root.children.filter(m=>m.name==='Resident court surfaces');
function fixture(t,count=0){
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(65,1,.1,20000);
  scene.add(stage);camera.updateMatrixWorld();
  const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true});
  const items=Array.from({length:count},(_,i)=>{
    const geometry=new T.BoxGeometry(1,2,1);
    geometry.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:72},(_,k)=>(i*7+k)%17/16),3));
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(i%5-2,i%3,-14-i);mesh.rotation.set(.12*i,.4,.3);
    mesh.scale.set(i===1?-2:2,i===1?-.8:.8,1.5);
    mesh.userData.staticGround=true;
    stage.add(mesh);return mesh;
  });
  const batches=createCourtBatches(T,stage);
  t.after(batches.clear);
  return {scene,stage,camera,batches,material,items};
}

// Compare the submitted triangles in order, including the winding, world
// position, inverse-transpose normal and vertex color for every corner.
function checkBatch(root,items){
  const [batch]=packed(root);
  assert.equal(packed(root).length,1);
  const g=batch.geometry,actual=new T.Vector3(),expected=new T.Vector3(),transform=new T.Matrix3();
  let n=0;
  for(const item of items){
    assert.equal(item.visible,false);
    transform.getNormalMatrix(item.matrixWorld);
    for(const i of item.geometry.index.array){
      const j=g.index.getX(n++);
      for(const attr of ['position','normal','color']){
        expected.fromBufferAttribute(item.geometry.attributes[attr],i);
        actual.fromBufferAttribute(g.attributes[attr],j);
        if(attr==='position'){
          expected.applyMatrix4(item.matrixWorld);
          actual.applyMatrix4(batch.matrixWorld);
        }else if(attr==='normal')expected.applyNormalMatrix(transform);
        assert.ok(actual.distanceTo(expected)<.0005,attr+' at corner '+n);
      }
    }
  }
  assert.deepEqual(g.drawRange,{start:0,count:n});
  return batch;
}

test('court submissions preserve positive winding, masks, normals and source visibility through an interrupted pass',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,7);
  items[3].scale.x=-1;items[4].visible=false;items[5].layers.set(3);items[6].position.x=10000;
  batches.build();
  const before=items.map(o=>o.visible);
  let mesh;
  assert.throws(()=>batches.draw(scene,camera,()=>{
    mesh=checkBatch(stage,items.slice(0,3));
    assert.ok(items.slice(3).every((o,i)=>o.visible===before[i+3]));
    throw Error('end capture');
  }),/end capture/);
  assert.deepEqual(stage.children,items);assert.equal(mesh.parent,null);
  assert.deepEqual(items.map(o=>o.visible),before);
  const version=mesh.geometry.index.version;
  batches.draw(scene,camera,()=>assert.equal(checkBatch(stage,items.slice(0,3)).geometry.index.version,version));
  camera.layers.enable(3);items[1].visible=false;
  batches.draw(scene,camera,()=>checkBatch(stage,[items[0],items[2],items[5]]));
  scene.overrideMaterial=new T.MeshBasicMaterial();
  batches.draw(scene,camera,()=>assert.equal(packed(stage).length,0));
  let disposed=false;mesh.geometry.addEventListener('dispose',()=>disposed=true);
  batches.clear();assert.equal(disposed,true);
});

test('a real Nook cell can alternate complete and prefix indices without retaining a stale or replaced prefix',t=>{
  const {scene,stage,camera,batches}=fixture(t);
  addNookTrackDetails(T,stage,r=>r,nookTrackPlates.slice(0,32));
  const cells=stage.children.slice();
  for(const cell of cells)cell.frustumCulled=false;
  const target=cells.find(o=>o.reliefLod),full=target.geometry,reduced=target.reliefLod.geometry;
  batches.build();
  for(const selected of [full,reduced,full,reduced]){
    target.geometry=selected;
    batches.draw(scene,camera,()=>checkBatch(stage,cells));
  }
  reduced.setIndex([0,2,1]);
  batches.draw(scene,camera,()=>{
    assert.equal(target.visible,true);
    checkBatch(stage,cells.filter(o=>o!==target));
  });
});

test('the complete Nook course keeps every index above the 16-bit boundary',t=>{
  const {scene,stage,camera,batches}=fixture(t);
  addNookTrackDetails(T,stage,r=>r,nookTrackPlates);
  const cells=stage.children.slice();
  for(const cell of cells)cell.frustumCulled=false;
  batches.build();
  batches.draw(scene,camera,()=>{
    assert.equal(packed(stage).length,1);
    const g=packed(stage)[0].geometry;
    assert.ok(g.index.array instanceof Uint32Array);
    let vertex=0,corner=0;
    for(const {geometry,visible} of cells){
      assert.equal(visible,false);
      for(const index of geometry.index.array)assert.equal(g.index.getX(corner++),vertex+index);
      vertex+=geometry.attributes.position.count;
    }
    assert.ok(vertex>65535);
    assert.equal(g.attributes.position.count,vertex);
    assert.equal(g.drawRange.count,corner);
    g.index.updateRange.count=-1;
  });
  const cell=cells.filter(o=>o.reliefLod).at(-1),full=cell.geometry;
  const offset=cells.slice(0,cells.indexOf(cell)).reduce((s,c)=>s+c.geometry.index.count,0);
  assert.ok(offset>65535);
  for(const geometry of [cell.reliefLod.geometry,full]){
    cell.geometry=geometry;
    batches.draw(scene,camera,()=>{
      const g=packed(stage)[0].geometry;
      assert.deepEqual(g.index.updateRange,{offset,count:g.drawRange.count-offset});
      g.index.updateRange.count=-1;
    });
  }
});

test('unmounted, edited, reflected and custom meshes stay out of the fixed buffers',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,14);
  const [, , ,detached,moved,shortened,edited,oldIndex,changedPaint,mirrored,dynamic,morph,normalized,preview]=items;
  mirrored.scale.z=-1;
  dynamic.onBeforeRender=()=>{};
  morph.geometry.morphAttributes.position=[morph.geometry.attributes.position.clone()];morph.updateMorphTargets();
  normalized.geometry.setAttribute('color',new T.Uint8BufferAttribute(new Uint8Array(72).fill(160),3,true));
  preview.previewRange=()=>[0,6];
  batches.build();
  stage.remove(detached);moved.position.y+=2;moved.updateMatrixWorld();
  shortened.geometry.setDrawRange(0,3);
  edited.geometry.attributes.position.needsUpdate=true;
  oldIndex.geometry.index.needsUpdate=true;
  changedPaint.material=changedPaint.material.clone();
  batches.draw(scene,camera,()=>{
    assert.deepEqual(items.slice(3).filter(o=>!o.visible).map(o=>items.indexOf(o)),[]);
    checkBatch(stage,items.slice(0,3));
  });
});

test('a transformed parent cannot transform baked world positions twice',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,4);
  stage.position.set(1,-2,-3);stage.rotation.y=.07;batches.build();
  batches.draw(scene,camera,()=>{
    scene.updateMatrixWorld(true);
    if(packed(stage).length)checkBatch(stage,items);
    else assert.ok(items.every(o=>o.visible));
  });
});

test('glass, textures, wire, clipping marks, ordered and interactive surfaces keep original submissions',t=>{
  const {scene,stage,camera,batches,items,material}=fixture(t,3);
  const other=[];
  for(const settings of [{transparent:true},{opacity:.7},{map:new T.Texture()},
    {normalMap:new T.Texture()},{wireframe:true},{polygonOffset:true},{depthWrite:false}]){
    const paint=material.clone();paint.setValues(settings);
    for(const item of items){
      const copy=item.clone();copy.material=paint;
      stage.add(copy);other.push(copy);
    }
  }
  for(const properties of [{renderOrder:2},{glassLod:{}},{terrainMarking:true},
    {userData:{plateId:'moving',spiralBoard:true}},{userData:{}}]){
    const copy=Object.assign(items[0].clone(),properties);
    stage.add(copy);other.push(copy);
  }
  batches.build();
  batches.draw(scene,camera,()=>{
    checkBatch(stage,items);
    assert.ok(other.every(o=>o.visible));
  });
});

test('depth captures follow writer layers and unregistration independently of the display meshes',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,5);
  batches.build();
  const eye=new T.Scene(),depth=new T.MeshDistanceMaterial();
  eye.autoUpdate=false;
  const writers=items.map((item,i)=>{
    const writer=new T.Mesh(item.geometry,depth);
    writer.matrixAutoUpdate=false;writer.matrixWorld.copy(item.matrixWorld);
    writer.layers.set(i===4?2:3);eye.add(writer);batches.writer(item,writer);
    return writer;
  });
  camera.layers.set(3);
  batches.draw(eye,camera,()=>{
    const mesh=checkBatch(eye,writers.slice(0,4));
    assert.equal(mesh.material,depth);
    assert.equal(mesh.layers.mask,camera.layers.mask);
    assert.ok(items.every(o=>o.visible));
  },true);
  eye.children=[writers[0],writers[2]];
  batches.draw(eye,camera,()=>checkBatch(eye,[writers[0],writers[2]]),true);
  assert.deepEqual(eye.children,[writers[0],writers[2]]);
  eye.children=[...writers];
  batches.remove(items[2]);
  batches.draw(eye,camera,()=>checkBatch(eye,[writers[0],writers[1],writers[3]]),true);
  assert.deepEqual(eye.children,writers);
  assert.ok(writers.every(o=>o.visible));
  camera.layers.set(0);
  batches.draw(scene,camera,()=>assert.equal(checkBatch(stage,items).material,items[0].material));
});

test('depth markings keep the original local, world and lens coordinates for every admitted writer',t=>{
  const {stage,scene,batches,camera}=fixture(t);
  const mat=new T.MeshStandardMaterial({flatShading:true}),eye=new T.Scene();
  const depth=new T.MeshDistanceMaterial(),other=depth.clone();
  depth.onBeforeCompile=shader=>{shader.uniforms.writerGuard={value:1};};
  camera.position.set(9012.037,-40.56,-330.111);
  camera.rotation.z=.33;camera.layers.set(3);camera.updateMatrixWorld();
  const items=Array.from({length:9},(_,i)=>{
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([.08,.03,-1,.02,.2,.25,.6,.08,-.01],3));
    geometry.setIndex([0,1,2]);
    const m=new T.Mesh(geometry,mat);m.terrainMarking=true;m.userData.staticGround=true;
    m.position.set(9012+i*.1,-39.999,-350.03+i);
    if(i===6)m.rotation.y=.1;
    stage.add(m);return m;
  });
  batches.build();
  const writers=items.map((m,i)=>{
    const w=new T.Mesh(m.geometry,i===5?other:depth);w.matrixAutoUpdate=false;
    w.matrixWorld.copy(m.matrixWorld);w.layers.set(i===4?2:3);
    if(i===7)w.matrixWorld.elements[12]+=8;
    if(i===8)w.geometry.attributes.position.needsUpdate=true;
    batches.writer(m,w);eye.add(w);return w;
  });
  let batch,disposed=0;
  function inspect(){
    const mesh=eye.children.at(-1);
    assert.equal(mesh.name,'Eye terrain markings');
    assert.ok(items.every(m=>m.visible));
    assert.deepEqual(writers.map(w=>w.visible),[false,false,false,false,true,true,true,true,true]);
    const g=mesh.geometry;
    assert.equal(g.drawRange.count,12);
    for(let i=0;i<4;i++){
      const m=items[i],view=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,m.matrixWorld);
      const offset=matrix=>matrix.elements.slice(12,15).map(Math.fround);
      for(let j=0;j<3;j++){
        const n=g.index.getX(3*i+j);
        const xyz=attr=>Array.from(attr.array.slice(3*n,3*n+3));
        assert.deepEqual(xyz(g.attributes.position),Array.from(m.geometry.attributes.position.array.slice(3*j,3*j+3)));
        assert.deepEqual(xyz(g.attributes.markWorld),offset(m.matrixWorld));
        assert.deepEqual(xyz(g.attributes.markView),offset(view));
      }
    }
    if(batch)assert.equal(mesh,batch);
    batch=mesh;
  }
  batches.draw(eye,camera,inspect,true);
  const shader={vertexShader:T.ShaderLib.distanceRGBA.vertexShader,uniforms:{}};
  batch.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.writerGuard.value,1);
  assert.match(shader.vertexShader,/vec4\(markView, 1\.0\)/);
  assert.match(shader.vertexShader,/vec4\(markWorld, 1\.0\)/);
  assert.equal(depth.referencePosition,batch.material.referencePosition);
  depth.farDistance=7000;camera.position.x+=.7;camera.updateMatrixWorld();
  assert.throws(()=>batches.draw(eye,camera,()=>{inspect();throw Error('interrupted');},true),/interrupted/);
  assert.equal(batch.material.farDistance,7000);
  assert.deepEqual(eye.children,writers);assert.ok(writers.every(w=>w.visible));
  camera.layers.set(0);
  batches.draw(scene,camera,()=>assert.deepEqual(stage.children,items));
  batch.material.addEventListener('dispose',()=>disposed++);
  depth.dispose();assert.equal(disposed,1);
});

test('leaving and revisiting a tile reuses both static and packed tile buffers',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,4);
  batches.build();
  const added=items.map(o=>o.clone()),owned=[];
  stage.add(...added);
  const groups=batches.attach(added,g=>owned.push(g));
  let fixed,tile;
  batches.draw(scene,camera,()=>{[fixed,tile]=packed(stage);});
  assert.equal(owned[0],tile.geometry);
  for(let pass=0;pass<10;pass++){
    batches.detach(groups);stage.remove(...added);
    batches.draw(scene,camera,()=>assert.equal(checkBatch(stage,items),fixed));
    stage.add(...added);
    batches.attach(added,()=>assert.fail('redundant pack'),groups);
    batches.draw(scene,camera,()=>{
      const active=packed(stage);
      assert.equal(active.length,2);assert.equal(active[0],fixed);assert.equal(active[1],tile);
    });
  }
  batches.detach(groups);owned.forEach(g=>g.dispose());
});

test('in-place material and render order changes bypass the cached geometry',t=>{
  const {scene,stage,camera,batches,items,material}=fixture(t,3);
  batches.build();
  const texture=new T.Texture();
  for(const [key,value] of [['map',texture],['opacity',.5],['depthWrite',false],['vertexColors',false]]){
    const initial=material[key];
    material[key]=value;
    batches.draw(scene,camera,()=>{
      assert.equal(packed(stage).length,0);
      assert.ok(items.every(item=>item.visible));
    });
    material[key]=initial;
  }
  items[1].renderOrder=1;
  batches.draw(scene,camera,()=>{
    checkBatch(stage,[items[0],items[2]]);
    assert.ok(items[1].visible);
  });
  texture.dispose();
});

function checkSubset(batch,items,ids){
  let base=0;
  const parts=items.map(({geometry})=>{
    const indices=Array.from(geometry.index.array,index=>index+base);
    base+=geometry.attributes.position.count;
    return indices;
  });
  const expected=ids.flatMap(i=>parts[i]),g=batch.geometry;
  assert.deepEqual(g.drawRange,{start:0,count:expected.length});
  assert.deepEqual(Array.from(g.index.array.subarray(0,expected.length)),expected);
}

test('six face lists keep exact order across replacement, retirement, interruption and cached tile reuse',t=>{
  const {stage,camera,batches,items}=fixture(t,7);
  const eye=new T.Scene(),depth=new T.MeshDistanceMaterial(),owned=[];
  stage.updateWorldMatrix(true,true);
  function bind(owner,item){
    const proxy=new T.Mesh(item.geometry,depth);
    proxy.matrixAutoUpdate=false;proxy.matrixWorld.copy(item.matrixWorld);
    proxy.frustumCulled=false;proxy.layers.enableAll();
    owner.writer(item,proxy);eye.add(proxy);
    return proxy;
  }
  const proxies=items.map(item=>bind(batches,item));
  const tile=batches.attach(items,g=>owned.push(g));
  const stale=proxies[1];
  proxies[1]=bind(batches,items[1]);batches.remove(items[6]);
  const children=eye.children;
  const faces=[[3,1,2],[4],[1,2,3],[],[2,4,0],[5,1,2,3]];
  function check(owner,face,abort=false){
    camera.layers.set(face);
    const ids=faces[face],offered=[stale,...ids.map(i=>proxies[i]),proxies[6]];
    eye.children=offered.slice();
    let submitted;
    const draw=()=>owner.draw(eye,camera,()=>{
      const active=packed(eye);
      assert.equal(active.length,Number(ids.length>=2));
      assert.ok(stale.visible && proxies[6].visible && items.every(item=>item.visible));
      if(ids.length>=2){
        submitted=active[0];
        assert.equal(submitted.material,depth);assert.equal(submitted.layers.mask,1<<face);
        assert.equal(submitted.parent,eye);
        checkSubset(submitted,items,ids);
        assert.ok(ids.every(i=>!proxies[i].visible));
      }
      if(abort)throw Error('stop face');
      return face;
    },true);
    if(abort)assert.throws(draw,/stop face/);else assert.equal(draw(),face);
    assert.deepEqual(eye.children,offered);
    assert.deepEqual(stage.children,items);
    assert.ok(children.every(o=>o.visible && o.parent===eye && o.material===depth));
    if(submitted)assert.equal(submitted.parent,null);
    eye.children=children;
  }
  for(let face=0;face<6;face++)check(batches,face,face===2);
  batches.detach(tile);
  batches.draw(eye,camera,()=>assert.equal(packed(eye).length,0),true);
  const next=createCourtBatches(T,stage);
  for(let i=0;i<6;i++)next.writer(items[i],proxies[i]);
  next.attach(items,()=>assert.fail('unexpected repack'),tile);
  check(next,5);check(next,0);
  next.detach(tile);
  for(const g of owned)g.dispose();
  depth.dispose();
});

test('opaque, near and glass submissions recover after an interrupted two-material draw',t=>{
  const {scene,stage,camera,batches,items,material}=fixture(t,5);
  const alternate=material.clone(),others=items.map(item=>item.clone());
  for(const item of others)item.material=alternate;
  stage.add(...others);
  const all=stage.children.slice();
  batches.build();
  const near=1<<3;
  function draw(mask,first,second,abort=false){
    camera.layers.mask=mask;
    for(const [group,indices] of [[items,first],[others,second]]){
      for(const [i,item] of group.entries())item.layers.mask=indices.includes(i)?mask:0;
    }
    const prior=all.map(item=>item.visible);
    const submitted=[];
    const paint=()=>batches.draw(scene,camera,()=>{
      const meshes=packed(stage);submitted.push(...meshes);
      const expected=mask&1?[first,second].filter(ids=>ids.length>=2):[];
      assert.equal(meshes.length,expected.length);
      for(const [i,indices] of expected.entries()){
        const group=indices===first?items:others;
        assert.equal(meshes[i].material,group[0].material);
        assert.equal(meshes[i].layers.mask,mask);
        checkSubset(meshes[i],group,indices);
        assert.ok(indices.every(j=>!group[j].visible));
      }
      if(!expected.length)assert.deepEqual(all.map(item=>item.visible),prior);
      if(abort)throw Error('stop surface');
    });
    if(abort)assert.throws(paint,/stop surface/);else paint();
    assert.deepEqual(stage.children,all);
    assert.ok(submitted.every(m=>m.parent===null));
    assert.deepEqual(all.map(item=>item.visible),prior);
    assert.ok(items.every(o=>o.material===material) && others.every(o=>o.material===alternate));
    assert.equal(camera.layers.mask,mask);
  }
  draw(1,[0,2,4],[1,3],true);
  draw(near,[0,1,2],[0,1,2]);
  draw(1,[],[]);
  draw(1,[1],[4]);
  draw(1,[4],[1]);
  draw(1,[],[0,3]);
  draw(1|near,[0,1,2,3,4],[0,1,2,3,4]);
  alternate.dispose();
});

// Match r128 allocation and partial updates, including the pending range
// after initial bufferData. Verify inactive storage as well as drawRange.
function mirror(){
  const copies=new WeakMap();
  return attr=>{
    const {array,updateRange:r}=attr;
    if(!copies.has(attr))copies.set(attr,array.slice());
    else if(r.count>=0){
      copies.get(attr).set(array.subarray(r.offset,r.offset+r.count),r.offset);
      r.count=-1;
    }
    assert.deepEqual(copies.get(attr),array);
  };
}

test('court updates retain pending index writes across interruption, shrinking and version boundaries',t=>{
  const {scene,stage,camera,batches,items}=fixture(t,8);
  for(const m of items)m.frustumCulled=false;
  batches.build();
  const upload=mirror(),unit=items[0].geometry.index.count;
  let version=0xffffffff-1;
  function draw(visible,start,count,abort=false){
    items.forEach((m,i)=>m.visible=visible.includes(i));
    const submit=()=>batches.draw(scene,camera,()=>{
      const {index}=checkBatch(stage,visible.map(i=>items[i])).geometry;
      if(version===0xffffffff-1)index.version=version;
      else assert.equal(index.version,version);
      assert.deepEqual(index.updateRange,{offset:start*unit,count:count*unit});
      if(abort)throw Error('skip upload');
      upload(index);
    });
    if(abort)assert.throws(submit,/skip upload/);else submit();
    version++;
  }
  draw([0,1,2,3],0,4);
  draw([0,1,3,4,5],0,5);
  draw([0,1,3,4,6],4,1);
  draw([1,2,3,4,6],0,5,true);
  draw([1,2,3,5],0,5);
  draw([1,2],0,2);
  draw([1,2,7],2,1);
});

test('depth marking updates cover selected vertices and skipped faces, including holes and camera changes',t=>{
  const {camera,batches,items}=fixture(t,9);
  const eye=new T.Scene(),depth=new T.MeshDistanceMaterial(),upload=mirror();
  for(const m of items){
    m.terrainMarking=true;m.rotation.set(0,0,0);m.scale.set(1,1,1);
  }
  batches.build();
  const writers=items.map(m=>{
    const w=new T.Mesh(m.geometry,depth);
    w.matrixWorld.copy(m.matrixWorld);w.frustumCulled=false;
    batches.writer(m,w);eye.add(w);return w;
  });
  const size=3*items[0].geometry.attributes.position.count;
  function draw(visible,start,end,skip=false){
    writers.forEach((m,i)=>m.visible=visible.includes(i));
    camera.position.x+=.125;camera.rotation.z-=.02;camera.updateMatrixWorld();
    batches.draw(eye,camera,()=>{
      const g=eye.children.at(-1).geometry,view=g.attributes.markView;
      assert.deepEqual(view.updateRange,{offset:size*start,count:size*(end-start)});
      if(skip)return;
      upload(g.index);upload(view);
    },true);
  }
  draw([2,3],2,4);
  draw([4,5],2,6);
  draw([6,7],6,8,true);
  draw([2,3],2,8);
  draw([4,5,7],4,8);
  draw([2,3,4],2,5,true);
  draw([2,3,4],2,5);
});
