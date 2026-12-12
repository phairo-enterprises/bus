import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPixelSurfaceMaterial} from '../plate/pixel-surface.js';
import {createBounceLighting} from '../plate/bounce-lighting.js';
import {lightRevision} from '../plate/light-revision.js';
import {TERRAIN_OVERVIEW,TERRAIN_CELLS} from '../plate/courtyard-catalog.js';
import {createTutorialMap} from '../plate/tutorial-rooms.js';
import {buildTutorialScene} from '../plate/tutorial-scene.js';
import {EngineLessons} from '../tutorial-catalog.js';
import {exchangeLighting} from '../spacetimedb/src/world-lighting.mjs';
import {createWorldTerrain} from '../plate/world-terrain.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {worldSpace} from '../plate/world-landmarks.js';
import {demoLightTiles} from '../plate/demo-light-tiles.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function scene(){
  const floor={id:'slab',minX:-160,maxX:160,minZ:-180,maxZ:180,floor:0,thickness:12,color:0x444444};
  const map={id:'backup-strats',space:{plates:[floor]}},stage=new T.Group();
  function shape(x,y,z,w,h,d,color,surface){
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({color}));
    mesh.position.set(x,y,z);mesh.userData.plateId=floor.id;mesh.userData.surveySurface=surface;stage.add(mesh);
    return mesh;
  }
  const slab=shape(0,-6,0,320,12,360,0x444444,true);
  const wall=shape(130,60,0,10,120,500,0xff0000,false);
  const camera=new T.PerspectiveCamera(48,1,1,5000);camera.position.set(0,120,100);camera.lookAt(0,0,0);camera.updateMatrixWorld();
  return {floor,slab,wall,map,stage,camera};
}

test('the demo reads the local geometry bake only for its original layout, appearance and plate revision',()=>{
  const {map,stage,camera,slab}=scene(),base=slab.material;
  const floor=worldSpace.plates.find(p=>p.id==='backup-strats');
  assert.equal(lightRevision(floor),demoLightTiles[floor.id][0]);
  map.space.plates=[floor];map.worldLayout={signature:'courtyard;terrain:0,0'};
  for(const object of stage.children)object.userData.plateId=floor.id;
  let mode='demo';
  const lighting=createBounceLighting(T,{settings:()=>mode,exchange:()=>assert.fail('offline demo touched shared lighting')});
  function visit(demo){for(let t=0;t<30;t++)lighting.frame(map,stage,camera,t*210,16,demo);}
  visit(false);assert.equal(slab.material,base);
  visit(true);assert.ok(slab.bounceLightBake);assert.notEqual(slab.material,base);
  const quadrants=[0,4,8,12].map(shift=>(demoLightTiles[floor.id][1]>>shift)&15);
  assert.deepEqual(slab.bounceLightBake.quadrants,quadrants);
  assert.ok(slab.material.vertexColors && !slab.material.map);
  visit(false);assert.equal(slab.material,base);
  map.worldLayout.signature='courtyard;workshop:1;terrain:0,0';
  visit(true);assert.equal(slab.material,base);
  map.worldLayout.signature='courtyard';
  map.space.plates=[{...floor,color:floor.color^0xffffff}];
  visit(true);assert.equal(slab.material,base);
  map.space.plates=[floor];visit(true);assert.ok(slab.bounceLightBake);
  mode='off';visit(true);assert.equal(slab.material,base);
  lighting.clear();
});

