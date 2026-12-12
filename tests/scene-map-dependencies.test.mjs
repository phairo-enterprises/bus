import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {MAP_CATALOG,MAP_CHUNKS} from '../plate/map-catalog.js';
import {ZERO_MAPS} from '../plate/zero-maps.js';
import {addDepthCourse} from '../plate/course-slope.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {createMinimapPins,resolvePinSet} from '../plate/minimap-pins.js';
import {unitsPerMetre as unit} from '../plate/community-geometry.js';
import {activityMapId} from '../plate/activities-world.js';
import {createLocalPlates} from '../plate/local-link-plates.js';
import {createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {buildWorkshopMeshes} from '../plate/workshop-geometry.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {captureSceneDependencies,resolveSceneDependencies,sceneMap,sceneDigest} from '../plate/scene-dependencies.js';
import {inspectSceneDependencies,stageSceneDependency} from '../plate/scene-dependency-inspection.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const hub='backup-strats',pose={x:0,y:0,z:0};
const wire=data=>JSON.parse(JSON.stringify(data));
const row=(scene,kind)=>inspectSceneDependencies(scene).find(r=>r.kind===kind);
const errors=scene=>inspectSceneDependencies(scene).filter(r=>r.error);
function memory(){
  const rows=new Map();
  return {get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
}
function restored(mapId=hub,course){
  const west=mapId==='lacks-momentum',store=createMinimapPins(),storage=memory();
  const floor=id=>course.plates.find(p=>p.id===id).floor;
  const watch={id:'watch',mapId,name:'Watch',type:'directional',enabled:true,yaw:west?Math.PI/2:0,
    pitch:-.2,roll:.02,reach:260,position:course?
      {x:west?780:775,y:60-floor(west?'momentum-west-lip':'bridge-crown-north'),z:west?96:-104}:
      {x:840,y:-345,z:50}};
  store.importPin(watch);
  store.importPin({id:'compass',mapId,name:'Compass',type:'point',enabled:true,yaw:.8,pitch:0,roll:0,reach:90,
    position:!course?{x:820,y:-388,z:132}:west?{x:320,y:55-floor('momentum-first-rise'),z:-101}:
      {x:343,y:24-floor('bridge-west-pier'),z:-120}});
  store.importPin({...watch,id:'disabled',name:'Disabled',enabled:false,yaw:watch.yaw+Math.PI});
  store.setAngle(mapId,west?1.3:2.1);
  const packet=wire(store.exportSet(mapId));
  assert.ok(createMinimapPins({storage}).importSet(mapId,packet).committed);
  const reopened=createMinimapPins({storage});
  assert.deepEqual(reopened.exportSet(mapId),packet);
  return reopened;
}
function save({app={room:'world',...createLocalPlates().snapshot()},packages=[],parts=[],
    pins=restored(sceneMap(app)).exportSet(sceneMap(app))}={}){
  const dependencies=captureSceneDependencies(app,{packages,parts,pins,movement:'runner',gravity:true});
  return parseSceneSnapshot(JSON.stringify({format:'wf-plate-scene-1',app,dependencyVersion:1,dependencies,
    session:{format:'wf-plate-session-1',tick:0,actor:pose}}));
}
function reject(scene,kind,match){
  assert.ok(row(scene,kind)?.error,'Expected a problem on '+kind);
  assert.throws(()=>resolveSceneDependencies(scene),match);
}
function workshop(){
  const library=createPieceLibrary([],null);
  let n=0;
  const w=createWorkshop({storage:memory(),library,makeId:p=>p+'-'+(++n)});
  w.newPlate('Pin target','pin-target');
  const id=w.place(library.entries.find(e=>e.id==='shape/box'),{x:780,y:10,z:96,turn:0});
  const take=()=>({packages:w.projectedPackages(),parts:w.projected()});
  const saved=take();
  w.move([id],{x:1220,y:10,z:96,turn:0});
  const moved=take();
  assert.deepEqual(saved.packages[0].packet.source,moved.packages[0].packet.source);
  assert.notDeepEqual(saved.parts,moved.parts);
  return {saved,moved};
}
function floor(scene){
  const layout=resolveSceneDependencies(scene).compose(null);
  return layout.space.plates.find(p=>p.workshop==='pin-target');
}

test('supported rooms resolve against the actual activity IDs and reject a different room’s pin set',()=>{
  for(const room of ['world','rat','house','cloud']){
    const app={room,outer:room==='world'?null:pose},id=room==='world'?hub:activityMapId(room);
    const scene=save({app});
    assert.equal(scene.dependencies.environment.mapId,id);
    assert.deepEqual(errors(scene),[]);
    assert.equal(resolveSceneDependencies(scene).pins.mapId,id);
    const other=id===hub?activityMapId('house'):hub;
    assert.throws(()=>save({app,pins:restored(other).exportSet(other)}),/belongs to|map/i);
  }
});

test('a missing map, wrong map with the same release revision and obsolete revision all block resolution',()=>{
  const scene=save(),env=scene.dependencies.environment;
  for(const bad of [undefined,{...env,mapId:'world-no-such-room'},{...env,revision:'0'.repeat(64)}]){
    const copy=wire(scene);
    copy.dependencies.environment=bad;
    reject(copy,'map',/map/i);
  }
});

test('moving to a changed historical city with the original layout reference fails, including after map staging',()=>{
  const scene=save(),city=createLocalPlates(scene.app);
  city.add('Extra floor','https://example.test/extra',0);
  assert.ok(city.layout.space.plates.some(p=>p.id.includes('link-1')));
  const changed={...scene,app:{...scene.app,...city.snapshot()}};
  reject(changed,'layout',/layout/i);
  assert.throws(()=>resolveSceneDependencies(stageSceneDependency(changed,{kind:'map',id:hub})),/layout/i);
});

test('missing angle or wrong per-pin map fails on the pin row before restoration',()=>{
  const scene=save();
  for(const damage of [p=>delete p.angle,p=>p.pins[0].mapId='mark-bridge']){
    const copy=wire(scene);damage(copy.dependencies.pins);
    reject(copy,'pins',/pin/i);
    assert.ok(!row(copy,'pins').source);
  }
});

test('embedded pins stay restorable when a local pin is omitted, moved under its original ID or rotated',t=>{
  const store=restored(),saved=store.exportSet(hub),scene=save({pins:saved});
  const expected=wire(saved),watch=saved.pins[0];
  for(const action of ['omit','move','turn','angle']){
    if(action==='omit')store.remove(hub,watch.id);
    if(action==='move')store.importPin({...watch,position:{...watch.position,x:watch.position.x+450}});
    if(action==='turn')store.importPin({...watch,yaw:watch.yaw+Math.PI});
    if(action==='angle'){store.importPin(watch);store.setAngle(hub,.5);}
    const actual=store.exportSet(hub);
    assert.notDeepEqual(actual,expected);
    if(action!=='omit')assert.equal(actual.pins.find(p=>p.id===watch.id).id,watch.id);
    const resolved=resolveSceneDependencies(scene),ref=row(scene,'pins');
    assert.deepEqual(resolved.pins,expected);
    assert.deepEqual(ref.source,expected);
    const local=stageSceneDependency(scene,ref,actual);
    assert.deepEqual(resolveSceneDependencies(local).pins,actual);
    assert.notEqual(row(local,'pins').revision,ref.revision);
    assert.deepEqual(scene.dependencies.pins,expected);
    t.diagnostic(JSON.stringify({action,recorded:ref.revision,working:row(local,'pins').revision}));
  }
});

test('changed or absent selected workshop document is rejected even when its source ID and revision match',t=>{
  const {saved,moved}=workshop(),scene=save(saved),newScene=save(moved);
  assert.throws(()=>save({...saved,parts:moved.parts}),/layout|loading/i);
  for(const plates of [[],moved.packages]){
    const changed=wire(scene);changed.dependencies.plates=plates;
    reject(changed,'workshop',/workshop/i);
  }
  const before=wire(scene);
  const staged=stageSceneDependency(scene,row(scene,'workshop'),moved.packages[0]);
  const a=floor(scene),b=floor(staged);
  assert.equal(a.id,b.id);assert.equal(b.minX-a.minX,440);
  assert.deepEqual(b,floor(newScene));
  assert.notEqual(row(scene,'workshop').revision,row(staged,'workshop').revision);
  assert.deepEqual(scene,before);
  t.diagnostic(JSON.stringify({plate:a.id,x:[a.minX,b.minX],cityKeys:[scene,staged].map(s=>row(s,'layout').revision),
    workshopKeys:[scene,staged].map(s=>row(s,'workshop').revision),pinKeys:[scene,staged].map(s=>row(s,'pins').revision)}));
});

// A separate, valid map or workshop replacement must not silently accept damage
// on an untouched reference. Refusing to stage or refusing to resume is safe.
function mustStayBlocked(t,scene,ref,value){
  const before=wire(scene),admit=()=>{
    const candidate=stageSceneDependency(scene,ref,value),working=resolveSceneDependencies(candidate);
    t.diagnostic(JSON.stringify({staged:ref.kind,errorsAfter:errors(candidate).map(r=>[r.kind,r.id]),
      pins:working.pins?.pins.map(p=>p.id)??null,heading:working.pins?.pins[0]?.yaw??null,
      angle:working.pins?.angle??null,plateX:working.parts[0]?.x??null}));
  };
  assert.ok(errors(scene).length);
  try{
    assert.throws(admit,/pin|digest|reference|unverifiable|workshop|dependenc|manifest/i);
  }finally{
    assert.deepEqual(scene,before);
  }
}
for(const [label,damage] of [
  ['whole pin set',m=>delete m.pins],
  ['individual pin',m=>m.pins.pins.splice(0,1)],
  ['same-ID heading',m=>m.pins.pins[0].yaw+=1],
  ['display angle',m=>m.pins.angle=.75]
]){
  test('repairing a missing map cannot clear unrelated damage to the '+label,t=>{
    const scene=save(),m=scene.dependencies,expected=row(scene,'pins').revision;
    damage(m);
    const pin=row(scene,'pins');
    t.diagnostic(JSON.stringify({label,expected,observed:pin?.revision??null,offered:!!pin?.source,
      errors:errors(scene).map(r=>[r.kind,r.id])}));
    const missing=wire(scene);delete missing.dependencies.environment;
    reject(missing,'map',/map/i);
    const ref=row(missing,'map');
    // The damaged set alone is already blocked. The real repair below also
    // starts with a missing map so that the user has a reason to select it.
    assert.throws(()=>resolveSceneDependencies(scene),/pin|digest|reference/i);
    mustStayBlocked(t,missing,ref);
  });
}
test('changing a selected workshop plate cannot silently confirm an unrelated omitted pin',t=>{
  const {saved,moved}=workshop(),scene=save(saved);
  scene.dependencies.pins.pins.pop();
  assert.throws(()=>resolveSceneDependencies(scene),/pin|digest|reference/i);
  mustStayBlocked(t,scene,row(scene,'workshop'),moved.packages[0]);
});

test('a paired city and layout header from another valid scene must not authenticate old pins',t=>{
  const original=save(),city=createLocalPlates(original.app);
  city.add('Extra floor','https://example.test/extra',0);
  const newPins=restored();newPins.remove(hub,'watch');
  const other=save({app:{room:'world',...city.snapshot()},pins:newPins.exportSet(hub)});
  assert.notEqual(original.dependencies.layout,other.dependencies.layout);
  const mixed=wire(original);
  mixed.app=other.app;
  mixed.dependencies.layout=other.dependencies.layout;
  t.diagnostic(JSON.stringify({cityKeys:[original,mixed].map(s=>s.dependencies.layout),
    pinKeys:[original,mixed].map(s=>sceneDigest(s.dependencies.pins)),errors:errors(mixed).map(r=>[r.kind,r.id])}));
  assert.throws(()=>resolveSceneDependencies(mixed),/layout|reference|digest|pin|manifest/i);
});

// Both courses share a stream chunk. Neither is a supported room in the
// scene parser. Use the actual courses for a separate geometry control.
// Reuse the recorded CPU fragment digests from the pin restore receipt.
const controls=[
  ['lacks-momentum','momentum-skipping-stone','cb0ae3251841a1febd4d6bab5a50603ce5bb8df5996ed58bfa54a7d2ab7cb07f'],
  ['mark-bridge','bridge-crown-south','e1bb500dd5cc29b2544876c6985eaceb78c75e0dee5f9330993af623e276f80b']
];
for(const [id,landmark,recorded] of controls){
  test(id+' · a restored pin still decodes after its same-ID target floor disappears',t=>{
    const entry=MAP_CATALOG.find(m=>m.id===id),chunk=MAP_CHUNKS[entry.chunk];
    const bytes=readFileSync(new URL('..'+chunk.url,import.meta.url));
    assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),chunk.integrity);
    const map=JSON.parse(bytes).find(m=>m.id===id);
    assert.deepEqual(map.depthCourse,wire(ZERO_MAPS.find(m=>m.id===id).depthCourse));
    const packet=restored(id,map.depthCourse).exportSet(id);
    assert.throws(()=>save({pins:packet}),/map|belongs to/i);
    const other=controls.find(([name])=>name!==id)[0];
    assert.throws(()=>resolvePinSet(packet,other),/map|belongs to/i);
    const original=sceneDigest(map.depthCourse);
    const index=map.depthCourse.plates.findIndex(p=>p.id===landmark);
    assert.ok(index>=0);
    map.depthCourse.plates.splice(index,1);
    assert.notEqual(sceneDigest(map.depthCourse),original);
    const pins=resolvePinSet(packet,map.id);
    assert.deepEqual(pins,packet);
    const stage=new T.Group(),owned=new Set();
    t.after(()=>{for(const resource of owned)resource.dispose();});
    addDepthCourse(T,stage,r=>{owned.add(r);return r;},map.depthCourse);
    stage.updateMatrixWorld(true);
    const [x,y]=map.spawn,primary={x:x/unit,y:(16-y)/unit,z:0};
    const cameraBasis={eye:{x,y:16-y,z:-40},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1}};
    const basis=ObservationMap.cameraFor({primary,cameraBasis},false,pins.angle);
    const sample=createPinMapFrame(T)(map,primary,pins.pins,()=>[{model:stage}],{basis,compact:true,actorColor:0xffffff});
    const lit=sample.geometry.filter(f=>f.layer==='pin').map(f=>[f.mesh.userData.plateId,
      f.primitive,f.color,f.opacityScale,f.points]);
    assert.ok(lit.length>0&&!lit.some(r=>r[0]===landmark));
    const observed=createHash('sha256').update(JSON.stringify(lit)).digest('hex');
    assert.notEqual(observed,recorded);
    t.diagnostic(JSON.stringify({id,chunk:chunk.url,landmark,recorded,observed,count:lit.length}));
  });
}

