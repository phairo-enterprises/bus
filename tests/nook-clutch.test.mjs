import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {PLATE_SCALE as scale,BASIS_SCALE,MOVEMENT_COMPONENTS,compileMovement,stepPlateBody,spawnPlateBody,restsOnSurface} from '../plate/plate-movement.js';
import {platesAtFixed,plateFloorAtFixed,plateContains} from '../plate/tectonic-plates.js';
import {createSharedPlates} from '../plate/local-link-plates.js';
import {createCourtyardStream} from '../plate/courtyard-stream.js';
import {sampleStandardGamepad} from '../plate/gamepad-input.js';
import {nookProfiles} from '../plate/nook-profiles.js';

const game=createPlateGame(null,{cameraBasis:()=>({rightX:BASIS_SCALE,rightZ:0})});
const {map}=game.start({mode:'play'});
const tracks=new Map(map.space.plates.filter(p=>p.nookTrack && p.nookTrack.detail!=='approach').map(p=>[p.id,p]));
const entries=[...tracks.values()].filter(p=>p.nookTrack.entry);
const plan=compileMovement(MOVEMENT_COMPONENTS.gravy),skills={groundJump:true,airJump:true};
const step=(body,input,layout=map)=>stepPlateBody(body,input,plan,layout,layout.space.width*scale,skills);

function mouth(plate){
  const {from,to}=plate.nookTrack;
  const x=Math.round((from[0]*.8+to[0]*.2)*scale),z=Math.round((from[2]*.8+to[2]*.2)*scale);
  return {x:x/scale,z:z/scale,y:plateFloorAtFixed(plate,x,z,scale)/scale};
}
function steering(plate){
  const {from,to}=plate.nookTrack;
  const dx=to[0]-from[0],dz=to[2]-from[2],length=Math.hypot(dx,dz);
  return {stick:{x:Math.round(dx*BASIS_SCALE/length),z:Math.round(dz*BASIS_SCALE/length),strength:BASIS_SCALE}};
}

test('every summit entry and steering choice completes on the physical basin',t=>{
  assert.ok(entries.length>0,'the normal game must include the summit nooks');
  const runs=entries.map(entry=>({entry,choices:new Map()}));
  const queue=runs.map(r=>({...r,segment:r.entry})),explored=new Set();
  for(let i=0;i<queue.length;i++){
    const {entry,choices,segment}=queue[i];
    if(explored.has(segment.id))continue;
    explored.add(segment.id);
    for(const [j,id] of segment.nookTrack.next.entries()){
      const next=tracks.get(id);
      assert.ok(next,'missing successor '+id);
      assert.deepEqual(next.nookTrack.from,segment.nookTrack.to,'disconnected joint '+id);
      const fork=j?new Map(choices).set(segment.id,next):choices;
      if(j)runs.push({entry,choices:fork});
      queue.push({entry,choices:fork,segment:next});
    }
  }
  assert.equal(explored.size,tracks.size,'every track can be reached from an entry');
  const played=new Set();
  const releases=new Map();
  let longest=0,shortest=Infinity;
  for(const {entry,choices} of runs){
    const start=mouth(entry),body=spawnPlateBody(start.x,start.y,map);
    body.z=Math.round(start.z*scale);body.grounded=restsOnSurface(map,body);
    assert.ok(body.grounded,entry.id+' has no entrance floor');
    const visited=new Set();
    let last=entry;
    let apronArrival=0,apronSpeed=Infinity;
    let tick=0;
    for(;tick<18000;tick++){
      const previous=body.nookRide?.id??entry.id;
      const next=choices.get(previous);
      step(body,tick===0?{clutch:true}:next?steering(next):{});
      const current=body.nookRide?.id;
      if(current){
        last=tracks.get(current);
        if(current!==previous && next)assert.equal(current,next.id,'unreachable fork from '+previous);
        assert.ok(plateContains(last,body.x,body.z,scale),'left the walls of '+current);
        assert.equal(body.y,plateFloorAtFixed(last,body.x,body.z,scale),'missed the deck of '+current);
        if(last.nookTrack.detail==='runout'){
          const speed=body.nookRide.speed/scale;
          if(!apronArrival)apronArrival=speed;
          assert.ok(speed<=apronSpeed+1/scale,'accelerated in the catcher '+current);
          apronSpeed=speed;
        }
        played.add(current);visited.add(current);
      }else break;
    }
    assert.ok(visited.size && !body.nookRide,'unfinished ride from '+entry.id);
    longest=Math.max(longest,tick+1);shortest=Math.min(shortest,tick+1);
    assert.equal(last.nookTrack.next.length,0,'stopped before the terminal '+last.id);
    const style=last.nookTrack.style,release=Math.hypot(body.vx,body.vz)/scale;
    assert.ok(release>0 && release<apronArrival,'failed to carry reduced momentum onto basin '+last.id);
    assert.ok(Math.abs(release-nookProfiles[style].releaseSpeed)<1/scale,'incorrect release speed '+last.id);
    releases.set(style,Math.round(release*10)/10);
    assert.ok([...platesAtFixed(map,body.x,body.z,scale)].some(p=>p.region==='basin-skin' &&
      Math.abs(plateFloorAtFixed(p,body.x,body.z,scale)-body.y)<=1),'missed the basin floor from '+entry.id);
    step(body,{});
    assert.ok(body.grounded && !body.inVoid,'lost ground contact after '+last.id);
  }
  assert.equal(played.size,tracks.size,'every physical segment was ridden');
  assert.equal(new Set(releases.values()).size,6,'all six families have distinct measured releases');
  t.diagnostic(entries.length+' nooks, '+runs.length+' rides, '+played.size+' segments; '+shortest+'–'+longest+' ticks to the basin');
});

