import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {peaksDescriptors,createScenePrograms} from '../plate/scene-programs.js';
import {createAvatarClipPass,createEyeSurfacePass} from '../plate/plate-render.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createGeometryOutline} from '../plate/geometry-outline.js';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {createPlateMaterials} from '../plate/plate-materials.js';
// The rim and clip hooks share a WeakMap. Use plate-render's exact module URL.
import {createNearFieldPass} from '../plate/near-field-pass.js?v=bd36c08648c5';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

const ticket={id:1,kind:'spectator',phase:'reserved',destination:'rat-002',remaining:3600};
const completion=0x91b1;
const limits=new Map([[7938,'WebGL 2.0'],[7937,'CPU'],[34930,16],[35660,16],[3379,4096],[34076,4096],
  [34921,16],[36347,1024],[36348,32],[36349,256],[35661,32],[2978,[0,0,64,64]],[3088,[0,0,64,64]]]);

// Only the driver boundary is simulated. r128 generates the real shader pair,
// chooses cache keys, counts references and processes context restoration.
class WebGL2RenderingContext{
  LINK_STATUS=35714;ACTIVE_UNIFORMS=35718;ACTIVE_ATTRIBUTES=35721;
  programs=[];uses=0;introspection=0;polls=0;checks=0;logs=0;extension=true;lost=false;
  getParameter(k){return limits.get(k)??0;}
  getShaderPrecisionFormat(){return {precision:23};}
  getContextAttributes(){return {alpha:true,depth:true};}
  getExtension(k){return this.extension && k==='KHR_parallel_shader_compile'?{COMPLETION_STATUS_KHR:completion}:null;}
  isContextLost(){return this.lost;}
  createProgram(){const p={sources:[]};this.programs.push(p);return p;}
  shaderSource(s,code){s.code=code;}
  attachShader(p,s){p.sources.push(s.code);}
  useProgram(){this.uses++;}
  getProgramParameter(p,k){
    assert.ok(!p.deleted && !p.stale && !this.lost);
    if(k===this.ACTIVE_UNIFORMS || k===this.ACTIVE_ATTRIBUTES)this.introspection++;
    if(k===completion){this.polls++;return !!p.done;}
    if(k===this.LINK_STATUS){this.checks++;return !p.failed;}
    return 0;
  }
  getProgramInfoLog(p){this.logs++;return p.failed?'synthetic link rejection':'';}
  getShaderInfoLog(){return '';}
  deleteProgram(p){assert.ok(!p.deleted && !p.stale && !this.lost);p.deleted=true;}
  finishLinks(){for(const p of this.programs)p.done=true;}
}

