import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createPieceLibrary,createWorkshop,composeWorkshop,primitiveDimensions,shapeDefaults,workshopKey} from '../plate/plate-workshop.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {workshopPartBounds} from '../plate/community-workshop-geometry.js';
import {PLATE_SCALE as S,spawnPlateBody,restsOnSurface,stepPlateBody} from '../plate/plate-movement.js';

const THREE=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const library=createPieceLibrary([],null),pose={x:0,y:80,z:0,turn:1};
const ramp=library.entries.find(row=>row.id==='shape/ramp');
function device(){
  let raw;
  const storage={getItem:()=>raw,setItem:(key,value)=>{raw=value;}};
  return {open:()=>createWorkshop({storage,library}),get raw(){return raw;},
    block(){storage.setItem=()=>{throw Error('Storage full');};}};
}
function layout(editor){
  const parts=editor.projected();
  const base={places:[],signature:'fixture',space:{spawnZ:-240,radius:16,floor:430,width:900,minX:-900,minZ:-900,maxZ:900,
    plates:[{id:'ground',minX:-900,maxX:900,minZ:-900,maxZ:900,floor:430,thickness:25}],solids:[]}};
  return composeWorkshop(base,parts,library,[],workshopKey(JSON.stringify(parts)));
}
function land(space,height){
  const map={space,platforms:[]},actor=spawnPlateBody(120,260,map);
  const tick=(input={})=>stepPlateBody(actor,input,{stride:16,gravity:100,leap:0},map,900*S);
  for(let i=0;i<200&&!actor.grounded;i++)tick();
  assert.equal(actor.y,height*S);
  assert(actor.grounded&&restsOnSurface(map,actor));
  return {map,actor,tick};
}

test('resize one shared quarter-turned ramp, walk the extension, undo, redo and reopen the portable plate',t=>{
  const store=device(),editor=store.open();
  const id=editor.place(ramp,pose);
  editor.place(ramp,{...pose,x:-400});
  editor.subscribePlate('Garden');
  const before=editor.document,old=layout(editor),cost=editor.budget(),depth=editor.undoDepth;
  assert.equal(before.items.length,1);
  land(old.space,430);
  const size=[320,24,160],rise=[80,-20];
  assert.equal(editor.resize([id],size,rise),id);
  const after=editor.document,updated=layout(editor);
  assert.equal(editor.undoDepth,depth+1);
  assert.equal(after.items.length,2);
  assert.equal(after.subscriptionId,'Garden');
  assert.deepEqual(after.items[0],before.items[0]);
  assert.deepEqual(updated.workshopParts[1],old.workshopParts[1]);
  assert.deepEqual(updated.workshopParts[0],{...old.workshopParts[0],size,rise});
  assert.notEqual(updated.signature,old.signature);
  assert.deepEqual(editor.budget(),cost);
  const [,slab,sibling]=updated.space.plates;
  assert.deepEqual(sibling,old.space.plates[2]);
  assert.equal(slab.id,old.space.plates[1].id);
  assert.deepEqual([slab.floor,slab.thickness,slab.gradeX,slab.gradeZ],[270,24,20,80]);
  assert.deepEqual(workshopPartBounds(updated.workshopParts[0]),{minX:0,maxX:160,minZ:-320,maxZ:0});
  const stage=new THREE.Group(),resources=[];
  t.after(()=>{for(const resource of resources)resource.dispose();});
  buildWorkshopMeshes(THREE,stage,r=>(resources.push(r),r),{workshopParts:[updated.workshopParts[0]]},[]);
  const bounds=new THREE.Box3().setFromObject(stage);
  assert.deepEqual([...bounds.min.toArray(),...bounds.max.toArray()].map(Math.round),[0,-394,-320,160,-270,0]);
  const {actor,map,tick}=land(updated.space,305);
  for(let i=0;i<8;i++)tick({right:true});
  assert.deepEqual([actor.x,actor.y],[128*S,306*S]);
  assert(actor.grounded&&restsOnSurface(map,actor));
  const reopened=store.open();
  assert.deepEqual(reopened.document,after);
  reopened.undo();assert.deepEqual(reopened.document,before);
  reopened.redo();assert.deepEqual(reopened.document,after);
  const copy=device(),file=JSON.stringify(reopened.exportPlate());
  copy.open().importPlate(file);
  const restored=copy.open();
  assert.deepEqual(restored.document,after);
  assert.equal(restored.originalPlate,file);
  land(layout(restored).space,305);
});