test('an early steering tap sets the next switch and a later tap can reverse the choice',()=>{
  const entry=entries.find(p=>p.nookTrack.next.length===2);
  const [main,branch]=entry.nookTrack.next.map(id=>tracks.get(id));
  for(const reverse of [false,true]){
    const start=mouth(entry),body=spawnPlateBody(start.x,start.y,map);
    body.z=Math.round(start.z*scale);body.grounded=restsOnSurface(map,body);
    step(body,{clutch:true,...steering(branch)});
    assert.equal(body.nookRide.id,entry.id);
    step(body,reverse?steering(main):{});
    assert.equal(body.nookRide.id,entry.id);
    for(let n=0;n<900 && body.nookRide.id===entry.id;n++)step(body,{});
    assert.equal(body.nookRide.id,(reverse?main:branch).id);
    assert.equal(body.nookRide.choice,undefined);
  }
});

test('a tap inside a nook catches a drop, persists through a streamed shared layout, and allows a jump out',()=>{
  const shared=createSharedPlates({version:1,linkPlates:[],support:{halo:4,gears:2}}).layout;
  const streamed=createCourtyardStream(()=>{}).layout(shared);
  const entry=entries.find(p=>mouth(p).y+16<map.space.gravityFluid.bottom);
  assert.ok(entry,'a nook above the gravity boundary is needed for the drop');
  const start=mouth(entry),live=createPlateGame();
  live.start({mode:'play'});live.setWorldLayout(streamed);
  live.placeActor({...start,y:start.y-12},{arrival:true});
  live.press('clutch',true);live.press('clutch',false);
  live.step();
  assert.equal(live.getState().actor.nookTrack,undefined,'caught a body in midair');
  for(let tick=0;tick<90 && !live.getState().actor.nookTrack;tick++)live.step();
  assert.equal(live.getState().actor.nookTrack,entry.id);
  live.setWorldLayout({...streamed,space:{...streamed.space,plates:[...streamed.space.plates]}},true);
  live.step(3);
  assert.equal(live.getState().actor.nookTrack,entry.id);
  live.press('jump',true);live.step();
  assert.equal(live.getState().actor.nookTrack,undefined);
  assert.equal(live.getState().actor.grounded,false);
  live.placeActor(start,{arrival:true});
  live.setClutchForced(true);live.step();
  assert.equal(live.getState().actor.nookTrack,undefined,'script clutch started a summit ride');
});

test('walk from the cabinet spawn, tap LT, and choose the prismatic fork with the camera turned',()=>{
  let basis={rightX:BASIS_SCALE,rightZ:0};
  const play=createPlateGame(null,{cameraBasis:()=>basis});
  play.start({mode:'play'});
  const entry=tracks.get('nook-backup-strats-1-0'),point=mouth(entry);
  function walk(action,brake,arrived){
    play.press(action);
    for(let n=0;n<1200 && !arrived(play.getState().actor);n++)play.step();
    assert.ok(arrived(play.getState().actor),'blocked on the walk '+action);
    // A neutral release at full speed rolls beyond this narrow entrance.
    // Brake through the player controls and release before reversing.
    play.press(action,false);play.press(brake);
    const moving=()=>play.getState().actor.vx || play.getState().actor.vz;
    for(let i=0;i<30 && moving();i++)play.step();
    assert.equal(moving(),0);
    play.press(brake,false);play.step(30);
  }
  walk('left','right',a=>a.x<=point.x+2);
  walk('backward','forward',a=>a.z>=point.z);
  assert.equal(play.getState().atNookMouth,true);
  const pad={mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:16},()=>({pressed:false}))};
  function sample(){
    const input=sampleStandardGamepad({getGamepads:()=>[pad]});
    play.press('clutch',input.clutch);play.press('right',input.right);
  }
  pad.buttons[6].pressed=true;sample();
  pad.buttons[6].pressed=false;sample();play.step();
  assert.equal(play.getState().actor.nookTrack,entry.id);
  assert.equal(play.getState().atNookMouth,false);
  let steered=false,tookFork=false;
  for(let n=0;n<2500;n++){
    const id=play.getState().actor.nookTrack;
    if(!id)break;
    if(tracks.get(id).nookTrack.next.length>1){
      basis={rightX:0,rightZ:BASIS_SCALE};
      pad.axes[0]=1;sample();steered=true;
    }
    if(id.includes('-fork-'))tookFork=true;
    play.step();
  }
  const actor=play.getState().actor;
  assert.ok(steered && tookFork,'the rotated right input should select the bypass');
  assert.ok(!actor.nookTrack && actor.grounded);
  assert.ok([...platesAtFixed(map,actor.x*scale,actor.z*scale,scale)].some(p=>
    p.region==='basin-skin' && plateFloorAtFixed(p,actor.x*scale,actor.z*scale,scale)===actor.y*scale));
});