function fixture(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'WebGL2RenderingContext');
  globalThis.WebGL2RenderingContext=WebGL2RenderingContext;
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'WebGL2RenderingContext',previous);else delete globalThis.WebGL2RenderingContext;});
  const canvas=Object.assign(new EventTarget(),{width:64,height:64,style:{}});
  const gl=new Proxy(new WebGL2RenderingContext(),{get(o,k){
    if(k in o)return o[k];
    if(k.startsWith('create'))return ()=>({});
    if(k.startsWith('drawArrays') || k.startsWith('drawElements'))return ()=>assert.fail('preparation drew geometry');
    if(/^[A-Z_0-9]+$/.test(k))return 80000;
    return ()=>{};
  }});
  gl.canvas=canvas;
  const renderer=new T.WebGLRenderer({canvas,context:gl});
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),volume=createVisionVolume(T);
  scene.add(new T.HemisphereLight(),new T.DirectionalLight());
  const depth=createAvatarDepth(T,renderer,new T.Group()),near=createNearFieldPass(T,renderer);
  const live=()=>renderer.info.programs;
  const retired=[];
  t.after(()=>{
    for(const resource of retired)resource();
    near.dispose();depth.dispose();volume.geometry.dispose();volume.cutGeometry.dispose();
    assert.equal(live().length,0);
    assert.ok(gl.programs.every(p=>p.deleted || p.stale));
  });
  function clipped(samples,action){
    const surface=createEyeSurfacePass(T,samples,depth,volume.origin,near.bindRimMaterial,true);
    const clip=createAvatarClipPass(T,renderer,samples,volume.environment);
    const planes=renderer.clippingPlanes,local=renderer.localClippingEnabled,debug=renderer.debug.checkShaderErrors;
    let result;
    surface(false,()=>clip(camera,()=>{
      assert.equal(renderer.clippingPlanes.length,37);
      for(const o of samples.children)if(o.material){
        assert.equal(o.material.clippingPlanes.length,32);assert.equal(o.material.clipIntersection,true);
      }
      result=action(samples,camera);
    }),camera);
    assert.equal(renderer.clippingPlanes,planes);
    assert.equal(renderer.localClippingEnabled,local);assert.equal(renderer.debug.checkShaderErrors,debug);
    return result;
  }
  function prepare(candidate=ticket){
    const sample=peaksDescriptors(T,renderer,scene,volume,candidate);
    if(!sample)return;
    retired.push(()=>sample.dispose());
    const pending=clipped(sample.samples,(s,c)=>renderer.prelinkClipped(s,c));
    if(pending)retired.push(()=>pending.cleanup());
    return pending;
  }
  // Build the ordinary material combination independently of the prelink descriptors.
  // Zero position data lets r128 resolve the programs without any raster work.
  function display(alter=()=>{}){
    const samples=scene.clone(),empty=new T.BufferGeometry(),map=new T.Texture();
    empty.setAttribute('position',new T.Float32BufferAttribute([],3));
    empty.setAttribute('color',new T.Float32BufferAttribute([],3));
    const paint=createPlateMaterials(T,v=>v),deck=paint(0,'platform'),wire=paint(0,'line');
    deck.vertexColors=true;
    const body=new T.SpriteMaterial({map,transparent:false,alphaTest:.25,toneMapped:false});
    const sprite=new T.Sprite(body);sprite.geometry=empty;
    samples.add(sprite,new T.Mesh(empty,deck),new T.LineSegments(empty,wire));
    for(const o of samples.children)o.frustumCulled=false;
    alter({body,deck,wire,samples});
    const dispose=()=>{body.dispose();deck.dispose();wire.dispose();empty.dispose();map.dispose();};
    retired.push(dispose);
    clipped(samples,(s,c)=>renderer.render(s,c));
    assert.equal(renderer.info.render.calls,0);
    const programs=[body,deck,wire].map(m=>{
      const p=renderer.properties.get(m);
      assert.equal(p.numClippingPlanes,69);assert.equal(p.numIntersection,32);
      return p.currentProgram;
    });
    return {programs,dispose};
  }
  return {gl,renderer,canvas,live,prepare,display,volume,camera,scene,near,depth};
}


test('reserved Peaks publishes only complete validated r128 programs and the real display acquires the same objects',t=>{
  const {prepare,live,gl,display}=fixture(t);
  const pending=prepare();
  assert.equal(gl.programs.length,3);
  assert.equal(live().length,0);
  gl.programs[0].done=true;
  assert.equal(pending.ready(),false);
  assert.equal(live().length,0);assert.equal(gl.logs,0);assert.equal(gl.checks,0);
  gl.finishLinks();
  assert.equal(pending.ready(),true);assert.equal(pending.ready(),true);
  assert.equal(gl.checks,3);assert.equal(gl.logs,3);
  assert.equal(gl.uses,0);assert.equal(gl.introspection,0);
  const linked=live().slice();
  assert.equal(linked.length,3);
  const {programs,dispose}=display();
  assert.match(programs[0].cacheKey,/cutoff\/.*\/peer-origin\/avatar-surface\/0\/floor:fixed$/);
  assert.match(programs[1].cacheKey,/\/avatar-surface\/1\/barrier\/floor:fixed$/);
  assert.match(programs[2].cacheKey,/\/avatar-surface\/0\/floor:fixed$/);
  for(const p of programs){assert.ok(linked.includes(p));assert.equal(p.usedTimes,2);}
  const stored=programs.map(p=>p.program.sources);
  pending.cleanup();pending.cleanup();assert.equal(pending.ready(),false);
  for(const p of programs)assert.equal(p.usedTimes,1);
  dispose();assert.equal(live().length,0);
  const ordinary=display().programs;
  for(const [i,p] of ordinary.entries()){
    assert.equal(p.cacheKey,programs[i].cacheKey);
    assert.equal(p.program.sources.length,2);
    const source=stored[i];
    assert.ok(p.program.sources.every((code,j)=>code===source[j]),'prelink and normal r128 source differ');
  }
});

