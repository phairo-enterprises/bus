import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {createWorkspace} from '../plate/development-workspace.js';
import {trialWorkspaceOwners} from '../plate/workspace-trials.js';
import {privateWorkStore} from '../plate/private-work-store.js';
import {compareNativeVariants,nativeTrialReference,readNativeTrials} from '../plate/native-movement-trials.js';
import {replayDigest} from '../plate/replay-digest.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {openNativeTrials} from '../plate/native-trial-commands.js';
import {MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {selectedScene,selectSceneFile} from '../world/scene-snapshots.js';

const category='native-movement-trials',journal='max-development-restore-v1';
const prefix='wf.native-movement-trials.v1/';
const key=id=>'native-trial/'+id;
function device(factory=null){
  const values=new Map(),reads=[];
  const storage={get length(){return values.size;},key:i=>[...values.keys()][i],
    getItem(k){reads.push(k);return values.get(k)??null;},setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
  const options={factory,storage};
  const archive=factory?privateWorkStore({indexedDB:factory}):null;
  const workspace=(scene=null)=>createWorkspace({...options,owners:trialWorkspaceOwners({...options,scene})});
  return {values,reads,storage,archive,factory,workspace,options};
}
function sample(t,direction='right'){
  const camera=()=>({rightX:1024,rightZ:0,invertedPitch:false});
  const game=createPlateGame(null,{cameraBasis:camera});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,assert.fail,{setTimeout,clearTimeout});
  game.press(direction);game.step(14);game.press('jump');game.step(4);
  game.press('jump',false);game.step(12);
  const scene=JSON.parse(JSON.stringify(world.capture()));
  scene.app.name='not-workspace-data';
  const source=structuredClone(MOVEMENT_COMPONENTS.spring);
  const variant={format:'max-movement-variant',version:1,id:'variant-7',name:'Earlier revision',
    revision:7,origin:'spring',source,sourceDigest:replayDigest(JSON.stringify(source))};
  const reference=nativeTrialReference(scene);
  function comparison(last,programs=['spring',variant]){
    const run=compareNativeVariants(scene,programs,{last}),text=JSON.stringify(run);
    const id=prefix+reference+'/'+run.first+'-'+run.last+'-'+replayDigest(text);
    return {id,text,run,entry:{key:id,category,group:reference}};
  }
  return {scene,game,world,reference,comparison};
}
async function keep(device,item){
  if(device.archive)await device.archive.add(item.entry,item.text,()=>true);
  else device.values.set(item.id,item.text);
}

test('only explicitly selected legacy trials transfer, without a scene or unrelated private work',async t=>{
  const source=device(),dest=device(new IDBFactory()),f=sample(t),other=sample(t,'left');
  const one=f.comparison(16),two=f.comparison(26),foreign=other.comparison(16);
  for(const item of [one,two,foreign])await keep(source,item);
  source.values.set('wf-scene-catalog-v2','unselected scene catalog');
  source.values.set('wf.movement-variant.v1/variant-7','newer local revision');
  const prior=[...source.values],actor=f.game.getState().actor,history=f.world.recorder.history.save();
  const ws=source.workspace(f.scene),list=await ws.list();
  assert.deepEqual(list.map(item=>item.id),[one.id,two.id]);
  assert.match(list[0].label,/requires original scene/);
  assert.ok(list[0].label.includes(f.reference.slice(0,12)));
  assert.deepEqual(source.reads,[]);
  await assert.rejects(ws.exportText([]),/Select/);
  await assert.rejects(ws.exportText([key(foreign.id)]),/selection changed/);
  const text=await ws.exportText([key(one.id)]),file=JSON.parse(text);
  assert.deepEqual(source.reads,[one.id]);assert.deepEqual([...source.values],prior);
  assert.equal(file.partial,true);assert.equal(file.rows.length,1);
  assert.deepEqual(file.rows[0].payload,{text:one.text,nativeRecording:f.scene.sharedPlate.nativeRecording});
  assert.doesNotMatch(text,/not-workspace-data|unselected scene catalog|newer local revision/);
  const receiver=dest.workspace(),review=await receiver.preview(text);
  assert.equal(review.rows[0].status,'add');assert.equal(review.partial,true);
  assert.deepEqual(await dest.factory.databases(),[]);assert.equal(dest.values.size,0);
  const result=await receiver.restore(review);
  assert.equal(result.done,1);assert.equal(result.partial,true);
  assert.deepEqual(await dest.archive.list(category),[one.entry]);
  assert.deepEqual(await receiver.list(),[]);
  assert.deepEqual(await dest.workspace(other.scene).list(),[]);
  const stored=await dest.archive.get(one.id);
  assert.equal(stored,one.text);
  assert.throws(()=>readNativeTrials(other.scene,stored),/original recording/);
  const reopened=readNativeTrials(f.scene,stored);
  assert.deepEqual(reopened,one.run);assert.equal(reopened.trials[1].component.revision.revision,7);
  const again=dest.workspace();
  assert.equal((await again.restore(await again.preview(text))).skipped,1);
  assert.equal(await again.pending(),null);
  assert.equal(await dest.workspace(f.scene).exportText([key(one.id)]),text);
  assert.equal(selectedScene(),null);assert.equal(dest.values.size,0);
  assert.deepEqual(f.game.getState().actor,actor);assert.deepEqual(f.world.recorder.history.save(),history);
});

test('a private archive exports exact bytes to a storage-only device and leaves other entries alone',async t=>{
  const source=device(new IDBFactory()),dest=device(),f=sample(t);
  const item=f.comparison(21),wrong='unrelated-private';
  item.text+='\r\n';
  item.id=item.entry.key=item.id.slice(0,-64)+replayDigest(item.text);
  await keep(source,item);
  await source.archive.add({key:wrong,category:'other',group:f.reference},'private notebook',()=>true);
  source.values.set(item.id,'different legacy value');
  dest.values.set('wf-local-save-v1','existing device scene');
  const sender=source.workspace(f.scene);
  assert.equal((await sender.list()).length,1);
  const text=await sender.exportText([key(item.id)]),ws=dest.workspace();
  assert.equal(source.reads.includes(item.id),false);
  assert.equal(await source.archive.get(wrong),'private notebook');
  assert.equal(source.values.get(item.id),'different legacy value');
  await ws.restore(await ws.preview(text));
  assert.equal(dest.values.get(item.id),item.text);
  assert.deepEqual(readNativeTrials(f.scene,dest.values.get(item.id)),item.run);
  assert.equal(dest.values.get('wf-local-save-v1'),'existing device scene');
  assert.equal(await dest.workspace(f.scene).exportText([key(item.id)]),text);
  assert.equal((await ws.preview(text)).rows[0].status,'same');
  assert.equal(selectedScene(),null);
});

test('a conflicting trial has only explicit keep and never mutates either store',async t=>{
  const f=sample(t),item=f.comparison(20),source=device();
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]);
  for(const factory of [null,new IDBFactory()]){
    const dest=device(factory),ws=dest.workspace();
    await keep(dest,{...item,text:'competing bytes'});
    const before=[...dest.values],review=await ws.preview(text);
    assert.equal(review.rows[0].status,'conflict');
    assert.deepEqual(review.rows[0].choices,['keep']);
    for(const choice of [undefined,'copy','replace']){
      await assert.rejects(ws.restore(review,{[key(item.id)]:choice}),/conflict resolution/);
    }
    const result=await ws.restore(review,{[key(item.id)]:'keep'});
    assert.equal(result.skipped,1);assert.equal(result.done,0);
    assert.deepEqual([...dest.values],before);
    if(factory)assert.equal(await dest.archive.get(item.id),'competing bytes');
    assert.equal(await ws.pending(),null);
  }
});

