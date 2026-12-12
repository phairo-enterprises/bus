import test from 'node:test';
import assert from 'node:assert/strict';
import {createResidentDining,residentPosition,residentVehicle,diningStatus,residentPathBlocked} from '../plate/bot-dining.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {restaurantSections} from '../plate/restaurant-sections.js';
import {WORLD_PLACES} from '../plate/world-landmarks.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {createCourtyardStream} from '../plate/courtyard-stream.js';

test('reusing household routes during city growth matches fresh routes across the population',()=>{
  const cities=createLocalPlates(),stream=createCourtyardStream(()=>{}),series={};
  const make=()=>createSandboxPopulation(globalThis,()=>true,4567);
  const saved=make(),actor={x:390,y:430,z:116};
  for(let i=0;i<6;i++){
    const city=cities.places.filter(p=>p.exampleId)[i%3];
    const stamp=i*120+1;
    assert.ok(cities.recordNewsArrival({readerId:'visitor'+i,compilationId:city.exampleId,
      plateId:city.id,readTick:0,arrivalTick:stamp}));
    const layout=stream.layout(cities.layout,i),map={worldLayout:layout,space:layout.space};
    map.space.courtyardResidency.citySeries=series;
    const fresh=make();
    saved.sampleTick(stamp);fresh.sampleTick(stamp);
    assert.deepEqual(saved.view(map,actor),fresh.view(map,actor));
    for(const tick of [stamp,stamp+2400,stamp+6100]){
      saved.sampleTick(tick);fresh.sampleTick(tick);
      for(let n=0;n<1099;n++){
        const kind=n<1000?'bot':'human',ordinal=n<1000?n:n-999;
        assert.deepEqual(saved.residentDining(kind,ordinal),fresh.residentDining(kind,ordinal));
      }
    }
  }
});

const home={id:'district',minX:-400,minZ:-400,maxX:400,maxZ:400,floor:430};
const entry={id:'B0005',ordinal:4,home,x:80,z:80,spanX:96,spanZ:80};
const section={id:'restaurant-district',placeId:'district',name:'District restaurant',
  x:-80,y:430,z:-80,menu:['Soup','Noodles','Salad']};

test('hunger triggers a real trip, food is consumed at arrival and boredom changes the next orders',()=>{
  const d=createResidentDining(entry,[section],[],[home],0x456789);
  const depart=d.duty-d.offset,arrival=depart+d.travel;
  assert.equal(d.mode,'walking');
  assert.equal(diningStatus(d,depart-1).activity,'Patrolling');
  assert.equal(diningStatus(d,depart).activity,'Going to eat');
  assert.ok(diningStatus(d,arrival-1).hunger>=95);
  assert.equal(diningStatus(d,arrival-1).meals,0);
  assert.equal(diningStatus(d,arrival).hunger,0);
  assert.deepEqual(residentPosition(d,arrival,home),{x:section.x,y:section.y,z:section.z});
  assert.equal(diningStatus(d,arrival+d.dwell).activity,'Returning to patrol');
  assert.deepEqual(residentPosition(d,depart+d.period-d.duty,home),d.base);
  const meals=[0,1,2].map(i=>diningStatus(d,arrival+i*d.period));
  assert.equal(new Set(meals.map(s=>s.lastFood)).size,3);
  assert.equal(meals[2].meals,3);
  assert.deepEqual(meals[2].recentFoods,[meals[2].lastFood,meals[1].lastFood]);
});

test('a wall leads to a walk around the corner, a disconnected slab requires a vehicle',()=>{
  const wall={x:0,z:0,halfWidth:12,halfDepth:35,top:200};
  const d=createResidentDining(entry,[section],[wall],[home],31);
  assert.equal(d.mode,'walking');
  assert.ok(d.trips.length>=2);
  for(let t=0;t<d.travel;t++){
    const p=residentPosition(d,d.duty-d.offset+t,home);
    assert.equal(p.y,home.floor);
    assert.equal(residentPathBlocked(p,p,[wall]),false);
  }
  const remote=createResidentDining(entry,[{...section,x:4000}],[],[home],32);
  assert.equal(remote.mode,'vehicle');
  const departure=remote.duty-remote.offset;
  assert.equal(residentVehicle(remote,departure-1),null);
  assert.equal(residentVehicle(remote,departure).stage,'boarding');
  assert.equal(residentVehicle(remote,departure+remote.trips[0].duration).stage,'crossing');
  assert.equal(residentVehicle(remote,departure+remote.travel-1).stage,'landing');
  assert.equal(residentVehicle(remote,departure+remote.travel),null);
  assert.equal(residentVehicle(remote,departure+remote.travel+remote.dwell).stage,'boarding');
});

