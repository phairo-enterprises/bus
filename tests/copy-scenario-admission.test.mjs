import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {BONUS_MAPS} from '../plate/bonus-maps.js';
import {copyScenarioRequirement,checkScenarioCopy} from '../plate/copy-scenario-admission.js';

// These authored fixture scenarios enter by the same map ID path as the
// keyboard's Enter blockout action. Neither fixture claims a commercial port.
const gameId='Admission test game · first edition';
const same={sourceGameId:gameId,sourceScenarioId:'bridge',relationship:'identical-original'};
const port={...same,relationship:'synchronized-full-port'};
function course(id,sourceScenario,extras={}) {
  return {id,name:id,campaign:'Compilation',platforms:[[0,420,240]],spawn:[40,420],
    exit:null,next:null,sourceScenario,...extras};
}
function mount(maps,options={}) {
  let complete;
  const game=createPlateGame(null,{maps,...options,onChange(state){
    if(!state.courseLoading && complete){const resolve=complete;complete=null;resolve(state);}
  }});
  game.start({mode:'play'});
  return {game,settled:()=>game.getState().courseLoading
    ? new Promise(resolve=>{complete=resolve;}) : Promise.resolve(game.getState())};
}

test('map entry and resume require committed evidence for the exact original game even inside a compilation',async()=>{
  const saved=new Set([gameId+' reissue']);
  const requested=[],denied=[];
  const {game,settled}=mount([course('original',same),course('port',port)],{
    copyEvidenceStore:{async has(id){requested.push(id);return saved.has(id);}},
    onCopyEvidenceRequired(id){denied.push(id);}
  });
  for(const id of ['original','port']){
    assert.equal(game.enterMap(id),true);
    assert.equal(game.mapId,'backup-strats');
    assert.equal((await settled()).mapId,'backup-strats');
    saved.add(gameId);
    game.enterMap(id);
    assert.equal((await settled()).mapId,id);
    game.enterMap('backup-strats');
    saved.delete(gameId);
  }
  game.start({mode:'play',mapId:'original'});
  assert.equal((await settled()).mapId,'backup-strats');
  assert.deepEqual(requested,Array(5).fill(gameId));
  assert.deepEqual(denied,Array(3).fill(gameId));
});

test('known parody, copied geometry with a different script, likeness and CMC use preserve normal entry',()=>{
  const different={...same,relationship:'different-scenario'};
  const maps=[course('copied-map',different,{originalGeometry:true}),
    course('likeness',undefined,{characterLikeness:true}),
    course('component',undefined,{cmc:'reference-movement'}),course('unclassified',undefined)];
  let reads=0;
  const {game}=mount([...BONUS_MAPS,...maps],{copyEvidenceStore:{has(){reads++;return false;}}});
  assert.equal(game.enterBonusChapter('painting'),true);
  assert.equal(game.mapId,'bonus-painting');
  assert.equal(copyScenarioRequirement(game.getState().map.sourceScenario).kind,'different');
  for(const map of maps){
    assert.equal(game.enterMap(map.id),true);
    assert.equal(game.mapId,map.id);
  }
  assert.equal(copyScenarioRequirement(maps.at(-1).sourceScenario).kind,'unspecified');
  assert.equal(reads,0);
});

test('a delayed evidence check cannot supersede later navigation, restart or destruction',async()=>{
  let finish;
  const {game}=mount([course('original',same),course('another-course')],{
    copyEvidenceStore:{has(){return new Promise(resolve=>{finish=resolve;});}}
  });
  for(const abandon of [
    ()=>game.enterMap('another-course'),()=>game.start({mode:'play'}),()=>game.destroy()
  ]){
    game.enterMap('original');
    assert.equal(game.getState().courseLoading,true);
    abandon();
    const prior=game.mapId;
    finish(true);
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(game.mapId,prior);
  }
});

test('streamed and prefetched course entry reads evidence at admission and a storage error preserves the prior map',async()=>{
  const maps=[{id:'catalog',name:'Entry',campaign:'Compilation',sourceScenario:same,chunk:1},
    {id:'in-chunk',name:'Port',campaign:'Compilation',chunk:2}];
  const calls=[];
  const {game,settled}=mount(maps,{
    async loadMap(stub){return course(stub.id,stub.id==='in-chunk'?port:undefined);},
    copyEvidenceStore:{async has(id){calls.push(id);throw Error('unavailable');}}
  });
  await game.prepareMap('catalog');
  assert.deepEqual(calls,[]);
  for(const map of maps){
    game.enterMap(map.id);
    const state=await settled();
    assert.equal(state.mapId,'backup-strats');
    assert.match(state.notice,/could not be read/);
  }
  assert.deepEqual(calls,[gameId,gameId]);
});

test('an explicitly identical scenario with incomplete source identity reports the missing declaration',async()=>{
  const {game,settled}=mount([course('broken',{relationship:'identical-original',sourceGameId:gameId})]);
  game.enterMap('broken');
  const state=await settled();
  assert.equal(state.mapId,'backup-strats');
  assert.match(state.notice,/source game and scenario ID/);
  assert.deepEqual(await checkScenarioCopy(copyScenarioRequirement({relationship:'under-review'})),{decision:'defer'});
});

test('a chunk label cannot override a restricted catalog declaration',async()=>{
  const {game,settled}=mount([{id:'conflict',name:'Compilation excerpt',sourceScenario:port,chunk:0}],{
    async loadMap(stub){return course(stub.id,{...port,relationship:'different-scenario'});}
  });
  game.enterMap('conflict');
  const state=await settled();
  assert.equal(state.mapId,'backup-strats');
  assert.match(state.notice,/catalog and course disagree/);
});

test('an automatic finish waits quietly for an explicit retry and a superseded retry has no effect',async()=>{
  let saved=false,retry=null,reads=0,denials=0;
  const {game,settled}=mount([course('approach',undefined,{exit:[40,420],next:'protected'}),
    course('protected',same)],{
    copyEvidenceStore:{async has(){reads++;return saved;}},
    onCopyEvidenceRequired(id,message,again){denials++;retry=again;}
  });
  game.enterMap('approach');game.step();
  assert.equal((await settled()).mapId,'approach');
  game.step(120);
  assert.equal(reads,1);assert.equal(denials,1);
  assert.ok(retry);
  saved=true;
  assert.equal(retry(),true);
  assert.equal((await settled()).mapId,'protected');
  assert.equal(reads,2);
  assert.equal(retry(),false);
  saved=false;
  game.enterMap('approach');game.step();await settled();
  game.enterMap('backup-strats');
  assert.equal(retry(),false);
});

test('a denied saved-map restart leaves the courtyard spawn, tick and run state initialized',async()=>{
  const {game,settled}=mount([course('race',undefined,{campaign:'Rat Race'}),course('original',same)],
    {copyEvidenceStore:{async has(){return false;}}});
  const spawn=game.getState().actor;
  game.enterMap('race');game.step(10);
  assert.ok(game.getState().race);assert.ok(game.getState().mapTick>0);
  game.start({mode:'play',mapId:'original'});
  const state=await settled();
  assert.equal(state.mapId,'backup-strats');
  assert.equal(state.race,null);assert.equal(state.mapTick,0);
  for(const axis of ['x','y','z'])assert.equal(state.actor[axis],spawn[axis]);
});
