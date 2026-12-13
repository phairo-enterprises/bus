import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPlateRenderer} from '../plate/plate-render.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(t){
  const made=[];
  const context=new Proxy({measureText:()=>({width:32}),
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    getImageData:()=>({data:new Uint8ClampedArray(4)}),
    createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},
    setAttribute(){},replaceChildren(){},getContext:()=>context});}};
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  const engine={...T,
    TextureLoader:class{load(){return new T.Texture();}},
    Sprite:class extends T.Sprite {constructor(material){super(material);made.push(this);}},
    WebGLRenderer:class{
      capabilities={isWebGL2:true};
      getContext(){return gl;}
      dispose(){}
    }};
  for(const [key,value] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),
    devicePixelRatio:1,localStorage:{getItem:()=>null,setItem(){}}})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>prior?Object.defineProperty(globalThis,key,prior):delete globalThis[key]);
  }
  return transientView=>{
    const start=made.length;
    const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:411,clientHeight:849,after(){}});
    const renderer=createPlateRenderer(canvas,{transientView});
    t.after(()=>renderer.destroy());
    const sprite=made[start],quad=sprite.geometry;
    assert.ok(sprite instanceof T.Sprite);
    assert.equal(sprite.clone().geometry,quad);
    let releases=0;
    quad.addEventListener('dispose',()=>releases++);
    return {renderer,quad,releases:()=>releases};
  };
}

for(const first of ['game','replay'])test('independent Sprite buffers when closing '+first+' first',t=>{
  const stock=new T.Sprite(),shared=stock.geometry;
  t.after(()=>stock.material.dispose());
  const mount=fixture(t);
  const game=mount(),replay=mount('follow');
  assert.notEqual(game.quad,replay.quad);
  for(const {quad} of [game,replay]){
    assert.notEqual(quad,shared);
    assert.deepEqual(quad.index.array,shared.index.array);
    assert.notEqual(quad.index.array.buffer,shared.index.array.buffer);
    const {position,uv}=quad.attributes;
    assert.equal(position.data,uv.data);
    assert.deepEqual(position.data.array,shared.attributes.position.data.array);
    assert.notEqual(position.data.array.buffer,shared.attributes.position.data.array.buffer);
    assert.deepEqual([position.itemSize,position.offset,uv.itemSize,uv.offset,uv.data.stride],[3,0,2,3,5]);
  }
  const [a,b]=first==='game'?[game,replay]:[replay,game];
  a.renderer.destroy();a.renderer.destroy();
  assert.equal(a.releases(),1);
  assert.equal(b.releases(),0);
  b.renderer.destroy();
  assert.equal(b.releases(),1);
});
