import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {savedWorkspace} from '../plate/workspace-commands.js';
import {createWorkshop,createPieceLibrary} from '../plate/plate-workshop.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {createSpiralChallenges} from '../plate/spiral-challenge-store.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {rehearsalDraft,rehearsalPoint} from '../plate/rehearsal-actor.js';
import {movementMacros,newMovementMacro,playMovementMacro} from '../plate/movement-macro.js';
import {selectedScene,selectCatalogScene,parseSceneSnapshot} from '../world/scene-snapshots.js';
import {sceneCatalog} from '../world/scene-catalog.js';

const body='max.rehearsal.body.v1',defs='max.rehearsal.definition.v1/';
const route='1,610,320>2,940,320';
function cabinet(t){
  const data=new Map([['max.sandbox.v1.seed','318']]);
  const storage={key:i=>[...data.keys()][i],get length(){return data.size;},
    getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const browser={data,localStorage:storage,indexedDB:new IDBFactory(),setTimeout,clearTimeout};
  const sandbox=createWorldSandbox(browser),camera=()=>({rightX:1024,rightZ:0});
  const game=createPlateGame(null,{cameraBasis:camera,stepSandbox:sandbox.step});
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,()=>{},browser,sandbox);
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  const workshop=createWorkshop({storage,library:createPieceLibrary([],null)});
  const pins=createMinimapPins({storage}),ctx={world,game,workshop,minimapPins:pins};
  const state=game.getState(),r=world.rehearsals;
  function actor(){
    const row=rehearsalDraft(state,'runner');
    row.name='Doorway';
    row.route=[rehearsalPoint(state.map,390,-207),rehearsalPoint(state.map,490,136)];
    return r.save(row);
  }
  const challenges=createSpiralChallenges(storage,()=>state.map);
  const scenes=sceneCatalog({storage,factory:browser.indexedDB,validate:parseSceneSnapshot});
  return {ctx,r,game,world,browser,data,storage,actor,workshop,pins,challenges,scenes,macros:movementMacros(storage),
    workspace:savedWorkspace(ctx,browser)};
}

// Real Saved work commands, shared keyboard and file serialization. Only
// the mounted surfaces, system file chooser and storage device are stand-ins.
function keyboard(t,d){
  const errors=[],pickers=[],files=[],resumed=[],timers=new Set();
  let page,field,submit;
  const document={body:{append(){}},createElement:tag=>Object.assign(new EventTarget(),{
    append(){},setAttribute(){},select(){},remove(){},
    click(){
      if(tag==='input'){assert.equal(this.type,'file');pickers.push(this);}
      else if(tag==='a')files.push({name:this.download,text:fetch(this.href).then(r=>r.text())});
      else assert.fail(tag);
    }
  })};
  const deck={get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input,back,accept){field=input;submit=accept;},
    openApps(){page?.onClose();page=field=null;}
  };
  const browser={...d.browser,document,setInterval(fn){timers.add(fn);return fn;},clearInterval(fn){timers.delete(fn);}};
  const prior=new Map();
  for(const key of ['window','localStorage','indexedDB','document']){
    prior.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,value:key==='window'?browser:browser[key]});
  }
  const owner=selectedScene(),toast=error=>errors.push(error);
  t.after(()=>{
    deck.openApps();
    assert.equal(timers.size,0);
    for(const [key,value] of prior)if(value)Object.defineProperty(globalThis,key,value);else delete globalThis[key];
    if(selectedScene()!==owner)selectCatalogScene(owner??{branch:d.world.capture()});
  });
  const shared=createFeatureKeyboard({ownerDocument:document,append(){}},()=>deck,toast);
  function open(){
    openDevelopmentCommands({...shared.begin('Saved work'),...d.ctx,toast,pinsAvailable:()=>true,
      returnTo3D:()=>deck.openApps(),resumeSnapshot(snapshot){resumed.push(d.world.restore(snapshot));deck.openApps();}});
  }
  function key(id){
    const k=page?.items.find(row=>row.id===id);
    assert.ok(k,page?.id+' · '+id+' · '+errors.join(' '));
    return k;
  }
  async function press(...ids){
    for(const id of ids){
      const k=key(id);
      assert.ok(!k.disabled,id);
      await k.run();
    }
  }
  async function enter(id,text){await press(id);assert.ok(field);field.value=text;await submit();}
  async function review(text){
    await press('import');
    const p=pickers.at(-1);
    p.files=[new File([text],'selection.json')];
    await p.onchange();
  }
  return {get page(){return page;},press,key,open,review,errors,files,pickers,enter,resumed,back:()=>page.back()};
}

