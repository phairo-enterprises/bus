import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {buildBonusScene,buildBonusEntrance,bonusCameraStations,createBonusTraveler} from '../plate/bonus-scene.js';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {bonusEntrance} from '../plate/bonus-gallery.js';
import {plateFloorAt} from '../plate/tectonic-plates.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function stageFor(map){
  const stage=new T.Group(),update=buildBonusScene(T,stage,x=>x,map);
  return {stage,run:bonus=>update({bonus},.5),find:name=>stage.getObjectByName(name)};
}

test('each chapter draws its collision slabs, current target, clock and underlying spiral',()=>{
  for(const original of BONUS_MAPS){
    const {bonus}=original;
    const map={...original,space:{...original.space,plates:original.space.plates.concat(bonus.ribbonPlates)}};
    const {stage,run,find}=stageFor(map);
    run({stage:0,marker:bonus.points.spawn});
    assert.equal(find('time-gate-hand').visible,false);
    for(const plate of map.space.plates){
      const mesh=find(plate.id);
      assert.ok(mesh.userData.staticGround && mesh.userData.surveySurface);
      const pos=mesh.geometry.attributes.position;
      for(let i=0;i<4;i++){
        const x=mesh.position.x+pos.getX(i),z=mesh.position.z+pos.getZ(i);
        assert.equal(mesh.position.y+pos.getY(i),-plateFloorAt(plate,x,z));
      }
    }
    assert.ok(stage.children.some(p=>p.userData.plateId?.startsWith('spiral-board-')));
    const marker=find('current-objective');
    assert.equal(marker.position.x,bonus.points.spawn.x);
    assert.ok(marker.position.y>-bonus.points.spawn.y+55);
    const [start,...stations]=bonusCameraStations(map);
    assert.equal(start.z,bonus.points.spawn.z);
    assert.equal(stations.at(-1).z,bonus.points.portal.z);
    run({stage:2,marker:bonus.points.portal});
    assert.equal(marker.position.x,bonus.points.portal.x);
    assert.ok(find('time-gate-hand').visible);
    // These fixture totals include even the hidden props and the spiral below.
    // An author's target can be raised or lowered without changing the totals.
    const counts=stage.children.reduce(([vertices,triangles],m)=>{
      assert.ok(m.userData.ownerPlateId && m.userData.placementId,m.name);
      return [vertices+m.geometry.attributes.position.count,triangles+m.geometry.index.count/3];
    },[0,0]);
    const expected={'bonus-painting':[3701,2502],'bonus-dragon':[2844,2408],'bonus-quake':[3209,2436],
      'bonus-battlezone':[1964,1524],'bonus-gran-turismo':[8250,6976],'bonus-shenmue':[7831,4630]};
    assert.deepEqual(counts,expected[map.id]);
  }
});

test('physical beat progress moves the frame and releases the ribbon',()=>{
  const [gallery,court]=BONUS_MAPS;
  const g=stageFor(gallery),p=gallery.bonus.points;
  g.run({stage:0,frame:{...p.frame,x:p.frame.x+10}});
  assert.equal(g.find('loose-gilt-frame').position.x,p.frame.x+10);
  assert.ok(g.find('painted-summit').visible);
  g.run({stage:1,frame:p.mark});
  assert.equal(g.find('painted-summit').visible,false);
  const d=stageFor(court);
  d.run({stage:0});assert.ok(d.find('first-place-ribbon').visible);
  d.run({stage:1});assert.equal(d.find('first-place-ribbon').visible,false);
  assert.equal(d.find('stone-dragon').position.y,-court.space.solids.find(s=>s.role==='plinth').top);

});

test('a mounted chapter keeps its scenery and cameras when an earlier entry is unmounted',()=>{
  const dragon=BONUS_MAPS.find(m=>m.bonus.chapterId==='dragon');
  const map={...dragon,bonus:{...dragon.bonus,chapter:0}};
  const {run,find}=stageFor(map);
  run({stage:0,marker:map.bonus.points.plinth});
  assert.ok(find('stone-dragon'));
  assert.ok(find('spiral-board-'+map.bonus.board));
  assert.equal(find('loose-gilt-frame'),undefined);
  assert.deepEqual(bonusCameraStations(map).map(station=>station.id),['start','plinth','bell','portal']);
});

test('the spiral gate opens at its physical anchor and the rider follows the existing eye modes',()=>{
  const stage=new T.Group();
  buildBonusEntrance(T,stage,x=>x,bonusEntrance);
  for(const mesh of stage.children)assert.ok(mesh.userData.ownerPlateId && mesh.userData.placementId,mesh.name);
  assert.deepEqual(stage.getObjectByName('time-gate-case').position.toArray(),
    [bonusEntrance.x,-bonusEntrance.y,bonusEntrance.z]);
  const rider=createBonusTraveler(T,group=>stage.add(group));
  const actor={x:11,y:-67,z:73,lookX:1024,lookZ:0};
  const state={actor,bonus:{chapter:1,chapterId:'dragon',stage:2,carry:'ribbon-spool'}};
  const group=rider.update(state,'follow',1);
  assert.deepEqual(group.position.toArray(),[11,67,73]);
  assert.equal(group.rotation.y,Math.PI/2);
  assert.ok(group.getObjectByName('ribbon-spool').visible);
  for(const mesh of group.children){
    if(mesh.name==='monkey-rider')assert.equal(mesh.userData.ownerPlateId,undefined);
    else assert.ok(mesh.userData.ownerPlateId && mesh.userData.placementId,mesh.name);
  }
  assert.equal(rider.update(state,'first',1),null);
  assert.equal(group.visible,false);
  assert.equal(rider.update(state,'follow',5),null);
  assert.equal(rider.update({actor},'follow',1),null);
  rider.dispose();assert.equal(group.parent,null);
});
