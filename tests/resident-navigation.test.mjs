import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createResidentDining,residentPosition,residentVehicle} from '../plate/bot-dining.js';
import {createResidentNavigation,supportedForecast,residentPathBlocked} from '../plate/resident-navigation.js';
import {cockpitBody,buildArcadeDistrict} from '../plate/arcade-district.js';
import {createVehicleFleet} from '../plate/comma-vehicles.js';
import {createSandboxPopulation} from '../plate/sandbox-population.js';
import {createDistantActorView} from '../plate/distant-actor-view.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE as S} from '../plate/plate-movement.js';
import {plateFloorAtFixed,platesAtFixed} from '../plate/tectonic-plates.js';
import {createWorldDemo} from '../plate/world-demo.js';
import {PLATE_DEVICES} from '../plate/plate-devices.js';
import {createCourtyardActivities} from '../plate/courtyard-activities.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const supported=(map,p)=>[...platesAtFixed(map,p.x*S,p.z*S,S)].some(surface=>
  Math.abs(plateFloorAtFixed(surface,Math.round(p.x*S),Math.round(p.z*S),S)/S-p.y)<.001);
const ground={id:'start',minX:0,maxX:200,minZ:0,maxZ:120,floor:430};
const ramp={id:'grade',minX:200,maxX:400,minZ:0,maxZ:120,floor:430,gradeX:-100};
const end={id:'counter',minX:400,maxX:600,minZ:0,maxZ:120,floor:330};
const section={id:'restaurant',placeId:'counter',x:500,y:330,z:60,menu:['Noodles','Soup']};
const actor={id:'B0001',ordinal:0,home:ground,x:42,z:60,spanX:68,spanZ:32};

test('a drifting counter preserves the walking graph only while corners and visibility agree',()=>{
  const a={...ground,maxX:120},b={...ground,id:'next',minX:120,maxX:240};
  const wall={x:170.5,z:87.03,halfWidth:4,halfDepth:4,top:400};
  const fresh=()=>createResidentNavigation([a,b],[wall],{trackWalls:true});
  const walk=route=>route(a,{x:50,y:430,z:60},b.id,{x:220,y:430,z:70});
  const cached=fresh();
  assert.equal(walk(cached).length,3);
  wall.z=87.04;
  assert.equal(cached.refreshWalls([wall]),true);
  assert.deepEqual(walk(cached),walk(fresh()));
  // The expanded wall crosses the diagonal at z=67.05. Neither integer
  // corner moves. Reopening the rejected edge must shorten the walk.
  wall.z=87.09;
  assert.equal(cached.refreshWalls([wall]),false);
  const shorter=fresh();
  assert.equal(walk(shorter).length,2);
  wall.z=87.04;
  assert.equal(shorter.refreshWalls([wall]),false);
  wall.z=88.04;
  assert.equal(cached.refreshWalls([wall]),false);
  assert.equal(cached.refreshWalls([]),false);
});

test('connected residents walk the exact grade, disconnected residents ride, and saved meals carry over',()=>{
  const joined=[ground,ramp,end],map={space:{plates:joined}};
  const old=createResidentDining(actor,[section],[],[ground,end],0);
  const time=old.period*19+old.duty+old.travel+1;
  const route=createResidentDining(actor,[section],[],joined,0,0,0,undefined,time);
  assert.equal(route.mode,'walking');
  assert.equal(Math.floor((time+route.offset)/route.period),19);
  assert.deepEqual(residentPosition(route,time,ground),{x:500,y:330,z:60});
  for(let tick=0;tick<route.travel;tick++){
    const t=20*route.period+route.duty-route.offset+tick;
    const p=residentPosition(route,t,ground);
    assert.ok(supported(map,p));
    assert.equal(residentVehicle(route,t),null);
  }
  const detached=createResidentDining(actor,[section],[],[ground,{...ramp,minX:205},end],0);
  assert.equal(detached.mode,'vehicle');
  for(let tick=0;tick<detached.period;tick++){
    const r=residentVehicle(detached,tick);
    const atHome=tick<detached.duty,atCounter=tick>=detached.duty+detached.travel && tick<detached.duty+detached.travel+detached.dwell;
    assert.equal(Boolean(r),!atHome&&!atCounter);
  }
});

test('local Strawman projections follow the reported grade and stop at an edge or obstacle',()=>{
  const p={x:220,y:420,z:60,id:'reported'},map={space:{plates:[ramp]}};
  const q=supportedForecast(map,p,{x:300,z:60});
  assert.equal(q.y,380);
  const edge=supportedForecast(map,p,{x:600,z:60});
  assert.ok(edge.x>399 && edge.x<=400);
  map.space.solids=[{x:283,z:60,halfWidth:14,halfDepth:10,top:210}];
  const wall=supportedForecast(map,p,{x:360,z:60});
  assert.ok(wall.x>251 && wall.x<253);
  assert.ok(!residentPathBlocked(p,wall,map.space.solids));
  assert.deepEqual(p,{x:220,y:420,z:60,id:'reported'});
});

