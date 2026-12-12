import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {centerPitchAt,centerPixelPitch,centerRasterMode,setCenterRaster,setOutline,outlineMode} from '../plate/plate-display.js';
import {createGeometryOutline,outlineWidth} from '../plate/geometry-outline.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
test('output strokes taper continuously below a pixel and reach one nearby sample at maximum',t=>{
  const prior=outlineMode();t.after(()=>setOutline(prior,false));
  setOutline('pencil',false);
  const pitch=centerPitchAt(4,.25);
  assert.ok(outlineWidth(pitch,640,160)>1 && outlineWidth(pitch,640,160)<2);
  assert.equal(outlineWidth(6,640,1),2);
  assert.equal(outlineWidth(1,640,1280),.375);
  assert.equal(outlineWidth(1,640,2560),.1875);
  const scale=outlineWidth(pitch,640,240);
  setOutline('fine',false);assert.equal(outlineWidth(pitch,640,240),scale*.5);
  setOutline('pixel',false);assert.equal(outlineWidth(pitch,640,240),pitch);
  assert.equal(outlineWidth(1,640,640),1);
  assert.ok(outlineWidth(1,640,8e8)>0);
});

for(const copy of [true,false])test((copy?'MSAA resolve':'depth texture')+' preserves the lens, one draw, resize and alpha',t=>{
  const saved=centerRasterMode();setCenterRaster('standard',false);
  t.after(()=>setCenterRaster(saved,false));
  const calls=[],draws=[],gl={READ_FRAMEBUFFER:1,DEPTH_BITS:2,COLOR_BUFFER_BIT:4,DEPTH_BUFFER_BIT:8,NEAREST:16,
    getContextAttributes:()=>({stencil:true}),getParameter:k=>k===2?24:0,
    bindFramebuffer(...args){calls.push(['bind',...args]);},blitFramebuffer(...args){calls.push(['blit',...args]);}};
  const renderer={capabilities:{isWebGL2:copy},autoClear:true,target:null,outputEncoding:T.LinearEncoding,
    getContext:()=>gl,getDrawingBufferSize:out=>out.set(1280,720),getRenderTarget(){return this.target;},
    setRenderTarget(value){this.target=value;calls.push(value?'capture':'screen');}};
  const camera=new T.PerspectiveCamera(50,16/9,1,18000),field={primary:new T.Vector3(0,0,-240),radius:348};
  const original=camera.projectionMatrix.clone();
  function paint(){calls.push('world');assert.equal(Boolean(renderer.target),!copy);}
  let fail=false;
  const pass=createGeometryOutline(T,renderer,scene=>{
    assert.equal(renderer.autoClear,false);assert.equal(renderer.target,null);
    assert.equal(scene.children.length,1);draws.push(scene.children[0]);
    if(fail)throw Error('submit');
  });
  pass.draw(camera,field,paint);
  assert.deepEqual(calls,copy?['world','capture',['bind',1,null],['blit',0,0,1280,720,0,0,1280,720,8,16],'screen']:
    ['capture','world','screen']);
  assert.ok(renderer.autoClear && camera.projectionMatrix.equals(original));
  assert.equal(draws.length,1);
  const [{geometry,material:m}]=draws,u=m.uniforms;
  assert.equal(geometry.attributes.position.count,3);
  assert.equal(m.blending,copy?T.CustomBlending:T.NoBlending);assert.equal(m.depthWrite,!copy);
  assert.equal(m.fragmentShader.includes('gl_FragDepthEXT=depth'),!copy);
  assert.equal(m.fragmentShader.includes('texture2D(colors'),!copy);
  if(copy){
    assert.equal(m.blendSrc,T.ZeroFactor);assert.equal(m.blendDst,T.OneMinusSrcAlphaFactor);
    assert.equal(m.blendSrcAlpha,T.ZeroFactor);assert.equal(m.blendDstAlpha,T.OneFactor);
    assert.doesNotMatch(m.fragmentShader,/colors|contrast/);
  }else assert.match(m.fragmentShader,/gl_FragColor\.rgb\*=/);
  assert.equal(u.depths.value.format,copy?T.DepthStencilFormat:T.DepthFormat);
  assert.deepEqual(u.texel.value.toArray(),[1/1280,1/720]);
  const pitch=centerPixelPitch(1280,720,camera.projectionMatrix.elements[5],240,348);
  assert.deepEqual(u.core.value.toArray(),[pitch,pitch]);
  field.secondary=new T.Vector3(0,0,-16);renderer.getDrawingBufferSize=out=>out.set(720,1280);
  pass.draw(camera,field,paint);
  assert.equal(draws[1],draws[0]);
  assert.deepEqual(u.texel.value.toArray(),[1/720,1/1280]);
  assert.equal(u.eyes.value[1].z,-16);
  let texture;
  pass.allocations({target(group,t,size,color){
    assert.equal(group,'targets');assert.equal(size,4);assert.equal(color,copy?1:4);texture=t;
  },tree(){}});
  assert.equal(texture.texture.format,copy?T.RedFormat:T.RGBAFormat);
  assert.equal(texture.texture.type,T.UnsignedByteType);
  assert.equal(u.colors.value,copy?null:texture.texture);
  assert.equal(texture.width,720);assert.equal(texture.height,1280);
  assert.equal(texture.depthTexture,u.depths.value);
  const cleaned=[];
  for(const o of [texture,geometry,m])o.addEventListener('dispose',()=>cleaned.push(o));
  fail=true;assert.throws(()=>pass.draw(camera,field,paint),/submit/);
  assert.equal(renderer.target,null);assert.equal(renderer.autoClear,true);
  assert.throws(()=>pass.draw(camera,field,()=>{throw Error('field');}),/field/);
  assert.equal(renderer.target,null);assert.equal(renderer.autoClear,true);
  pass.dispose();assert.deepEqual(cleaned,[texture,geometry,m]);
});
