import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const world=source.indexOf('const worldView='), camera=source.indexOf('const openingCamera=',world);
const begin=source.indexOf('const film='), end=source.indexOf('const dockChanged=',begin);
assert.ok(world>0 && camera>world && begin>camera);
assert.ok(begin>0 && end>begin);
const draw=runInNewContext(`({renderer,root,panel,commandsBlocked,lessonOpen,scoped,program,hollow,
    openingCamera,state,newsroom,extraViewVisible,ObservationMap,observationMap})=>{
  const regularCourt=!program && state.mapId==='backup-strats' && state.mode==='play';
  const obscured=panel.open || commandsBlocked;
  const local=state,game={ratLens:null},world={recorder:{}};
  ${source.slice(world,camera)}
  let lastPinSample=100,loadoutRepaint=false;
  ${source.slice(begin,end)}
  return {film,showMap,layout,loadoutRepaint,lastPinSample,hologram,normal};
}`);

function fixture(){
  const c={root:{dataset:{}},panel:{open:false},commandsBlocked:true,lessonOpen:false,scoped:false,
    program:false,hollow:{visible:false},openingCamera:false,state:{mode:'play',mapId:'backup-strats',actor:{}},newsroom:{expanded:false},
    observationMap:{parentElement:{hasAttribute:()=>false}},
    extraViewVisible:true,renderer:{viewState:()=>({view:'director'})},
    ObservationMap:{mode:'second',size:'small',layers:[{normal:1,hologram:.74}],layer:{normal:1,hologram:.32}}};
  return c;
}

test('the keyboard leaves the configured director projection and its chosen layer intact',()=>{
  const c=fixture();
  for(const visible of [true,false,true]){
    c.commandsBlocked=visible;
    const r=draw(c);
    assert.equal(r.film,true);
    assert.equal(r.showMap,true);
    assert.equal(r.hologram,.32);
    assert.equal(r.normal,1);
    assert.equal(c.root.dataset.cinematicProjection,'true');
    assert.equal(c.root.dataset.viewLayout,'projection');
    assert.equal(c.root.dataset.dockOff,'false');
  }
  c.ObservationMap.size='off';
  c.extraViewVisible=false;
  c.renderer.viewState=()=>({view:'follow',zoom:1,sightline:'elevated',cameraHeight:0});
  const start=draw(c);
  assert.equal(start.showMap,false);
  assert.equal(start.lastPinSample,null);
  assert.equal(start.loadoutRepaint,true);
  assert.equal(c.root.dataset.cinematicProjection,'false');
  c.commandsBlocked=false;
  assert.equal(draw(c).showMap,false);
  assert.equal(c.root.dataset.dockInside,undefined);
  c.ObservationMap.size='small';c.extraViewVisible=true;
  assert.equal(draw(c).layout,'second');
  assert.equal(c.root.dataset.dockInside,'true');
  c.commandsBlocked=true;
  assert.equal(draw(c).showMap,false);
});

test('stale Demo state cannot force a projection or turn an explicitly hidden dock back on',()=>{
  for(const blocked of [true,false]){
    const c=fixture();c.commandsBlocked=blocked;
    assert.equal(draw(c).film,true);
    c.openingCamera=true;
    c.state.mode='demo';
    const stale=draw(c);
    assert.equal(stale.film,false);assert.equal(stale.showMap,false);
    assert.equal(stale.lastPinSample,null);assert.equal(stale.loadoutRepaint,true);
    assert.equal(c.root.dataset.cinematicProjection,'false');
    c.state.mode='play';
    for(const [size,visible] of [['off',true],['small',false],['off',false]]){
      c.ObservationMap.size=size;c.extraViewVisible=visible;
      const off=draw(c);
      assert.equal(off.film,false);assert.equal(off.showMap,false);
      assert.equal(off.layout,'cinematic');
      assert.equal(c.ObservationMap.size,size);
    }
    c.ObservationMap.size='small';c.extraViewVisible=true;
    assert.equal(draw(c).layout,'projection');
  }
});

test('the opening animation keeps the display cadence over the keyboard, leaving menu throttling intact',()=>{
  const a=source.indexOf('const interval=courtyardTour'),b=source.indexOf('// Keep the displayed courtyard',a);
  assert.ok(a>0 && b>a);
  const interval=runInNewContext(`({openingCamera=true,commandsBlocked=true,panel={open:false},lessonOpen=false,
    newsroom={},courtyardTour,program=false,liveFeed=false,regularCourt=false,sceneInterval=48}={})=>{
    const obscured=panel.open || commandsBlocked;
    ${source.slice(a,b)}return interval;
  }`);
  assert.equal(interval(),0);
  assert.equal(interval({commandsBlocked:false}),0);
  assert.equal(interval({panel:{open:true}}),100);
  assert.equal(interval({lessonOpen:true}),100);
  assert.equal(interval({openingCamera:false,regularCourt:true}),100);
  assert.equal(interval({openingCamera:false,regularCourt:true,commandsBlocked:false}),48);
  assert.equal(interval({openingCamera:false,liveFeed:true}),0);
  assert.equal(interval({courtyardTour:{active:true}}),32);
});

test('programs, dialogs, lessons, scopes and separate interiors retain their own display',()=>{
  for(const patch of [{program:true},{panel:{open:true}},{newsroom:{expanded:true}},
    {lessonOpen:true},{scoped:true},{hollow:{visible:true}}]){
    assert.equal(draw({...fixture(),...patch}).film,false);
  }
});
