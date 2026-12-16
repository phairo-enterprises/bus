import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {createWorkshop,createPieceLibrary,composeWorkshop} from '../plate/plate-workshop.js';
import {workshopVerticalSpan} from '../plate/workshop-contacts.js';
import {createPlateFields} from '../plate/plate-fields.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {addDepthCourse} from '../plate/course-slope.js';
import {createEnvironmentProxies} from '../plate/environment-proxy.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {inspectGeometry,openGeometryInspection} from '../plate/geometry-inspection.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {mountCabinetBody} from '../plate/cabinet-shell.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const mesh={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const detail={vertices:[...mesh.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};
const pose={x:20,y:100,z:80,turn:1};
const round=v=>v.map(x=>Number(x.toFixed(7)));

test('inspection follows the real field and detail switches without changing contacts, source or save',t=>{
  const library=createPieceLibrary([],null);
  let saved,writes=0;
  const storage={getItem:()=>saved,setItem:(_,value)=>{saved=value;writes++;}};
  const workshop=createWorkshop({storage,library});
  const id=workshop.placeMesh('Ramp',mesh,pose,0x228866);
  workshop.attachDetail([id],detail);
  const layout=composeWorkshop({places:[],signature:'unit',space:{minX:-400,width:400,minZ:-400,maxZ:400,
    floor:430,radius:16,plates:[],solids:[]}},workshop.projected(),library,[],'inspect');
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,1,1,4000);
  scene.add(stage);
  buildWorkshopMeshes(T,stage,r=>r,layout,[]);
  const [object]=stage.children,[face]=layout.space.roundSolids;
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  t.after(()=>fields.dispose());
  fields.indexStage();
  const contact=()=>workshopVerticalSpan(face,30,60,0,1);
  const before=()=>JSON.stringify({saved,writes,document:workshop.document,layout,contact:contact()});
  const initial=before();
  assert.deepEqual(contact(),{top:330,bottom:330});
  assert.equal(fields.inspectGeometry().variant,'unavailable');
  const volume=createVisionVolume(T);
  for(const [z,band,variant,triangles] of [[-50,'near','physical mesh',1],[-450,'middle','painted detail',2],
    [-900,'far','painted detail',2],[-50,'near','physical mesh',1]]){
    const actor={x:30,y:330,z,lookX:0,lookZ:1,facing:1};
    volume.update(actor,{});
    camera.position.set(30,-314,z);camera.lookAt(object.position);camera.updateMatrixWorld(true);
    fields.update(actor,0,camera,null,10000,volume);
    const state=()=>JSON.stringify([object.matrixWorld,object.layers,object.visible,object.userData,object.geometry.id,fields.inspect()]);
    const old=state(),row=fields.inspectGeometry({query:id});
    assert.ok(row.identity.includes(workshop.document.id) && row.identity.includes(id));
    assert.equal(row.field,band);assert.equal(row.variant,variant);
    assert.equal(row.physical.id,object.workshopLod.base.id);assert.equal(row.physical.triangles,1);
    assert.deepEqual(row.physical.points.map(round),face.vertices.map(([x,y,z])=>[x,-y,z]));
    assert.deepEqual(round(row.physical.lower),[20,-330,0]);assert.deepEqual(round(row.physical.upper),[100,-330,80]);
    assert.equal(row.display.id,object.geometry.id);assert.equal(row.display.triangles,triangles);
    row.physical.points[0][0]=999;row.source.lower[0]=-1;
    assert.equal(state(),old);assert.equal(before(),initial);
  }
  assert.deepEqual(createWorkshop({storage,library}).document,workshop.document);
});

