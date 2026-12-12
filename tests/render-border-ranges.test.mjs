import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createRenderBorders} from '../plate/render-borders.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('clustered terrain and compound roots match individual tests through turns and clipped views',()=>{
  const stage=new T.Group(),box=new T.BoxGeometry(6,8,10),material=new T.MeshBasicMaterial();
  const active=[],fixed=new Set(),moving=[];
  function make(i){
    const root=new T.Group();
    root.position.set(8*(i%23-11),6*(i%13-6),15*(Math.floor(i/23)-8));
    for(let j=0;j<(i%5?1:4);j++){
      const mesh=new T.Mesh(box,material);
      mesh.position.set(j*4,j*2,0);root.add(mesh);active.push(mesh);
    }
    root.visible=i%43!==0;stage.add(root);active.push(root);
    return root;
  }
  for(let i=0;i<201;i++){
    const root=make(i);
    if(i%9)fixed.add(root);else moving.push(root);
  }
  const grouped=createRenderBorders(T),individual=createRenderBorders(T);
  grouped.index(stage,fixed);
  for(const size of [1,8,9,73,131]){
    const tile=Array.from({length:size},()=>make(stage.children.length));
    grouped.addTerrain(size,tile);
  }
  individual.index(stage,new Set());
  const camera=new T.PerspectiveCamera(59,1,.1,200);
  const volume={planes:[new T.Plane(new T.Vector3(0,0,-1),5)],floorShadows:[
    [new T.Plane(new T.Vector3(0,-1,0),-16),new T.Plane(new T.Vector3(1,0,0),-6)]
  ]};
  for(let i=0;i<32;i++){
    const xz=i*Math.PI/16;
    camera.position.set(135*Math.cos(xz),-2*i,135*Math.sin(xz));camera.lookAt(0,0,0);
    camera.aspect=i%2?9/16:16/9;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    for(const root of moving)root.position.x+=Math.sin(i);
    function observe(borders){
      borders.refresh();borders.view(camera,960*camera.aspect,960,i%3!==0,i%4?volume:null);
      const before=active.map(o=>o.visible),admitted=active.map(o=>borders.admits(o));
      const rendered=borders.draw(()=>active.map(o=>o.visible));
      assert.deepEqual(active.map(o=>o.visible),before);
      return [borders.rejectedCount(),admitted,rendered];
    }
    assert.deepEqual(observe(grouped),observe(individual),'pose '+i);
  }
});

test('a rejected branch mutes its roots in order and forgets a detached tile even after an interruption',()=>{
  const stage=new T.Group(),borders=createRenderBorders(T),camera=new T.PerspectiveCamera(48,1,.1,500);
  camera.updateMatrixWorld();
  const mesh=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial()),muted=[];
  function root(x){
    const object=new T.Group();
    object.position.set(x,0,40);object.add(mesh.clone());stage.add(object);
    let visible=true;
    Object.defineProperty(object,'visible',{get:()=>visible,set:value=>{
      visible=value;if(!value)muted.push(x);
    }});
    return object;
  }
  const fixed=Array.from({length:33},(_,i)=>root(i));
  borders.index(stage,new Set(fixed));
  const tile=Array.from({length:41},(_,i)=>root(100+i));
  borders.addTerrain('tile',tile);
  borders.view(camera,512,512);
  const stop=new Error('interrupted surface');
  assert.throws(()=>borders.draw(()=>{throw stop;}),error=>error===stop);
  assert.deepEqual(muted,[...fixed,...tile].map(o=>o.position.x));
  assert.ok(stage.children.every(o=>o.visible && o.children[0].visible));
  borders.removeTerrain('tile',tile);
  muted.length=0;
  borders.draw(()=>assert.ok(tile.every(o=>o.visible)));
  assert.deepEqual(muted,fixed.map(o=>o.position.x));
  assert.equal(borders.rejectedCount(),fixed.length);
});