test('short patrols stop at the turn and a saved diner keeps its meal history when pace changes',()=>{
  const hash=9131,route={...entry,spanX:12,spanZ:0};
  const d=createResidentDining(route,[section],[],[home],hash);
  const start=d.period-d.offset,turn=residentPosition(d,start+d.walkTicks,home);
  assert.notDeepEqual(turn,d.base);
  assert.deepEqual(residentPosition(d,start+d.walkTicks+120,home),turn);
  assert.deepEqual(residentPosition(d,start+d.patrolTicks,home),d.base);
  // The previous walking pace moved one authored unit per tick.
  const oldTravel=160,oldPeriod=d.duty+2*oldTravel+d.dwell;
  const saved=30*oldPeriod+d.duty+oldTravel+10-hash%d.duty;
  const restored=createResidentDining(route,[section],[],[home],hash,saved);
  assert.equal(diningStatus(restored,saved).meals,31);
  assert.equal(diningStatus(restored,saved).activity,'Eating');
  assert.equal(diningStatus(restored,saved+restored.period).meals,32);
});

test('survey circuits round clear corners, reverse after meals and keep the original departure',()=>{
  const wall={x:entry.x,z:entry.z+entry.spanZ,halfWidth:8,halfDepth:8,top:180};
  const route=createResidentDining(entry,[section],[wall],[home],0);
  const arrivals=[];
  for(let cycle=0;cycle<2;cycle++){
    const start=cycle*route.period;
    let prior=route.base;
    const path=[];
    for(let t=0;t<=route.duty;t+=4){
      const p=residentPosition(route,start+t,home);
      assert.ok(Math.hypot(prior.x-p.x,prior.z-p.z)<=3);
      assert.ok(!residentPathBlocked(prior,p,[wall]));
      if(p.x===entry.x+entry.spanX && p.z===entry.z)path.push(t);
      prior=p;
    }
    assert.deepEqual(prior,route.base);
    assert.ok(path.length>0);
    arrivals.push(path[0]);
  }
  assert.ok(arrivals[1]<arrivals[0],'reverse circuit reaches the side corner first');
});

test('slowing flights preserves a saved passenger midair and their completed meals',()=>{
  const remote={...section,x:1280};
  // Previous flights used three ticks per six units on each axis. After the
  // 64-unit takeoff, this passenger is halfway across a 1,200-unit crossing.
  const priorLift=33,priorCrossing=600,priorTravel=2*priorLift+priorCrossing;
  const duty=2100,dwell=180,cycles=7;
  const saved=cycles*(duty+2*priorTravel+dwell)+duty+priorLift+priorCrossing/2;
  const flight=createResidentDining(entry,[remote],[],[home],0,0,saved);
  assert.deepEqual(residentPosition(flight,saved,home),{x:680,y:366,z:0});
  assert.equal(diningStatus(flight,saved).meals,cycles);
  assert.equal(diningStatus(flight,saved).activity,'Going to eat');
  assert.deepEqual(residentPosition(flight,saved+priorCrossing,home),{x:1280,y:366,z:-80});
});

test('all local bots have per-bot dining histories, including Halo and Gears, restored at the saved clock',()=>{
  const values=new Map([['max.sandbox.v1.seed','318']]);
  const browser={localStorage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)}};
  const game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  const p=createWorldSandbox(browser).population;
  p.view(map,actor);
  const restaurants=new Set();
  for(let i=0;i<1000;i++){
    const d=p.briefing(i).dining;
    assert.ok(d);restaurants.add(d.restaurantId);
  }
  assert.deepEqual(restaurants,new Set(restaurantSections(WORLD_PLACES).map(r=>r.id)));
  for(let i=1;i<100;i++)assert.ok(p.residentDining('human',i));
  assert.equal(p.residentDining('human',0),null);
  p.view(map,actor,[{...actor,id:'admitted-human',kind:'player'}]);
  assert.equal(Array.from({length:99},(_,i)=>p.residentDining('human',i+1)).filter(Boolean).length,98);
  p.view(map,actor);
  for(const r of restaurantSections(WORLD_PLACES).filter(r=>['halo','gears'].includes(r.placeId))){
    const locals=p.view(map,{...actor,x:r.x,y:r.y,z:r.z-66});
    const customer=locals.find(e=>e.dining?.activity==='Eating' && e.dining.restaurantId===r.id);
    assert.ok(customer,r.name+' has a visible customer at its counter');
    assert.deepEqual([customer.x,customer.y,customer.z],[r.x,r.y,r.z]);
    for(let offset=-60;offset<=60;offset+=6){
      const passerby={...actor,x:r.x,y:r.y,z:r.z+offset};
      assert.ok(p.view(map,passerby).some(body=>body.id===customer.id),
        'The same customer remains visible throughout a close pass at '+r.name);
    }
    const peer={x:r.x,y:r.y,z:r.z,id:'arriving-player',kind:'player'};
    assert.ok(!p.view(map,peer,[peer]).some(body=>body.id===customer.id),
      'An admitted player still takes priority at the counter');
  }
  p.elapsed(95131);p.checkpoint();
  const restored=createWorldSandbox(browser).population;restored.view(map,actor);
  for(const bot of [0,100,799,999])assert.deepEqual(restored.briefing(bot).dining,p.briefing(bot).dining);
  game.destroy();
});