test('an early admission uses normal links and delayed completion cannot replace those resident objects',t=>{
  const {gl,prepare,display,live}=fixture(t);
  const warm=prepare({...ticket,kind:'advance',remaining:1});
  assert.equal(warm.ready(),false);
  const pending=gl.programs.slice();
  const {programs}=display();
  assert.equal(live().length,3);
  for(const p of programs)assert.ok(!pending.includes(p.program));
  gl.finishLinks();warm.ready();warm.cleanup();
  assert.equal(live().length,3);
  assert.ok(pending.every(p=>p.deleted));
  for(const p of programs){assert.ok(live().includes(p));assert.equal(p.usedTimes,1);}
});

test('a failed link reports the diagnostic, discards the entire batch and leaves the normal route available',t=>{
  const {gl,prepare,display,live}=fixture(t);
  const warm=prepare();
  gl.finishLinks();gl.programs[1].failed=true;
  assert.throws(()=>warm.ready(),/synthetic link rejection/);
  assert.equal(live().length,0);assert.ok(gl.programs.every(p=>p.deleted));
  assert.equal(warm.ready(),false);
  warm.cleanup();warm.cleanup();display();assert.equal(live().length,3);
});

test('cancellation abandons unready programs without polling, including a second cleanup',t=>{
  const {gl,prepare,live}=fixture(t);
  const warm=prepare();
  warm.cleanup();warm.cleanup();
  assert.equal(warm.ready(),false);
  assert.equal(gl.polls,0);assert.equal(gl.checks,0);assert.equal(live().length,0);
  assert.ok(gl.programs.every(p=>p.deleted));
});

test('an existing resident stays owned and a changed material selects a different program',t=>{
  const {gl,prepare,display,live}=fixture(t);
  const first=display(),held=prepare();
  gl.finishLinks();held.ready();
  const next=display(({deck,wire,body})=>{
    deck.vertexColors=false;wire.opacity=.15;body.alphaTest=.04;
  });
  assert.equal(next.programs[0],first.programs[0]);
  assert.notEqual(next.programs[1],first.programs[1]);
  assert.equal(next.programs[2],first.programs[2]);
  held.cleanup();first.dispose();
  assert.equal(live().length,3);
  for(const p of next.programs)assert.equal(p.usedTimes,1);
});

test('non-reservations, incompatible clipping capacity and missing KHR leave ordinary rendering alone',t=>{
  const {gl,prepare,display,volume,renderer}=fixture(t);
  for(const value of [null,{kind:'race'},{destination:'rat-001'},{phase:'admitted'},{remaining:0}])
    assert.ok(!prepare(value && {...ticket,...value}));
  const caps=renderer.capabilities,capacity=caps.maxFragmentUniforms;
  caps.maxFragmentUniforms=232;assert.ok(!prepare());caps.maxFragmentUniforms=capacity;
  volume.environment.floorShadows.push(Array(9));assert.ok(!prepare());volume.environment.floorShadows.pop();
  gl.extension=false;assert.ok(!prepare());assert.equal(gl.programs.length,0);
  display();assert.equal(gl.checks,3);
});

for(const done of [false,true])test('context restoration abandons '+(done?'published':'pending')+' links and permits fresh preparation',t=>{
  const {gl,prepare,display,renderer,canvas}=fixture(t);
  const old=renderer.capabilities,warm=prepare();
  if(done){gl.finishLinks();assert.equal(warm.ready(),true);}
  gl.lost=true;
  canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  assert.equal(warm.ready(),false);
  for(const p of gl.programs)p.stale=true;
  gl.lost=false;canvas.dispatchEvent(new Event('webglcontextrestored'));
  assert.notEqual(renderer.capabilities,old);assert.equal(warm.ready(),false);
  warm.cleanup();warm.cleanup();
  const next=prepare();gl.finishLinks();assert.equal(next.ready(),true);
  const {programs}=display();
  for(const p of programs){assert.ok(!p.program.stale);assert.equal(p.usedTimes,2);}
});

