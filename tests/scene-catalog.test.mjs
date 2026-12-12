import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {sceneCatalog} from '../world/scene-catalog.js';
import {parseSceneSnapshot,selectedScene,selectSceneFile,selectCatalogScene} from '../world/scene-snapshots.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';

const snapshot=tick=>({format:'wf-plate-scene-1',app:{room:'world'},
  session:{format:'wf-plate-session-1',tick,actor:{x:tick,y:2,z:3}}});
const bytes=tick=>JSON.stringify(snapshot(tick),null,2);
function setup(factory){
  const records=new Map([['wf-local-save-v1',bytes(3)]]);
  const storage={getItem:key=>records.get(key),setItem:(k,v)=>records.set(k,v)};
  return {storage,open:()=>sceneCatalog({factory,storage,validate:parseSceneSnapshot})};
}
test('device migration, independent revisions and immutable source survive reopening IndexedDB',async()=>{
  const {storage,open}=setup(new IDBFactory());
  const original={text:'\uFEFF'+bytes(10),filename:'input.json'};
  const a=await open().save({name:'Morning',text:bytes(12),original});
  const b=await open().save({name:'Noon',text:bytes(17),sourceId:a.sourceId});
  const renamed=await open().rename(b.id,'Afternoon',b.version);
  await open().save({id:a.id,version:a.version,text:bytes(40)});
  assert.equal((await open().open()).tick,40);
  assert.equal((await open().open(b.id)).branch.session.tick,17);
  assert.equal((await open().open(a.id)).text,original.text);
  assert.equal((await open().open(b.id)).text,original.text);
  assert.equal((await open().open('legacy')).text,bytes(3));
  assert.equal(storage.getItem('wf-local-save-v1'),bytes(3));
  await assert.rejects(open().save({id:b.id,version:b.version,text:bytes(63)}),/another tab/);
  assert.deepEqual((await open().list()).map(r=>r.name),['Device save','Morning','Afternoon']);
  assert.equal(renamed.id,b.id);
  assert.ok((await open().list()).every(r=>!('text' in r || 'branch' in r)));
});
test('failed catalog writes preserve working scene, current selection and legacy slot',()=>{
  const {storage,open}=setup(null);
  const a=open().save({name:'First',text:bytes(4)});
  storage.setItem=()=>{throw Error('quota');};
  assert.throws(()=>open().save({id:a.id,version:a.version,text:bytes(9)}),/quota/);
  assert.throws(()=>open().rename(a.id,'Lost',a.version),/quota/);
  assert.equal(open().open().tick,4);
  assert.equal(open().open().name,'First');
  assert.equal(storage.getItem('wf-local-save-v1'),bytes(3));
});
test('Saved work keyboard saves, chooses, renames, resumes, and ignores a closed visit',async t=>{
  const {storage}=setup(null);
  for(const [key,value] of [['localStorage',storage],['indexedDB',new IDBFactory()]]){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  let page,submit,resumed,tick=16,visit=0;
  const ctx={show:next=>{page=next;visit++;},edit:(name,value,accept)=>{submit=accept;visit++;},
    currentVisit(){const id=visit;return ()=>id===visit;},resumeSnapshot:value=>resumed=value,
    world:{capture:()=>snapshot(tick),canCapture:()=>true},pinsAvailable:()=>false};
  const run=id=>page.items.find(x=>x.id===id).run();
  selectSceneFile(bytes(1),'raw.json');
  openDevelopmentCommands(ctx);
  run('save-as');await submit('First');
  const id=selectedScene().id;
  tick=28;
  run('save-as');await submit('Second');
  run('rename');await submit('Second scene');
  assert.equal(selectedScene().name,'Second scene');
  await run('choose');await run('scene-'+id);run('resume');
  assert.deepEqual(resumed,snapshot(16));
  assert.equal(selectedScene().text,bytes(1));
  const pending=run('open');visit++;await pending;
  assert.equal(selectedScene().id,id);
});

test('storage that discards a write never reports a confirmed scene or rename',()=>{
  const {storage,open}=setup(null);
  const a=open().save({name:'First',text:bytes(4)});
  storage.setItem=()=>{};
  assert.throws(()=>open().save({id:a.id,version:a.version,text:bytes(9)}),/confirmed/);
  assert.throws(()=>open().rename(a.id,'Lost',a.version),/confirmed/);
  assert.equal(open().open().tick,4);
  assert.equal(open().open().name,'First');
});

test('a superseded file chooser cannot replace the next import in the same keyboard visit',async t=>{
  let page,picker,finish,visit=0;
  const saved=Object.getOwnPropertyDescriptor(globalThis,'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>picker={click(){}}}});
  t.after(()=>saved?Object.defineProperty(globalThis,'document',saved):delete globalThis.document);
  const ctx={show:value=>{page=value;visit++;},currentVisit(){const n=visit;return ()=>n===visit;},
    world:{canCapture:()=>true},pinsAvailable:()=>false,toast:assert.fail};
  selectSceneFile(bytes(7),'initial.json');
  openDevelopmentCommands(ctx);
  function load(name,text){
    page.items.find(i=>i.id==='import').run();
    picker.files=[{name,text}];
    return picker.onchange();
  }
  const old=load('old.json',()=>new Promise(resolve=>finish=resolve));
  let release;
  const next=load('next.json',()=>new Promise(resolve=>release=resolve));
  finish(bytes(11));await old;
  release(bytes(14));await next;
  assert.equal(selectedScene().filename,'next.json');
  assert.equal(selectedScene().text,bytes(14));
});

test('a working dependency fork preserves the prior scene and rejects a competing source version',async()=>{
  for(const factory of [new IDBFactory(),null]){
    const {open}=setup(factory);
    const first=await open().save({name:'Prior',text:bytes(21)});
    const original={text:bytes(21),filename:'Prior.json'};
    const revision=await open().save({name:'After replacement',text:bytes(31),original,revisionOf:first});
    assert.notEqual(revision.id,first.id);
    assert.equal(revision.version,first.version+1);
    const before=await open().open(first.id),after=await open().open(revision.id);
    assert.equal(before.text,after.text);
    assert.equal(after.text,original.text);
    assert.equal(before.branch.session.tick,21);
    assert.equal(after.branch.session.tick,31);
    const changed=await open().rename(revision.id,'Concurrent',revision.version);
    const entries=await open().list();
    await assert.rejects(async()=>open().save({name:'Expired',text:bytes(32),original,sourceId:revision.sourceId,
      revisionOf:revision}),/another tab/);
    assert.deepEqual(await open().list(),entries);
    const next=await open().save({name:'Accepted',text:bytes(33),original,sourceId:changed.sourceId,revisionOf:changed});
    assert.equal(next.sourceId,revision.sourceId);
    assert.equal((await open().open(revision.id)).branch.session.tick,31);
    assert.equal((await open().open(next.id)).text,bytes(21));
    assert.equal((await open().open()).branch.session.tick,33);
  }
});

for(const durable of [false,true])test('reopened edits retain the selected original across a catalog change · '+(durable?'IndexedDB':'local'),async t=>{
  const original={text:'\uFEFF'+bytes(10)+'\r\n',filename:'Départ.json'};
  const prior=setup(durable?new IDBFactory():null);
  const entry=await prior.open().save({name:'Morning',text:bytes(12),original});
  const file=await prior.open().open(entry.id);
  const old=selectedScene();
  t.after(()=>selectCatalogScene(old??file));
  for(const [label,other] of [
    ['missing',null],['different bytes',{...original,text:bytes(10)}],
    ['different name',{...original,filename:'Afternoon.json'}],
    ['other source key',original],['same',original]
  ])await t.test(label,async t=>{
    const factory=durable?new IDBFactory():null;
    const {storage,open}=setup(factory);
    for(const [key,value] of [['localStorage',storage],['indexedDB',factory]]){
      const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
      Object.defineProperty(globalThis,key,{configurable:true,value});
      t.after(()=>descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key]);
    }
    if(other)await open().insert({id:file.id,version:file.version,name:file.name,work:bytes(12),tick:12,
      sourceId:label==='other source key'?'unrelated':file.sourceId,original:other});
    const before=await open().list();
    let page,submit,visit=0;
    const ctx={show:next=>{page=next;visit++;},edit:(name,value,accept)=>{submit=accept;visit++;},
      currentVisit(){const id=visit;return ()=>id===visit;},world:{capture:()=>snapshot(27),canCapture:()=>true},pinsAvailable:()=>false};
    const run=id=>page.items.find(item=>item.id===id).run();
    selectCatalogScene(file);openDevelopmentCommands(ctx);
    if(label==='other source key')await assert.rejects(async()=>run('save'),/original|source/i);
    if(other && label!=='same' && label!=='other source key'){
      await assert.rejects(async()=>run('save'),/original|source/i);
      await assert.rejects(async()=>open().save({name:'Revision',text:bytes(29),sourceId:file.sourceId,original,
        revisionOf:{id:file.id,version:file.version}}),/original|source/i);
    }
    run('save-as');
    if(label==='same'){
      await submit('Next');
      const saved=await open().open();
      assert.equal(saved.text,original.text);assert.equal(saved.filename,original.filename);
      assert.equal(saved.branch.session.tick,27);
      assert.equal(saved.sourceId,file.sourceId);assert.notEqual(saved.id,file.id);
      return;
    }
    await assert.rejects(async()=>submit('Next'),/original|source/i);
    assert.equal(selectedScene(),file);
    assert.deepEqual(await open().list(),before);
    if(other)assert.equal((await open().open(file.id)).branch.session.tick,12);
  });
});

test('the highest supported imported scene revision cannot silently lose optimistic concurrency',async()=>{
  for(const factory of [null,new IDBFactory()]){
    const {open}=setup(factory);
    const id='ceiling',version=Number.MAX_SAFE_INTEGER;
    await open().insert({id,version,name:'End',tick:12,work:bytes(12)});
    const before=await open().stage(id);
    await assert.rejects(async()=>open().save({id,version,text:bytes(19)}),/revision|version/i);
    await assert.rejects(async()=>open().rename(id,'Changed',version),/revision|version/i);
    assert.deepEqual(await open().stage(id),before);
  }
});
