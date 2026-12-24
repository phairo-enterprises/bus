import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {arrivalBank,atArrival,withArrivalBank} from '../plate/arrival-cabinets.js';
import {cabinetBodies} from '../plate/cabinet-shell.js';
import {standingOn} from '../plate/survey-support.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {survey} from '../plate/recovered-blocks.js';
import {levelId,stageId,compileLevel,levelGround,sourceLevel,mountLevel} from '../plate/live-level-stage.js';
import {openLevelRevisions} from '../local-world/level-revisions.mjs';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function session(t){
  const dir=mkdtempSync(join(tmpdir(),'max-tee-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  const room=openLevelRevisions(dir);
  const send=(op,data={},actors=[])=>room.apply({op,expected:room.serial,...data},actors);
  const draft=level=>send('draft',{file:room.snapshot().draft,level});
  const g=createPlateGame(null,{sharedJungleGround:hub=>
    mountLevel(levelGround(sharedJungleWorld(hub)),room.snapshot().activeLevel)});
  const initial=g.start();
  t.after(()=>g.destroy());
  assert.equal(initial.map.space.terrainRevision,levelId);
  assert.equal(initial.map.ratWorld.courses.length,100);
  assert.equal(initial.map.sharedJungle.lineup.seats.length,100);
  const view=()=>{
    const state=g.getState();
    const map=mountLevel(state.map,room.snapshot().draftLevel,true);
    assert.equal(map.space,state.map.space);
    return {...state,map};
  };
  const advance=()=>{
    const before=g.getState();
    send('advance',{},[before.actor]);
    g.refreshWorldLayout();
    const s=g.getState();
    assert.equal(s.tick,before.tick);
    assert.equal(s.movement,'gravy');
    assert.equal(s.character,before.character);
    assert.deepEqual(s.actor,before.actor);
    return s;
  };
  return {dir,room,g,send,draft,view,advance,initial};
}
function cabinetDraft(){
  const doc=sourceLevel();
  // Test crossing only, nowhere near a proposed Void placement decision.
  Object.assign(doc.consoles[0],{mode:'placed',x:506,z:-6598});
  return doc;
}
const names=s=>arrivalBank(s).map(d=>d.id);
const live=s=>s.map.space.solids.filter(v=>v.deviceId?.startsWith('arrival-'));

test('the same movement crosses a draft, stops at the activated shell, and crosses again after removal',t=>{
  const {dir,room,g,advance,draft,view,send,initial}=session(t);
  const doc=cabinetDraft(),a=initial.actor,inputs=100;
  function reset(){
    g.clearInput();
    assert.ok(g.placeActor({x:a.x,y:a.y,z:a.z,lookX:0,lookZ:-1024,grounded:true},
      {arrival:true,wireMillimetres:true}));
  }
  function walk(){
    reset();
    g.press('forward');
    for(let i=0;i<inputs;i++)g.step();
    g.clearInput();
    const state=g.getState();
    return {z:state.actor.z,foot:state.actor.y,near:atArrival(state)?.id??null,solids:live(state).length};
  }
  const base=walk();
  assert.ok(base.z<doc.consoles[0].z && !base.solids);
  draft(doc);
  assert.deepEqual(names(view()),names(initial));
  assert.equal(arrivalBank(view())[0].x,506);
  assert.equal(arrivalBank(g.getState())[0].x,401);
  const preview=walk();assert.deepEqual(preview,base);
  send('stage');
  const sealed=walk();assert.deepEqual(sealed,base);
  assert.throws(()=>send('advance',{},[{x:506,y:-332,z:-6598}]),/Step clear/);
  assert.equal(room.snapshot().active.source.revision,0);
  reset();
  g.press('forward');g.step(5);
  assert.notEqual(g.getState().actor.vz,0);
  const committed=advance(),body=live(committed)[0];
  assert.equal(body.deviceId,'arrival-atlas');
  const moved=walk();
  assert.equal(moved.near,'arrival-atlas');
  assert.equal(moved.z,body.z+body.halfDepth+committed.map.space.radius);
  doc.consoles[0].mode='removed';
  draft(doc);
  assert.equal(names(view()).includes('arrival-atlas'),false);
  const hiding=walk();assert.deepEqual(hiding,moved);
  send('discard');
  assert.deepEqual(names(view()),names(initial));
  draft(doc);send('stage');
  assert.deepEqual(walk(),moved);
  reset();advance();
  const removed=walk();assert.deepEqual(removed,base);
  assert.equal(names(g.getState()).length,3);
  const replay=openLevelRevisions(dir).snapshot();
  assert.equal(replay.activeLevel.consoles[0].mode,'removed');
  assert.equal(replay.previous,1);
  send('restore',{revision:1});send('stage');
  assert.deepEqual(walk(),removed);
  reset();advance();
  const rollback=walk();assert.deepEqual(rollback,moved);
  send('restore',{revision:0});send('stage');
  reset();advance();
  const source=walk();assert.deepEqual(source,base);
  assert.deepEqual(arrivalBank(g.getState()),arrivalBank(initial));
  assert.equal(openLevelRevisions(dir).snapshot().activeLevel,null);
  t.diagnostic(JSON.stringify({inputs,base,preview,sealed,moved,hiding,removed,rollback,source}));
});

function stageVertices(state){
  const {map}=state,course=map.sharedJungle,group=new T.Group(),owned=new Set();
  assert.ok(mountRegisteredSurvey(T,group,v=>{owned.add(v);return v;},course,false,true));
  const [key,parts]=[...map.ratWorld.geometry.groups].find(([,ps])=>ps.some(p=>p.id===stageId));
  const mesh=group.children.find(m=>m.name==='Super S9 / '+key);
  assert.ok(mesh);
  const i=parts.findIndex(p=>p.id===stageId),size=survey.faces.length*9;
  const coords=Array.from(mesh.geometry.attributes.position.array.slice(i*size,(i+1)*size));
  assert.deepEqual(coords,survey.faces.flatMap(tri=>tri.flatMap(k=>{
    const [x,y,z]=parts[i].points[k];return [x,-y,z];
  })));
  assert.equal(group.children.filter(m=>m.name==='Starting posts').flatMap(m=>m.userData.startingPosts).length,100);
  for(const r of owned)r.dispose();
  return coords;
}

test('the measured T updates in the renderer before contact and restores its original survey triangles',t=>{
  const {room,g,advance,draft,view,send,initial}=session(t);
  const doc=sourceLevel();
  doc.plates.find(p=>p.id===stageId).last=24;
  const raw=stageVertices(initial),source=initial.map.ratWorld.geometry.footprints.get(stageId).points;
  const section=s=>standingOn(s.map.space,316,-6788,stageId)??null;
  const faces=s=>s.map.space.roundSolids.filter(f=>f.owner===stageId).map(f=>f.vertices);
  assert.equal(section(initial),null);
  draft(doc);
  const drawn=view(),changed=stageVertices(drawn),points=drawn.map.ratWorld.geometry.footprints.get(stageId).points;
  assert.notDeepEqual(changed,raw);
  assert.deepEqual(points.slice(0,4),source.slice(0,4));
  assert.ok(points.slice(4).every((p,i)=>p.some((v,j)=>v!==source[i+4][j])));
  assert.equal(section(drawn),null);
  assert.equal(section(g.getState()),null);
  send('stage');
  assert.equal(section(g.getState()),null);
  assert.throws(advance,/Step clear/);
  assert.ok(room.blocked);
  const [x,y,z]=initial.map.sharedJungle.lineup.start;
  assert.ok(g.placeActor({x,y,z,grounded:true},{arrival:true,wireMillimetres:true}));
  const installed=advance();
  assert.deepEqual(stageVertices(installed),changed);
  assert.deepEqual(faces(installed),survey.faces.map(tri=>tri.map(i=>points[i])));
  const admitted=section(installed);
  assert.ok(admitted);
  send('restore',{revision:0});send('stage');
  assert.deepEqual(section(g.getState()),admitted);
  const old=advance();
  assert.equal(section(old),null);
  assert.deepEqual(faces(old),faces(initial));
  assert.deepEqual(stageVertices(old),raw);
  assert.deepEqual(compileLevel(null).geometry.footprints.get(stageId).points,source);
  t.diagnostic(JSON.stringify({id:stageId,changedCorners:4,triangles:faces(installed).length,
    probe:[316,-6788],preview:section(drawn),admitted,rollback:section(old)}));
});

test('one real shell for each identity, optional blank upright, and an editable native starting mark',t=>{
  const {view,draft,initial}=session(t);
  const doc=sourceLevel();
  assert.equal(doc.plates.length,24);
  const shells=cabinetBodies(T,v=>v),count=d=>shells(d,true,null,true).geometry.attributes.position.count;
  const original=arrivalBank(initial);
  assert.equal(original.length,4);
  assert.ok(original.every(d=>count(d)>0));
  const old=doc.consoles[0];
  // Borrow an existing support for one isolated mesh test. No new default placement.
  Object.assign(doc.consoles[4],{mode:'placed',support:old.support,x:old.x,z:old.z,yaw:90});
  assert.throws(()=>compileLevel(doc),/overlap/);
  old.mode='removed';
  const changed=doc.starts.at(-1);
  changed.z+=20;
  draft(doc);
  const preview=view(),bank=arrivalBank(preview),blank=bank.at(-1);
  assert.equal(blank.id,'arrival-void');
  assert.ok(blank.blank);
  assert.equal(blank.normalX,1);
  assert.equal(blank.normalZ,0);
  assert.equal(blank.y,original[0].y);
  assert.equal(count(blank),count(original[0]));
  assert.ok(withArrivalBank(preview).devices.includes(blank));
  const body=compileLevel(doc).solids[0];
  assert.deepEqual([body.halfWidth,body.halfDepth],[23,27]);
  assert.equal(atArrival({...preview,actor:{x:blank.x+40,z:blank.z,y:blank.y}})?.id==='arrival-void',false);
  const last=preview.map.sharedJungle.lineup.seats.at(-1);
  assert.equal(last.z,changed.z);
  assert.notEqual(last.y,initial.map.sharedJungle.lineup.seats.at(-1).y);
  stageVertices(preview);
  assert.equal(sourceLevel().consoles[4].mode,'removed');
  t.diagnostic(JSON.stringify({shellVertices:count(blank),displayIds:names(initial),blank:blank.id,
    sourceMarks:doc.starts.length,mark:last.number,changedSupportHeight:last.y,editableMeasuredPieces:doc.plates.length}));
});

test('timed host defers the combined real surface and cabinet until a free cycle',t=>{
  const dir=mkdtempSync(join(tmpdir(),'max-tee-clock-'));
  t.after(()=>rmSync(dir,{force:true,recursive:true}));
  let clock=0;
  // The existing regression clock is test input, never a setting for a live room.
  const cycleMs=1234,room=openLevelRevisions(dir,{cycleMs,now:()=>clock});
  const next=cabinetDraft();
  next.plates.find(p=>p.id===stageId).last=24;
  next.starts.at(-1).z+=20;
  const send=(op,data={})=>room.apply({op,expected:room.serial,...data});
  send('draft',{file:room.snapshot().draft,level:next});
  send('stage');
  assert.throws(()=>send('advance'),/timed cycles/);
  clock=cycleMs-1;room.boundary([]);
  assert.equal(room.snapshot().activeLevel,null);
  clock++;
  const [x,y,z]=compileLevel(null).entry;
  room.boundary([{x,y,z}]);
  assert.ok(room.blocked);
  clock++;room.boundary([]);
  assert.equal(room.snapshot().activeLevel,null);
  clock=2*cycleMs;room.boundary([]);
  assert.deepEqual(room.snapshot().activeLevel,next);
  assert.deepEqual(openLevelRevisions(dir).snapshot().activeLevel,next);
  send('restore',{revision:0});send('stage');
  clock++;room.boundary([]);
  assert.deepEqual(room.snapshot().activeLevel,next);
  clock=3*cycleMs;room.boundary([]);
  assert.equal(room.snapshot().activeLevel,null);
  assert.equal(openLevelRevisions(dir).snapshot().previous,1);
});

test('scene input stays restricted to registered identities, supports, entry and Green anchor',()=>{
  const reject=(edit,pattern)=>{const d=sourceLevel();edit(d);assert.throws(()=>compileLevel(d),pattern);};
  reject(d=>{d.consoles[0].id='other';},/identities/);
  reject(d=>{d.consoles[0].script='invalid';},/identities/);
  reject(d=>{d.consoles[0].mode='placed';d.consoles[0].z=64000;},/surface/);
  reject(d=>{Object.assign(d.consoles[0],{mode:'placed',x:506,z:-6531});},/entrance/);
  reject(d=>{d.consoles[3].mode='placed';},/whole cabinet base/);
  reject(d=>{d.plates[0].last=-60000;},/range/);
  reject(d=>{d.plates.find(p=>p.id===stageId).last=-900;},/collapse/);
  reject(d=>{d.starts[0].x--;},/Green/);
  reject(d=>{d.starts[1]={...d.starts[2],number:2};},/overlap/);
  reject(d=>{d.map='another';},/registered/);
});
