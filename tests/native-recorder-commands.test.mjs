import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {selectSceneFile,selectedScene} from '../world/scene-snapshots.js';

function fixture(t){
  let callback, page, field, submit, cancel, holds=0;
  const errors=[];
  const win=Object.assign(new EventTarget(),{
    performance:{now:()=>0},
    requestAnimationFrame(fn){callback=fn;return 1;},
    cancelAnimationFrame(){callback=null;}
  });
  const doc=Object.assign(new EventTarget(),{defaultView:win,
    createElement:()=>Object.assign(new EventTarget(),{style:{},children:[],append(...nodes){this.children.push(...nodes);},setAttribute(){},select(){},remove(){}})
  });
  const deck={
    get pageId(){return field?null:page?.id??null;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input,back,accept){field=input;cancel=back;submit=accept;},
    openApps(){page?.onClose();page=field=null;}
  };
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,err=>errors.push(err));
  const camera=()=>({rightX:1024,rightZ:0});
  const game=createPlateGame(null,{cameraBasis:camera});
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,assert.fail);
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  t.after(()=>{deck.openApps();game.destroy();if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document;});
  const ctx=Object.assign(keyboard.begin('Saved work'),{world,game,pinsAvailable:()=>true,
    parkSavedScenePlayback(){holds++;game.setPaused(true);return ()=>{holds--;game.setPaused(false);};}});
  openDevelopmentCommands(ctx);
  const item=id=>page.items.find(row=>row.id===id);
  function press(id){assert.ok(item(id) && !item(id).disabled,id);return item(id).run();}
  return {game,world,errors,press,item,deck,get holds(){return holds;},get page(){return page;},get callback(){return callback;},
    get submit(){return submit;},cancel:()=>cancel(),enter(value){field.value=value;submit();}};
}

test('Saved work inspects only the selected recording, ignores stale visits and leaves the live body alone',async t=>{
  const f=fixture(t),{game,world,press}=f;
  assert.equal(f.item('native-analysis'),undefined);
  game.press('right');game.step(8);
  const live=game.getState().actor,history=world.recorder.history.save();
  const scene=structuredClone(world.capture());
  scene.sharedPlate.nativeRecording.details[4][1]+=1;
  const text=JSON.stringify(scene);
  selectSceneFile(text,'changed.json');
  press('recorder');press('return');
  const stale=press('native-analysis');
  selectSceneFile(text,'different.json');
  await stale;
  assert.equal(f.page.id,'dev-saved-work');
  press('recorder');press('return');
  await press('native-analysis');
  assert.equal(f.page.id,'dev-native-analysis',f.errors[0]);
  assert.match(f.page.title,/tick 5 · diverged/);
  press('previous');
  assert.match(f.page.title,/tick 4 · agrees/);
  press('back');
  assert.equal(f.page.id,'dev-saved-work');
  const pending=press('native-analysis');
  f.deck.openApps();
  await pending;
  assert.equal(f.deck.pageId,null);
  assert.equal(selectedScene().text,text);
  assert.deepEqual(game.getState().actor,live);
  assert.deepEqual(world.recorder.history.save(),history);
  assert.deepEqual(f.errors,[]);
});

test('Saved work drives native branch, tick editor, running display and return through the feature keyboard',t=>{
  const f=fixture(t),{game,world,press}=f;
  game.press('left');game.step(24);
  press('recorder');press('retain-5');
  assert.equal(world.recorder.history.seconds,5);
  const original=game.getState(),history=world.recorder.history.save();
  press('freeze');press('direction');press('jump');press('clutch');press('step');
  assert.match(f.page.content.textContent,/Tick 36 .*backward, jumpHeld, clutch/);
  assert.ok(game.getState().actor.y<original.actor.y);
  press('inspect');f.enter('25');
  assert.match(f.page.content.textContent,/Tick 25 .*backward, jump, jumpHeld, clutch/);
  press('inspect');f.cancel();
  assert.ok(world.recorder.frozen);
  press('run');game.step(10);f.callback();
  assert.match(f.page.content.textContent,/Tick 46 .*backward/);
  press('pause');game.step(6);assert.equal(game.getState().tick,46);
  assert.equal(f.callback,null);
  press('return');
  assert.equal(f.page.id,'dev-saved-work');
  assert.equal(game.getState().tick,24);
  assert.deepEqual(game.getState().actor,original.actor);
  assert.deepEqual(world.recorder.history.save(),history);
  game.step();
  assert.equal(world.recorder.history.inspect(25)[9],0);
  assert.deepEqual(f.errors,[]);
});