test('nested transforms use the referenced triangle corners and preserve distinct placements sharing a buffer',()=>{
  const parent=new T.Group(),stage=new T.Group();
  parent.add(stage);parent.position.set(-40,14,8);parent.scale.set(2,3,.5);stage.rotation.y=Math.PI/4;
  const part={asset:'shape/mesh',mesh,plateId:'demo',x:0,y:430,z:0,turn:0,serial:2};
  buildWorkshopMeshes(T,stage,r=>r,{workshopParts:[{...part,placement:'one'},{...part,placement:'two',x:100}]},[]);
  parent.updateMatrixWorld(true);
  const [a,b]=stage.children;
  assert.equal(a.geometry,b.geometry);
  const entries=[a,b].map(object=>({object,band:'near'}));
  const one=inspectGeometry(entries,{query:'ONE'}),two=inspectGeometry(entries,{query:'two'});
  assert.ok(one.identity.includes('Part 2'));assert.notEqual(one.id,two.id);
  assert.equal(one.physical.id,two.physical.id);
  const d=80/Math.SQRT2;
  assert.deepEqual(round(one.physical.lower),round([-40,14,8-d/2]));
  assert.deepEqual(round(one.physical.upper),round([-40+2*d,14,8+d/2]));
  assert.notDeepEqual(one.source.lower,two.source.lower);
  assert.equal(inspectGeometry(entries,{id:one.id,step:-1}).id,two.id);
  assert.equal(inspectGeometry(entries.slice(1),{id:one.id}),null);
});

test('source, proxy, snapshot membership and far field fallback are independent of a physical mesh',()=>{
  const source=new T.BoxGeometry(3,4,5),proxy=new T.PlaneGeometry(2,2);
  const object=new T.Mesh(proxy,new T.MeshBasicMaterial());
  object.environmentLod={key:'terrain/west',geometry:source,active:true};
  object.userData.plateId='west';
  object.position.set(5,3,-2);object.updateMatrixWorld(true);
  const entry={object,band:'far',snapshotGroup:{id:'west'},layer:0};
  const group={sources:[]},tiles=new Map([['west',{group}]]);
  const read=()=>inspectGeometry([entry],{},tiles);
  const row=read();
  assert.equal(row.physical,null);assert.equal(row.source.triangles,12);assert.equal(row.display.triangles,2);
  assert.equal(row.variant,'environment proxy');assert.deepEqual(row.display.upper,[6,4,-2]);
  assert.equal(source.boundingBox,null);assert.equal(proxy.boundingBox,null);
  group.sources.push({entry});assert.equal(read().variant,'plate snapshot');assert.equal(read().display,null);
  tiles.clear();object.environmentLod.active=false;object.geometry=source;entry.layer=1;
  assert.equal(read().variant,'source mesh');
  entry.capturedPosition=new T.Vector3();assert.equal(read().variant,'far panorama');
  entry.band='hidden';assert.equal(read().variant,'hidden');assert.equal(read().display,null);
  object.userData.plateOccupant={};assert.equal(read(),null);
});

test('selected cabinet keeps the same identity across detailed and simple enclosures',()=>{
  const group=new T.Group(),device={id:'deck',x:0,y:0,z:0};
  group.userData.cabinetId=device.id;
  const select=mountCabinetBody(group,device,(_,high)=>new T.Mesh(new T.BoxGeometry(12,20,4,high?2:1)));
  const rows=[{object:new T.Mesh(new T.BoxGeometry()),band:'near'},{object:group,band:'middle'}];
  select({x:0,y:0,z:0},10);
  const high=inspectGeometry(rows,{device:device.id});
  assert.equal(high.variant,'detailed enclosure');assert.equal(high.physical,null);
  select({x:50,y:0,z:0},10);
  const low=inspectGeometry(rows,{id:high.id});
  assert.equal(low.variant,'simple enclosure');assert.equal(low.id,high.id);
  assert.ok(low.display.triangles<high.display.triangles);
  assert.equal(inspectGeometry(group.children.map(object=>({object,band:'middle'}))).id,low.id);
});

