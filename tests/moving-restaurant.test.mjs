import assert from 'node:assert/strict';
import test from 'node:test';
import {createResidentDining,diningStatus,residentPosition} from '../plate/bot-dining.js';
import {translateCity} from '../plate/community-drift.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {restaurantSections} from '../plate/restaurant-sections.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';

test('a drifting foundation carries its patrol and both ends of a walking meal trip',()=>{
  const home={id:'city',minX:-200,maxX:200,minZ:-200,maxZ:200,floor:430,drifting:true};
  const section={id:'restaurant-city',placeId:'city',x:80,y:430,z:70,menu:['Soup','Salad','Noodles']};
  const entry={id:'B4',ordinal:4,home,x:-80,z:-70,spanX:90,spanZ:40};
  const d=createResidentDining(entry,[section],[],[home],0);
  assert.equal(d.mode,'walking');
  const arrival=d.duty+d.travel;
  const times=[0,56,d.duty-1,d.duty,arrival-1,arrival,arrival+d.dwell,arrival+d.dwell+1,d.period-1];
  const before=times.map(t=>residentPosition(d,t,home));
  home.minX+=150;home.maxX+=150;home.minZ-=60;home.maxZ-=60;section.x+=150;section.z-=60;
  for(const [i,t] of times.entries()){
    const {x,y,z}=before[i];
    assert.deepEqual(residentPosition(d,t,home),{x:x+150,y,z:z-60});
  }
  assert.equal(diningStatus(d,arrival).meals,1);
});

test('a vehicle departs from the current foundation and descends at the current receiving counter',()=>{
  const home={id:'home',minX:-200,maxX:200,minZ:-200,maxZ:200,floor:430,drifting:true};
  const section={id:'destination',placeId:'other',x:1200,y:430,z:0,menu:['Soup','Salad','Noodles']};
  const entry={id:'B4',ordinal:4,home,x:0,z:0,spanX:60,spanZ:40};
  const d=createResidentDining(entry,[section],[],[home],0);
  assert.equal(d.mode,'vehicle');
  home.minX+=100;home.maxX+=100;section.x-=100;section.z+=80;
  const [lift,cross]=d.trips,arrival=d.duty+d.travel;
  const sample=clock=>residentPosition(d,clock,home);
  assert.equal(sample(d.duty+lift.duration).x,100);
  const mid=d.duty+lift.duration+cross.duration/2;
  assert.deepEqual(sample(mid),{x:600,y:366,z:40});
  assert.deepEqual(sample(d.duty+lift.duration+cross.duration),{x:1100,y:366,z:80});
  for(const t of [arrival-1,arrival,arrival+d.dwell-1,arrival+d.dwell,arrival+d.dwell+1]){
    assert.equal(sample(t).x,section.x);assert.equal(sample(t).z,section.z);
  }
  assert.deepEqual(sample(d.period-(mid-d.duty)),sample(mid));
  assert.equal(diningStatus(d,arrival+d.dwell).activity,'Returning to patrol');
});

test('customers follow a reranked Halo counter and remain discoverable beyond the original index cells',()=>{
  const plates=createLocalPlates();
  plates.vote('gears',0);
  const {layout}=plates;
  const stop=restaurantSections(layout.places).find(p=>p.placeId==='halo');
  const population=createSandboxPopulation({},()=>false,318),map={worldLayout:layout,space:layout.space};
  const customer=()=>population.view(map,{x:stop.x,y:stop.y,z:stop.z-66})
    .find(p=>p.dining?.restaurantId===stop.id && p.dining.activity==='Eating');
  const diner=customer();
  assert.ok(diner);
  const originalX=stop.x;
  plates.advance(80);population.sampleTick(80);
  const moved=customer();
  assert.ok(stop.x>originalX && stop.x-originalX<1/100);
  assert.equal(moved.id,diner.id);assert.deepEqual([moved.x,moved.z],[stop.x,stop.z]);
  translateCity(layout.drifts.get('halo'),8192,0);
  const distant=customer();
  assert.ok(distant);assert.deepEqual([distant.x,distant.z],[stop.x,stop.z]);
});
