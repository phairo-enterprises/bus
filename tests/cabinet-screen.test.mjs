import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createCabinetPreview} from '../plate/cabinet-preview.js';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';
import {cabinetScreenAspect,cabinetScreenFrame,createCabinetScreenView} from '../plate/cabinet-shell.js';
import {cabinetBodies,mountCabinetBody,setCabinetDetail} from '../plate/cabinet-shell.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('the 4K cabinet switch keeps its frame and budgets only the selected hologram body',()=>{
  const own=resource=>resource,root=new T.Group(),device={x:0,y:430,z:0,color:0x55bbaa};
  const select=mountCabinetBody(root,device,cabinetBodies(T,own));
  const [high,low]=root.children;
  const triples=mesh=>mesh.geometry.index.count/3;
  globalThis.THREE=T;
  try{
    setCabinetDetail('high');select({x:10000,y:430,z:0},100);
    assert.equal(cabinetHologram(root,29).cost,triples(high));
    setCabinetDetail('low');select(device,100);
    assert.equal(cabinetHologram(root,29).cost,triples(low));
    assert.ok(triples(low)<triples(high));
    select(device,100,null,true);
    assert.equal(cabinetHologram(root,29).cost,triples(high));
    select(device,100);
    assert.equal(cabinetHologram(root,29).cost,triples(low));
    setCabinetDetail('auto');select({x:101,y:430,z:0},100);
    assert.equal(low.visible,true);
    select({x:101,y:430,z:0},100,device);
    assert.equal(high.visible,true);
    assert.equal(low.visible,false);
  }finally{setCabinetDetail('auto');delete globalThis.THREE;}
});

test('Hollow Soul cabinet paints the authored entrance without opening a guest session',async()=>{
  let opens=0,fills=0;
  const guest=createHollowSoulScene({loadClient:()=>{opens++;throw Error('unexpected session');}});
  const ctx={fillRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){fills++;}};
  const image={getContext:()=>ctx},camera=new T.PerspectiveCamera(90,1,1,200);
  const d={id:'hollow-soul',x:0,y:75,z:-65,normalX:0,normalZ:1};
  const state={mapId:'backup-strats',nearDeviceId:d.id,devices:[d],actor:{y:75}};
  globalThis.THREE=T;
  try {
    const preview=createCabinetPreview({createElement:()=>image},()=>guest.cabinetView().map.id,()=>guest.cabinetView());
    camera.updateMatrixWorld();
    preview.observe(state,camera,600,()=>false);
    await Promise.resolve();
    preview.observe(state,camera,600,()=>false);
    assert.equal(preview.drawable(d.id)?.image,image);
    assert.ok(fills>0);
    assert.equal(opens,0);
    assert.equal(guest.getState().visible,false);
  } finally {delete globalThis.THREE;}
});

test('a visible strip of cabinet glass requests the embedded course after its center leaves the viewport',()=>{
  const camera=new T.PerspectiveCamera(90,1,1,100);
  camera.updateMatrixWorld();
  const doc={createElement:()=>({getContext:()=>({})})};
  const loads=[];
  globalThis.THREE=T;
  try {
    const preview=createCabinetPreview(doc,id=>id,id=>{loads.push(id);return new Promise(()=>{});});
    const cabinet={id:'course',x:50,y:75,z:-32.22,normalX:0,normalZ:1};
    const state={mapId:'backup-strats',nearDeviceId:cabinet.id,devices:[cabinet],actor:{y:75}};
    preview.observe(state,camera,600,()=>false);
    assert.deepEqual(loads,[]);
    cabinet.x=28;
    preview.observe(state,camera,600,()=>false);
    assert.deepEqual(loads,['course']);
  } finally {delete globalThis.THREE;}
});

test('the handheld pane uses its own dimensions, and survives a near-plane cut through its side',()=>{
  const pane=cabinetScreenFrame({kind:'handheld',x:0,y:49,z:0,normalX:1,normalZ:0});
  assert.equal(pane.width,29);
  assert.equal(pane.height,29/cabinetScreenAspect);
  assert.equal(pane.y,0);
  const camera=new T.PerspectiveCamera(90,1,10,100),view=createCabinetScreenView(T);
  camera.updateMatrixWorld();
  view.update(camera);
  assert.ok(view.intersects(pane));
  assert.equal(view.intersects({...pane,z:20}),false);
});