test('Saved work exports only chosen entries through the keyboard across pages, preserving the active rehearsal',async t=>{
  const d=cabinet(t),row=d.actor();
  d.r.start(row);d.game.step(72);d.r.pause(row,true);
  const before=d.data.get(body);
  for(let i=0;i<10;i++)d.challenges.save({name:'Spiral '+i,code:route});
  const k=keyboard(t,d);
  k.open();await k.press('workspace','choose');
  assert.equal(k.page.id,'workspace-selection');
  assert.ok(k.key('export').disabled);
  await k.press('item-0','next','item-8','previous');
  assert.equal(k.key('item-0').pressed,true);
  await k.press('export');
  assert.equal(k.files.length,1);
  assert.equal(k.files[0].name,'MAX-selected-workspace.json');
  const text=await k.files[0].text,packet=JSON.parse(text);
  assert.equal(packet.partial,true);
  assert.deepEqual(packet.rows.map(r=>r.kind),['rehearsal','challenge']);
  assert.deepEqual(packet.rows[0].payload,row);
  assert.ok(!text.includes('checkpoint')&&!text.includes('Spiral 9'));
  assert.equal(before,d.data.get(body));
  assert.equal(d.r.status().ticks,72);
  assert.deepEqual(k.errors,[]);
});

test('a partial file restores without activating the actor and reopens in the normal editor and scene player',async t=>{
  const a=cabinet(t),d=cabinet(t),row=a.actor();
  a.r.start(row);a.game.step(36);
  const scene=await a.scenes.save({name:'Saved doorway',text:JSON.stringify(a.world.capture())});
  const text=await a.workspace.exportText(['scene/'+scene.id,'rehearsal/'+row.id]);
  const k=keyboard(t,d);
  k.open();await k.press('workspace');await k.review(text);
  assert.equal(k.page.id,'workspace-review');
  assert.equal(d.data.has(defs+row.id),false);
  assert.deepEqual(await d.browser.indexedDB.databases(),[]);
  await k.press('restore');
  assert.match(k.page.description,/2 of 2/);
  assert.equal(d.r.status().actor,undefined);
  assert.equal(d.data.has(body),false);
  assert.deepEqual(d.r.open(row.id),row);
  await k.back();await k.press('rehearsal','choose',row.id,'edit','add','save','start');
  assert.equal(d.r.open(row.id).revision,2);
  assert.equal(d.r.open(row.id).route.length,3);
  d.game.step(54);assert.equal(d.r.status().ticks,54);
  await k.press('pause','remove','play');
  k.open();await k.press('choose','scene-'+scene.id,'resume');
  assert.deepEqual(k.resumed,[true]);
  assert.equal(d.world.capture().session.tick,scene.tick);
  assert.deepEqual(k.errors,[]);
});

test('a different local route and an occupied macro require both decisions before any mutation',async t=>{
  const a=cabinet(t),d=cabinet(t),row=a.actor();
  const m=a.macros.save({...newMovementMacro('Straight','gravy'),sequence:[{action:'right',ticks:3}]});
  const text=await a.workspace.exportText(['rehearsal/'+row.id,'movement-macro/'+m.id]);
  d.data.set(defs+row.id,JSON.stringify({...row,name:'Other route'}));
  d.macros.save({...m,name:'Local'});
  const before=new Map(d.data),k=keyboard(t,d);
  k.open();await k.press('workspace');await k.review(text);
  assert.ok(k.key('restore').disabled);
  await k.press('resolve','replace');
  assert.ok(k.key('restore').disabled);
  await k.press('resolve','copy');
  assert.deepEqual(d.data,before);
  assert.deepEqual(await d.browser.indexedDB.databases(),[]);
  await k.press('restore');
  assert.equal(d.r.list().length,2);
  assert.equal(d.r.open(row.id).name,'Other route');
  const copy=d.r.open(d.r.list().find(r=>r.id!==row.id).id);
  assert.deepEqual(copy,{...row,id:copy.id});
  assert.equal(d.data.has(body),false);
  assert.deepEqual(playMovementMacro(d.macros.open(m.id),'gravy'),playMovementMacro(m,'gravy'));
  assert.deepEqual(k.errors,[]);
});

