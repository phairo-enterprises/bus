import test from 'node:test';
import assert from 'node:assert/strict';
import {createMovementLibrary} from '../plate/component-traversal.js';
import {MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {IDBFactory} from 'fake-indexeddb';
import {createWorkspace} from '../plate/development-workspace.js';
import {movementWorkspaceOwners} from '../plate/workspace-movement.js';
import {movementMacros,newMovementMacro,playMovementMacro} from '../plate/movement-macro.js';
import {nativeVariant} from '../plate/native-movement-trials.js';

const selection={name:'Selected',origin:'janky',source:MOVEMENT_COMPONENTS.janky};
function device(){
  const rows=new Map();
  const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
  const workspace=(factory=null)=>createWorkspace({owners:movementWorkspaceOwners(storage),storage,factory});
  return {rows,storage,workspace,variants:createMovementLibrary(storage),macros:movementMacros(storage)};
}

test('variant import refuses a record inserted between the initial lookup and the write',()=>{
  const incoming=device().variants.saveVariant(selection);
  const target=device(),other={...incoming,name:'Other editor',revision:9};
  const key='wf.movement-variant.v1/'+encodeURIComponent(incoming.id);
  let reads=0;
  target.storage.getItem=k=>{
    if(k===key && ++reads===2)target.rows.set(k,JSON.stringify(other));
    return target.rows.get(k)??null;
  };
  assert.throws(()=>target.variants.importVariant(incoming),{code:'stale'});
  assert.deepEqual(target.variants.exportVariant(incoming.id),other);
});

test('variant discovery does not open collected presets or unrelated device data',()=>{
  const {variants,storage,rows}=device(),row=variants.saveVariant(selection);
  variants.install('gravy');
  rows.set('unrelated','private');
  const reads=[],get=storage.getItem;
  storage.getItem=k=>{reads.push(k);return get(k);};
  assert.deepEqual(variants.variants(),[row]);
  assert.deepEqual(reads,['wf.movement-variant.v1/'+row.id]);
});

const variantKey=id=>'movement-variant/'+id,macroKey=id=>'movement-macro/'+id;
const journal='max-development-restore-v1';
async function packet(source=device()){
  const {sourceDigest}=nativeVariant('gravy').component;
  const original=source.variants.saveVariant({name:'Start',source:MOVEMENT_COMPONENTS.gravy,
    origin:'gravy@'+sourceDigest,preset:'gravy'});
  const v=source.variants.saveVariant({...original,name:'Named Gravy'},'replace');
  const m=source.macros.save({...newMovementMacro('Route',v),
    sequence:[{action:'right',ticks:17},{action:'wait',ticks:3},{action:'dash-left',ticks:12}]});
  const keys=[variantKey(v.id),macroKey(m.id)];
  const text=await source.workspace().exportText(keys);
  return {v,m,keys,text};
}

test('a partial selection reopens with exact revision, preset, editable inputs and no implicit records',async()=>{
  const from=device(),to=device();
  from.variants.install('janky');
  from.variants.saveVariant({...selection,name:'Omitted variant'});
  from.macros.save({...newMovementMacro('Omitted macro','gravy'),sequence:[{action:'wait',ticks:1}]});
  from.rows.set('unrelated','private');
  const {v,m,keys,text}=await packet(from),data=JSON.parse(text);
  assert.equal(data.partial,true);
  assert.deepEqual(data.rows.map(r=>r.payload),[v,m]);
  assert.doesNotMatch(text,/Omitted|private/);
  const old=to.variants.saveVariant(selection),unselected=[...to.rows];
  const ws=to.workspace(),review=await ws.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),['add','add']);
  assert.deepEqual([...to.rows],unselected);
  const result=await ws.restore(review);
  assert.equal(result.partial,true);assert.equal(result.done,2);
  const variants=createMovementLibrary(to.storage),macros=movementMacros(to.storage);
  assert.deepEqual(variants.exportVariant(v.id),v);
  assert.deepEqual(nativeVariant(variants.exportVariant(v.id)),nativeVariant(v));
  assert.deepEqual(macros.open(m.id),m);
  assert.deepEqual(playMovementMacro(macros.open(m.id),v),playMovementMacro(m,'gravy'));
  assert.deepEqual(variants.exportVariant(old.id),old);
  const reopened=to.workspace();
  assert.equal(await reopened.exportText(keys),text);
  const again=await reopened.preview(text),prior=[...to.rows];
  assert.deepEqual(again.rows.map(r=>r.status),['same','same']);
  assert.equal((await reopened.restore(again)).skipped,2);
  assert.deepEqual([...to.rows],prior);
  const edit=variants.saveVariant({...v,name:'Next'},'replace');
  assert.equal(edit.revision,v.revision+1);
  const revised=macros.save({...m,sequence:[{action:'left',ticks:2}]},'replace',m);
  assert.equal(playMovementMacro(revised,edit).frames.length,3);
  assert.deepEqual(from.variants.exportVariant(v.id),v);
  assert.deepEqual(from.macros.open(m.id),m);
});

