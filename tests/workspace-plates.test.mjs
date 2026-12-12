import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkspace} from '../plate/development-workspace.js';
import {plateWorkspaceOwners} from '../plate/workspace-plates.js';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {workshopStorageKey as key} from '../plate/workshop-revisions.js';
import {workshopPackage} from '../plate/workshop-package.js';

const library=createPieceLibrary([],null),journal='max-development-restore-v1';
const pose={x:2,y:19,z:4,turn:0};
const box={name:'Brick',parts:[{...pose,asset:'shape/box'}]};
const bytes=(id,revision=24,name='Wire')=>JSON.stringify(
  workshopPackage({schema:1,id,name,items:[],placements:[]},revision),null,2).replace(/\n/g,'\r\n')+'\n';
function device(){
  const data=new Map(),writes=[];
  const storage={getItem:k=>data.get(k)??null,setItem(k,v){writes.push(k);data.set(k,v);}};
  const open=()=>createWorkshop({storage,library}),workspace=(w=open())=>createWorkspace({
    storage,owners:plateWorkspaceOwners(w),factory:null});
  return {data,writes,storage,open,workspace,raw:()=>JSON.parse(storage.getItem(key)),
    row:id=>JSON.parse(storage.getItem(key)).documents.find(r=>r.document.id===id)};
}
function unfinished(workshop,id){
  workshop.importPlate(bytes(id));
  const part=workshop.place(box,pose),definition=workshop.extract([part],'Template',[1,2,3]);
  workshop.rename('Under construction');workshop.setBudget(2048,1500);workshop.undo();
  const d=workshop.vertexDraft;
  for(const xyz of [[0,0,0],[4,0,0],[0,0,4],[8,0,8]]){
    d.set({coordinates:xyz.map(String)});d.addLoose();
  }
  d.undo();d.set({name:'Arch face',faceInput:'1 3',coordinates:['-','4','0']});
  return {definition,part};
}
const exportRows=(device,...ids)=>device.workspace().exportText(ids.map(id=>'plate/'+id));
async function pair(){
  const source=device(),w=source.open();
  w.newPlate('First','a');w.newPlate('Second','b');
  return exportRows(source,'a','b');
}

test('selected named plate reopens inactive with exact file, incomplete face, sources and separate edit histories',async()=>{
  const source=device(),w=source.open(),{definition}=unfinished(w,'south');
  const selected=source.row('south');
  w.newPlate('Private','secret');w.vertexDraft.set({name:'Do not export'});
  const board=source.workspace(),choice=(await board.list()).find(r=>r.id==='south');
  assert.match(choice.label,/Arch face.*Under construction/);
  const text=await board.exportText([choice.key]),packet=JSON.parse(text);
  assert.equal(packet.partial,true);assert.equal(packet.rows.length,1);
  assert.doesNotMatch(text,/Private|secret|Do not export|committed|localRevisions/);
  const target=device(),live=target.open();live.newPlate('Current','home');live.place(box,pose);
  const before=target.raw(),active=live.document,projected=live.projectedPackages();
  const app=target.workspace(live),review=await app.preview(text);
  assert.equal(review.rows[0].status,'add');assert.deepEqual(target.raw(),before);
  const status=await app.restore(review);
  assert.equal(status.done,1);assert.equal(status.partial,true);assert.equal(await app.pending(),null);
  assert.equal(live.document,active);assert.deepEqual(live.projectedPackages(),projected);
  assert.deepEqual(target.raw().documents.slice(0,-1),before.documents);
  assert.equal(target.raw().active,'home');
  const next=target.open();assert.equal(next.document.id,'home');
  assert.deepEqual(next.projectedPackages(),projected);assert.deepEqual(next.projected(),live.projected());
  next.select('south');assert.equal(next.originalPlate,bytes('south'));
  assert.equal(next.revision,0);assert.deepEqual(next.document,selected.document);
  assert.deepEqual(next.inspectItem(definition).source,selected.sources[definition]);
  assert.deepEqual(target.row('south').history,selected.history);
  assert.deepEqual(target.row('south').vertexDraft,selected.vertexDraft);
  const d=next.vertexDraft;
  assert.deepEqual([next.undoDepth,next.redoDepth,d.read().undoDepth,d.read().redoDepth],[3,1,3,1]);
  assert.equal(d.read().draft.faceInput,'1 3');assert.deepEqual(d.read().draft.coordinates,['-','4','0']);
  const replay=target.workspace(),same=await replay.preview(text),prior=[...target.writes];
  assert.equal(same.rows[0].status,'same');assert.equal((await replay.restore(same)).skipped,1);
  assert.deepEqual(target.writes,prior);
  assert.throws(()=>d.commit('place',{pose}),/pending face/);
  d.set({faceInput:'1 3 2'});d.addFace();next.redo();assert.equal(next.document.vertexBudget,2048);
  const placed=d.commit('place',{pose,color:3}),reopened=target.open();
  assert.equal(reopened.document.placements.at(-1).id,placed);
  assert.equal(reopened.vertexDraft.read().status,'empty');
  assert.deepEqual(reopened.projectedPackages(),projected);
  reopened.undo();assert.equal(target.open().document.placements.length,1);
  assert.deepEqual(source.row('south'),selected);
});

