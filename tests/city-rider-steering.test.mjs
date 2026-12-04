import test from 'node:test';
import assert from 'node:assert/strict';
import {createCityTectonics} from '../plate/city-tectonics.js';
import {worldToPlate,plateToWorld} from '../plate/world-coordinates.js';
import {PLATE_SCALE} from '../plate/plate-movement.js';
import {createWorldSeat,parseWorldCommand} from '../spacetimedb/src/world/authority.mjs';
import {applyPlateParticipation,onSharedWorkshop,projectedPlateSeat} from '../spacetimedb/src/plate-participation.mjs';
import {canReachCityHelm,clearanceTarget,validPlatePlay} from '../plate/city-steering.js';
import {applyPlateEdit,parsePlateEdit} from '../spacetimedb/src/plate-catalog.mjs';
import {measureCityAttachments,physicalWorkshopPart as compilePart} from '../plate/community-workshop-geometry.js';
import {workshopSources as hostSources} from '../spacetimedb/src/workshop-source-shapes.mjs';
import {workshopSources as browserSources} from '../plate/browser-workshop-geometry.js';

const origin=worldToPlate(0,0,0);
const city=(plateId='halo')=>({id:'a/b',plateId,x:origin.x,z:origin.z,genreId:'g',
  genreAnchor:{x:origin.x+500,z:origin.z},halfWidth:130,halfDepth:140,subscribers:1,usage:1});
const catalog=model=>({version:8,cityTectonics:model.snapshot(),linkPlates:[],support:{halo:3,gears:2}});
const command=(seq,action='')=>parseWorldCommand({seq,x:0,z:0,jump:false,action});

test('rider, witness and growing plate retain a stable compilation when its berth changes',()=>{
  const model=createCityTectonics();
  model.sync([city()],0);
  const rider=createWorldSeat('rider','Rider',0,{x:0,y:0,z:0});
  const read=()=>catalog(model);
  applyPlateParticipation(rider,command(1,'platePlay:example/a%2Fb'),0,false,8,read);
  assert.equal(rider.plateRun.id,'halo');
  model.arrive({readerId:'r',readTick:0,arrivalTick:15,compilationId:'a/b',plateId:'halo'});
  model.sync([city('gears')],21);
  const t=1200,now=t*1000/120;
  const before=JSON.stringify(rider);
  const seen=projectedPlateSeat(rider,now,read);
  assert.equal(JSON.stringify(rider),before);
  assert.equal(seen.plateRun.id,'gears');
  assert.equal(seen.plateRun.anchor.city.visits,1);
  applyPlateParticipation(rider,command(2),now,false,8,read);
  assert.deepEqual(rider.actor,seen.actor);
  const reference=model.sample(t).get('a/b');
  const expected=plateToWorld(reference.x+rider.plateRun.body.x/PLATE_SCALE,origin.y,
    reference.z+rider.plateRun.body.z/PLATE_SCALE);
  assert.equal(rider.actor.x,Math.round(expected.x*1000));
  assert.equal(rider.actor.z,Math.round(expected.z*1000));
  model.sync([],t+1);
  const retired=projectedPlateSeat(rider,now+100,read);
  assert.equal(retired.plateRun,undefined);
  assert.deepEqual(retired.actor,rider.actor);
});

test('city steering validates canonical compilation paths, physical reach and integer courses',()=>{
  assert.ok(validPlatePlay('platePlay:example/a%2Fb'));
  for(const action of ['platePlay:example/','platePlay:example/%FF','platePlay:example/a/b','platePlay:example/%00']){
    assert.equal(validPlatePlay(action),false);
  }
  const c=city(),centre={...origin};
  assert.ok(canReachCityHelm(centre,c));
  assert.equal(canReachCityHelm({...centre,x:centre.x+1000},c),false);
  const target=clearanceTarget(c,'x',1);
  assert.ok(target.x>c.x+2*c.halfWidth);
  const wire={op:'steerCity',seq:1,id:c.id,target};
  assert.deepEqual(parsePlateEdit(JSON.stringify(wire)),wire);
  assert.deepEqual(parsePlateEdit(JSON.stringify({...wire,target:null})),{...wire,target:null});
  for(const target of [{x:c.x+.5,z:0},{x:c.x,z:0,y:0},{x:9e12,z:0}]){
    assert.equal(parsePlateEdit(JSON.stringify({...wire,target})),null);
  }
});

test('a human can steer a fresh plate, retry the same edit, and relinquish control',()=>{
  const table=initial=>{
    let row=initial;
    return {id:{find:()=>row,update:value=>{row=value;}},insert:value=>{row=value;}};
  };
  const model=createCityTectonics();
  model.sync([{...city(),subscribers:0,usage:0}],0);
  const db={worldCatalog:table(),worldLink:{iter:()=>[]},worldCityMotion:table({id:1,snapshot:JSON.stringify(model.snapshot())})};
  const seat=createWorldSeat('helm','Helm',0,{x:0,y:0,z:0});
  const change={seq:1,op:'steerCity',id:'a/b',target:clearanceTarget(city(),'z',1)};
  seat.actor.x=600000;
  assert.equal(applyPlateEdit(db,seat,change,0).code,'city_reach');
  assert.equal(db.worldCatalog.id.find(),undefined);
  seat.actor.x=0;
  const first=applyPlateEdit(db,seat,change,0);
  assert.equal(first.plateSeq,1);
  assert.deepEqual(first.catalog.cityTectonics.cities[0].steer,change.target);
  assert.equal(applyPlateEdit(db,seat,change,100).catalog.version,first.catalog.version);
  const auto=applyPlateEdit(db,seat,{...change,seq:2,target:null},100);
  assert.equal(auto.plateSeq,2);
  assert.equal(auto.catalog.cityTectonics.cities[0].steer,null);
  assert.equal(auto.catalog.version,first.catalog.version+1);
});

