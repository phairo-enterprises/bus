import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import {bakeEnvironmentGeometry,createEnvironmentProxies} from '../plate/environment-proxy.js';
import {buildWorldLandmarks,createWorldLayout,WORLD_PLACES} from '../plate/world-landmarks.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function courtyard(){
  const xyz=[],colors=[];
  for(let x=0;x<3;x++)for(let y=0;y<3;y++){
    if(x===1&&y===1)continue;
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
      xyz.push(x+i,y+j,0);colors.push(x===2?1:0,.5,y===0?1:0);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();
  return geometry;
}

test('geometric courtyard LOD preserves the open center and authored face colors',()=>{
  const source=courtyard(),b=bakeEnvironmentGeometry(T,source,true);
  const geometry=b?.geometry??source;
  const paint=geometry.attributes.color;
  assert.ok(paint && !b?.texture);
  const diagnostic=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true}));
  const ray=new T.Raycaster(new T.Vector3(1.5,1.5,5),new T.Vector3(0,0,-1));
  assert.equal(ray.intersectObject(diagnostic).length,0);
  ray.ray.origin.set(2.5,.5,5);
  const hit=ray.intersectObject(diagnostic)[0];assert.ok(hit);
  assert.deepEqual(new T.Color().fromBufferAttribute(paint,hit.face.a).toArray(),[1,.5,1]);
  const mesh=new T.Mesh(source,new T.MeshBasicMaterial({vertexColors:true}));
  const stage=new T.Group(),p=createEnvironmentProxies(T);stage.add(mesh);
  const camera=new T.PerspectiveCamera(55,1,1,10000);camera.position.z=1000;camera.updateMatrixWorld(true);
  try{
    p.index(stage,new Set([mesh]),'courtyard');
    assert.equal(p.select(mesh,8,9,camera,800),false);
    assert.equal(p.select(mesh,10,9,camera,800),Boolean(b));
    const ray=new T.Raycaster(new T.Vector3(1.5,1.5,5),new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObject(mesh).length,0);
    const uid=mesh.geometry.uuid;
    ray.ray.origin.x=2.5;assert.ok(ray.intersectObject(mesh).length);
    assert.equal(mesh.geometry.uuid,uid);
    camera.position.z=1;camera.updateMatrixWorld(true);
    assert.equal(p.select(mesh,10,9,camera,800),Boolean(b));
    p.select(mesh,0,9,camera,800);assert.equal(mesh.geometry,source);
  }finally{p.dispose();}
});

test('circulating docks show the actual destination and entire city parcels swap atomically in either direction',t=>{
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const layout=createWorldLayout(WORLD_PLACES);
  layout.space.plates=layout.space.plates.filter(p=>p.museumId==='museum-halo');
  const dock=layout.places.find(p=>p.exampleVisits?.some(v=>v.id==='museum-halo'));
  layout.places=[dock];
  const stage=new T.Group();buildWorldLandmarks(T,stage,r=>r,layout);
  const originalRoots=stage.children.slice(),p=createEnvironmentProxies(T);
  const getParcel=()=>stage.children.filter(o=>o.userData.cityParcel==='city/museum-halo');
  try{
    p.index(stage,new Set(stage.children),'world');
    const models=stage.children.find(o=>o.userData.landmarkId===dock.id).children.filter(o=>o.name.includes('district model'));
    assert.ok(models.length>=2&&models.length<=6);
    assert.ok(models.every(m=>m.geometry.attributes.color?.count>0));
    const parcels=getParcel(),far=new T.Vector3(15000,0,0);
    assert.ok(parcels.length>=2&&parcels.length<=6);
    p.prepare([far],null,0,(_k,d)=>d);
    assert.ok(parcels.every(o=>o.visible));
    const draws=p.inspect();assert.ok(draws.citySourceDraws>draws.cityParcels);
    const lens=new T.PerspectiveCamera(52,16/9,1,40000);
    lens.position.set(0,300,17000);lens.lookAt(0,0,0);lens.updateMatrixWorld(true);
    for(let frame=0;frame<12;frame++){
      p.prepare([lens.position],lens,720,(_k,d)=>d);
      for(const mesh of parcels)p.select(mesh,500,32,lens,720);
    }
    for(const mesh of parcels){
      assert.ok(mesh.geometry.attributes.position.count>=3);
      assert.ok(mesh.geometry.attributes.color?.count);
      assert.ok(!mesh.material.map && !mesh.material.normalMap);
    }
    const sourceEye=new T.Vector3(0,300,-17000);
    p.prepare([sourceEye],lens,720,(_k,d)=>d);
    for(const mesh of parcels){p.select(mesh,500,32,lens,720);assert.ok(!mesh.environmentLod.active||!mesh.environmentLod.bake.card);}
    const near=parcels[0].position.clone();
    p.prepare([far,near],null,0,(_k,d)=>d);assert.equal(parcels[0].visible,false);
    p.prepare([far],null,0,(_k,d)=>d);assert.ok(parcels.every(o=>o.visible));
    p.clearStage();assert.deepEqual(stage.children,originalRoots);
    const streamed=new T.Group(),originalDock=originalRoots.find(o=>o.userData.landmarkId===dock.id);
    const mirror=originalDock.clone(true);streamed.add(mirror);
    p.index(streamed,new Set([mirror]),'world');
    const retained=mirror.children.filter(o=>o.userData.cityDisplayParcel);
    assert.deepEqual(retained.map(o=>o.geometry.uuid),models.map(o=>o.environmentLod?.geometry.uuid??o.geometry.uuid));
    assert.ok(retained.every(o=>o.visible));
    p.dispose();assert.deepEqual(stage.children,originalRoots);
    assert.ok(originalRoots.every(o=>o.visible));
  }finally{p.dispose();}
});
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {buildLandmark} from '../plate/world-landmarks.js';
import {landmarkSolids} from '../plate/community-geometry.js';

