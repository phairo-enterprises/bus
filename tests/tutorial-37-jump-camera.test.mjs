import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {EngineLessons} from '../tutorial-catalog.js';
import {createTutorialMap,tutorialRoomAt} from '../plate/tutorial-rooms.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

// Reuse the graphics boundary from minimap-courtyard.test.mjs. Both native
// draw paths compute the lens before observeCabinet, ahead of submission.
function graphics(t){
  const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(target,key)=>target[key]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{
    style:{},dataset:{},append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>context
  });}};
  const screen=()=>Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:1280,clientHeight:720,width:1280,height:720,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{
    capabilities={isWebGL2:true};
    getContext(){return gl;}
    setDrawingBufferSize(){}
    dispose(){}
  }};
  const globals={THREE:engine,document:doc,Path2D:class{rect(){}moveTo(){}lineTo(){}closePath(){}},
    window:new EventTarget(),devicePixelRatio:1,localStorage:{getItem:()=>null,setItem(){}}};
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return screen;
}

const close=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-8,message+' — '+a+' vs '+b);
const center=(a,y)=>new T.Vector3(a.x,16-y,a.z);
function capture(renderer,state){
  const stop=Error('Lens captured');
  let camera;
  assert.throws(()=>renderer.draw(state,{wakeMap:true,reducedMotion:true,observeCabinet(display,lens){
    const {x,y,z,name}=display.actor;
    assert.deepEqual([x,y,z,name],[state.actor.x,Math.floor(state.actor.y),state.actor.z,state.actor.name]);
    camera=lens.clone();
    throw stop;
  }}),error=>error===stop);
  // Read the supplied matrices as-is. Updating the camera here could
  // conceal a stale world or view matrix.
  close(new T.Vector3().setFromMatrixPosition(camera.matrixWorld).distanceTo(camera.position),0,'world pose');
  close(camera.position.clone().applyMatrix4(camera.matrixWorldInverse).length(),0,'view origin');
  return camera;
}

