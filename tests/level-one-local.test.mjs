import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {arrivalBank} from '../plate/arrival-cabinets.js';
import {standingOn} from '../plate/survey-support.js';
import {expandWorkshopParts} from '../plate/workshop-parts.js';
import {composeWorkshop,createPieceLibrary,createWorkshop} from '../plate/plate-workshop.js';
import {workshopPackage} from '../plate/workshop-package.js';
import {openLevelRevisions,terrain} from '../local-world/level-revisions.mjs';

function fresh(t){
  const dir=mkdtempSync(join(tmpdir(),'max-level-one-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
const apply=(room,op,data={},actors=[])=>room.apply({expected:room.serial,op,...data},actors);
const library=createPieceLibrary(PLATE_DEVICES);
function draft(room,x=448){
  const file=room.snapshot().draft;
  let saved=JSON.stringify({active:file.document.id,documents:[{document:file.document,authoredTurns:true}]});
  const work=createWorkshop({storage:{getItem:()=>saved,setItem:(_,data)=>{saved=data;}},library});
  const pose={x,y:773,z:-6611,turn:0};
  if(file.document.placements.length)work.move([work.document.placements[0].id],pose);
  else{
    const item=work.place(library.entries.find(p=>p.id==='shape/box'),pose);
    work.resize([item],[116,24,32]);
  }
  return workshopPackage(work.document,file.source.revision);
}
function world(t,room){
  let layer=[];
  const g=createPlateGame(null,{sharedJungleGround:sharedJungleWorld,
    composeWorldLayout:b=>composeWorkshop(b,layer,library,PLATE_DEVICES,'local-r'+room.snapshot().active.source.revision)});
  const start=g.start();
  t.after(()=>g.destroy());
  assert.equal(start.map.space.terrainRevision,terrain);
  assert.equal(start.map.entryPlate.id,'s9-tee-01-005');
  return {g,activate(){
    const before=g.getState();
    apply(room,'advance',{},[before.actor]);
    layer=expandWorkshopParts(room.snapshot().active.document);
    g.refreshWorldLayout();
    const after=g.getState();
    assert.equal(after.tick,before.tick);
    assert.equal(after.character,before.character);
    assert.deepEqual(after.actor,before.actor);
    assert.equal(after.movement,'gravy');
    assert.equal(after.map.space.terrainRevision,terrain);
    assert.equal(arrivalBank(after).length,4);
  }};
}
test('same Gravy motion, different physical landing only after activation and rollback',t=>{
  const dir=fresh(t),room=openLevelRevisions(dir),{g,activate}=world(t,room);
  const file=draft(room),id='workshop-level-one-live-'+file.document.placements[0].id+'-0';
  function drop(){
    const x=506,z=-6595;
    assert.ok(g.placeActor({x,y:-420,z,grounded:false},{arrival:true,wireMillimetres:true}));
    for(let i=0;i<180&&!g.getState().actor.grounded;i++)g.step();
    const {actor,map}=g.getState();
    assert.ok(actor.grounded);
    return {y:actor.y,hit:standingOn(map.space,x,z,id)??null};
  }
  const base=drop();
  assert.equal(base.hit,null);
  apply(room,'draft',{file});
  assert.deepEqual(drop(),base);
  apply(room,'stage');
  assert.deepEqual(drop(),base);
  const leave=()=>assert.ok(g.placeActor({x:506,y:-318.970703125,z:-6531},{arrival:true}));
  leave();g.press('forward');g.step(5);
  assert.notEqual(g.getState().actor.vz,0);
  activate();
  const position=g.getState().actor.z;
  g.step();assert.notEqual(g.getState().actor.z,position);
  g.clearInput();
  const activated=drop();
  assert.deepEqual(activated,{y:-343,hit:[506,-343,-6595]});
  apply(room,'restore',{revision:0});apply(room,'stage');
  assert.throws(()=>apply(room,'advance',{},[g.getState().actor]),/Step clear/);
  assert.deepEqual(drop(),activated);
  leave();activate();
  assert.deepEqual(drop(),base);
  const replay=openLevelRevisions(dir);
  assert.equal(replay.snapshot().previous,1);
  assert.equal(replay.snapshot().active.source.revision,0);
  apply(replay,'restore',{revision:1});
  assert.deepEqual(replay.snapshot().draft.document,file.document);
  t.diagnostic(JSON.stringify({measured:base,draft:base,staged:base,activated,rollback:base,remainingDisplays:4}));
});

test('contested writer, sealed stage, incompatible occupancy, retained evidence and restart',t=>{
  const dir=fresh(t),a=openLevelRevisions(dir),b=openLevelRevisions(dir);
  const file=draft(a);
  apply(a,'draft',{file});
  assert.throws(()=>apply(b,'draft',{file}),{code:'EEXIST'});
  assert.throws(()=>a.apply({op:'discard',expected:0}),/Room changed/);
  assert.throws(()=>apply(a,'draft',{file}),/Wrong draft/);
  const first=readFileSync(join(dir,'0000000001.json'),'utf8');
  apply(a,'stage');
  assert.throws(()=>apply(a,'draft',{file:draft(a,481)}),/sealed/);
  assert.throws(()=>apply(a,'advance',{},[{x:506,y:-330,z:-6595}]),/Step clear/);
  assert.equal(a.blocked,true);
  const restart=openLevelRevisions(dir);
  assert.equal(restart.snapshot().stage,null);
  assert.equal(restart.snapshot().draft.source.revision,1);
  assert.throws(()=>apply(restart,'advance'),/Stage/);
  apply(restart,'stage');apply(restart,'advance');
  const restored=openLevelRevisions(dir);
  assert.deepEqual(restored.snapshot().active.document,file.document);
  apply(restored,'draft',{file:draft(restored,489)});
  apply(restored,'discard');
  assert.deepEqual(restored.snapshot().draft,restored.snapshot().active);
  assert.equal(first,readFileSync(join(dir,'0000000001.json'),'utf8'));
});

test('no default clock, opt-in boundary only, busy cycle defers until a later boundary',t=>{
  const dir=fresh(t);
  let time=0;
  const manual=openLevelRevisions(dir,{now:()=>time});
  apply(manual,'draft',{file:draft(manual)});apply(manual,'stage');
  time=1e9;manual.boundary([]);
  assert.equal(manual.snapshot().active.source.revision,0);
  const timed=openLevelRevisions(dir,{now:()=>time,cycleMs:1234}); // Test clock only.
  apply(timed,'stage');
  assert.throws(()=>apply(timed,'advance'),/timed/);
  time+=1233;timed.boundary([]);
  assert.equal(timed.snapshot().active.source.revision,0);
  time++;timed.boundary([{x:506,y:-330,z:-6595}]);
  assert.equal(timed.blocked,true);
  time++;timed.boundary([]);assert.equal(timed.snapshot().active.source.revision,0);
  time+=1233;timed.boundary([]);assert.equal(timed.snapshot().active.source.revision,1);
});

test('foreign identity, scripts, executable payloads and excessive geometry are rejected before writing',t=>{
  const dir=fresh(t),room=openLevelRevisions(dir);
  for(const change of [
    f=>{f.source.id=f.document.id='other';},
    f=>{f.document.items[0].parts[0].script='ignored';},
    f=>{f.document.items[0].parts[0].asset='cabinet/atlas/body';},
    f=>{f.document.items[0].parts[0].size=[12000,12,3];},
    f=>{f.document.placements[0].x=70000;},
    f=>{f.extra='not part of the plate schema';}
  ]){
    const file=draft(room);change(file);
    assert.throws(()=>apply(room,'draft',{file}));
  }
  assert.deepEqual(readdirSync(dir),['0000000000.json']);
});
