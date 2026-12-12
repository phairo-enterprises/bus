import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {openVertexCommands} from '../plate/workshop-vertex-commands.js';

const library=createPieceLibrary([],null),pose={x:2,y:4,z:6,turn:0},color=0x6fe2cb;
const points=[[0,0,0],[80,0,0],[0,0,80],[80,0,80]];
function device(){
  const storage={getItem:()=>storage.text??null,setItem(key,text){
    if(storage.full)throw Error('Storage full');
    storage.text=text;
  }};
  const open=()=>createWorkshop({storage,library});
  return {storage,open};
}
function add(store,v,loose=false){
  store.set({coordinates:v.map(String)});
  if(loose)store.addLoose();else store.add();
}
function keyboard(workshop){
  let page,field,done;
  const ctx={show(p){page=p;field=null;},edit(label,value,submit,cancel,close,input){field={value,input,submit};},
    currentVisit(){const active=field;return ()=>field===active;},toast:assert.fail};
  openVertexCommands(ctx,{workshop,pose:()=>pose,browser:{},back:assert.fail,changed(){},done(id){done=id;}});
  return {press(id){
    const item=page.items.find(i=>i.id===id);
    assert.ok(item&&!item.disabled,'Missing command '+id);
    item.run();
  },get field(){return field;},get result(){return done;}};
}

test('keyboard face deletion, partial entry, reload and corrected winding commit only the completed mesh',()=>{
  const {open}=device(),w=open(),d=w.vertexDraft;
  for(const p of points)add(d,p);
  const keys=keyboard(w);
  keys.press('topology');keys.press('select-face');keys.press('face-0');
  assert.equal(open().vertexDraft.read().draft.selectedFace,0);
  keys.press('remove-face');keys.press('cancel');assert.equal(d.read().draft.faces.length,2);
  keys.press('remove-face');keys.press('confirm');
  assert.deepEqual(d.read().draft.faces,[[2,1,3]]);
  assert.deepEqual(d.read().draft.strip,[]);
  assert.throws(()=>d.commit('place',{pose,color}),/non-collinear/);
  keys.press('create-face');keys.field.input('1 3');
  const next=open(),r=next.vertexDraft,k=keyboard(next);
  assert.deepEqual(r.read().draft.vertices,points);
  assert.equal(next.undoDepth,0);
  assert.throws(()=>r.commit('place',{pose,color}),/pending face/);
  assert.throws(()=>r.removeVertex(),/pending face/);
  k.press('topology');k.press('create-face');assert.equal(k.field.value,'1 3');
  k.field.submit('1 3 2');
  assert.deepEqual(r.read().draft.faces,[[2,1,3],[0,2,1]]);
  assert.equal(r.read().draft.faceInput,'');
  k.press('done');k.press('commit');k.press('place');
  const saved=open();
  assert.equal(saved.document.placements[0].id,k.result);
  assert.deepEqual(saved.projected()[0].mesh,{vertices:points,faces:[[2,1,3],[0,2,1]]});
  assert.equal(saved.undoDepth,1);
});

test('removing an earlier vertex reindexes later faces, active strip and selected face without reversing winding',()=>{
  const {open}=device(),d=open().vertexDraft;
  for(const p of points.slice(0,3))add(d,p);
  d.startStrip();
  for(const [x,y,z] of points)add(d,[x,y+10,z]);
  d.selectFace(2);d.select(1);d.removeVertex();
  const {draft}=open().vertexDraft.read();
  assert.deepEqual(draft.faces,[[2,3,4],[4,3,5]]);
  assert.equal(draft.selectedFace,1);
  assert.deepEqual(draft.strip,[2,3,4,5]);
  assert.equal(draft.selected,null);
  d.select(3);d.removeVertex();
  assert.deepEqual(open().vertexDraft.read().draft.faces,[]);
  assert.equal(d.read().draft.selectedFace,null);
  assert.deepEqual(d.read().draft.strip,[]);
  assert.equal(d.read().draft.vertices.length,5);
});

