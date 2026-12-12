import test from 'node:test';
import assert from 'node:assert/strict';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';

const library=createPieceLibrary([],null),pose={x:50,y:10,z:100,turn:1},color=0x375976;
const base={vertices:[[0,0,0],[80,0,0],[0,0,80]],faces:[[0,1,2]]};
const detail={vertices:[...base.vertices,[40,0,40]],faces:[[0,1,3],[0,3,2]]};
function device(){
  const data=new Map();
  const storage={getItem:key=>data.get(key)??null,setItem(key,text){
    if(storage.full)throw Error('Storage full');
    data.set(key,text);
  }};
  return Object.assign(storage,{open:()=>createWorkshop({storage,library})});
}
function add(d,point){
  d.set({coordinates:point.map(String)});
  d.add();
}

test('partial fields and strip winding survive reload and switching local plates',()=>{
  const store=device(),w=store.open(),id=w.document.id,d=w.vertexDraft;
  const original=w.exportPlate();
  d.set({name:'Deck',plane:'2,1',grid:'32'});
  add(d,base.vertices[0]);
  d.set({coordinates:['-','','007']});
  const one=store.open().vertexDraft;
  assert.deepEqual(one.read().draft,d.read().draft);
  assert.throws(()=>one.add(),/integer/);
  add(d,base.vertices[1]);d.select(0);
  const two=d.read().draft;
  assert.deepEqual(two.strip,[0,1]);assert.equal(two.selected,0);
  assert.throws(()=>d.commit('place',{pose,color}),/Finish/);
  assert.deepEqual(w.exportPlate(),original);assert.equal(w.undoDepth,0);
  w.newPlate('West','west');
  assert.equal(d.read().status,'empty');
  add(d,[4,5,6]);
  const reopened=store.open(),resume=reopened.vertexDraft;
  reopened.select(id);
  assert.deepEqual(resume.read().draft,two);
  add(resume,base.vertices[2]);
  const next=store.open();
  add(next.vertexDraft,[80,0,80]);
  const {faces,strip}=store.open().vertexDraft.read().draft;
  assert.deepEqual(faces,[[0,1,2],[2,1,3]]);assert.deepEqual(strip,[0,1,2,3]);
  next.select('west');
  assert.deepEqual(next.vertexDraft.read().draft.vertices,[[4,5,6]]);
});

test('failed writes keep a separate memory copy with restore and retry',()=>{
  const store=device(),w=store.open(),d=w.vertexDraft;
  add(d,base.vertices[0]);
  const saved=d.read().draft;
  store.full=true;add(d,base.vertices[1]);
  assert.equal(d.read().status,'memory');assert.equal(d.read().draft.vertices.length,2);
  assert.deepEqual(store.open().vertexDraft.read().draft,saved);
  store.full=false;w.rename('Renamed');
  assert.deepEqual(store.open().vertexDraft.read().draft,saved);
  d.restore();assert.deepEqual(d.read().draft,saved);
  store.full=true;add(d,base.vertices[1]);
  store.full=false;d.retry();
  assert.equal(d.read().status,'saved');
  assert.deepEqual(store.open().vertexDraft.read().draft.strip,[0,1]);
});

test('invalid mesh and failed plate write preserve geometry and draft until one atomic history edit',()=>{
  const store=device(),w=store.open(),d=w.vertexDraft;
  w.placeMesh('Existing',base,pose,color);
  const before=w.document,packages=w.projectedPackages();
  for(const vertex of base.vertices)add(d,vertex);
  d.set({coordinates:['40','0','0']});d.move();
  assert.throws(()=>d.commit('place',{pose,color}),/non-collinear/);
  assert.deepEqual(store.open().vertexDraft.read().draft,d.read().draft);
  assert.equal(w.document,before);assert.deepEqual(w.projectedPackages(),packages);
  d.set({coordinates:['0','0','80']});d.move();
  store.full=true;
  assert.throws(()=>d.commit('place',{pose,color}),/Storage full/);
  assert.equal(w.document,before);assert.equal(w.undoDepth,1);
  assert.deepEqual(store.open().document,before);
  assert.deepEqual(store.open().vertexDraft.read().draft,d.read().draft);
  store.full=false;
  const id=d.commit('place',{pose,color}),reopened=store.open();
  assert.equal(reopened.vertexDraft.read().status,'empty');assert.equal(reopened.undoDepth,2);
  assert.deepEqual(reopened.projected().find(p=>p.placement===id).mesh,base);
  reopened.undo();assert.deepEqual(reopened.document,before);
  assert.equal(reopened.vertexDraft.read().status,'empty');
  reopened.redo();assert.deepEqual(reopened.document,w.document);
});

