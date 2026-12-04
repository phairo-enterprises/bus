import test from 'node:test';
import assert from 'node:assert/strict';
import {atNewsroomTable,createNewsroomControls,newsroomId,newsroomInspection} from '../plate/newsroom-controls.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {NEWSROOM_TABLE,startingDistrictFloors} from '../plate/starting-district.js';
import {newsroomProjection} from '../plate/newsroom-table.js';
import {newsroomPlaceAt,newsroomPointAt} from '../plate/newsroom-table.js';
import {bindPanelBackdrop} from '../plate/panel-backdrop.js';
import {platesInBounds,plateFloorAt,solidsInBounds} from '../plate/tectonic-plates.js';
import {createCityTectonics,attachCityForecast} from '../plate/city-tectonics.js';
import {PLATE_HZ} from '../plate/plate-movement.js';

class Element extends EventTarget {
  children=[];
  textContent='';
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  choose(value){this.value=value;this.dispatchEvent(new Event('change'));}
}

test('an open newsroom selection follows its game when the Gauge exchanges its berth',()=>{
  const slots=[{id:'west',x:10},{id:'east',x:40}];
  const games=['Ridgeline','Night Circuit'];
  const assign=order=>slots.map((s,i)=>({...s,z:0,y:0,type:'city',name:order[i],exampleId:order[i]}));
  const map={worldLayout:{places:assign(games)},space:{plates:[]}};
  const state={map,mapId:'backup-strats',actor:{...NEWSROOM_TABLE}};
  const desk=createNewsroomControls({readFeed:()=>'local',doc:{createElement:()=>new Element()}});
  const selector=desk.open(state,0).children[1].children[1];
  selector.choose('east');
  map.worldLayout.places=assign([...games].reverse());
  desk.view(state,300);
  assert.equal(desk.selected,'west');
  assert.equal(selector.value,'west');
  selector.choose('east');
  assert.equal(desk.selected,'east');
});

test('the table measures an off-center attached span and picks up attachment edits on the same map',()=>{
  const b={minX:-29,maxX:261,minZ:-58,maxZ:29};
  const city={id:'test',type:'city',name:'Attached workshop',x:0,y:0,z:0,
    cityTectonics:{halfWidth:8,halfDepth:8,bounds:b,visits:0,damage:0}};
  const map={space:{plates:[]},worldLayout:{places:[city]}};
  const state={map,mapId:'backup-strats',actor:{...NEWSROOM_TABLE}};
  const desk=createNewsroomControls({readFeed:()=>'local',doc:{createElement:()=>new Element()}});
  const facts=desk.open(state,0).children[4];
  const original=desk.view(state,1);
  assert.match(facts.textContent,/Plate span 10\.0 .*3\.0 m/);
  b.maxX=551;
  const edited=desk.view(state,251);
  assert.match(facts.textContent,/Plate span 20\.0 .*3\.0 m/);
  assert.equal(original.places[0].cityTectonics.bounds.maxX,261);
  assert.equal(edited.places[0].cityTectonics.bounds.maxX,551);
  assert.equal(edited.terrain.length,0);
});