test('only the observed plate receives baked vertex colors, and an unchanged vote reuses the mesh',()=>{
  const {floor,slab,wall,map,stage,camera}=scene();
  const base=slab.material,geometry=slab.geometry,otherMaterial=wall.material;
  const calls=[],observations=[];
  let mode='off',record={quadrants:[5,0,0,5],directions:0xfffffffe,samples:31,saturated:false};
  const exchange={setMode(){},see:o=>calls.push(o),lookup:()=>record,observe:o=>observations.push(o)};
  const lighting=createBounceLighting(T,{settings:()=>mode,exchange:()=>exchange});
  function frame(n){lighting.frame(map,stage,camera,n*210,18);}
  for(let t=0;t<4;t++)frame(t);
  assert.equal(calls.length,0);
  mode='receive';
  for(let t=4;t<20;t++)frame(t);
  assert.ok(calls.some(c=>c.plateId===floor.id));assert.equal(observations.length,0);
  const baked=slab.material,tile=slab.bounceLightBake;
  assert.notEqual(baked,base);assert.notEqual(slab.geometry,geometry);assert.ok(wall.bounceLightBake);
  assert.equal(slab.material.map,null);
  assert.deepEqual(tile.quadrants,record.quadrants);
  assert.deepEqual(slab.geometry.attributes.position.array,geometry.attributes.position.array);
  const bakedPaint=slab.geometry.attributes.color;
  assert.ok(Math.max(...bakedPaint.array)>1);
  assert.equal(bakedPaint.getY(0),1);
  assert.equal(bakedPaint.getZ(0),1);
  assert.equal(geometry.attributes.color,undefined);
  record={...record,samples:32};
  for(let t=20;t<25;t++)frame(t);
  assert.equal(slab.material,baked);assert.equal(slab.bounceEdition,1);
  mode='contribute';
  for(let t=25;t<35;t++)frame(t);
  assert.ok(observations.length>0);
  assert.deepEqual(observations[0].quadrants,[5,5,5,5],'all four traced rays reach the authored red side wall');
  assert.equal(observations[0].direction,0);
  camera.lookAt(0,300,400);camera.updateMatrixWorld();
  const count=observations.length;
  record={...record,quadrants:[7,7,7,7]};
  for(let t=35;t<44;t++)frame(t);
  assert.equal(observations.length,count);assert.equal(slab.material,baked);
  camera.lookAt(0,0,0);camera.updateMatrixWorld();
  for(let t=44;t<53;t++)frame(t);
  assert.notEqual(slab.material,baked);
  mode='off';frame(54);
  assert.equal(slab.material,base);assert.equal(wall.material,otherMaterial);
  assert.equal(slab.geometry,geometry);assert.equal(slab.bounceSurfaceCount,0);assert.equal(slab.bounceLightBake,undefined);
});

test('tile arrival and departure retain the light mesh on an unchanged receiver',()=>{
  const {floor,slab,map,stage,camera}=scene();
  const exchange={setMode(){},see(){},lookup:()=>({quadrants:[5,0,0,5],directions:0xffffffff})};
  const lighting=createBounceLighting(T,{settings:()=>'receive',exchange:()=>exchange});
  const advance=from=>{for(let t=from;t<from+20;t++)lighting.frame(map,stage,camera,t*210,16);};
  advance(0);
  const baked=slab.geometry;assert.ok(slab.bounceLightBake);
  const other={...floor,id:'neighbor',minX:400,maxX:720},neighbor=slab.clone();
  neighbor.geometry=new T.BoxGeometry(320,12,360);neighbor.position.x=560;neighbor.userData.plateId=other.id;
  stage.add(neighbor);map.space.plates=[floor,other];lighting.updateTerrain(map.space,[neighbor]);advance(20);
  assert.equal(slab.geometry,baked);
  lighting.removeTerrain([neighbor]);stage.remove(neighbor);map.space.plates=[floor];lighting.updateTerrain(map.space,[]);advance(40);
  assert.equal(slab.geometry,baked);assert.equal(slab.bounceEdition,1);lighting.clear();
});

test('actor lighting survives a live cabinet swapping backing paint for a pixel shader',()=>{
  const {floor,wall,map,stage,camera}=scene();
  const lighting=createBounceLighting(T,{actorLighting:true,settings:()=>'auto'});
  const screen=new T.Mesh(new T.PlaneGeometry(120,120),new T.MeshBasicMaterial({color:0x00ff00}));
  screen.rotation.y=-Math.PI/2;
  screen.position.set(100,60,0);
  screen.userData.plateId=floor.id;
  screen.userData.cabinetPane={width:120,height:120};
  stage.add(screen);
  for(let n=0;n<10;n++)lighting.frame(map,stage,camera,n*220,16,true);
  const logo=createPixelSurfaceMaterial(T,new T.Texture());
  screen.material=logo;
  for(const [i,x] of [35,70,98].entries()){
    const probe=lighting.actorLight(new T.Vector3(x,50,0),11000+200*i);
    assert.ok(probe.r>probe.g && probe.g===probe.b,'a display swap cannot mask the colored wall behind it');
  }
  for(let n=0;n<420;n++)lighting.frame(map,stage,camera,12000+n*220,16,true);
  assert.equal(screen.material,logo);
  assert.ok(!screen.bounceLightBake);
  assert.ok(wall.bounceLightBake);
  lighting.clear();
});