test('explicitly pin-free saves and undamaged saved pins each allow a map-only repair',()=>{
  for(const scene of [save({pins:null}),save()]){
    const expected=resolveSceneDependencies(scene).pins;
    const damaged=wire(scene);delete damaged.dependencies.environment;
    const repaired=stageSceneDependency(damaged,row(damaged,'map'));
    assert.deepEqual(errors(repaired),[]);
    assert.deepEqual(resolveSceneDependencies(repaired).pins,expected);
    assert.equal(damaged.dependencies.environment,undefined);
  }
});

function selectedFaces(t,scene){
  const resolved=resolveSceneDependencies(scene),layout=resolved.compose(null),resources=new Set();
  const stage=new T.Group();
  t.after(()=>{for(const r of resources)r.dispose();});
  buildWorkshopMeshes(T,stage,r=>{resources.add(r);return r;},layout,[]);
  stage.updateMatrixWorld(true);
  const map={id:hub,space:layout.space},primary={x:0,y:0,z:0};
  const frame=createPinMapFrame(T)(map,primary,resolved.pins.pins,()=>[{model:stage}]);
  return frame.geometry.filter(f=>f.layer==='pin').length;
}

test('selected workshop drift changes pin-visible geometry despite the same source ID, city key and pin set',t=>{
  const {saved,moved}=workshop(),scene=save(saved);
  const changed=stageSceneDependency(scene,row(scene,'workshop'),moved.packages[0]);
  const a=selectedFaces(t,scene),b=selectedFaces(t,changed);
  t.diagnostic(JSON.stringify({workshop:'pin-target',visible:[a,b],
    sameCity:scene.dependencies.layout===changed.dependencies.layout,
    samePins:sceneDigest(scene.dependencies.pins)===sceneDigest(changed.dependencies.pins)}));
  assert.ok(a>0);
  assert.equal(b,0);
  assert.deepEqual(scene.dependencies.pins,changed.dependencies.pins);
  assert.notEqual(row(scene,'workshop').revision,row(changed,'workshop').revision);
});