test('a failed platform or wire link releases borrowed references without dropping the loaded runner',t=>{
  const {gl,prepare,display,live}=fixture(t);
  const earlier=display(({deck,wire})=>{deck.vertexColors=false;wire.alphaTest=.01;});
  const [runner]=earlier.programs;
  const warm=prepare();
  assert.equal(runner.usedTimes,2);assert.equal(gl.programs.length,5);
  gl.finishLinks();gl.programs.at(-1).failed=true;
  assert.throws(()=>warm.ready(),/synthetic link rejection/);
  assert.equal(runner.usedTimes,1);assert.equal(live().length,3);
  assert.ok(gl.programs.slice(-2).every(p=>p.deleted));
  assert.equal(display().programs[0],runner);
});

// Two disjoint, independently removable MAX extensions inside original r128.
test('the r128 bridge preserves the complete licensed upstream bundle',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {createHash}=await import('node:crypto');
  const raw=await readFile(new URL('../vendor/three-r128.min.js',import.meta.url),'utf8');
  const blocks=[
    ['/* MAX r128 fixed floor planes.', '/* End MAX r128 fixed floor planes. */', 'this.uniform=l,this.numPlanes=0'],
    ['/* MAX r128 extension.', '/* End MAX r128 extension. */', 'this.compile=function']
  ];
  let original='',cursor=0;
  for(const [start,end,next] of blocks){
    const a=raw.indexOf(start),b=raw.indexOf(end),after=b+end.length;
    assert.ok(a>cursor && b>a+start.length && after<raw.length);
    assert.equal(raw.lastIndexOf(start),a);
    assert.equal(raw.lastIndexOf(end),b);
    assert.equal(raw[a-1],'\n');
    assert.ok(raw.startsWith('\n'+next,after));
    original+=raw.slice(cursor,a-1);
    cursor=after+1;
  }
  original+=raw.slice(cursor);
  assert.equal(createHash('sha256').update(original).digest('hex'),
    '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2');
});

// Exercise the entry, automatic Demo and ticket lifetimes through the same
// r128 program manager. Validation failures must stay off the paint path.
function setupPrograms(t){
  const f=fixture(t);
  const {gl,camera,renderer,scene,volume,near,depth}=f;
  const sky={material:new T.ShaderMaterial({clipping:true})};
  const stars={material:new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,depthTest:false,depthWrite:false,toneMapped:false})};
  stars.material.userData.voidStars=true;
  const submitted=[],disposed=[];
  const outline=createGeometryOutline(T,renderer,()=>{});
  t.after(()=>outline.dispose());
  const programs=createScenePrograms(T,renderer,scene,volume,{sky,stars,depth,outline},({samples,shapes,raw,link:request},lens)=>{
    const surface=shapes && createEyeSurfacePass(T,shapes,depth,volume.origin,near.bindRimMaterial,true);
    const clip=!raw && createAvatarClipPass(T,renderer,samples,volume.environment);
    let links;
    samples.traverse(o=>{
      if(!o.material)return;
      if(o.material.userData.voidStars)assert.ok(o.isMesh && !o.isPoints);
      submitted.push(o.material.type);
      o.material.addEventListener('dispose',()=>disposed.push(o.material.type));
    });
    const link=()=>{links=request(renderer,samples,lens);};
    const run=raw?link:()=>clip(lens,link);
    if(surface)surface(false,run,lens);else run();
    return links;
  });
  const enter=stage=>{
    if(stage==='opening')programs.start(camera);
    else programs.afterPaint(camera,stage==='demo',stage==='peaks'?ticket:null);
  };
  const leave=()=>programs.afterPaint(camera,false);
  const paint=()=>{gl.finishLinks();programs.poll();};
  return {...f,programs,enter,leave,paint,submitted,disposed};
}

