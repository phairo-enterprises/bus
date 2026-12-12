import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createWorkspace} from '../plate/development-workspace.js';
import {movementWorkspaceOwners} from '../plate/workspace-movement.js';
import {challengeWorkspaceOwners} from '../plate/workspace-challenges.js';
import {plateWorkspaceOwners} from '../plate/workspace-plates.js';
import {pinWorkspaceOwners} from '../plate/workspace-pins.js';
import {createMovementLibrary} from '../plate/component-traversal.js';
import {MOVEMENT_COMPONENTS} from '../plate/plate-movement.js';
import {movementMacros,newMovementMacro,playMovementMacro} from '../plate/movement-macro.js';
import {nativeVariant} from '../plate/native-movement-trials.js';
import {createSpiralChallenges} from '../plate/spiral-challenge-store.js';
import {spiralPlates} from '../plate/dev-spiral-path.js';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {workshopStorageKey} from '../plate/workshop-revisions.js';
import {createMinimapPins} from '../plate/minimap-pins.js';

const {IDBFactory}=createRequire(import.meta.url)('fake-indexeddb');
const library=createPieceLibrary([],null),journal='max-development-restore-v1';
const map='lacks-momentum',other='mark-bridge',plate='arch';
const route='1,610,320>2,940,320',short='1,620,320>1,680,320';
const pin={mapId:map,id:'landing',name:'Landing',type:'point',enabled:true,reach:130,
  position:{x:320,y:-413,z:-101},yaw:1,pitch:-.2,roll:.02};
const kinds=['movement-variant','movement-macro','challenge','plate','pins'];
const counts=s=>[s.total,s.done,s.skipped,s.partial];

// Only the device boundary is simulated. Each reopen reconstructs every
// catalog, including the workshop and the map-specific pins, from saved data.
function device(indexed=false){
  const data=new Map(),writes=[],hooks={};
  const storage={get length(){return data.size;},key:i=>[...data.keys()][i],
    getItem:k=>data.get(k)??null,removeItem(k){writes.push(k);data.delete(k);},
    setItem(k,v){hooks.before?.(k,v);writes.push(k);data.set(k,v);hooks.after?.(k,v);}};
  return {storage,data,writes,hooks,factory:indexed?new IDBFactory():null};
}
function open({storage,factory},active=map){
  const workshop=createWorkshop({storage,library}),pins=createMinimapPins({storage});
  const owners=[...movementWorkspaceOwners(storage),...challengeWorkspaceOwners(storage),
    ...plateWorkspaceOwners(workshop),...pinWorkspaceOwners({store:pins,currentMapId:()=>active})];
  return {workspace:createWorkspace({storage,factory,owners}),workshop,pins,
    variants:createMovementLibrary(storage),macros:movementMacros(storage),
    challenges:createSpiralChallenges(storage,()=>({id:'backup-strats',space:{plates:spiralPlates}}))};
}
async function selection(){
  const source=device(),s=open(source);
  const origin='gravy@'+nativeVariant('gravy').component.sourceDigest;
  const v=s.variants.saveVariant({name:'Run',preset:'gravy',origin,source:MOVEMENT_COMPONENTS.gravy});
  const m=s.macros.save({...newMovementMacro('Approach',v),sequence:[{action:'right',ticks:8}]});
  const c=s.challenges.save({name:'Climb',code:route});
  s.workshop.newPlate('Arch',plate);
  const draft=s.workshop.vertexDraft;
  for(const xyz of [[0,0,0],[4,0,0],[0,0,4]]){
    draft.set({coordinates:xyz.map(String)});draft.addLoose();
  }
  draft.set({name:'Unfinished arch',faceInput:'1 3'});
  s.pins.importPin(pin);s.pins.setAngle(map,.75);
  const pins=s.pins.exportSet(map);
  s.workshop.newPlate('Omitted plate','outside');
  s.challenges.save({name:'Omitted route',code:short});
  s.pins.importPin({...pin,mapId:other,name:'Omitted pin'});
  source.data.set('max.spiral.v1/reward/1','Omitted reward');
  const keys=['movement-variant/'+v.id,'movement-macro/'+m.id,'challenge/'+c.id,'plate/'+plate,'pins/'+map];
  const text=await s.workspace.exportText(keys);
  return {v,m,c,pins,keys,text,source};
}
function conflicts(d,{v,m,c}){
  const s=open(d);
  s.variants.importVariant({...v,name:'Local run'});
  s.macros.save({...m,name:'Local approach'});
  s.challenges.importDefinition({...c,name:'Local climb'});
  s.workshop.newPlate('Local arch',plate);s.workshop.vertexDraft.set({name:'My draft'});
  s.workshop.select('home');s.pins.importPin({...pin,name:'Local landing'});
  d.writes.length=0;
}
function protect(d,seed){
  const s=open(d);
  s.workshop.newPlate('Stay active','home');
  s.pins.importPin({...pin,mapId:other,name:'Private corner'});
  d.data.set('wf-local-save-v1','Existing recording');
  d.data.set('max.spiral.v1/earned/1','1');
  const before=new Map(d.data);
  if(seed)conflicts(d,seed);
  const row=()=>JSON.parse(d.storage.getItem(workshopStorageKey)).documents.find(r=>r.document.id==='home');
  const home=row();
  d.writes.length=0;
  return ()=>{
    for(const [k,v] of before)if(k!==workshopStorageKey)assert.equal(d.data.get(k),v,k);
    assert.deepEqual(row(),home);
    const next=open(d);
    assert.equal(next.workshop.document.id,'home');
    assert.equal(next.pins.exportPin(other,pin.id).name,'Private corner');
  };
}