test('Keep or Copy must be chosen before an add, and copied histories follow only their new named plate',async()=>{
  const source=device(),w=source.open();w.newPlate('First','a');unfinished(w,'b');
  const text=await exportRows(source,'a','b');
  for(const resolution of ['keep','copy']){
    const target=device(),local=target.open();
    local.newPlate('Local','b');local.vertexDraft.set({name:'Retained'});
    const before=target.raw(),app=target.workspace(local),plan=await app.preview(text);
    assert.deepEqual(plan.rows.map(r=>r.status),['add','conflict']);
    assert.deepEqual(plan.rows[1].choices,['keep','copy']);target.writes.length=0;
    for(const action of [undefined,'replace']){
      await assert.rejects(app.restore(plan,{'plate/b':action}),/conflict resolution/);
      assert.deepEqual(target.writes,[]);
    }
    const status=await app.restore(plan,{'plate/b':resolution});
    assert.deepEqual(target.raw().documents.slice(0,before.documents.length),before.documents);
    assert.equal(status.done,resolution==='keep'?1:2);assert.equal(target.raw().active,'b');
    assert.equal(target.row('a').document.name,'First');assert.equal(target.row('b').vertexDraft.name,'Retained');
    if(resolution==='keep')continue;
    const copy=target.raw().documents.at(-1),id=copy.document.id;
    assert.notEqual(id,'b');assert.equal(copy.vertexDraft.plateId,id);assert.equal(copy.vertexDraft.owner,id);
    const reopened=target.open();reopened.select(id);
    assert.equal(reopened.originalPlate,bytes('b'));assert.deepEqual(reopened.exportPlate().origin,{id:'b',revision:24});
    assert.equal(reopened.vertexDraft.read().mismatch,false);
    reopened.vertexDraft.undo();assert.equal(reopened.vertexDraft.read().draft.vertices.length,2);
    reopened.vertexDraft.redo();assert.equal(reopened.vertexDraft.read().draft.faceInput,'1 3');
    reopened.undo();assert.equal(reopened.document.name,'Wire');reopened.redo();
    assert.equal(reopened.document.id,id);assert.equal(reopened.document.name,'Under construction');
    assert.equal(target.row('b').document.name,'Local');
  }
});

test('restart after the copy commit reuses its journaled ID exactly once and then adds the next selected plate',async()=>{
  const source=device(),w=source.open();unfinished(w,'b');w.newPlate('Next','a');
  const text=await exportRows(source,'b','a'),target=device();target.open().newPlate('Existing','b');
  const write=target.storage.setItem,app=target.workspace();
  target.storage.setItem=(k,v)=>{
    if(k===journal && JSON.parse(v).status?.done===1)throw Error('Interrupted marker');
    write(k,v);
  };
  target.writes.length=0;
  await assert.rejects(app.restore(await app.preview(text),{'plate/b':'copy'}),/Interrupted marker/);
  const reopened=target.workspace(),before=await reopened.pending(),copy=target.raw().documents.at(-1);
  assert.deepEqual([before.done,before.total,before.partial],[0,2,true]);
  assert.notEqual(copy.document.id,'b');assert.equal(target.row('a'),undefined);
  target.storage.setItem=write;
  const result=await reopened.resume();
  assert.deepEqual([result.done,result.partial,await reopened.pending()],[2,true,null]);
  assert.equal(target.writes.filter(k=>k===key).length,2);
  assert.deepEqual(target.row(copy.document.id),copy);assert.equal(target.row('b').document.name,'Existing');
  assert.equal(target.row('a').document.name,'Next');
  const editor=target.open();editor.select(copy.document.id);
  assert.equal(editor.vertexDraft.read().draft.faceInput,'1 3');assert.equal(editor.originalPlate,bytes('b'));
});