test('the same open table shows growth after arrival and forecasts contact damage without applying it',()=>{
  const model=createCityTectonics();
  const cities=[{id:'ridge',plateId:'west',x:0,z:0,genreId:'platform',genreAnchor:{x:150,z:0}},
    {id:'glade',plateId:'east',x:24,z:0,genreId:null,genreAnchor:null}];
  model.sync(cities.map(c=>({...c,halfWidth:8,halfDepth:10,subscribers:null,usage:null})),0);
  const places=cities.map(c=>({id:c.plateId,exampleId:c.id,type:'city',name:c.id,x:c.x,y:0,z:c.z,
    cityProfile:{genres:c.genreId?[{id:c.genreId,label:'Platformers'}]:[]}}));
  function receive(tick){
    const values=model.sample(tick);
    for(const p of places){
      p.cityTectonics=values.get(p.exampleId);
      p.x=p.cityTectonics.x;p.z=p.cityTectonics.z;
      attachCityForecast(p,model,tick);
    }
  }
  receive(0);
  const map={worldLayout:{places},space:{plates:[]}};
  const state={map,mapId:'backup-strats',actor:{...NEWSROOM_TABLE}};
  const desk=createNewsroomControls({readPlaces:()=>places,readFeed:()=>'local',doc:{createElement:()=>new Element()}});
  const [time,city,,summary,facts]=desk.open(state,0).children;
  assert.match(facts.textContent,/Genre Platformers.*Plate span 0\.6 .*0\.7 m.*0 completed newsroom visits/);
  assert.ok(model.arrive({readerId:'r2',compilationId:'ridge',plateId:'west',readTick:2,arrivalTick:3}));
  receive(3);desk.view(state,250);
  assert.match(facts.textContent,/Plate span 0\.8 .*1\.0 m.*1 completed newsroom visit/);
  city.children[1].choose('east');
  time.children[1].choose(String(86400*PLATE_HZ));
  const sample=desk.view(state,251).places.find(p=>p.id==='east');
  assert.ok(sample.projected.x>sample.x);
  assert.match(facts.textContent,/Damaging contacts 0.*Projected contacts 1 at \+1 day/);
  assert.equal(model.sample(3).get('glade').damage,0);
  receive(3+86400*PLATE_HZ);time.children[1].choose('0');
  const current=desk.view(state,502).places.find(p=>p.id==='east');
  assert.equal(current.x,sample.projected.x);
  assert.match(facts.textContent,/Damaging contacts 1/);
  assert.doesNotMatch(facts.textContent,/Projected contacts/);
  assert.ok(model.steer('glade',{x:-16,z:0},3+86400*PLATE_HZ));
  receive(3+86400*PLATE_HZ);desk.view(state,753);
  assert.match(summary.textContent,/uncertain arrival time/);
});

test('the news desk updates reader choices and arrivals while the selected plate and terrain stay fixed',()=>{
  const tile={id:'yard',minX:1,maxX:10,minZ:1,maxZ:10,floor:0};
  const city={id:'west',exampleId:'new-game',type:'city',name:'New game',x:7,z:8,y:0};
  const state={actor:{...NEWSROOM_TABLE},mapId:'backup-strats',map:{
    space:{plates:[tile]},worldLayout:{places:[city]}
  }};
  const resident={readerId:'news-1',phase:'reading',position:{x:NEWSROOM_TABLE.x,y:0,z:NEWSROOM_TABLE.z}};
  let feed='local';
  const desk=createNewsroomControls({readPlaces:()=>[city],readFeed:()=>feed,
    readReaders:()=>[resident],doc:{createElement:()=>new Element()}});
  const controls=desk.open(state,0),first=desk.view(state,1);
  const activity=controls.children[5],picker=controls.children[1].children[1];
  assert.match(activity.textContent,/1 resident reading at the news desk/);
  Object.assign(resident,{phase:'visiting',compilationId:'new-game',plateId:'west',title:'New game',readTick:5});
  resident.position.x-=1;
  const travelling=desk.view(state,251);
  assert.match(activity.textContent,/1 resident travelling to New game/);
  assert.equal(first.readers[0].phase,'reading');
  assert.notEqual(first.readers[0].position.x,travelling.readers[0].position.x);
  assert.equal(travelling.terrain,first.terrain);
  assert.equal(desk.selected,'west');assert.equal(picker.value,'west');
  Object.assign(resident,{phase:'arrived',arrivalTick:14});
  const arrived=desk.view(state,502);
  assert.equal(arrived.readers[0].arrivalTick,14);
  assert.match(activity.textContent,/resident at New game/);
  assert.equal(desk.view(state,753),arrived);
  feed='held';const disconnected=desk.view(state,1004);
  assert.equal(activity.hidden,true);
  assert.deepEqual(disconnected.readers,[]);
});

test('modal backdrop routes deliberate map taps, preserving controls, gestures and opening clicks',()=>{
  const panel=new Element(),hits=[];
  panel.getBoundingClientRect=()=>({left:70,right:100,top:0,bottom:100});
  bindPanelBackdrop(panel,(x,y)=>hits.push([x,y]));
  const emit=(type,x,y,extra={})=>panel.dispatchEvent(Object.assign(new Event(type),{clientX:x,clientY:y,button:0,...extra}));
  emit('click',10,20); // Mobile compatibility click after Use or an overview tap.
  emit('pointerdown',80,20);emit('click',80,20);
  emit('pointerdown',10,20);emit('pointermove',60,20);emit('click',10,20);
  emit('pointerdown',10,20);emit('pointerdown',12,22,{isPrimary:false});emit('click',10,20);
  emit('pointerdown',10,20);emit('pointercancel',10,20);emit('click',10,20);
  emit('pointerdown',10,20);emit('click',11,20);
  assert.deepEqual(hits,[[11,20]]);
});

