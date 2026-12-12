import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {workshopStorageKey} from '../plate/workshop-revisions.js';
import {selectionCost} from '../plate/workshop-selection.js';
import {normalizeEditorDocument} from '../plate/editor-document.js';

const library=createPieceLibrary([],null),zero={x:0,y:0,z:0,turn:0};
const box={...zero,asset:'shape/box'};
const triangle={vertices:[[0,0,0],[510,0,0],[0,1,0]],faces:[[0,1,2]]};
const mesh={...zero,asset:'shape/mesh',mesh:triangle};
const item=(id,...parts)=>({id,name:id,parts});
const at=(id,item,x=0)=>({...zero,id,item,x});
const plate=(id,items=[],placements=[])=>({schema:1,id,name:id,items,placements});
const west=()=>plate('west',[item('beam',box),item('face',mesh)],[at('a','beam'),at('b','face',8)]);
function local(...docs){
  let raw=JSON.stringify({version:1,active:docs[0].id,documents:docs.map(document=>{
    assert.ok(normalizeEditorDocument(document));return {document,revision:0};
  })}),serial=0,writes=0,retain=true;
  const storage={getItem:key=>{assert.equal(key,workshopStorageKey);return raw;},
    setItem(key,value){assert.equal(key,workshopStorageKey);writes++;if(retain)raw=value;}};
  const open=(makeId=type=>type+'-'+(++serial))=>createWorkshop({library,storage,makeId});
  return {open,get raw(){return raw;},get writes(){return writes;},retain:value=>{retain=value;}};
}
function refused(store,w,run){
  const {raw,writes}=store,{document,undoDepth,redoDepth}=w;
  assert.throws(run);
  assert.equal(store.raw,raw);assert.equal(store.writes,writes);
  assert.equal(w.document,document);assert.equal(w.undoDepth,undoDepth);assert.equal(w.redoDepth,redoDepth);
}

test('arrays validate every translation, preserve Redo on rejection and reach exactly 512 unique placements',()=>{
  const store=local(west()),w=store.open(),original=w.document;
  w.rename('Next');w.undo();
  for(const run of [()=>w.array(['a','b'],257,1,[10,0,0],[0,0,0]),
    ()=>w.array(['a'],3,1,[2**24+1,0,0],[0,0,0]),
    ()=>w.duplicate(['a','a'],[1,2,3]),()=>w.duplicate(['a','gone'],[1,2,3])])refused(store,w,run);
  w.array(['b','a'],16,16,[10,2,0],[0,-3,10]);
  assert.equal(new Set(w.document.placements.map(p=>p.id)).size,512);
  assert.equal(w.undoDepth,1);assert.equal(w.redoDepth,0);
  refused(store,w,()=>w.duplicate(['a'],[1,0,0]));
  const next=store.open();next.undo();assert.deepEqual(next.document,original);
});

test('the 2048 expanded parts limit applies to a full substitution, copy and array before writing',()=>{
  const block=item('block',...Array(512).fill(box)),one=item('one',box);
  const rows=[at('a','block'),at('b','block'),at('c','block'),at('d','one'),at('e','one')];
  const store=local(plate('wall',[block,one],rows),west()),w=store.open();
  refused(store,w,()=>w.replaceInstances(['d','e'],'block'));
  refused(store,w,()=>w.extract(['a','d'],'Too many',[0,0,0]));
  refused(store,w,()=>w.duplicate(['b'],[0,0,0]));
  w.remove(['e']);w.replaceInstances(['d'],'block');assert.equal(w.projected().filter(p=>p.plateId==='wall').length,2048);
  w.select('west');refused(store,w,()=>w.copyTo(['a'],'wall',[0,0,0]));
  w.select('wall');w.undo();assert.deepEqual(w.document.placements,rows.slice(0,4));
});

test('definition capacity protects unplaced items, recovers only on request and keeps source IDs on allocation collisions',()=>{
  const items=Array.from({length:256},(_,i)=>item('i'+i,box));
  const store=local(west(),plate('full',items,[at('a','i0')]));
  const collisions=['i0','new-item','a','new-place'],w=store.open(type=>collisions.shift()??type+'-new');
  const source=w.document;
  refused(store,w,()=>w.copyTo(['a'],'full',[0,0,0]));
  w.select('full');refused(store,w,()=>w.extract(['a'],'No room',[0,0,0]));
  assert.equal(w.document.items.length,256);w.removeItem('i255');w.select('west');
  collisions.splice(0,collisions.length,'i0','new-item','a','new-place');
  const made=w.copyTo(['a'],'full',[2,-1,3]);
  assert.deepEqual(made,['new-place']);assert.equal(w.document.items.length,256);
  assert.deepEqual(w.inspectItem('new-item').source.refs.map(r=>r.placement),['a']);
  const restored=store.open();restored.undo();assert.equal(restored.document.items.length,255);
  restored.undo();assert.deepEqual(restored.document.items,items);restored.select('west');assert.deepEqual(restored.document,source);
});