test('a partial five-kind selection reopens, replays and continues editing through native catalogs',async()=>{
  const {text,v,m,c,pins,keys,source}=await selection(),file=JSON.parse(text);
  assert.equal(file.partial,true);
  assert.deepEqual(file.rows.map(r=>r.kind),kinds);
  assert.doesNotMatch(text,/Omitted|earned|reward/);
  const d=device(),untouched=protect(d),s=open(d),review=await s.workspace.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),kinds.map(()=>'add'));
  assert.deepEqual(d.writes,[]);
  assert.deepEqual(counts(await s.workspace.restore(review)),[5,5,0,true]);
  untouched();
  const next=open(d),before=[...d.writes],same=await next.workspace.preview(text);
  assert.deepEqual(counts(await next.workspace.restore(same)),[5,0,5,true]);
  assert.deepEqual(d.writes,before);
  assert.equal(await next.workspace.exportText(keys),text);
  const variant=next.variants.exportVariant(v.id),macro=next.macros.open(m.id);
  assert.deepEqual(playMovementMacro(macro,variant),playMovementMacro(m,v));
  const edited=next.variants.saveVariant({...variant,name:'Run two'},'replace');
  const sequence=[...macro.sequence,{action:'left',ticks:3}];
  next.macros.save({...macro,sequence},'replace',macro);
  next.challenges.save({...c,code:short},c);
  next.workshop.select(plate);
  const draft=next.workshop.vertexDraft;
  assert.equal(draft.read().draft.faceInput,'1 3');
  draft.set({faceInput:'1 3 2'});draft.addFace();
  const placed=draft.commit('place',{pose:{x:2,y:19,z:4,turn:0},color:3});
  assert.deepEqual(next.pins.exportSet(map),pins);
  next.pins.update(map,pin.id,{name:'Revised landing'});
  const live=open(d);
  assert.equal(live.variants.openVariant(v.id).revision,v.revision+1);
  assert.equal(playMovementMacro(live.macros.open(m.id),edited).frames.length,12);
  assert.equal(live.challenges.open(c.id).revision,c.revision+1);
  assert.equal(live.workshop.document.placements.at(-1).id,placed);
  assert.equal(live.pins.exportPin(map,pin.id).name,'Revised landing');
  assert.equal(await open(source).workspace.exportText(keys),text);
});

