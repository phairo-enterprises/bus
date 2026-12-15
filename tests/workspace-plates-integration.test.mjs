import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {createWorkspace} from '../plate/development-workspace.js';
import {plateWorkspaceOwners} from '../plate/workspace-plates.js';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {workshopStorageKey as key,withWorkshopLock} from '../plate/workshop-revisions.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openWorkshopCommands} from '../plate/workshop-commands.js';

// Run the registered Workshop app and its actual reload, command and projection
// callbacks. Substitute the deck surface, world sink and isolated device storage.
const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
function block(start,end){
  const a=ui.indexOf(start),b=ui.indexOf(end,a);
  assert.ok(a>=0&&b>a,start);
  return ui.slice(a,b);
}
const script=[
  block('function refreshWorkshopWorld()','async function readWorkshopNetwork()'),
  block('function startFeature(title)','async function launchRecordApp('),
  block('function openWorkshop()','function openAdvancedWorkshop()'),
  'refreshWorkshopWorld();',
  '('+ui.match(/\{id:'plate-editor',.*?run:openWorkshop\}/)[0]+')'
].join('\n');
const library=createPieceLibrary([],null),journal='max-development-restore-v1';
const pose={x:18,y:5,z:7,turn:0},box={name:'Brick',parts:[{asset:'shape/box',x:0,y:0,z:0,turn:0}]};

function device(entries=[]){
  const data=new Map(entries);
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const workshop=createWorkshop({storage,library});
  const workspace=createWorkspace({storage,factory:null,owners:plateWorkspaceOwners(workshop)});
  const saved=()=>JSON.parse(data.get(key));
  return {workshop,workspace,storage,data,saved,row:id=>saved().documents.find(r=>r.document.id===id)};
}
function keyboard({workshop}){
  let page,field,parts;
  const document={createElement:()=>Object.assign(new EventTarget(),{
    style:{},setAttribute(){},append(){},select(){},remove(){}
  })};
  const deck={
    get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input){field=input;},
    openApps(){page?.onClose();page=field=null;}
  };
  const featureKeyboard=createFeatureKeyboard({ownerDocument:document,append(){}},()=>deck,assert.fail);
  const world={savedEnvironment:false,useDeviceWorkshop(){this.savedEnvironment=false;}};
  const app=runInNewContext(script,{
    workshop,featureKeyboard,world,commandBoard:true,panel:{open:false},window:{},
    game:{getState:()=>({actor:{x:40,y:430,z:50}})},closeDialog:deck.openApps,
    traversalScene:null,textNavigation:null,parkSavedScenePlayback(){},openLATrail:assert.fail,toast:assert.fail,
    editorBuilds:{replace(rows){parts=structuredClone(rows);}},releaseInputs(){},
    backgroundWorkshopRead(){},openAdvancedWorkshop:assert.fail,
    withWorkshopLock:run=>withWorkshopLock(run,null),
    openWorkshopCommands:(ctx,options)=>openWorkshopCommands(ctx,{...options,browser:{document}})
  });
  function item(id){
    const match=page?.items.find(i=>i.id===id);
    assert.ok(match&&!match.disabled,(page?.id??'closed')+' → '+id);
    return match;
  }
  function press(...ids){for(const id of ids)item(id).run();}
  function enter(text){
    assert.equal(page.id,'feature-text-entry');
    field.value=text;
    field.dispatchEvent(new Event('input'));
    field.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{key:'Enter'}));
    assert.equal(field,null);
  }
  function choose(id){
    press('choose','plate-'+id);
    assert.equal(page.id,'workshop');
    assert.equal(workshop.document.id,id);
  }
  function projection(...ids){
    assert.deepEqual(parts.map(p=>p.plateId),ids);
    assert.deepEqual(parts,workshop.projected());
    assert.deepEqual(workshop.projectedPackages().map(r=>r.packet.document.id),[...new Set(ids)]);
  }
  return {open:app.run,world,item,press,choose,enter,projection,get page(){return page;},
    get parts(){return parts;},get field(){return field;}};
}
async function selection(...ids){
  const {workshop:w,workspace}=device();
  for(const id of ids){
    w.newPlate('Archive '+id,id);
    w.place(box,pose);
    const d=w.vertexDraft;
    for(const xyz of [[0,0,0],[6,0,0],[0,0,7]]){
      d.set({coordinates:xyz.map(String)});d.addLoose();
    }
    d.set({name:id+' fin',faceInput:'1 2'});
  }
  return workspace.exportText(ids.map(id=>'plate/'+id));
}
function host(){
  const dest=device(),w=dest.workshop;
  w.newPlate('House','home');w.place(box,{...pose,x:-12});
  w.replaceRemote({plates:[{id:'home',owned:true,revision:17,document:structuredClone(w.document)}]});
  w.rename('House in progress');
  w.vertexDraft.set({name:'Other draft',coordinates:['-','4','5']});
  const prior=dest.row('home');
  assert.equal(prior.revision,17);assert.ok(prior.committed);
  return {...dest,prior};
}
async function restore({workspace},text){
  const result=await workspace.restore(await workspace.preview(text));
  assert.equal(result.partial,true);
  assert.equal(result.done,result.total);
  assert.equal(await workspace.pending(),null);
}
function resumeFace(k,w,id){
  k.choose(id);
  assert.equal(w.revision,0);
  assert.equal(k.item('vertex-draft').label,'Resume mesh · 3 vertices');
  k.press('vertex-draft');
  assert.match(k.page.description,/Pending face · 1 2\b/);
  assert.equal(w.vertexDraft.read().draft.name,id+' fin');
  k.press('topology','create-face');
  assert.equal(k.field.value,'1 2');
}

