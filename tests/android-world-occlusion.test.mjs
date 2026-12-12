import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {showAndroidWorld} from '../plate/android-world.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createEyeSurfacePass,createPlateRenderer} from '../plate/plate-render.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

// Observe actual Canvas draw calls, including inverse eye masks. WebGL stops
// after placement and before the first device submission.
function graphics(t){
  const log={image:null,masks:[],lines:[]};
  const doc={createElement(){
    let maskCount=0;
    const stack=[];
    const context=new Proxy({
      measureText(text){return {width:text.length*(this.font.includes('18px')?10.8:9.02)};},
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      getImageData:()=>({data:new Uint8ClampedArray(4)}),
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
      save(){stack.push(maskCount);},restore(){maskCount=stack.pop();},
      clip(path,rule){if(rule==='evenodd')maskCount++;},
      drawImage(image){if(image===log.image)log.masks.push(maskCount);},
      stroke(){if(['#9caec5','#ffb950'].includes(this.strokeStyle))log.lines.push(this.strokeStyle);}
    },{get:(target,key)=>target[key]??(()=>{})});
    context.canvas=Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},
      replaceChildren(){},getContext:()=>context});
    return context.canvas;
  }};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:411,clientHeight:840,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:class{
    capabilities={isWebGL2:true};
    getContext(){return gl;}
    setDrawingBufferSize(){}
    dispose(){}
  }};
  const Path2D=class{rect(){}moveTo(){}lineTo(){}closePath(){}};
  const globals={THREE:engine,document:doc,Path2D,window:new EventTarget(),devicePixelRatio:1.75,
    localStorage:{getItem:()=>null,setItem(){}}};
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  return {log,canvas};
}

test('the Android recorder clears a courtyard beam in both renderers while ordinary trails remain eye-masked',async t=>{
  const sandbox=createWorldSandbox({});
  const game=createPlateGame(null,{stepSandbox:sandbox.step,async readTerrainTile(id){
    return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
  game.placeActor({x:387,y:430,z:173,lookX:0,lookZ:-1024},{arrival:true});
  const state=game.getState();
  sandbox.housing.attach(state.map);
  const housing=sandbox.housing.view();
  // Both ordinary segments occupy the recorder plane. The lower path falls
  // behind the timber from the avatar's eye. The higher lane clears the beam.
  const line=up=>[[0,-100,up],[0,100,up]];
  const commaRoad={actor:{...state.actor,y:261,z:109},preview:{path:line(-80),lanes:[line(320)]}};
  let software,hardware;
  t.after(()=>{software?.destroy();hardware?.destroy();});
  const {canvas,log}=graphics(t),placement={};
  let view,lens,eye;
  function mount(renderer){
    return showAndroidWorld({id:'android-recorder',lines:['Android walking and running','Recorder stopped.'],
      placement,renderer:{mountAndroidWorld(v){
        view=v;
        return renderer.mountAndroidWorld({...v,frame(...args){
          v.frame(...args);[lens,eye]=args;
          log.image=v.root.children[0].material.map.image;
        }});
      }}});
  }
  software=createFallbackRenderer(canvas);
  const page=mount(software);
  function draw(housing){
    log.masks=[];log.lines=[];
    software.draw({...state,housing,commaRoad},{wakeMap:true,reducedMotion:true});
    return {masks:log.masks,lines:log.lines.sort()};
  }
  assert.deepEqual(draw(null),{masks:[0,0],lines:['#9caec5','#ffb950']});
  const covered=draw(housing);
  assert.deepEqual(covered.lines,['#9caec5']);
  const status=view.root.children[0].localToWorld(new T.Vector3(0,-.25,0));
  const display=lens.position.clone();
  page.close();
  hardware=createPlateRenderer(canvas);
  mount(hardware);
  const stop=Error('camera measured');
  assert.throws(()=>hardware.draw({...state,housing},{wakeMap:true,reducedMotion:true,
    observeCabinet(){throw stop;}}),error=>error===stop);
  const label=view.root.children[0];
  assert.ok(label.localToWorld(new T.Vector3(0,-.25,0)).distanceTo(status)<1e-6);
  assert.ok(label.material.depthTest && label.material.depthWrite);
  let beam;
  view.root.parent.traverse(o=>{if(o.userData.housingKey==='home/home-sandbox-B0003')beam=o;});
  assert.ok(beam);
  beam.updateWorldMatrix(true,false);
  function blocked(from){
    const ray=new T.Raycaster(from,status.clone().sub(from).normalize(),0,from.distanceTo(status));
    ray.layers.enableAll();
    return ray.intersectObject(beam,false).length>0;
  }
  assert.ok(blocked(eye));
  assert.ok(!blocked(display) && !blocked(lens.position));
  const bound=new Set();
  createEyeSurfacePass(T,beam.parent,{setEnabled(){}},eye,material=>bound.add(material))(true,()=>{},lens);
  assert.ok(bound.has(beam.material) && !bound.has(label.material));
  assert.deepEqual(covered.masks,[0,0],'the two visible recorder triangles retain the complete status row');
});
