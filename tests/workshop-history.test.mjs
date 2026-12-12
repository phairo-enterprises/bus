import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop,workshopKey} from '../plate/plate-workshop.js';
import {workshopPackage} from '../plate/workshop-package.js';

const library=createPieceLibrary([],null),pose={x:150,y:10,z:270,turn:2};
const triangle={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const detail={vertices:[...triangle.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};
const box=library.entries.find(entry=>entry.id==='shape/box');

function device(){
  let raw,blocked=false;
  const storage={getItem:()=>raw,setItem:(k,v)=>{if(blocked)throw Error('Storage full');raw=v;}};
  return {open:()=>createWorkshop({storage,library}),fail:value=>{blocked=value;},
    load:value=>{raw=JSON.stringify(value);},get raw(){return raw;}};
}
function depth(editor){
  return [editor.undoDepth,editor.redoDepth,editor.canUndo,editor.canRedo];
}

test('persisted edits undo and redo in exact order including tints, grouping, both meshes and IDs',()=>{
  const store=device(),w=store.open();
  const states=[structuredClone(w.document)],record=()=>states.push(structuredClone(w.document));
  const a=w.place(box,pose);record();
  const b=w.place(box,{...pose,x:330});record();
  w.move([a,b],{...pose,x:280,turn:3});record();
  w.recolor([a,b],0xca63c4);record();
  const group=w.compile([a,b],'Arch');record();
  const children=w.decompile([group]);record();
  w.remove([children[1]]);record();
  const mesh=w.placeMesh('Plaza',triangle,pose,0xccaabb);record();
  w.attachDetail([mesh],detail);record();
  w.replaceMesh([mesh],{...triangle,faces:[[0,2,1]]});record();
  w.setBudget(550,258);record();
  w.subscribePlate('Local stage');record();
  assert.deepEqual(depth(w),[12,0,true,false]);
  const projected=w.projected();
  for(let i=states.length-2;i>=0;i--){
    const reader=store.open();reader.undo();
    assert.deepEqual(reader.document,states[i]);
    assert.equal(reader.undoDepth,i);assert.equal(reader.redoDepth,states.length-i-1);
  }
  assert.deepEqual(depth(store.open()),[0,12,false,true]);
  for(let i=1;i<states.length;i++){
    const reader=store.open();reader.redo();
    assert.deepEqual(reader.document,states[i]);
  }
  assert.deepEqual(store.open().projected(),projected);
  assert.equal(store.open().projected().find(row=>row.placement===mesh).detail.faces.length,2);
});

test('branching clears only the active redo stack, no-op saves keep history, failed storage changes nothing',()=>{
  const store=device(),w=store.open();
  w.newPlate('First','first');const id=w.place(box,pose);
  w.move([id],{...pose,x:350});w.recolor([id],0xff00cc);w.undo();
  const first=w.document;
  w.newPlate('Second','second');
  const other=w.placeMesh('Triangle',triangle,pose,0x765432);
  w.attachDetail([other],detail);w.undo();
  w.select('first');
  assert.deepEqual(depth(w),[2,1,true,true]);
  w.rename('First');
  const raw=store.raw;
  assert.throws(()=>w.move([id],{...pose,z:2**26}),{message:'Use integer X, height and Z within ±33554432.'});
  assert.equal(w.document,first);
  assert.deepEqual(depth(w),[2,1,true,true]);
  assert.equal(store.raw,raw);
  assert.throws(()=>w.rename(''),{message:'name · Use a plate name of 1–64 characters.'});
  assert.equal(w.document,first);
  assert.deepEqual(depth(w),[2,1,true,true]);
  assert.equal(store.raw,raw);
  store.fail(true);
  for(const operation of [()=>w.undo(),()=>w.redo(),()=>w.remove([id]),()=>w.select('second'),
    ()=>w.newPlate('Third','third'),()=>w.importPlate(JSON.stringify(workshopPackage({...first,name:'Replacement'})),'replace')]){
    assert.throws(operation,/Storage full/);
    assert.equal(w.document,first);
    assert.deepEqual(depth(w),[2,1,true,true]);
    assert.equal(store.raw,raw);
  }
  store.fail(false);
  w.remove([id]);
  assert.deepEqual(depth(w),[3,0,true,false]);
  w.redo();assert.equal(w.document.placements.length,0);
  w.select('second');
  const copy=store.open();assert.deepEqual(depth(copy),[1,1,true,true]);
  copy.redo();
  assert.deepEqual(copy.projected().find(p=>p.placement===other).detail,detail);
  copy.select('first');assert.deepEqual(depth(copy),[3,0,true,false]);
});

test('a replacement or remote revision resets stale history, host receipts remain outside undo',async()=>{
  const store=device(),w=store.open();
  w.newPlate('Initial','plate');w.place(box,pose);
  const sent=w.document;
  const pending=Promise.withResolvers();
  const receipt=w.publish({publish:()=>pending.promise},0);
  w.rename('Pending edit');pending.resolve({revision:5});
  assert.equal((await receipt).hasLaterEdits,true);
  w.undo();
  assert.deepEqual(w.document,sent);
  w.undo();
  assert.deepEqual(depth(w),[0,2,false,true]);
  assert.equal(w.revision,5);
  const published=JSON.parse(store.raw).documents.find(row=>row.document.id==='plate');
  assert.equal(published.committed,workshopKey(JSON.stringify(sent)));
  w.redo();
  const remote={...sent,name:'New host revision'};
  w.replaceRemote({plates:[{id:'plate',owned:true,revision:6,document:remote}]});
  assert.deepEqual(depth(w),[0,0,false,false]);
  assert.deepEqual(w.document,remote);
  w.rename('Local');
  const text=JSON.stringify(workshopPackage(sent,52));
  w.importPlate(text,'replace');
  assert.equal(w.revision,6);
  assert.deepEqual(depth(w),[0,0,false,false]);
  w.rename('Local v2');w.undo();
  assert.deepEqual(w.document,sent);
  assert.equal(w.importPlate(text).status,'unchanged');
  assert.deepEqual(depth(store.open()),[0,1,false,true]);
  assert.equal(store.open().originalPlate,text);
  w.redo();assert.equal(w.document.name,'Local v2');
  w.replaceRemote({plates:[{id:'plate',owned:true,revision:7,document:{...remote,name:'Other revision'}}]});
  assert.equal(w.document.name,'Local v2');
  assert.equal(w.revision,6);
});

test('history keeps 32 transitions, stores unchanged meshes once and isolates damaged history',()=>{
  const store=device(),w=store.open();
  const mesh=w.placeMesh('Walkway',triangle,pose,0x654321);
  for(let i=1;i<=40;i++)w.move([mesh],{...pose,x:i});
  assert.deepEqual(depth(w),[32,0,true,false]);
  assert.equal(store.raw.split('"vertices"').length-1,1);
  const value=JSON.parse(store.raw);
  const copy=store.open();
  while(copy.canUndo)copy.undo();
  assert.equal(copy.document.placements[0].x,8);
  assert.deepEqual(depth(store.open()),[0,32,false,true]);
  value.documents[0].history.undo.at(-1).id='unrelated';
  store.load(value);
  assert.deepEqual(depth(store.open()),[0,0,false,false]);
  assert.deepEqual(store.open().document,w.document);
});
