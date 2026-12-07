import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {IDBFactory} from 'fake-indexeddb';
import {createPlateGame} from '../plate/plate-runtime.js';
import {componentTraversals,createMovementLibrary} from '../plate/component-traversal.js';
import {createRunnerBoard,trialCategory} from '../plate/runner-board.js';
import {readRunnerProfile,signRunnerProfile} from '../plate/runner-profile-share.js';
import {createRunnerDesk} from '../plate/runner-panel.js';

function until(game,condition){
  for(let i=0;i<1500;i++){if(condition(game.getState()))return;game.step();}
  assert.fail('Input replay missed the expected landmark');
}
for(const [id,direction,back] of [['janky','left','right'],['dicey','right','left']]){
  test('Play from Gravy spawn to the '+id+' pickup and upper finish',()=>{
    let result,unlock;
    const route=componentTraversals[0],game=createPlateGame(null,{maps:componentTraversals,
      onExit:(course,finish)=>{result=finish;},onMovementPickup:value=>{unlock=value;}});
    game.start({mode:'play'});game.setMovement('spring');game.enterMap(route.id);
    assert.equal(game.getState().movement,'gravy');
    assert.equal(game.setMovement(id),false);
    game.press(direction);until(game,s=>s.movement===id);
    assert.equal(unlock,id);
    game.press('switchMode');assert.equal(game.getState().movement,'gravy');game.press('switchMode',false);
    game.press('switchMode');assert.equal(game.getState().movement,id);game.press('switchMode',false);
    game.press(direction,false);game.press(back);
    until(game,s=>direction==='left'?s.actor.x>=255:s.actor.x<=385);
    game.press('jump');game.step();game.press('jump',false);
    until(game,s=>s.mapId==='backup-strats' || (direction==='left'?s.actor.x>=313:s.actor.x<=327));
    game.press(back,false);
    until(game,s=>s.mapId==='backup-strats');
    assert.equal(result.component,id);assert.equal(result.ranked,true);assert.ok(result.ticks>0);
    assert.equal(game.getState().movement,'spring');
  });
}
test('Course enforces switch cooldown, ignores story abilities, and rejects a repositioned ranked finish',()=>{
  const route=componentTraversals[1],sample=[];
  for(const storyDash of [false,true]){
    const g=createPlateGame(null,{maps:componentTraversals});
    g.start({mode:'play'});g.setHasDash(storyDash);g.enterMap(route.id);
    g.press('left');g.press('dash');g.step();g.press('dash',false);
    const {actor,abilities}=g.getState();sample.push({actor,abilities});
    until(g,s=>s.movement==='janky');
    assert.equal(g.setMovement('gravy'),false);g.press('left',false);g.step(239);
    assert.equal(g.setMovement('gravy'),false);g.step();assert.equal(g.setMovement('gravy'),true);
    assert.equal(g.setMovement({name:'Altered',id:'janky',script:[]}),false);
    g.placeActor({x:320,y:332,z:0});assert.equal(g.getState().race.ranked,false);
  }
  assert.deepEqual(sample[0],sample[1]);
});
test('Collected presets and downloaded movement files survive a reopened library',()=>{
  const data=new Map(),storage={get length(){return data.size;},key:i=>[...data.keys()][i],getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const library=createMovementLibrary(storage),file={id:'trail',name:'Trail jump',script:[['leap',112]]};
  library.install('dicey');library.install(file);
  assert.deepEqual(createMovementLibrary(storage).list().map(e=>e.source),['dicey',file]);
  assert.throws(()=>library.install({id:'x',name:'x',script:[['puffs',111]]}));
});
test('Historical times, live records, concurrent fees, and signed cross-device profiles',async()=>{
  const browser={indexedDB:new IDBFactory(),crypto:webcrypto},board=createRunnerBoard(browser.indexedDB);
  const name='Starter',category=trialCategory(componentTraversals[0].id,'dicey');
  const run=(id,microseconds,source)=>({id,name,category,microseconds,source});
  assert.equal((await board.submit(run('old',9000,'historical'))).bonus,false);
  assert.equal((await board.submit(run('slow',10000,'traversal'))).bonus,false);
  assert.equal((await board.submit(run('tie',9000,'traversal'))).bonus,false);
  const receipt=run('live',8000,'traversal');
  const duplicates=await Promise.all([board.submit(receipt),board.submit(receipt)]);
  assert.ok(duplicates.every(r=>r.bonus));
  assert.equal((await board.view(name)).profile.credits,1);
  const posted=await Promise.all([board.postCategory(name,'Native game · clean finish'),board.postCategory(name,'Native game · clean finish')]);
  assert.equal(posted[0],posted[1]);assert.equal((await board.view(name)).profile.credits,0);
  await assert.rejects(board.postCategory(name,'Another'),/credit/);
  assert.equal((await board.submit({...run('native',512990,'companion'),category:posted[0]})).bonus,true);
  assert.equal((await createRunnerBoard(browser.indexedDB).view(name)).profile.credits,1);
  const snapshot=await board.snapshot(name),link=await signRunnerProfile(browser,snapshot);
  const stranger={indexedDB:new IDBFactory(),crypto:webcrypto};
  assert.deepEqual((await readRunnerProfile(stranger,link)).categories,snapshot.categories);
  const modified=JSON.parse(Buffer.from(link,'base64url').toString());
  modified[1][2].categories[0].title='Tampered title';
  await assert.rejects(readRunnerProfile(stranger,Buffer.from(JSON.stringify(modified)).toString('base64url')));
});

test('Stream hub run uses a continuous live source and honours an older submitted record',async t=>{
  class Element{
    constructor(tag){this.tag=tag;this.children=[];this.textContent='';}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    setAttribute(){}
    all(){return [this,...this.children.flatMap(c=>c.all())];}
  }
  const original=globalThis.document;
  globalThis.document={createElement:tag=>new Element(tag)};
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document;});
  const name='Companion',board=createRunnerBoard(new IDBFactory()),initial=trialCategory('component-fork','dicey');
  await board.submit({id:'seed',name,category:initial,microseconds:6000000,source:'traversal'});
  const category=await board.postCategory(name,'Native game');
  await board.submit({id:'older',name,category,microseconds:2000000,source:'historical'});
  let live=null,now=1000;
  const desk=createRunnerDesk({board,readName:()=>name,saveName(){},clock:()=>now,capture:()=>Promise.resolve({}),
    feeds:{liveCapture:()=>live,async attach(_,request){await request;live=1;return true;}}});
  const panel=desk.panel();
  async function find(pred){
    for(let i=0;i<50;i++){
      const match=panel.all().find(pred);if(match)return match;
      await new Promise(resolve=>setTimeout(resolve,2));
    }
    assert.fail('Runner panel control missing');
  }
  const select=await find(node=>node.tag==='select');
  select.value=category;select.onchange();
  const click=async label=>(await find(node=>node.tag==='button' && node.textContent===label)).onclick();
  await click('Start stream hub run');now=4000;await click('Finish stream hub run');
  let view=await board.view(name,category);
  assert.equal(view.runs.length,2);assert.equal(view.profile.credits,0);
  await click('Start stream hub run');now=4300;live=null;await click('Finish stream hub run');
  assert.equal((await board.view(name,category)).runs.length,2);
  await click('Start stream hub run');now=5000;await click('Finish stream hub run');
  view=await board.view(name,category);assert.equal(view.profile.credits,1);
  assert.equal(view.runs[0].microseconds,700000);assert.ok(view.runs[0].bonus);
});
