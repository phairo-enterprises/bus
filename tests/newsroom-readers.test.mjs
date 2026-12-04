import test from 'node:test';
import assert from 'node:assert/strict';
import {createNewsroomReaders} from '../plate/newsroom-readers.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {WORLD_PLACES} from '../plate/world-landmarks.js';
import {residentPathBlocked} from '../plate/bot-dining.js';
import {plateFloorAt,platesAtFixed} from '../plate/tectonic-plates.js';
import {atNewsroomTable} from '../plate/newsroom-controls.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createWorldPlay} from '../plate/world-play.js';
import {authoredCityExamples} from '../plate/gauge-city-roster.js';

const cities=WORLD_PLACES.filter(p=>p.exampleId),seed=318;
const create=saved=>createNewsroomReaders({seed,saved});
const run=(sim,until,steps,feed=cities)=>{
  const receipts=[];
  for(let tick=0;tick<=until;tick+=steps)sim.advance(tick,feed,r=>receipts.push(r));
  return receipts;
};
test('resident trips read the bulletin before selecting, land once and survive restored/batched clocks',()=>{
  const single=create(),grouped=create();
  const a=run(single,24000,1),b=run(grouped,24000,120);
  assert.ok(a.length>8);assert.deepEqual(a,b);assert.deepEqual(single.readers(),grouped.readers());
  assert.deepEqual(a.map(r=>r.arrivalTick),a.map(r=>r.arrivalTick).sort((a,b)=>a-b));
  assert.equal(new Set(a.map(r=>r.readerId+'/'+r.readTick)).size,a.length);
  for(const r of a)assert.ok(r.readTick<r.arrivalTick&&cities.some(c=>c.id===r.plateId&&c.exampleId===r.compilationId));
  const resume=create(single.snapshot());
  assert.deepEqual(resume.readers(),single.readers());
  for(let tick=24001;tick<=28000;tick++){resume.advance(tick,cities);single.advance(tick,cities);}
  assert.deepEqual(resume.snapshot(),single.snapshot());
  const epoch=210_000_000_000,late=create();late.advance(epoch,cities);
  const poses=late.readers().map(r=>r.position),unearned=[];
  late.advance(epoch+2_000_000,cities,r=>unearned.push(r));
  assert.deepEqual(late.readers().map(r=>r.position),poses);assert.deepEqual(unearned,[]);
});

test('retired or reassigned berths and unavailable bots cannot earn an arrival',()=>{
  const sim=create(),feed=[cities[0]],out=[];
  run(sim,720,1,feed);
  assert.ok(sim.readers().every(r=>r.phase==='visiting'));
  const replaced=[{...cities[0],exampleId:'new-compilation',cityProfile:{id:'new-compilation'}}];
  for(let tick=721;tick<6000;tick++)sim.advance(tick,replaced,r=>out.push(r),id=>!id.endsWith('998'));
  assert.ok(out.length>0);assert.ok(out.every(r=>r.compilationId==='new-compilation'&&!r.readerId.endsWith('998')));
  assert.ok(sim.readers().every(r=>!r.readerId.endsWith('998')));
});

test('all three newsroom chairs and both original city slips have walkable unobstructed streets in both directions',()=>{
  const game=createPlateGame(null),state=game.start({mode:'play'}),map=state.map;
  try{
    for(const city of cities.filter(c=>['halo','gears'].includes(c.id))){
      const feed=[city],sim=create(),arrivals=[];
      sim.advance(0,feed);for(const reader of sim.readers())assert.ok(atNewsroomTable({...state,actor:reader.position}));
      const positions=new Map();let checked=0;
      for(let tick=1;tick<6200;tick++){
        sim.advance(tick,feed,r=>arrivals.push(r));const readers=sim.readers();
        for(const reader of readers){
          const p=reader.position,prev=positions.get(reader.readerId);positions.set(reader.readerId,p);
          if(prev&&tick%4===0){
            assert.ok(Math.hypot(prev.x-p.x,prev.z-p.z)<2);
            assert.ok(!residentPathBlocked(prev,p,map.space.solids),'blocked '+JSON.stringify({prev,p,reader:reader.readerId,tick,hit:map.space.solids.find(s=>residentPathBlocked(prev,p,[s]))}));
            for(const [dx,dz] of [[0,0],[-10,0],[10,0],[0,-10],[0,10]]){
              const x=p.x+dx,z=p.z+dz,stack=[...platesAtFixed(map,x,z,1)];
              assert.ok(stack.some(s=>plateFloorAt(s,x,z)===p.y),'unsupported '+JSON.stringify(p));
              assert.ok(!stack.some(s=>{const y=plateFloorAt(s,x,z);return y<p.y&&y+(s.thickness??12)>p.y-32;}));
            }
            checked++;
          }
          if(reader.phase==='arrived')assert.ok(Math.hypot(p.x-city.arrival.x,p.z-city.arrival.z)<1/4096);
        }
      }
      assert.ok(checked>4000);assert.deepEqual(new Set(arrivals.map(r=>r.readerId)),new Set(sim.readers().map(r=>r.readerId)));
    }
  }finally{game.destroy();}
});

test('normal local world steps award a landed newsroom reader, resize the floor and restore the same visit',async()=>{
  const storage=new Map([['max.sandbox.v1.seed','318']]);
  const browser=Object.assign(new EventTarget(),{localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    setTimeout,clearTimeout,setInterval,clearInterval,crypto:globalThis.crypto});
  const sandbox=createWorldSandbox(browser),game=createPlateGame(null);
  game.start({mode:'play'});const world=createWorldPlay(game,()=>null,()=>{},browser,sandbox);
  const row=authoredCityExamples().find(r=>r.id==='halo');
  try{
    await new Promise(done=>setImmediate(done));world.setCityExamples([row],world.plateScope);world.view(game.getState());
    const first=world.places.find(p=>p.exampleId===row.id),width=()=>{const floor=game.getState().map.space.plates.find(p=>p.id===first.id);return floor.maxX-floor.minX;};
    const before=width();
    game.step();world.go({id:'tectonic-newsroom'});
    const atDesk=world.view(game.getState());
    assert.ok(atDesk.peers.some(p=>p.newsVisit?.phase==='reading'),'the desk visitor sees a registered reader');
    for(let i=0;i<800;i++)game.step();
    assert.ok(world.newsReaders().some(r=>r.phase==='visiting'));
    assert.equal(world.places.find(p=>p.exampleId===row.id)?.cityTectonics?.visits??0,0);
    for(let i=0;i<5000&&!world.newsReaders().some(r=>r.phase==='arrived');i++)game.step();
    const reader=world.newsReaders().find(r=>r.phase==='arrived');
    assert.ok(reader);
    assert.equal(world.places.find(p=>p.exampleId===row.id).cityTectonics.visits,1);
    assert.ok(width()>before);
    world.view(game.getState());assert.equal(sandbox.population.newsVisit(reader.readerId).readTick,reader.readTick);
    const saved=world.capture();
    assert.equal(world.restore(saved),true);
    for(let i=0;i<20;i++)game.step();
    assert.deepEqual(world.newsReaders().find(r=>r.readerId===reader.readerId),reader);
    world.setCityExamples([row],world.plateScope);
    assert.deepEqual(world.newsReaders().find(r=>r.readerId===reader.readerId),reader);
    game.step();assert.equal(world.places.find(p=>p.exampleId===row.id).cityTectonics.visits,1);
  }finally{sandbox.housing.destroy();game.destroy();}
});