test('a dropped workshop write leaves recovery pending and a later competing insert blocks every remaining row',async()=>{
  const target=device(),app=target.workspace(),write=target.storage.setItem;
  target.storage.setItem=(k,v)=>{if(k!==key)write(k,v);};
  await assert.rejects(app.restore(await app.preview(await pair())),/confirmed/);
  assert.equal((await app.pending()).done,0);assert.equal(target.storage.getItem(key),null);
  target.storage.setItem=write;
  target.open().newPlate('Competing edit','b');
  const reopened=target.workspace(),before=target.raw();target.writes.length=0;
  await assert.rejects(reopened.resume(),/changed/);assert.deepEqual(target.writes,[]);
  await reopened.discard();assert.equal(await reopened.pending(),null);
  assert.deepEqual(target.raw(),before);assert.equal(target.row('a'),undefined);
});

test('preview detects another editor changing the unfinished face alone and refuses all writes',async()=>{
  const source=device(),w=source.open();w.newPlate('First','a');unfinished(w,'b');
  const target=device(),local=target.open();unfinished(local,'b');
  const app=target.workspace(),review=await app.preview(await exportRows(source,'a','b'));
  assert.equal(review.rows[1].status,'conflict');
  target.open().vertexDraft.set({faceInput:'2 3'});target.writes.length=0;
  await assert.rejects(app.restore(review,{'plate/b':'copy'}),/changed/);
  assert.deepEqual(target.writes,[]);assert.equal(target.row('a'),undefined);
  assert.equal(target.open().vertexDraft.read().draft.faceInput,'2 3');
});

test('a nested save during the last storage call wins its identity and retains an unrelated selection',async()=>{
  const text=await pair();
  for(const collide of [false,true]){
    const target=device(),local=target.open();
    local.newPlate('First local','home');local.newPlate('Other local','other');local.select('home');
    const app=target.workspace(),review=await app.preview(text),peer=target.open();
    const write=target.storage.setItem;
    target.storage.setItem=(k,v)=>{
      if(k===key){
        target.storage.setItem=write;
        if(collide)peer.newPlate('Competing','a');else peer.select('other');
      }
      write(k,v);
    };
    if(collide){
      await assert.rejects(app.restore(review),/changed/);
      assert.equal(target.row('a').document.name,'Competing');assert.equal(target.row('b'),undefined);
      assert.equal(target.open().document.id,'a');assert.equal((await app.pending()).done,0);
    }else{
      await app.restore(review);assert.equal(target.open().document.id,'other');
      assert.equal(target.row('a').document.name,'First');assert.equal(target.row('b').document.name,'Second');
    }
  }
});

test('after a failed write the same workshop lock allows a fresh reader to resume in the same process',async()=>{
  const target=device(),app=target.workspace(),write=target.storage.setItem;
  target.open().newPlate('Existing','home');
  target.storage.setItem=(k,v)=>{if(k===key)throw Error('Quota refused');write(k,v);};
  await assert.rejects(app.restore(await app.preview(await pair())),/Quota refused/);
  target.storage.setItem=write;
  const reopened=target.workspace();assert.equal((await reopened.pending()).done,0);
  const status=await reopened.resume();
  assert.equal(status.done,2);assert.equal(await reopened.pending(),null);
  assert.equal(target.open().document.id,'home');
  assert.equal(target.row('a').document.name,'First');
});

