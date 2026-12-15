import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){
  const i=ui.indexOf(start),j=ui.indexOf(end,i+1);
  assert.ok(i>=0 && j>i);
  return ui.slice(i,j);
}

const race=(phase='racing',kind='race')=>({session:{tick:30200},
  sharedPlate:{jungleSchedule:{ticket:{id:4,kind,phase}}}});

function controls(channel,scene=race()){
  let shown,selected={},current=true,wait=Promise.withResolvers(),read=scene;
  const loads=[],applied=[],notices=[],panel={open:false};
  let close=0,control=0;
  const state={mapId:'backup-strats',map:{}};
  const jungle={
    fieldReady:false,
    prepare(kind='race'){loads.push(kind);return wait.promise;},
    resumePlayer(match){return match();}
  };
  const world={jungle,status:()=>({}),view:s=>s,live:()=>false,
    restore(snapshot){applied.push(snapshot);return true;},canCapture:()=>true};
  const context={
    commandBoard:false,window:{},panel,currentDialog:'',world,game:{getState:()=>state},
    panelBody:{contains:node=>shown===node},structuredClone,
    featureKeyboard:{begin:()=>({currentVisit:()=>()=>current})},
    traversalScene:{},releaseInputs(){},textNavigation:{},parkSavedScenePlayback(){},openLATrail:assert.fail,
    toast:text=>notices.push(text),localPlayPanel:opts=>opts,createSnapshotPanel:resume=>({resume}),
    openDialog(id,_title,view){context.currentDialog=id;shown=view;panel.open=true;},
    closeDialog(){close++;panel.open=false;current=false;},takeControl(){control++;},
    selectedScene:()=>selected,openBonus(){},openHousing(){},openLocalPopulation(){},openTutorial(){},knownMaps:new Map([['rat-028',{name:'Course'}]]),
    reviveActive:()=>false,isHollowSoul:()=>false,hubId:'backup-strats',PLATE_MAPS:[],EngineLessons:{lessons:[]},
    sandbox:{housing:{attach(){}}},savedLocalPlayer:()=>structuredClone(read),
    demoSave:{enterDemo(){},canCheckpoint:true,racePlayer:()=>false}
  };
  const view=runInNewContext([
    section('function openSnapshots(','function openLocalPopulation('),
    section('function localCourtyard(','function openHousing('),
    section('function startFeature(','async function launchRecordApp('),
    '({openLocalPlay,openSnapshots,startFeature})'
  ].join('\n'),context);
  let click;
  if(channel==='local'){view.openLocalPlay();click=shown.resume;}
  else if(channel==='panel'){view.openSnapshots();click=()=>shown.resume(structuredClone(scene));}
  else {const commands=view.startFeature('Saved work');click=()=>commands.resumeSnapshot(structuredClone(scene));}
  return {click,loads,applied,notices,jungle,context,
    get closed(){return close;},get controlled(){return control;},
    dismiss(){current=false;panel.open=false;},replace(){shown={};current=false;},
    changeFile(){selected={};read={...scene,session:{tick:40002}};},
    fail(){wait.reject(Error('Field unavailable'));},retry(){wait=Promise.withResolvers();},
    ready(){jungle.fieldReady=true;wait.resolve();}};
}

test('a cold local reservation reaches Go with the same pose, one ticket and 99 runners',async t=>{
  function start(){
    const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,()=>{});
    assert.equal(game.getMovementSource(),'gravy');
    assert.ok(game.setRatRaceActive(true));
    return {game,world};
  }
  const a=start();
  await a.world.jungle.prepare();
  assert.equal(a.world.jungle.request('race').number,1);
  for(const [keys,n] of [[['left','backward'],283],[['backward'],538],[['right','backward'],122],[[],2656]]){
    for(const k of keys)a.game.press(k);
    a.game.step(n);
    for(const k of keys)a.game.press(k,false);
  }
  const save=a.world.capture({portable:false});
  assert.equal(save.sharedPlate.jungleSchedule.ticket.remaining,1);
  const b=start(),page=controls('local',save);
  Object.assign(page.context,b);
  assert.equal(b.world.jungle.fieldReady,false);
  const warmup=b.world.jungle.prepare();
  const pending=page.click();
  assert.equal(b.world.jungle.ticket,null);
  assert.equal(page.controlled,0);
  await Promise.all([warmup,pending]);
  assert.equal(b.world.jungle.fieldReady,true);
  assert.equal(page.controlled,1);
  assert.deepEqual(b.world.jungle.ticket,a.world.jungle.ticket);
  a.game.step();b.game.step();
  assert.equal(a.world.jungle.ticket.phase,'racing');
  assert.deepEqual(b.world.jungle.status,a.world.jungle.status);
  assert.equal(b.game.getState().race.elapsedTicks,0);
  assert.deepEqual(b.game.getState().actor,a.game.getState().actor);
  const field=b.world.jungle.actors(b.game.getState());
  assert.equal(field.length,99);
  assert.deepEqual(field,a.world.jungle.actors(a.game.getState()));
});

for(const channel of ['local','panel','commands']){
  for(const phase of ['reserved','racing'])test(channel+' waits for runners before restoring a '+phase+' Jungle ticket',async()=>{
    const scene=race(phase),page=controls(channel,scene);
    const pending=page.click();
    assert.deepEqual(page.applied,[]);
    assert.deepEqual(page.loads,['race']);
    assert.equal(page.closed,0);
    page.ready();await pending;
    assert.deepEqual(page.applied,[scene]);
    assert.equal(page.controlled,1);
    assert.equal(page.closed,1);
  });
  for(const action of ['dismiss','replace','changeFile'])test(channel+' rejects a late load after '+action,async()=>{
    const page=controls(channel),pending=page.click();
    page[action]();page.ready();await pending;
    assert.deepEqual(page.applied,[]);
    assert.equal(page.closed,0);
    assert.equal(page.controlled,0);
  });
  test(channel+' retains the selected save after failed preparation and accepts a retry',async()=>{
    const page=controls(channel),pending=page.click();
    assert.deepEqual(page.loads,['race']);
    page.fail();await pending;
    assert.deepEqual(page.applied,[]);
    assert.deepEqual(page.notices,['Race field unavailable.']);
    assert.equal(page.closed,0);
    page.retry();
    const next=page.click();
    page.ready();await next;
    assert.equal(page.controlled,1);
  });
  test(channel+' keeps ready races and unrelated files synchronous',()=>{
    for(const scene of [race(),race('finished'),race('forfeit'),race('reserved','spectator'),race('reserved','advance'),{session:{tick:1}}]){
      const page=controls(channel,scene);
      if(scene.sharedPlate?.jungleSchedule.ticket.phase==='racing')page.jungle.fieldReady=true;
      page.click();
      assert.deepEqual(page.loads,[]);
      assert.deepEqual(page.applied,[scene]);
      assert.equal(page.controlled,1);
    }
  });
}
