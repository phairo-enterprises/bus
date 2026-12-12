import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourt, court} from '../plate/arcade-court.js';
import {createPlateFields} from '../plate/plate-fields.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const keep=resource=>resource;

function index(stage,stable){
  const scene=new T.Scene();
  scene.add(stage);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  fields.indexStage(null,stable);
  return fields;
}

function aim(origin,target){
  const camera=new T.PerspectiveCamera(60,1,.1,10000);
  camera.position.copy(origin);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const raycaster=new T.Raycaster();
  raycaster.layers.enable(NEAR_FIELD_LAYER);
  raycaster.setFromCamera(new T.Vector2(),camera);
  return raycaster;
}

function hits(raycaster,roots){
  return raycaster.intersectObjects(roots,true).map(hit=>
    [hit.object.id,hit.distance,hit.faceIndex,hit.instanceId,hit.uv?.toArray(),hit.point.toArray()]);
}

test('authored court picks retain every ordered hit while raycasting fewer meshes',t=>{
  let calls=0;
  const stock=T.Mesh.prototype.raycast;
  T.Mesh.prototype.raycast=function(...args){calls++;return stock.apply(this,args);};
  function measure(workshopCatalog){
    const stage=new T.Group();
    buildCourt(T,stage,keep,new T.BoxGeometry(1,1,1),{workshopCatalog});
    const fields=index(stage,new Set(stage.children));
    try{
      let exhaustive=0,indexed=0,hitCount=0;
      for(const target of [[390,-court.floor,-62],[132,-court.floor,70],[478,-court.floor+46,-225]]){
        const raycaster=aim(new T.Vector3(390,-court.floor+120,116),new T.Vector3(...target));
        calls=0;
        const expected=hits(raycaster,[stage]);
        exhaustive+=calls;
        calls=0;
        assert.deepEqual(hits(raycaster,fields.pickRoots(raycaster.ray)),expected);
        indexed+=calls;
        hitCount+=expected.length;
      }
      assert.ok(hitCount>0);
      assert.ok(indexed<exhaustive);
      t.diagnostic(`${workshopCatalog?"Workshop":"Live court"} rays: ${exhaustive} exhaustive mesh raycasts, ${indexed} indexed, ${hitCount} ordered intersections.`);
      return {indexed,exhaustive};
    }finally{fields.dispose();}
  }
  try{
    const catalog=measure(true),live=measure(false);
    // Grouping the markings removes 60 exhaustive calls per ray. Keep the
    // old cutoff for the full catalog and compare absolute live work too.
    assert.ok(catalog.indexed<catalog.exhaustive/2);
    assert.ok(live.exhaustive<catalog.exhaustive/2);
    assert.ok(live.indexed<=catalog.indexed);
  }finally{T.Mesh.prototype.raycast=stock;}
});

test('picking preserves ties, live layers, sprites, LOD, deformable and newly attached geometry',()=>{
  const stage=new T.Group(),box=new T.BoxGeometry(1,1,1),material=new T.MeshBasicMaterial();
  function mesh(x,z){
    const object=new T.Mesh(box,material);
    object.position.set(x,0,z);
    return object;
  }
  const first=mesh(0,-8),moving=mesh(90,-8),second=mesh(0,-8),hidden=mesh(0,-5);
  first.layers.set(NEAR_FIELD_LAYER);hidden.layers.set(2);
  const compound=new T.Group();compound.position.x=20;compound.add(mesh(-20,-15));
  const sprite=new T.Sprite(new T.SpriteMaterial({sizeAttenuation:false,rotation:.2}));
  sprite.scale.set(.7,.3,1);sprite.position.set(6,0,-50);sprite.center.set(.4,.5);
  const lod=new T.LOD();lod.addLevel(mesh(0,-22),0);lod.addLevel(mesh(0,-26),35);
  const detail=mesh(70,-30);
  detail.workshopLod={base:box,detail:box.clone().translate(-70,0,0)};
  const instanced=new T.InstancedMesh(box,material,1);
  instanced.position.set(70,0,-34);
  instanced.setMatrixAt(0,new T.Matrix4().makeTranslation(-70,0,0));
  const uncullable=mesh(80,-35);uncullable.frustumCulled=false;
  const extended=mesh(100,-38);
  const morphGeometry=box.clone();
  morphGeometry.morphAttributes.position=[box.clone().translate(5,0,0).attributes.position];
  const morph=new T.Mesh(morphGeometry,material);morph.position.set(150,0,-40);
  stage.add(first,moving,second,hidden,compound,sprite,lod,detail,instanced,uncullable,extended,morph);
  const stable=new Set(stage.children);stable.delete(moving);
  const fields=index(stage,stable);
  try{
    moving.position.x=0;
    uncullable.position.x=0;
    detail.geometry=detail.workshopLod.detail;
    extended.add(mesh(-100,0));
    const late=mesh(0,-19);stage.add(late);
    stage.updateWorldMatrix(true,true);
    const scopeAvatar=mesh(0,-8);scopeAvatar.updateMatrixWorld();
    const raycaster=aim(new T.Vector3(),new T.Vector3(0,0,-1));
    const candidates=fields.pickRoots(raycaster.ray);
    assert.ok(candidates.includes(morph));
    const actual=hits(raycaster,[...candidates,scopeAvatar]);
    assert.deepEqual(actual,hits(raycaster,[stage,scopeAvatar]));
    const hitIds=[...new Set(actual.map(hit=>hit[0]))];
    assert.deepEqual(hitIds.slice(0,4),[first.id,moving.id,second.id,scopeAvatar.id]);
    for(const object of [compound.children[0],sprite,lod.children[0],detail,instanced,uncullable,extended.children[0],late]){
      assert.ok(hitIds.includes(object.id),object.type);
    }
    assert.ok(!hitIds.includes(hidden.id));
  }finally{fields.dispose();}
});