test('fork starts clean and same-ID replacement requires explicit recovery despite matching placement and item IDs',()=>{
  const store=device(),w=store.open(),d=w.vertexDraft;
  const id=w.placeMesh('Deck',base,pose,color);
  d.load([id],'mesh');
  const saved=d.read().draft,packet=w.exportPlate();
  assert.equal(w.importPlate(JSON.stringify(packet)).status,'unchanged');
  packet.document.items[0].parts[0].mesh.vertices[1][0]=100;
  const text=JSON.stringify(packet);
  w.importPlate(text,'fork');assert.equal(d.read().status,'empty');
  w.select(saved.plateId);assert.deepEqual(d.read().draft,saved);
  w.importPlate(text,'replace');
  const next=store.open(),draft=next.vertexDraft;
  assert.equal(draft.read().mismatch,true);assert.deepEqual(draft.read().draft,saved);
  assert.throws(()=>draft.commit('mesh'),/replaced/);
  draft.recover();
  assert.equal(draft.read().draft.source,null);assert.equal(draft.read().draft.target,null);
  assert.deepEqual(store.open().vertexDraft.read().draft.vertices,base.vertices);
  assert.equal(next.projected()[0].mesh.vertices[1][0],100);
});

test('base and detail retain distinct links, reject changed selection and detect replaced targets',()=>{
  const store=device(),w=store.open(),d=w.vertexDraft;
  const a=w.placeMesh('Deck',base,pose,color),b=w.placeMesh('Deck',base,{...pose,x:160},color);
  w.attachDetail([a],detail);
  for(const [kind,mesh] of [['mesh',base],['detail',detail]]){
    d.load([a],kind);
    const state=store.open().vertexDraft.read().draft;
    assert.deepEqual(state.source,{placement:a,item:w.document.placements[0].item,kind});
    assert.deepEqual(state.vertices,mesh.vertices);assert.deepEqual(state.faces,mesh.faces);
  }
  assert.throws(()=>d.commit('detail',{ids:[b]}),/target/);
  d.target([b]);w.recolor([b],0xabcdef);
  assert.equal(store.open().vertexDraft.read().mismatch,true);
  assert.throws(()=>d.commit('detail'),/changed/);
  w.undo();
  assert.equal(store.open().vertexDraft.commit('detail'),b);
  assert.deepEqual(store.open().projected().find(p=>p.placement===b).detail,detail);
});

test('an older window cannot overwrite the first retained strip or a replacement',()=>{
  const store=device(),author=store.open();
  author.rename('First');
  const stale=store.open();
  author.vertexDraft.add();
  assert.throws(()=>stale.rename('Second'),/another window/);
  assert.equal(stale.vertexDraft.set({name:'Late'}).status,'memory');
  assert.equal(store.open().document.name,'First');
  assert.deepEqual(store.open().vertexDraft.read().draft.strip,[0]);
  const packet=author.exportPlate();
  packet.document.name='Replacement';
  author.importPlate(JSON.stringify(packet),'replace');
  assert.equal(stale.vertexDraft.retry().status,'memory');
  assert.equal(store.open().document.name,'Replacement');
  assert.equal(store.open().vertexDraft.read().mismatch,true);
});

test('remote acknowledgements preserve construction and remote replacements detach pending and saved copies',async()=>{
  const store=device(),w=store.open(),d=w.vertexDraft;
  add(d,base.vertices[0]);
  await w.publish({publish:async()=>({revision:1})},0);
  const row={id:w.document.id,document:w.document,owned:true,revision:2};
  w.replaceRemote({plates:[row]});
  assert.equal(d.read().mismatch,false);
  store.full=true;add(d,base.vertices[1]);store.full=false;
  w.replaceRemote({plates:[{...row,document:{...row.document,name:'Updated'},revision:3}]});
  assert.equal(d.read().mismatch,true);
  assert.equal(d.read().status,'memory');
  assert.deepEqual(d.read().draft.strip,[0,1]);
  const stored=store.open().vertexDraft.read();
  assert.equal(stored.mismatch,true);assert.deepEqual(stored.draft.strip,[0]);
});

test('a damaged or future draft never hides a valid plate or becomes geometry',()=>{
  const store=device(),w=store.open(),key='max.tectonic-workshop.v1';
  w.placeMesh('Kept',base,pose,color);
  w.vertexDraft.add();
  const original=JSON.parse(store.getItem(key));
  for(const change of [{version:2},{strip:[9]},{faces:[[0,0,0]]},{selected:3},{plane:'4,0'},{vertices:[[0,0,65537]]}]){
    const raw=structuredClone(original);
    Object.assign(raw.documents[0].vertexDraft,change);
    store.setItem(key,JSON.stringify(raw));
    const next=store.open(),d=next.vertexDraft;
    assert.equal(d.read().status,'invalid');
    assert.throws(()=>d.add(),/Unreadable/);
    next.rename('Kept plate');
    assert.deepEqual(store.open().projected()[0].mesh,base);
    assert.deepEqual(JSON.parse(store.getItem(key)).documents[0].vertexDraft,raw.documents[0].vertexDraft);
    d.clear();assert.equal(store.open().vertexDraft.read().status,'empty');
  }
});