test('Tutorial #37 · follow tracks one #19 jump, free flight leaves the #18 bearing intact',t=>{
  const tutorial=createTutorialMap(EngineLessons);
  const rooms=tutorial.tutorial.rooms,room=rooms[36];
  assert.deepEqual([rooms[17].id,rooms[18].id,room.id],['move-strafe','move-jump','render-camera']);
  assert.ok(room.related.includes(rooms[17].id));
  const game=createPlateGame(null,{maps:[tutorial],sharedJungleGround:sharedJungleWorld});
  const rails=[];
  // Dispose the lenses before the graphics fixture releases its temporary window.
  t.after(()=>{for(const [,renderer] of rails)renderer.destroy();game.destroy();});
  game.start();
  assert.ok(game.enterMap(tutorial.id));
  // Match travelLesson() in plate-ui.js at the room's authored entrance.
  assert.ok(game.placeActor({x:room.x,y:room.y,z:room.z+26,lookX:0,lookZ:-1024},{arrival:true}));
  const ground=game.getState();
  assert.equal(tutorialRoomAt(ground.map,ground.actor)?.id,room.id);
  assert.ok(ground.actor.grounded);
  assert.equal(ground.movement,'gravy');
  assert.equal(ground.actor.name,'Gravy Guy');
  assert.equal(ground.mode,'play');
  const screen=graphics(t);
  let smooth=false,turns=0;
  const controls={cameraSmoothing:()=>smooth,eyeBasis:()=>game.eyeBasis(),
    turnAvatar(...angles){turns++;return game.turnAvatar(...angles);}};
  rails.push(['WebGL',createPlateRenderer(screen(),controls),312,46]);
  rails.push(['Canvas',createFallbackRenderer(screen(),controls),325,52]);
  for(const [,renderer] of rails){
    renderer.selectCameraMap(ground.map);
    renderer.setView('follow');
    const {view,zoom,sightline,cameraHeight}=renderer.viewState();
    assert.deepEqual([view,zoom,sightline,cameraHeight],['follow',1,'elevated',0]);
  }

  // One native Jump edge. Gravy adds gravity before each position update.
  // 108 and 3 are authored in sixteenths. The flat landing is at tick 71.
  const fixed=a=>[a.name,a.facing,a.x,a.z,a.vx,a.vz,a.lookX,a.lookZ,a.lookPitch,a.lookRoll,a.eyeManeuver];
  const landed=new Map();
  for(const n of [0,18,36,54,71]){
    if(n)game.step(ground.tick+n-game.getState().tick);
    const state=game.getState(),a=state.actor;
    assert.deepEqual([state.tick,state.arrival,state.mapId,state.movement],
      [ground.tick+n,ground.arrival,tutorial.id,'gravy']);
    assert.deepEqual(fixed(a),fixed(ground.actor));
    const y=room.y+(-108*n+3*n*(n+1)/2)/16;
    assert.equal(a.y,y);
    assert.equal(a.grounded,n===0 || n===71);
    assert.equal(a.vy,n===0 || n===71?0:(3*n-108)/16);
    for(const [name,renderer,depth,fov] of rails){
      // Landscape at 100%. WebGL looks ahead 64 of its 376 units. Canvas
      // uses a 325-unit arm. Both put the follow anchor 72% down the view.
      const lift=.44*depth*Math.tan(fov*Math.PI/360);
      const base=capture(renderer,state);
      smooth=true;
      const fractional=capture(renderer,state);
      smooth=false;
      for(const [lens,feet] of [[base,Math.floor(y)],[fractional,y]]){
        const anchor=center(a,feet),offset=lens.position.clone().sub(anchor);
        assert.equal(lens.fov,fov);
        close(offset.x,0,name+' lateral offset');
        close(offset.y,lift,name+' vertical offset');
        close(offset.z,depth,name+' follow depth');
        close(lens.quaternion.angleTo(new T.Quaternion()),0,name+' rotation');
        const ndc=anchor.project(lens);
        close(ndc.x,0,name+' screen center');
        close((1-ndc.y)/2,.72,name+' screen height');
      }
      // Smoothing moves only the lens by this tick's fraction. The body
      // remains on its cell, so the fractional anchor and body can differ.
      const fraction=y-Math.floor(y);
      close(base.position.y-fractional.position.y,fraction,name+' current fraction');
      const body=center(a,Math.floor(y)).project(fractional);
      const span=2*depth*Math.tan(fov*Math.PI/360);
      close((1-body.y)/2,.72-fraction/span,name+' snapped body with smoothing');
      if(n===71)landed.set(name,base);
      t.diagnostic(`${name}  tick ${n}  feet ${y}  lens Y ${base.position.y.toFixed(6)}  smooth ${fractional.position.y.toFixed(6)}`);
    }
    assert.deepEqual(game.getState().actor,a);
    if(n===0){
      game.press('jump');
      game.step();
      game.press('jump',false);
    }
  }

  // In Free the same up intent belongs to the observer. Keep one landed pose
  // throughout this separate camera-only exercise.
  const still=game.getState();
  const anchor=center(still.actor,still.actor.y);
  function unchanged(){
    const current=game.getState();
    assert.deepEqual([current.tick,current.mapId,current.arrival,current.actor],
      [still.tick,still.mapId,still.arrival,still.actor]);
    assert.equal(turns,0);
  }
  for(const [name,renderer,,fov] of rails){
    game.clearInput();
    renderer.setView('free');
    renderer.setZoom(2);
    const first=capture(renderer,game.getState());
    assert.equal(renderer.viewState().view,'free');
    assert.equal(renderer.viewState().zoom,2);
    unchanged();
    renderer.orbit(31,-17);
    const turned=capture(renderer,game.getState());
    const before=first.position.clone().sub(anchor),after=turned.position.clone().sub(anchor);
    const pitch=v=>Math.atan2(v.y,Math.hypot(v.x,v.z));
    close(Math.atan2(before.x,before.z),0,name+' opening yaw');
    close(Math.atan2(after.x,after.z),-31*.008,name+' orbit yaw');
    close(pitch(before),.67,name+' opening pitch');
    close(pitch(after),.67-17*.006,name+' orbit pitch');
    unchanged();
    renderer.fly(0,1,0,.1);
    const flown=capture(renderer,game.getState());
    const shift=flown.position.clone().sub(turned.position);
    const step=Math.ceil(2*after.length()*Math.tan(fov*Math.PI/360)*.78*.1);
    close(shift.x,0,name+' free X');
    close(shift.y,step,name+' free up');
    close(shift.z,0,name+' free Z');
    const direction=lens=>new T.Vector3(0,0,-1).transformDirection(lens.matrixWorld);
    close(direction(turned).distanceTo(after.clone().normalize().negate()),0,name+' orbit aim');
    close(direction(flown).distanceTo(direction(turned)),0,name+' flight heading');
    unchanged();
    game.clearInput();
    renderer.setView('follow');
    const restored=capture(renderer,game.getState());
    assert.equal(renderer.viewState().view,'follow');
    assert.equal(renderer.viewState().zoom,1);
    assert.deepEqual(restored.matrixWorld.toArray(),landed.get(name).matrixWorld.toArray());
    assert.deepEqual(restored.projectionMatrix.toArray(),landed.get(name).projectionMatrix.toArray());
    unchanged();
    t.diagnostic(`${name}  Free orbit → up ${shift.y}  turns ${turns}  Follow matrices restored`);
  }
});
