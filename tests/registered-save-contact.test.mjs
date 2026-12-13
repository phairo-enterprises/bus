import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {PLATE_SCALE as scale,wireSlopeContact} from '../plate/plate-movement.js';
import {worldToPlate,plateToWorld} from '../plate/world-coordinates.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {crossSection} from '../plate/survey-support.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

function setup(t){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  game.start({mode:'play'});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,()=>{});
  return {game,world,actor:()=>game.getState().actor,save:()=>world.capture({portable:false,asText:true})};
}
const xyz=a=>[a.x,a.y,a.z];
const fixed=a=>xyz(a).map(n=>n*scale);
const cell=a=>xyz(plateToWorld(...xyz(a))).map(n=>Math.round(n*1000)||0);
function supported(game,id){
  const {actor:a,map}=game.getState();
  const faces=crossSection(map.space,a.x,a.z);
  assert.equal(a.grounded,true);
  assert.ok(faces.some(f=>f.top===a.y&&f.id===id),id);
  assert.deepEqual(faces.filter(f=>f.top<a.y&&f.bottom>a.y-32),[]);
}

// Fixed feet from free World controls, plus measured plank and truss edges.
// Exercise the ordinary millimetre file without relying on recorded motion.
const samples=[
  ['T diagonal', [2072576,-1376493,-27169781],'s9-tee-01-005'],
  ['lower bend', [10964549,32518915,-25428607],'s9-wrap-04-004'],
  ['paired surfaces', [13762240,31127969,-22712842],'s9-wrap-04-013'],
  ['crossing', [14826487,30763769,-22432569],'s9-wrap-04-013'],
  ['T edge', [2070523,-1318009,-26818842],'s9-tee-01-005'],
  ['basin', [-1680788,106678,-12166228],'s9-basin-05-004'],
  ['plank', [-92160,301365,-20088149],'s9-plank-01-001'],
  ['flat truss', [49102336,-30552064,69524992],'s9-truss-07-101']
];
for(const [name,[x,y,z],support] of samples){
  test('grounded World save keeps clear feet in the same millimetre at the '+name,t=>{
    const {game,world,actor,save}=setup(t);
    game.placeActor({x:x/scale,y:y/scale,z:z/scale},{arrival:true});
    supported(game,support);
    const snapshot=parseSceneSnapshot(save()),wire=xyz(snapshot.session.actor);
    delete snapshot.sharedPlate.nativeRecording;
    const before=JSON.stringify(snapshot);
    assert.equal(world.restore(snapshot),true);
    assert.equal(JSON.stringify(snapshot),before);
    const first=fixed(actor());
    supported(game,support);
    assert.deepEqual(cell(actor()),wire);
    game.step(20);
    supported(game,support);
    assert.deepEqual(fixed(actor()),first);
    const next=parseSceneSnapshot(save());
    assert.deepEqual(xyz(next.session.actor),wire);
    assert.equal(world.restore(next),true);
    assert.deepEqual(fixed(actor()),first);
  });
}

test('a supported ordinary start keeps the previous contact, airborne feet stay airborne',t=>{
  const {game,world,actor,save}=setup(t);
  const original=parseSceneSnapshot(save()),mm=xyz(original.session.actor);
  const pose=worldToPlate(...mm.map(n=>n/1000));
  const contact=wireSlopeContact(game.getState().map,pose,unitsPerMetre/1000);
  assert.ok(contact);
  assert.equal(world.restore(original),true);
  assert.deepEqual(fixed(actor()),xyz(contact));
  for(const inVoid of [false,true]){
    const air=structuredClone(original);
    Object.assign(air.session.actor,{grounded:false,inVoid});
    assert.equal(world.restore(air),true);
    assert.equal(actor().grounded,false);
    assert.deepEqual(fixed(actor()),fixed(pose).map(Math.round));
  }
});

test('an unsupported stored height stays at the saved position under ordinary gravity',t=>{
  const {game,world,actor,save}=setup(t);
  const file=parseSceneSnapshot(save());
  file.session.actor.y+=1000;
  const mm=xyz(file.session.actor);
  assert.equal(world.restore(file),true);
  assert.equal(actor().grounded,false);
  assert.deepEqual(cell(actor()),mm);
  const initial=actor().y;
  game.step();
  assert.ok(actor().y>initial);
});
