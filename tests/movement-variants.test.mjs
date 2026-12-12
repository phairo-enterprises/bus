import test from 'node:test';
import assert from 'node:assert/strict';
import {createMovementLibrary} from '../plate/component-traversal.js';
import {compileMovement,MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {replayDigest} from '../plate/replay-digest.js';
function device(){
  const rows=new Map(),storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  return {rows,storage,open:()=>createMovementLibrary(storage)};
}
const base={name:'New jump',source:MOVEMENT_COMPONENTS.janky,origin:'janky'};
test('a different package revision requires a decision even with matching compiled movement',()=>{
  const {open,rows}=device(),lib=open(),local=lib.saveVariant(base);
  const incoming={...local,revision:7},before=[...rows];
  assert.throws(()=>lib.importVariant(JSON.stringify(incoming)),error=>
    error.code==='conflict' && error.existing.revision===local.revision);
  assert.deepEqual([...rows],before);
  const fork=lib.importVariant(incoming,'fork');
  assert.notEqual(fork.id,local.id);
  assert.deepEqual(fork.source,incoming.source);
  assert.deepEqual(lib.exportVariant(local.id),local);
  const replaced=lib.importVariant(incoming,'replace',local.revision);
  assert.equal(replaced.revision,local.revision+1);
  assert.deepEqual(open().importVariant(replaced),replaced);
  const raw=lib.importVariant(MOVEMENT_COMPONENTS.dicey);
  const revised=lib.importVariant({...raw.source,name:'Renamed'},'replace',raw.revision);
  assert.deepEqual(open().importVariant(revised.source),revised);
});
test('a named variant preserves native fields, source reference, independent identity and replay history',()=>{
  const {open}=device(),lib=open();
  assert.equal(lib.install('janky'),true);
  const first=lib.saveVariant(base),next=lib.saveVariant(base);
  assert.notEqual(first.id,next.id);assert.equal(first.revision,1);
  assert.equal(first.sourceDigest,replayDigest(JSON.stringify(first.source)));
  assert.deepEqual(compileMovement(first.source),compileMovement(base.source));
  assert.equal(compileMovement(first.source).paceEighths,12);
  const raw=JSON.stringify(lib.exportVariant(first.id)),reloaded=open();
  assert.deepEqual(reloaded.importVariant(raw),first);
  assert.deepEqual(device().open().importVariant(raw),first);
  assert.equal(reloaded.variants().length,2);assert.equal(reloaded.list().length,3);
  const edited=structuredClone(first);edited.source.script.at(-1)[1]=13;
  assert.throws(()=>lib.saveVariant(edited),e=>e.code==='conflict'&&e.existing.id===first.id);
  const changed=lib.saveVariant(edited,'replace');
  assert.equal(changed.id,first.id);assert.equal(changed.revision,2);
  assert.notEqual(changed.sourceDigest,first.sourceDigest);
  assert.equal(compileMovement(first.source).paceEighths,12);
  assert.throws(()=>reloaded.saveVariant(first,'replace'),{code:'stale'});
  assert.throws(()=>reloaded.importVariant(raw,'replace',1),{code:'stale'});
  const fork=reloaded.importVariant(raw,'fork');
  assert.notEqual(fork.id,first.id);assert.equal(fork.revision,1);
  assert.deepEqual(fork.source,first.source);assert.equal(fork.origin,first.origin);
  assert.equal(open().exportVariant(first.id).revision,2);
  assert.throws(()=>lib.importVariant(edited),/changed/);
});
test('earlier files, named variants and ranked presets stay distinct across import',()=>{
  const {open,rows}=device(),lib=open();
  const legacy={name:'Original',speed:12,jump:80,gravity:3,script:[['lift',2]],color:'#0000ff'};
  rows.set('wf.movement-library.v1/file/imported',JSON.stringify(legacy));
  assert.deepEqual(lib.variants()[0].source,legacy);
  assert.deepEqual(lib.importVariant(legacy).source,legacy);
  assert.equal(rows.size,1);
  const replacement={...legacy,jump:81};
  assert.throws(()=>lib.importVariant(replacement),{code:'conflict'});
  const saved=lib.importVariant(replacement,'replace',1);
  assert.equal(saved.revision,2);assert.deepEqual(open().variants(),[saved]);
  assert.equal(rows.get('wf.movement-library.v1/file/imported'),JSON.stringify(legacy));
  const dice=lib.importVariant(MOVEMENT_COMPONENTS.dicey);
  assert.equal(compileMovement(dice.source).puffCharges,10);
  const gravy=lib.importVariant(MOVEMENT_COMPONENTS.gravy);
  assert.equal(compileMovement(gravy.source).worldDrive,undefined);
  assert.equal(lib.install('gravy'),true);
  assert.equal(lib.list().filter(row=>row.source==='gravy').length,1);
});
test('quota, ignored writes and failed readback cannot claim retention or change the previous row',()=>{
  const {open,rows,storage}=device(),lib=open(),previous=lib.saveVariant(base);
  const original=storage.setItem,get=storage.getItem;
  const draft={...previous,name:'Failed'};
  for(const set of [()=>{throw Error('quota');},()=>{}]){
    storage.setItem=set;
    assert.throws(()=>lib.saveVariant(draft,'replace'),{code:'storage'});
    assert.throws(()=>lib.saveVariant(base),{code:'storage'});
    assert.deepEqual(open().variants(),[previous]);assert.equal(rows.size,1);
  }
  storage.setItem=(k,v)=>{original(k,v);storage.getItem=()=>{storage.getItem=get;throw Error('denied');};};
  assert.throws(()=>lib.saveVariant(draft,'replace'),{code:'storage'});
  storage.getItem=get;
  assert.deepEqual(open().variants(),[previous]);assert.equal(rows.size,1);
  storage.setItem=()=>{throw Error('quota');};
  assert.equal(lib.install('dicey'),false);
  assert.equal(lib.list().find(row=>row.source==='dicey').sessionOnly,true);
  assert.deepEqual(open().list(),[previous]);
});
test('temporary stale or missing readback restores a failed draft without overwriting a competing writer',()=>{
  for(const mode of ['stale','missing','competing','new']){
    const {storage,open,rows}=device(),lib=open();
    const first=lib.saveVariant(base);
    const raw=JSON.stringify(first),other=JSON.stringify({...first,name:'Other writer',revision:2});
    const set=storage.setItem,get=storage.getItem;
    storage.setItem=(key,value)=>{
      set(key,value);
      storage.setItem=set;
      storage.getItem=k=>{
        storage.getItem=get;
        if(mode==='competing'){set(key,other);throw Error('Temporary read error');}
        return mode==='stale'?raw:null;
      };
    };
    assert.throws(()=>mode==='new'?lib.saveVariant(base):lib.saveVariant({...first,name:'New draft'},'replace'));
    assert.deepEqual([...rows.values()],[mode==='competing'?other:raw],mode);
  }
});