test('Canvas inspection reads the selected paint even while the source mesh is still mounted',()=>{
  const stage=new T.Group();
  buildWorkshopMeshes(T,stage,r=>r,{workshopParts:[{asset:'shape/mesh',...pose,mesh,detail,plateId:'paint'}]},[]);
  stage.updateMatrixWorld(true);
  const [object]=stage.children;
  const item={object,useWorkshopDetail:true,band:'middle'};
  const row=inspectGeometry([item]);
  assert.equal(row.variant,'painted detail');assert.equal(row.display.triangles,2);
  assert.equal(row.physical.id,object.geometry.id);assert.notEqual(row.physical.id,row.display.id);
  item.useWorkshopDetail=false;
  assert.equal(inspectGeometry([item],{query:'workshop'}).display.id,row.physical.id);
  item.points=[];object.visible=false;
  const hidden=inspectGeometry([item]);
  assert.equal(hidden.field,undefined);assert.equal(hidden.variant,'hidden');assert.equal(hidden.display,null);
});

test('the software renderer exposes the classified field, independent of the selected object type',t=>{
  const doc={createElement(){
    const canvas=Object.assign(new EventTarget(),{style:{},dataset:{},ownerDocument:doc,setAttribute(){},after(){},
      remove(){},width:384,height:384,clientWidth:960,clientHeight:540});
    const context={canvas,drawImage(){},fill(){},createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      putImageData(){},clearRect(){},resetTransform(){},setTransform(){},transform(){},save(){},restore(){},beginPath(){},
      closePath(){},fillRect(){},clip(){},rect(){},moveTo(){},lineTo(){},stroke(){}};
    canvas.getContext=()=>context;return canvas;
  }};
  const Path=class {moveTo(){}lineTo(){}closePath(){}rect(){}};
  for(const [key,value] of Object.entries({THREE:T,document:doc,window:new EventTarget(),Path2D:Path})){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>previous?Object.defineProperty(globalThis,key,previous):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(doc.createElement(),{canControl:()=>false});
  t.after(()=>renderer.destroy());
  const actor={x:200,y:0,z:50,facing:1,lookX:0,lookZ:1,color:0xff1144};
  const map={id:'room',spawn:[200,0],room:{width:400,depth:2400,floor:0,
    landmarks:[{x:200,z:500},{x:200,z:1200}],barriers:[]}};
  assert.equal(renderer.fields.inspectGeometry(),null);
  renderer.draw({actor,map,mapId:map.id,devices:[],mode:'play',tick:1,peers:[]},{});
  const near=renderer.fields.inspectGeometry(),mid=renderer.fields.inspectGeometry({id:near.id,step:1});
  const far=renderer.fields.inspectGeometry({id:mid.id,step:1});
  assert.deepEqual([near.field,mid.field,far.field],['near','middle','far']);
  assert.deepEqual(far.source.lower,[197,0,1197]);
  assert.equal(far.physical,null);assert.equal(far.variant,'source mesh');
});

test('the mounted keyboard selects, searches, refreshes and tears down a temporary inspection',()=>{
  const mounted=new Set(),doc={createElement:()=>Object.assign(new EventTarget(),{
    childElementCount:0,setAttribute(){},select(){},append(){this.childElementCount++;},remove(){mounted.delete(this);}
  })};
  let page=null,field=null,submit,cancel,reads=0;
  const deck={
    get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(next,back,accept){field=next;cancel=back;submit=accept;},
    openApps(){page?.onClose();page=null;field=null;}
  };
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(node){mounted.add(node);}},()=>deck,assert.fail);
  const stage=new T.Group();
  const part={asset:'shape/mesh',...pose,mesh:detail,plateId:'blue',placement:'deck',serial:0};
  buildWorkshopMeshes(T,stage,r=>r,{workshopParts:[part,{...part,x:150,placement:'east'}]},[]);
  stage.updateMatrixWorld(true);
  const entries=stage.children.map(object=>({object,band:'near'}));
  const read=options=>{reads++;return inspectGeometry(entries,options);};
  let fields={inspectGeometry:read};
  const open=()=>openGeometryInspection({...keyboard.begin('Inspect geometry'),game:{getState:()=>({})}},()=>fields);
  const command=id=>page.items.find(item=>item.id===id).run;
  open();
  assert.equal(page.id,'inspect-geometry');assert.equal(mounted.size,1);
  assert.match(page.description,/Placement deck/);assert.match(page.description,/Bounds \(X, Y up, Z in plate units\)/);
  assert.match(page.description,/Physical face 1/);
  const stale=command('next');
  command('face')();assert.match(page.description,/Physical face 2/);
  stale();assert.match(page.description,/Placement deck/);
  command('next')();assert.match(page.description,/Placement east/);
  command('find')();field.value='deck';submit();
  assert.match(page.description,/1 of 1 · Plate blue/);
  entries[0].band='far';command('refresh')();assert.match(page.description,/Field · far/);
  command('find')();const staleSubmit=submit;field.value='east';cancel();
  staleSubmit();assert.match(page.description,/Placement deck/);
  entries.shift();command('refresh')();assert.match(page.description,/no longer available/);
  command('refresh')();assert.match(page.description,/no longer available/);
  command('all')();assert.match(page.description,/Placement east/);
  const refresh=command('refresh');page.back();
  const previous=reads;refresh();assert.equal(reads,previous);
  assert.equal(mounted.size,0);assert.equal(keyboard.active,false);
  fields=null;open();assert.match(page.description,/unavailable/);
  fields={inspectGeometry:read};command('refresh')();assert.match(page.description,/Placement east/);
  page.back();assert.equal(mounted.size,0);
});