test('a blocked opening approach replans toward the existing goal without awarding a finish',()=>{
  const activity=createCourtyardActivities(()=>.1),body={x:390*S,y:430*S,z:116*S,grounded:true};
  const start={x:390,y:430,z:116};
  activity.input(body,0);
  const goal=activity.view().target;
  const solids=[{x:(goal.x+start.x)/2,z:(goal.z+start.z)/2,top:330,halfWidth:4,halfDepth:4}];
  assert.ok(residentPathBlocked(start,{...goal,y:430},solids));
  const input=activity.input(body,44,{space:{solids}});
  assert.ok(input.stick);
  assert.notDeepEqual(activity.view().target,goal);
  assert.ok(!residentPathBlocked(start,{...activity.view().target,y:430},solids));
  assert.equal(activity.view().finished,0);
});

test('Watch Bot clears the bridge and reaches Rat Race from every cabinet without leaving the walkable surface',()=>{
  for(const device of [null,...PLATE_DEVICES]){
    const game=createPlateGame(null),demo=createWorldDemo({});
    try{
      const state=game.start({deviceId:device?.id});demo.start(state);
      let counter=false,returned=false;
      for(let tick=4;tick<=2800;tick+=4){
        const {actor}=demo.view({...state,tick});
        assert.ok(actor.y<=430 && !actor.inVoid,device?.id+' @ '+tick);
        if(actor.z>=590)counter=true;
        if(counter && actor.z<235){returned=true;break;}
      }
      assert.ok(returned,device?.id);
    }finally{game.destroy();}
  }
});

test('sparse and scoped residents use real positions and both vehicles while keeping observations private',()=>{
  const game=createPlateGame(null),pop=createSandboxPopulation({},()=>false,318);
  try{
    const {map,actor}=game.start({mode:'play'}),world=createDistantActorView(),scope=createDistantActorView();
    const seen=new Set();
    let added=0;
    for(let t=0;t<4800;t+=36){
      pop.sampleTick(t);
      const peers=[...pop.view(map,actor),...pop.distant(actor)];
      const before=pop.counts();
      const view=world.update(peers,map.id,t,actor,16*29);
      const available=pop.scoped({...actor,lookX:0,lookY:0,lookZ:1,fov:22},peers);
      const inspected=scope.update(available,map.id,t,actor,16*29,world.snapshot());
      assert.deepEqual(pop.counts(),before);
      assert.equal(new Set(inspected.map(p=>p.id)).size,inspected.length);
      assert.deepEqual(inspected,available);
      added+=inspected.length-peers.length;
      for(const p of [...view,...inspected]){
        if(p.vehicle){seen.add(p.vehicle.form);continue;}
        assert.ok(supported(map,p),p.id+' @ '+t);
      }
    }
    assert.ok(added>0);
    assert.deepEqual(seen,new Set(['lift','cockpit']));
  }finally{game.destroy();}
});

test('powered carriers share geometry, move the seat and turn the rotor independently',()=>{
  const resources=new Set(),models=createVehicleFleet(T,value=>{resources.add(value);return value;});
  try{
    for(const form of ['lift','cockpit']){
      const a=models.create(form),b=models.create(form);
      assert.equal(a.children[0].geometry,b.children[0].geometry);
      assert.equal(a.children[1].material.transparent,true);
      models.pose(a,{heading:Math.PI/2,elapsed:3});
      assert.equal(a.rotation.y,Math.PI/2);
      assert.equal(a.children[3].rotation.y,Math.PI/4);
      assert.equal(b.children[3].rotation.y,0);
      assert.equal(a.children[4].rotation.x,Math.PI/2);
      assert.equal(b.children[4].rotation.x,0);
      const box=new T.Box3().setFromObject(a);
      assert.ok(box.min.y<0 && box.max.y>50);
    }
  }finally{for(const resource of resources)resource.dispose();}
});

test('the fleet keeps its seat, glass and rotor budgets separately from the cabinet and propeller ride',()=>{
  const resources=new Set(),own=value=>{resources.add(value);return value;};
  const models=createVehicleFleet(T,own);
  const counts=mesh=>[mesh.geometry.attributes.position.count,mesh.geometry.index.count/3];
  try{
    for(const [form,rotorY] of [['cockpit',66],['lift',63]]){
      const {children}=models.create(form),[hull,glass,far,rotor,tail]=children;
      const triangles=meshes=>meshes.reduce((n,m)=>n+counts(m)[1],0);
      assert.equal(triangles([hull,glass,rotor,tail]),572);
      assert.equal(triangles([far,rotor,tail]),206);
      assert.deepEqual(hull.position.toArray(),[0,0,0]);
      assert.deepEqual(rotor.position.toArray(),[0,rotorY,0]);
      assert.deepEqual(tail.position.toArray(),[-2.4,30,-51]);
      assert.equal(glass.material.depthWrite,false);assert.equal(glass.material.opacity,.52);
      assert.equal(far.visible,false);
      for(const mesh of children){
        const {index,attributes:{position}}=mesh.geometry,triangle=new T.Triangle();
        for(let i=0;i<index.count;i+=3){
          triangle.a.fromBufferAttribute(position,index.getX(i));
          triangle.b.fromBufferAttribute(position,index.getX(i+1));
          triangle.c.fromBufferAttribute(position,index.getX(i+2));
          assert.ok(triangle.getArea()>0);
        }
      }
    }
    assert.deepEqual(counts(cockpitBody(T,own,{color:0x00ffff})),[343,224]);
    const district=new T.Group();
    buildArcadeDistrict(T,district,own);
    const [carriage,blades]=district.children.filter(m=>m.userData.translatedActivity);
    assert.deepEqual(counts(carriage),[268,140]);
    assert.deepEqual(counts(blades),[148,80]);
  }finally{for(const resource of resources)resource.dispose();}
});
