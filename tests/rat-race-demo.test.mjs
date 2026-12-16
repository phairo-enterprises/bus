import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {PLATE_HZ as hz} from '../plate/plate-movement.js';
import {createRaceDemo} from '../plate/rat-race-demo.js';
import {focusSeat,loadStart,decodeStart,startTicks} from '../plate/rat-race-start.js';
import {data} from '../plate/rat-race-start-data.js';
import {raceCue} from '../plate/rat-race-opening.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {feet} from '../plate/runner-forecast.js';
import {demoSave} from '../plate/demo-save.js';
import {createDemoTraffic} from '../plate/demo-traffic.js';

const map=sharedJungleWorld(createCourtyardMap(null,true));
const course=map.sharedJungle;
const field=await loadStart(map);
const open=s=>createRaceDemo(map,s,{field});
const copy=a=>JSON.parse(JSON.stringify(a));
const heading=r=>raceCue(r.frame({}).raceDisplay);
const sum=r=>r.players.reduce((n,p)=>n+p.bank,0);

test('the original driver walks to the registered block before the three-second clock releases the entire field',()=>{
  const race=open(),hero=race.players[focusSeat-1];
  const state=Object.freeze({mode:'play',ratRaceActive:false,actor:Object.freeze({x:-30})});
  const initial=race.frame(state);
  assert.equal(heading(race),'Speed Lobby');
  assert.equal(initial.mode,'demo');
  assert.equal(initial.peerSpace,'local-demo');
  assert.equal(initial.peers.length,99);
  assert.equal(initial.actor.ordinal,focusSeat);
  assert.ok([initial.actor,...initial.peers].every(p=>p.synthetic));
  assert.equal(occupiesStartingBlock(map.space,hero.seat,feet(hero.body)),false);
  race.tick(60);
  assert.ok(race.frame(state).actor.z>initial.actor.z);
  while(race.phase==='lobby'&&race.clock<2*hz)race.tick(1);
  assert.equal(race.phase,'countdown');
  assert.equal(hero.body.vx,0);
  assert.equal(hero.body.vz,0);
  assert.equal(new Set(race.players.map(p=>p.seat.number)).size,100);
  assert.ok(race.players.every(p=>occupiesStartingBlock(map.space,p.seat,feet(p.body))));
  const grid=race.players.map(p=>feet(p.body));
  for(const cue of ['3','2','1']){
    assert.equal(heading(race),cue);
    race.tick(hz-1);
    assert.equal(heading(race),cue);
    assert.deepEqual(race.players.map(p=>feet(p.body)),grid);
    assert.equal(sum(race),10100);
    race.tick(1);
  }
  assert.equal(heading(race),'GO');
  assert.equal(sum(race),10000);
  assert.equal(race.place,0);
  assert.equal(race.frame(state).race.pickups.length,27);
  assert.deepEqual(race.frame(state).raceDisplay.thresholds,[25,50,75]);
  assert.deepEqual(state,{mode:'play',ratRaceActive:false,actor:{x:-30}});
});

test('the crowded descent has no recorded player, race result or award and matches native movement on release',async()=>{
  assert.equal(field.length,100);
  assert.equal(field[focusSeat-1],null);
  assert.ok(field.filter(Boolean).every(d=>d.path.length===startTicks*4&&!('place' in d.last)&&!('bank' in d.last)));
  const later={...map,space:{...map.space,terrainRevision:'new'}};
  assert.equal(createRaceDemo(later),undefined);
  assert.equal(createRaceDemo({}),undefined);
  await assert.rejects(decodeStart(data,later));
  await assert.rejects(decodeStart(data.slice(0,320),map));
  const a=open(),b=createRaceDemo(map,null,{native:true});
  while(a.phase!=='running'&&a.clock<6*hz){a.tick(1);b.tick(1);}
  for(let i=0;i<144;i++){
    a.tick(1);b.tick(1);
    assert.deepEqual(a.players.map(p=>feet(p.body)),b.players.map(p=>feet(p.body)));
    assert.equal(sum(a),10000);
  }
  assert.deepEqual(a.events,b.events);
  assert.ok(a.events.some(e=>e[2]==='Banana Split'&&e[1]===focusSeat&&e[3].length));
  assert.ok(a.frame({}).raceDisplay.items.length);
  assert.equal(a.frame({}).raceDisplay.item,null);
});

test('restoring a local pause reproduces movement, active shunts and the handoff back to live steering',()=>{
  const traffic=createDemoTraffic(map,93).snapshot();
  let serialized;
  const slot=demoSave('fixture',{getItem:()=>serialized,setItem:(k,v)=>{serialized=v;}});
  const a=open();
  for(const tick of [60,200,550,558,690,2200,551+startTicks-1,551+startTicks+5]){
    a.tick(tick-a.clock);
    assert.ok(slot.write({traffic,race:a.snapshot()}));
    assert.ok(serialized.length<192*1024);
    const b=open(slot.read().race);
    assert.deepEqual(copy(b.snapshot()),copy(a.snapshot()));
    a.tick(1);b.tick(1);
    assert.deepEqual(copy(b.snapshot()),copy(a.snapshot()));
    assert.deepEqual(copy(b.frame({}).raceDisplay),copy(a.frame({}).raceDisplay));
  }
});

test('malformed local records cannot bypass the countdown or assign a place or extra balance',()=>{
  const a=open();a.tick(400);
  for(const alter of [
    s=>s.terrain='other',s=>s.rows.pop(),s=>s.rows[0][1]++,s=>s.rows[0][2]=1,
    s=>s.rows[0][5]=1,s=>s.rows[0][6].z=0,s=>s.rows[0][6].vx=null,
    s=>s.phase='finished',s=>s.time=3*hz,s=>s.taken=[0,0],s=>s.rows[0][6].motion={}
  ]){
    const s=copy(a.snapshot());alter(s);
    assert.equal(open(s).clock,0,String(alter));
  }
});

test('the full local heat resolves each pickup once, all three gates in order and the eleven formerly stalled seats',()=>{
  const race=open(),before=copy(course.coins);
  while(race.phase!=='finished'&&race.clock<30000)race.tick(1);
  assert.equal(race.phase,'finished');
  assert.equal(race.place,100);
  const of=kind=>race.events.filter(e=>e[2]===kind);
  const pickups=of('coin'),shunts=of('Banana Split'),gates=of('gate'),places=of('finish');
  assert.equal(pickups.length,27);
  assert.equal(new Set(pickups.map(e=>e[4])).size,27);
  assert.equal(pickups.reduce((n,e)=>n+e[3],0),1000);
  assert.equal(shunts.length,100);
  assert.equal(new Set(shunts.map(e=>e[1])).size,100);
  assert.ok(shunts.every(e=>e[3].length&&!e[3].includes(e[1])));
  assert.equal(gates.length,300);
  assert.equal(sum(race),11000);
  assert.equal(places.length,100);
  assert.deepEqual(places.map(e=>e[3]),Array.from({length:100},(_,i)=>i+1));
  for(const p of race.players){
    const line=gates.filter(e=>e[1]===p.number);
    assert.deepEqual(line.map(e=>e[3]),[1,2,3]);
    assert.ok(places[p.place-1][0]>line.at(-1)[0]);
  }
  for(let n=6;n<=96;n+=9)assert.ok(places.some(e=>e[1]===n),'Seat '+n);
  assert.equal(race.frame({}).race.pickups.length,0);
  assert.deepEqual(copy(course.coins),before);
  assert.equal(race.complete,false);
  race.tick(2*hz);
  assert.equal(race.complete,true);
});