test('effective defaults, local transforms, base color and the unshared definition survive repeated edits',()=>{
  for(const shape of ['box','ramp','sphere','column']){
    const editor=device().open(),defaults=shapeDefaults[shape];
    const part={asset:'shape/'+shape,x:5,y:8,z:-7,turn:2,color:0x112233,baseColor:0x456789};
    const id=editor.place({name:shape,parts:[part]},pose);
    const before=editor.document,projected=editor.projected()[0];
    const {size,rise}=primitiveDimensions(before.items[0].parts);
    assert.deepEqual(size,defaults.size);assert.deepEqual(rise,defaults.rise);
    editor.resize([id],size,rise);
    assert.equal(editor.document,before);
    editor.resize([id],[1,65536,30]);
    editor.resize([id],[23,35,47]);
    assert.deepEqual(editor.document.placements,before.placements);
    assert.equal(editor.document.items.length,1);
    assert.deepEqual(editor.projected()[0],{...projected,size:[23,35,47]});
    editor.recolor([id],null);
    assert.equal(editor.projected()[0].color,part.baseColor);
  }
});

test('malformed dimensions, unsupported selections and failed storage preserve the draft and redo stack',()=>{
  const store=device(),editor=store.open(),id=editor.place(ramp,pose);
  const box=editor.place(library.entries.find(row=>row.id==='shape/box'),pose);
  const group=editor.compile([box,id],'Pair');
  assert.throws(()=>editor.resize([group],[1,2,3]),/Ungroup/);
  editor.undo();
  const mesh=editor.placeMesh('Face',{vertices:[[0,0,0],[5,0,0],[0,5,0]],faces:[[0,1,2]]},pose,0xabcdef);
  editor.resize([id],[50,60,70],[-65536,65536]);editor.undo();
  const before=editor.document,raw=store.raw;
  for(const size of [[0,1,2],[1,2.5,3],[1,2,65537],[1,2],[1,,2],undefined])
    assert.throws(()=>editor.resize([id],size));
  for(const rise of [[1],[1,2,3],[65537,0],[0,-65537],[0,NaN],null])
    assert.throws(()=>editor.resize([id],[1,2,3],rise));
  for(const selection of [[mesh],[box,id],[id,'missing'],['missing'],[]])
    assert.throws(()=>editor.resize(selection,[1,2,3]));
  assert.throws(()=>editor.resize([box],[1,2,3],[0,0]),/ramps/);
  store.block();
  assert.throws(()=>editor.resize([id],[50,60,70],[0,0]),/Storage full/);
  assert.equal(editor.document,before);
  assert.equal(editor.redoDepth,1);
  assert.equal(store.raw,raw);
});

test('conversion preserves a quarter-turned ramp surface and landable contact',()=>{
  const editor=device().open(),id=editor.place(ramp,pose);
  editor.resize([id],[320,24,160],[80,-20]);
  const before=editor.document,original=layout(editor);
  const prior=land(original.space,305);
  editor.convertPrimitive([id]);
  const converted=layout(editor);
  assert.deepEqual(converted.space.plates,original.space.plates);
  assert.equal(converted.workshopParts[0].mesh.faces.length,12);
  const current=land(converted.space,305);
  for(let i=0;i<8;i++){prior.tick({right:true});current.tick({right:true});}
  assert.deepEqual([current.actor.x,current.actor.y],[prior.actor.x,prior.actor.y]);
  const edited=structuredClone(converted.workshopParts[0].mesh);edited.vertices[0][1]++;
  editor.replaceMesh([id],edited);
  assert.equal(layout(editor).space.roundSolids.length,12);
  editor.undo();
  editor.undo();assert.deepEqual(editor.document,before);
});
