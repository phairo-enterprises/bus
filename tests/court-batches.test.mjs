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
  });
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
  batches.remove(items[2]);
  batches.draw(eye,camera,()=>checkBatch(eye,[writers[0],writers[1],writers[3]]),true);
  assert.deepEqual(eye.children,writers);
  assert.ok(writers.every(o=>o.visible));
  camera.layers.set(0);
  batches.draw(scene,camera,()=>assert.equal(checkBatch(stage,items).material,items[0].material));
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