test('base vertices, triangles and detail vertices individually enforce the 65536 instantiated limit',()=>{
  const line=Array.from({length:511},(_,x)=>[x,0,0]);
  const dense={vertices:[...line,[0,1,0]],faces:line.slice(1).map((_,i)=>[i,i+1,511])};
  const manyFaces={vertices:triangle.vertices,faces:Array.from({length:512},()=>[0,1,2])};
  for(const [part,key] of [[{...mesh,mesh:dense},'vertices'],[{...mesh,mesh:manyFaces},'polygons'],
    [{...mesh,detail:dense},'detailVertices']]){
    const store=local(plate('limit',[item('surface',part)],[at('a','surface')])),w=store.open();
    w.array(['a'],16,8,[1,0,0],[0,0,1]);
    const cost=selectionCost(w.document,w.document.placements.map(p=>p.id));
    assert.equal(cost.instances[key],65536);assert.equal(cost.stored[key],512);
    refused(store,w,()=>w.duplicate(['a'],[1,0,0]));
    const restored=store.open();restored.undo();assert.equal(restored.document.placements.length,1);
  }
});

test('confirmed receipt and a sibling edit retain the exact extraction, provenance and its Undo across reload',async()=>{
  const store=local(west(),plate('east')),a=store.open(),b=store.open();
  const before=b.document;
  await a.publish({publish:async()=>({revision:4})},0);
  a.select('east');a.rename('Elsewhere');
  const made=b.extract(['a','b'],'Pair',[1,2,3]);
  const check=store.open();assert.equal(check.revision,4);
  assert.deepEqual(check.inspectItem(made).source.anchor,[1,2,3]);
  assert.equal(check.documents.find(d=>d.id==='east').name,'Elsewhere');
  check.undo();assert.deepEqual(check.document,before);assert.equal(check.revision,4);
  check.redo();assert.deepEqual(check.inspectItem(made).source.refs.map(r=>r.placement),['a','b']);
});

test('an overlapping destination edit remains reviewable with the copy, then combines and undoes independently',()=>{
  const store=local(west(),plate('east')),a=store.open(),b=store.open(),source=b.document;
  a.select('east');a.rename('Updated');const saved=a.document;
  const [copy]=b.copyTo(['a'],'east',[5,0,0]);
  const review=store.open(),[alternative]=review.alternatives;
  assert.deepEqual(review.document,saved);assert.equal(review.compare(alternative.id).unresolved,false);
  const raw=store.raw;store.retain(false);assert.throws(()=>review.resolve(alternative.id,'combine'),/confirmed/);
  assert.equal(store.raw,raw);assert.deepEqual(review.document,saved);assert.deepEqual(review.alternatives,[alternative]);
  store.retain(true);review.resolve(alternative.id,'combine');
  const next=store.open(),placed=next.document.placements[0];
  assert.equal(placed.id,copy);assert.equal(placed.x,5);assert.equal(next.document.name,'Updated');
  assert.equal(next.inspectItem(placed.item).source.plate,'west');assert.equal(next.resolutions.length,1);
  next.undo();assert.deepEqual(next.document,saved);assert.equal(next.alternatives.length,0);
  next.redo();assert.deepEqual(next.inspectItem(placed.item).source.offset,[5,0,0]);
  next.select('west');assert.deepEqual(next.document,source);
});

test('a failed mesh field cannot silently replace another window’s saved draft after refresh',()=>{
  const store=local(west()),a=store.open(),b=store.open();
  a.vertexDraft.set({name:'Saved draft'});
  assert.equal(b.vertexDraft.set({name:'Only in memory'}).status,'memory');
  const raw=store.raw;assert.ok(b.reload());
  assert.equal(b.vertexDraft.retry().status,'memory');assert.equal(store.raw,raw);
  assert.equal(b.vertexDraft.read().draft.name,'Only in memory');
  assert.throws(()=>b.vertexDraft.recover(),/another window/);assert.equal(store.raw,raw);
  b.vertexDraft.restore();assert.equal(b.vertexDraft.read().draft.name,'Saved draft');
});

test('a retained memory-only mesh link protects a definition after the last placement leaves history',()=>{
  const store=local(west()),w=store.open();
  store.retain(false);assert.equal(w.vertexDraft.load(['b'],'mesh').status,'memory');store.retain(true);
  w.remove(['b']);for(let i=0;i<w.historyLimit;i++)w.rename('Name '+i);
  const info=w.inspectItem('face');assert.equal(info.count+info.undo+info.redo,0);
  assert.equal(info.draft,true);refused(store,w,()=>w.removeItem('face'));
  w.vertexDraft.restore();w.removeItem('face');assert.equal(w.document.items.length,1);
});