test('all decisions precede staging and a lost plate checkpoint reuses both reviewed copy IDs',async()=>{
  const packet=await selection(),{v,m,c,pins,keys,text}=packet,d=device(),untouched=protect(d,packet);
  const w=open(d).workspace,review=await w.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),kinds.map(()=>'conflict'));
  const [variant,macro,challenge,arch,area]=keys;
  const decisions={[variant]:'copy',[macro]:'replace',[challenge]:'keep',[arch]:'copy',[area]:'replace'};
  for(const invalid of [{[area]:undefined},{[challenge]:'replace'},{[arch]:'replace'}]){
    await assert.rejects(w.restore(review,{...decisions,...invalid}),/conflict resolution/);
    assert.equal(await w.pending(),null);assert.deepEqual(d.writes,[]);
  }
  d.hooks.before=(key,value)=>{
    if(key===journal && JSON.parse(value).status?.done===3)throw Error('Lost progress marker');
  };
  await assert.rejects(w.restore(review,decisions),/Lost progress marker/);
  delete d.hooks.before;
  const {status,plan}=JSON.parse(d.storage.getItem(journal));
  assert.deepEqual(counts(status),[5,2,1,true]);
  assert.deepEqual(plan.map(r=>r.kind),[kinds[0],kinds[1],'plate','pins']);
  const variantCopy=plan[0].target,plateCopy=plan[2].target;
  assert.notEqual(v.id,variantCopy);assert.notEqual(plate,plateCopy);
  const saved=open(d);
  assert.deepEqual(saved.variants.exportVariant(variantCopy),{...v,id:variantCopy});
  assert.equal(saved.workshop.documents.filter(x=>x.id===plateCopy).length,1);
  assert.equal(saved.pins.exportPin(map,pin.id).name,'Local landing');
  const revised=saved.variants.saveVariant({...v,id:variantCopy,name:'Edited after checkpoint'},'replace');
  const recovered=open(d),start=d.writes.length;
  assert.deepEqual(counts(await recovered.workspace.resume()),[5,4,1,true]);
  assert.deepEqual(d.writes.slice(start).filter(k=>k!==journal),['max.minimap-set.v1/'+map]);
  assert.equal(await recovered.workspace.pending(),null);
  untouched();
  const next=open(d);
  assert.equal(next.variants.variants().length,2);
  assert.deepEqual(next.variants.exportVariant(variantCopy),revised);
  assert.equal(next.variants.exportVariant(v.id).name,'Local run');
  assert.deepEqual(next.macros.open(m.id),m);
  assert.equal(next.challenges.open(c.id).name,'Local climb');
  assert.deepEqual(next.pins.exportSet(map),pins);
  next.workshop.select(plate);assert.equal(next.workshop.vertexDraft.read().draft.name,'My draft');
  next.workshop.select(plateCopy);assert.equal(next.workshop.vertexDraft.read().draft.faceInput,'1 3');
  next.workshop.vertexDraft.set({faceInput:'1 3 2'});next.workshop.vertexDraft.addFace();
  assert.equal(open(d).workshop.vertexDraft.read().draft.faces.length,1);
});

function destinations({v,m,c}){
  return ['wf.movement-variant.v1/'+v.id,'max.movement-macro.v1/'+m.id,
    'max.spiral-challenge.v1/'+c.id,workshopStorageKey,'max.minimap-set.v1/'+map];
}
async function stopBefore(d,packet,cut){
  const w=open(d).workspace,review=await w.preview(packet.text),keys=destinations(packet);
  let stopped=false;
  d.hooks.before=k=>{if(k===keys[cut]){stopped=true;throw Error('Device interrupted');}};
  await assert.rejects(w.restore(review));
  delete d.hooks.before;
  assert.equal(stopped,true);
  assert.deepEqual(d.writes,keys.slice(0,cut));
  const status=await w.pending();
  assert.deepEqual(counts(status),[5,cut,0,true]);
  return status;
}

for(let cut=1;cut<kinds.length;cut++){
  test('IndexedDB interruption between '+kinds[cut-1]+' and '+kinds[cut]+' reopens exactly once',async()=>{
    const packet=await selection(),d=device(true),untouched=protect(d);
    const original=await stopBefore(d,packet,cut);
    const a=open(d).workspace,b=open(d).workspace;
    assert.deepEqual(await a.pending(),original);
    const results=await Promise.allSettled([a.resume(),b.resume()]);
    const success=results.filter(r=>r.status==='fulfilled'),fail=results.filter(r=>r.status==='rejected');
    assert.equal(success.length,1);assert.equal(fail.length,1);
    assert.match(fail[0].reason.message,/No workspace restore is pending/);
    assert.deepEqual(success[0].value,{...original,done:5});
    assert.equal(await b.pending(),null);
    assert.deepEqual(d.writes,destinations(packet));
    assert.equal(await open(d).workspace.exportText(packet.keys),packet.text);
    untouched();
  });
}

