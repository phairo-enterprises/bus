import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap,tutorialRoomAt} from '../plate/tutorial-rooms.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createDistantActorView} from '../plate/distant-actor-view.js';
import {createPlateFields,PLATE_UNITS_PER_METRE as unit} from '../plate/plate-fields.js';
import {createPlateOccupants} from '../plate/plate-occupants.js';
import {createVehicleFleet,passengerScale} from '../plate/comma-vehicles.js';
import {peerTint,avatarFrameRatio} from '../plate/gravy-avatar.js';
import {avatarCrownHeight,avatarRadius,setAvatarClip} from '../plate/plate-camera.js';
import {createVisionVolume,visionWallRadius} from '../plate/vision-volume.js';
import {eyeHeading} from '../plate/avatar-eye.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const id='sandbox-B0912';
// Map seed 318, scripted by sandbox-population.js and bot-dining.js.
// The level leg runs (32593,234,2177) to (1088,234,1071) in 31506 ticks.
// On the straight part, truncate each delta times (t-30)/31446 toward zero.
// t = tick-56464 outbound and 120211-tick inbound. These independent
// checkpoints catch stale poses, substitutions and a mirrored return.
const samples=[
  [64712,24360,1888,'near'],
  [65076,23995,1876,'middle'],
  [87529,1500,1086,'far'],
  [111599,23995,1876,'middle'],
  [111963,24360,1888,'near']
];

// Mirror openTutorial and travelLesson in plate-ui.js, including the landing offset.
function lessonTrip(game,tutorial){
  game.enterMap(tutorial.id);
  for(const [n,key,link] of [[32,'render-bands','render-far'],[38,'render-far','render-bands']]){
    const room=tutorial.tutorial.rooms[n-1];
    assert.equal(room.id,key);
    assert.ok(room.related.includes(link));
    game.placeActor({x:room.x,y:room.y,z:room.z+26,lookX:0,lookZ:-1024},{arrival:true});
    const {map,actor}=game.getState();
    assert.equal(tutorialRoomAt(map,actor)?.id,key);
    assert.ok(actor.grounded);
  }
  game.enterMap('backup-strats');
}

