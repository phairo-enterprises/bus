import test from 'node:test';
import assert from 'node:assert/strict';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap,tutorialRoomAt} from '../plate/tutorial-rooms.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {supportBelow} from '../plate/tectonic-plates.js';
import {unitsPerMetre} from '../plate/community-geometry.js';

const code=n=>'B'+String(n).padStart(4,'0');
const identity=n=>'sandbox-'+code(n);
const ids=rows=>rows.map(p=>p.ordinal+1);
const position=p=>[p.x,p.y,p.z];
function cell(body,eye){
  const x=body.x-eye.x,y=body.y-eye.y,z=body.z-eye.z;
  const band=Math.floor(Math.log2(Math.hypot(x,y,z)/(16*unitsPerMetre)));
  const bearing=Math.floor((Math.atan2(z,x)+Math.PI)*4/Math.PI)%8;
  return 8*band+bearing;
}

// The native household input, with legacy dining sites excluded as in
// foundation-archive-housing.test.mjs. Keep the same site array for every read.
function selector(map){
  const data=new Map([['max.sandbox.v1.seed','318']]);
  const pop=createSandboxPopulation({localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}});
  assert.equal(pop.counts().renderLimit,4);
  for(const n of [2,912])assert.equal(pop.briefing(n-1).bot,code(n));
  return (tick,eye,rows,seats,expectedLocal,expectedFar)=>{
    assert.ok(tick>=pop.counts().clock);
    pop.elapsed(tick-pop.counts().clock);
    assert.equal(pop.counts().clock,tick);
    pop.setResidents(rows);
    const admitted=seats.map(p=>[p.id,...position(p)]);
    const local=pop.view(map,eye,seats),witnesses=pop.counts().nearbyBots;
    const far=pop.distant(eye),bodies=[...seats,...local,...far];
    assert.deepEqual(seats.map(p=>[p.id,...position(p)]),admitted);
    assert.ok(seats.every(p=>Math.hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)<=880));
    assert.equal(pop.counts().networkPeople,seats.length);
    assert.ok(local.length+seats.length<=4);
    assert.deepEqual(ids(local),expectedLocal,'local at '+tick);
    if(expectedFar!==null){
      assert.deepEqual(ids(far).sort((a,b)=>a-b),[...expectedFar].sort((a,b)=>a-b),'far at '+tick);
      assert.equal(new Set(far.map(b=>cell(b,eye))).size,far.length);
    }
    assert.deepEqual(witnesses,local.map(b=>b.ordinal));
    assert.deepEqual(pop.counts().nearbyBots,witnesses);
    assert.equal(new Set(bodies.map(b=>b.id)).size,bodies.length);
    for(const body of [...local,...far]){
      assert.equal(body.id,identity(body.ordinal+1));
      assert.deepEqual(position(body),position(rows.find(r=>r.id===body.id)));
    }
    return {local,far};
  };
}