for(const [stage,count] of [['opening',11],['demo',8],['peaks',3]]){
  test(stage+' optional rejection retires all links once and leaves ordinary rendering available',t=>{
    const {enter,leave,programs,gl,display,live,paint,submitted,disposed}=setupPrograms(t);
    const warnings=t.mock.method(console,'warn',()=>{});
    enter(stage);
    assert.equal(gl.programs.length,count);
    assert.equal(submitted.length,count);
    assert.equal(disposed.length,count);
    gl.programs[0].failed=true;
    paint();
    assert.equal(warnings.mock.callCount(),1);
    assert.match(String(warnings.mock.calls[0].arguments[1]),/synthetic link rejection/);
    // Snapshot links have separate validation and remain usable.
    const retained=stage==='opening'?4:0;
    assert.equal(gl.programs.filter(p=>p.deleted).length,count-retained);
    assert.equal(live().length,retained);
    enter(stage);paint();enter(stage);paint();
    assert.equal(gl.programs.length,count,'no retry loop during a failed visit');
    leave();
    enter(stage);paint();
    assert.equal(live().length,count);
    leave();
    assert.equal(live().length,0);
    programs.dispose();
    assert.equal(display().programs.length,3);
  });
}

test('no prelink request without the parallel compiler, before entry or when the menu is closed',t=>{
  const {gl,enter,leave,submitted,programs,display}=setupPrograms(t);
  gl.extension=false;
  for(const stage of ['closed','opening','demo','peaks']){enter(stage);programs.poll();leave();}
  assert.deepEqual(submitted,[]);
  assert.equal(gl.programs.length,0);
  programs.dispose();
  assert.equal(display().programs.length,3);
});

test('empty registered views retain the opening mark and snapshot links until departure',t=>{
  const {camera,programs,gl,live,enter,leave,paint}=setupPrograms(t);
  enter('opening');paint();
  const first=live().slice();
  assert.equal(first.length,11);
  assert.equal(first.filter(p=>p.program.sources[1].includes('closestMark(')).length,1);
  assert.equal(first.filter(p=>p.program.sources[1].includes('surfacePoint()')).length,1);
  for(let i=0;i<8;i++)programs.afterPaint(camera,false,null,true);
  assert.equal(gl.programs.length,11);
  assert.ok(first.every(p=>live().includes(p) && p.usedTimes===1));
  leave();
  assert.ok(first.every(p=>!live().includes(p)));
  programs.dispose();
});

test('a menu can prepare before the next paint without a second batch or a retained visit',t=>{
  const {camera,programs,gl,live,enter,leave,paint}=setupPrograms(t);
  programs.present(camera);
  programs.present(camera);
  assert.equal(gl.programs.length,8);
  paint();enter('demo');paint();
  assert.equal(gl.programs.length,8);
  assert.equal(live().length,8);
  leave();
  assert.equal(live().length,0);
  programs.present(camera);leave();
  assert.ok(gl.programs.every(p=>p.deleted));
});

test('cancelled and renewed reservations release the previous links without touching retained programs',t=>{
  const {gl,programs,camera,live,paint,display}=setupPrograms(t);
  const hold=ticket=>programs.afterPaint(camera,false,ticket);
  hold(ticket);
  assert.equal(gl.programs.length,3);
  hold(undefined);
  assert.ok(gl.programs.every(p=>p.deleted));
  hold(ticket);paint();
  for(let i=0;i<4;i++)hold({...ticket,remaining:ticket.remaining-i});
  assert.equal(gl.programs.length,6);
  const before=display().programs;
  hold({...ticket,id:2,kind:'advance'});paint();
  assert.equal(gl.programs.length,6);
  assert.ok(before.every(p=>live().includes(p) && p.usedTimes===2));
  programs.dispose();programs.dispose();
  assert.ok(before.every(p=>p.usedTimes===1));
});