test('a changed final pin blocks every earlier add before staging',async()=>{
  const {keys,text}=await selection(),d=device(),untouched=protect(d);
  const peer=open(d).pins;
  peer.importPin({...pin,name:'Local'});
  const w=open(d).workspace,review=await w.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),['add','add','add','add','conflict']);
  peer.update(map,pin.id,{name:'Newer edit'});
  const before=[...d.data];d.writes.length=0;
  await assert.rejects(w.restore(review,{[keys[4]]:'replace'}),/changed/i);
  assert.equal(await w.pending(),null);
  assert.deepEqual(d.writes,[]);assert.deepEqual([...d.data],before);
  untouched();
});

test('recovery checks the last map before writing earlier kinds and retains later edits on discard',async()=>{
  const packet=await selection(),d=device(true),untouched=protect(d);
  const {text,v,keys}=packet,status=await stopBefore(d,packet,1);
  const peer=open(d);
  const edit=peer.variants.saveVariant({...v,name:'Later run'},'replace');
  d.writes.length=0;
  await assert.rejects(open(d,other).workspace.resume(),/Open lacks-momentum/);
  assert.deepEqual(d.writes,[]);
  peer.pins.importPin({...pin,name:'New local point'});
  const before=[...d.data],w=open(d).workspace,choices={[keys[0]]:'keep',[keys[4]]:'keep'};
  d.writes.length=0;
  await assert.rejects(w.resume(),/changed/i);
  assert.deepEqual(await w.pending(),status);
  await assert.rejects(w.restore(await w.preview(text),choices),/pending restore/);
  await w.discard();
  assert.equal(await w.pending(),null);
  assert.deepEqual(d.writes,[]);assert.deepEqual([...d.data],before);
  const next=open(d).workspace;
  assert.deepEqual(counts(await next.restore(await next.preview(text),choices)),[5,3,2,true]);
  assert.deepEqual(d.writes,destinations(packet).slice(1,4));
  assert.deepEqual(open(d).variants.openVariant(v.id),edit);
  assert.equal(open(d).pins.exportPin(map,pin.id).name,'New local point');
  untouched();
});

test('a competing insert at the plate commit stops the pending pin and preserves the completed work',async()=>{
  const packet=await selection(),{text,c}=packet,d=device(true),untouched=protect(d);
  const w=open(d).workspace,review=await w.preview(text),peer=open(d).pins;
  d.hooks.after=k=>{
    if(k===workshopStorageKey)peer.importPin({...pin,name:'Arrived during append'});
  };
  await assert.rejects(w.restore(review),/changed/i);
  delete d.hooks.after;
  const saved=open(d),start=d.writes.length;
  assert.deepEqual(counts(await saved.workspace.pending()),[5,4,0,true]);
  assert.deepEqual(saved.challenges.open(c.id),c);
  assert.equal(saved.pins.exportPin(map,pin.id).name,'Arrived during append');
  assert.equal(d.writes.includes(destinations(packet)[4]),false);
  await assert.rejects(saved.workspace.resume(),/changed/i);
  assert.equal(d.writes.length,start);untouched();
  saved.workshop.select(plate);
  saved.workshop.vertexDraft.set({faceInput:'1 3 2'});saved.workshop.vertexDraft.addFace();
  await saved.workspace.discard();
  assert.equal(open(d).workshop.vertexDraft.read().draft.faces.length,1);
});