test('a source-only review and its Undo preserve both picked files without importing a host receipt or private alternatives',async()=>{
  const source=device(),w=source.open();w.newPlate('Initial','arch');
  const a=source.open(),b=source.open(),first=bytes('arch',17),second=bytes('arch',18);
  a.importPlate(first,'replace');b.importPlate(second,'replace');
  const review=source.open(),[choice]=review.alternatives;review.resolve(choice.id,'alternative');
  assert.equal(review.originalPlate,second);assert.equal(review.undoDepth,1);
  review.replaceRemote({plates:[{id:'arch',owned:true,document:review.document,revision:51}]});
  const text=await exportRows(source,'arch');
  assert.equal(JSON.parse(text).rows[0].payload.plate.source.revision,51);
  assert.doesNotMatch(text,/localRevisions|committed|alternativeFile/);
  const target=device(),live=target.open();live.newPlate('Remain','home');
  const app=target.workspace(live);
  await app.restore(await app.preview(text));
  const restored=target.open();restored.select('arch');
  assert.equal(restored.revision,0);assert.equal(target.row('arch').committed,null);
  assert.deepEqual(restored.exportPlate().origin,{id:'arch',revision:18});
  assert.equal(restored.originalPlate,second);
  const check=target.workspace();assert.equal((await check.preview(text)).rows[0].status,'same');
  restored.undo();assert.equal(target.open().originalPlate,first);
  restored.redo();assert.equal(target.open().originalPlate,second);
  assert.equal(restored.alternatives.length,0);assert.equal(restored.resolutions.length,0);
});

test('forged claims, mismatched sources, unavailable assets and corrupt histories fail before staging any selection',async()=>{
  const source=device(),w=source.open();w.newPlate('First','a');unfinished(w,'b');
  const text=await exportRows(source,'a','b'),target=device(),app=target.workspace();
  for(const damage of [
    row=>{row.id='other';},row=>{row.payload.plate.source.revision=-1;},
    row=>{row.payload.original=bytes('b',66);},row=>{row.payload.committed='pretend';},
    row=>{row.payload.plate.document.items[0].parts[0].asset='terrain/missing';},
    row=>{row.payload.vertexDraft.plateId='other';},row=>{row.payload.vertexDraft.faceInput='x'.repeat(30);},
    row=>{row.payload.vertexDraft.draftHistory.undo[0].anchor='wrong';},
    row=>{row.payload.history.undo[0].provenance={original:'{'};},
    row=>{row.payload.history.redo[0].unknown='private';},
    row=>{Object.values(row.payload.sources)[0].refs[0].secret=true;}
  ]){
    const packet=JSON.parse(text);damage(packet.rows[1]);
    await assert.rejects(app.preview(JSON.stringify(packet)),/workshop|history|draft|source|mesh/i);
    assert.equal(await app.pending(),null);assert.deepEqual(target.writes,[]);
  }
});

test('damaged sibling recovery cannot project a newly restored draft or replace the damaged workshop',async()=>{
  const source=device();unfinished(source.open(),'arch');
  const target=device(),w=target.open();w.newPlate('Home','home');w.place(box,pose);
  const before=w.projectedPackages(),app=target.workspace(w);
  await app.restore(await app.preview(await exportRows(source,'arch')));
  const broken=target.raw();broken.documents[0].localRevisions={corrupt:true};
  target.data.set(key,JSON.stringify(broken));target.writes.length=0;
  const reopened=target.open();
  assert.deepEqual(reopened.projectedPackages().map(r=>r.packet.source.id),before.map(r=>r.packet.source.id));
  assert.deepEqual(reopened.projected(),w.projected());
  await assert.rejects(target.workspace(reopened).list(),/unreadable|changed/);
  assert.deepEqual(target.writes,[]);assert.deepEqual(target.raw(),broken);
});

test('the new append boundary refuses an unstaged row and never accepts a host receipt or private review',async()=>{
  const target=device(),w=target.open();w.newPlate('Current','home');target.writes.length=0;
  const document={schema:1,id:'outside',name:'Outside',items:[{id:'block',...box}],placements:[{id:'at',item:'block',...pose}]};
  const row={document,revision:0,committed:null,authoredTurns:true},workspaceSource={id:'outside',revision:33};
  for(const extra of [{},{workspaceSource,revision:33},{workspaceSource,committed:'receipt'},{workspaceSource,localRevisions:[]}]){
    await assert.rejects(w.localTransfers.append({...row,...extra}),/staged/);
    assert.deepEqual(target.writes,[]);assert.equal(target.open().projected().length,0);
  }
});
