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
    section('    if(globPracticeFile && !activeFile){','    for(const level of completedLevels)'),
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
function selectFile(f,name,launch){
  const {shell}=f;
  shell.preferences.files.Teal??={map:'dupeland',abilities:{groundJump:true,airJump:true},record:82};
  Object.assign(shell,{file:name,device:{id:'subgame-0'},previousHud:'',displayed:shell.preferences.files,save(){},loadCabinetScene:launch});
  const select=runInNewContext([
    '(()=>{',
    section('function enter(id,','function openTextMe('),
    section('function saveStory(','root.classList.toggle(\'program\''),
    'function updateHud(state){',
    section("  if (state.mode === 'play' && activeFile && state.map.campaign === 'Subgame Zero') {",'const bindings = new Map'),
    section('  const loadFile = (resume) => {',"  const confirm = button('Play selected file'"),
    'return {loadFile,updateHud};})()'
  ].join('\n'),shell);
  select.loadFile(true);
  return ()=>select.updateHud(f.game.getState());
}

for(const ok of [true,false])test('Search from Blue to Teal protects both checkpoints on '+(ok?'arrival':'rejection'),async t=>{
  const f=fixture(t),{shell}=f;
  const paint=selectFile(f,'Teal',(_device,enter)=>enter());
  assert.equal(f.jobs[0].id,'dupeland');
  assert.equal(shell.preferences.file,'Teal');
  assert.equal(shell.activeFile,'Blue');
  assert.equal(shell.preferences.files.Teal.map,'dupeland');
  if(ok)f.jobs[0].resolve(ZERO_MAPS.find(m=>m.id==='dupeland'));
  else f.jobs[0].reject(Error('offline'));
  await settle();paint();
  assert.equal(shell.activeFile,ok?'Teal':'Blue');
  assert.equal(f.game.mapId,ok?'dupeland':'doomland');
  assert.equal(shell.preferences.files.Blue.map,'doomland');
  assert.equal(shell.preferences.files.Teal.map,'dupeland');
  assert.equal(shell.preferences.files.Teal.record,82);
});

test('a second file picker cannot change the owner of the cabinet already walking to green',t=>{
  const f=fixture(t),{shell}=f;
  shell.activeFile=null;
  let gate;
  const load=(_device,enter)=>{gate??=enter;};
  selectFile(f,'Blue',load);
  const paint=selectFile(f,'Teal',load);
  const before=JSON.stringify(shell.preferences.files);
  assert.equal(shell.preferences.file,'Teal');
  gate();paint();
  assert.equal(shell.activeFile,'Blue');
  assert.equal(JSON.stringify(shell.preferences.files),before);
});

test('a still-open Practice panel cannot enter the previous file after Teal arrives',async t=>{
  const f=fixture(t,true),{shell,game}=f;
  const paint=selectFile(f,'Teal',(_device,enter)=>enter());
  assert.equal(shell.globPracticeFile,'Blue');
  f.jobs[0].resolve(ZERO_MAPS.find(m=>m.id==='dupeland'));
  await settle();paint();
  assert.equal(shell.activeFile,'Teal');
  const before=JSON.stringify(shell.preferences.files);
  f.resume();
  if(f.jobs[1]){f.jobs[1].resolve(checkpoint);await settle();}
  paint();
  assert.equal(game.mapId,'dupeland');
  assert.equal(f.jobs.length,1);
  assert.equal(JSON.stringify(shell.preferences.files),before);
});

for(const late of [false,true])test('Retry follows Teal on arrival with '+(late?'pending':'loaded')+' trial history',async()=>{
  const history=Promise.withResolvers(),actions=[];
  let calls=0,trial;
  const maps=new Map([jungleStory,...ZERO_MAPS].map(m=>[m.id,m]));
  const state=map=>({mode:'play',mapId:map.id,map,globRun:{found:0,total:9,timeClass:map.id}});
  const records=[jungleStory,maps.get('dupeland'),jungleStory].map(m=>({level:m.id,count:9,at:1}));
  const tex=(tag,textContent)=>({tag,textContent,children:[],
    append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
  let current=state(jungleStory);
  const shell={game:{getState:()=>current},knownMaps:maps,globPracticeFile:'Blue',activeFile:null,
    preferences:{files:{Blue:{map:'doomland'}}},world:null,globPersonalBest:async()=>null,
    tex,button:(name,run)=>({...tex('button',name),run}),retryGlobCourse:level=>actions.push(level),
    latestGlobSets:()=>{calls++;return history.promise;},
    openDialog:(id,title,node)=>{trial=node;}};
  runInNewContext(section('function openGlobs(settledReceipt,','  Promise.resolve(world?.globEconomy())')+
    '\n}\nopenGlobs()',shell);
  const controls=()=>trial.children.filter(n=>n.tag==='button');
  const prior=controls()[0];
  assert.equal(prior.textContent,'Retry Safeside Jungle');
  if(!late){history.resolve(records);await settle();}
  current=state(maps.get('dupeland'));shell.activeFile='Teal';shell.globPracticeFile=null;
  trial.refresh(current);
  history.resolve(records);await settle();
  assert.deepEqual(controls().map(n=>n.textContent),['Retry Dupeland','Practice Safeside Jungle']);
  prior.run();
  assert.equal(actions.length,0);
  controls()[0].run();
  assert.deepEqual(actions,['dupeland']);
  assert.equal(calls,1);
});
