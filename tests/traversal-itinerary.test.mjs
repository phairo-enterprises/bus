import {appendReplayPage} from '../plate/comma-trail-store.js';
import {fitReplayPage} from '../plate/character-path-replay.js';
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

async function journey(name,vehicle=trip){
  const id=await fixture(),b=keyboard();
  await b.open();b.press('new');await b.enter(name);
  await b.press('drive');
  await b.press(b.page.items.find(i=>i.label.includes(vehicle.slice(0,12))).id);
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

test('two-event drift keeps both exact measured endpoints without allowing extrapolation',()=>{
  const events=[{t:0,tMs:0},{t:51,tMs:53}];
  const fitted=fitClocks(events,{firstMs:0,lastMs:51},{firstMs:0,lastMs:53},true);
  assert.deepEqual(fitted.interval,[0,51]);
  assert.deepEqual(fitted.residuals,[0,0]);
  assert.ok(Math.abs(mappedTime(fitted,25)-1325/51)<1e-12);
  assert.equal(mappedTime(fitted,0),0);
  assert.equal(mappedTime(fitted,51),53);
  assert.throws(()=>mappedTime(fitted,52),/Outside/);
});

test('translating zero-covariance positions cannot establish orientation',()=>{
  const anchors=Array.from({length:9},(_,i)=>({east:49_999_999_998+Number(i<3),south:225,
    forward:2_000_000_000+Number(i%3===0),right:-501}));
  assert.match(fitFrames(anchors).reason,/Degenerate/);
  const offset=anchors.map(a=>({...a,east:a.east-49_999_999_998,forward:a.forward-2_000_000_000}));
  assert.match(fitFrames(offset).reason,/Degenerate/);
});

test('raw offsets retain primary evidence across duplicate clocks, alternate packets and missing axes',async()=>{
  const key='c1'.repeat(16),segment=7;
  const exact={tMs:520,xMm:110,yMm:20,uncertaintyMm:17};
  const save=(start,samples,source)=>retainDriveObservations([{trip:key,segment,start,samples}],source);
  await save(50,[{tMs:520,xMm:-110,yMm:10},exact],'East');
  await save(53,[{tMs:1520,xMm:110,yMm:1020},{tMs:2520,xMm:11}],'East');
  const {b,align,match,read}=await journey('Duplicate clock',key);
  await align('frame');await match(0,51,'Start');
  await align('frame');await match(1,53,'Corner');
  const prior=await read(),a=prior.anchors[0];
  assert.deepEqual([a.driveIndex,a.tMs,a.forward,a.right,a.driveUncertaintyMm],[51,520,110,20,17]);
  assert.equal(prior.model.angleRadians,Math.PI/2);
  await align('frame');await assert.rejects(match(2,52,'Hole'),/No original/);
  await align('frame');await assert.rejects(match(2,54,'Missing right'),/complete/);
  await save(51,[{...exact,xMm:999}],'Alternative');
  await save(51,[exact],'Corroboration');
  await align('frame');assert.ok(b.page.items.some(i=>i.id==='preview'));
  assert.deepEqual(await read(),prior);
  // Simulate restoring a different primary entry under the same numeric offset.
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('max.passapp.observations',2);
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  });
  try{
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('samples','readwrite'),store=tx.objectStore('samples');
      const address=[key,segment,51],req=store.get(address);
      req.onsuccess=()=>store.put({...req.result,source:'Replacement'},address);
      tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close();}
  await align('frame');
  assert.match(b.page.description,/Historical mapping only/);
  assert.ok(!b.page.items.some(i=>i.id==='preview'));
  assert.deepEqual(await read(),prior);
});

test('declared units, axes and clock origins constrain the selected observations',async()=>{
  const key='c2'.repeat(16),segment=4;
  const sample=(start,metadata)=>({trip:key,segment,start,metadata,samples:[start===10?points[0]:points[1]]});
  const frame={scope:'segment',axes:['forward','right','up']};
  await retainDriveObservations([
    sample(10,{segmentMetadata:{clockOrigin:'A'}}),
    sample(11,{units:{distance:'m',time:'s'}}),
    sample(12,{frame:{...frame,axes:['right','forward','up']}}),
    sample(13,{segmentMetadata:{clockOrigin:'B'}}),
    sample(14,{frame:{...frame,origin:'first'}}),
    sample(15,{coordinateFrame:{...frame,origin:'second'}})
  ],'Vehicle');
  const {align,match,read}=await journey('Declarations',key);
  for(const [kind,d] of [['clock',11],['frame',12],['clock',13]]){
    await align(kind);await assert.rejects(match(0,d,'Incompatible'),/Incompatible/);
  }
  await align('frame');await match(0,14,'Declared frame');
  await align('frame');await assert.rejects(match(1,15,'Different origin'),/Conflicting/);
  assert.equal((await read()).anchors.length,1);
});

test('changing a fit-only revision during leg selection or evidence entry leaves the itinerary unchanged',async()=>{
  const key='c3'.repeat(16),segment=9;
  const page=count=>appendReplayPage({schema:'wf.max.replay.page.v1',trip:key,segment,start:0,
    artifact:fitReplayPage(Array.from({length:count},(_,i)=>({tMs:500+100*i,xMm:200*i,yMm:3,zMm:0,yawMrad:0})))});
  await page(1);
  const k=keyboard();await k.open();k.press('new');await k.enter('Stale list');await k.press('drive');
  const entry=k.page.items.find(i=>i.label.includes(key.slice(0,12)));
  await page(2);
  await assert.rejects(k.press(entry.id),/changed/);
  assert.equal((await library('itineraries',null)).find(r=>r.name==='Stale list').legs.length,0);
  const {b,align,match,read}=await journey('Fitted only',key);
  await align();await match(0,0,'First event');
  const original=await read();
  assert.equal(original.anchors.length,1);
  assert.deepEqual(await readDriveObservations(key,segment,0,3),[]);
  await align();b.press('anchor');b.enter('1');await b.enter('1');b.press('evidence');
  await page(3);
  await assert.rejects(b.enter('Stale event'),/revision unavailable/);
  assert.deepEqual(await read(),original);
  await align();assert.match(b.page.description,/Historical mapping only/);
});

test('a retired evidence entry cannot add a match after the itinerary list reopens',async()=>{
  const {b,align,read}=await journey('Retired field');
  await align();b.press('anchor');b.enter('0');await b.enter('15');b.press('evidence');
  await b.open();await b.enter('Late event');
  assert.equal(await read(),undefined);
  assert.equal(b.page.id,'itinerary-list');
});

test('old rate and removal buttons cannot revise a later visit to the same matches',async()=>{
  const {b,align,match,read}=await journey('Retired controls');
  await align();await match(0,15,'First');
  await align();await match(1,16,'Second');
  await align();
  const before=await read(),rate=b.page.items.find(i=>i.id==='rate').run;
  b.press('inspect-0');
  const remove=b.page.items.find(i=>i.id==='remove').run;
  await align();
  const fresh=b.page;
  await rate();await remove();
  assert.equal(b.page,fresh);
  assert.deepEqual(await read(),before);
});