test('revision alone is a conflict and every choice is required before any mutation',async()=>{
  const {v,m,keys:[vk,mk],text}=await packet(),to=device(),ws=to.workspace();
  const existing=to.variants.importVariant({...v,revision:v.revision+4});
  const other=to.macros.save({...m,name:'Local'});
  const review=await ws.preview(text),before=[...to.rows];
  assert.deepEqual(review.rows.map(r=>r.status),['conflict','conflict']);
  assert.deepEqual(review.rows[0].choices,['keep','copy']);
  await assert.rejects(ws.restore(review,{[vk]:'copy'}),/conflict resolution/);
  await assert.rejects(ws.restore(review,{[vk]:'replace',[mk]:'keep'}),/conflict resolution/);
  assert.deepEqual([...to.rows],before);
  assert.equal((await ws.restore(review,{[vk]:'keep',[mk]:'keep'})).skipped,2);
  assert.deepEqual([...to.rows],before);
  const next=await ws.preview(text);
  await ws.restore(next,{[vk]:'keep',[mk]:'replace'});
  assert.deepEqual(to.variants.exportVariant(v.id),existing);
  assert.deepEqual(to.macros.open(other.id),m);
});

test('legacy files and ordinary Gravy-shaped sources preserve identity without equipping a preset',async()=>{
  const source=device(),to=device();
  const old={name:'Old file',speed:12,jump:80,gravity:3,color:'#112233'};
  source.rows.set('wf.movement-library.v1/file/imported',JSON.stringify(old));
  const plain=source.variants.importVariant(MOVEMENT_COMPONENTS.gravy);
  const selected=source.variants.variants();
  const text=await source.workspace().exportText(selected.map(r=>variantKey(r.id)));
  const ws=to.workspace();
  await ws.restore(await ws.preview(text));
  assert.deepEqual(to.variants.exportVariant('file/imported').source,old);
  assert.deepEqual(to.variants.exportVariant(plain.id),plain);
  assert.equal(nativeVariant(to.variants.exportVariant(plain.id)).component.preset,null);
  assert.throws(()=>newMovementMacro('Unauthorised',to.variants.exportVariant(plain.id)),/built-in/);
  assert.ok([...to.rows.keys()].every(k=>k===journal || k.startsWith('wf.movement-variant.v1/')));
});

test('validation rejects mismatched identities, revisions, digests and inactive payload extras before staging',async()=>{
  const {text}=await packet(),to=device(),ws=to.workspace();
  for(const damage of [
    (v,m)=>{m.id='0'.repeat(32);},v=>{v.revision=0;},v=>{v.source.name='Edited';},v=>{v.origin='wrong';},
    (v,m)=>{m.component.revision++;},(v,m)=>{m.environment.hz=60;},
    (v,m)=>{m.sequence[0].ticks=361;},(v,m)=>{m.frames=[{}];}
  ]){
    const packet=JSON.parse(text);
    damage(...packet.rows.map(row=>row.payload));
    await assert.rejects(ws.preview(JSON.stringify(packet)));
  }
  assert.equal(to.rows.size,0);
  assert.equal(await ws.pending(),null);
});

test('a macro-only packet never probes other owners or installs its source variant',async()=>{
  const source=device(),to=device(),{m}=await packet(source);
  const text=await source.workspace().exportText([macroKey(m.id)]);
  Object.defineProperty(to.storage,'length',{get(){assert.fail('Unexpected catalog scan');}});
  const get=to.storage.getItem;
  to.storage.getItem=k=>{
    assert.ok(k===journal || k==='max.movement-macro.v1/'+m.id,k);
    return get(k);
  };
  const ws=to.workspace();
  await ws.restore(await ws.preview(text));
  assert.deepEqual(to.macros.open(m.id),m);
  assert.equal(to.rows.size,2);
});

