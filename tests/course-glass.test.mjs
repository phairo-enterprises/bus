import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {addDepthCourse,finishCoursePlatform} from '../plate/course-slope.js';
import {buildCourseTerrain} from '../plate/course-terrain.js';
import {stageColors} from '../plate/arcade-palette.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {selectGlass} from '../plate/plate-materials.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const keep=x=>x;
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-4,x+' versus '+y);
const rain=new T.Vector3(0,-1,0);
function paneFinish(pane,ink){
  assert.equal(pane.material.color.getHex(),ink);
  assert.equal(pane.geometry.index.count,6);
  assert.ok(!pane.material.map && !pane.geometry.attributes.uv);
  const near=pane.material;
  assert.ok(near.transparent && near.opacity>0 && near.opacity<1 && near.depthTest && !near.depthWrite);
  const tint=pane.geometry.attributes.color;
  assert.ok(tint && new Set(tint.array).size>1);
  selectGlass(pane,15,10,20);
  assert.ok(pane.material.transparent && pane.material.opacity>near.opacity && pane.material.opacity<1);
  selectGlass(pane,20,10,20);
  assert.ok(!pane.material.transparent && pane.material.depthWrite);
  selectGlass(pane,0,10,20);
  assert.equal(pane.material,near);
}

test('one cabinet glass cover per physical landing spans the original cell seams',()=>{
  const profiles=new Map(),paint=new T.MeshLambertMaterial(),box=new T.BoxGeometry();
  box.clearGroups();
  let landings=0,cells=0,split=0;
  const shapes=new Set(),finishes=new Set();
  for(const map of PLATE_MAPS)for(const [x,y,width] of map.platforms){
    const ink=stageColors(map.depthCourse?.style).slope;
    const count=Math.ceil(width/(2*unitsPerMetre)),size=width/count;
    let cover;
    for(let i=0;i<count;i++){
      const mask=(i===0?1:0)|(i===count-1?2:0);
      const tile=new T.Mesh(box,paint);
      tile.scale.set(size,12,48);tile.position.set(x+(i+.5)*size,-y-6,0);
      const pane=finishCoursePlatform(T,tile,keep,profiles,mask,ink,i?0:count);
      if(!i)cover=pane;else assert.equal(pane,undefined);
      assert.ok(tile.material.depthWrite && !tile.material.transparent);
      assert.ok(tile.reliefLod.error*Math.max(size,48)>=.22*12);
      if(count>1)assert.equal(tile.children.length,0);
      cells++;
    }
    if(count>1){
      split++;
      assert.equal(cover.parent,null);
      paneFinish(cover,ink);shapes.add(cover.geometry);finishes.add(cover.material);
      const b=new T.Box3().setFromObject(cover);
      close(b.min.x,x+size*.05);close(b.max.x,x+width-size*.05);
      close(b.min.y,-y);close(b.max.y,-y);close(b.min.z,-21.6);close(b.max.z,21.6);
    }
    landings++;
  }
  assert.ok(landings>0 && split>0 && cells>landings);
  assert.equal(shapes.size,1);assert.ok(finishes.size<landings);
});

test('the close ledge has a real channel and a solid back under the glass',()=>{
  const profiles=new Map(),box=new T.BoxGeometry(),paint=new T.MeshLambertMaterial();
  for(const ends of [0,1,2,3]){
    const tile=new T.Mesh(box,paint);
    tile.scale.set(57,12,48);
    finishCoursePlatform(T,tile,keep,profiles,ends);
    tile.updateMatrixWorld(true);
    const cover=tile.children[0];
    paneFinish(cover,stageColors().slope);
    const g=tile.geometry,pos=g.attributes.position;
    for(let i=0;i<g.index.count;i+=3){
      const tri=[0,1,2].map(offset=>new T.Vector3().fromBufferAttribute(pos,g.index.getX(i+offset)));
      assert.ok(new T.Triangle(...tri).getArea()>1e-9);
    }
    for(const x of [-22,-10,0,10,22])for(const z of [-16,-7,0,9,16]){
      const ray=new T.Raycaster(new T.Vector3(x,12,z),rain);
      const top=ray.intersectObject(cover)[0],under=ray.intersectObject(tile,false)[0];
      close(top.point.y,6);assert.ok(under.point.y<6 && under.point.y>3);
    }
  }
});

test('shared canopy panes follow every authored incline and leave other terrace art alone',()=>{
  for(const id of ['rat-001','safeside-jungle']){
    const course=PLATE_MAPS.find(m=>m.id===id).depthCourse,stage=new T.Group();
    const before=structuredClone(course);
    addDepthCourse(T,stage,keep,course);stage.updateMatrixWorld(true);
    const levels=new Set();
    for(const [i,mesh] of stage.children.entries()){
      const p=course.plates[i],pane=mesh.children[0];
      paneFinish(pane,stageColors(course.style).slope);
      levels.add(pane.glassLod);
      const position=pane.geometry.attributes.position;
      for(let j=0;j<position.count;j++){
        const v=new T.Vector3().fromBufferAttribute(position,j).applyMatrix4(pane.matrixWorld);
        assert.ok(v.x>p.minX && v.x<p.maxX && v.z>p.minZ && v.z<p.maxZ);
        close(v.y,-p.floor-p.gradeX*(v.x-p.minX)/(p.maxX-p.minX));
      }
    }
    assert.equal(levels.size,1);assert.deepEqual(course,before);
  }
  for(const {depthCourse:course} of PLATE_MAPS){
    if(!course || course.style==='canopy')continue;
    const stage=new T.Group();addDepthCourse(T,stage,keep,course);
    stage.traverse(o=>assert.ok(!o.glassLod));
  }
});

test('a top-level pick reaches each cabinet landing on its physical plane',()=>{
  const box=new T.BoxGeometry(),paint=new T.MeshBasicMaterial();
  let count=0;
  for(const map of PLATE_MAPS){
    const stage=new T.Group(),tiles=[];
    function block(parent,x,y,z,w,h,d){
      const mesh=new T.Mesh(box,paint);
      mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
      tiles.push(mesh);return mesh;
    }
    buildCourseTerrain(T,stage,keep,{platforms:map.platforms},block,()=>paint);
    stage.updateMatrixWorld(true);
    const panes=stage.children.filter(o=>o.glassLod);
    assert.equal(panes.length,map.platforms.length);
    for(const [i,[x,y,w]] of map.platforms.entries()){
      const tile=tiles[i],pane=panes[i];
      assert.ok(tile.matrixWorld.equals(pane.matrixWorld));
      for(const [u,z] of [[.19,-14],[.71,11]]){
        const pick=new T.Raycaster(new T.Vector3(x+w*u,8-y,z),rain);
        const [hit]=pick.intersectObjects([tile,pane],false);
        assert.equal(hit?.object,pane,map.id+' landing '+i);
        close(hit.point.y,-y);
      }
      count++;
    }
  }
  assert.ok(count);
});