test('two selected workshop floors carry a shared rider through growth and leave the gap open',()=>{
  const model=createCityTectonics(),c=city(),place={...c,id:'halo',exampleId:c.id,type:'city',name:'A'};
  const parts=[0,200].map((z,i)=>({asset:'shape/box',plateId:'community/'+c.id,placement:'islands',serial:i,
    x:0,y:0,z,turn:0,size:[100,8,50],community:{ordinal:1,title:'A'}}));
  const attachment=measureCityAttachments(parts,[place]).get(c.id);
  assert.equal(attachment.boxes.length,2);
  assert.equal(attachment.geometry.plates.length,2);
  model.sync([{...c,attachments:{side:attachment.side,boxes:attachment.boxes}}],0);
  const record={side:attachment.side,geometry:attachment.geometry};
  const read=()=>({...catalog(model),cityWorkshopGeometry:{[c.id]:record}});
  function at(relativeZ){
    const rider=createWorldSeat('deck','Deck',0,{x:0,y:0,z:0});
    applyPlateParticipation(rider,command(1,'platePlay:halo'),0,false,8,read);
    rider.plateRun.body.x=Math.round((attachment.side*c.halfWidth+50)*PLATE_SCALE);
    rider.plateRun.body.z=Math.round(relativeZ*PLATE_SCALE);rider.plateRun.body.y=0;
    rider.plateRun.body.grounded=false;
    applyPlateParticipation(rider,command(2),100,false,8,read);
    return rider;
  }
  const onDeck=at(-225),gap=at(-125);
  const cityPose=(rider)=>worldToPlate(rider.actor.x/1000,rider.actor.y/1000,rider.actor.z/1000);
  const sample=model.sample(12).get(c.id);
  assert.ok(onSharedWorkshop(read(),sample,cityPose(onDeck)));
  assert.equal(onSharedWorkshop(read(),sample,{...cityPose(onDeck),z:sample.z-125}),false);
  assert.equal(onDeck.plateRun.body.grounded,true);
  assert.equal(onDeck.plateRun.dockSide,attachment.side);
  assert.ok(!gap.plateRun || !gap.plateRun.body.grounded);
  const oldX=onDeck.plateRun.body.x;
  assert.ok(model.arrive({compilationId:c.id,plateId:'halo',readerId:'reader',readTick:1,arrivalTick:13}));
  const width=model.sample(24).get(c.id).halfWidth;
  assert.ok(width>c.halfWidth);
  const seen=projectedPlateSeat(onDeck,200,read);
  assert.equal(seen.plateRun.body.x-oldX,(width-c.halfWidth)*attachment.side*PLATE_SCALE);
  assert.equal(seen.plateRun.body.grounded,true);
  assert.ok(!JSON.stringify(onDeck).includes('"roundSolids"'),'the durable rider stores its pose and compilation only');
});

test('workshop contacts match renderer sources for rotated terrain, cabinet, landmark and submitted triangle',()=>{
  const resident=browserSources();
  const physicalWorkshopPart=part=>{
    const host=compilePart(part,0,hostSources);
    assert.deepEqual(host,compilePart(part,0,resident));
    return host;
  };
  const part={asset:'cabinet/subgame-0/body',plateId:'community/map',placement:'source',serial:0,x:10,y:0,z:20,turn:1};
  const cabinet=physicalWorkshopPart(part).solids[0];
  assert.ok(cabinet.halfWidth<cabinet.halfDepth);
  const terrain=physicalWorkshopPart({...part,asset:'terrain/court-link'}).plates[0];
  assert.ok(terrain.maxZ>terrain.minZ && terrain.maxX>terrain.minX);
  const gate=physicalWorkshopPart({...part,asset:'landmark/rat/body'}).solids;
  assert.equal(gate.length,2);
  assert.equal(physicalWorkshopPart({...part,asset:'landmark/halo/body'}).solids.length,0);
  const ledge=physicalWorkshopPart({...part,asset:'terrain/south-ledge-two',turn:0}).plates[0];
  assert.equal(ledge.floor,.5);
  const face=physicalWorkshopPart({...part,asset:'shape/box',mesh:{vertices:[[0,0,0],[30,0,0],[0,10,20]],faces:[[0,1,2]]}}).roundSolids[0];
  assert.deepEqual(face.vertices,[[10,0,20],[10,0,-10],[30,-10,20]]);
  assert.equal(physicalWorkshopPart({...part,asset:'cabinet/subgame-0/glass'}).solids.length,0);
});