test('invalid bytes, another recording, an altered interval and forged replay evidence fail before staging',async t=>{
  const f=sample(t),other=sample(t,'left'),item=f.comparison(15),source=device(),dest=device(new IDBFactory());
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]),ws=dest.workspace();
  function rekey(entry,change){
    const run=JSON.parse(entry.payload.text);
    change(run);
    entry.payload.text=JSON.stringify(run);
    entry.id=prefix+run.reference+'/'+run.first+'-'+run.last+'-'+replayDigest(entry.payload.text);
  }
  for(const change of [
    row=>{row.payload.text+=' ';},
    row=>{row.payload.nativeRecording=other.scene.sharedPlate.nativeRecording;},
    row=>{row.id=row.id.replace('/1-15-','/1-14-');},
    row=>{row.id=row.id.replace(f.reference,other.reference);},
    row=>{row.payload.scene=f.scene;},
    row=>{delete row.payload.nativeRecording;},
    row=>rekey(row,run=>{run.trials[0].trajectory[1][1]++;}),
    row=>rekey(row,run=>{run.trials[1].component.revision.revision=0;}),
    row=>{
      const nativeRecording=row.payload.nativeRecording;
      nativeRecording.exact.steps[6].proof='changed';
      rekey(row,run=>{run.reference=nativeTrialReference({sharedPlate:{nativeRecording}});});
    }
  ]){
    const packet=JSON.parse(text);
    change(packet.rows[0]);
    await assert.rejects(ws.preview(JSON.stringify(packet)));
  }
  assert.equal(dest.values.size,0);assert.deepEqual(await dest.factory.databases(),[]);
  source.values.set(item.id,item.text+' ');
  await assert.rejects(source.workspace(f.scene).exportText([key(item.id)]),/bytes/);
});