test('a reserved plate copy taken during interruption blocks the challenge and pins until re-review',async()=>{
  const packet=await selection(),{text,keys}=packet,d=device();
  open(d).workshop.newPlate('Local arch',plate);
  const w=open(d).workspace,decisions={[keys[3]]:'copy'};
  d.hooks.before=(k,v)=>{
    if(k===journal && JSON.parse(v).status?.done===2)throw Error('Stopped after macro');
  };
  await assert.rejects(w.restore(await w.preview(text),decisions),/Stopped after macro/);
  delete d.hooks.before;
  const {plan,status}=JSON.parse(d.storage.getItem(journal)),reserved=plan[3].target;
  assert.notEqual(reserved,plate);assert.deepEqual(counts(status),[5,1,0,true]);
  const peer=open(d).workshop;
  peer.newPlate('Peer',reserved);peer.vertexDraft.set({name:'Peer draft'});
  const before=[...d.data],resumed=open(d).workspace;
  d.writes.length=0;
  await assert.rejects(resumed.resume(),/changed/i);
  assert.deepEqual(await resumed.pending(),status);
  assert.deepEqual(d.writes,[]);assert.deepEqual([...d.data],before);
  await resumed.discard();
  const fresh=open(d).workspace,review=await fresh.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),['same','same','add','conflict','add']);
  assert.deepEqual(counts(await fresh.restore(review,decisions)),[5,3,2,true]);
  const next=open(d);
  assert.equal(next.workshop.document.id,reserved);
  assert.equal(next.workshop.vertexDraft.read().draft.name,'Peer draft');
  const copies=next.workshop.documents.filter(x=>x.name==='Arch');
  assert.equal(copies.length,1);assert.notEqual(copies[0].id,reserved);
  next.workshop.select(copies[0].id);assert.equal(next.workshop.vertexDraft.read().draft.faceInput,'1 3');
  assert.deepEqual(next.challenges.open(packet.c.id),packet.c);
  assert.deepEqual(next.pins.exportSet(map),packet.pins);
});

test('one UUID across macro, challenge and plate keeps independent decisions even with a missing catalog',async()=>{
  const s=open(device()),c=s.challenges.save({name:'Source climb',code:route}),id=c.id;
  const m=s.macros.save({...newMovementMacro('Approach','gravy'),id,sequence:[{action:'right',ticks:3}]});
  s.workshop.newPlate('Source arch',id);s.workshop.vertexDraft.set({name:'Source draft'});
  const keys=['movement-macro/'+id,'challenge/'+id,'plate/'+id];
  const text=await s.workspace.exportText(keys);
  const d=device(),local=open(d);
  local.macros.save({...m,name:'Earlier macro'});
  local.challenges.importDefinition({...c,name:'Earlier route'});
  local.workshop.newPlate('Earlier arch',id);
  const partial=createWorkspace({storage:d.storage,factory:null,
    owners:[...movementWorkspaceOwners(d.storage),...challengeWorkspaceOwners(d.storage)]});
  d.writes.length=0;
  await assert.rejects(partial.preview(text),/Unsupported workspace catalog/);
  const w=open(d).workspace,review=await w.preview(text);
  assert.deepEqual(review.rows.map(r=>r.key),keys);
  await assert.rejects(w.restore(review,{[id]:'keep'}),/conflict resolution/);
  assert.deepEqual(d.writes,[]);
  const choices={[keys[0]]:'replace',[keys[1]]:'keep',[keys[2]]:'copy'};
  assert.deepEqual(counts(await w.restore(review,choices)),[3,2,1,true]);
  const next=open(d);
  assert.deepEqual(next.macros.open(id),m);
  assert.equal(next.challenges.open(id).name,'Earlier route');
  assert.equal(next.workshop.document.name,'Earlier arch');
  const copy=next.workshop.documents.find(r=>r.name==='Source arch');
  assert.notEqual(copy.id,id);next.workshop.select(copy.id);
  assert.equal(next.workshop.vertexDraft.read().draft.name,'Source draft');
});

test('a failed final journal cleanup cannot replay completed owners over continuing edits',async()=>{
  const {text,m,c}=await selection(),d=device(),untouched=protect(d),w=open(d).workspace;
  d.hooks.before=(k,v)=>{if(k===journal && !JSON.parse(v).status)throw Error('Cleanup interrupted');};
  await assert.rejects(w.restore(await w.preview(text)),/Cleanup interrupted/);
  delete d.hooks.before;
  const done=await w.pending();assert.deepEqual(counts(done),[5,5,0,true]);untouched();
  const next=open(d);
  next.macros.save({...m,name:'Edited macro'},'replace',m);
  next.challenges.save({...c,code:short},c);
  next.workshop.select(plate);next.workshop.vertexDraft.set({name:'Edited face'});
  next.pins.update(map,pin.id,{name:'Edited landing'});
  const records=()=>[...d.data].filter(([k])=>k!==journal);
  const before=records(),reopened=open(d,other).workspace;
  d.writes.length=0;
  assert.deepEqual(await reopened.resume(),done);
  assert.deepEqual(d.writes,[journal]);
  assert.equal(await reopened.pending(),null);assert.deepEqual(records(),before);
});