test('Tutorial #32 and #38 follow one resident through both rendering boundaries and back',t=>{
  const data=new Map([['max.sandbox.v1.seed','318']]);
  const browser={clearTimeout,setTimeout,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
  const tutorial=createTutorialMap(EngineLessons);
  const sandbox=createWorldSandbox(browser,{localActors:false});
  const game=createPlateGame(null,{maps:[tutorial],sharedJungleGround:sharedJungleWorld});
  const {map}=game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,assert.fail,browser,sandbox);
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  lessonTrip(game,tutorial);
  // Local play enables the existing sandbox on the shared Jungle foundation.
  sandbox.enableLocalActors();
  const board=map.space.plates.find(p=>p.id==='spiral-board-24');
  game.placeActor({x:24505,y:board.floor,z:1893,lookX:-1024,lookZ:-36,lookPitch:26*Math.PI/180},{arrival:true});
  const {actor}=game.getState();
  assert.ok(actor.grounded);
  const {population}=sandbox;
  // Fixed portrait first-person lens from plate-render.js. The renderer stub
  // exposes the raster size only. Fields, clipping and point buffers are live.
  const width=360,height=640,pitch=actor.lookPitch,yaw=eyeHeading(actor);
  const camera=new T.PerspectiveCamera(58,width/height,1,18000);
  camera.position.set(actor.x,avatarCrownHeight-actor.y,actor.z);
  camera.lookAt(camera.position.clone().add(new T.Vector3(Math.sin(yaw),Math.tan(pitch),Math.cos(yaw))));
  const volume=createVisionVolume(T);
  volume.update(actor,map,undefined,pitch,0,undefined,avatarRadius,camera.position);
  volume.setWorldNear(-actor.y,true);
  setAvatarClip(camera,volume.origin.x,volume.origin.y,volume.origin.z,visionWallRadius(map),volume.rearDeck);
  const focal=height*.5*Math.abs(camera.projectionMatrix.elements[5]);
  const scene=new T.Scene(),stage=new T.Group();
  scene.add(stage);
  const renderer={capabilities:{maxTextureSize:1024},domElement:{clientWidth:width,clientHeight:height,height,
    addEventListener(){},removeEventListener(){}}};
  const fields=createPlateFields(T,renderer,scene,stage,[],undefined,undefined,volume);
  const batch=createPlateOccupants(T),view=createDistantActorView();
  fields.indexStage();
  const resources=new Set(),fleet=createVehicleFleet(T,r=>{resources.add(r);return r;});
  // Same sprite bounds as createGravyAvatar, without baking a DOM texture.
  const body=new T.Group(),sprite=new T.Sprite(),roster=new Map([[id,body]]);
  const ride=fleet.create('cockpit'),[hull,glass,simple]=ride.children;
  const original=simple.geometry.attributes.position;
  const size=avatarCrownHeight*avatarFrameRatio*passengerScale('cockpit');
  sprite.scale.set(size,size,1);sprite.position.y=avatarRadius;
  body.add(sprite,ride);
  body.userData.plateOccupant={};
  stage.add(body,batch.dots);
  t.after(()=>{
    fields.dispose();batch.dispose();sprite.material.dispose();
    volume.geometry.dispose();volume.cutGeometry.dispose();
    for(const value of resources)value.dispose();
  });
  assert.equal(fields.inspect().centerDistance,12);
  assert.equal(fields.farStartMetres(),21.75);
  const pose=p=>[p.x,p.y,p.z];
  const station=p=>[...pose(p),p.lookX,p.lookZ,p.lookPitch,p.lookRoll];
  const fixed=station(actor),eye=camera.matrixWorld.toArray();
  let tint;
  for(const [tick,x,z,band] of samples){
    population.elapsed(tick-population.counts().clock);
    const frame=world.view(game.getState());
    assert.deepEqual(station(frame.actor),fixed);
    assert.equal(frame.map.id,map.id);
    assert.equal(population.counts().clock,tick);
    assert.equal(frame.peers.filter(p=>p.id===id).length,1,`${id} missing or duplicated at ${tick}`);
    const peers=view.update(frame.peers,frame.mapId,tick,frame.actor,fields.farStartMetres()*unit,null);
    const matches=peers.filter(p=>p.id===id);
    assert.equal(matches.length,1,`${id} at tick ${tick} (${band})`);
    const [p]=matches,outer=band==='far';
    assert.ok(p.bot && p.approximate);
    assert.equal(p.ordinal,911);
    assert.equal(p.vehicle?.id,id+'/vehicle');
    assert.equal(p.vehicle.form,'cockpit');
    assert.deepEqual(pose(p),[x,234,z]);
    assert.equal(population.counts().nearbyBots.includes(p.ordinal),!outer);
    assert.equal(Boolean(p.farMotion),outer);
    assert.ok(peers.filter(peer=>peer.approximate && peer.name).length<=population.counts().renderLimit);
    tint??=peerTint(p);
    assert.equal(peerTint(p),tint);
    Object.assign(body.userData.plateOccupant,{tint,ghost:false});
    body.position.set(p.x,-p.y,p.z);
    fleet.pose(ride,p.vehicle);
    if(tick===samples[0][0])fields.trackObject(body);
    fields.update(frame.actor,tick/120,camera);
    batch.update(roster,fields.activePlateSnapshots(),camera,focal);
    const center=body.position.clone();center.y+=avatarRadius;
    const ndc=center.clone().project(camera);
    const depth=-center.clone().applyMatrix4(camera.matrixWorldInverse).z;
    const diameter=avatarCrownHeight*focal/depth;
    const draw=[];
    fields.drawVisible(()=>body.traverseVisible(part=>draw.push(part)));
    const triangles=ride.children.filter(m=>m.visible).reduce((n,m)=>n+m.geometry.index.count/3,0);
    assert.equal(triangles,outer?206:572);
    assert.equal(simple.geometry.attributes.position,original);
    const metres=Math.hypot(p.x-actor.x,p.y-actor.y,p.z-actor.z)/unit;
    t.diagnostic(`${tick} ${id} ${pose(p)} ${metres.toFixed(3)} m  ${band}  ${diameter.toFixed(3)} px  `+
      `${outer?'2 px dot':'portrait'}  ${triangles} triangles  ${peers.length} peers`);
    assert.deepEqual(camera.matrixWorld.toArray(),eye);
    assert.ok(ndc.toArray().every(v=>Math.abs(v)<1));
    assert.ok(volume.visibleFrom(camera.position,center));
    assert.equal(fields.inspect()[band],1);
    assert.equal(body.userData.plateOccupant.far,outer);
    assert.equal(sprite.layers.mask,1<<(band==='near'?NEAR_FIELD_LAYER:0));
    assert.deepEqual([sprite,hull,glass,simple].map(p=>draw.includes(p)),[!outer,!outer,!outer,outer]);
    assert.equal(batch.dots.visible,outer);
    if(outer){
      // A nominal one-pixel target uses the existing two-pixel WebGL minimum.
      assert.ok(diameter>0 && diameter<1);
      const {position,color,actorDiameter}=batch.dots.geometry.attributes;
      assert.equal(batch.dots.geometry.drawRange.count,1);
      assert.equal(actorDiameter.getX(0),2);
      assert.deepEqual(new T.Vector3().fromBufferAttribute(position,0).toArray(),[x,avatarRadius-234,z]);
      assert.equal(new T.Color().fromBufferAttribute(color,0).getHex(),tint);
      assert.ok(batch.dots.material.depthTest);
    }else{
      assert.equal(hull.material.transparent,false);
      assert.equal(glass.material.transparent,true);
      assert.equal(glass.material.depthWrite,false);
    }
  }
});