test('dismissal from text entry unwinds the branch and invalidates a delayed edit',t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(5);
  const original=game.getState(),history=world.recorder.history.save();
  press('recorder');press('freeze');press('step');press('inspect');
  const stale=f.submit;
  f.deck.openApps();stale();
  assert.equal(f.deck.pageId,null);
  assert.equal(world.recorder.frozen,false);
  assert.deepEqual(game.getState().actor,original.actor);
  assert.deepEqual(world.recorder.history.save(),history);
});

test('failure returns to Saved work and unavailable contexts cannot freeze',t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(3);
  const original=game.getState(), history=world.recorder.history.save();
  press('recorder');press('freeze');press('step');
  world.recorder.step=()=>{throw Error('Interrupted movement');};
  press('step');
  assert.equal(f.errors.pop(),'Interrupted movement');
  assert.equal(f.page.id,'dev-saved-work');
  assert.equal(world.recorder.frozen,false);
  assert.deepEqual(game.getState().actor,original.actor);
  assert.deepEqual(world.recorder.history.save(),history);
  game.setPaused(true);press('recorder');
  assert.ok(f.item('freeze').disabled);
  assert.match(f.page.description,/local courtyard/);
  assert.equal(world.recorder.freeze(),false);
  game.setPaused(false);assert.equal(world.recorder.available(),true);
});

test('branch replay returns to the parked editor and releases both sessions on dismissal',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(6);
  const original=game.getState(), history=world.recorder.history.save();
  press('recorder');press('freeze');press('jump');press('step');
  await press('replay-branch');
  assert.equal(f.page.id,'dev-scene-replay',f.errors[0]);
  assert.equal(f.holds,1);
  press('native-interval');
  assert.match(f.page.content.children[1].textContent,/Tick 7 /);
  press('seek');f.enter('18');
  assert.match(f.page.content.children[1].textContent,/Exact native input replay/);
  press('exit');
  assert.equal(f.holds,0);
  assert.equal(f.page.id,'dev-native-recorder');
  assert.equal(game.getState().tick,18);
  assert.equal(world.recorder.frozen,true);
  await press('replay-branch');press('seek');f.deck.openApps();
  assert.equal(f.holds,0);
  assert.equal(world.recorder.frozen,false);
  assert.deepEqual(game.getState().actor,original.actor);
  assert.deepEqual(world.recorder.history.save(),history);
  assert.deepEqual(f.errors,[]);
});

test('a delayed playback import cannot reopen the branch after leaving Saved work',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(2);
  press('recorder');press('freeze');press('step');
  const load=press('replay-branch');
  f.deck.openApps();
  await load;
  assert.equal(f.holds,0);assert.equal(f.deck.pageId,null);
  assert.equal(world.recorder.frozen,false);assert.equal(game.getState().tick,2);
});

test('a delayed animation frame pauses on the first unsupported native tick',async t=>{
  const f=fixture(t),{game,press}=f;
  game.step(2);
  game.setMovement('spring');game.step();
  game.setMovement('gravy');game.step(15);
  press('recorder');press('freeze');await press('replay-branch');
  press('play');f.callback(60);
  assert.match(f.page.content.children[1].textContent,/Paused · Tick 3 /);
  assert.match(f.page.content.children[2].textContent,/Unsupported movement component spring/);
  press('native-interval');
  assert.match(f.page.content.children[1].textContent,/Tick 4 .*Exact native input replay/);
  assert.deepEqual(f.errors,[]);
});

test('a retired trial field cannot cancel a later visit to the same recording',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(12);
  selectSceneFile(JSON.stringify(world.capture()),'trial.json');
  press('recorder');press('return');await press('native-trials');
  press('end');
  const old=f.page.back;
  f.enter('9');press('end');
  const active=f.deck.editingField;
  assert.equal(active.value,'9');
  old();
  assert.equal(f.deck.editingField,active);
  f.cancel();press('choose');
  const choices=f.page;
  old();assert.equal(f.page,choices);
  press('back');press('back');
  assert.equal(f.page.id,'dev-saved-work');
  assert.deepEqual(f.errors,[]);
});

