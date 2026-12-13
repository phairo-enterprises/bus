import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildDestinationGeometry} from '../plate/cabinet-preview.js';
import {cabinetExhibit,mountCabinetExhibit,setExhibitDestination} from '../plate/cabinet-exhibit.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const read=path=>readFileSync(new URL('..'+path,import.meta.url));
const own=resource=>resource;

test('registered terrain mounts synchronously without texture requests in the world, preview and exhibit',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{}});
  t.after(()=>previous?Object.defineProperty(globalThis,'document',previous):delete globalThis.document);
  const engine={...T,TextureLoader:class{load(){assert.fail('unexpected survey image request');}}};
  const course=recoveredJungle(jungleRace),scene=surveyedTerrain();
  let expected;
  for(const destination of [false,true])for(const materials of [false,true]){
    const stage=new T.Group();
    if(destination)buildDestinationGeometry(engine,stage,own,course,new T.BoxGeometry(),[],materials);
    else assert.ok(mountRegisteredSurvey(engine,stage,own,course,materials));
    const meshes=stage.children.filter(m=>m.name.startsWith('Super S9 / '));
    assert.equal(meshes.length,scene.groups.size);
    const hash=createHash('sha256');
    for(const mesh of meshes){
      const {position,color}=mesh.geometry.attributes;
      assert.ok(mesh.userData.staticGround && mesh.userData.surveySurface);
      assert.ok(mesh.material.vertexColors && !mesh.material.map);
      assert.equal(position.count,color.count);
      hash.update(position.array).update(color.array);
    }
    const digest=hash.digest('hex');
    expected??=digest;
    assert.equal(digest,expected);
  }
  const device={x:0,y:0,z:0,id:'subgame-2',name:'Rat Race',color:0x336699};
  const exhibit=cabinetExhibit({map:course,actor:device,devices:[device]},device,1,course);
  setExhibitDestination(exhibit,{map:course});
  const clipped=new T.Group();
  mountCabinetExhibit(engine,clipped,own,new T.BoxGeometry(),exhibit);
  const ground=clipped.children.filter(m=>m.name.startsWith('Super S9 / '));
  assert.ok(ground.length>0);
  for(const mesh of ground){
    assert.ok(mesh.userData.staticGround && mesh.userData.surveySurface);
    assert.ok(mesh.geometry.attributes.color && !mesh.material.map);
  }
});

test('the original textured survey stays addressable and verified outside startup',async()=>{
  const {finishData}=await import('../plate/recovered-finishes.js');
  const {mountSurveyFinishes}=await import('../plate/survey-materials.js');
  const {files,startup}=JSON.parse(read('/map-stream-manifest.json'));
  const images=finishData.images.map(name=>'/plate/'+name);
  for(const path of ['/plate/survey-materials.js','/plate/recovered-finishes.js',...images]){
    assert.ok(!startup.includes(path),path);
    const bytes=read(path);
    assert.equal(files[path].bytes,bytes.length);
    assert.equal(files[path].integrity,'sha256-'+createHash('sha256').update(bytes).digest('base64'));
  }
  const requests=[],stage=new T.Group(),copy=new T.Group();
  const loader={load(url,ready){
    requests.push(images.find(path=>url.endsWith(path)));
    const texture=new T.Texture();ready(texture);return texture;
  }};
  const terrain=surveyedTerrain();
  assert.equal(finishData.revision,11);
  assert.equal(finishData.ground,terrain.digest);
  assert.equal(images.length,18);
  for(const group of [stage,copy])mountSurveyFinishes(T,group,own,terrain,loader);
  assert.deepEqual(requests,images);
  assert.equal(stage.children.length,images.length);
  assert.equal(copy.children.length,stage.children.length);
  const mapping=createHash('sha256');
  let faces=0;
  for(const [i,mesh] of stage.children.entries()){
    const {position,uv}=mesh.geometry.attributes;
    assert.equal(uv.count,position.count);
    mapping.update(position.array).update(uv.array);
    faces+=position.count/3;
    assert.ok(mesh.material.map && mesh.geometry.attributes.uv);
    assert.equal(copy.children[i].material,mesh.material);
    assert.equal(copy.children[i].geometry,mesh.geometry);
  }
  assert.equal(faces,48576);
  // The R11 archive pairs each measured corner with the original texture coordinates.
  assert.equal(mapping.digest('hex'),'0089d697b03bdf22df1d1cd45c5ba1ac50966fcf40c717aa634b87ea06a572b3');
});
