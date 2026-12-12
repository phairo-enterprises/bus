import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {setImmediate as settle} from 'node:timers/promises';
import {runInNewContext} from 'node:vm';
import {MAP_CATALOG} from '../plate/map-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {jungleRace,jungleStory} from '../plate/shared-jungle.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';

const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8').replace(/\r\n/g,'\n');
const checkpoint=ZERO_MAPS.find(m=>m.id==='doomland');
function section(a,b){
  const from=ui.indexOf(a),end=ui.indexOf(b,from+1);
  assert.ok(from>=0 && end>from,a);
  return ui.slice(from,end);
}

function fixture(t,practice=false){
  const current=practice?jungleStory:checkpoint;
  const jobs=[],buttons=new Map(),saved={map:checkpoint.id,abilities:{groundJump:true,groundDash:true}};
  const game=createPlateGame(null,{
    maps:MAP_CATALOG.map(m=>m.id===current.id?current:m),
    loadMap:map=>new Promise((resolve,reject)=>jobs.push({id:map.id,resolve,reject}))
  });
  t.after(()=>game.destroy());
  game.start({mode:'play',mapId:current.id,storyFile:saved});
  const noop=()=>{},collection={value:'Rat Race'},selection={replaceChildren(){}};
  const shell={game,PLATE_MAPS:MAP_CATALOG,knownMaps:new Map(MAP_CATALOG.map(m=>[m.id,m])),
    activeFile:practice?null:'Blue',globPracticeFile:practice?'Blue':null,preferences:{files:{Blue:saved}},
    hubId:'backup-strats',transfer:null,isHollowSoul:()=>false,reviveActive:()=>false,
    closeDialog:noop,openDialog:noop,takeControl:game.takeControl,updateHud:noop,tex:()=>({}),
    makeSelect:label=>[{},label==='Collection'?collection:selection],Option:class {},
    button:(label,run)=>buttons.set(label,run),trial:{append:noop}};
  // Exercise the actual menu closures and streamed runtime without opening a wallet.
  const controls=runInNewContext([
    section('function enter(id,','function openTextMe('),
    section('function retryGlobCourse(','function globReceiptText('),
    section('function openMaps()','function openScreens('),
    section('  if(globPracticeFile && !activeFile){','  const exchange=button('),
    '({openMaps,retryGlobCourse})'
  ].join('\n'),shell);
  return {game,jobs,shell,
    launch(){controls.openMaps();selection.value=jungleRace.id;buttons.get('Enter blockout')();},
    practice(){controls.retryGlobCourse(jungleStory.id);},
    resume(){buttons.get('Resume Blue file at Doomland')();}};
}

for(const action of ['launch','practice'])test(action+' keeps the current save until the independent map opens',async t=>{
  const f=fixture(t),target=action==='practice'?jungleStory:jungleRace;
  f[action]();
  assert.equal(f.jobs[0].id,target.id);
  f.jobs[0].reject(Error('offline'));
  await settle();
  assert.equal(f.game.getState().mapId,checkpoint.id);
  assert.equal(f.shell.activeFile,'Blue');
  assert.equal(f.shell.globPracticeFile,null);
  f[action]();
  assert.equal(f.shell.activeFile,'Blue');
  f.jobs[1].resolve(target);
  await settle();
  assert.equal(f.game.getState().mapId,target.id);
  assert.equal(f.shell.activeFile,null);
  assert.equal(f.shell.globPracticeFile,action==='practice'?'Blue':null);
  assert.equal(f.shell.preferences.files.Blue.map,checkpoint.id);
});

test('Resume file restores save ownership when a cold checkpoint actually opens',async t=>{
  const f=fixture(t,true);
  f.resume();
  assert.equal(f.jobs[0].id,checkpoint.id);
  assert.equal(f.shell.activeFile,null);
  assert.equal(f.shell.globPracticeFile,'Blue');
  f.jobs[0].resolve(checkpoint);
  await settle();
  assert.equal(f.game.getState().mapId,checkpoint.id);
  assert.equal(f.shell.activeFile,'Blue');
  assert.equal(f.shell.globPracticeFile,null);
});
