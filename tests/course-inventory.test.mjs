import assert from 'node:assert/strict';
import test from 'node:test';
import {courseInventory,runtimeCoursePlacements} from '../plate/course-inventory.js';
import {createStoryEquipment} from '../plate/zero-equipment.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {gravyGlobs} from '../plate/gravy-run.js';

test('native course effects enter and retire from the inventory with the simulation',()=>{
  const map={id:'test-course',campaign:'Subgame Zero',platforms:[]};
  const gear=createStoryEquipment();
  gear.restore({spicy:{gun:true,modes:['standard'],units:['lost-heartway'],ammo:1}});
  const read=()=>runtimeCoursePlacements(map,{mapId:map.id,equipment:gear.view(map,'spicy')});
  assert.deepEqual(read(),[]);
  gear.tick(map,'spicy',0,0,1,1,{shoot:true},0);
  const shot=read()[0];
  assert.equal(shot.ownerPlateId,map.id);
  assert.ok(shot.id.startsWith(map.id+'/'));
  gear.tick(map,'spicy',0,0,1,2,{},0);
  assert.equal(read()[0].id,shot.id);
  assert.ok(read()[0].x>shot.x);
  for(let tick=3;tick<40;tick++)gear.tick(map,'spicy',0,0,1,tick,{},0);
  assert.deepEqual(read(),[]);
  const state={mapId:map.id,web:{mode:'zip',anchor:{x:1,y:2,z:3}}};
  assert.equal(runtimeCoursePlacements(map,state)[0].ownerPlateId,map.id);
  assert.deepEqual(runtimeCoursePlacements({id:'other'},state),[]);
  state.web.mode='cling';
  assert.deepEqual(runtimeCoursePlacements(map,state),[]);
});

test('each native placement has one course-qualified identity and finite authored coordinates',()=>{
  for(const map of PLATE_MAPS) {
    const report=courseInventory(map);
    assert.equal(report.mapId,map.id);
    const rows=[...report.terrain,...report.pickups,...report.fixtures,...report.obstacles];
    assert.equal(new Set(rows.map(row=>row.id)).size,rows.length,map.id);
    for(const row of rows) {
      assert.ok(row.id.startsWith(map.id+'/'));
      assert.ok(row.label && [row.x,row.y,row.z].every(Number.isFinite),row.id);
    }
  }
});

test('native authoring inventory retains source placements regardless of visibility or the avatar',()=>{
  const map=PLATE_MAPS.find(map=>map.id==='safeside-jungle');
  const {pickups,fixtures,terrain,obstacles}=courseInventory(map);
  const slide=PLATE_MAPS.find(map=>map.id==='sweeper-slide');
  const [x,y]=slide.sweeper.from;
  assert.deepEqual(courseInventory(slide).obstacles,[{id:slide.id+'/sweeper/1',label:'Sweeper path start',x,y,z:0}]);
  assert.ok(fixtures.some(row=>row.label==='Recruit Tag Pad'));
  const independent=courseInventory({...map,recruit:{...map.recruit,id:'different avatar'},
    actor:{x:900,y:5,z:32},visible:false,collected:['everything']});
  assert.deepEqual(independent,{mapId:map.id,pickups,fixtures,terrain,obstacles});
  assert.deepEqual(pickups.filter(row=>row.label==='Gravy Glob').map(row=>row.id),gravyGlobs(map).map(g=>g.id));
});

test('Rat Race coin values count as single placements while Dev Spiral terrain stays separate from its finish',()=>{
  const race=PLATE_MAPS.find(map=>map.id==='rat-001');
  const inventory=courseInventory(race);
  assert.equal(inventory.pickups.length,race.coins.length);
  assert.equal(inventory.terrain.filter(p=>p.id.includes('/terrace/')).length,race.depthCourse.plates.length);
  const spiral=PLATE_MAPS.find(map=>map.id==='dev-spiral');
  const report=courseInventory(spiral);
  assert.equal(report.terrain.length,spiral.platforms.length);
  assert.deepEqual(report.fixtures.map(p=>p.label),['Finish']);
});
