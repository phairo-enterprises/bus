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

test('a textured two-triangle courtyard retains its open center and source paint',()=>{
  const source=courtyard(),b=bakeEnvironmentGeometry(T,source,true);
  assert.equal(b.sourceCount,16);assert.equal(b.proxyCount,2);
  const tex=b.texture.image;
  const pixel=(x,y)=>Array.from(tex.data.subarray((y*tex.width+x)*4,(y*tex.width+x)*4+4));
  assert.deepEqual(pixel(48,16),[0,0,0,0]);
  assert.deepEqual(pixel(59,6),[255,128,255,255]);
  const mesh=new T.Mesh(source,new T.MeshBasicMaterial({vertexColors:true}));
  const stage=new T.Group(),p=createEnvironmentProxies(T);stage.add(mesh);
  const camera=new T.PerspectiveCamera(55,1,1,10000);camera.position.z=1000;camera.updateMatrixWorld(true);
  try{
    p.index(stage,new Set([mesh]),'courtyard');
    assert.equal(p.select(mesh,8,9,camera,800),false);
    assert.equal(p.select(mesh,10,9,camera,800),true);
    const ray=new T.Raycaster(new T.Vector3(1.5,1.5,5),new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObject(mesh).length,0);
    const uid=mesh.geometry.uuid;
    ray.ray.origin.x=2.5;assert.ok(ray.intersectObject(mesh).length);
    assert.equal(mesh.geometry.uuid,uid);
    camera.position.z=1;camera.updateMatrixWorld(true);
    assert.equal(p.select(mesh,10,9,camera,800),false);
    assert.equal(mesh.geometry,source);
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
    assert.deepEqual(parcels.map(mesh=>mesh.geometry.attributes.position.count/3),[6,6]);
    for(const mesh of parcels){
      const b=mesh.environmentLod.bake;
      assert.ok(b.card);assert.equal(b.texture.image.width,512);
      assert.equal(mesh.material.normalMap,b.normalTexture);
      assert.ok(b.texture.image.data.some((v,i)=>i%4===3 && v===255));
      assert.ok(b.texture.image.data.some((v,i)=>i%4===3 && v===0));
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
