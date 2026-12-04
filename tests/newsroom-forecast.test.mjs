import test from 'node:test';
import assert from 'node:assert/strict';
import {newsroomForecast} from '../plate/newsroom-forecast.js';
import {WORLD_PLACES} from '../plate/world-landmarks.js';
import {createLocalPlates,createSharedPlates} from '../plate/local-link-plates.js';
import {composeWorkshop,createWorkshop} from '../plate/plate-workshop.js';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {TERRAIN_OVERVIEW} from '../plate/courtyard-catalog.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_HZ,PLATE_SCALE} from '../plate/plate-movement.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {authoredCityExamples} from '../plate/gauge-city-roster.js';

const mapOf=layout=>({worldLayout:layout,space:layout.space});
const pin=(chart,id)=>chart.places.find(place=>place.id===id);
const coords=({x,z})=>({x,z});

test('the city directory preserves the physical landmark type of each example on the map',()=>{
  const source=createLocalPlates();
  source.setExamples(['one','two','three'].map(id=>({id,title:id,destination:'museum-'+id})));
  const chart=newsroomForecast(mapOf(source.layout));
  const extra=chart.places.find(p=>p.exampleId==='three');
  assert.equal(extra.type,'district');
  assert.equal(extra.landmarkType,'district');
  assert.equal(chart.places.find(p=>p.exampleId==='one').landmarkType,'city');
});

test('a circulating compilation keeps its evidence and participation while the physical entrance and berth votes change',()=>{
  const towns=createLocalPlates();
  const [first,second,third]=authoredCityExamples();
  const featured={...third,scope:'device',basis:'Device practice criterion',subscribers:0,usage:3};
  const read=()=>newsroomForecast(mapOf(towns.layout),{support:id=>id==='halo'?7:0});
  towns.setExamples([first,second,featured]);
  const chart=read();
  const entrance=chart.places.find(p=>p.exampleId===featured.id);
  assert.deepEqual([entrance.type,entrance.support,entrance.remainingTicks],['district',null,null]);
  assert.deepEqual([entrance.exampleScope,entrance.exampleBasis,entrance.subscribers,entrance.usage],
    ['device',featured.basis,0,3]);
  assert.deepEqual([pin(chart,'halo').subscribers,pin(chart,'halo').usage],[null,null]);

  towns.setExamples([featured,second,first]);
  const rotated=pin(read(),'halo');
  assert.deepEqual([rotated.exampleId,rotated.type,rotated.support],[featured.id,'city',7]);
  assert.deepEqual([rotated.exampleScope,rotated.exampleBasis,rotated.subscribers,rotated.usage],
    [entrance.exampleScope,entrance.exampleBasis,0,3]);
});

test('the forecast covers unloaded terrain, fixed districts and the complete shared city catalog',()=>{
  const towns=createSharedPlates({version:1,linkPlates:[{id:'link-1',name:'West Landing',url:'https://example.org'}],
    support:{gears:0,halo:3,'link-1':4}});
  const layout=createCourtyardStream(()=>{}).layout(towns.layout);
  const map=mapOf(layout);
  const catalog=new Set(TERRAIN_OVERVIEW.map(p=>p.id));
  assert.equal(map.space.plates.filter(p=>catalog.has(p.id)).length,0);
  const now=newsroomForecast(map,{support:towns.votes});
  const displayed=new Set(now.terrain.map(p=>p.id));
  assert.ok(TERRAIN_OVERVIEW.every(p=>displayed.has(p.id)));
  assert.deepEqual(now.places.map(p=>p.id),towns.places.map(p=>p.id));
  assert.equal(pin(now,'link-1').name,'West Landing');
  assert.equal(pin(now,'link-1').support,4);
  assert.equal(pin(now,'gears').support,0);
  assert.equal(pin(now,'gears').remainingTicks,0);
  assert.equal(pin(now,'spiral').remainingTicks,null);
  assert.equal(pin(now,'museum-halo').museumGame,'halo');
  assert.equal(pin(newsroomForecast(map),'gears').support,null);
  assert.equal(newsroomForecast(map,{horizonTicks:3600}).terrain,now.terrain);
  for(const tile of now.terrain){
    assert.ok(now.bounds.minX<=tile.minX && now.bounds.maxX>=tile.maxX &&
      now.bounds.minZ<=tile.minZ && now.bounds.maxZ>=tile.maxZ);
  }
});

