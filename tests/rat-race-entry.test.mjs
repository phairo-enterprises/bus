import test from 'node:test';
import assert from 'node:assert/strict';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {demoSave,entryDemoSave} from '../plate/demo-save.js';
import {createDemoTraffic} from '../plate/demo-traffic.js';
import {createRaceDemo} from '../plate/rat-race-demo.js';
import {createTouchDemo} from '../plate/touch-demo.js';
import {loadStart} from '../plate/rat-race-start.js';

const map=sharedJungleWorld(createCourtyardMap(null,true)),field=await loadStart(map);
const state={map,mapId:map.id,mode:'play'};
function fixture(t){
  const node=()=>({style:{},dataset:{},clientWidth:720,clientHeight:480,
    addEventListener(){},append(...xs){for(const x of xs)x.parentNode=this;},
    replaceChildren(){},querySelector:()=>null,setAttribute(){},remove(){this.parentNode=null;},
    getContext:()=>null,getBoundingClientRect(){return {left:0,top:0,width:720,height:480};}});
  const globals={window:{addEventListener(){}},document:{createElement:node,addEventListener(){}},Image:class{getAttribute(){return null;}},
    ObservationMap:{layers:[{normal:1,hologram:.74}],clearBackdrop(){},hide(){}},devicePixelRatio:1};
  for(const [k,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,value});
    t.after(()=>{if(old)Object.defineProperty(globalThis,k,old);else delete globalThis[k];});
  }
  const data=new Map([['other','untouched']]);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const slot=()=>entryDemoSave('current',storage);
  const start=()=>{
    const root=node();root.demoSlot=slot();
    let frame,exits=0;
    const demo=createTouchDemo({root,canvas:node(),renderer:{draw:s=>{frame=s;},opticalBasis:()=>null,setCinematic(){},resetView(){}},
      local:()=>state,deck:{refresh(){}},leave(){exits++;},canPlay:()=>true,observationMap:node(),paintObservationPanes(){},
      palette:{},reducedMotion:{matches:true},createRace:(map,s)=>createRaceDemo(map,s,{field})});
    demo.start();
    const key=id=>demo.context().demo.keys.find(k=>k.id==='demo.'+id);
    return {root,demo,draw(time){demo.repaint();demo.draw(time);return frame;},
      press:id=>key(id).run(),key,get exits(){return exits;}};
  };
  return {slot,start,data,storage};
}

test('the normal entry mounts Speed Lobby, pauses with I, resumes the same driver and clears only the Demo on O',t=>{
  const {slot,start,data}=fixture(t);
  const first=start();
  assert.equal(first.draw(0).raceDisplay.phase,'lobby');
  assert.equal(first.root.dataset.raceCue,'Speed Lobby');
  for(let i=1;i<20;i++)first.draw(i*100);
  const countdown=first.draw(2000);
  assert.equal(first.root.dataset.raceCue,'3');
  assert.equal(first.key('pause').code,'KeyI');
  first.press('pause');
  assert.equal(first.key('pause').label,'Resume');
  assert.equal(first.draw(6000).tick,countdown.tick);
  assert.equal(slot().read().race.clock,countdown.tick);
  const next=start();
  assert.equal(next.key('pause').label,'Resume');
  assert.equal(next.draw(500).tick,countdown.tick);
  assert.deepEqual(next.draw(800).actor,countdown.actor);
  next.press('pause');next.draw(900);
  assert.equal(next.draw(1000).tick,countdown.tick+12);
  next.press('camera');next.press('lens-auto');
  assert.equal(next.draw(1100).raceDisplay.phase,'countdown');
  assert.equal(next.key('exit').code,'KeyO');
  next.press('exit');
  assert.equal(next.exits,1);
  assert.equal(next.demo.active,false);
  assert.equal(next.root.dataset.racePhase,undefined);
  assert.deepEqual([...data],[['other','untouched']]);
  assert.equal(state.mode,'play');
});

test('an unattended #291 walk at the front of the T enters the heat, leaves the line and uses a real item',t=>{
  const {start,slot,storage}=fixture(t);
  const old=createDemoTraffic(map,1234);
  // First Vortex tick after the public Ramp run. No player order.
  for(let n=2953;n>0;n-=120)old.tick(Math.min(120,n));
  const source=old.frame(state);
  assert.equal(source.actor.id,'demo-cedar');
  assert.equal(source.actor.z,-4771);
  assert.equal(old.status().activity,'Vortex');
  assert.equal(source.ratRaceActive,false);
  const origin=old.snapshot();
  assert.ok(demoSave('cee3aff156e6',storage).write({traffic:origin}));
  const demo=start(),first=demo.draw(0),seen=new Set();
  assert.equal(first.raceDisplay?.phase,'lobby');
  assert.equal(first.actor.ordinal,7);
  assert.equal(first.peers.length,99);
  const course=first.map.sharedJungle;
  const line=course.lineup.start[2];
  let item=false,priorZ=first.actor.z,crossed=false;
  for(let i=1;i<=188;i++){
    const f=demo.draw(i*100);
    seen.add(demo.root.dataset.raceCue);
    assert.equal(f.ratRaceActive,true);
    assert.equal(f.actor.id,first.actor.id);
    assert.equal(f.map,first.map);
    if(priorZ<line&&f.actor.z>=line)crossed=true;
    priorZ=f.actor.z;
    if(f.raceDisplay.items.some(x=>x.number===7&&x.hits.length))item=true;
    if(item&&crossed&&f.tick>=1200)break;
  }
  assert.deepEqual([...seen].filter(Boolean),['Speed Lobby','3','2','1','GO']);
  assert.equal(crossed,true);
  assert.equal(item,true);
  const current=slot().read();
  assert.equal(current.traffic.clock,origin.clock);
  assert.equal(current.traffic.selected,origin.selected);
  assert.equal(current.race.level,course.raceRecordId);
  assert.equal(current.race.phase,'running');
  demo.press('exit');
});

test('paused older commands reopen at their saved tick and an idle older Demo starts the lobby',t=>{
  const {start,slot,storage}=fixture(t);
  const old=createDemoTraffic(map,91);
  old.tick(29);old.pause(true);
  assert.ok(demoSave('cee3aff156e6',storage).write({traffic:old.snapshot()}));
  const tour=start();
  assert.equal(tour.key('pause').label,'Resume');
  assert.equal(tour.draw(0).tick,29);
  assert.equal(tour.root.dataset.racePhase,undefined);
  tour.press('pause');tour.draw(100);
  assert.equal(tour.draw(109).tick,30);
  tour.press('exit');
  old.pause(false);
  assert.ok(demoSave('cee3aff156e6',storage).write({traffic:old.snapshot()}));
  const idle=start();
  assert.equal(idle.draw(0).raceDisplay.phase,'lobby');
  idle.press('bots');assert.equal(idle.draw(100).raceDisplay,undefined);
  assert.equal(slot().read().race,false);
  assert.equal(start().draw(0).raceDisplay,undefined);
});