test('keyboard removal asks for confirmation, drops incident faces and preserves unrelated coordinates',()=>{
  const {open}=device(),w=open(),d=w.vertexDraft;
  for(const p of points)add(d,p);
  const k=keyboard(w);k.press('topology');k.press('select-vertex');k.press('vertex-0');
  k.press('remove-vertex');k.press('cancel');assert.equal(d.read().draft.faces.length,2);
  k.press('remove-vertex');k.press('confirm');
  assert.deepEqual(d.read().draft.faces,[[1,0,2]]);
  assert.deepEqual(d.read().draft.vertices,points.slice(1));
  d.commit('place',{pose,color});
  assert.deepEqual(open().projected()[0].mesh.faces,[[1,0,2]]);
});

test('manual faces reject missing, repeated, collinear, duplicate and out-of-range indices while accepting loose vertices',()=>{
  const {open}=device(),d=open().vertexDraft;
  for(const p of [...points,[40,0,0]])add(d,p,true);
  assert.deepEqual(d.read().draft.strip,[]);
  for(const faceInput of ['1 3','1 2 3 4','1 2 0','1 2 6','1 2 x','1 2 1','1 2 5']){
    d.set({faceInput});
    assert.throws(()=>d.addFace(),/vertex numbers|non-collinear/);
    assert.deepEqual(open().vertexDraft.read().draft.faces,[]);
  }
  d.set({faceInput:'5 3 1'});d.addFace();
  d.set({faceInput:'1 3 5'});assert.throws(()=>d.addFace(),/already/);
  d.set({faceInput:'2 4 3'});d.addFace();
  d.set({faceInput:'3 5 2'});d.addFace();
  d.commit('place',{pose,color});
  assert.deepEqual(open().projected()[0].mesh.faces,[[4,2,0],[1,3,2],[2,4,1]]);
});

test('construction Undo and Redo survive keyboard clearing and reopening without crossing committed history',()=>{
  const {open}=device(),w=open(),d=w.vertexDraft;
  w.placeMesh('Existing',{vertices:points.slice(0,3),faces:[[0,1,2]]},pose,color);
  const placed=structuredClone(w.document);
  for(const p of points)add(d,p);
  const built=d.read().draft,k=keyboard(w);
  assert.equal(d.read().undoDepth,4);
  k.press('strip');assert.deepEqual(d.read().draft.strip,[]);
  k.press('draft-undo');assert.deepEqual(d.read().draft,built);
  k.press('draft-redo');assert.deepEqual(d.read().draft.strip,[]);
  k.press('clear');k.press('confirm');
  const again=open(),keys=keyboard(again),r=again.vertexDraft;
  assert.equal(r.read().status,'empty');assert.equal(r.read().undoDepth,6);
  keys.press('draft-undo');keys.press('draft-undo');
  assert.deepEqual(r.read().draft,built);
  while(r.read().undoDepth)keys.press('draft-undo');
  assert.deepEqual(r.read().draft.vertices,[]);
  assert.deepEqual(again.document,placed);assert.equal(again.undoDepth,1);
  const last=open();
  assert.equal(last.vertexDraft.read().redoDepth,6);
  for(let i=0;i<4;i++)last.vertexDraft.redo();
  assert.deepEqual(last.vertexDraft.read().draft,built);
  last.vertexDraft.commit('place',{pose,color});
  const committed=open();
  assert.equal(committed.vertexDraft.read().undoDepth,0);
  assert.equal(committed.vertexDraft.read().redoDepth,0);
  assert.equal(committed.undoDepth,2);
  committed.vertexDraft.undo();assert.equal(committed.document.placements.length,2);
  committed.undo();assert.deepEqual(committed.document,placed);
});

