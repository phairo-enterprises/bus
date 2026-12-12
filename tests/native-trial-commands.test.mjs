import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {selectSceneFile,selectedScene} from '../world/scene-snapshots.js';
import {createMovementLibrary} from '../plate/component-traversal.js';
import {MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {replayDigest} from '../plate/replay-digest.js';
import {IDBFactory} from 'fake-indexeddb';
import {privateWorkStore} from '../plate/private-work-store.js';

function setup(t,nativeTrialArchive){
  let page,field,accept;
  const errors=[],values=new Map(),writes=[];
  const store={
    get length(){return values.size;},key:i=>[...values.keys()][i],
    getItem:key=>values.get(key)??null,setItem(key,text){writes.push(key);values.set(key,text);}
  };
  const doc={createElement:()=>Object.assign(new EventTarget(),{style:{},append(){},setAttribute(){},select(){},remove(){}})};
  const deck={
    get pageId(){return field?null:page?.id??null;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input,back,submit){field=input;accept=submit;},
    openApps(){page?.onClose();page=field=null;}
  };
  const keyboard=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,message=>errors.push(message));
  const camera=()=>({rightX:1024,rightZ:0});
  const game=createPlateGame(null,{cameraBasis:camera});
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,assert.fail,{setTimeout,clearTimeout});
  game.press('right');game.press('crawl');game.step(16);
  game.press('jump');game.step(1);game.press('jump',false);game.step(82);
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:doc});
  t.after(()=>{deck.openApps();game.destroy();if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document;});
  const text=JSON.stringify(world.capture());
  const show=(data=text)=>{
    selectSceneFile(data,'private-scene.json');
    openDevelopmentCommands(Object.assign(keyboard.begin('Saved work'),{
      world,game,pinsAvailable:()=>true,nativeTrialStorage:store,nativeTrialArchive,movementLibrary:createMovementLibrary(store),
      parkSavedScenePlayback:()=>assert.fail('An inspection cannot park the independently controlled actor.')
    }));
  };
  const item=id=>page.items.find(row=>row.id===id);
  function press(id){assert.ok(item(id) && !item(id).disabled,errors[0]??(page.id+' / '+id));return item(id).run();}
  show();
  return {game,world,errors,press,item,deck,text,values,writes,store,show,get page(){return page;},
    get accept(){return accept;},enter(value){field.value=value;accept();}};
}