test('a temporarily colorless indexed mesh cannot poison actor probes or get baked into a display shader',()=>{
  const {map,stage,camera,wall}=scene();
  const lighting=createBounceLighting(T,{actorLighting:true,settings:()=>'auto'});
  const paint=wall.material;
  for(let t=0;t<8;t++)lighting.frame(map,stage,camera,t*210,16);
  const shader=createPixelSurfaceMaterial(T,new T.Texture());
  wall.material=shader;
  const probe=lighting.actorLight(new T.Vector3(64,10,0),3000);
  assert.ok(Number.isFinite(probe.r) && probe.r===probe.g && probe.g===probe.b);
  for(let n=0;n<420;n++)lighting.frame(map,stage,camera,3200+n*220,16);
  assert.equal(wall.material,shader);
  wall.material=paint;
  const back=lighting.actorLight(new T.Vector3(96,10,0),120000);
  assert.ok(back.r>back.g && back.g===back.b);
  lighting.clear();
});

test('automatic lighting bakes a changed offline world once and reuses local character ray probes',()=>{
  const {map,stage,camera,slab}=scene(),source=slab.geometry;
  const lighting=createBounceLighting(T,{actorLighting:true,settings:()=>'auto',exchange:()=>assert.fail('local bake used a network service')});
  for(let t=0;t<1000;t++)lighting.frame(map,stage,camera,t*210,16);
  assert.ok(slab.bounceLightBake);
  assert.equal(slab.material.vertexColors,true);assert.equal(slab.material.map,null);
  const baked=slab.geometry;
  for(let t=1000;t<1080;t++)lighting.frame(map,stage,camera,t*210,16);
  assert.equal(slab.geometry,baked);
  const point=new T.Vector3(64,10,0);
  const probe=lighting.actorLight(point,300000);
  assert.ok(probe.r>probe.g && probe.g===probe.b);
  assert.equal(lighting.actorLight(point.clone().addScalar(1),300001),probe);
  lighting.clear();assert.equal(slab.geometry,source);
});

test('compact authority terrain and full streamed geometry agree on each lighting revision',()=>{
  const full=new Map(createWorldTerrain(worldToPlate).map(p=>[p.id,p]));
  for(const p of TERRAIN_OVERVIEW)assert.equal(lightRevision(p),lightRevision(full.get(p.id)),p.id);
  const sample=TERRAIN_OVERVIEW[0];
  assert.notEqual(lightRevision(sample),lightRevision({...sample,color:sample.color^0xffffff}));
});

test('a partial stream displays saved light but never casts a dark vote for a missing neighbor',()=>{
  const {map,stage,camera,slab}=scene();
  map.space.terrainPreview=[];
  const reads=[],samples=[];
  const exchange={setMode(){},see:r=>reads.push(r),lookup:()=>({directions:0xfffffffe,quadrants:[5,5,5,5]}),
    observe:o=>samples.push(o)};
  const lighting=createBounceLighting(T,{settings:()=>'contribute',exchange:()=>exchange});
  let now=0;
  function visit(){for(let i=0;i<15;i++)lighting.frame(map,stage,camera,now+=210,16);}
  visit();
  assert.ok(reads.length);assert.ok(slab.bounceLightBake);assert.equal(samples.length,0);
  map.space.installedTerrainOwners=new Set(Object.values(TERRAIN_CELLS).flat());
  map.space.installedTerrainOwners.delete('0,0');
  visit();assert.equal(samples.length,0);
  map.space.installedTerrainOwners.add('0,0');
  visit();assert.ok(samples.length);assert.deepEqual(samples[0].quadrants,[5,5,5,5]);
  lighting.clear();
});

test('frozen courtyard exhibits use the original footprint and receive without contributing',()=>{
  const {map,stage,camera,floor,slab}=scene();
  map.id='cabinet-exhibit';map.cabinetExhibit={sourcePlates:[floor]};
  map.space.plates=[{...floor,minX:0}];
  const reads=[],samples=[];
  const exchange={setMode(){},see:o=>reads.push(o),lookup:()=>({quadrants:[5,0,0,5]}),observe:o=>samples.push(o)};
  const lighting=createBounceLighting(T,{settings:()=>'contribute',exchange:()=>exchange});
  for(let i=0;i<16;i++)lighting.frame(map,stage,camera,i*210,16);
  assert.equal(reads[0].revision,lightRevision(floor));assert.equal(slab.bounceLightBake.plate,floor);
  assert.equal(samples.length,0);lighting.clear();
});

