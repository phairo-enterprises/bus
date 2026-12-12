import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';

function device(){
  const library=createPieceLibrary([],null);
  let raw=null;
  const storage={getItem:()=>raw,setItem:(_,text)=>{raw=text;}};
  const open=()=>createWorkshop({storage,library});
  const seed=open();
  seed.newPlate('First','first');seed.newPlate('Second','second');seed.select('first');
  const snapshot=()=>JSON.parse(raw);
  const row=id=>snapshot().documents.find(r=>r.document.id===id);
  return {open,storage,snapshot,row,replace:value=>{raw=value===null?null:JSON.stringify(value);}};
}

test('independent tabs preserve whole plate rows, drafts, history, provenance and active selection',async()=>{
  const store=device(),metadata=store.snapshot();
  metadata.sourceVersion='retained';
  const second=metadata.documents.find(r=>r.document.id==='second');
  second.extension={opaque:[3,4]};second.sources=['host'];
  store.replace(metadata);
  const a=store.open(),b=store.open();
  b.select('second');
  // A selection-only write in B cannot block the first edit in A.
  a.rename('First revised');a.vertexDraft.add();a.vertexDraft.set({coordinates:['-','2','0']});
  await a.publish({publish:async()=>({revision:4})},0);
  const first=store.row('first');
  b.rename('Second revised');b.vertexDraft.set({name:'Under construction'});
  assert.deepEqual(store.row('first'),first);
  assert.equal(store.snapshot().active,'second');
  assert.equal(store.snapshot().sourceVersion,'retained');
  assert.deepEqual(store.row('second').extension,second.extension);
  assert.deepEqual(store.row('second').sources,second.sources);
  const local=store.row('second');
  a.newPlate('Third','third');
  assert.deepEqual(store.row('second'),local);
  b.select('first');
  assert.equal(b.document.name,'First revised');assert.equal(b.revision,4);
  assert.deepEqual(b.vertexDraft.read().draft.coordinates,['-','2','0']);
  assert.ok(b.documents.some(d=>d.id==='third'));
  b.undo();assert.equal(b.document.name,'First');
  b.redo();assert.equal(b.document.name,'First revised');
  assert.deepEqual(store.row('second'),local);
  const fresh=store.open();fresh.select('second');
  assert.equal(fresh.vertexDraft.read().draft.name,'Under construction');
  fresh.undo();assert.equal(fresh.document.name,'Second');
});

test('missing, duplicate and unreadable concurrent rows fail closed without recreating removed work',()=>{
  for(const modify of [
    ()=>null,
    s=>({...s,documents:s.documents.filter(r=>r.document.id!=='second')}),
    s=>({...s,documents:[...s.documents,s.documents[0]]}),
    s=>({...s,documents:[...s.documents,{document:{id:'broken'}}]})
  ]){
    const store=device(),tab=store.open(),before=tab.document;
    const changed=modify(store.snapshot());
    store.replace(changed);
    assert.throws(()=>tab.rename('Unexpected'),/storage changed/);
    assert.equal(tab.document,before);assert.deepEqual(store.snapshot(),changed);
  }
});

test('a rejected or silently ignored save never advances the local selection, draft or undo anchor',()=>{
  for(const failure of [()=>{},()=>{throw Error('Quota exceeded');}]){
    const store=device(),tab=store.open(),before=tab.document;
    const original=store.snapshot(),write=store.storage.setItem;
    store.storage.setItem=failure;
    assert.throws(()=>tab.rename('Dropped'),/confirmed|Quota/);
    assert.throws(()=>tab.select('second'),/confirmed|Quota/);
    assert.equal(tab.vertexDraft.set({name:'Temporary'}).status,'memory');
    assert.equal(tab.document,before);assert.equal(tab.undoDepth,0);
    assert.deepEqual(store.snapshot(),original);
    store.storage.setItem=write;
    assert.equal(tab.vertexDraft.retry().status,'saved');
    assert.equal(store.open().vertexDraft.read().draft.name,'Temporary');
  }
});

test('an observed concurrent write during preparation or before readback prevents a false local success',()=>{
  for(const stage of ['prepare','readback']){
    const store=device(),tab=store.open(),before=tab.document;
    const replacement=store.snapshot();
    replacement.documents.find(r=>r.document.id==='first').document.name='Concurrent';
    const read=store.storage.getItem,write=store.storage.setItem;
    let reads=0;
    store.storage.getItem=()=>{
      if(stage==='prepare' && ++reads===2)store.replace(replacement);
      return read();
    };
    store.storage.setItem=(key,raw)=>{
      write(key,raw);
      if(stage==='readback')store.replace(replacement);
    };
    assert.throws(()=>tab.rename('Stale'),/storage changed|confirmed/);
    assert.equal(tab.document,before);assert.equal(tab.undoDepth,0);
    assert.deepEqual(store.snapshot(),replacement);
  }
});
