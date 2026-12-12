import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {workshopPackage} from '../plate/workshop-package.js';

function editors(){
  let text=null;
  const storage={getItem:()=>text,setItem:(_,value)=>text=value};
  const open=()=>createWorkshop({library:createPieceLibrary([],null),storage});
  const one=open();
  one.newPlate('Home','west');one.vertexDraft.set({name:'Draft for original'});
  const file=(name,revision)=>JSON.stringify(workshopPackage({...one.document,name},revision),null,2)+'\n';
  return {one,two:open(),open,file,read:()=>text};
}

test('a replacement competing with a local edit carries its original, identity and detached draft through review and Undo',()=>{
  const {one,two,open,file}=editors();
  const incoming=file('Incoming',31);
  one.setBudget(400,300);
  two.importPlate(incoming,'replace');
  const review=open(),[choice]=review.alternatives;
  assert.equal(review.document.name,'Home');
  assert.equal(review.originalPlate,null);
  assert.equal(review.vertexDraft.read().mismatch,false);
  const comparison=review.compare(choice.id);
  assert.equal(comparison.unresolved,false);
  assert.equal(comparison.changes.find(c=>c.key==='source')?.alternative?.revision,31);
  review.resolve(choice.id,'combine');
  const local=open();
  assert.equal(local.document.name,'Incoming');
  assert.equal(local.document.vertexBudget,400);
  assert.equal(local.originalPlate,incoming);
  assert.deepEqual(local.exportPlate().origin,{id:'west',revision:31});
  assert.equal(local.vertexDraft.read().mismatch,true);
  assert.equal(local.revision,0);
  local.undo();
  const previous=open();
  assert.equal(previous.originalPlate,null);
  assert.equal(previous.exportPlate().origin,undefined);
  assert.equal(previous.document.name,'Home');
  assert.equal(previous.vertexDraft.read().mismatch,false);
  assert.equal(previous.vertexDraft.read().draft.name,'Draft for original');
  previous.redo();assert.equal(open().originalPlate,incoming);
  assert.equal(open().vertexDraft.read().mismatch,true);
});

test('two same-ID replacements retain both sources and require an explicit source choice',()=>{
  const {one,two,open,file,read}=editors(),a=file('Local',17),b=file('Remote',19);
  one.importPlate(a,'replace');two.importPlate(b,'replace');
  const review=open(),[choice]=review.alternatives,before=read();
  const compare=review.compare(choice.id,{name:'alternative'});
  assert.equal(compare.unresolved,true);
  assert.ok(compare.changes.some(c=>c.key==='source'&&c.conflict&&c.saved.revision===17&&c.alternative.revision===19));
  assert.throws(()=>review.resolve(choice.id,'combine',{name:'alternative'}),/conflict/);
  assert.equal(read(),before);
  review.resolve(choice.id,'alternative');
  assert.equal(open().originalPlate,b);assert.equal(open().exportPlate().origin.revision,19);
  review.undo();assert.equal(open().originalPlate,a);assert.equal(open().exportPlate().origin.revision,17);
  review.redo();assert.equal(open().originalPlate,b);assert.equal(open().revision,0);
});

test('byte-distinct imports with equal geometry remain separate alternatives',()=>{
  const {one,two,open,file}=editors(),a=file('Shared',21),b=file('Shared',28);
  one.importPlate(a,'replace');two.importPlate(b,'replace');
  const w=open(),[choice]=w.alternatives;
  assert.ok(choice);
  assert.ok(w.compare(choice.id).unresolved);
  w.resolve(choice.id,'combine',{source:'alternative'});assert.equal(open().originalPlate,b);
  w.undo();assert.equal(open().originalPlate,a);
  w.redo();assert.equal(open().originalPlate,b);
});

test('a late publish receipt cannot swallow a source-only Undo after accepting an import',async()=>{
  const {one,two,open,file}=editors(),a=file('Same',17),b=file('Same',18);
  one.importPlate(a,'replace');two.importPlate(b,'replace');
  const w=open();w.resolve(w.alternatives[0].id,'alternative');
  await open().publish({publish:async()=>({revision:2})},0);
  w.undo();
  const latest=open();
  assert.equal(latest.originalPlate,a);
  assert.equal(latest.revision,2);
  latest.redo();assert.equal(open().originalPlate,b);
});

test('independent extracted definitions expose the source and retain a reversible item link',()=>{
  const {one,open}=editors(),zero={x:0,y:0,z:0,turn:0};
  const p=one.place({name:'Step',parts:[{...zero,asset:'shape/box'}]},zero);
  const two=open();one.rename('Retained');
  const key=two.extract([p],'First part',[8,0,8]);
  const w=open(),[choice]=w.alternatives;
  const change=w.compare(choice.id).changes.find(c=>c.key==='items/'+key+'/source');
  assert.equal(change.alternative.refs[0].placement,p);
  w.resolve(choice.id,'combine');
  assert.deepEqual(w.inspectItem(key).source.anchor,[8,0,8]);
  w.undo();assert.throws(()=>w.inspectItem(key),/unavailable/);
  w.redo();assert.equal(open().inspectItem(key).source.refs[0].placement,p);
});