test('Saved work keeps counterfactual evidence under its own reference, then reopens it without a live variant or source write',async t=>{
  const f=setup(t),{press,values,text,world,game,errors,writes}=f;
  const source=structuredClone(MOVEMENT_COMPONENTS.spring),variant={format:'max-movement-variant',version:1,
    name:'Retained hop',id:'variant-787',revision:2,origin:'spring',source,sourceDigest:replayDigest(JSON.stringify(source))};
  const key='wf.movement-variant.v1/'+variant.id;
  values.set(key,JSON.stringify(variant));
  values.set('wf.movement-library.v1/file/step',JSON.stringify({id:'step',name:'File step',script:[['stride',9]]}));
  values.set('wf-local-save-v1',text);
  const before=game.getState().actor,history=world.recorder.history.save(),component=game.getMovementSource();
  await press('native-trials');
  assert.equal(f.page.id,'dev-native-trials');
  press('end');f.enter('97');
  assert.match(f.page.description,/through 97 of 99/);
  press('choose');
  // Device key enumeration order is unspecified. Select by retained identity.
  const choices=[f.item('variant-4'),f.item('variant-5')];
  assert.ok(choices.some(item=>/File step/.test(item.label)));
  const retained=choices.find(item=>/Retained hop · r2 · iant-787/.test(item.label));
  assert.ok(retained);
  press('variant-0');press(retained.id);press('run');
  assert.match(f.page.title,/Counterfactual · Plate Runner · tick 1/);
  assert.match(f.page.description,/Historical .* Trial .* right, crawl/);
  press('event');assert.match(f.page.description,/landing/);
  press('variant');assert.match(f.page.title,/Retained hop/);
  press('seek');f.enter('17');assert.match(f.page.description,/jump, jumpHeld/);
  assert.deepEqual(writes,[]);
  press('retain');assert.match(f.page.description,/Retained on this device/);
  press('retain');
  assert.equal(writes.length,1);assert.match(writes[0],/^wf\.native-movement-trials\.v1\//);
  const kept=JSON.parse(values.get(writes[0]));
  assert.equal(kept.actions.length,97);
  assert.equal(kept.trials[1].component.revision.id,variant.id);
  assert.equal(values.get(key),JSON.stringify(variant));
  assert.equal(values.get('wf-local-save-v1'),text);
  press('back');press('latest');assert.match(f.page.title,/Plate Runner/);
  values.delete(key);
  f.show();await press('native-trials');
  assert.equal(f.item('latest'),undefined);
  press('kept');press('kept-0');press('variant');
  assert.match(f.page.title,/Retained hop/);
  assert.equal(selectedScene().text,text);
  assert.deepEqual(game.getState().actor,before);
  assert.deepEqual(game.getMovementSource(),component);
  assert.deepEqual(world.recorder.history.save(),history);
  assert.deepEqual(errors,[]);
});

test('stale file, keyboard visit and tick editors cannot revive analysis, start a comparison or retain it',async t=>{
  const f=setup(t),{press,deck,text,errors}=f;
  for(const id of ['native-analysis','native-trials']){
    f.show();const pending=press(id);
    selectSceneFile(text,'replacement.json');await pending;
    assert.equal(f.page.id,'dev-saved-work');
    f.show();const closed=press(id);deck.openApps();await closed;
    assert.equal(deck.pageId,null);
  }
  f.show();await press('native-trials');press('choose');press('variant-0');
  const staleRun=f.item('run').run;
  press('back');staleRun();assert.equal(f.page.id,'dev-native-trials');
  press('choose');press('run');
  const staleSave=f.item('retain').run;
  press('seek');const staleEdit=f.accept;
  deck.openApps();staleEdit();staleSave();
  assert.equal(deck.pageId,null);assert.deepEqual(f.writes,[]);
  assert.deepEqual(errors,[]);
});

test('a silently dropped write or replaced trial cannot be reported as retained evidence',async t=>{
  const f=setup(t),{press,errors,store,values,text}=f;
  const write=store.setItem;
  store.setItem=()=>{};
  await press('native-trials');press('choose');press('variant-0');press('run');
  press('retain');
  assert.match(errors.pop(),/could not be confirmed/);
  assert.equal(f.page.id,'dev-native-trajectory');assert.equal(values.size,0);
  store.setItem=write;
  press('retain');
  const [key,raw]=[...values][0],changed=JSON.parse(raw);
  changed.actions[0].mask=0;
  values.set(key,JSON.stringify(changed));
  press('back');press('kept');press('kept-0');
  assert.match(errors.pop(),/changed movement trial/);
  assert.equal(f.page.id,'dev-native-kept');
  assert.equal(selectedScene().text,text);
});

test('a missing legacy dependency and changed proof are navigable without inferring a new historical body',async t=>{
  const f=setup(t),{game,world,show,text,press}=f;
  const scene=JSON.parse(text),record=scene.sharedPlate.nativeRecording;
  record.exact.steps[15].proof='different';
  const before=game.getState().actor,history=world.recorder.history.save();
  show(JSON.stringify(scene));await press('native-analysis');
  assert.match(f.page.title,/tick 16 · diverged/);
  assert.match(f.page.description,/Verified prefix 1–15/);
  assert.match(f.page.content.textContent,/Pose agrees.*Cause unknown/);
  press('inputs');assert.match(f.page.content.textContent,/crawl/);
  press('environment');assert.match(f.page.content.textContent,/Replayed contact/);
  press('proof');assert.match(f.page.content.textContent,/different/);
  press('previous');assert.match(f.page.title,/tick 15 · agrees/);
  press('seek');f.enter('17');assert.match(f.page.title,/unavailable/);
  press('difference');assert.match(f.page.title,/tick 16/);
  press('back');await press('native-trials');assert.match(f.page.description,/through 15 of 15/);
  record.format='wf-courtyard-movement-1';delete record.exact;
  show(JSON.stringify(scene));assert.equal(f.item('native-trials'),undefined);
  await press('native-analysis');assert.match(f.page.title,/tick 1 · unavailable/);
  assert.match(f.page.content.textContent,/Missing v2/);
  assert.deepEqual(game.getState().actor,before);
  assert.deepEqual(world.recorder.history.save(),history);
  assert.deepEqual(f.errors,[]);
});

test('a valid comparison under a different interval label cannot replace the last result',async t=>{
  const archive=privateWorkStore({indexedDB:new IDBFactory()});
  const f=setup(t,archive),{press,errors,values}=f;
  await press('native-trials');press('choose');press('variant-0');press('run');
  await press('retain');
  const [row]=await archive.list('native-movement-trials');
  const text=await archive.get(row.key);
  values.set(row.key.replace('/1-99-','/2-99-'),text);
  await archive.add({...row,key:row.key.replace('/1-99-','/1-98-')},text,()=>true);
  press('back');press('choose');press('variant-0');press('variant-1');press('run');
  assert.match(f.page.title,/Spring Step/);
  press('back');await press('kept');
  for(const range of ['2-99','1-98']){
    const item=f.page.items.find(i=>i.label.startsWith('Ticks '+range+' '));
    await press(item.id);
    assert.equal(f.page.id,'dev-native-kept');
    assert.match(errors.pop(),/interval changed/);
  }
  press('back');press('latest');assert.match(f.page.title,/Spring Step/);
  press('back');await press('kept');
  await press(f.page.items.find(i=>i.label.startsWith('Ticks 1-99 ')).id);
  assert.match(f.page.title,/Plate Runner/);
  assert.equal(await archive.get(row.key),text);
  assert.deepEqual(errors,[]);
});

test('matching trial bytes indexed under a different source cannot confirm retention',async t=>{
  const archive=privateWorkStore({indexedDB:new IDBFactory()});
  const f=setup(t,archive),{press,errors}=f;
  await press('native-trials');press('choose');press('variant-0');press('run');await press('retain');
  const [row]=await archive.list('native-movement-trials'),text=await archive.get(row.key);
  await archive.remove(row.key,()=>true);
  await archive.add({...row,group:'different-source'},text,()=>true);
  f.show();await press('native-trials');press('choose');press('variant-0');press('run');
  await press('retain');
  assert.match(errors.pop(),/could not be confirmed/);
  assert.doesNotMatch(f.page.description,/Retained on this device/);
  assert.deepEqual(await archive.list(row.category,row.group),[]);
  assert.equal(await archive.get(row.key),text);
  assert.deepEqual(f.writes,[]);
});

test('the proof panel follows component changes and rejects callbacks from an earlier inspection page',async t=>{
  const f=setup(t),{game,world,show,press,errors}=f;
  game.setMovement('runner');game.step(4);game.setMovement('gravy');game.step(6);
  show(JSON.stringify(world.capture()));
  await press('native-analysis');
  assert.match(f.page.title,/tick 100 · unavailable/);
  press('proof');assert.match(f.page.content.textContent,/runner/);
  const previous=f.item('previous').run;
  press('interval');assert.match(f.page.title,/tick 104 · agrees/);
  assert.match(f.page.content.textContent,/gravy/);
  previous();
  assert.match(f.page.title,/tick 104 · agrees/);
  press('seek');const old=f.accept;
  f.enter('105');assert.match(f.page.title,/tick 105 · agrees/);
  press('next');assert.match(f.page.title,/tick 106 · agrees/);
  old();assert.match(f.page.title,/tick 106 · agrees/);
  assert.deepEqual(errors,[]);
});
test('large retained trials use the private archive beside player checkpoints, including a fresh visit',async t=>{
  const browser={indexedDB:new IDBFactory()},archive=privateWorkStore(browser);
  const f=setup(t,archive),{press,store,errors}=f;
  store.setItem=()=>{throw Error('player checkpoint owns the remaining space');};
  await press('native-trials');press('choose');press('variant-0');press('variant-1');press('run');
  await press('retain');
  assert.deepEqual(errors,[]);
  assert.match(f.page.description,/Retained on this device/);
  await press('retain');
  const rows=await archive.list('native-movement-trials');
  assert.equal(rows.length,1);
  assert.ok((await privateWorkStore(browser).get(rows[0].key)).includes('wf-native-movement-trials-1'));
  assert.equal(f.writes.length,0);
  f.show();await press('native-trials');await press('kept');await press('kept-0');
  assert.match(f.page.title,/Plate Runner/);press('variant');assert.match(f.page.title,/Spring/);
  assert.deepEqual(errors,[]);
});

test('delayed archive callbacks cannot reopen a comparison after departure or write under a different recording',async t=>{
  const archive=privateWorkStore({indexedDB:new IDBFactory()});
  let finish;
  const delayed={...archive,get:()=>new Promise(done=>{finish=done;})};
  const f=setup(t,delayed),{press,deck}=f;
  await press('native-trials');press('choose');press('variant-0');press('run');
  const pending=press('retain');
  assert.ok(finish);
  deck.openApps();finish(undefined);await pending;
  assert.equal(deck.pageId,null);assert.deepEqual(await archive.list('native-movement-trials'),[]);
  assert.deepEqual(f.errors,[]);
});
