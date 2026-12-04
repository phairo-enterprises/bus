import assert from 'node:assert/strict';
import {physicalFootprint,cityOverlap,contactIntervals} from '../plate/city-footprint.js';
import test from 'node:test';
import {createCityTectonics,attachCityForecast,forecastTectonicCity} from '../plate/city-tectonics.js';
import {createLocalPlates,createSharedPlates} from '../plate/local-link-plates.js';
import {authoredCityExamples} from '../plate/gauge-city-roster.js';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {composeWorkshop} from '../plate/plate-workshop.js';

const hour=3600*PLATE_HZ;
function row(id,x,z,width,depth,extra={}){
  return {id,plateId:'dock-'+id,x,z,halfWidth:width,halfDepth:depth,genreId:null,genreAnchor:null,usage:null,subscribers:null,...extra};
}
function grow(model,id,readTick,readerId=id){
  return model.arrive({compilationId:id,plateId:'dock-'+id,readerId,readTick,arrivalTick:readTick+1});
}
function rectsClear(a,b){
  return Math.abs(a.x-b.x)>=a.halfWidth+b.halfWidth||Math.abs(a.z-b.z)>=a.halfDepth+b.halfDepth;
}

test('physical size controls pace across two untouched foundations; votes cannot change mass',()=>{
  const m=createCityTectonics();
  m.sync([row('large',0,0,60,50,{usage:1}),row('small',0,300,16,12,{usage:30})],0);
  assert.ok(m.steer('large',{x:60,z:0},0));
  assert.ok(m.steer('small',{x:60,z:300},0));
  const [large,small]=['large','small'].map(id=>m.sample(hour).get(id));
  assert.equal(large.mass,12000);
  assert.ok(small.x>large.x);
  assert.ok(small.stepTicks<large.stepTicks);
});

test('completed arrivals grow the stable compilation once even after restore and berth rotation',()=>{
  const m=createCityTectonics();
  const genre={genreId:'genre',genreAnchor:{x:100,z:0}};
  m.sync([row('a',0,0,16,16,genre),row('b',250,0,16,16,genre)],0);
  assert.equal(grow(m,'a',2,'reader'),true);
  const a=m.sample(3).get('a');
  assert.deepEqual([a.visits,a.halfWidth,a.target],[1,20,{x:100,z:0}]);
  const reopened=createCityTectonics(m.snapshot());
  assert.equal(grow(reopened,'a',2,'reader'),false);
  reopened.sync([row('a',250,0,16,16,{...genre,plateId:'dock-b'}),row('b',0,0,16,16,{...genre,plateId:'dock-a'})],3);
  assert.equal(reopened.sample(3).get('a').x,a.x);
  assert.equal(grow(reopened,'a',4,'reader'),false);
  assert.equal(reopened.arrive({compilationId:'a',plateId:'dock-b',readerId:'reader',readTick:4,arrivalTick:5}),true);
  assert.equal(reopened.sample(5).get('a').visits,2);
});

test('unsteered small plates take one impact and move in a chain; early cross-axis steering can clear the lane',()=>{
  const m=createCityTectonics();
  m.sync([row('large',0,0,24,24),row('mid',100,0,16,16),row('small',143,0,8,8)],0);
  m.steer('large',{x:200,z:0},0);
  const snapshots=[12,24,48,96].map(h=>m.sample(h*hour));
  for(const s of snapshots){
    for(const [a,b] of [['large','mid'],['large','small'],['mid','small']])assert.ok(rectsClear(s.get(a),s.get(b)));
  }
  const final=snapshots.at(-1);
  assert.equal(final.get('mid').damage,1);
  assert.equal(final.get('small').damage,1);
  assert.equal(final.get('mid').x,240);
  assert.equal(final.get('small').x,264);
  const fork=createCityTectonics(m.snapshot());
  fork.steer('mid',{x:100,z:160},0);
  const evaded=fork.sample(96*hour).get('mid');
  assert.equal(evaded.damage,0);
  assert.equal(evaded.z,160);
});

test('forecast and replay agree across a large clock jump without mutating saved state',()=>{
  const m=createCityTectonics();
  m.sync([row('large',0,0,24,24),row('small',90,0,10,10)],0);
  m.steer('large',{x:200,z:0},0);
  const saved=m.snapshot();
  const place={exampleId:'small',cityTectonics:m.sample(0).get('small')};
  attachCityForecast(place,m,0);
  const projected=forecastTectonicCity(place,7*24*hour);
  assert.equal(projected.damage,1);
  assert.deepEqual(m.snapshot(),saved);
  const restored=createCityTectonics(saved);
  assert.equal(restored.sample(7*24*hour).get('small').x,projected.projected.x);
  assert.equal(restored.sample(10**15).get('large').x,200);
});