test('one change per face, vertex and strip edit, no history for typing and selection, redo cut only by a new operation',()=>{
  const {open}=device(),d=open().vertexDraft;
  for(const p of points)add(d,p,true);
  d.set({faceInput:'1 3 2'});d.addFace();
  d.set({faceInput:'2 3 4'});d.addFace();
  d.select(2);d.selectFace(0);
  const before=d.read().draft;
  assert.equal(d.read().undoDepth,6);
  d.removeFace();d.undo();assert.deepEqual(d.read().draft,before);
  d.redo();assert.deepEqual(d.read().draft.faces,[[1,2,3]]);
  d.removeVertex();assert.deepEqual(d.read().draft.faces,[]);
  d.undo();d.undo();assert.deepEqual(d.read().draft,before);
  d.set({coordinates:['-','2','3']});assert.throws(()=>d.move(),/integer/);
  assert.equal(d.read().redoDepth,2);
  d.set({coordinates:['-1','2','3']});d.move();assert.equal(d.read().redoDepth,0);
  d.undo();assert.deepEqual(d.read().draft.vertices,points);
  const r=open().vertexDraft;r.redo();assert.deepEqual(r.read().draft.vertices[2],[-1,2,3]);
  r.undo();r.undo();assert.deepEqual(r.read().draft.faces,[[0,2,1]]);
  assert.equal(r.read().draft.faceInput,'2 3 4');
});

test('draft history is bounded, compact on point edits, and isolated by active plate',()=>{
  const {open,storage}=device(),w=open(),d=w.vertexDraft,id=w.document.id;
  for(let i=0;i<128;i++)add(d,[i,0,0],true);
  for(let i=1;i<=40;i++){
    d.set({coordinates:['127',String(i),'0']});
    d.move();
  }
  const {draftHistory}=JSON.parse(storage.text).documents[0].vertexDraft;
  assert.equal(draftHistory.undo.length,d.historyLimit);
  for(const step of draftHistory.undo)assert.equal(step.data.vertices[2].length,1);
  w.newPlate('Other','other');
  assert.equal(d.read().undoDepth,0);
  d.add();assert.equal(d.read().undoDepth,1);
  w.select(id);
  for(let i=0;i<40;i++)d.undo();
  assert.equal(d.read().draft.vertices.at(-1)[1],40-d.historyLimit);
  assert.equal(d.read().redoDepth,d.historyLimit);
  d.discard();assert.equal(open().vertexDraft.read().redoDepth,0);
  w.select('other');assert.equal(d.read().undoDepth,1);
});

test('failed Undo is memory-only until retry, damaged history cannot replace the current draft',()=>{
  const {open,storage}=device(),d=open().vertexDraft;
  for(const p of points)add(d,p);
  storage.full=true;
  assert.equal(d.undo().status,'memory');
  assert.equal(open().vertexDraft.read().draft.vertices.length,4);
  storage.full=false;d.retry();
  assert.equal(open().vertexDraft.read().draft.vertices.length,3);
  const raw=JSON.parse(storage.text);
  raw.documents[0].vertexDraft.draftHistory.redo[0].data.vertices[0]=900;
  storage.text=JSON.stringify(raw);
  const r=open().vertexDraft;
  assert.throws(()=>r.redo(),/history is unreadable/);
  assert.equal(open().vertexDraft.read().draft.vertices.length,3);
  r.discard();assert.equal(open().vertexDraft.read().status,'empty');
});

test('active, cleared, undone and memory-only construction references protect a local source through the plate history limit',()=>{
  for(const state of ['clear','undo','memory']){
    const {open,storage}=device(),editor=open();
    const id=editor.placeMesh('Kept mesh',{vertices:points.slice(0,3),faces:[[0,1,2]]},pose,color);
    const item=editor.document.placements[0].item;
    const draft=editor.vertexDraft;
    storage.full=state==='memory';draft.load([id],'mesh');assert.ok(editor.inspectItem(item).draft);
    if(state==='undo')draft.undo();else draft.clear();
    storage.full=false;editor.remove([id]);
    for(let i=0;i<editor.historyLimit;i++)editor.rename('Step '+i);
    const next=state==='memory'?editor:open(),info=next.inspectItem(item);
    assert.equal(info.undo+info.redo+info.count,0);
    assert.equal(info.draft,true,state);assert.throws(()=>next.removeItem(item),/references/);
    next.vertexDraft.discard();next.removeItem(item);assert.equal(open().document.items.length,0);
  }
});