test('a stale or superseded scene cannot lend evidence to a different recording',async t=>{
  const f=sample(t),other=sample(t,'left'),item=f.comparison(18),source=device();
  await keep(source,item);
  const stale=structuredClone(f.scene);
  stale.session.tick=item.run.last;
  await assert.rejects(source.workspace(stale).exportText([key(item.id)]),/beyond/);
  let current=f.scene;
  const get=source.storage.getItem;
  source.storage.getItem=id=>{current=other.scene;return get(id);};
  await assert.rejects(source.workspace(()=>current).exportText([key(item.id)]),/original native recording/);
  assert.equal(source.values.get(item.id),item.text);
});

test('a legacy edit after review and a competing private insert after preflight both survive',async t=>{
  const f=sample(t),item=f.comparison(19),source=device();
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]);
  const local=device(),ws=local.workspace(),review=await ws.preview(text);
  local.values.set(item.id,'other legacy edit');
  await assert.rejects(ws.restore(review),/changed/);
  assert.equal(local.values.get(item.id),'other legacy edit');assert.equal(await ws.pending(),null);
  for(const competingLegacy of [false,true]){
    const dest=device(new IDBFactory()),owners=trialWorkspaceOwners(dest.options),put=owners[0].put;
    owners[0].put=async(...args)=>{
      if(competingLegacy)dest.values.set(item.id,'later legacy edit');
      else await dest.archive.add(item.entry,'other private edit',()=>true);
      return put(...args);
    };
    const receiver=createWorkspace({...dest.options,owners});
    await assert.rejects(receiver.restore(await receiver.preview(text)),error=>
      competingLegacy?/changed/.test(error.message):error.name==='ConstraintError');
    assert.equal((await receiver.pending()).done,0);
    await assert.rejects(dest.workspace().resume(),/changed/);
    await receiver.discard();
    assert.equal(await dest.archive.get(item.id),competingLegacy?undefined:'other private edit');
    assert.equal(dest.values.get(item.id),competingLegacy?'later legacy edit':undefined);
  }
});

test('interrupted after a committed trial, recovery reuses its digest and finishes only the remaining record',async t=>{
  const f=sample(t),one=f.comparison(14),two=f.comparison(26),source=device(),dest=device();
  await keep(source,one);await keep(source,two);
  const text=await source.workspace(f.scene).exportText([key(one.id),key(two.id)]);
  const ws=dest.workspace(),set=dest.storage.setItem;
  let committed=0;
  dest.storage.setItem=(id,value)=>{
    if(id===one.id)committed++;
    if(id===journal && JSON.parse(value).status?.done===1)throw Error('Lost checkpoint');
    set(id,value);
  };
  await assert.rejects(ws.restore(await ws.preview(text)),/Lost checkpoint/);
  assert.equal((await ws.pending()).done,0);
  assert.equal(dest.values.get(one.id),one.text);assert.equal(dest.values.has(two.id),false);
  const restarted=dest.workspace();
  dest.storage.setItem=(id,value)=>{if(id===one.id)committed++;set(id,value);};
  const result=await restarted.resume();
  assert.equal(result.done,2);assert.equal(result.partial,true);assert.equal(committed,1);
  assert.equal(await restarted.pending(),null);assert.equal(dest.values.get(two.id),two.text);
  assert.deepEqual(readNativeTrials(f.scene,dest.values.get(two.id)),two.run);
});