test('a plotted pin, a terrain coordinate and the keyboard selector share one inspection without moving the actor',()=>{
  const table=NEWSROOM_TABLE,actor={x:table.x,z:table.z,y:table.y};
  const pin=(id,x,exampleId)=>({id,name:exampleId,type:'city',x,z:x,y:0,exampleId,
    exampleBasis:'Selected from Timely evidence.',exampleRow:{subscribers:3,usage:9}});
  const map={space:{minX:0,width:2000,minZ:0,maxZ:2000,plates:[]},
    worldLayout:{places:[pin('west',400,'North'),pin('east',1400,'South')]}};
  const state={actor,map,mapId:'backup-strats'};
  const desk=createNewsroomControls({readFeed:()=>'local',readSupport:()=>7,doc:{createElement:()=>new Element()}});
  const controls=desk.open(state,0);
  const [,field,details,status,,,,evidence]=controls.children,picker=field.children[1];
  const sample=desk.view(state,0);
  function locate(predicate){
    for(let y=.04;y<1;y+=.008)for(let x=.02;x<.98;x+=.008)if(predicate(x,y))return {u:x,v:y};
    assert.fail('Expected a selectable map position.');
  }
  desk.inspectAt(locate((u,v)=>newsroomPlaceAt(sample,desk.selected,u,v)==='east'));
  assert.equal(desk.selected,'east');assert.equal(picker.value,'east');
  assert.match(details.textContent,/Support 7 for this berth/);
  assert.match(evidence.children[1].textContent,/Distinct subscribers.*3.*Entries.*9/);
  assert.match(evidence.children[2].textContent,/Timely evidence/);
  map.worldLayout.places=[pin('west',400,'South'),pin('east',1400,'North')];
  desk.view(state,400);
  assert.equal(desk.selected,'west','the selected game follows a berth change');
  map.worldLayout.places=[pin('east',1400,'North')];
  const latest=desk.view(state,800);
  assert.equal(desk.selected,'east');assert.match(status.textContent,/South has left/);
  const hit=locate((u,v)=>!newsroomPlaceAt(latest,desk.selected,u,v) && newsroomPointAt(latest,desk.selected,u,v));
  desk.inspectAt(hit);
  assert.equal(desk.selected,null);assert.ok(desk.point);assert.equal(picker.value,'');
  assert.match(details.textContent,/Map coordinate/);assert.equal(evidence.hidden,true);
  picker.choose('east');assert.equal(desk.selected,'east');assert.equal(desk.point,null);
  desk.close();desk.inspectAt(hit);assert.equal(desk.point,null);assert.equal(desk.selected,null);
  assert.deepEqual(actor,{x:table.x,z:table.z,y:table.y});
});

test('all four projected chart corners clear the desk controls at phone, desktop, ultrawide and 4K sizes',()=>{
  const table=NEWSROOM_TABLE,p=newsroomProjection,floor=startingDistrictFloors.find(p=>p.id==='newsroom-floor');
  for(const [w,h] of [[390,844],[620,430],[720,375],[721,375],[1280,720],[3440,1440],[3840,2160]]){
    const {actor:a,newsroomScale:scale}=newsroomInspection({actor:{}},w,h);
    assert(a.z>=floor.minZ && a.z<=floor.maxZ,'inspection lens stays on the newsroom floor');
    const yaw=Math.atan2(a.lookX,-a.lookZ),pitch=a.lookPitch;
    const slope=Math.tan((w/h<.85?58:46)*Math.PI/360);
    for(const u of [-.5,.5])for(const v of [-.5,.5]){
      const x=table.x+u*p.width*scale-a.x;
      const y=-table.y+p.centerHeight+v*p.height*scale*Math.cos(p.tilt)+a.y-16;
      const z=table.z+p.zOffset+v*p.height*scale*Math.sin(p.tilt)-a.z;
      const flat=x*Math.sin(yaw)-z*Math.cos(yaw),depth=flat*Math.cos(pitch)+y*Math.sin(pitch);
      const right=x*Math.cos(yaw)+z*Math.sin(yaw),up=y*Math.cos(pitch)-flat*Math.sin(pitch);
      const px=w/2+h*right/(2*slope*depth),py=h/2-h*up/(2*slope*depth);
      assert(px>0 && py>0 && px<w && py<h);
      if(w<=720)assert(py<h*.62);
      else assert(px<w-Math.max(208,Math.min(w*.25,320))-10);
    }
  }
});

