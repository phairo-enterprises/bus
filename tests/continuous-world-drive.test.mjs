import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';
import {continuousReplayComponent} from '../plate/native-exact-replay.js';
import {PLATE_HZ,PLATE_SCALE,compileMovement,MOVEMENT_COMPONENTS,continuousWorldDrive,spawnPlateBody,stepPlateBody} from '../plate/plate-movement.js';
const s=PLATE_SCALE,h=PLATE_HZ;
const skills={groundDash:true,airDash:true,groundJump:true,airJump:true};
const half=1000000,floor=430;
const court={id:'backup-strats',campaign:'World’s Fastest',platforms:[[-half,floor,2*half]],space:{floor,spawnZ:0,minX:-half,minZ:-half,maxZ:half,radius:16,solids:[],gravityFluid:{bottom:floor},plates:[{id:'proof',minX:-half,maxX:half,minZ:-half,maxZ:half,floor,thickness:12}]}};
function held(plan,ticks){const body=spawnPlateBody(500,floor,court);const samples=[];for(let t=1;t<=ticks;t++){stepPlateBody(body,{forward:true},plan,court,half*s,skills);assert(body.grounded);assert(['x','y','z','vx','vy','vz','logicTick'].every(k=>Number.isSafeInteger(body[k])));if(t%h===0)samples.push(body.motion.speed);}return {body,samples};}
test('new selected drive keeps original gain beyond the old ceiling, with exact repeat and fixed lattice',()=>{
  const base=held(compileMovement(MOVEMENT_COMPONENTS.gravy),h*20);assert(base.samples.every(speed=>speed===108));
  const a=held(continuousWorldDrive,h*60),b=held(continuousWorldDrive,h*60);
  assert.deepEqual(a,b);assert(a.samples.every((speed,i)=>!i||speed>a.samples[i-1]));
  assert(a.samples.at(-1)>base.samples.at(-1));
});
function capture(t,enabled){
  const camera=()=>({rightX:1024,rightZ:0,invertedPitch:false});
  const data=new Map();const browser={setTimeout,clearTimeout,localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}};
  const game=createPlateGame(null,{cameraBasis:camera,continuousWorldDrive:enabled});game.start({mode:'play'});
  const outputs=new Map(),listen=game.onMovementSample;
  game.onMovementSample=(record,prepare)=>listen((tick,body,input,sample)=>{outputs.set(tick,JSON.parse(JSON.stringify(body)));record(tick,body,input,sample);},prepare);
  const world=createWorldPlay(game,camera,()=>{},browser);t.after(()=>game.destroy());
  game.press('right');game.step(160);
  const scene=parseSceneSnapshot(JSON.stringify(world.capture()));return {scene,outputs};
}
test('the existing runtime opt-in writes a distinct per-step native component and replays the exact actor',t=>{
  const old=capture(t,false),next=capture(t,true);
  const steps=next.scene.sharedPlate.nativeRecording.exact.steps;
  assert(steps.length>100);assert(steps.every(step=>!step.boundary&&JSON.stringify(step.component)===JSON.stringify(continuousReplayComponent())));
  assert(old.scene.sharedPlate.nativeRecording.exact.steps.every(step=>!Object.hasOwn(step,'component')));
  assert(next.outputs.get(160).motion.speed>old.outputs.get(160).motion.speed);
  const replay=createSavedSceneRecording(next.scene);
  for(const [tick,body] of next.outputs){const result=replay.inspect(tick);assert.equal(result.mode,'exact',result.dependency);assert.deepEqual(JSON.parse(JSON.stringify(result.state)),body);}
  const tampered=structuredClone(next.scene);tampered.sharedPlate.nativeRecording.exact.steps[0].component.definition='wrong';
  const invalid=createSavedSceneRecording(tampered).inspect(1);assert.notEqual(invalid.mode,'exact');assert.match(invalid.dependency,/changed continuous World component/);
});

test('high digital velocity clips the full sweep against existing courtyard and registered cabinet solids',async t=>{
  const {sharedJungleWorld}=await import('../plate/shared-jungle-world.js');
  const {restsOnSurface}=await import('../plate/plate-movement.js');
  const momentum=held(continuousWorldDrive,h*20).body;
  for(const registered of [false,true]){
    const game=createPlateGame(null,registered?{sharedJungleGround:sharedJungleWorld}:{});t.after(()=>game.destroy());
    game.start({mode:'play'});const {map,devices}=game.getState();
    const device=devices.find(d=>d.id==='subgame-0');assert(device);
    const box=map.space.solids.find(b=>b.x===device.x && b.z===device.z);assert(box);
    const actor=structuredClone(momentum),entry=(device.z+70)*s,front=(box.z+box.halfDepth+map.space.radius)*s;
    Object.assign(actor,{x:device.x*s,y:device.y*s,z:entry,grounded:true,lookX:0,lookZ:-1024});assert(restsOnSurface(map,actor));
    const outcome={contact:false},tick=actor.logicTick;
    stepPlateBody(actor,{forward:true},continuousWorldDrive,map,map.space.width*s,skills,null,tick,tick,outcome);
    assert.equal(actor.z,front);assert(outcome.contact);assert(actor.grounded);
    assert(['x','y','z','vx','vy','vz'].every(k=>Number.isSafeInteger(actor[k])));
  }
});