test('growth resolves contact at the arrival tick even between stationary cities with no genre route',()=>{
  const m=createCityTectonics();
  m.sync([row('a',0,0,16,16),row('b',25,0,8,8)],0);
  assert.equal(grow(m,'a',0),true);
  const now=m.sample(1);
  assert.ok(rectsClear(now.get('a'),now.get('b')));
  assert.equal(now.get('b').damage,1);
  assert.equal(now.get('b').x,28);
  assert.deepEqual([...createCityTectonics(m.snapshot()).sample(10*hour)],[...m.sample(10*hour)]);
});

test('the installed local layout grows its walkable slab and shared readers cannot duplicate its arrivals',()=>{
  const local=createLocalPlates();
  local.setExamples(authoredCityExamples());
  const p=local.places.find(p=>p.exampleId);
  const before=local.layout.space.plates.find(s=>s.id===p.id);
  const event={compilationId:p.exampleId,plateId:p.id,readerId:'news-bot-0',readTick:0,arrivalTick:1};
  assert.equal(local.recordNewsArrival(event),true);
  const after=local.layout.space.plates.find(s=>s.id===p.id);
  assert.ok(after.maxX-after.minX>before.maxX-before.minX);
  assert.equal(local.recordNewsArrival(event),false);
  const catalog={version:1,...local.snapshot()};
  const shared=createSharedPlates(catalog);
  shared.setExamples(authoredCityExamples());
  assert.equal(shared.recordNewsArrival({...event,readTick:2,arrivalTick:3}),false);
  assert.equal(shared.steerCity(p.exampleId,{x:0,z:0},12),false);
  assert.equal(shared.places.find(r=>r.id===p.id).cityTectonics.visits,1);
});

test('a shared receipt mounts its host bulletin before the directory returns and resists stale async placements',()=>{
  const local=createLocalPlates();
  const rows=authoredCityExamples(),hostRows=[...rows].reverse();
  local.setExamples(hostRows);
  const cityBulletin=local.places.filter(p=>p.exampleId).map(({id,exampleId,type,name,x,y,z,arrival,
    cityProfile,exampleRouteId,exampleDestination,exampleVisits,exampleBasis,exampleScope})=>
    ({id,exampleId,type,name,x,y,z,arrival,cityProfile,exampleRouteId,exampleDestination,exampleVisits,exampleBasis,exampleScope}));
  const shared=createSharedPlates({...local.snapshot(),version:2,cityBulletin});
  const active=()=>shared.places.filter(p=>p.exampleId).map(p=>[p.id,p.exampleId]);
  const expected=cityBulletin.map(p=>[p.id,p.exampleId]);
  assert.deepEqual(active(),expected);
  const first=cityBulletin[0];
  shared.setExamples(rows.map(row=>({...row,subscribed:row.id===first.exampleId})));
  assert.deepEqual(active(),expected);
  assert.equal(shared.exampleCandidates.find(p=>p.exampleId===first.exampleId).exampleRow.subscribed,true);
  const empty=createSharedPlates({...local.snapshot(),version:3,cityBulletin:[]});
  empty.setExamples(rows);
  assert.equal(empty.places.some(p=>p.exampleId),false);
  assert.ok(empty.exampleCandidates.every(p=>!p.exampleActive));
});

test('intermediate forecasts cannot change the damage history of a subsequent four-plate replay',()=>{
  const m=createCityTectonics();
  m.sync([row('0',0,32,16,15),row('1',50,5,10,13),row('2',100,34,8,19),row('3',150,27,16,16)],0);
  m.steer('0',{x:111,z:26},0);m.steer('1',{x:12,z:35},0);m.steer('2',{x:93,z:0},0);
  const fresh=createCityTectonics(m.snapshot());
  for(let h=1;h<72;h++)m.sample(h*hour);
  assert.deepEqual([...m.sample(72*hour)],[...fresh.sample(72*hour)]);
});

