import assert from 'node:assert/strict';
import test from 'node:test';
import {courseInventory} from '../plate/course-inventory.js';
import {BONUS_MAPS,buildBonusMaps} from '../plate/bonus-maps.js';
import {bonusRoute} from '../plate/bonus-route.js';
import {bonusCarryOwner,bonusEntranceOwner,bonusMeshOwner} from '../plate/bonus-inventory.js';

const rows=map=>{
  const {terrain,pickups,fixtures,obstacles}=courseInventory(map);
  return [...terrain,...pickups,...fixtures,...obstacles];
};

test('the complete bonus inventory owns physical collision, triggers and distant terrain at source',()=>{
  for(const map of BONUS_MAPS) {
    const report=courseInventory(map),all=rows(map),owners=new Set(report.terrain.map(r=>r.ownerPlateId));
    const byId=new Map(all.map(r=>[r.placementId,r]));
    assert.equal(byId.size,all.length);
    for(const row of all) {
      assert.equal(row.id,row.placementId);
      assert.ok(owners.has(row.ownerPlateId),row.id);
      assert.ok(row.label && [row.x,row.y,row.z].every(Number.isFinite));
    }
    for(const shape of [...map.space.plates,...map.space.solids,...map.bonus.ribbonPlates])
      assert.equal(byId.get(shape.placementId).ownerPlateId,shape.ownerPlateId,shape.id);
    const sensors=all.flatMap(row=>row.contacts??[]);
    assert.equal(sensors.length,Object.keys(map.bonus.points).length);
    for(const [key,point] of Object.entries(map.bonus.points))
      assert.deepEqual(sensors.find(s=>s.id===map.id+'/contact/'+key),{id:map.id+'/contact/'+key,x:point.x,y:point.y,z:point.z});
    assert.equal(all.filter(row=>row.id.endsWith('/surface') && row.ownerPlateId.startsWith('spiral-board-')).length,11);
    assert.ok(all.every(row=>!row.id.includes('monkey-rider')));
  }
  assert.ok(rows(BONUS_MAPS[0]).some(row=>row.id===bonusEntranceOwner.placementId && row.ownerPlateId==='spiral-board-36'));
});

test('folding, collecting, changing a mesh and carrying across a portal preserve source identity',()=>{
  const [gallery,dragon]=BONUS_MAPS;
  const open=structuredClone(dragon);
  open.space.plates.push(...open.bonus.ribbonPlates);
  assert.deepEqual(courseInventory(open),courseInventory(dragon));
  const folded=bonusMeshOwner(dragon,'first-place-ribbon');
  assert.deepEqual(folded,bonusMeshOwner(open,'unfurled-ribbon'));
  assert.deepEqual(folded,bonusMeshOwner(open,open.bonus.ribbonPlates[0].id));
  assert.equal(rows(open).filter(row=>row.id===folded.placementId).length,1);
  assert.deepEqual(bonusMeshOwner(gallery,'painted-summit'),bonusMeshOwner(gallery,'loose-gilt-frame'));
  const journey=BONUS_MAPS.flatMap(rows);
  for(const name of ['first-stamp','ribbon-spool'])
    assert.equal(journey.filter(row=>row.placementId===bonusCarryOwner(name).placementId).length,1,name);
});

test('bonus successors require a registered playable map, including when the route lists future chapters',()=>{
  const [first,second]=bonusRoute.chapters;
  const painting={...first,next:'dragon'},dragon={...second,next:'future-world'};
  const planned={id:'future-world'};
  assert.deepEqual(buildBonusMaps([painting,dragon,planned]).map(m=>m.next),['bonus-dragon',null]);
  assert.deepEqual(buildBonusMaps([{...painting,next:planned.id},planned,dragon]).map(m=>m.next),[null,null]);
  assert.equal(buildBonusMaps([{...painting,next:null},dragon])[0].next,null);
});