test('pending Demo programs follow context restoration and release on teardown',t=>{
  const {gl,canvas,enter,live,paint,programs}=setupPrograms(t);
  enter('demo');
  const before=gl.programs.slice();
  gl.lost=true;
  canvas.dispatchEvent(new Event('webglcontextlost',{cancelable:true}));
  programs.poll();
  for(const p of before)p.stale=true;
  gl.lost=false;
  canvas.dispatchEvent(new Event('webglcontextrestored'));
  enter('demo');paint();
  assert.equal(live().length,8);
  assert.ok(live().every(p=>!p.program.stale));
  programs.dispose();
  assert.equal(live().length,0);
});

test('a late Demo material leaves the other seven validated programs available for the first shot',t=>{
  const {enter,leave,programs,gl,live}=setupPrograms(t);
  enter('demo');
  const delayed=gl.programs[5];
  for(const p of gl.programs)p.done=p!==delayed;
  programs.poll();
  assert.equal(gl.checks,7);assert.equal(gl.logs,7);
  assert.equal(live().length,7);
  assert.ok(live().every(p=>p.program.done && !p.program.deleted));
  const ready=live().slice();
  const polls=gl.polls;programs.poll();
  assert.equal(gl.polls,polls+1);assert.equal(gl.checks,7);
  delayed.done=true;programs.poll();
  assert.equal(gl.checks,8);assert.equal(gl.logs,8);
  assert.equal(live().length,8);assert.ok(ready.every(p=>live().includes(p)));
  leave();assert.equal(live().length,0);
  assert.ok(gl.programs.every(p=>p.deleted));
});

for(const disposition of ['cancel','rejection'])test('a partial Demo release handles '+disposition+' without orphaning links',t=>{
  const {enter,leave,programs,gl,live}=setupPrograms(t);
  const warnings=t.mock.method(console,'warn',()=>{});
  enter('demo');
  const last=gl.programs[2];
  for(const p of gl.programs)p.done=p!==last;
  programs.poll();
  assert.equal(live().length,7);
  if(disposition==='rejection'){
    last.failed=last.done=true;
    programs.poll();
    assert.equal(warnings.mock.callCount(),1);
    assert.equal(live().length,0);
  }
  leave();programs.dispose();
  assert.equal(live().length,0);assert.ok(gl.programs.every(p=>p.deleted));
});

for(const disposition of ['ready','missing','throw'])test('one Demo clip retains both lights and restores eight materials on '+disposition,t=>{
  const {renderer,enter,leave,paint,live,gl,submitted,disposed}=setupPrograms(t);
  const planes=renderer.clippingPlanes,local=renderer.localClippingEnabled,invoke=renderer.prelinkClipped;
  const calls=[],warnings=t.mock.method(console,'warn',()=>{});
  renderer.prelinkClipped=(scene,lens)=>{
    const lights=scene.children.filter(o=>o.isLight),models=scene.children.filter(o=>o.material);
    const material=models[0]?.material;
    calls.push({lights,models,material,world:renderer.clippingPlanes,floor:material?.clippingPlanes});
    if(calls.length===4){
      if(disposition==='missing')return;
      if(disposition==='throw')throw Error('test interruption');
    }
    return invoke(scene,lens);
  };
  enter('demo');
  assert.equal(calls.length,disposition==='ready'?8:4);
  assert.equal(warnings.mock.callCount(),disposition==='throw'?1:0);
  assert.equal(new Set(calls.map(c=>c.material)).size,calls.length);
  for(const call of calls){
    assert.deepEqual(call.lights.map(l=>l.type),['HemisphereLight','DirectionalLight']);
    assert.equal(call.models.length,1);
    assert.equal(call.models[0].geometry.attributes.position.count,0);
    assert.equal(call.world,calls[0].world);
    assert.equal(call.floor,calls[0].floor);
    assert.equal(call.world.length,37);assert.equal(call.floor.length,32);
    assert.equal(call.material.clippingPlanes,null);
    assert.equal(call.material.clipIntersection,false);
  }
  assert.equal(submitted.length,8);assert.equal(disposed.length,8);
  assert.equal(renderer.clippingPlanes,planes);assert.equal(renderer.localClippingEnabled,local);
  paint();
  assert.equal(live().length,disposition==='ready'?8:0);
  leave();
  assert.ok(gl.programs.every(p=>p.deleted));
});