test('a replaced shape, edited position buffer, transformed root or new raycast supersedes its indexed border',()=>{
  const stage=new T.Group(),skin=new T.MeshBasicMaterial();
  const group=new T.Group();
  const objects=Array.from({length:6},(_,i)=>{
    const mesh=new T.Mesh(new T.BoxGeometry(1,1,1),skin);
    mesh.position.set(90,0,-10*(i+1));stage.add(mesh);return mesh;
  });
  const fields=index(stage,new Set(objects));
  try{
    const [swapped,edited,moved,custom,reparented,rebounded]=objects;
    swapped.geometry=new T.BoxGeometry(1,1,1).translate(-90,0,0);
    edited.geometry.translate(-90,0,0);
    moved.position.x=0;
    custom.raycast=function(raycaster,results){
      results.push({object:this,distance:40,point:raycaster.ray.at(40,new T.Vector3())});
    };
    stage.add(group);group.position.x=-90;group.add(reparented);
    // CPU edits need not increment a GPU upload version. Recomputed bounds
    // still invalidate the old leaf in that case.
    const positions=rebounded.geometry.getAttribute('position');
    for(let i=0;i<positions.count;i++)positions.setX(i,positions.getX(i)-90);
    rebounded.geometry.computeBoundingBox();rebounded.geometry.computeBoundingSphere();
    stage.updateWorldMatrix(true,true);
    const raycaster=aim(new T.Vector3(),new T.Vector3(0,0,-1));
    const actual=hits(raycaster,fields.pickRoots(raycaster.ray));
    assert.deepEqual(actual,hits(raycaster,[stage]));
    assert.deepEqual(new Set(actual.map(row=>row[0])),new Set(objects.map(mesh=>mesh.id)));
  }finally{fields.dispose();}
});

test('rays along axes and through edges retain moved, rotated and reflected leaf meshes',()=>{
  const stage=new T.Group(),geometry=new T.BoxGeometry(2,2,2);
  const material=new T.MeshBasicMaterial({side:T.DoubleSide});
  for(let i=0;i<32;i++){
    const mesh=new T.Mesh(geometry,material);
    mesh.position.set(700+i*2,50,30-i);stage.add(mesh);
  }
  const fields=index(stage,new Set(stage.children));
  try{
    for(const [i,object] of stage.children.entries()){
      object.position.set((i%4-2)*7,(i%5-2)*3,-20-i*2);
      object.rotation.set(i*.17,-i*.08,i*.13);
      object.scale.set(i%2?-3:3,.4,2);
    }
    stage.updateWorldMatrix(true,true);
    for(const mesh of stage.children){
      for(const from of [[1,0,0],[0,-1,0],[0,0,1],[-1,.8,2]]){
        const direction=new T.Vector3(...from).normalize();
        const target=mesh.position.clone();
        const ray=new T.Raycaster(target.clone().addScaledVector(direction,-50),direction);
        assert.deepEqual(hits(ray,fields.pickRoots(ray.ray)),hits(ray,[stage]));
      }
      const edge=new T.Vector3(1,1,0).applyMatrix4(mesh.matrixWorld);
      const ray=aim(new T.Vector3(7,18,5),edge);
      assert.deepEqual(hits(ray,fields.pickRoots(ray.ray)),hits(ray,[stage]));
    }
  }finally{fields.dispose();}
});
