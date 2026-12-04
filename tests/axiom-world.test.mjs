import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {AXIOM_FLOOR} from '../plate/starting-district.js';
import {createStaticIdentifier} from '../plate/far-panorama.js';
import {AXIOM_WORLD_PAGE_SIZE,activateAxiomWorld,axiomWorldArrival,axiomWorldPage,buildAxiomWorld,nearbyAxiomWorld,setAxiomWorldPage} from '../plate/axiom-world.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const context={measureText:text=>({width:text.length*14}),fillRect(){},fillText(){}};
const doc={createElement:()=>({getContext:()=>context})};
const list=Array.from({length:AXIOM_WORLD_PAGE_SIZE+1},(_,i)=>({
  id:'review/'+i,label:'Review '+i,value:String(i),kind:'review'
}));

test('gauge can be picked or reached in the east hall, and updates the same meshes as its data changes',()=>{
  setAxiomWorldPage({title:'Games',items:list});
  const stage=new T.Group(),resources=[];
  const paint=buildAxiomWorld(T,stage,item=>{resources.push(item);return item;},doc);
  const initialCount=stage.children.length;
  const crystal=id=>stage.children.find(node=>node.userData.landmarkId===id && node.geometry?.type==='OctahedronGeometry');
  function interact(crystal){
    const {x,y,z}=crystal.position;
    assert.equal(crystal.userData.plateId,AXIOM_FLOOR.id);
    assert.ok(x>=AXIOM_FLOOR.minX && x<=AXIOM_FLOOR.maxX && z>=AXIOM_FLOOR.minZ && z<=AXIOM_FLOOR.maxZ);
    assert.ok(crystal.visible);
    stage.updateMatrixWorld(true);
    const ray=new T.Raycaster(new T.Vector3(x,y,z+30),new T.Vector3(0,0,-1));
    const [hit]=ray.intersectObject(crystal);
    const near=nearbyAxiomWorld({x,y:AXIOM_FLOOR.floor,z:z+15});
    assert.equal(hit.object.userData.landmarkId,near);
    return activateAxiomWorld(near);
  }
  assert.equal(nearbyAxiomWorld(axiomWorldArrival),'axiom-world/home');
  assert.equal(nearbyAxiomWorld({...axiomWorldArrival,y:AXIOM_FLOOR.floor-160}),null);
  assert.deepEqual(interact(crystal('axiom-world/slot/5')),{type:'entry',id:'review/5'});
  assert.deepEqual(interact(crystal('axiom-world/next')),{type:'page'});
  paint();
  assert.equal(axiomWorldPage().page,1);
  assert.deepEqual(interact(crystal('axiom-world/slot/0')),{type:'entry',id:'review/6'});
  assert.equal(crystal('axiom-world/slot/1').visible,false);
  assert.equal(crystal('axiom-world/next').visible,false);
  assert.equal(activateAxiomWorld('axiom-world/slot/1'),null);
  assert.deepEqual(interact(crystal('axiom-world/previous')),{type:'page'});
  setAxiomWorldPage({title:'Contributions',items:[{id:'opaque-receipt',label:'Viewing cost',kind:'contribution',value:'2 units'}]});
  paint();
  assert.deepEqual(interact(crystal('axiom-world/slot/0')),{type:'entry',id:'opaque-receipt'});
  assert.equal(createStaticIdentifier()(crystal('axiom-world/slot/0')),null);
  assert.equal(initialCount,stage.children.length);
  setAxiomWorldPage({title:'Categories',items:[]});
  paint();
  assert.deepEqual(interact(crystal('axiom-world/home')),{type:'home'});
  assert.equal(crystal('axiom-world/slot/0').visible,false);
  for(const resource of resources)resource.dispose();
});