test('legacy quota and silent loss leave the record recoverable without replacing a competing edit',async t=>{
  const f=sample(t),item=f.comparison(18),source=device();
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]);
  for(const silent of [true,false]){
    const dest=device(),ws=dest.workspace(),set=dest.storage.setItem;
    dest.storage.setItem=(id,value)=>{
      if(id!==item.id)return set(id,value);
      if(!silent)throw new DOMException('Trial storage full','QuotaExceededError');
    };
    await assert.rejects(ws.restore(await ws.preview(text)),/retained|storage full/);
    assert.equal((await ws.pending()).done,0);assert.equal(dest.values.has(item.id),false);
    dest.storage.setItem=set;
    if(silent){
      dest.values.set(item.id,'new edit');
      await assert.rejects(dest.workspace().resume(),/changed/);
      await ws.discard();assert.equal(dest.values.get(item.id),'new edit');
    }else{
      await dest.workspace().resume();
      assert.equal(dest.values.get(item.id),item.text);
    }
  }
});

test('an archive index quota aborts both trial writes and recovery keeps the original group',async t=>{
  const f=sample(t),item=f.comparison(19),source=device(),dest=device(new IDBFactory());
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]),ws=dest.workspace();
  const add=IDBObjectStore.prototype.add;
  const fault=t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    if(this.name==='entries' && args[0].key===item.id)throw new DOMException('Trial index full','QuotaExceededError');
    return add.apply(this,args);
  });
  await assert.rejects(ws.restore(await ws.preview(text)),/Trial index full/);
  fault.mock.restore();
  assert.equal((await ws.pending()).done,0);
  assert.deepEqual(await dest.archive.list(category),[]);assert.equal(await dest.archive.get(item.id),undefined);
  assert.equal(dest.values.size,0);
  await dest.workspace().resume();
  assert.deepEqual(await dest.archive.list(category,f.reference),[item.entry]);
  assert.equal(await dest.archive.get(item.id),item.text);assert.equal(await ws.pending(),null);
});

test('changed evidence in an interrupted plan blocks all remaining writes before replay',async t=>{
  const f=sample(t),one=f.comparison(12),two=f.comparison(25),source=device(),dest=device();
  await keep(source,one);await keep(source,two);
  const text=await source.workspace(f.scene).exportText([key(one.id),key(two.id)]),ws=dest.workspace();
  const set=dest.storage.setItem;
  dest.storage.setItem=(id,value)=>{if(id===one.id)throw Error('Offline');set(id,value);};
  await assert.rejects(ws.restore(await ws.preview(text)),/Offline/);
  dest.storage.setItem=set;
  const state=JSON.parse(dest.values.get(journal));
  state.plan[1].payload.nativeRecording.details[0][1]++;
  dest.values.set(journal,JSON.stringify(state));
  await assert.rejects(dest.workspace().resume(),/original recording/);
  assert.equal(dest.values.has(one.id),false);assert.equal(dest.values.has(two.id),false);
  assert.equal((await ws.pending()).done,0);
});

