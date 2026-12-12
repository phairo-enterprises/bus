import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IDBFactory} from 'fake-indexeddb';
import {sceneCatalog} from '../world/scene-catalog.js';
import {parseSceneSnapshot,selectedScene} from '../world/scene-snapshots.js';
import {createWorkspace} from '../plate/development-workspace.js';
import {sceneWorkspaceOwners} from '../plate/workspace-scenes.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';

const catalogKey='wf-scene-catalog-v2',journal='max-development-restore-v1';
const classic=readFileSync(new URL('./fixtures/classic-claim-scene.json',import.meta.url),'utf8');
const original={filename:'Départ – 先.json',text:'\uFEFF'+classic.replace(/\r?\n/g,'\r\n')+'\r\n'};
function native(tick){
  return '\uFEFF'+JSON.stringify({format:'wf-plate-scene-1',app:{room:'world'},
    session:{format:'wf-plate-session-1',tick,actor:{x:tick,y:2,z:3}}},null,2)+'\r\n';
}
function device(factory=null){
  const rows=new Map(),storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  const options={factory,storage};
  const catalog=makeId=>sceneCatalog({...options,validate:parseSceneSnapshot,makeId});
  const workspace=()=>createWorkspace({...options,owners:sceneWorkspaceOwners(options)});
  return {rows,storage,catalog,options,workspace};
}

test('an intervening storage-only catalog edit survives an attempted add',()=>{
  const {catalog,storage,rows}=device(),book=catalog();
  const first=book.save({name:'Before',text:native(5)});
  const read=storage.getItem;
  storage.getItem=key=>{
    const raw=read(key);
    if(key===catalogKey){
      storage.getItem=read;
      catalog().rename(first.id,'Other editor',first.version);
    }
    return raw;
  };
  assert.throws(()=>book.save({name:'Stale add',text:native(6)}),/changed/);
  assert.equal(book.open().name,'Other editor');
  assert.equal(JSON.parse(rows.get(catalogKey)).directory.rows.length,1);
});

const key=id=>'scene/'+id;
async function pair(device){
  const ids=['morning','evening'],book=device.catalog(()=>ids.shift());
  const a=await book.save({name:'Morning',text:native(21),original});
  const b=await book.save({name:'Evening',text:classic,sourceId:a.sourceId});
  await book.rename(b.id,'Evening replay',b.version);
  await book.save({id:a.id,version:a.version,text:native(23)});
  return device.workspace().exportText(idsForPair());
}
const idsForPair=()=>[key('morning'),key('evening')];

test('selection and preview are read-only even before catalog creation or legacy migration',async()=>{
  const source=device(),text=await pair(source);
  for(const factory of [null,new IDBFactory()]){
    const dest=device(factory),legacy=native(6);
    dest.rows.set('wf-local-save-v1',legacy);
    const ws=dest.workspace(),prior=[...dest.rows];
    assert.deepEqual((await ws.list()).map(r=>r.id),['legacy']);
    const saved=JSON.parse(await ws.exportText([key('legacy')]));
    assert.equal(saved.rows[0].payload.work,legacy);
    const preview=await ws.preview(text);
    assert.deepEqual(preview.rows.map(r=>r.status),['add','add']);
    assert.deepEqual([...dest.rows],prior);
    if(factory)assert.deepEqual(await factory.databases(),[]);
    assert.equal(selectedScene(),null);
    const done=await ws.restore(preview);
    assert.equal(done.partial,true);assert.equal(done.done,2);
    assert.equal((await dest.catalog().open()).id,'legacy');
    assert.equal(dest.rows.get('wf-local-save-v1'),legacy);
  }
});

test('normal readers reopen shared originals, exact native and classic work and subsequent edits',async t=>{
  const source=device(new IDBFactory()),dest=device(new IDBFactory());
  const basis=()=>({rightX:1024,rightZ:0,invertedPitch:false});
  const game=createPlateGame(null,{cameraBasis:basis});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,basis,()=>{},{localStorage:source.storage,setTimeout,clearTimeout});
  game.press('right');game.step(15);game.press('right',false);game.step(7);
  const recorded=world.capture(),live=game.getState().actor;
  const working='\uFEFF'+JSON.stringify(recorded,null,1)+'\r\n';
  const book=source.catalog(),a=await book.save({name:'First',text:working,original});
  const b=await book.save({name:'Second',text:classic,sourceId:a.sourceId});
  const revised=await book.rename(a.id,'Edited native',a.version);
  await book.save({name:'Do not export',text:native(99)});
  const selected=[key(a.id),key(b.id)],text=await source.workspace().exportText(selected);
  assert.doesNotMatch(text,/Do not export/);
  const current=await dest.catalog().save({name:'Existing latest',text:native(3)});
  const ws=dest.workspace(),review=await ws.preview(text);
  assert.equal(review.partial,true);
  await ws.restore(review);
  const reopened=dest.catalog(),first=await reopened.open(a.id),second=await reopened.open(b.id);
  assert.equal((await reopened.open()).id,current.id);
  assert.equal(first.version,revised.version);
  assert.equal(first.sourceId,second.sourceId);assert.equal(first.sourceId,a.sourceId);
  assert.equal(first.filename,original.filename);
  assert.equal(first.text,original.text);assert.equal(second.text,original.text);
  assert.equal((await reopened.stage(a.id)).work,working);
  assert.equal((await reopened.stage(b.id)).work,classic);
  const frame=createSavedSceneRecording(first.branch).inspect(22);
  assert.equal(frame.mode,'exact');
  assert.deepEqual(frame,createSavedSceneRecording(recorded).inspect(22));
  assert.equal(createSavedSceneRecording(second.branch).inspect(121).mode,'exact');
  assert.deepEqual(game.getState().actor,live);assert.equal(selectedScene(),null);
  const again=dest.workspace();
  assert.equal(await again.exportText(selected),text);
  assert.equal((await again.restore(await again.preview(text))).skipped,2);
  assert.equal(await again.pending(),null);
  const saved=await reopened.save({id:first.id,version:first.version,text:native(30)});
  assert.equal(saved.version,first.version+1);assert.equal((await reopened.open(first.id)).text,original.text);
  assert.equal((await reopened.open(second.id)).branch.session.tick,136);
});