for(const action of ['resume','discard'])test('interrupted selection offers only the pending '+action+' steps after reopening',async t=>{
  const a=cabinet(t),d=cabinet(t),row=a.actor(),c=a.challenges.save({name:'Rungs',code:route});
  const text=await a.workspace.exportText(['rehearsal/'+row.id,'challenge/'+c.id]);
  const write=d.storage.setItem;
  d.storage.setItem=(key,value)=>{
    if(key.startsWith('max.spiral-challenge.'))throw new DOMException('Full','QuotaExceededError');
    write(key,value);
  };
  const k=keyboard(t,d);
  k.open();await k.press('workspace');await k.review(text);await k.press('restore');
  assert.equal(k.page.id,'workspace-home');
  assert.match(k.page.description,/Interrupted restore · 1 of 2/);
  assert.equal(k.key('import').disabled,true);
  assert.equal(d.challenges.lookup(c.id),null);
  const unchanged=d.data.get(defs+row.id);
  assert.ok(unchanged);assert.equal(d.data.has(body),false);
  d.storage.setItem=write;
  k.open();await k.press('workspace',action);
  if(action==='discard'){
    assert.equal(k.page.id,'workspace-discard');
    assert.match(k.page.description,/Completed writes stay/);
    await k.press('confirm');
    assert.equal(d.challenges.lookup(c.id),null);
  }else assert.deepEqual(d.challenges.open(c.id),c);
  assert.equal(d.data.get(defs+row.id),unchanged);
  assert.equal(await d.workspace.pending(),null);
  assert.equal(k.key('import').disabled,false);
  assert.deepEqual(k.errors,[]);
});

test('orphaned paused positions require a copy and cannot silently reactivate after a workspace restore',async t=>{
  const a=cabinet(t),d=cabinet(t),row=a.actor();
  a.r.start(row);a.game.step(36);a.r.pause(row,true);
  const checkpoint=a.data.get(body);
  d.data.set(body,checkpoint);
  const text=await a.workspace.exportText(['rehearsal/'+row.id]);
  const staged=await d.workspace.preview(text);
  assert.equal(staged.rows[0].status,'conflict');
  assert.deepEqual(staged.rows[0].choices,['keep','copy']);
  await d.workspace.restore(staged,{[staged.rows[0].key]:'copy'});
  d.r.reload();
  assert.equal(d.r.status().actor,undefined);
  assert.equal(d.data.get(body),checkpoint);
  assert.equal(d.data.has(defs+row.id),false);
  const [saved]=d.r.list();
  assert.notEqual(saved.id,row.id);
  assert.deepEqual(d.r.open(saved.id),{...row,id:saved.id});
});

test('stale chooser completion, invalid bytes, oversized files and old conflict callbacks cannot write or displace pages',async t=>{
  const a=cabinet(t),d=cabinet(t),row=a.actor();
  const text=await a.workspace.exportText(['rehearsal/'+row.id]);
  const k=keyboard(t,d);
  k.open();await k.press('workspace','import');
  const held=k.pickers[0];
  let finish;
  held.files=[{size:1,arrayBuffer:()=>new Promise(r=>{finish=r;})}];
  const read=held.onchange();
  await k.press('import');
  finish(new TextEncoder().encode(text));await read;
  assert.equal(k.page.id,'workspace-home');
  const p=k.pickers[1];p.files=[new File([Uint8Array.of(255)],'bad.json')];await p.onchange();
  assert.equal(k.errors.length,1);
  await k.press('import');
  const large=k.pickers[2];large.files=[{size:96e6+1,arrayBuffer:assert.fail}];await large.onchange();
  assert.match(k.errors.pop(),/96 MB/);
  const invalid=JSON.parse(text);invalid.rows[0].payload.checkpoint={};
  await k.review(JSON.stringify(invalid));
  assert.match(k.errors.pop(),/exact saved rehearsal/);
  await k.review(text);
  const oldRestore=k.key('restore').run;
  await k.back();k.open();await k.press('workspace');await k.review(text);
  await oldRestore();
  assert.equal(k.page.id,'workspace-review');
  assert.equal(d.r.list().length,0);
  assert.equal(await d.workspace.pending(),null);
  assert.deepEqual(await d.browser.indexedDB.databases(),[]);
});