test('Tutorial #56 · Resident population under contention',async t=>{
  const tutorial=createTutorialMap(EngineLessons);
  const room=tutorial.tutorial.rooms[55];
  assert.equal(room.id,'world-bots');
  const game=createPlateGame(null,{maps:[tutorial],sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const start=game.start({mode:'play'});
  game.enterMap(tutorial.id);
  game.placeActor({x:room.x,y:room.y,z:room.z+26,lookX:0,lookZ:-1024},{arrival:true});
  assert.equal(tutorialRoomAt(game.getState().map,game.getState().actor)?.id,room.id);
  game.enterMap(start.map.id);
  const world=game.getState().map;
  assert.ok(world.worldFoundation);
  const map={...world,space:{...world.space,populationSites:[]}};
  const board=map.space.plates.find(p=>p.id==='spiral-board-24');
  function stand(z){
    game.placeActor({x:24505,y:board.floor,z},{arrival:true});
    const {actor}=game.getState();
    assert.ok(actor.grounded);
    assert.equal(supportBelow(world,actor)?.id,board.id);
    assert.deepEqual(position(actor),[24505,board.floor,z]);
    return {x:actor.x,y:actor.y,z:actor.z};
  }
  const origin=stand(2100);
  const point=(dx,dz)=>({x:origin.x+dx,y:origin.y,z:origin.z+dz});
  const resident=(n,dx,dz)=>({id:identity(n),ordinal:n-1,...point(dx,dz)});
  const player=(n,dx,dz)=>Object.freeze({id:'observer-peer-'+n,kind:'player',...point(dx,dz)});
  const seated=Object.freeze([player(1,150,-600)]);

  await t.test('a full return window preserves the real seat and every admitted local',()=>{
    const check=selector(map);
    const incumbents=[resident(3,-150,0),resident(4,200,0)];
    const replacement=resident(5,0,-350);
    const inbound=resident(912,80,320),outside=resident(912,280,1120);
    const closer=resident(2,25,100),waiting=resident(2,90,360);
    const rows=(subject,other)=>[...incumbents,replacement,subject,other];
    check(0,origin,rows(resident(912,60,240),waiting),seated,[3,4,912],[]);
    check(1,origin,rows(outside,waiting),seated,[3,4],[912]);
    check(239,origin,rows(outside,waiting),seated,[3,4],[912]);
    check(240,origin,rows(outside,waiting),seated,[3,4,5],[912]);
    // At 464 units a nonlocal may still be sampled. At 463 it cannot.
    check(360,origin,rows(resident(912,0,464),closer),seated,[3,4,5],[912]);
    check(361,origin,rows(resident(912,0,463),closer),seated,[3,4,5],[]);
    check(480,origin,rows(inbound,closer),seated,[3,4,5],[]);
    // B0005 actually departs. The returning identity precedes nearer B0002.
    check(481,origin,[...incumbents,inbound,closer],seated,[3,4,912],[]);
  });

  await t.test('four real seats stay intact until one player leaves',()=>{
    const check=selector(map);
    const three=[...seated,player(2,-650,0),player(3,650,0)];
    const four=[...three,player(4,0,720)];
    const waiting=resident(2,85,340),returning=[resident(912,80,320),resident(2,25,100)];
    check(0,origin,[resident(912,60,240),waiting],three,[912],[]);
    check(1,origin,[resident(912,280,1120),waiting],three,[],[912]);
    check(240,origin,returning,four,[],[]);
    check(241,origin,returning,three,[912],[]);
  });

  await t.test('four simultaneous reservations, a fifth ordinary cell and reuse after departure',()=>{
    const check=selector(map);
    // Five bearings, one competing pair per cell. Every challenger has a
    // lower ordinary phase than its departing neighbor at seed 318.
    const targets=[912,8,13,14,16],rivals=[1,2,3,4,5];
    const directions=[[1,4],[4,1],[4,-1],[1,-4],[-1,-4]];
    const at=(n,i,s)=>resident(n,directions[i][0]*s,directions[i][1]*s);
    const ambient=rivals.map((n,i)=>at(n,i,240));
    const away=targets.map((n,i)=>at(n,i,280));
    assert.equal(new Set(ambient.map(p=>cell(p,origin))).size,5);
    assert.deepEqual(ambient.map(p=>cell(p,origin)),away.map(p=>cell(p,origin)));
    const four=targets.slice(0,4),pending=at(16,4,100);
    const first=[...ambient,...four.map((n,i)=>at(n,i,60)),pending];
    const next=[...ambient,...away.slice(0,4),pending];
    check(0,origin,first,[],four,rivals);
    check(1,origin,next,[],[],[...four,5]);
    check(240,origin,next,[],[16],[...four,5]);
    // The fifth departure gets no additional reservation, even at refresh.
    check(360,origin,[...ambient,...away],[],[],[...four,5]);
    const remaining=[...ambient,...away.slice(1,4)];
    check(480,origin,[...remaining,pending],[],[16],[1,8,13,14,5]);
    check(481,origin,[...remaining,away[4]],[],[],[1,8,13,14,16]);
  });

  await t.test('one representative per sampled cell while live positions continue moving',t=>{
    const check=selector(map);
    const pair=z=>[resident(912,0,z),resident(2,0,1000)];
    check(0,origin,[resident(912,0,720),resident(2,0,840)],[],[912,2],[]);
    const separated=check(240,origin,pair(900),[],[],[912,2]);
    assert.deepEqual(separated.far.map(p=>cell(p,origin)),[6,14]);
    // The 928-unit boundary is crossed between samples. Record the live
    // occupancy without imposing a new, per-tick arbitration policy.
    const held=check(300,origin,pair(930),[],[],null);
    assert.ok(held.far.some(p=>p.id===identity(912)));
    assert.ok(held.far.every(p=>cell(p,origin)===14));
    t.diagnostic('Tick 300 in cell 14 — '+ids(held.far).map(code).join(', '));
    check(360,origin,pair(930),[],[],[912]);
  });

  await t.test('one cell, two simultaneous departures, ordinary removal and relocation',()=>{
    const check=selector(map);
    const anchor=resident(8,30,120),a=resident(912,280,1120),b=resident(2,240,960);
    const nearby=[resident(2,90,360),resident(912,60,240),anchor];
    const far=[b,a,anchor];
    assert.equal(cell(a,origin),13);
    assert.equal(cell(b,origin),13);
    // Ordinary phase B0002=6005 beats B0912=56445. After admission the
    // first retained departure wins, despite the opposite input order.
    check(0,origin,far,seated,[8],[2]);
    check(240,origin,nearby,seated,[8,912],[]);
    check(480,origin,nearby,seated,[8,912,2],[]);
    check(481,origin,far,seated,[8],[912]);
    check(601,origin,[...far].reverse(),seated,[8],[912]);
    // Reverse the first registration order in an independent selector as
    // well. A receipt reorder alone leaves the household Map order intact.
    const reversed=selector(map);
    reversed(0,origin,[...nearby].reverse(),seated,[8,912,2],[]);
    reversed(1,origin,[...far].reverse(),seated,[8],[912]);
    check(602,origin,[b,anchor],seated,[8],[2]);
    const moved=[b,resident(8,320,1280)];
    check(603,origin,moved,seated,[],[8]);
    // Same map, population and household receipts. Only the observer moves.
    const other=stand(1200);
    assert.equal(origin.z-other.z,900);
    assert.deepEqual(moved.map(p=>cell(p,other)),[21,21]);
    check(604,other,moved,seated,[],[2]);
  });
});