test('ordinary Saved work retains and reopens comparisons only after the matching scene is explicitly chosen',async t=>{
  const source=device(new IDBFactory()),dest=device(new IDBFactory()),f=sample(t),other=sample(t,'left');
  const {openDevelopmentCommands}=await import('../plate/development-commands.js');
  let page,visit=0;
  const ctx=device=>({nativeTrialArchive:device.archive,nativeTrialStorage:device.storage,
    show(next){page=next;visit++;},currentVisit(){const here=visit;return ()=>visit===here;},
    world:{canCapture:()=>false},pinsAvailable:()=>false});
  const press=id=>{
    const item=page.items.find(row=>row.id===id);
    assert.ok(item && !item.disabled,id);
    return item.run();
  };
  const workspace=d=>createWorkspace({...d.options,owners:trialWorkspaceOwners(d.options)});
  assert.equal(selectedScene(),null);
  // The selected working branch and the originally imported file may differ.
  const original=JSON.stringify(other.scene),branch=selectSceneFile(original,'source.json',f.scene);
  openNativeTrials(ctx(source),branch,()=>{});
  press('choose');press('variant-0');press('variant-1');press('run');await press('retain');
  const [entry]=await source.archive.list(category,f.reference);
  const bytes=await source.archive.get(entry.key);
  const sender=workspace(source),text=await sender.exportText([key(entry.key)]);
  assert.equal(JSON.parse(text).rows[0].payload.text,bytes);
  selectSceneFile(original,'another.json');
  const active=selectedScene(),receiver=workspace(dest);
  await receiver.restore(await receiver.preview(text));
  assert.equal(selectedScene(),active);assert.deepEqual(await receiver.list(),[]);
  openDevelopmentCommands(ctx(dest));await press('native-trials');await press('kept');
  assert.match(page.description,/No retained trials/);
  selectSceneFile(JSON.stringify(f.scene),'matching.json');
  assert.equal((await receiver.list())[0].id,entry.key);
  openDevelopmentCommands(ctx(dest));await press('native-trials');await press('kept');await press('kept-0');
  assert.match(page.title,/Spring Step.*tick 1/);
  press('next');press('variant');assert.match(page.title,/Teleport Only.*tick 2/);
  await press('retain');
  assert.deepEqual(await dest.archive.list(category),[entry]);
  assert.equal(await dest.archive.get(entry.key),bytes);assert.equal(dest.values.size,0);
});

test('a mismatched private index is an occupied key before any selected trial is added',async t=>{
  const f=sample(t),one=f.comparison(12),two=f.comparison(27),source=device(),dest=device(new IDBFactory());
  await keep(source,one);await keep(source,two);
  const text=await source.workspace(f.scene).exportText([key(one.id),key(two.id)]);
  const remnant={...two.entry,group:sample(t,'left').reference};
  await dest.archive.add(remnant,'outside the selected group',()=>true);
  const ws=dest.workspace(),review=await ws.preview(text);
  assert.deepEqual(review.rows.map(row=>row.status),['add','conflict']);
  await assert.rejects(ws.restore(review),/conflict resolution/);
  assert.equal(await dest.archive.get(one.id),undefined);assert.equal(await ws.pending(),null);
  const done=await ws.restore(review,{[key(two.id)]:'keep'});
  assert.equal(done.done,1);assert.equal(done.skipped,1);
  assert.equal(await dest.archive.get(one.id),one.text);
  assert.equal(await dest.archive.get(two.id),'outside the selected group');
  assert.deepEqual(await dest.archive.list(category,remnant.group),[remnant]);
});

test('an orphaned private original or index stays protected without copying unindexed bytes',async t=>{
  const f=sample(t),item=f.comparison(24),source=device();
  await keep(source,item);
  const text=await source.workspace(f.scene).exportText([key(item.id)]);
  for(const missing of ['entries','originals']){
    const dest=device(new IDBFactory());
    await keep(dest,item);
    const db=await new Promise((resolve,reject)=>{
      const open=dest.factory.open('max.private-work.v1',1);
      open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);
    });
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(missing,'readwrite');
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error);
        tx.objectStore(missing).delete(item.id);
      });
    }finally{db.close();}
    const ws=dest.workspace(),review=await ws.preview(text);
    assert.equal(review.rows[0].status,'conflict');
    await ws.restore(review,{[key(item.id)]:'keep'});
    assert.equal(await dest.archive.get(item.id),missing==='entries'?item.text:undefined);
    assert.deepEqual(await dest.archive.list(category),missing==='originals'?[item.entry]:[]);
    assert.equal(await ws.pending(),null);
  }
});

test('an invalid interval on an unselected legacy key cannot block a valid comparison',async t=>{
  const f=sample(t),item=f.comparison(18),source=device();
  await keep(source,item);
  const damaged=item.id.replace('/1-18-','/18-1-');
  source.values.set(damaged,'unselected damaged comparison');
  const ws=source.workspace(f.scene),text=await ws.exportText([key(item.id)]);
  assert.equal(JSON.parse(text).rows[0].id,item.id);
  assert.deepEqual(source.reads,[item.id]);
  assert.equal(source.values.get(damaged),'unselected damaged comparison');
});