test('r128 title lines reuse the matching basic program before, during and after desktop lighting',async t=>{
  const {readFile}=await import('node:fs/promises');
  const {createDesktopImmersion}=await import('../plate/desktop-immersion.js');
  const source=await readFile(new URL('../cave-controls.js',import.meta.url),'utf8');
  const start='scene.add(cave);';
  const shapes=new Function('THREE',source.slice(source.indexOf(start)+start.length,source.indexOf('const shapeCatalog ='))+
    '\nreturn [createCube(),createSphere(),createPyramid(),createHypercube()];');
  const lines=parts=>parts.flatMap(p=>p.children).filter(o=>o.isLineSegments);
  const untested=shapes({...T,REVISION:'future'}),original=new T.LineBasicMaterial();
  for(const {material} of lines(untested)){
    assert.equal(material.combine,original.combine);
    assert.equal(material.skinning,original.skinning);
  }
  const {renderer,gl,canvas}=fixture(t);
  const camera=new T.PerspectiveCamera(75,16/9,.1,1000),scene=new T.Scene(),parts=shapes(T);
  camera.position.z=5;
  scene.add(camera,...parts);
  const wires=lines(parts).map(o=>o.material);
  assert.equal(new Set(wires).size,3);
  assert.ok(wires.every(m=>m.isLineBasicMaterial && m.transparent && m.opacity===.5 && m.userData.baseOpacity===.5));
  Object.assign(canvas,{width:1280,height:720,dataset:{}});
  const target={drawingBufferWidth:1280,drawingBufferHeight:720,MAX_SAMPLES:1,MAX_RENDERBUFFER_SIZE:2,
    getParameter:k=>k===1?4:4096,FRAMEBUFFER_COMPLETE:3,checkFramebufferStatus:()=>3};
  // The desktop pass selects the real material hooks. Compile without drawing.
  const pass=createDesktopImmersion(T,{domElement:canvas,capabilities:renderer.capabilities,getContext:()=>target,
    getClearAlpha:()=>1,getClearColor(){},setClearColor(){},setRenderTarget(){},render(){}},camera,parts,0);
  try{
    renderer.compile(scene,camera);
    assert.equal(gl.programs.length,1);
    assert.equal(pass.resize(1280,720,1),true);
    assert.equal(pass.draw(scene,{visible:false},1/60),true);
    renderer.compile(scene,camera);
    assert.equal(gl.programs.length,2);
    assert.match(gl.programs[1].sources[1],/length\(eyePoint\)/);
    pass.fallback('test');
    renderer.compile(scene,camera);
    assert.equal(gl.programs.length,2);
  }finally{
    scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});
  }
});

import {createAvatarEyeMesh} from '../plate/gravy-avatar.js';
import {createMarbleMotion} from '../plate/marble-motion.js';