test('a mid-route forecast matches later city, community pin and docked footprint positions through an axis stop',()=>{
  const cities=createLocalPlates();
  cities.setExamples([{id:'halo',title:'Halo',destination:'museum-halo'},
    {id:'gears',title:'Gears of War',destination:'community/yard'}]);
  cities.vote('gears',10);
  const pieces=['left','right'].map((placement,i)=>({plateId:'community/yard',placement,serial:i,asset:'shape/box',
    x:i*100,y:0,z:0,turn:0,size:[100,12,90],community:{title:'Gears of War',ordinal:5}}));
  const layout=composeWorkshop(cities.layout,pieces,{entries:[],assets:new Map()},[],'newsroom-test');
  const map=mapOf(layout);
  cities.advance(47);
  const now=newsroomForecast(map,{support:cities.votes});
  const shortAxis=Math.abs(pin(now,'gears').target.z-pin(now,'gears').z);
  const horizon=Math.ceil(shortAxis*PLATE_SCALE*cities.snapshot().cityRoutes.gears.stepTicks)+17;
  const forecast=newsroomForecast(map,{support:cities.votes,horizonTicks:horizon});
  assert.equal(forecast.places.filter(p=>p.id==='community/yard').length,1);
  assert.ok(pin(forecast,'gears').remainingTicks>horizon);
  assert.equal(pin(forecast,'gears').projected.z,pin(forecast,'gears').target.z);
  const pieceId=layout.space.plates.find(p=>p.workshop==='community/yard').id;
  const footprint=chart=>chart.terrain.find(p=>p.id===pieceId);
  assert.notDeepEqual(pin(now,'gears').projected,pin(forecast,'gears').projected);
  assert.deepEqual(coords(pin(now,'gears')),coords(cities.places.find(p=>p.id==='gears')));
  cities.advance(47+horizon);
  const observed=newsroomForecast(map);
  for(const id of ['gears','halo','community/yard'])assert.deepEqual(pin(forecast,id).projected,coords(pin(observed,id)));
  assert.deepEqual(footprint(forecast),footprint(observed));
  assert.deepEqual(forecast.bounds,now.bounds);
  const ticksLeft=pin(observed,'gears').remainingTicks;
  const final=newsroomForecast(map,{horizonTicks:ticksLeft});
  cities.advance(47+horizon+ticksLeft-1);
  assert.equal(pin(newsroomForecast(map),'gears').remainingTicks,1);
  cities.advance(47+horizon+ticksLeft);
  const arrived=newsroomForecast(map);
  assert.equal(pin(arrived,'gears').remainingTicks,0);
  assert.equal(pin(arrived,'gears').target,null);
  assert.deepEqual(pin(final,'gears').projected,coords(pin(arrived,'gears')));
  assert.deepEqual(footprint(final),footprint(arrived));
});

test('ordinary migration preserves fractional progress through votes, a half-route reversal and reload',()=>{
  const cities=createLocalPlates();
  const get=(world,horizon=0)=>pin(newsroomForecast(mapOf(world.layout),{horizonTicks:horizon}),'halo');
  cities.vote('gears',0);
  const original=get(cities),origin=coords(original),route=cities.snapshot().cityRoutes.halo;
  const tenSeconds=10*PLATE_HZ;
  const predicted=get(cities,tenSeconds);
  const distance=Math.hypot(predicted.projected.x-origin.x,predicted.projected.z-origin.z)/unitsPerMetre;
  // Fixed 2160-pixel-high camera, 60-degree vertical FOV, city at 10 m
  // on the optical axis. Use worst-case lateral travel and the closest depth.
  const pixels=1080/Math.tan(Math.PI/6)*distance/(10-distance);
  assert.ok(distance>0 && pixels<0.2);
  for(let t=1;t<=tenSeconds;t+=7)cities.vote('gears',t);
  assert.deepEqual(cities.snapshot().cityRoutes.halo,route);
  cities.advance(tenSeconds);
  assert.deepEqual(coords(get(cities)),predicted.projected);
  const halfway=Math.floor(original.remainingTicks/2)+7;
  cities.advance(halfway);
  const before=get(cities);
  const extra=cities.votes('gears')-cities.votes('halo')+1;
  for(let i=0;i<extra;i++)cities.vote('halo',halfway);
  const reversed=get(cities);
  assert.deepEqual(coords(reversed),coords(before));
  assert.deepEqual(reversed.target,origin);
  assert.ok(reversed.remainingTicks>0 && reversed.remainingTicks<=halfway);
  const snapshot=JSON.parse(JSON.stringify(cities.snapshot()));
  assert.ok(snapshot.cityRoutes.halo.subX || snapshot.cityRoutes.halo.subZ ||
    Number.isInteger(before.x) && Number.isInteger(before.z));
  const restored=createLocalPlates(snapshot),late=createSharedPlates({...snapshot,version:42});
  for(const t of [halfway,halfway+15,halfway+16,halfway+reversed.remainingTicks]){
    cities.advance(t);restored.advance(t);late.advance(t);
    assert.deepEqual(get(restored,17),get(cities,17));
    assert.deepEqual(get(late,17),get(cities,17));
    assert.deepEqual(restored.layout.space.plates.find(p=>p.id==='halo'),cities.layout.space.plates.find(p=>p.id==='halo'));
  }
  assert.deepEqual(coords(get(cities)),origin);
});

