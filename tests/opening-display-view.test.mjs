import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateRenderer} from '../plate/plate-render.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const center=[['composite',37],['outline',0]];
const detached=[['shell',0],...center,['double',0],['front',0],['rear',0],['survey',0]];

// Real opening assembly and camera selection, without a driver or visible draw.
function setup(t,saved,parallel){
  const calls=[],disposed=[],retired=[];
  const context=new Proxy({measureText:()=>({width:32}),createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
    createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
  const doc={createElement(){return Object.assign(new EventTarget(),{style:{},dataset:{},append(){},remove(){},
    setAttribute(){},replaceChildren(){},getContext:()=>context});}};
  const canvas=Object.assign(doc.createElement(),{ownerDocument:doc,clientWidth:411,clientHeight:849,after(){}});
  const gl={MAX_VIEWPORT_DIMS:1,MAX_RENDERBUFFER_SIZE:2,getParameter:key=>key===1?[8192,8192]:8192};
  class Driver {
    capabilities={isWebGL2:true,maxFragmentUniforms:512};
    extensions={has:name=>parallel && name==='KHR_parallel_shader_compile'};
    clippingPlanes=[];
    getContext(){return gl;}
    prelinkClipped(scene){
      const display=scene.children.length===1;
      if(display){
        const m=scene.children[0].material;
        const role=m.uniforms?.compositeRegion?'composite':m.uniforms?.stroke?'outline':
          m.isMeshDistanceMaterial?(m.side===T.DoubleSide?'double':'front'):
          m.uniforms?.shadow?'survey':m.customProgramCacheKey().startsWith('max/marble/')?'shell':'rear';
        calls.push([role,this.clippingPlanes.length]);
        m.addEventListener('dispose',()=>disposed.push(role));
      }
      return {ready:()=>false,cleanup:()=>{if(display)retired.push(scene);}};
    }
    dispose(){}
  }
  const engine={...T,TextureLoader:class{load(){return new T.Texture();}},WebGLRenderer:Driver};
  const storage={getItem:k=>k==='max.plate.camera.v1'?JSON.stringify({mode:saved}):null,setItem(){}};
  for(const [k,v] of Object.entries({THREE:engine,document:doc,window:new EventTarget(),devicePixelRatio:1,localStorage:storage})){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{value:v,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,k,old):delete globalThis[k]);
  }
  return {renderer:createPlateRenderer(canvas),calls,disposed,retired};
}

for(const [saved,select,expected,parallel=true] of [
  ['first',null,center],['follow','first',center],['first','follow',detached],
  ['wide',null,detached],['first',null,[],false]
]){
  test('opening display for '+saved+' to '+(select??saved)+(parallel?'':' without parallel links'),t=>{
    const {renderer,calls,disposed,retired}=setup(t,saved,parallel);
    try{
      if(select)renderer.setView(select);
      const before=renderer.viewState();
      assert.equal(before.view,select??saved);
      renderer.prelinkOpening();renderer.prelinkOpening();
      assert.deepEqual(calls,expected);
      assert.deepEqual(disposed,expected.map(pair=>pair[0]));
      assert.equal(retired.length,0);
      assert.equal(renderer.viewState().view,before.view);
      assert.equal(renderer.viewState().zoom,before.zoom);
    }finally{renderer.destroy();renderer.destroy();}
    assert.equal(retired.length,expected.length);
    assert.ok(retired.every(scene=>scene.children.length===0));
  });
}
