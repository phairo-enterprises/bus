import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createFallbackRenderer} from '../plate/render-fallback.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('building the courtyard avoids archive readback of unclassified landmark labels',async t=>{
  const game=createPlateGame(null,{async readTerrainTile(id){
    return JSON.parse(readFileSync(new URL('..'+TERRAIN_CHUNKS[id].url,import.meta.url)));
  }});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  for(let i=0;i<8;i++){game.step();await new Promise(done=>setImmediate(done));}
  const sprites=[],reads=new Set();
  const doc={createElement(){
    const canvas=Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},setAttribute(){},
      replaceChildren(){},getContext:()=>context});
    const context=new Proxy({canvas,measureText:()=>({width:32}),
      createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
      getImageData(){reads.add(canvas);return {data:new Uint8ClampedArray(4)};},
      createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})
    },{get:(target,key)=>target[key]??(()=>{})});
    return canvas;
  }};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:411,clientHeight:840,after(){}});
  const engine={...T,Sprite:class extends T.Sprite{constructor(...args){super(...args);sprites.push(this);}},
    TextureLoader:class{load(){return new T.Texture();}}};
  const globals={THREE:engine,document:doc,window:new EventTarget(),localStorage:{getItem:()=>null,setItem(){}},
    createImageBitmap:async()=>({close(){}})};
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);
  }
  const renderer=createFallbackRenderer(canvas),stop=new Error('indexed');
  t.after(()=>renderer.destroy());
  assert.throws(()=>renderer.draw(game.getState(),{wakeMap:true,observeCabinet(){throw stop;}}),e=>e===stop);
  const labels=sprites.filter(s=>s.userData.hitUv && s.parent?.userData.landmarkId && s.material.map?.isCanvasTexture);
  assert.ok(labels.length);
  assert.equal(labels.filter(s=>reads.has(s.material.map.image)).length,0);
});