test('replacing pins cannot silently confirm a different selected workshop floor and its matching reference',t=>{
  const {saved,moved}=workshop(),scene=save(saved),other=save(moved),local=restored();
  assert.notEqual(floor(scene).minX,floor(other).minX);
  scene.dependencies.workshop=other.dependencies.workshop;
  scene.dependencies.plates=other.dependencies.plates;
  local.setAngle(hub,.5);
  assert.throws(()=>resolveSceneDependencies(scene),/workshop|digest|reference/i);
  mustStayBlocked(t,scene,row(scene,'pins'),local.exportSet(hub));
});

test('unknown rooms stay outside the file parser even when a dependency caller supplies its own room name',t=>{
  const app={room:'no-such-room',outer:pose},id=sceneMap(app);
  assert.equal(activityMapId(app.room),null);
  assert.ok(!MAP_CATALOG.some(m=>m.id===id));
  const unknown={...save(),app};
  assert.throws(()=>parseSceneSnapshot(JSON.stringify(unknown)),/scene snapshot/i);
  // Check the direct API independently. A future guard there is also safe.
  let direct;
  try{
    const dependencies=captureSceneDependencies(app,{packages:[],parts:[],movement:'runner',gravity:true});
    const scene={...unknown,dependencies};
    direct={id,errors:errors(scene).map(r=>r.kind),resolved:!!resolveSceneDependencies(scene)};
  }catch(error){direct={id,blocked:error.message};}
  t.diagnostic(JSON.stringify({parser:'rejected',direct}));
});
