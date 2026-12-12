import test from 'node:test';
import assert from 'node:assert/strict';
import 'fake-indexeddb/auto';
import {library} from '../plate/pass-app-library.js';
import {retainDriveObservations,readDriveObservations} from '../plate/pass-app-observations.js';
import {storeTraversal,readPhoneRoute} from '../plate/traversal-catalog.js';
import {decodePhoneSource} from '../plate/phone-traversal-commands.js';
import {itineraryMenu} from '../plate/traversal-itinerary.js';
import {fitClocks,mappedTime,fitFrames,mappedPoint} from '../plate/traversal-alignment.js';

const trip='b7'.repeat(16);
const samples=[{t:100,x:0,z:0,mode:'walk',uncertaintyMm:25},{t:1100,x:1000,z:0,mode:'run'},{t:2100,x:1000,z:1000,mode:'still'}];
const points=[{tMs:500,xMm:100,yMm:500},{tMs:1502,xMm:100,yMm:1500},{tMs:2504,xMm:-900,yMm:1500}];
async function fixture(){
  const source=new TextEncoder().encode(JSON.stringify({schema:'wf.phone.traversal.v1',segments:[{samples}]})).buffer;
  const {id}=await decodePhoneSource(source);
  await storeTraversal({id,kind:'phone',filename:'walk.json',source,points:3,savedAt:1});
  await retainDriveObservations([{trip,segment:3,start:15,samples:points}],'test');
  return id;
}
function keyboard(){
  let page,accept;
  const ctx={show(next){page=next;},currentVisit(){const before=page;return ()=>before===page;},
    edit(label,value,submit){page={label};accept=submit;}};
  return {open:()=>itineraryMenu(ctx,()=>{}),press:id=>page.items.find(i=>i.id===id).run(),
    enter:value=>accept(value),get page(){return page;}};
}

test('keyboard appends, orders and reopens independent drive and phone legs without assuming a connecting path',async()=>{
  const id=await fixture(),b=keyboard();
  await b.open();b.press('new');await b.enter('Door to door');
  await b.press('drive');await b.press('segment-0');
  await b.press('phone');await b.press(id);await b.press('segment-0');
  const row=(await library('itineraries',null)).find(r=>r.name==='Door to door');
  assert.deepEqual(row.legs.map(leg=>[leg.trip??leg.source,leg.firstMs,leg.firstIndex,leg.clock]),
    [[trip,500,15,'vehicle segment'],[id,100,0,'phone segment']]);
  assert.deepEqual(row.legs[1].modes,['walk','run','still']);
  assert.equal(row.matches.length,0);
  const c=keyboard();await c.open();c.press(row.id);
  c.press('leg-'+row.legs[1].id);assert.match(c.page.description,/unknown/);
  await c.press('up');
  b.press('leg-'+row.legs[1].id);
  await assert.rejects(b.press('up'),/changed/);
  assert.equal((await library('itineraries',row.id)).legs[0].source,id);
  assert.deepEqual((await readPhoneRoute(id)).observations[0].samples,samples);
  assert.deepEqual((await readDriveObservations(trip,3,15,3)).map(r=>r.point),points);
});

async function journey(name){
  const id=await fixture(),b=keyboard();
  await b.open();b.press('new');await b.enter(name);
  await b.press('drive');await b.press('segment-0');
  await b.press('phone');await b.press(id);await b.press('segment-0');
  const row=(await library('itineraries',null)).find(r=>r.name===name);
  const [drive,phone]=row.legs;
  const align=async(command='clock')=>{
    await b.open();b.press(row.id);b.press('leg-'+phone.id);b.press(command);await b.press(drive.id);
  };
  const match=async(p,d,label)=>{
    b.press('anchor');b.enter(String(p));await b.enter(String(d));b.press('evidence');await b.enter(label);
  };
  const read=async()=>(await library('itineraries',row.id)).matches[0];
  return {b,align,match,read};
}
test('offset is explicit, anchored and limited to a segment, drift requires distinct times and survives reopening',async()=>{
  const {b,align,match,read}=await journey('Paired clocks');
  await align();await match(0,15,'Engine starts');
  const {model,anchors}=await read();
  assert.equal(model.assumption,'equal rate');
  assert.equal(mappedTime(model,1100),1500);
  assert.equal(anchors[0].basis,'Engine starts');
  assert.equal(anchors[0].driveDigest.length,64);
  await align();
  assert.equal(b.page.items.some(i=>i.id==='rate'),false);
  await assert.rejects(match(0,16,'Same event'),/independent/);
  await align();await match(1,16,'Door opens');
  await align();await b.press('rate');
  const paired=await read();
  assert.equal(paired.model.rate,1.002);
  assert.equal(mappedTime(paired.model,1100),1502);
  assert.throws(()=>mappedTime(paired.model,2100),/Outside/);
  assert.deepEqual(paired.model.residuals,[0,0]);
  await align();b.press('inspect-0');
  assert.match(b.page.description,/Engine starts/);
  await b.press('remove');
  assert.equal((await read()).model.rate,1);
});

test('clock fit rejects degenerate matches and reports signed residuals without rounding original clocks',()=>{
  const phone={firstMs:100,lastMs:2100},drive={firstMs:500,lastMs:2504};
  const anchors=samples.map(({t},i)=>({t,tMs:points[i].tMs}));
  assert.throws(()=>fitClocks(anchors.slice(0,1),phone,drive,true),/independent/);
  assert.throws(()=>fitClocks([...anchors,anchors[0]],phone,drive,true),/distinct/);
  assert.deepEqual(fitClocks(anchors,phone,drive).residuals,[-2,0,2]);
  assert.equal(anchors[2].tMs,2504);
});

test('one position never fixes orientation, two distinct positions map the original phone plane without changing evidence',async()=>{
  const {b,align,match,read}=await journey('Landmarks');
  await align('frame');await match(0,15,'Door');
  const first=await read();
  assert.equal(first.model.kind,'frame');
  assert.equal(first.anchors[0].phoneUncertaintyMm,25);
  assert.equal(first.anchors[0].driveUncertaintyMm,null);
  assert.throws(()=>mappedPoint(first.model,0,0),/Orientation unknown/);
  await align('frame');assert.ok(!b.page.items.some(i=>i.id==='preview'));
  await match(1,16,'Corner');
  const {model}=await read();
  assert.equal(model.angleRadians,Math.PI/2);
  assert.deepEqual(mappedPoint(model,1000,1000),{forward:-900,right:1500});
  assert.deepEqual(model.residuals,[0,0]);
  await align('frame');b.press('preview');b.enter('2');
  assert.match(b.page.description,/east 1000 mm/);
  assert.match(b.page.description,/Derived forward -900 mm/);
  assert.match(b.page.description,/uncertainty unknown/);
  await align('frame');b.press('inspect-0');
  assert.match(b.page.description,/uncertainty 25 mm/);
  await align();assert.match(b.page.description,/No clock mapping/);
});
test('frame registration identifies repeated positions, missing axes, and inconsistent anchors',()=>{
  const base={east:5,south:0,forward:1,right:2};
  assert.match(fitFrames([base,{...base,east:108}]).reason,/Degenerate/);
  assert.match(fitFrames([base,{...base,right:9}]).reason,/Degenerate/);
  assert.throws(()=>fitFrames([{...base,right:null}]),/complete/);
  const fit=fitFrames([base,{...base,east:6,forward:3}]);
  assert.deepEqual(fit.residuals,[0.5,0.5]);
  assert.equal(fit.units,'mm');
});
