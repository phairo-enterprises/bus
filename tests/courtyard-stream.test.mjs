import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {buildPaving,createWorldLayout,WORLD_PLACES} from '../plate/world-landmarks.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createWorldTerrain} from '../plate/world-terrain.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {plateFloorAt,plateFloorAtFixed} from '../plate/tectonic-plates.js';
import {BASIS_SCALE,PLATE_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {TERRAIN_CHUNKS,TERRAIN_CELLS,TERRAIN_CELL_SIZE,TERRAIN_OVERVIEW} from '../plate/courtyard-catalog.js';

const slabs=createWorldTerrain(worldToPlate);
const tiles=new Map();
for(const [id,chunk] of Object.entries(TERRAIN_CHUNKS)) {
  const bytes=await readFile(new URL('..'+chunk.url,import.meta.url));
  assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),chunk.integrity);
  assert.equal(bytes.length,chunk.bytes);
  tiles.set(id,JSON.parse(bytes));
}

test('every closed cell footprint refers to the original signed slab without cutting its grade',()=>{
  const owned=new Set(),cell=n=>Math.floor(n/TERRAIN_CELL_SIZE);
  for(const [owner,rows] of tiles)for(const [i,p] of rows) {
    assert.deepEqual(p,slabs[i]);
    assert(!owned.has(i));owned.add(i);
    for(let x=cell(p.minX);x<=cell(p.maxX);x++)for(let z=cell(p.minZ);z<=cell(p.maxZ);z++)
      assert(TERRAIN_CELLS[x+','+z]?.includes(owner));
  }
  assert.equal(owned.size,slabs.length);
});

test('a streamed sphere traverses the east runway cell seam on the same integer ticks as the authored grade',async()=>{
  const requests=[];
  const cameraBasis=()=>({rightX:BASIS_SCALE,rightZ:0});
  const full=createPlateGame(null,{cameraBasis});
  const stream=createPlateGame(null,{cameraBasis,async readTerrainTile(id){requests.push(id);return tiles.get(id);}});
  for(const game of [full,stream])game.start({mode:'play'});
  const tick=async game=>{
    const target=game.getState().tick+1;
    for(let i=0;i<6 && game.getState().tick<target;i++){
      game.step();
      await new Promise(done=>setImmediate(done));
    }
    assert.equal(game.getState().tick,target);
  };
  await tick(stream);await tick(full);
  const initial=requests.length;assert(initial>0 && initial<tiles.size);
  const p=slabs.find(p=>p.id==='east-runway'),x=4020,z=Math.round((p.minZ+p.maxZ)/2);
  const y=plateFloorAtFixed(p,x*PLATE_SCALE,z*PLATE_SCALE,PLATE_SCALE)/PLATE_SCALE;
  for(const game of [full,stream]){
    assert(game.placeActor({x,y,z},{arrival:true}));
    game.press('right');
  }
  while(full.getState().actor.x<4120){
    await tick(stream);await tick(full);
    assert.deepEqual(stream.getState().actor,full.getState().actor);
    assert(stream.getState().tick<800);
  }
  const local=stream.getState().map.space, names=local.populationSites.map(p=>p.id);
  assert.doesNotThrow(()=>structuredClone(stream.getState()),'OBS must be able to receive the updated map');
  assert(local.plates.length<full.getState().map.space.plates.length);
  assert.deepEqual(names,full.getState().map.space.plates.map(p=>p.id));
  assert(local.residentSupport.has('east-runway'));
  assert(local.terrainPreview.length>0);
  stream.placeActor({x:17000,y:0,z:11000},{arrival:true});
  await tick(stream);
  const far=stream.getState().map.space;
  assert.equal(far.populationSites,local.populationSites);
  assert(!far.residentSupport.has('east-runway'));
});

test('distant ramp meshes reach all four authored corners',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const authored=new Map(slabs.map(p=>[p.id,p]));
  const ramps=TERRAIN_OVERVIEW.filter(p=>p.previewGradeX || p.previewGradeZ);
  assert(ramps.length>0);
  const stage=new T.Group();
  buildPaving(T,stage,resource=>resource,{plates:[],terrainPreview:ramps});
  stage.updateMatrixWorld();
  for(const [i,p] of ramps.entries()){
    const mesh=stage.children[i], vertices=mesh.geometry.getAttribute('position');
    const tops=new Map();
    for(let j=0;j<vertices.count;j++){
      const vertex=new T.Vector3().fromBufferAttribute(vertices,j).applyMatrix4(mesh.matrixWorld);
      const key=vertex.x+','+vertex.z;
      tops.set(key,Math.max(tops.get(key)??-Infinity,vertex.y));
    }
    for(const x of [p.minX,p.maxX])for(const z of [p.minZ,p.maxZ]){
      assert(tops.get(x+','+z)===-plateFloorAt(authored.get(p.id),x,z),p.id);
    }
  }
});

test('upgrading ramp visuals preserves a resident’s meal history at the saved clock',()=>{
  const {map,actor}=createPlateGame(null).start({mode:'play'});
  const {space}=createCourtyardStream(()=>{}).layout(createWorldLayout(WORLD_PLACES));
  const sandbox=createWorldSandbox({});
  sandbox.setOnline(true);
  const population=sandbox.populationForFrame({version:1,seed:318,tick:1500},1500);
  population.view({...map,space},actor);
  for(const [tick,meals] of [[1500,0],[100000,7]]){
    population.sampleTick(tick);
    const status=population.residentDining('bot',12);
    assert.deepEqual([status.restaurantId,status.activity,status.meals],['restaurant-peer','Going to eat',meals]);
  }
});
