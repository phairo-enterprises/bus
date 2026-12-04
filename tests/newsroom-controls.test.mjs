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

class Element extends EventTarget {
  children=[];
  textContent='';
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  choose(value){this.value=value;this.dispatchEvent(new Event('change'));}
}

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
  const [,field,details,status,,evidence]=controls.children,picker=field.children[1];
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
