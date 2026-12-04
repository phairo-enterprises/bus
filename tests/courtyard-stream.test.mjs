import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createWorldTerrain} from '../plate/world-terrain.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {plateFloorAtFixed} from '../plate/tectonic-plates.js';
import {BASIS_SCALE,PLATE_SCALE} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {TERRAIN_CHUNKS,TERRAIN_CELLS,TERRAIN_CELL_SIZE,TERRAIN_OVERVIEW} from '../plate/courtyard-catalog.js';
import {groupCoursePreview} from '../plate/creator-district.js';
import {addTerrainPreviews} from '../plate/terrain-preview.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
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

test('the distant terrain preserves every authored footprint, grade, thickness and open gap',()=>{
  const batches=groupCoursePreview(TERRAIN_OVERVIEW),source=new Map(slabs.map(p=>[p.id,p]));
  const previews=batches.flatMap(b=>b.plates);
  assert.equal(previews.length,slabs.length);
  assert.equal(new Set(previews.map(p=>p.id)).size,slabs.length);
  for(const p of previews){
    const original=source.get(p.id);
    for(const key of ['minX','maxX','minZ','maxZ','floor','thickness','gradeX','gradeZ','color'])
      assert.equal(p[key],original[key]??0,p.id+' '+key);
  }
  const picks=['course-safeside-jungle-landing-0','course-safeside-jungle-landing-1',
    'east-runway','hollow-A0-0-prop-0'];
  const selected=previews.filter(p=>picks.includes(p.id)),stage=new T.Group();
  addTerrainPreviews(T,stage,g=>g,[{kind:'solid',plates:selected}]);stage.updateMatrixWorld(true);
  const ray=new T.Raycaster(undefined,new T.Vector3(0,-1,0));
  const top=(x,z)=>{
    ray.ray.origin.set(x,10000,z);
    return ray.intersectObjects(stage.children)[0]?.point.y;
  };
  for(const p of selected){
    const x=.75*p.minX+.25*p.maxX,z=.25*p.minZ+.75*p.maxZ;
    assert.equal(top(x,z),-(p.floor+.25*p.gradeX+.75*p.gradeZ),p.id);
  }
  assert.equal(top(1564,2090),undefined,'the 34-unit first course gap remains open');
  assert(previews.filter(p=>p.region==='hollow-structure').length>=526);
});

test('a distant deck edge remains visible edge-on and the sorted front-face ranges reverse with the eye',()=>{
  const plates=Array.from({length:4},(_,i)=>({region:'course-test',color:0xabcdef,minX:100*i,
    maxX:100*i+60,minZ:0,maxZ:50,floor:0,thickness:12}));
  const stage=new T.Group();
  addTerrainPreviews(T,stage,g=>g,[{kind:'deck',plates}]);
  const inspect=(x,y,z)=>{
    const camera=new T.PerspectiveCamera(50,16/9,1,1000000);
    camera.position.set(x,y,z);camera.lookAt(130,0,0);camera.updateMatrixWorld();
    return stage.children.map(mesh=>{
      const [start,count]=mesh.previewRange(camera,1920,1080);
      const p=mesh.geometry.attributes.position,idx=mesh.geometry.index;
      for(let i=start;i<start+count;i+=3){
        const a=new T.Vector3().fromBufferAttribute(p,idx.getX(i)).add(mesh.position);
        const b=new T.Vector3().fromBufferAttribute(p,idx.getX(i+1)).add(mesh.position);
        const c=new T.Vector3().fromBufferAttribute(p,idx.getX(i+2)).add(mesh.position);
        const normal=b.sub(a).cross(c.sub(a));
        if(y!==-6)assert(normal.dot(camera.position.clone().sub(a))>=0);
      }
      return count/3;
    });
  };
  assert.equal(inspect(-100,100,200).reduce((a,b)=>a+b),24);
  assert.equal(inspect(500,-100,-250).reduce((a,b)=>a+b),24);
  assert.equal(inspect(130,3000,90000).reduce((a,b)=>a+b),8);
  assert(inspect(130,-6,90000).reduce((a,b)=>a+b)>0);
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
