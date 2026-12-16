import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {practiceGround} from '../plate/rat-course/ground.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {arcadeColors,courtyardFinish} from '../plate/arcade-palette.js';
import {selectGlass} from '../plate/plate-materials.js';
import {crossSection} from '../plate/survey-support.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const vec=([x,y,z])=>new T.Vector3(x,-y,z);
const close=(actual,expected,eps=.001)=>assert.ok(Math.abs(actual-expected)<eps,actual+' vs '+expected);

import {levelOneMap} from '../plate/rat-course/level-one.js';
import {connectedGround} from '../plate/rat-course/atlas/ground.js';
const editions={Registered:hub=>hub,Practice:practiceGround,Paired:levelOneMap,Connected:hub=>connectedGround(levelOneMap(hub))};
for(const [label,edition] of Object.entries(editions))test(label+' posts stay beside all 100 occupied blocks',t=>{
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});game.setRatRaceActive(true);
  const hub=game.getState().map;
  const course=edition(hub).sharedJungle;
  const {seats}=course.lineup,prior=structuredClone(seats),group=new T.Group(),resources=new Set();
  const own=o=>{resources.add(o);return o;};
  t.after(()=>{for(const resource of resources)resource.dispose();});
  assert.equal(mountRegisteredSurvey(T,group,own,course,false,true),true);
  assert.equal(group.children.filter(o=>o.userData.startingEnds).length,1);
  const solids=group.children.filter(m=>m.name==='Starting posts');
  const covers=group.children.filter(m=>m.name==='Starting post glass');
  assert.equal(solids.length,10);assert.equal(covers.length,10);
  const colors=courtyardFinish(arcadeColors.orange);
  const centers=[];
  for(const meshes of [solids,covers]){
    assert.deepEqual(meshes.flatMap(m=>m.userData.startingPosts),seats.map(s=>s.number));
    for(const m of meshes){
      assert.ok(resources.has(m.geometry)&&resources.has(m.material));
      assert.equal(m.material.map,null);assert.equal(m.geometry.attributes.uv,undefined);
      assert.ok(m.material.depthTest);
      assert.ok(m.geometry.boundingSphere.radius>0);
    }
  }
  for(const cover of covers){
    assert.equal(cover.geometry.index.count,10*12*3);
    assert.equal(cover.material.color.getHex(),colors.accent);
    assert.ok(cover.glassLod.every(m=>resources.has(m)&&!m.map));
    selectGlass(cover,0,10,20);
    assert.equal(cover.material.opacity,.52);assert.equal(cover.material.depthWrite,false);
    selectGlass(cover,20,10,20);
    assert.equal(cover.material.opacity,1);assert.equal(cover.material.depthWrite,true);
  }
  for(const m of solids){
    const g=m.geometry;
    assert.ok(m.material.vertexColors && m.material.depthWrite && !m.material.transparent);
    assert.equal(g.index.count,10*68*3);
    assert.equal(g.attributes.position.count,10*136);
    for(const [j,number]of m.userData.startingPosts.entries()){
      const seat=seats[number-1];
      const center=vec(seat.surface),up=vec(seat.normal).normalize();
      const side=vec(seat.forward).cross(up).normalize(),ahead=up.clone().cross(side);
      const p=i=>new T.Vector3().fromBufferAttribute(g.attributes.position,136*j+i);
      const foot=new T.Vector3();
      const bounds=new T.Box3().setFromPoints(Array.from({length:136},(_,i)=>p(i)));
      for(const other of seats){
        const feet=vec([other.x,other.y,other.z]),radius=course.space.radius;
        const body=new T.Box3(feet.clone().add(new T.Vector3(-radius,0,-radius)),feet.add(new T.Vector3(radius,32,radius)));
        assert.ok(!body.intersectsBox(bounds),'post '+number+' reaches racer '+other.number);
      }
      for(let i=132;i<136;i++){
        const corner=p(i);foot.addScaledVector(corner,.25);
        const delta=corner.clone().sub(center);
        close(delta.dot(up),0);
        assert.ok(Math.abs(delta.dot(side))>seat.width/2);
        assert.ok(Math.abs(delta.dot(ahead))<seat.depth/2);
        const ground=crossSection(course.space,corner.x,corner.z,0);
        assert.ok(ground.some(f=>f.id===seat.support && Math.abs(f.top+corner.y)<1.3),'foot support '+number);
        assert.ok(!ground.some(f=>f.id!==seat.support && f.top< -corner.y-2 && f.bottom> -corner.y+2),'buried foot '+number);
      }
      assert.ok(centers.every(p=>p.distanceTo(foot)>8));
      centers.push(foot);
      close(p(0).sub(foot).dot(up),24);
      close(p(0).distanceTo(p(1)),6);close(p(1).distanceTo(p(2)),5);
      assert.ok(p(1).sub(p(0)).cross(p(2).sub(p(0))).dot(up)>0);
      for(const other of seats){
        if(other===seat)continue;
        const n=vec(other.normal).normalize(),r=vec(other.forward).cross(n).normalize();
        const delta=foot.clone().sub(vec(other.surface));
        assert.ok(Math.max(Math.abs(delta.dot(r))-other.width/2,
          Math.abs(delta.dot(n.cross(r)))-other.depth/2)>4 ||
          Math.abs(delta.dot(vec(other.normal)))>36,'clear neighboring mark '+number);
      }
      assert.equal(occupiesStartingBlock(course.space,seat,{...seat,grounded:true}),true);
    }
  }
  assert.equal(centers.length,100);
  assert.deepEqual(seats,prior);
});
