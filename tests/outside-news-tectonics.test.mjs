import test from 'node:test';
import assert from 'node:assert/strict';
import {outsideBulletins,outsideNewsEdition} from '../axiom-gauge/works-news.js';
import {outsideWorks} from '../axiom-gauge/works-lexicon.js';
import {readCityExamples} from '../plate/gauge-city-roster.js';
import {createLocalPlates,createSharedPlates} from '../plate/local-link-plates.js';
import {newsroomForecast} from '../plate/newsroom-forecast.js';
import {advanceWorldNews,sharedCityPlate} from '../spacetimedb/src/newsroom-world.mjs';
import {plateCatalog} from '../spacetimedb/src/plate-catalog.mjs';
import {readNewsroomRoster} from '../spacetimedb/src/newsroom-roster.mjs';

function hostTable(rows=[]) {
  const map=new Map(rows.map(row=>[row.id,row]));
  const write=row=>map.set(row.id,structuredClone(row));
  return {id:{find:id=>structuredClone(map.get(id)),update:write},insert:write,iter:()=>map.values()};
}
function host(){
  const db=Object.fromEntries(['worldNewsDesk','worldNewsWalk','worldCityMotion','worldCatalog','worldLink',
    'editorCatalog','axiomCatalog','cityAttention'].map(name=>[name,hostTable()]));
  db.cityAttention.insert({id:'forza-motorsport-7',subscribers:1n,usage:0n});
  return db;
}
function readAttention(db,ids) {
  return new Map(ids.map(id=>[id,{subscribers:Number(db.cityAttention.id.find(id)?.subscribers??0n),usage:0}]));
}
const at=(plates,id)=>plates.places.find(p=>p.exampleId===id);
const coordinates=place=>({x:place.x,z:place.z});
const day=120*86400;
const forecast=(plates,horizon,id)=>newsroomForecast({space:plates.layout.space,worldLayout:plates.layout},
  {horizonTicks:horizon}).places.find(place=>place.exampleId===id);

test('an actual issue changes the physical lineup while existing human support and work coordinates survive the berth change', async()=>{
  const db=host(),plates=createLocalPlates();
  const older=outsideNewsEdition({asOf:'2026-11-29'}),current=outsideNewsEdition();
  const read=outsideEdition=>readCityExamples({outsideEdition,readAttention:ids=>readAttention(db,ids)});
  plates.setExamples(await read(older));
  plates.advance(1200);
  const old=at(plates,'gears');
  assert.equal(old.cityProfile.residentSubscribers,1);
  assert.equal(at(plates,'forza-motorsport-7').cityProfile.participantSubscribers,1);
  const position=coordinates(old);
  plates.setExamples(await read(current));
  const next=at(plates,'gears');
  assert.equal(next.cityProfile.residentSubscribers,2);
  assert.equal(at(plates,'forza-motorsport-7').cityProfile.participantSubscribers,1);
  assert.notEqual(old.id,next.id);
  assert.deepEqual(coordinates(next),position);
  assert.equal(next.cityProfile.genres[0].id,'museum:function/real-time-combat');
  assert.equal(at(plates,'one-piece').cityProfile.genres[0].id,at(plates,'jojo').cityProfile.genres[0].id);
  const before=forecast(plates,day,'one-piece');
  assert.notDeepEqual(before.projected,coordinates(at(plates,'one-piece')));
  plates.advance(day+1200);
  assert.deepEqual(coordinates(at(plates,'one-piece')),before.projected);
  const catalog=plateCatalog(db,undefined,0);
  const previousHost=readNewsroomRoster(db,catalog,0,older).find(p=>p.exampleId==='gears');
  const currentHost=readNewsroomRoster(db,catalog,0).find(p=>p.exampleId==='gears');
  assert.equal(previousHost.cityProfile.platePoints,1);
  assert.equal(currentHost.cityProfile.platePoints,2);
  assert.deepEqual(db.cityAttention.id.find('forza-motorsport-7'),{id:'forza-motorsport-7',subscribers:1n,usage:0n});
});

test('two shared clients and the host sample the same moving stable work as local play and the table projection',async()=>{
  const db=host(),readCatalog=()=>plateCatalog(db,undefined,0);
  advanceWorldNews(db,0,readCatalog);
  const catalog=readCatalog(),players=[createSharedPlates(catalog),createSharedPlates(catalog)];
  const device=createLocalPlates();
  device.setExamples(await readCityExamples({outsideEdition:outsideNewsEdition(),readAttention:ids=>readAttention(db,ids)}));
  const id='one-piece',expected=forecast(device,day,id).projected;
  assert.notDeepEqual(expected,coordinates(at(device,id)));
  const beginning=sharedCityPlate(catalog,'example/'+id,0);
  assert.equal(beginning.genreId,'museum:function/journeying-party');
  const end=sharedCityPlate(catalog,'example/'+id,day);
  assert.deepEqual(coordinates(end),expected);
  for(const world of [device,...players]){
    assert.deepEqual(forecast(world,day,id).projected,expected);
    assert.equal(at(world,id).exampleRow.platePoints,1);
    world.advance(day);
    assert.deepEqual(coordinates(at(world,id)),expected);
  }
  const legacy={...catalog,cityBulletin:catalog.cityBulletin.map(p=>({...p,cityProfile:{
    id:p.exampleId,genres:p.cityProfile.genres,subscribers:0,usage:0}}))};
  assert.equal(at(createSharedPlates(legacy),id).exampleRow.outsideEdition,null);
  assert.equal(createSharedPlates(legacy).exampleCandidates.find(p=>p.exampleId===id).hostOutsideRevision,null);
  const noBulletin=createSharedPlates({version:0,support:{halo:3,gears:2},linkPlates:[]});
  noBulletin.setExamples(await readCityExamples({outsideEdition:outsideNewsEdition()}));
  const directory=noBulletin.exampleCandidates.find(work=>work.exampleId===id);
  assert.equal(directory.exampleActive,false);
  assert.equal(directory.hostOutsideRevision,null);
});

test('same-day editorial and mechanic corrections invalidate the shared city cache while unchanged packets agree',()=>{
  const current=outsideNewsEdition();
  const bulletins=outsideBulletins.map(s=>s.workId==='jojo'?{...s,title:s.title+' (corrected)'}:s);
  const revised=outsideNewsEdition({bulletins});
  assert.notEqual(revised.revision,current.revision);
  assert.deepEqual(revised.byWork.jojo.decisions,current.byWork.jojo.decisions);
  const works=outsideWorks.map(w=>w.id==='gears'?{...w,claims:w.claims.slice(1)}:w);
  assert.notEqual(outsideNewsEdition({works}).revision,current.revision);
  assert.equal(outsideNewsEdition().revision,current.revision);
  const db=host(),catalog=()=>plateCatalog(db,undefined,0);
  advanceWorldNews(db,0,catalog);
  const stale=db.worldNewsDesk.id.find(1);
  const priorPlaces=JSON.parse(stale.plates);
  priorPlaces[0].cityProfile.outsideRevision=revised.revision;
  db.worldNewsDesk.id.update({...stale,editorVersion:'0/'+revised.revision,plates:JSON.stringify(priorPlaces)});
  advanceWorldNews(db,0,catalog);
  assert.equal(JSON.parse(db.worldNewsDesk.id.find(1).plates)[0].cityProfile.outsideRevision,current.revision);
});
