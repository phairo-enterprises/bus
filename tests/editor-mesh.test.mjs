import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {createPieceLibrary,createWorkshop,composeWorkshop} from '../plate/plate-workshop.js';
import {slideWorkshopShape,workshopVerticalSpan} from '../plate/workshop-contacts.js';
import {normalizeEditorDocument} from '../plate/editor-document.js';
import {spawnPlateBody,stepPlateBody,PLATE_SCALE as scale} from '../plate/plate-movement.js';

const library=createPieceLibrary([],null),zero={x:0,y:0,z:0,turn:0};
const base={signature:'test',places:[],space:{floor:430,minX:-400,width:400,minZ:-400,maxZ:400,radius:16,
  gravityFluid:{bottom:500},plates:[{id:'ground',minX:-400,maxX:400,minZ:-400,maxZ:400,floor:430,thickness:25}],solids:[]}};
const triangle={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const paint=0x817d85;
test('neighboring workshop plates retain separate render owners after spatial batching and city travel',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const stage=new T.Group(),city={x:10,z:20},travel={city,x:10,z:20};
  const box={asset:'shape/box',...zero,size:[10,8,12],color:paint,travel};
  const parts=[{...box,plateId:'community/west'},{...box,x:32,plateId:'community/east'},
    {...box,plateId:'community/west',x:16},{...box,x:48,mesh:triangle,plateId:'community/east'}];
  buildWorkshopMeshes(T,stage,resource=>resource,{workshopParts:parts},[]);
  const meshes=[];
  stage.traverse(object=>{if(object.isMesh)meshes.push(object);});
  assert.equal(meshes.length,3,'two boxes on the west plate still share a draw');
  const counts=id=>meshes.filter(mesh=>mesh.userData.plateId===id).map(mesh=>mesh.geometry.attributes.position.count).sort((a,b)=>a-b);
  assert.deepEqual(counts('community/west'),[72]);
  assert.deepEqual(counts('community/east'),[3,36]);
  const before=meshes.map(mesh=>mesh.getWorldPosition(new T.Vector3()));
  city.x+=9;city.z-=4;
  meshes.forEach((mesh,i)=>assert.deepEqual(mesh.getWorldPosition(new T.Vector3()).sub(before[i]).toArray(),[9,0,-4]));
});
function device(){let saved;return ()=>createWorkshop({storage:{getItem:()=>saved,setItem:(_,v)=>{saved=v;}},library});}
function layout(e){return composeWorkshop(base,e.projected(),library,[],'edit');}
test('over-target placements survive save and keep aligned paint and collision',()=>{
  const reopen=device(),w=reopen(),id=w.placeMesh('Walkway',triangle,{...zero,y:100},paint);
  w.setBudget(3);
  w.placeMesh('Second',triangle,zero,paint);
  const detail={vertices:[...triangle.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};
  w.attachDetail([id],detail);
  const reader=reopen();
  assert.deepEqual(reader.budget(),{vertices:6,polygons:2,limit:3,detailVertices:4,polygonLimit:4096});
  assert.deepEqual(normalizeEditorDocument(reader.document),reader.document);
  assert.equal(layout(reader).space.roundSolids.length,2);
  assert.throws(()=>reader.attachDetail([id],{...detail,vertices:[...triangle.vertices,[90,0,90]]}),/bounds/);
  const shared=device()();shared.replaceRemote({plates:[{id:w.document.id,document:w.document,revision:1}]});
  assert.deepEqual(layout(shared).space.roundSolids,layout(reader).space.roundSolids);
  assert.equal(normalizeEditorDocument({...w.document,vertexBudget:2}),null);
  reader.setBudget(3,1);
  reader.placeMesh('Other',triangle,zero,paint);
  assert.deepEqual(reopen().budget(),{vertices:9,polygons:3,limit:3,detailVertices:4,polygonLimit:1});
});
test('physical triangles catch feet, head and a horizontal sweep, leaving their open corners clear',()=>{
  const w=device()();w.placeMesh('Deck',triangle,{...zero,y:100},paint);
  w.placeMesh('Wall',{vertices:[[0,0,0],[0,80,0],[0,0,80]],faces:[[0,1,2]]},{...zero,x:100,y:100},paint);
  const l=layout(w),[deck,wall]=l.space.roundSolids,span=(x,z)=>workshopVerticalSpan(deck,x*scale,z*scale,0,scale);
  assert.deepEqual(span(10,10),{top:330*scale,bottom:330*scale});assert.equal(span(70,70),null);
  assert.equal(slideWorkshopShape(wall,10*scale,150*scale,10*scale,0,310*scale,32*scale,16*scale,scale),84*scale);
  assert.equal(slideWorkshopShape(wall,10*scale,150*scale,76*scale,0,285*scale,32*scale,0,scale),150*scale);
  const map={space:l.space,platforms:[]},plan={stride:0,gravity:100,leap:0},tick=b=>stepPlateBody(b,{},plan,map,400*scale);
  const player=spawnPlateBody(20,300,map);player.z=20*scale;
  for(let i=0;i<160&&!player.grounded;i++)tick(player);
  assert.equal(player.y,330*scale);assert(player.grounded);
  const under=spawnPlateBody(20,370,map);under.z=20*scale;under.vy=-16*scale;tick(under);
  assert.equal(under.y,362*scale);assert.equal(under.vy,0);
});
test('manual box union preserves the occupied volume, rotation, identity and undo; holes survive',()=>{
  const w=device()(),box={name:'Brick',parts:[{asset:'shape/box',...zero,size:[32,8,16]}]};
  const a=w.place(box,zero),b=w.place(box,{...zero,x:64,z:16,turn:2});
  const c=w.place(box,{...zero,x:50,z:40});
  assert.equal(w.budget().vertices,24);assert.throws(()=>w.optimize([a,c],'Bad'),/No shared/);
  assert.equal(w.optimize([a,b],'Wall'),a);
  assert.equal(w.budget().vertices,16);assert.deepEqual(w.projected().find(p=>p.placement===a).size,[64,8,16]);
  w.undo();assert.deepEqual(w.document.placements.map(p=>p.id),[a,b,c]);
});
test('welding transformed triangle parts keeps a shared edge and distinct triangles',()=>{
  const w=device()(),a=w.placeMesh('A',triangle,zero,paint),b=w.placeMesh('B',triangle,{...zero,x:80,z:80,turn:2},paint);
  w.optimize([a,b],'Square');
  assert.deepEqual(w.budget(),{vertices:4,polygons:2,detailVertices:0,limit:4096,polygonLimit:4096});
  assert.equal(layout(w).space.roundSolids.length,2);
});
