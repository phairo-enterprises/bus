import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {survey} from '../plate/recovered-blocks.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function groups(){
  const scene=new T.Group();
  scene.add(new T.Group());
  assert.equal(mountRegisteredSurvey(T,scene,x=>x,recoveredJungle(jungleRace),false,true),true);
  return scene.children.filter(o=>o.userData.surveySurface && !o.userData.surveyWalkGlass);
}

test('a registered survey keeps original faces and inks at every map budget',()=>{
  for(const mesh of groups()){
    // Share the geometry with an ordinary mesh. Cache the ordinary grid
    // first to catch topology aliases between the two paths.
    const ordinary=new T.Mesh(mesh.geometry,mesh.material);
    const full=cabinetHologram(mesh,29,Infinity,T).parts[0];
    for(const limit of [24,48,128,384]){
      const control=cabinetHologram(ordinary,29,limit,T);
      const model=cabinetHologram(mesh,29,limit,T);
      assert.ok(model.cost>=control.cost,mesh.name);
      assert.ok(model.cost<=limit && model.cost>0);
      const {indices,sources,paint,vertices,faceInks}=model.parts[0];
      for(let i=0;i<indices.length;i+=3){
        const a=faceInks?.[i/3]??sources[indices[i]];
        assert.equal(a%3,0);
        for(let j=0;j<3;j++)assert.deepEqual(vertices[indices[i+j]],full.vertices[a+j],
          mesh.name+' mixed vertices at '+limit);
        assert.equal(paint[i/3],full.paint[a/3]);
      }
    }
  }
});

test('the opening shelf projection never bridges the measured gap',()=>{
  const mesh=groups().find(o=>o.name==='Super S9 / shelves');
  // Pixel centers on the 640 by 360 projection beneath a 1280 by 720 view.
  const camera=new T.PerspectiveCamera(46,16/9,1,482658);
  camera.position.set(207,796,-7361);
  camera.lookAt(480,528,-6720);camera.updateMatrixWorld();
  const hit=new T.Vector3(),ray=new T.Raycaster();
  for(const [x,y] of [[1053,451],[1152,327],[973,205]]){
    ray.setFromCamera(new T.Vector2((Math.floor(x/2)+.5)/320-1,1-(Math.floor(y/2)+.5)/180),camera);
    for(const limit of [Infinity,384]){
      const part=cabinetHologram(mesh,1,limit,T).parts[0];
      const points=part.vertices.map(p=>new T.Vector3(p.x,p.y,p.z)),ids=part.indices;
      for(let i=0;i<ids.length;i+=3){
        assert.equal(ray.ray.intersectTriangle(points[ids[i]],points[ids[i+1]],points[ids[i+2]],true,hit),null);
      }
    }
  }
});

test('all starting caps survive every budget and all upward walking caps survive full detail',()=>{
  const terrain=surveyedTerrain(),stage=groups();
  const starts=new Set(survey.lineup.seats.map(s=>s.support));
  const supports=new Set([...starts,...terrain.space.plates.map(p=>p.id),
    ...Object.values(survey.anchors).map(([id])=>id),...Object.values(survey.sites).map(([id])=>id)]);
  const stride=survey.faces.length*3;
  const found=new Set();
  let group=0;
  for(const parts of terrain.groups.values()){
    const mesh=stage[group++];
    for(const limit of [24,48,128,384]){
      const part=cabinetHologram(mesh,29,limit,T).parts[0];
      const offsets=new Set();
      let prev=-1;
      for(let i=0;i<part.indices.length;i+=3){
        const source=part.faceInks?.[i/3]??part.sources[part.indices[i]];
        assert.ok(source>prev,mesh.name+' source order');
        offsets.add(source);prev=source;
      }
      for(const [index,{id,points}] of parts.entries()){
        if(!starts.has(id) && (limit<384 || !supports.has(id)))continue;
        for(const face of [0,1]){
          const [a,b,c]=survey.faces[face].map(k=>new T.Vector3(...points[k]));
          if(b.sub(a).cross(c.sub(a)).y<=0)continue;
          assert.ok(offsets.has(index*stride+3*face),id+' '+face+' at '+limit);
          if(starts.has(id))found.add(id);
        }
      }
    }
  }
  assert.deepEqual(found,starts);
});