test('bounds ignore unused indices and explicitly decline unmeasurable meshes',()=>{
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([0,0,0, 0,0,6, 2,1,3, 40,2,6],3));
  geometry.setIndex([0,1,3,0,1,2]);geometry.setDrawRange(3,3);
  const object=new T.Mesh(geometry),read=()=>inspectGeometry([{object,band:'near'}]);
  const row=read();
  assert.equal(row.source.triangles,1);assert.deepEqual(row.source.upper,[2,1,6]);
  assert.equal(row.physical,null);assert.equal(geometry.boundingBox,null);
  geometry.setDrawRange(0,0);assert.equal(read().display,null);
  geometry.setDrawRange(0,3);geometry.attributes.position.setX(3,NaN);assert.equal(read().source,null);
});

test('Canvas keeps the rendered point positions separate from the restored source transform',()=>{
  const object=new T.Mesh(new T.BoxGeometry(2,2,2));
  object.position.x=1.25;object.updateMatrixWorld(true);
  const positions=object.geometry.attributes.position;
  const points=Array.from({length:positions.count},(_,i)=>new T.Vector3().fromBufferAttribute(positions,i).addScalar(1));
  const row=inspectGeometry([{object,points,band:'near'}]);
  assert.deepEqual(row.source.lower,[.25,-1,-1]);assert.deepEqual(row.display.lower,[0,0,0]);
  assert.equal(object.position.x,1.25);
});

test('the inspected skipping stone keeps its plate ID and separates relief from the active terrain proxy',t=>{
  const id='momentum-skipping-stone';
  const map=PLATE_MAPS.find(map=>map.depthCourse?.plates.some(plate=>plate.id===id));
  const plate=map.depthCourse.plates.find(plate=>plate.id===id),stage=new T.Group();
  addDepthCourse(T,stage,r=>r,{...map.depthCourse,plates:[plate]});stage.updateMatrixWorld(true);
  const [object]=stage.children,source=object.geometry;
  const proxies=createEnvironmentProxies(T),camera=new T.PerspectiveCamera(55,1,1,10000);
  t.after(()=>proxies.dispose());
  proxies.index(stage,new Set([object]),map.id);
  camera.position.copy(object.position);camera.position.z+=6000;camera.updateMatrixWorld(true);
  const inspect=()=>inspectGeometry([{object,band:'far'}],{query:id});
  assert.equal(inspect().source.id,source.id);
  assert.equal(proxies.select(object,200,28,camera,512),true);
  const row=inspect();
  assert.ok(row.identity.includes(id));assert.equal(row.source.id,source.id);
  assert.equal(row.variant,'environment proxy');assert.equal(row.display.id,object.reliefLod.geometry.id);
  assert.ok(row.display.triangles<row.source.triangles);assert.equal(row.physical,null);
  assert.equal(object.geometry,object.reliefLod.geometry);
  proxies.select(object,0,28,camera,512);assert.equal(inspect().variant,'source mesh');
});