function restarted(dest){
  // Only persisted device entries cross this boundary. No retained editor,
  // keyboard visit, in-memory draft or recovery lock can reach the new process.
  const env={...process.env};
  delete env.NODE_TEST_CONTEXT;
  const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--reopen-workshop'],{
    input:JSON.stringify([...dest.data]),encoding:'utf8',env,windowsHide:true,timeout:10000
  });
  assert.equal(result.status,0,result.stderr||result.error?.message);
  const {pid,entries}=JSON.parse(result.stdout);
  assert.notEqual(pid,process.pid);
  return device(entries);
}
if(process.argv[2]==='--reopen-workshop'){
  const dest=device(JSON.parse(readFileSync(0,'utf8'))),w=dest.workshop,k=keyboard(dest);
  k.open();
  assert.equal(w.document.id,'home');
  assert.equal(w.vertexDraft.read().draft.name,'Other draft');
  k.projection('home');
  resumeFace(k,w,'south');
  k.enter('1 2 3');
  k.press('done','draft-undo');
  assert.equal(w.vertexDraft.read().draft.faceInput,'1 2 3');
  k.press('draft-redo','commit','place','done');
  k.projection('home');
  k.choose('home');
  assert.equal(w.revision,17);
  process.stdout.write(JSON.stringify({pid:process.pid,entries:[...dest.data]}));
}else{

test('Workshop reentry reads the appended plate and pending face, then edits and copies through Assembly',async()=>{
  const dest=host(),w=dest.workshop,k=keyboard(dest);
  k.open();k.press('view');
  await restore(dest,await selection('south'));
  assert.ok(!w.documents.some(d=>d.id==='south'));
  assert.equal(dest.saved().active,'home');
  k.open();
  assert.equal(w.document.id,'home');
  const original=dest.row('south').document;
  resumeFace(k,w,'south');
  k.enter('1 2 3');
  k.press('done','draft-undo');
  assert.deepEqual(w.vertexDraft.read().draft.faces,[]);
  k.press('draft-redo');
  assert.deepEqual(w.vertexDraft.read().draft.faces,[[0,1,2]]);
  k.press('commit','place');
  assert.equal(k.page.id,'workshop-adjust');
  assert.equal(w.vertexDraft.read().status,'empty');
  const edited=w.document;
  assert.equal(edited.placements.length,2);
  k.press('done','undo');
  assert.deepEqual(w.document,original);
  k.press('redo');
  assert.deepEqual(w.document,edited);
  k.press('view');k.open();
  assert.equal(w.document.id,'south');
  k.projection('home');
  const restored=dest.row('south');
  assert.equal(restored.workspaceSource.id,'south');
  assert.equal(restored.committed,null);

  k.press('new');k.enter('Live copy');
  const target=w.document.id;
  k.choose('south');
  k.press('select','all','edit','assembly','copy-to','to-'+target);
  k.projection('home');
  k.enter('30 0 0');
  assert.equal(w.document.id,target);
  k.projection('home',target,target);
  assert.equal(k.parts[1].x,pose.x+30);
  assert.deepEqual(k.parts[2].mesh.faces,[[0,1,2]]);
  k.press('done','undo');
  k.projection('home');
  k.press('redo');
  k.projection('home',target,target);
  const reopened=device(dest.data),again=keyboard(reopened);
  again.open();again.projection('home',target,target);
  assert.deepEqual(reopened.row('south'),restored);
  again.choose('home');
  assert.equal(reopened.workshop.revision,17);
  assert.deepEqual(reopened.row('home'),dest.prior);
});

test('A fresh Workshop process continues the saved construction before any manual reload',async()=>{
  const dest=host();
  await restore(dest,await selection('south'));
  const next=restarted(dest);
  assert.deepEqual(next.row('home'),dest.prior);
  assert.equal(next.row('south').vertexDraft,undefined);
  assert.equal(next.row('south').document.placements.length,2);
  assert.equal(next.row('south').document.items.at(-1).name,'south fin');
  assert.equal(next.row('south').revision,0);
  assert.equal(next.row('south').committed,null);
  assert.equal(dest.row('south').vertexDraft.faceInput,'1 2');
});

test('Open device drafts retains a different active plate and its failed mesh save until explicit Retry',async()=>{
  const dest=host(),w=dest.workshop,k=keyboard(dest);
  const save=dest.storage.setItem;
  dest.storage.setItem=(name,value)=>{
    if(name===key)throw Error('Draft quota');
    save(name,value);
  };
  assert.equal(w.vertexDraft.set({name:'Only in this visit'}).status,'memory');
  dest.storage.setItem=save;
  await restore(dest,await selection('south'));
  k.world.savedEnvironment=true;
  k.open();
  assert.equal(k.page.id,'saved-workshop');
  k.press('back');
  assert.equal(k.world.savedEnvironment,true);
  assert.ok(!w.documents.some(d=>d.id==='south'));
  k.open();k.press('device');
  assert.equal(w.document.id,'home');
  assert.match(k.item('vertex-draft').label,/memory only/);
  k.choose('south');
  assert.equal(w.vertexDraft.read().draft.name,'south fin');
  k.choose('home');
  assert.deepEqual(dest.row('home'),dest.prior);
  assert.equal(w.vertexDraft.read().draft.name,'Only in this visit');
  assert.equal(device(dest.data).workshop.vertexDraft.read().draft.name,'Other draft');
  const south=dest.row('south');
  k.press('vertex-draft','retry');
  assert.equal(w.vertexDraft.read().status,'saved');
  assert.equal(dest.row('home').vertexDraft.name,'Only in this visit');
  assert.equal(dest.row('home').revision,17);
  assert.equal(dest.row('home').committed,dest.prior.committed);
  assert.deepEqual(dest.row('south'),south);
  k.projection('home');
});

for(const checkpoint of [0,1]){
  test('Workshop edits a retained plate during partial restore with '+checkpoint+' rows checkpointed',async()=>{
    const dest=host(),w=dest.workshop,k=keyboard(dest),app=dest.workspace;
    const text=await selection('south','west'),review=await app.preview(text);
    const write=dest.storage.setItem;
    let appends=0;
    dest.storage.setItem=(name,value)=>{
      if(checkpoint===0&&name===journal&&JSON.parse(value).status?.done===1 ||
         checkpoint===1&&name===key&&++appends===2)throw Error('Archive interrupted');
      write(name,value);
    };
    await assert.rejects(app.restore(review),/Archive interrupted/);
    dest.storage.setItem=write;
    const pending=await app.pending();
    assert.deepEqual([pending.done,pending.total,pending.partial],[checkpoint,2,true]);
    assert.equal(dest.row('west'),undefined);
    k.open();
    resumeFace(k,w,'south');
    k.enter('1 3 2');
    k.press('done','done','rename');k.enter('Edited during recovery');
    const edited=dest.row('south');
    assert.deepEqual(edited.vertexDraft.faces,[[0,2,1]]);
    k.press('view');
    const reopened=device(dest.data),next=reopened.workspace,editor=keyboard(reopened);
    if(!checkpoint){
      const before=[...reopened.data];
      await assert.rejects(next.resume(),/changed\. Review workspace conflicts again/);
      assert.deepEqual([...reopened.data],before);
      assert.deepEqual(await next.pending(),pending);
      await next.discard();
      const updated=await next.preview(text);
      assert.deepEqual(updated.rows.map(r=>r.status),['conflict','add']);
      const status=await next.restore(updated,{'plate/south':'keep'});
      assert.deepEqual([status.done,status.skipped,status.partial],[1,1,true]);
    }else{
      const status=await next.resume();
      assert.deepEqual([status.done,status.skipped,status.partial],[2,0,true]);
    }
    assert.equal(await next.pending(),null);
    editor.open();
    assert.equal(reopened.workshop.document.name,'Edited during recovery');
    assert.deepEqual(reopened.row('south'),edited);
    assert.equal(reopened.workshop.documents.filter(d=>d.id==='south').length,1);
    editor.choose('west');
    assert.equal(reopened.workshop.vertexDraft.read().draft.faceInput,'1 2');
    editor.choose('home');
    assert.deepEqual(reopened.row('home'),dest.prior);
    editor.projection('home');
  });
}

test('An already-open Rename field keeps the host draft when a conflicting plate arrives as a copy',async()=>{
  const dest=host(),w=dest.workshop,k=keyboard(dest),app=dest.workspace;
  k.open();k.press('rename');
  const review=await app.preview(await selection('home'));
  assert.equal(review.rows[0].status,'conflict');
  await app.restore(review,{'plate/home':'copy'});
  const copy=dest.saved().documents.find(row=>row.workspaceSource?.id==='home'),id=copy.document.id;
  assert.notEqual(id,'home');
  assert.equal(k.field.value,dest.prior.document.name);
  k.enter('House with new stairs');
  assert.equal(w.document.id,'home');
  assert.equal(w.document.name,'House with new stairs');
  assert.equal(w.revision,17);
  assert.equal(dest.row('home').committed,dest.prior.committed);
  assert.deepEqual(dest.row('home').vertexDraft,dest.prior.vertexDraft);
  assert.deepEqual(dest.row(id),copy);
  k.press('undo');
  assert.deepEqual(w.document,dest.prior.document);
  k.press('redo','view');k.open();
  k.choose(id);
  assert.equal(w.vertexDraft.read().draft.plateId,id);
  assert.equal(w.vertexDraft.read().draft.name,'home fin');
  k.choose('home');
  assert.equal(w.document.name,'House with new stairs');
  assert.equal(w.vertexDraft.read().draft.name,'Other draft');
  assert.equal(w.alternatives.length,0);
  k.projection('home');
});

test('Find a piece previews the restored definition and only Place piece adds it to the active local plate',async()=>{
  const dest=host(),k=keyboard(dest);
  await restore(dest,await selection('south'));
  const source=dest.row('south');
  k.open();k.press('new');k.enter('Local placement');
  const target=dest.workshop.document.id;
  k.press('place','find');k.enter('Archive south');
  const found=k.page.items.filter(i=>i.id.startsWith('piece-'));
  assert.deepEqual(found.map(i=>i.label),['Brick · Archive south']);
  k.press(found[0].id,'pose');k.enter('71 15 24 2');
  k.projection('home');
  k.press('place');
  k.projection('home',target);
  const {x,y,z,turn,asset}=k.parts[1];
  assert.deepEqual([x,y,z,turn,asset],[71,15,24,2,'shape/box']);
  assert.deepEqual(dest.row('south'),source);
  assert.deepEqual(dest.row('home'),dest.prior);
});
}