test('unmarked saved and shared city routes keep the old pace until assigned a new destination',()=>{
  const data={version:7,support:{halo:3,gears:4},linkPlates:[],cityTick:200,
    cityRoutes:{halo:{x:-12*unitsPerMetre,z:20*unitsPerMetre,tick:100}}};
  for(const cities of [createLocalPlates(data),createSharedPlates(data)]){
    const city=()=>pin(newsroomForecast(mapOf(cities.layout),{horizonTicks:3}),'halo');
    const before=city();
    assert.equal(before.remainingTicks,26*unitsPerMetre-100);
    cities.vote('gears',203);
    assert.deepEqual(coords(city()),before.projected);
    assert.deepEqual(cities.snapshot().cityRoutes.halo,data.cityRoutes.halo);
    cities.vote('halo',203);cities.vote('halo',203);cities.vote('halo',203);
    assert.ok(cities.snapshot().cityRoutes.halo.stepTicks>0);
    assert.deepEqual(coords(city()),before.projected);
  }
});

test('current museum routes and later support changes supersede earlier destinations',()=>{
  const cities=createLocalPlates(),museum=cities.places.find(p=>p.id==='native-dock-crosswell');
  const target=cities.pushMuseum(museum.id,1,0,museum,0);
  const earlier=newsroomForecast(mapOf(cities.layout),{horizonTicks:10_000});
  const exhibit=pin(earlier,museum.id);
  assert.deepEqual(exhibit.projected,target);
  assert.equal(exhibit.remainingTicks,target.x-museum.x);
  cities.advance(13);
  const f=newsroomForecast(mapOf(cities.layout),{horizonTicks:3});
  cities.advance(16);
  assert.deepEqual(pin(f,museum.id).projected,coords(cities.places.find(p=>p.id===museum.id)));
  cities.vote('gears',16);
  cities.advance(19);
  const outbound=pin(newsroomForecast(mapOf(cities.layout),{horizonTicks:10_000}),'gears');
  cities.vote('halo',19);
  const inbound=pin(newsroomForecast(mapOf(cities.layout),{horizonTicks:10_000}),'gears');
  assert.deepEqual(coords(inbound),coords(outbound));
  assert.notDeepEqual(inbound.target,outbound.target);
  assert.deepEqual(inbound.projected,coords(WORLD_PLACES.find(p=>p.id==='gears')));
});

test('a player forecast survives capture and restore and measures only advancing simulation ticks',t=>{
  const game=createPlateGame(null);
  const world=createWorldPlay(game,()=>null,()=>{});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const chart=horizonTicks=>newsroomForecast(game.getState().map,{places:world.places,support:world.placeSupport,horizonTicks});
  world.supportPlace('gears');
  game.step(53);
  const start=pin(chart(120),'gears'),scene=world.capture();
  game.setPaused(true);
  game.step(120);
  assert.deepEqual(start,pin(chart(120),'gears'));
  game.setPaused(false);
  game.step(120);
  assert.deepEqual(coords(pin(chart(0),'gears')),start.projected);
  assert.ok(world.restore(scene));
  assert.deepEqual(pin(chart(120),'gears'),start);
});

test('the published handle is retained on the chart and same-array furniture moves replace old bounds',()=>{
  const library={entries:[],assets:new Map()};
  const editor=createWorkshop({library,storage:{getItem:()=>null,setItem(){}}});
  const position={x:0,y:0,z:0,turn:0};
  const document={schema:1,id:'dock',name:'Local title',
    items:[{id:'floor',name:'Gallery',parts:[{...position,asset:'shape/box',size:[110,10,80]}]}],
    placements:[{id:'entry',item:'floor',...position}]};
  const load=handle=>{
    editor.replaceRemote({plates:[{id:'dock',community:{handle,title:'Gears of War',ordinal:3,document}}]});
    return mapOf(composeWorkshop(null,editor.projected(),library,[],handle));
  };
  const original=pin(newsroomForecast(load('Old Hall')),'community/dock');
  const map=load('North Gallery');
  const box=(id,x)=>({id,minX:x,maxX:x+100,minZ:20,maxZ:100,floor:430});
  map.space.housingPlates=[box('furniture',map.space.width+10)];
  const now=newsroomForecast(map),renamed=pin(now,'community/dock');
  assert.equal(original.name,'Old Hall');
  assert.equal(renamed.name,'North Gallery');
  assert.equal(renamed.gameTitle,'Gears of War');
  assert.deepEqual(coords(renamed),coords(original));
  map.space.housingPlates[0]=box('furniture',now.bounds.maxX+10);
  const later=newsroomForecast(map);
  assert.equal(later.bounds.maxX,map.space.housingPlates[0].maxX);
  assert.equal(later.terrain.find(p=>p.id==='furniture').minX,map.space.housingPlates[0].minX);
});
