import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {MAP_CATALOG} from '../plate/map-catalog.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createTextNavigation} from '../plate/text-navigation.js';
import {creatorCourses} from '../plate/creator-atlas.js';
import {jungleRace,jungleStory} from '../plate/shared-jungle.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
function section(start,end){
  const a=ui.indexOf(start),b=ui.indexOf(end,a+1);
  assert.ok(a>=0 && b>a,start);
  return ui.slice(a,b);
}

function fixture(t,story=false){
  const hubId='backup-strats',jobs=[];
  const maps=[jungleStory,MAP_CATALOG.find(m=>m.id===jungleRace.id)];
  const game=createPlateGame(null,{maps,loadMap:metadata=>{
    assert.equal(metadata.id,jungleRace.id);
    return new Promise((resolve,reject)=>jobs.push({resolve,reject}));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play',mapId:story?jungleStory.id:hubId});
  const world=createWorldPlay(game,()=>game.eyeBasis(),()=>{});
  const noop=()=>{},off=()=>false,hidden={getState:()=>({visible:false})};
  const shell={game,world,hubId,knownMaps:new Map(maps.map(m=>[m.id,m])),
    createTextNavigation,PLATE_MAPS:maps,tutorialMap:{id:'tutorial'},creatorCourses,PLATE_DEVICES:[],
    activeFile:story?'Blue':null,globPracticeFile:null,transfer:null,hold:noop,interact:noop,
    textViewActive:()=>true,isHollowSoul:off,reviveActive:off,hollowScene:hidden,revive:hidden,updateHud:noop};
  const nav=runInNewContext([
    section('function enter(id,','function openTextMe('),
    section('const textNavigation=createTextNavigation(', 'const featureKeyboard='),
    'textNavigation'
  ].join('\n'),shell);
  return {nav,jobs,shell,state:game.getState};
}

for(const succeeds of [true,false])test('a later courtyard dock supersedes a delayed '+(succeeds?'race':'failure'),async t=>{
  const {nav,jobs,state}=fixture(t);
  await nav.travel('map:rat-001');
  assert.equal(state().courseLoading,true);
  await nav.travel('place:course-rat-001');
  const dock=state();
  assert.equal(dock.mapId,'backup-strats');
  assert.equal(dock.actor.x,creatorCourses.get('course-rat-001').arrival.x);
  if(succeeds)jobs[0].resolve(jungleRace);
  else jobs[0].reject(Error('offline'));
  await settle();
  assert.equal(state().mapId,dock.mapId);
  assert.equal(state().notice,dock.notice);
  assert.deepEqual(state().actor,dock.actor);
  assert.equal(dock.courseLoading,false);
});

test('a failed Text world launch retains the story until an independent retry enters play',async t=>{
  const {nav,jobs,shell,state}=fixture(t,true);
  await nav.travel('map:rat-001');
  jobs[0].reject(Error('offline'));
  await settle();
  assert.equal(state().mapId,jungleStory.id);
  assert.equal(shell.activeFile,'Blue');
  await nav.travel('map:rat-001');
  assert.equal(shell.activeFile,'Blue');
  jobs[1].resolve(jungleRace);
  await settle();
  assert.equal(state().mapId,jungleRace.id);
  assert.equal(shell.activeFile,null);
});
for(const place of ['course-rat-001','rat']){
  test('an accepted '+place+' visit retires the earlier course prompt',async t=>{
    const sourceScenario={relationship:'identical-original',sourceGameId:'Admission fixture',sourceScenarioId:'transfer'};
    const target={...jungleRace,id:'course-fixture',sourceScenario};
    const effects=[];
    let retry,confirmed=false;
    const game=createPlateGame(null,{maps:[target],copyEvidenceStore:{async has(){return confirmed;}},
      onCopyEvidenceRequired(id,message,resume){retry=resume;}});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    const world=createWorldPlay(game,()=>game.eyeBasis(),()=>{});
    assert.ok(game.enterMap(target.id,undefined,()=>effects.push('earlier')));
    await settle();
    assert.equal(typeof retry,'function');
    assert.ok(world.go(creatorCourses.get(place)??world.places.find(row=>row.id===place)));
    const held=game.getState();
    confirmed=true;
    assert.equal(retry(),false);
    await settle();
    assert.equal(game.mapId,held.mapId);
    assert.deepEqual(game.getState().actor,held.actor);
    assert.deepEqual(effects,[]);
    assert.ok(game.enterMap(target.id,undefined,()=>effects.push('fresh')));
    await settle();
    assert.equal(game.mapId,target.id);
    assert.deepEqual(effects,['fresh']);
  });
}

for(const independent of [true,false]){
  test('the latest '+(independent?'independent':'story')+' Safeside entry owns a shared pending read',async t=>{
    const load=Promise.withResolvers(),seen=[];
    let reads=0;
    const meta=MAP_CATALOG.find(m=>m.id===jungleStory.id);
    const game=createPlateGame(null,{maps:[meta],loadMap:()=>{reads++;return load.promise;}});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    const blue={abilities:{groundJump:true,groundDash:true}};
    const choose=free=>game.enterMap(meta.id,free?undefined:blue,()=>seen.push(free?'independent':'Blue'));
    assert.ok(choose(!independent));assert.ok(choose(independent));
    assert.equal(reads,1);assert.deepEqual(seen,[]);
    load.resolve(jungleStory);await settle();
    assert.equal(game.mapId,jungleStory.id);
    assert.deepEqual(seen,[independent?'independent':'Blue']);
    assert.equal(game.getState().abilities.groundDash,!independent);
  });
}