function firstSurfaceSet(t,finish='spiral'){
  const f=setupPrograms(t),{renderer,camera,near,depth,volume,gl}=f;
  const stencil=finish==='spiral' || finish==='glass';
  gl.getContextAttributes=()=>({alpha:true,depth:true,stencil});
  gl.DEPTH_BITS=0x0d56;
  const param=gl.getParameter.bind(gl);
  gl.getParameter=k=>k===gl.DEPTH_BITS?24:param(k);
  const outline=createGeometryOutline(T,renderer,()=>{});
  const owned=[],eye=createAvatarEyeMesh(T,x=>{owned.push(x);return x;});
  const actor=createMarbleMotion(finish)(null,{});
  const deck=new T.MeshBasicMaterial({depthWrite:false,toneMapped:false});
  const original=eye.mesh.material.customProgramCacheKey(),pose=eye.mesh.position.clone();
  const prepare=add=>{
    add(eye.sampleMaterial(actor));
    add(near.compositeMaterial(),volume.environment.planes);
    add(outline.outlineMaterial());
    add(depth.plainWriter(T.DoubleSide));add(depth.plainWriter());
    add(deck.clone());
  };
  function checkEye(){
    assert.equal(eye.mesh.material.customProgramCacheKey(),original);
    assert.deepEqual(eye.mesh.position,pose);
  }
  const empty=new T.BufferGeometry();
  empty.setAttribute('position',new T.Float32BufferAttribute([],3));
  function submit(material,planes=[]){
    const scene=new T.Scene(),mesh=new T.Mesh(empty,material);
    mesh.frustumCulled=false;scene.add(mesh);
    const prior=renderer.clippingPlanes;
    renderer.clippingPlanes=planes;
    try{renderer.render(scene,camera);}finally{renderer.clippingPlanes=prior;}
    assert.equal(renderer.info.render.calls,0);
    return renderer.properties.get(material).currentProgram;
  }
  function visible(){
    eye.update(actor,new T.Vector3(),.5,1,camera);
    const composite=near.compositeMaterial(),ink=outline.outlineMaterial();
    const front=depth.plainWriter(),both=depth.plainWriter(T.DoubleSide);
    owned.push(composite,ink,front,both);
    return [submit(eye.mesh.material),submit(composite,volume.environment.planes),submit(ink),
      submit(both),submit(front),submit(deck)];
  }
  function clear(){
    for(const item of owned.splice(0))item.dispose();
    empty.dispose();deck.dispose();outline.dispose();
  }
  return {...f,prepare,checkEye,visible,clear};
}

for(const finish of ['spiral','crystal','glass',null])test('opening display reuses six independent links for '+finish,t=>{
  const {gl,camera,renderer,live,programs,paint,prepare,checkEye,visible,clear,submitted,disposed}=firstSurfaceSet(t,finish);
  const planes=renderer.clippingPlanes;
  programs.start(camera,prepare);programs.start(camera,prepare);
  assert.equal(renderer.clippingPlanes,planes);assert.equal(gl.programs.length,17);
  assert.equal(gl.uses,0);assert.deepEqual(disposed.slice(-6),submitted.slice(-6));
  assert.equal(live().length,0);checkEye();paint();checkEye();
  assert.equal(live().length,17);
  const actual=visible();
  assert.equal(gl.programs.length,17);
  assert.equal(new Set(actual).size,6);
  assert.ok(actual.every(p=>p.usedTimes===2 && live().includes(p)));
  programs.finishDisplay();programs.finishDisplay();
  assert.ok(actual.every(p=>p.usedTimes===1 && live().includes(p)));
  programs.dispose();assert.equal(live().length,6);
  clear();assert.equal(live().length,0);
});

for(const kind of ['unsupported','cancelled','partial','interrupted','failed'])test('first display preserves the ordinary viewport after '+kind+' preparation',t=>{
  const {gl,camera,renderer,live,programs,volume,paint,prepare,checkEye,visible,clear,submitted,disposed}=firstSurfaceSet(t);
  const planes=renderer.clippingPlanes,request=renderer.prelinkClipped;
  const warnings=t.mock.method(console,'warn',()=>{});
  if(kind==='unsupported')gl.extension=false;
  if(kind==='interrupted')renderer.prelinkClipped=(sample,lens)=>{
    if(renderer.clippingPlanes===volume.environment.planes)throw Error('test composite failure');
    return request(sample,lens);
  };
  programs.start(camera,prepare);
  assert.equal(renderer.clippingPlanes,planes);assert.deepEqual(disposed.slice().sort(),submitted.slice().sort());checkEye();
  if(kind==='unsupported')assert.equal(submitted.length,0);
  if(kind==='failed')gl.programs.at(-3).failed=true;
  if(kind==='partial'){
    gl.finishLinks();gl.programs.at(-2).done=false;programs.poll();
    assert.equal(live().length,16);
  }else if(kind!=='cancelled')paint();
  programs.finishDisplay();paint();
  assert.equal(warnings.mock.callCount(),kind==='interrupted'||kind==='failed'?1:0);
  assert.equal(live().length,kind==='unsupported'?0:11);
  assert.equal(renderer.clippingPlanes,planes);checkEye();programs.dispose();
  assert.equal(live().length,0);assert.ok(gl.programs.every(p=>p.deleted));
  assert.equal(visible().length,6);clear();
});