test('a late edit before acceptance prevents the earlier add and leaves no pending plan',async()=>{
  const {text,m,v}=await packet(),to=device(),ws=to.workspace();
  const review=await ws.preview(text);
  const rival=to.macros.save({...m,name:'Arrived during review'});
  await assert.rejects(ws.restore(review),/changed/);
  assert.equal(to.variants.openVariant(v.id),null);
  assert.deepEqual(to.macros.open(m.id),rival);
  assert.equal(await ws.pending(),null);
});

test('a failed journal stage touches neither owner and a changed later item blocks the entire resume',async()=>{
  const {text,m,v}=await packet(),to=device(),ws=to.workspace();
  const review=await ws.preview(text),set=to.storage.setItem;
  to.storage.setItem=(key,value)=>{if(key===journal)throw Error('Journal quota');set(key,value);};
  await assert.rejects(ws.restore(review),/Journal quota/);
  assert.equal(to.rows.size,0);
  to.storage.setItem=(key,value)=>{if(key!==journal)throw Error('Device quota');set(key,value);};
  await assert.rejects(ws.restore(review),/could not be confirmed/);
  assert.equal((await ws.pending()).done,0);
  to.storage.setItem=set;
  const late=to.macros.save({...m,name:'Later edit'});
  const restarted=to.workspace();
  await assert.rejects(restarted.resume(),/changed/);
  assert.equal(to.variants.openVariant(v.id),null);
  assert.equal((await restarted.pending()).partial,true);
  await restarted.discard();
  assert.equal(await restarted.pending(),null);
  assert.deepEqual(to.macros.open(m.id),late);
});

test('interruption after a copy commit reuses journaled ids and preserves both original histories',async()=>{
  const {v,m,text,keys:[vk,mk]}=await packet(),to=device(),ws=to.workspace();
  const local=to.variants.importVariant({...v,name:'Local',revision:8});
  const localMacro=to.macros.save({...m,name:'Local macro'});
  const set=to.storage.setItem;
  to.storage.setItem=(key,value)=>{
    if(key===journal && JSON.parse(value).status?.done===1)throw Error('Checkpoint interrupted');
    set(key,value);
  };
  await assert.rejects(ws.restore(await ws.preview(text),{[vk]:'copy',[mk]:'copy'}),/Checkpoint interrupted/);
  const {plan,status}=JSON.parse(to.rows.get(journal));
  const [vid,mid]=plan.map(row=>row.target);
  assert.equal(status.done,0);
  assert.notEqual(vid,v.id);assert.notEqual(mid,m.id);
  const copy={...v,id:vid};
  assert.deepEqual(to.variants.exportVariant(vid),copy);
  assert.equal(to.macros.open(mid),null);
  to.storage.setItem=set;
  const restarted=to.workspace(),done=await restarted.resume();
  assert.equal(done.partial,true);assert.equal(done.done,2);
  assert.equal(await restarted.pending(),null);
  assert.deepEqual(to.variants.exportVariant(v.id),local);
  assert.deepEqual(to.variants.exportVariant(vid),copy);
  assert.deepEqual(to.macros.open(m.id),localMacro);
  assert.deepEqual(to.macros.open(mid),{...m,id:mid});
  assert.equal(to.variants.variants().length,2);assert.equal(to.macros.list().length,2);
  assert.deepEqual(playMovementMacro(to.macros.open(mid),copy),playMovementMacro(m,v));
  const exported=await restarted.exportText([variantKey(vid),macroKey(mid)]);
  assert.deepEqual((await restarted.preview(exported)).rows.map(r=>r.status),['same','same']);
});

test('IndexedDB resumes only unfinished records after a failed macro write and a newer local variant edit',async()=>{
  const {v,m,text}=await packet(),to=device(),factory=new IDBFactory(),ws=to.workspace(factory);
  const set=to.storage.setItem;
  to.storage.setItem=(key,value)=>{
    if(key.startsWith('max.movement-macro.v1/'))throw Error('Quota');
    set(key,value);
  };
  await assert.rejects(ws.restore(await ws.preview(text)),/save failed/);
  assert.equal(to.rows.has(journal),false);
  const restarted=to.workspace(factory),state=await restarted.pending();
  assert.equal(state.done,1);assert.equal(state.total,2);assert.equal(state.partial,true);
  assert.deepEqual(to.variants.exportVariant(v.id),v);
  assert.equal(to.macros.open(m.id),null);
  to.storage.setItem=set;
  const edit=to.variants.saveVariant({...v,name:'Edited after checkpoint'},'replace');
  await assert.rejects(restarted.restore(await restarted.preview(text)),/pending/);
  const done=await restarted.resume();
  assert.equal(done.done,2);
  assert.deepEqual(to.variants.exportVariant(v.id),edit);
  assert.deepEqual(to.macros.open(m.id),m);
  assert.equal(await to.workspace(factory).pending(),null);
});