test('only the chosen working save and original are read, and invalid or duplicate rows cannot be staged',async()=>{
  const source=device(),dest=device(),book=source.catalog();
  const a=book.save({name:'Chosen',text:native(7),original});
  assert.throws(()=>book.save({name:'Unavailable',text:native(3),sourceId:'missing'}),/Missing original/);
  const broken=book.save({name:'Unavailable',text:native(3),original});
  const state=JSON.parse(source.rows.get(catalogKey));
  delete state['original/'+broken.sourceId];
  source.rows.set(catalogKey,JSON.stringify(state));
  const text=await source.workspace().exportText([key(a.id)]),ws=dest.workspace();
  await assert.rejects(source.workspace().exportText([key(broken.id)]),/Missing original/);
  assert.equal(JSON.parse(text).rows.length,1);
  for(const change of [
    rows=>rows.push(rows[0]),rows=>{rows[0].payload.work='{}';},
    rows=>{rows[0].payload.original.text='\uFEFFbad';},rows=>{delete rows[0].payload.original;},
    rows=>{rows[0].payload.id='wrong';},rows=>{rows[0].payload.version=0;},rows=>{rows[0].payload.tick++;}
  ]){
    const packet=JSON.parse(text);
    change(packet.rows);
    await assert.rejects(ws.preview(JSON.stringify(packet)));
  }
  assert.equal(dest.rows.size,0);assert.equal(await ws.pending(),null);
});

test('a partial import reserves the original shared by an omitted sibling',async()=>{
  const source=device(),dest=device();
  await pair(source);
  const text=await source.workspace().exportText([key('evening')]),ws=dest.workspace();
  await ws.restore(await ws.preview(text));
  const book=dest.catalog(()=>'morning');
  assert.equal(book.stage('morning'),null);
  assert.throws(()=>book.save({name:'Later',text:native(35),
    original:{filename:'new.json',text:native(2)}}),/Duplicate/);
  assert.equal(book.open('evening').text,original.text);
  assert.equal(await dest.workspace().exportText([key('evening')]),text);
});

test('keep and copy are explicit, and a committed copy resumes once with its shared original',async()=>{
  const source=device(),text=await pair(source),dest=device(),ws=dest.workspace();
  const book=dest.catalog(()=>'morning'),local={filename:'local.json',text:native(1)};
  book.save({name:'Local',text:native(100),original:local});
  const before=[...dest.rows],review=await ws.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),['conflict','add']);
  assert.deepEqual(review.rows[0].choices,['keep','copy']);
  await assert.rejects(ws.restore(review),/conflict resolution/);
  await assert.rejects(ws.restore(review,{[key('morning')]:'replace'}),/conflict resolution/);
  const solo=await source.workspace().exportText([key('morning')]);
  assert.equal((await ws.restore(await ws.preview(solo),{[key('morning')]:'keep'})).skipped,1);
  assert.deepEqual([...dest.rows],before);

  const set=dest.storage.setItem;
  dest.storage.setItem=(k,v)=>{
    if(k===journal && JSON.parse(v).status?.done===1)throw Error('Checkpoint lost');
    set(k,v);
  };
  await assert.rejects(ws.restore(review,{[key('morning')]:'copy'}),/Checkpoint lost/);
  const {plan,status}=JSON.parse(dest.rows.get(journal)),copy=plan[0].target;
  assert.equal(status.done,0);assert.notEqual(copy,'morning');
  assert.equal(book.open(copy).version,2);assert.equal(book.stage('evening'),null);
  dest.storage.setItem=set;
  assert.equal((await dest.workspace().resume()).done,2);
  assert.equal(await ws.pending(),null);assert.equal(book.list().length,3);
  assert.equal(book.open().id,'morning');assert.equal(book.open().text,local.text);
  const first=book.open(copy),second=book.open('evening');
  assert.equal(first.sourceId,second.sourceId);assert.notEqual(first.sourceId,'morning');
  assert.equal(first.text,original.text);assert.equal(second.text,original.text);
  assert.equal(book.stage(copy).sourceId,'morning');
  assert.deepEqual((await ws.preview(text)).rows.map(r=>r.status),['conflict','same']);
});