test('a freshly selected workshop city draws its real custom mesh on either berth and keeps missing visits in place',t=>{
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const fixture={vertices:[[0,0,0],[37,0,0],[4,29,9]],faces:[[0,1,2]]};
  const selected={id:'gears',type:'city',name:'Published district',x:780,y:430,z:290,color:'#ddeeff',exampleId:'gauge/new',
    exampleDestination:'workshop/east%2Fspire',exampleVisits:[{id:'workshop/east%2Fspire'},{id:'community/west'}]};
  const left={x:40,y:0,z:5,turn:0,asset:'shape/box',plateId:'east/spire',mesh:fixture,detail:fixture,color:0xff0080};
  const right={...left,x:100,plateId:'community/west',community:{title:'West',ordinal:1},color:0x22aaff};
  function build(parts,place){
    const stage=new T.Group(),dock=buildLandmark(T,place,x=>x);
    stage.add(dock);
    buildWorkshopMeshes(T,stage,x=>x,{places:[place],workshopParts:parts},[],globalThis.document);
    const proxies=createEnvironmentProxies(T);proxies.index(stage,new Set(stage.children),'cold');
    const models=dock.children.filter(o=>o.userData.cityDisplayParcel);
    return {models,proxies,dock};
  }
  assert.deepEqual(landmarkSolids(selected),[]);
  const cold=build([],selected);
  assert.equal(cold.models.length,0);
  assert.equal(cold.dock.children.find(o=>o.isMesh).geometry.attributes.position.count/3,16);
  cold.proxies.dispose();
  const partial=build([left],selected);
  assert.equal(partial.models.length,1);assert.equal(new T.Color().fromBufferAttribute(partial.models[0].geometry.attributes.color,0).getHex(),0xff0080);
  const position=partial.models[0].position.toArray(),size=partial.models[0].scale.x;
  partial.proxies.dispose();
  const complete=build([left,right],{...selected,id:'halo'});
  assert.equal(complete.models.length,2);
  assert.deepEqual(complete.models[0].position.toArray(),position);assert.equal(complete.models[0].scale.x,size);
  assert.equal(new T.Color().fromBufferAttribute(complete.models[1].geometry.attributes.color,0).getHex(),0x22aaff);
  assert.equal(complete.models[0].geometry.attributes.position.count,3);
  complete.proxies.dispose();
  assert.notEqual(createWorldLayout([selected]).signature,createWorldLayout([{...selected,exampleVisits:[...selected.exampleVisits].reverse()}]).signature);
});
import {assembleCommunity} from '../plate/community-assembly.js';

test('title-matched attached rooms share the physical city model and keep their world spacing',t=>{
  const ctx={fillRect(){},fillText(){},measureText:()=>({width:40})};
  const original=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const place={id:'halo',type:'city',name:'Gears of War',x:500,y:430,z:100,color:'#a89977',exampleId:'gears',
    exampleDestination:'community/lead',exampleVisits:[{id:'community/lead'}]};
  const docs=['lead','annex'].map((key,i)=>({plateId:'community/'+key,community:{title:'Gears of War',ordinal:i},
    x:0,y:0,z:0,asset:'shape/box',turn:0,size:[100,100,80],color:i?0x3366cc:0xcc3333}));
  const parts=assembleCommunity(docs,[place],p=>({minX:p.x,minZ:p.z,maxX:p.x+100,maxZ:p.z+80}));
  assert.ok(parts.every(p=>p.cityOwner==='gears'));
  const stage=new T.Group(),dock=buildLandmark(T,place,x=>x);stage.add(dock);
  buildWorkshopMeshes(T,stage,x=>x,{places:[place],workshopParts:parts},[],globalThis.document);
  const p=createEnvironmentProxies(T);p.index(stage,new Set(stage.children),'world');
  const models=dock.children.filter(m=>m.userData.cityDisplayParcel);
  assert.ok(models.length);
  const paints=new Set(),box=new T.Box3();
  for(const model of models){
    model.updateMatrix();box.union(model.geometry.boundingBox.clone().applyMatrix4(model.matrix));
    const attr=model.geometry.attributes.color;
    for(let i=0;i<attr.count;i++)paints.add(new T.Color().fromBufferAttribute(attr,i).getHex());
  }
  assert.ok(paints.has(0x3366cc)&&paints.has(0xcc3333));
  const size=box.getSize(new T.Vector3());
  assert.ok(Math.abs(size.x/size.z-200/80)<1e-5);
  p.dispose();
});