test('travel and inspection use the current city route without advancing or replacing the player',t=>{
  const game=createPlateGame(null),world=createWorldPlay(game,()=>null,()=>{});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  let feed='local';
  const desk=createNewsroomControls({readPlaces:()=>world.places,readSupport:world.placeSupport,
    readFeed:()=>feed,doc:{createElement:()=>new Element()}});
  assert.equal(desk.open(game.getState(),0),null);
  assert.equal(desk.view(game.getState(),0),null);
  assert(world.go({id:newsroomId}));
  const arrival=game.getState().actor;
  assert.equal(arrival.lookZ,-1024);
  assert.equal(atNewsroomTable(game.getState()),true);
  const collapsed=desk.view(game.getState(),1);
  assert.equal(desk.expanded,false);
  assert.equal(desk.view(game.getState(),501),collapsed);
  world.supportPlace('gears');world.supportPlace('gears');
  const controls=desk.open(game.getState(),502);
  assert.ok(controls);
  const [horizon,places,detail,status]=controls.children;
  const picker=places.children[1],slider=horizon.children[1];
  assert.deepEqual(slider.children.slice(-3).map(o=>o.textContent),['+1 hour','+1 day','+7 days']);
  assert.match(status.textContent,/moving/);
  picker.choose('gears');slider.choose('120');
  const route=desk.view(game.getState(),503).places.find(p=>p.id==='gears');
  assert.equal(desk.selected,'gears');
  assert.equal(route.support,4);
  assert.notDeepEqual(route.projected,{x:route.x,z:route.z});
  assert.match(detail.textContent,/Projected at .*Target at .*Support 4/);
  feed='held';desk.view(game.getState(),804);
  assert.equal(slider.disabled,true);
  assert.match(status.textContent,/Last shared layout/);
  assert.doesNotMatch(detail.textContent,/Support|Projected|Target/);
  feed='shared';desk.view(game.getState(),1104);
  assert.equal(slider.disabled,false);
  assert.match(detail.textContent,/Projected/);
  for(const [width,height] of [[1280,720],[390,844]]){
    const state=game.getState(),inspection=newsroomInspection(state,width,height);
    assert.notEqual(inspection.actor,state.actor);
    assert.equal(inspection.actor.x,NEWSROOM_TABLE.x);
    assert(inspection.actor.z>NEWSROOM_TABLE.z);
    assert(inspection.actor.lookZ<0);
    assert.equal(state.map,inspection.map);
    // A previous lens behind the east climb could project all four corners
    // onto the screen while the ramp painted over the lower half of the map.
    const p=newsroomProjection,scale=inspection.newsroomScale,table=NEWSROOM_TABLE;
    const x0=table.x-p.width*scale/2,x1=table.x+p.width*scale/2;
    const z0=table.z+p.zOffset-p.height*scale*Math.abs(Math.sin(p.tilt))/2,z1=inspection.actor.z;
    const lowest=table.y-p.centerHeight+p.height*scale*Math.cos(p.tilt)/2;
    for(const slab of platesInBounds(state.map,x0,x1,z0,z1)){
      const upper=Math.min(...[x0,x1].flatMap(x=>[z0,z1].map(z=>plateFloorAt(slab,x,z))));
      assert(upper>lowest,slab.id+' enters the forecast viewing corridor');
    }
    for(const solid of solidsInBounds(state.map,x0,x1,z0,z1)){
      assert(solid.top>lowest,'solid enters the forecast viewing corridor');
    }
  }
  desk.close();
  assert.equal(desk.selected,null);
  assert.equal(desk.view(game.getState(),1105).horizonTicks,0);
  assert.deepEqual(game.getState().actor,arrival);
  assert.equal(atNewsroomTable({...game.getState(),map:{waitRoom:{id:'subchat'}}}),false);
});