test('IndexedDB quota aborts just the failed record and resume preserves an edited completed scene',async t=>{
  const text=await pair(device()),dest=device(new IDBFactory()),ws=dest.workspace();
  const {IDBObjectStore}=await import('fake-indexeddb'),put=IDBObjectStore.prototype.put;
  const fault=t.mock.method(IDBObjectStore.prototype,'put',function(value,id){
    if(this.name==='scenes' && id==='work/evening')throw new DOMException('Scene quota','QuotaExceededError');
    return put.call(this,value,id);
  });
  await assert.rejects(ws.restore(await ws.preview(text)),/Scene quota/);
  fault.mock.restore();
  assert.equal((await ws.pending()).done,1);
  const book=dest.catalog();
  assert.equal(await book.stage('evening'),null);
  await book.rename('morning','Newer',2);
  const done=await dest.workspace().resume();
  assert.equal(done.partial,true);assert.equal(done.done,2);
  const first=await book.open('morning'),second=await book.open('evening');
  assert.equal(first.version,3);assert.equal(first.name,'Newer');
  assert.equal(second.text,original.text);assert.equal(second.sourceId,first.sourceId);
  assert.equal(await ws.pending(),null);
});

test('storage quota leaves the catalog intact and a pending later conflict stops the whole remainder',async()=>{
  const text=await pair(device()),dest=device(),ws=dest.workspace();
  dest.catalog(()=>'old').save({name:'Existing',text:native(1)});
  const before=dest.rows.get(catalogKey),set=dest.storage.setItem;
  dest.storage.setItem=(k,v)=>{
    if(k===catalogKey)throw new DOMException('Storage quota','QuotaExceededError');
    set(k,v);
  };
  await assert.rejects(ws.restore(await ws.preview(text)),/Storage quota/);
  assert.equal(dest.rows.get(catalogKey),before);assert.equal((await ws.pending()).done,0);
  dest.storage.setItem=set;
  const book=dest.catalog(()=>'evening');
  book.save({name:'Competing',text:native(40)});
  const changed=dest.rows.get(catalogKey);
  await assert.rejects(dest.workspace().resume(),/changed/);
  assert.equal(book.stage('morning'),null);assert.equal(book.open().name,'Competing');
  await ws.discard();
  assert.equal(await ws.pending(),null);assert.equal(dest.rows.get(catalogKey),changed);
});

test('an IndexedDB edit after workspace preflight wins at the scene transaction boundary',async()=>{
  const text=await pair(device()),dest=device(new IDBFactory());
  const owners=sceneWorkspaceOwners(dest.options),put=owners[0].put;
  owners[0].put=async(...args)=>{
    await dest.catalog(()=>args[0]).save({name:'Other tab',text:native(50)});
    return put(...args);
  };
  const ws=createWorkspace({...dest.options,owners});
  await assert.rejects(ws.restore(await ws.preview(text)),/changed/);
  assert.equal((await ws.pending()).done,0);
  await assert.rejects(dest.workspace().resume(),/changed/);
  const book=dest.catalog();
  assert.equal((await book.open('morning')).name,'Other tab');
  assert.equal(await book.stage('evening'),null);
});

test('default workspace storage keeps an existing device save and reopens a plain scene through Saved work',async t=>{
  const source=device(),dest=device(new IDBFactory());
  source.catalog(()=>'plain').save({name:'Plain',text:classic});
  const text=await source.workspace().exportText([key('plain')]);
  dest.rows.set('wf-local-save-v1',native(8));
  for(const [name,value] of [['localStorage',dest.storage],['indexedDB',dest.options.factory]]){
    const previous=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>previous?Object.defineProperty(globalThis,name,previous):delete globalThis[name]);
  }
  const ws=createWorkspace({owners:sceneWorkspaceOwners()});
  await ws.restore(await ws.preview(text));
  assert.equal((await dest.catalog().open()).id,'legacy');
  assert.equal(selectedScene(),null);
  const {openDevelopmentCommands}=await import('../plate/development-commands.js');
  let page,resumed;
  const ctx={show:next=>{page=next;},currentVisit:()=>()=>true,resumeSnapshot:value=>{resumed=value;},
    world:{canCapture:()=>false},pinsAvailable:()=>false};
  const run=id=>page.items.find(item=>item.id===id).run();
  openDevelopmentCommands(ctx);
  await run('choose');await run('scene-plain');run('resume');
  assert.equal(selectedScene().text,classic);assert.equal(selectedScene().filename,'Plain.json');
  assert.deepEqual(resumed,parseSceneSnapshot(classic));
  assert.equal(createSavedSceneRecording(resumed).inspect(121).mode,'exact');
});
