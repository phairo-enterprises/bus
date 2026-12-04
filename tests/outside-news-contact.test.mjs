import assert from 'node:assert/strict';
import test from 'node:test';
import {outsideNewsEdition} from '../axiom-gauge/works-news.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {readCityExamples} from '../plate/gauge-city-roster.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {newsroomForecast} from '../plate/newsroom-forecast.js';
import {PLATE_HZ} from '../plate/plate-movement.js';

test('dated reader decisions cause physical contact in one district and coexistence in another', async()=>{
  const day=PLATE_HZ*86400;
  const world=createLocalPlates();
  const readAttention=ids=>new Map(ids.map(id=>[id,{subscribers:0,usage:0}]));
  const city=id=>world.places.find(place=>place.exampleId===id)?.cityTectonics;
  async function publish(asOf) {
    const rows=await readCityExamples({outsideEdition:outsideNewsEdition({asOf}),readAttention});
    world.setExamples(rows);
  }
  await publish('2026-11-29');
  world.advance(day);
  await publish('2026-11-30');
  world.advance(4*day);
  const beforeContact=city('halo').x;
  world.advance(5*day);
  await publish('2026-12-04');
  const forecast=newsroomForecast({space:world.layout.space,worldLayout:world.layout},{horizonTicks:9*day});
  world.advance(14*day);

  for(const id of ['gears','halo','one-piece','jojo']) {
    const pin=forecast.places.find(place=>place.exampleId===id);
    assert.deepEqual(pin.projected,{x:city(id).x,z:city(id).z});
  }
  const halo=city('halo'),gears=city('gears'),onePiece=city('one-piece'),jojo=city('jojo');
  const gap=(west,east)=>east.x+east.bounds.minX-west.x-west.bounds.maxX;
  assert.equal(halo.genreId,gears.genreId);
  assert.equal(halo.z,gears.z);
  assert.ok(beforeContact>halo.x);
  assert.equal(gap(halo,gears),0);
  assert.equal(halo.damage+gears.damage,0);
  assert.equal(onePiece.genreId,'museum:function/journeying-party');
  assert.equal(jojo.genreId,onePiece.genreId);
  assert.equal(jojo.z,onePiece.z);
  assert.equal(gap(jojo,onePiece),unitsPerMetre);
});