test('a retired branch replay cannot leave the next inspection or release another playback',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(8);
  const before=game.getState().actor,history=world.recorder.history.save();
  press('recorder');press('freeze');press('step');await press('replay-branch');
  const exit=f.item('exit').run,back=f.page.back;
  press('exit');press('inspect');
  const inspection=f.deck.editingField;
  back();assert.equal(f.deck.editingField,inspection);
  f.cancel();await press('replay-branch');press('seek');
  const seeking=f.deck.editingField;
  exit();assert.equal(f.holds,1);
  assert.equal(f.deck.editingField,seeking);
  f.enter('15');press('exit');assert.equal(f.holds,0);
  assert.equal(world.recorder.frozen,true);
  press('return');
  assert.deepEqual(game.getState().actor,before);
  assert.deepEqual(world.recorder.history.save(),history);
  assert.deepEqual(f.errors,[]);
});

test('a retired branch Seek cannot reopen playback and unfreeze a new inspection',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(8);
  press('recorder');press('freeze');press('step');await press('replay-branch');
  const seek=f.item('seek').run;
  press('exit');press('inspect');
  const active=f.deck.editingField;
  seek();
  assert.equal(world.recorder.frozen,true);
  assert.equal(f.deck.editingField,active);
  f.enter('14');press('return');
  assert.equal(game.getState().tick,8);
  assert.deepEqual(f.errors,[]);
});

test('a retired branch tick page and field cannot displace a newer seek in the same playback',async t=>{
  const f=fixture(t),{game,press}=f;
  game.step(8);
  press('recorder');press('freeze');press('step');await press('replay-branch');
  const exit=f.item('exit').run;
  press('seek');
  const submit=f.submit,cancel=f.page.back;
  f.enter('12');press('seek');
  const active=f.deck.editingField;
  submit();cancel();exit();
  assert.equal(f.deck.editingField,active);
  assert.equal(f.holds,1);
  f.enter('200');
  assert.match(f.errors.shift(),/Choose a tick/);
  assert.equal(f.deck.editingField,active);
  f.enter('17');assert.match(f.page.content.children[1].textContent,/Tick 17 /);
  press('exit');press('return');
  assert.equal(f.holds,0);
  assert.deepEqual(f.errors,[]);
});

const navigation=(type,persisted)=>document.defaultView.dispatchEvent(Object.assign(new Event(type),{persisted}));
for(const state of ['coverage','paused','running','inspect','playback','seek'])
  test('a cached page resumes with usable recorder controls and the same parked session · '+state,async t=>{
    const f=fixture(t),{game,world,press}=f;
    game.step(6);
    const original=game.getState(),history=world.recorder.history.save();
    press('recorder');
    if(state!=='coverage'){
      press('freeze');press('jump');press('step');
      if(state==='running'){press('run');game.step(7);}
      if(state==='inspect')press('inspect');
      if(state==='playback'||state==='seek'){
        await press('replay-branch');
        press(state==='seek'?'seek':'play');
      }
    }
    const branch=game.getState(),draft=world.recorder.history.save();
    navigation('pagehide',true);
    navigation('pageshow',true);
    if(state==='coverage'){
      press('freeze');assert.ok(world.recorder.frozen);
    }else{
      assert.equal(world.recorder.running,false);
      assert.ok(f.callback==null);
      if(state==='inspect'||state==='seek')f.enter('12');
      if(state==='playback'||state==='seek'){
        assert.equal(f.holds,1);press('exit');
      }
      assert.equal(f.holds,0);
      assert.equal(f.deck.pageId,'dev-native-recorder');
      assert.equal(world.recorder.frozen,true);
      assert.deepEqual(game.getState().actor,branch.actor);
      assert.deepEqual(world.recorder.history.save(),draft);
      press('step');assert.equal(game.getState().tick,branch.tick+12);
    }
    press('return');
    assert.equal(f.page.id,'dev-saved-work');
    assert.equal(world.recorder.frozen,false);
    assert.deepEqual(game.getState().actor,original.actor);
    assert.deepEqual(world.recorder.history.save(),history);
    assert.deepEqual(f.errors,[]);
  });

test('leaving an uncached replay releases the playback hold and parked branch once',async t=>{
  const f=fixture(t),{game,world,press}=f;
  game.step(6);
  const history=world.recorder.history.save();
  press('recorder');press('freeze');press('step');await press('replay-branch');
  press('play');assert.equal(f.holds,1);
  navigation('pagehide',false);f.deck.openApps();
  assert.equal(f.holds,0);assert.equal(f.callback,null);
  assert.equal(world.recorder.frozen,false);assert.equal(game.getState().tick,6);
  assert.deepEqual(world.recorder.history.save(),history);
});
