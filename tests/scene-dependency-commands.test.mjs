import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {inspectSceneDependencies} from '../plate/scene-dependency-inspection.js';
import {captureSceneDependencies,sceneDigest,dependencyContent,sceneGeometryRevision} from '../plate/scene-dependencies.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {sceneCatalog} from '../world/scene-catalog.js';
import {parseSceneSnapshot,selectedScene,selectSceneFile} from '../world/scene-snapshots.js';

function setup(t){
  const values=new Map(),storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  let page,submit,cancel,picker,resumed,visit=0;
  const doc={createElement:()=>picker={click(){}}};
  const factory=new IDBFactory();
  for(const [key,value] of Object.entries({localStorage:storage,indexedDB:factory,document:doc})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const map={id:'backup-strats',worldLayout:{signature:'initial'}},pins=createMinimapPins({makeId:()=>'shared'});
  const source=createMinimapPins({makeId:()=>'shared'});
  const pose={name:'Roof',type:'point',position:{x:0,y:430,z:0}};
  source.create(map.id,pose);source.setAngle(map.id,2);
  const snapshot=include=>{const app={room:'world'};
    return {format:'wf-plate-scene-1',app,session:{format:'wf-plate-session-1',tick:90,actor:{x:1,y:2,z:3}},
      dependencyVersion:1,dependencies:captureSceneDependencies(app,{packages:[],movement:'gravy',gravity:true,
        pins:include?source.exportSet(map.id):undefined})};
  };
  const show=next=>{page?.onClose?.();page=next;visit++;};
  const ctx={show,edit:(l,v,ok,back)=>{show({id:'field'});submit=ok;cancel=back;},
    currentVisit(){const n=visit;return ()=>n===visit;},back:()=>show({id:'closed'}),
    pinsAvailable:()=>true,minimapPins:pins,toast:assert.fail,
    game:{getState:()=>({map,mapId:map.id}),getMovementSource:()=>'spring'},
    world:{canCapture:()=>true,capture:opt=>snapshot(opt?.includePins)},resumeSnapshot:value=>{resumed=value;}};
  const catalog=()=>sceneCatalog({storage,factory,validate:parseSceneSnapshot});
  const action=id=>{
    const item=page.items.find(i=>i.id===id);
    assert.ok(item&&!item.disabled,'Missing '+id+' on '+page.id);
    return item.run;
  };
  const run=id=>action(id)();
  selectSceneFile(JSON.stringify(snapshot(false)),'first.json');
  const open=()=>openDevelopmentCommands(ctx);
  open();
  return {run,action,open,ctx,snapshot,catalog,pins,source,map,pose,show,
    submit:text=>submit(text),cancel:()=>cancel(),page:()=>page,resumed:()=>resumed,
    import:text=>{run('import');picker.files=[{name:'earlier.json',text:()=>Promise.resolve(text)}];return picker.onchange();}};
}

test('an unavailable snapshot stays unselected until explicit staged repair and a confirmed, separate revision',async t=>{
  const a=setup(t),previous=selectedScene(),source=a.snapshot(true);
  source.dependencies.environment.revision='missing-map';
  const original='\uFEFF'+JSON.stringify(source,null,2);
  await a.import(original);
  assert.equal(a.page().id,'scene-dependencies');
  assert.equal(selectedScene(),previous);
  a.run('issues');a.run('entry-0');assert.match(a.page().description,/missing-map/);
  a.run('replace');const expired=a.action('stage');a.run('cancel');expired();
  assert.equal(a.page().id,'scene-reference');
  a.run('replace');a.run('stage');
  assert.equal(a.resumed(),undefined);
  assert.deepEqual(await a.catalog().list(),[]);
  a.run('save-revision');a.cancel();a.run('save-revision');await a.submit('Recovered');
  const saved=selectedScene();
  assert.equal(saved.text,original);assert.equal(saved.filename,'earlier.json');
  assert.deepEqual(saved.branch.dependencies.pins,source.dependencies.pins);
  assert.notEqual(saved.branch.dependencies.environment.revision,'missing-map');
  assert.equal(a.resumed(),undefined);assert.deepEqual(a.pins.forMap(a.map.id),[]);
  await a.run('resume');assert.deepEqual(a.resumed(),saved.branch);
  assert.equal((await a.catalog().open()).text,original);
});

test('source edits and retired submit callbacks cannot displace a later selection or revise a stale scene',async t=>{
  const a=setup(t);
  a.run('include-pins');await a.run('save');
  const saved=selectedScene();
  assert.equal(saved.branch.dependencies.pins.angle,2);
  async function replace(){
    await a.run('dependencies');a.run('sources');a.run('entry-2');
    a.run('replace');a.run('stage');a.run('save-revision');
  }
  await replace();a.open();await a.submit('Expired');
  assert.equal((await a.catalog().list()).length,1);
  await replace();
  await a.catalog().rename(saved.id,'Updated',saved.version);
  await assert.rejects(()=>a.submit('Stale'),/another tab/);
  assert.equal(selectedScene(),saved);
  a.open();await a.run('open');await replace();await a.submit('With spring');
  const current=selectedScene(),parent=await a.catalog().open(saved.id);
  assert.equal(parent.branch.dependencies.movement.id,'gravy');
  assert.notEqual(parent.id,current.id);assert.equal(current.version,parent.version+1);
  assert.equal(current.branch.dependencies.movement.id,'spring');
  assert.equal(current.text,saved.text);
  assert.equal(sceneDigest(current.branch.dependencies.pins),sceneDigest(parent.branch.dependencies.pins));
});

test('saved pin inspection is read-only and a reviewed import expires on a changed layout or keyboard page',async t=>{
  const a=setup(t);
  a.run('include-pins');await a.run('save');
  a.pins.create(a.map.id,{...a.pose,name:'Local'});
  await a.run('dependencies');a.run('sources');a.run('entry-3');a.run('pins');a.run('pin-shared');
  assert.deepEqual(a.page().items.map(i=>i.id),['return']);
  assert.match(a.page().description,/Yaw/);
  a.open();a.run('restore-pins');a.map.worldLayout.signature='changed';
  assert.throws(()=>a.run('replace'),/Map changed/);
  a.open();a.run('restore-pins');const expired=a.action('replace');a.open();expired();
  assert.equal(a.pins.forMap(a.map.id)[0].name,'Local');
  a.run('restore-pins');a.run('replace');
  assert.deepEqual(a.pins.exportSet(a.map.id),a.source.exportSet(a.map.id));
});

for(const imported of [false,true])test((imported?'imported':'named')+
  ' map replacement retains pin history across Resume, Save and reopen',async t=>{
  const a=setup(t),game=createPlateGame(null);
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  a.pins.importSet(a.map.id,a.source.exportSet(a.map.id));
  const world=createWorldPlay(game,()=>null,()=>{},globalThis,null,()=>null,{packages:()=>[],pins:a.pins});
  Object.assign(a.ctx,{game,world,resumeSnapshot:branch=>assert.ok(world.restore(branch))});
  game.press('forward');game.step(23);
  const scene=world.capture({includePins:true}),m=scene.dependencies;
  // A consistent earlier release, including the pin basis and exact recording.
  m.environment.revision='prior-courtyard';
  scene.sharedPlate.nativeRecording.exact.identity.environment={...m.environment};
  const basis=sceneGeometryRevision(m);
  m.pinReferences.geometry=basis;
  m.content=dependencyContent(m);
  const text=imported?'\uFEFF'+JSON.stringify(scene,null,2):JSON.stringify(scene);
  const parent=imported?null:await a.catalog().save({name:'Lookout',text});
  const previous=selectedScene();
  if(imported)await a.import(text);
  else await a.run('open');
  assert.equal(selectedScene(),previous);
  a.run('issues');a.run('entry-0');assert.match(a.page().description,/prior-courtyard/);
  a.run('replace');a.run('stage');a.run('save-revision');await a.submit('New lookout');
  const working=selectedScene();
  assert.notEqual(working.id,parent?.id);
  assert.ok(working.sourceId);
  assert.equal(working.version,(parent?.version??0)+1);
  assert.deepEqual(working.branch.sharedPlate,scene.sharedPlate);
  assert.equal(working.branch.dependencies.pinReferences.sourceGeometry,basis);
  await a.run('resume');game.step(7);
  a.open();await a.run('save');
  await a.run('choose');await a.run('scene-'+working.id);
  const reopened=selectedScene(),next=reopened.branch;
  assert.equal(reopened.id,working.id);
  assert.equal(reopened.version,working.version+1);
  assert.equal(reopened.sourceId,working.sourceId);
  assert.equal(reopened.text,text);
  if(parent)assert.equal((await a.catalog().open(parent.id)).text,text);
  assert.equal(next.session.tick,30);
  assert.deepEqual(next.dependencies.pins,m.pins);
  assert.equal(next.dependencies.pinReferences.sourceGeometry,basis);
  assert.equal(next.dependencies.pinReferences.geometry,sceneGeometryRevision(next.dependencies));
  assert.ok(inspectSceneDependencies(next).some(r=>r.id==='Pin geometry'&&r.revision===basis&&r.error));
  assert.deepEqual(next.sharedPlate.nativeRecording.exact.identity.environment,m.environment);
  game.step(3);
  assert.equal(world.capture().session.tick,33);
  await a.run('resume');
  assert.equal(world.capture().session.tick,30);
  assert.equal(world.capture().dependencies.pinReferences.sourceGeometry,basis);
  // Explicitly including identical device pins starts a fresh basis.
  const device=world.capture({includePins:true}).dependencies;
  assert.deepEqual(device.pins,m.pins);
  assert.equal(device.pinReferences.sourceGeometry,undefined);
});