test('an optical ray in the authored tutorial posts a namespaced sector accepted by the active authority',()=>{
  const map=createTutorialMap(EngineLessons),stage=new T.Group(),resources=new Set();
  const paint={clearRect(){},fillRect(){},fillText(){},measureText:t=>({width:t.length*5})};
  buildTutorialScene(T,stage,o=>(resources.add(o),o),map,{createElement:()=>({getContext:()=>paint})});
  const room=map.tutorial.rooms[0],camera=new T.PerspectiveCamera(48,1,1,800);
  camera.position.set(room.x,-room.y+160,room.z+20);camera.lookAt(room.x,-room.y,room.z);
  camera.updateMatrixWorld();
  const reads=[],observations=[];
  const exchange={setMode(){},see:o=>reads.push(o),lookup:()=>null,observe:o=>observations.push(o)};
  const lighting=createBounceLighting(T,{settings:()=>'contribute',exchange:()=>exchange});
  for(let i=0;i<65;i++)lighting.frame(map,stage,camera,i*210,16);
  assert.ok(reads.length);assert.ok(observations.length);assert.ok(observations.every(o=>o.plateId.startsWith('engine-tutorial/')));
  const o=observations[0],rows=new Map();
  const table={id:{find:id=>rows.get(id),update:r=>rows.set(r.id,r)},insert:r=>rows.set(r.id,r),iter:()=>rows.values()};
  const returnTile=exchangeLighting(table,JSON.stringify({read:[o.plateId],observations:[{id:o.plateId,cycle:0,
    direction:o.direction,revision:o.revision,ink:o.quadrants.reduce((s,c,i)=>s|(c<<(4*i)),0)}]}),42);
  assert.deepEqual(returnTile.missing,[]);assert.equal(returnTile.tiles[0].samples,1);
  lighting.clear();for(const r of resources)r.dispose();
});

test('a Windows actor receives traced scene irradiance, reuses the acceleration structure and ignores an obsolete response',async()=>{
  const {map,stage,camera}=scene(),requests=[],wait=()=>new Promise(done=>setTimeout(done,5));
  let staleReply;
  const lighting=createBounceLighting(T,{settings:()=>'auto',actorLighting:true,async fetchNative(path,options){
    assert.equal(path,'/local-api/actor-light');
    if(options.method==='HEAD')return {status:204};
    const body=JSON.parse(options.body);requests.push(body);
    const reply={ok:true,json:async()=>({backend:'vulkan-ray-query',adapter:'test GPU',rgb:body.probes.map(()=>[.8,.4,.2])})};
    if(requests.length===2)return {ok:false,status:409};
    if(requests.length===4)return new Promise(done=>{staleReply=()=>done(reply);});
    return reply;
  }});
  for(let i=0;i<64;i++)lighting.frame(map,stage,camera,i*210,16);
  let now=20000;
  async function until(point,read){
    for(let i=0;i<60 && !read();i++){
      lighting.actorLight(point,now+=260);
      await wait();
    }
    assert.ok(read());
  }
  const point=new T.Vector3(1,8,1);
  await until(point,()=>lighting.inspect().completed===1);
  const native=lighting.actorLight(point,now+=260);
  assert.equal(lighting.inspect().backend,'vulkan-ray-query');
  assert.ok(Math.abs(native.r-(.35+.65*.8))<1e-6 && native.r>native.g && native.g>native.b);
  const [job]=requests;
  assert.equal(job.probes.length,6);assert.match(job.revision,/^[a-f0-9]{16}$/);
  assert.ok(job.triangles.length>0 && job.triangles.length<=512);
  assert.ok(job.triangles.some(t=>t.vertices.includes(125) && t.color[0]===1 && t.color[1]===0));
  await until(new T.Vector3(40,8,1),()=>lighting.inspect().completed===2);
  assert.equal(requests[1].triangles,undefined);
  assert.deepEqual(requests[2].triangles,job.triangles);
  await until(new T.Vector3(76,8,1),()=>!!staleReply);
  lighting.clear();staleReply();await wait();
  assert.equal(lighting.inspect().completed,2);assert.equal(lighting.inspect().backend,'cpu-rays');
});