test('reviewed macro replacement cannot overwrite an edit between preflight and owner commit',async()=>{
  const {text,m,keys:[,mk]}=await packet(),to=device();
  const local=to.macros.save({...m,name:'Initial'});
  const owners=movementWorkspaceOwners(to.storage),macro=owners.find(o=>o.kind==='movement-macro');
  const put=macro.put,rival={...m,name:'Concurrent'};
  macro.put=(...args)=>{to.macros.save(rival,'replace',local);return put(...args);};
  const ws=createWorkspace({owners,storage:to.storage,factory:null});
  await assert.rejects(ws.restore(await ws.preview(text),{[mk]:'replace'}),/same identity/);
  assert.deepEqual(to.macros.open(m.id),rival);
  assert.equal((await ws.pending()).done,1);
  await assert.rejects(to.workspace().resume(),/changed/);
  assert.deepEqual(to.macros.open(m.id),rival);
});

test('missing readback during add or explicit replacement preserves prior bytes for a clean retry',async()=>{
  const {v,m,keys:[,mk],text}=await packet();
  for(const failVariant of [true,false]){
    const to=device(),ws=to.workspace(),prior=to.macros.save({...m,name:'Retained'});
    const {setItem,getItem}=to.storage;
    const fail=failVariant?'wf.movement-variant.v1/':'max.movement-macro.v1/';
    to.storage.setItem=(key,value)=>{
      setItem(key,value);
      if(!key.startsWith(fail))return;
      to.storage.setItem=setItem;
      to.storage.getItem=()=>{to.storage.getItem=getItem;return null;};
    };
    await assert.rejects(ws.restore(await ws.preview(text),{[mk]:'replace'}),/confirm/);
    assert.equal((await ws.pending()).done,failVariant?0:1);
    assert.equal(to.rows.get('max.movement-macro.v1/'+m.id),JSON.stringify(prior));
    assert.deepEqual(to.variants.openVariant(v.id),failVariant?null:v);
    await to.workspace().resume();
    assert.deepEqual(to.macros.open(m.id),m);
    assert.deepEqual(to.variants.exportVariant(v.id),v);
    assert.equal(await ws.pending(),null);
  }
});

test('a revision-only competitor during variant confirmation is neither rolled back nor accepted on resume',async()=>{
  const {text,v,m}=await packet(),to=device(),ws=to.workspace();
  const rival={...v,revision:v.revision+1},{setItem,getItem}=to.storage;
  to.storage.setItem=(key,value)=>{
    setItem(key,value);
    if(!key.startsWith('wf.movement-variant.v1/'))return;
    to.storage.getItem=()=>{
      to.storage.getItem=getItem;
      setItem(key,JSON.stringify(rival));
      throw Error('Read interrupted');
    };
  };
  await assert.rejects(ws.restore(await ws.preview(text)),/changed/);
  assert.equal((await ws.pending()).done,0);
  await assert.rejects(to.workspace().resume(),/changed/);
  assert.deepEqual(to.variants.exportVariant(v.id),rival);
  assert.equal(to.macros.open(m.id),null);
});

test('a legacy file arriving during an add cannot be hidden by a new variant key',async()=>{
  const source=device(),to=device();
  const file={name:'Old file',speed:12,jump:80,gravity:3},key='wf.movement-library.v1/file/imported';
  const v=source.variants.importVariant(file),other=JSON.stringify({...file,jump:82});
  const text=await source.workspace().exportText([variantKey(v.id)]);
  const owners=movementWorkspaceOwners(to.storage),variant=owners.find(o=>o.kind==='movement-variant');
  const put=variant.put,get=to.storage.getItem;
  variant.put=(...args)=>{
    let reads=0;
    to.storage.getItem=k=>{
      if(k.startsWith('wf.movement-variant.v1/') && ++reads===2)to.rows.set(key,other);
      return get(k);
    };
    return put(...args);
  };
  const ws=createWorkspace({owners,storage:to.storage,factory:null});
  await assert.rejects(ws.restore(await ws.preview(text)),/changed/);
  assert.equal(to.rows.get(key),other);
  assert.equal(to.variants.exportVariant(v.id).source.jump,82);
  assert.equal(to.rows.size,2);
});
