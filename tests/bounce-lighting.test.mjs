import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createBounceLighting,lightPixels,paintBounceTriangle} from '../plate/bounce-lighting.js';
import {arcadeColors,courtyardFinish} from '../plate/arcade-palette.js';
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

test('the demo reads the local GPU bake only for its original layout, appearance and plate revision',()=>{
  const {map,stage,camera,slab}=scene(),base=slab.material;
  const floor=worldSpace.plates.find(p=>p.id==='backup-strats');
  assert.equal(lightRevision(floor),demoLightTiles[floor.id][0]);
  map.space.plates=[floor];map.worldLayout={signature:'courtyard;terrain:0,0'};
  for(const object of stage.children)object.userData.plateId=floor.id;
  let mode='demo';
  const lighting=createBounceLighting(T,{settings:()=>mode,exchange:()=>assert.fail('offline demo touched shared lighting')});
  function visit(demo){for(let t=0;t<30;t++)lighting.frame(map,stage,camera,t*210,16,demo);}
  visit(false);assert.equal(slab.material,base);
  visit(true);assert.ok(slab.bounceLightTile);assert.notEqual(slab.material,base);
  const quadrants=[0,4,8,12].map(shift=>(demoLightTiles[floor.id][1]>>shift)&15);
  assert.deepEqual(slab.bounceLightTile.texture.image.data,lightPixels(quadrants));
  visit(false);assert.equal(slab.material,base);
  map.worldLayout.signature='courtyard;workshop:1;terrain:0,0';
  visit(true);assert.equal(slab.material,base);
  map.worldLayout.signature='courtyard';
  map.space.plates=[{...floor,color:floor.color^0xffffff}];
  visit(true);assert.equal(slab.material,base);
  map.space.plates=[floor];visit(true);assert.ok(slab.bounceLightTile);
  mode='off';visit(true);assert.equal(slab.material,base);
  lighting.clear();
});

test('only the observed plate receives a shared palette texture, and its unchanged vote reuses the material',()=>{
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
  const baked=slab.material,tile=slab.bounceLightTile;
  assert.notEqual(baked,base);assert.equal(slab.geometry,geometry);assert.ok(wall.bounceLightTile);
  const shader={uniforms:{},vertexShader:T.ShaderLib.basic.vertexShader,fragmentShader:T.ShaderLib.basic.fragmentShader};
  baked.onBeforeCompile(shader);
  assert.equal(shader.uniforms.bouncePatch.value,tile.texture);
  assert.match(shader.vertexShader,/bouncePosition=/);
  assert.match(shader.fragmentShader,/texture2D\(bouncePatch/);
  assert.equal(tile.texture.magFilter,T.NearestFilter);assert.equal(tile.texture.image.width,8);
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
  assert.equal(slab.bounceSurfaceCount,0);assert.equal(slab.bounceLightTile,undefined);
});

test('Canvas maps the same palette sectors across floors and walls, with no lighting solve in receive mode',()=>{
  const {slab,stage,camera,map}=scene();
  let uploaded,samples=0;
  const doc={createElement:()=>({getContext:()=>({createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    putImageData:data=>{uploaded=data.data;}})})};
  const exchange={setMode(){},see(){},lookup:()=>({quadrants:[5,0,0,5],saturated:true}),observe:()=>samples++};
  const lighting=createBounceLighting(T,{canvasOnly:true,document:doc,settings:()=>'receive',exchange:()=>exchange});
  for(let i=0;i<12;i++)lighting.frame(map,stage,camera,i*210,18);
  assert.deepEqual([...uploaded],[...lightPixels([5,0,0,5])]);assert.equal(samples,0);
  const allowed=courtyardFinish(arcadeColors.red).enamel;
  let ink=0;
  for(let i=0;i<uploaded.length;i+=4)if(uploaded[i+3]){
    assert.equal(uploaded[i+3],255);assert.equal(uploaded[i]*65536+uploaded[i+1]*256+uploaded[i+2],allowed);ink++;
  }
  assert.equal(ink,6);
  const images=[];
  const context={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},transform(){},drawImage:i=>images.push(i)};
  const a={x:0,y:0,wx:-80,wy:0,wz:-80},b={x:0,y:20,wx:-80,wy:0,wz:80};
  paintBounceTriangle(context,slab.bounceLightTile,a,b,{x:20,y:0,wx:80,wy:0,wz:-80});
  paintBounceTriangle(context,slab.bounceLightTile,a,b,{x:20,y:0,wx:-80,wy:80,wz:-80});
  assert.deepEqual(images,[slab.bounceLightTile.image,slab.bounceLightTile.image]);
  lighting.clear();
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
  assert.ok(reads.length);assert.ok(slab.bounceLightTile);assert.equal(samples.length,0);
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
  assert.equal(reads[0].revision,lightRevision(floor));assert.equal(slab.bounceLightTile.plate,floor);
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
