import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import {createPlateGame} from '../plate/plate-runtime.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createPlateRenderer} from '../plate/plate-render.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createMinimapPins} from '../plate/minimap-pins.js';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {arcadeColors} from '../plate/arcade-palette.js';
import {avatarRadius} from '../plate/plate-camera.js';
import {eyeHeading} from '../plate/avatar-eye.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
const paintPanes=ui.slice(ui.indexOf('function paintObservationPanes('),ui.indexOf('function refreshMapPresentation()'));
const drawMap=ui.slice(ui.indexOf('  function drawMap(){'),ui.indexOf('  if(showMap!==mapRequested)'));

// Real streamed terrain, renderer fields and map rasterizer. The world frame can
// stop after the map callback, before any graphics device submission.
function graphics(t){
  const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:()=>({data:new Uint8ClampedArray(4)}),createLinearGradient:()=>({addColorStop(){}})},
    {get:(target,key)=>target[key]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},replaceChildren(){},getContext:()=>context});}};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:844,clientHeight:348,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{
    capabilities={isWebGL2:true};
    getContext(){return gl;}
    setDrawingBufferSize(){}
    dispose(){}
  }};
  for(const [key,value] of Object.entries({THREE:engine,document:doc,Path2D:class{rect(){}moveTo(){}lineTo(){}closePath(){}},window:new EventTarget(),devicePixelRatio:1,localStorage:{getItem:()=>null,setItem(){}}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return canvas;
}

for(const [name,create] of [['WebGL',createPlateRenderer],['Canvas',createFallbackRenderer]]){
  test(name+' bookmark pose uses the current display basis and never dispatches an avatar turn',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    renderer=create(graphics(t),{turnAvatar:()=>assert.fail('Unexpected avatar rotation')});
    const paint=()=>renderer.draw(game.getState(),{reducedMotion:true,wakeMap:true,drawMap:()=>({visionOpacity:0})});
    const state=game.getState(),before=structuredClone(state.actor);
    renderer.setView('follow');paint();
    assert.equal(renderer.bookmarkMapId,state.mapId);
    assert.equal(renderer.usesBodyLook(state.map),true);
    assert.equal(renderer.cameraHeightAt(1),renderer.viewState().cameraHeight);
    renderer.setView('free');paint();renderer.orbit(78,-32);renderer.fly(.3,.1,.2,.15);
    const pose=renderer.observerPose();
    assert.ok(Math.hypot(pose.x,pose.y,pose.z)>0);
    renderer.setView('follow');assert.equal(renderer.restoreObserverPose(pose),false);
    renderer.setView('free');const revision=renderer.cameraInputRevision;
    assert.equal(renderer.restoreObserverPose(pose),true);paint();
    assert.ok(renderer.cameraInputRevision>revision);assert.deepEqual(renderer.observerPose(),pose);
    renderer.setView('director','auto');renderer.restoreOrbitAngles(-.72,.333);paint();
    assert.deepEqual(renderer.viewAngles().slice(1,3),[-.72,.333]);
    assert.deepEqual(game.getState().actor,before);
  });
  test(name+' paints and refreshes a pinned courtyard on a phone-sized minimap',async t=>{
    const game=createPlateGame(null,{async readTerrainTile(id){
      return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
    }});
    t.after(()=>game.destroy());
    game.start({mode:'play'});
    for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
    let renderer;
    t.after(()=>renderer?.destroy());
    renderer=create(graphics(t));
    renderer.setView('follow');
    const {actor,mapId}=game.getState();
    const minimapPins=createMinimapPins({makeId:()=>'spawn'});
    minimapPins.create(mapId,{type:'point',position:{x:actor.x,y:avatarRadius-actor.y,z:actor.z},yaw:eyeHeading(actor)});
    const shapes=[];
    let fills=0;
    let path=[];
    const ctx={clearRect(){shapes.length=0;fills=0;},save(){},restore(){},beginPath(){path=[];},closePath(){},clip(){},
      moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},ellipse(){},
      fill(){if(this.globalAlpha>0)fills++;if(this.globalAlpha===1)shapes.push([this.fillStyle,path]);},stroke(){}};
    const dock={dataset:{},clientWidth:836,clientHeight:39};
    const observationMap={hidden:true,style:{},clientWidth:78,clientHeight:39,parentElement:dock,
      getContext:()=>ctx,setAttribute(){},getAttribute(){}};
    dock.children=[observationMap];
    const runtime={renderer,THREE:T,ObservationMap,observationMap,minimapPins,createPinMapFrame,feeds:[],
      arcadeColors,performance,normal:1,hologram:ObservationMap.layer.hologram,layout:'second',viewMode:'second'};
    const paint=runInNewContext('let preparePinMap,lastPinSample,mapWork;\n'+paintPanes+drawMap+'\ndrawMap',runtime);
    function pane(type,time){
      if(minimapPins.forMap(mapId)[0].type!==type)minimapPins.update(mapId,'spawn',{type});
      runtime.time=time;
      paint();
      assert.equal(observationMap.hidden,false);
      assert.equal(observationMap.style.opacity,String(ObservationMap.layer.hologram));
      assert.ok(shapes.length,type+' pin should draw fully lit surfaces');
      return shapes.slice();
    }
    function frame(time){
      const state=game.getState();
      Object.assign(runtime,{state,local:state});
      let result;
      renderer.draw(state,{reducedMotion:true,wakeMap:true,drawMap(){
        // Pin changes must be visible immediately, even inside the 100 ms sample period.
        const first=minimapPins.forMap(mapId)[0].type,second=first==='point'?'directional':'point';
        result={[first]:pane(first,time),[second]:pane(second,time+1)};
        return {visionOpacity:0};
      }});
      assert.ok(result,'renderer supplied the map frame');
      return result;
    }
    const first=frame(0);
    assert.notDeepEqual(first.point,first.directional);
    game.press('forward',true);
    game.step(12);
    game.press('forward',false);
    const next=game.getState().actor;
    assert.ok(Math.hypot(next.x-actor.x,next.z-actor.z)>0);
    const moved=frame(110);
    game.turnAvatar(68,24);
    const turned=frame(220);
    minimapPins.update(mapId,'spawn',{enabled:false});
    runtime.time=222;
    paint();
    assert.ok(shapes.length>0,'the compact map stays visible without an enabled pin');
    minimapPins.remove(mapId,'spawn');
    runtime.time=223;
    paint();
    assert.ok(shapes.length>0 && fills>0,'a fresh profile receives bright local geometry without creating a pin');
    assert.equal(minimapPins.forMap(mapId).length,0);
    for(const type of ['point','directional']){
      assert.notDeepEqual(moved[type],first[type],type+' pin after walking');
      assert.notDeepEqual(turned[type],moved[type],type+' pin after turning');
    }
  });
}
