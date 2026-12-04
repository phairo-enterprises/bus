import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createNewsroomReaders} from '../plate/newsroom-readers.js';
import {createSharedNewsReaders} from '../plate/shared-news-readers.js';
import {WORLD_PLACES} from '../plate/world-landmarks.js';
import {createNewsroomControls} from '../plate/newsroom-controls.js';
import {NEWSROOM_TABLE} from '../plate/starting-district.js';
import {createPlateFields,PLATE_UNITS_PER_METRE as unit} from '../plate/plate-fields.js';

const seed=318,feed=WORLD_PLACES.filter(p=>p.id==='halo');
const wire=(sim,tick)=>({version:1,seed,tick,newsTick:tick,newsReaders:sim.readers(true)});
function stepped(tick){
  const sim=createNewsroomReaders({seed});
  for(let t=0;t<=tick;t+=1)sim.advance(t,feed);
  return sim;
}
function equivalent(rendered,host){
  assert.deepEqual(rendered.map(r=>r.position),host.readers().map(r=>r.position));
}
test('one shared receipt follows the identical turns as the host and reaches a phase boundary without scoring',()=>{
  const host=stepped(700),play=createSharedNewsReaders(),receipt=wire(host,700);
  play.receive(receipt,0);
  let turns=0,previousDelta=null,previous=host.readers()[0].position;
  for(let elapsed=1;elapsed<=550;elapsed++){
    host.advance(700+elapsed,feed);
    const pose=play.view((elapsed+.01)*1000/120,true);equivalent(pose,host);
    const p=pose[0].position,delta=[Math.sign(p.x-previous.x),Math.sign(p.z-previous.z)].join();
    if(previousDelta&&delta!==previousDelta)turns++;
    previous=p;previousDelta=delta;
    assert.equal(play.view((elapsed+.011)*1000/120,true),pose);
  }
  assert.ok(turns>=2);
  let landed,prior;
  for(let t=1251;t<=4000;t++){
    prior=wire(host,t-1);host.advance(t,feed);
    landed=host.readers().find(r=>r.phase==='arrived');
    if(landed)break;
  }
  play.receive(prior,5000);
  const stopped=play.view(120000,true).find(r=>r.readerId===landed.readerId);
  assert.deepEqual(stopped.position,landed.position);
  assert.equal(stopped.phase,'visiting');assert.equal(stopped.arrivalTick,null);
  play.receive(wire(host,landed.arrivalTick),120000);
  assert.equal(play.view(120000,true).find(r=>r.readerId===landed.readerId).phase,'arrived');
});

test('held views freeze, stale receipts cannot rewind, newer confirmed frames resume and positional hosts remain compatible',()=>{
  const host=stepped(700),play=createSharedNewsReaders(),first=wire(host,700);
  play.receive(first,1000);const walking=play.view(1150,true);
  assert.notDeepEqual(walking[0].position,first.newsReaders[0].position);
  assert.equal(play.view(1200,false),walking);assert.equal(play.view(8000,false),walking);
  play.receive(first,8500);
  assert.equal(play.view(9000,true),walking);
  host.advance(730,feed);const second=wire(host,730);play.receive(second,9010);
  const resumed=play.view(9010,true);equivalent(resumed,host);
  play.receive(first,9050);host.advance(742,feed);equivalent(play.view(9110,true),host);
  const old={version:1,seed,tick:800,newsReaders:host.readers()};
  play.receive(old,10000);assert.deepEqual(play.view(20000,true),old.newsReaders);
  play.clear();assert.deepEqual(play.view(20001,true),[]);
});

test('a delayed fresh heartbeat preserves already displayed motion and a same-tick publication can recall a reader',()=>{
  const host=stepped(700),play=createSharedNewsReaders();play.receive(wire(host,700),0);
  const advanced=play.view(500,true);host.advance(730,feed);play.receive(wire(host,730),500);
  assert.deepEqual(play.view(500,true),advanced);
  host.advance(730,[]);
  const recall=wire(host,730);play.receive(recall,505);
  assert.ok(play.view(505,true).every(row=>row.phase==='returning'));
});

test('shared chart markers move between forecast refreshes using the same sampled poses as the population',()=>{
  class Element extends EventTarget {children=[];append(...els){this.children.push(...els);}replaceChildren(...els){this.children=els;}}
  const host=stepped(700),play=createSharedNewsReaders(),receipt=wire(host,700);
  play.receive(receipt,0);let time=0;
  const map={worldLayout:{places:feed},space:{plates:[]}};
  const state={map,mapId:'backup-strats',actor:NEWSROOM_TABLE};
  const desk=createNewsroomControls({doc:{createElement:()=>new Element()},readFeed:()=>'shared',readReaders:()=>play.view(time,true)});
  desk.open(state,time);const before=desk.view(state,time);
  time=100;
  const after=desk.view(state,time);
  assert.equal(after.terrain,before.terrain);assert.equal(after.places,before.places);
  assert.equal(after.readers,play.view(time,true));assert.notDeepEqual(after.readers[0].position,before.readers[0].position);
});

test('near and donut reader bodies provide the same intermediate position to the minimap solids',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const scene=new T.Scene(),stage=new T.Group(),mesh=new T.Mesh(new T.SphereGeometry(16,8,6),new T.MeshBasicMaterial());
  scene.add(stage);stage.add(mesh);const camera=new T.PerspectiveCamera(60,1,1,4000);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const play=createSharedNewsReaders(),host=stepped(700);
  const received=wire(host,700);play.receive(received,0);
  try{
    stage.remove(mesh);fields.indexStage('resident');stage.add(mesh);fields.trackObject(mesh);fields.setRadii(16,29);
    for(const [time,metres] of [[0,8],[100,8],[200,22],[300,22]]){
      const pose=play.view(time,true)[0].position;
      const actor={x:pose.x,y:pose.y,z:pose.z-metres*unit,lookX:0,lookZ:1024,facing:1};
      mesh.position.set(pose.x,-pose.y,pose.z);mesh.updateMatrixWorld(true);
      camera.position.set(actor.x,-actor.y,actor.z);camera.lookAt(mesh.position);camera.updateMatrixWorld(true);
      fields.update(actor,time,camera);
      const [mapped]=fields.mapSolids();
      assert.ok(mapped,JSON.stringify({metres,time,fields:fields.inspect()}));assert.equal(mapped.x,pose.x/unit);assert.equal(mapped.z,pose.z/unit);
      assert.ok(time===0||mapped.x!==received.newsReaders[0].position.x/unit);
    }
  }finally{fields.dispose();mesh.geometry.dispose();mesh.material.dispose();}
});