test('growing one selected Dark Souls slab from 16 to 16,384 units changes the actual one-sided extent, mass and pace',()=>{
  const local=createLocalPlates();local.setExamples(authoredCityExamples());
  const sample=width=>{
    const parts=[{asset:'shape/box',size:[width,12,16],x:0,y:0,z:0,turn:0,
      serial:0,placement:'slab',plateId:'community/dark-souls',community:{title:'Dark Souls',ordinal:1}}];
    assert.equal(local.setCommunityParts(parts),true);
    const p=local.places.find(p=>p.exampleId==='dark-souls'),c=p.cityTectonics;
    const composed=composeWorkshop(local.layout,parts,{assets:new Map()},[],'test');
    const slab=composed.space.plates.find(q=>q.workshop==='community/dark-souls');
    assert.equal(slab.minX,p.x+c.halfWidth);
    assert.equal(slab.maxX,p.x+c.bounds.maxX);
    assert.equal(c.bounds.minX,-c.halfWidth);
    return c;
  };
  const short=sample(16),wide=sample(16384);
  assert.equal(wide.mass-short.mass,(16384-16)*16);
  assert.ok(wide.stepTicks>short.stepTicks);
  const shared=createSharedPlates({version:2,...local.snapshot()});shared.setExamples(authoredCityExamples());
  assert.deepEqual(shared.places.find(p=>p.exampleId==='dark-souls').cityTectonics,wide);
  assert.equal(local.setCommunityParts([]),true);
  const contracted=local.places.find(p=>p.exampleId==='dark-souls').cityTectonics;
  assert.equal(contracted.bounds.maxX,contracted.halfWidth);
  assert.equal(contracted.mass,short.mass-16*16);
});

test('overlapping projections count once and the empty strip beside a long attachment never pushes a neighbor',()=>{
  const m=createCityTectonics();
  const box={minX:0,maxX:512,minZ:-10,maxZ:0};
  m.sync([row('carrier',0,0,16,32,{attachments:{side:1,boxes:[box,{...box}]}}),
    row('in-gap',120,22,8,8),row('in-path',400,-5,8,8)],0);
  const now=m.sample(0);
  assert.equal(now.get('carrier').mass,32*64+512*10);
  assert.deepEqual([now.get('in-gap').x,now.get('in-gap').z,now.get('in-gap').damage],[120,22,0]);
  assert.equal(now.get('in-path').damage,1);
  assert.deepEqual(now.get('carrier').bounds,{minX:-16,maxX:528,minZ:-32,maxZ:32});
});

test('a swept diagonal corner impact survives the forecast and replay, and exact tangency stays clear',()=>{
  const arm={side:1,boxes:[{minX:0,maxX:80,minZ:0,maxZ:1}]};
  for(const [startZ,expected] of [[-11,1],[-12,0]]){
    const model=createCityTectonics();
    model.sync([row('heavy',0,0,20,20,{attachments:arm}),row('light',104,startZ,8,8)],0);
    model.steer('light',{x:140,z:startZ+36},0);
    const restored=createCityTectonics(model.snapshot());
    assert.equal(model.sample(230000).get('light').damage,expected);
    assert.equal(model.sample(hour).get('light').damage,expected);
    assert.equal(model.sample(7*24*hour).get('light').damage,expected);
    assert.deepEqual([...restored.sample(7*24*hour)],[...model.sample(7*24*hour)]);
  }
});

test('indexed component contacts match direct face checks in either direction and across cache offsets',()=>{
  const pieces=Array.from({length:24},(_,i)=>({minX:3*(i%6),maxX:3*(i%6)+2,minZ:4*Math.floor(i/6),maxZ:4*Math.floor(i/6)+2}));
  const a=physicalFootprint(8,8,{side:1,boxes:pieces});
  const b=physicalFootprint(9,11,{side:-1,boxes:pieces});
  for(const [first,second] of [[a,b],[b,a]])for(const axis of ['x','z']){
    for(const cross of [-17,-3,8,12,-3]){
      const spans=contactIntervals(first,second,axis,cross);
      assert.equal(contactIntervals(first,second,axis,cross),spans);
      for(let along=-40;along<=40;along++){
        const x=axis==='x'?along:cross,z=axis==='x'?cross:along;
        for(const touch of [false,true]){
          const expected=first.footprint.some(p=>second.footprint.some(q=>{
            const w=Math.min(p.maxX,q.maxX+x)-Math.max(p.minX,q.minX+x);
            const d=Math.min(p.maxZ,q.maxZ+z)-Math.max(p.minZ,q.minZ+z);
            return touch?w>=0&&d>=0:w>0&&d>0;
          }));
          assert.equal(cityOverlap(first,second,x,z,touch),expected);
          if(!touch)assert.equal(spans.some(([lo,hi])=>along>lo&&along<hi),expected);
        }
      }
    }
  }
});
