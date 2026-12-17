import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateFields,PLATE_UNITS_PER_METRE} from '../plate/plate-fields.js';
import {createNearFieldPass,NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from '../plate/near-field-pass.js';
import {centerBufferSize,centerPixelPitch,centerPitchAt,centerRasterPitch,setCenterRaster,centerRasterMode,
  fitFarBands,FAR_FACE_CAPACITY,farImageFits,farBoundsInsideField,worldPixelRatio,worldRasterMode,setWorldRaster} from '../plate/plate-display.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {createAvatarClipPass,createEyeSurfacePass} from '../plate/plate-render.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('fresh desktop and phone views budget the common raster and honor saved display choices',async t=>{
  const media={matches:true};
  const storage=new Map();
  for(const [key,value] of Object.entries({
    matchMedia:()=>media,localStorage:{getItem:id=>storage.get(id)??null,setItem:(id,value)=>storage.set(id,value)}
  })){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key];});
  }
  const {worldRasterMode,worldPixelRatio,setWorldRaster,reloadWorldRaster,WORLD_RASTER_KEY}=
    await import('../plate/plate-display.js?phone-raster-test');
  for(const [width,height] of [[412,915],[915,412]]){
    assert.equal(worldRasterMode(),'standard');
    const scale=worldPixelRatio(width,height,3);
    assert.ok(Math.abs(Math.max(width,height)*scale-1280)<1e-8);
    assert.ok(Math.min(width,height)*scale<=720);
    assert.equal(worldPixelRatio(width,height,1),1);
  }
  assert.equal(storage.size,0);
  setWorldRaster('display');
  assert.equal(worldPixelRatio(412,915,3),3);
  storage.set(WORLD_RASTER_KEY,'low');
  reloadWorldRaster();
  assert.equal(worldRasterMode(),'low');
  storage.set(WORLD_RASTER_KEY,'native');
  reloadWorldRaster();
  assert.equal(worldRasterMode(),'display');
  storage.clear();
  reloadWorldRaster();
  assert.equal(worldRasterMode(),'standard');
  media.matches=false;
  assert.equal(worldRasterMode(),'display');
  assert.equal(worldPixelRatio(1920,1080,2),2);
  assert.equal(worldPixelRatio(3840,2160,1),1);
  assert.equal(storage.size,0);
  setWorldRaster('standard',false);
  assert.equal(worldPixelRatio(1920,1080,2),2/3);
  assert.equal(worldPixelRatio(3840,2160,1),1/3);
  assert.equal(storage.size,0);
  setWorldRaster('display');
  reloadWorldRaster();
  assert.equal(worldPixelRatio(1920,1080,2),2);
});

test('Center pitch follows the inner Donut projection across zoom, aspect, tiers and radius edits',()=>{
  const original=centerRasterMode();
  try{
    for(const mode of ['low','standard','high']){
      setCenterRaster(mode,false);
      for(const [w,h] of [[1280,720],[720,1280],[3840,2160]]){
        const budget=centerBufferSize(w,h),full=Math.max(w/budget.width,h/budget.height);
        const radius=16*PLATE_UNITS_PER_METRE,half=radius*Math.SQRT1_2;
        const lens=new T.PerspectiveCamera(52,w/h,1,50000),p=lens.projectionMatrix.elements[5];
        for(const dist of [0,325,650,1300,10000]){
          const left=new T.Vector3(-half,0,-dist-half).project(lens);
          const right=new T.Vector3(half,0,-dist-half).project(lens);
          const chord=(right.x-left.x)*w/2;
          const pitch=centerPixelPitch(w,h,p,dist,radius);
          assert.ok(Math.abs(pitch-Math.max(1,full*Math.min(1,chord/Math.min(w,h))))<1e-8);
          assert.equal(centerPixelPitch(w,h,p,dist*2,radius*2),pitch);
          for(const fraction of [.1,.25,.5,.75,.999]){
            const at=centerPitchAt(pitch,fraction);
            const expectedDepth=(1-fraction)/pitch+fraction;
            assert.ok(Math.abs(at*expectedDepth-1)<1e-12);
            assert.ok(Math.abs(Math.log2(centerRasterPitch(pitch,fraction)/at))<=.125+1e-12);
          }
          assert.equal(centerPitchAt(pitch,1),1);
          assert.equal(centerRasterPitch(pitch,1),1);
        }
      }
    }
  }finally{setCenterRaster(original,false);}
});

test('a single surface through the rim draws native fragments and keeps both Center targets bounded',t=>{
  const initial=worldRasterMode();setWorldRaster('display',false);t.after(()=>setWorldRaster(initial,false));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,16/9,1,5000);
  const mesh=new T.Mesh(new T.PlaneGeometry(1400,900),new T.MeshBasicMaterial({transparent:true}));
  mesh.position.z=-400;mesh.layers.set(NEAR_FIELD_LAYER);scene.add(mesh);
  const eye=new T.Vector3(0,0,-200),field={primary:eye,secondary:null,radius:464};
  const targets=new Set(),draws=[];
  const programs=new Set();
  let current=null,rimDepth=null,partition=null,nativeDecision=null,paired=0;
  const decision=shader=>shader.match(/float centerPixelSpan\([\s\S]*?\n  \}/)?.[0];
  const renderer={domElement:{clientWidth:3840,clientHeight:2160,addEventListener(){},removeEventListener(){}},autoClear:true,
    capabilities:{isWebGL2:true,maxFragmentUniforms:256,maxCubemapSize:512},
    getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:()=>{},setClearColor(){},clear(){},
    getDrawingBufferSize:size=>size.set(3840,2160),
    setRenderTarget(t){current=t;if(t)targets.add(t);},
    render(world,view){
      if(world!==scene){
        const quad=world.children[0].material;
        if(rimDepth){
          assert.equal(quad.uniforms.depthMap.value,rimDepth);
          assert.equal(quad.uniforms.centerInverse,partition.centerInverse);
          assert.equal(quad.uniforms.centerRegion,partition.centerRegion);
          assert.equal(quad.uniforms.centerScreenScale,partition.centerScreenScale);
          const rect=partition.centerRegion.value,step=partition.centerSourceStep.value;
          assert.equal(quad.uniforms.centerSourceStep,partition.centerSourceStep);
          const source=[...targets].find(target=>target.depthTexture===rimDepth);
          assert.equal(step.x,rect.z/source.width);
          assert.equal(step.y,rect.w/source.height);
          assert.equal(decision(quad.fragmentShader),nativeDecision);
          assert.ok(quad.fragmentShader.includes('centerPixelSpan(depthMap,pixel)'));
          paired++;rimDepth=null;
        }
        return;
      }
      if(!view.layers.test(mesh.layers))return;
      draws.push(view.layers.mask);
      const shader={...T.ShaderLib.basic,uniforms:{}};
      mesh.material.onBeforeCompile(shader,renderer);
      programs.add(mesh.material.customProgramCacheKey());
      assert.ok(shader.uniforms.avatarWorldCount && shader.uniforms.avatarDepthEnabled && shader.uniforms.avatarSurfaceTest);
      assert.equal(shader.uniforms.avatarDrawToWorld.value,camera.matrixWorld);
      const physical=mesh.getWorldPosition(new T.Vector3());
      const sample=physical.clone().applyMatrix4(view.matrixWorldInverse).applyMatrix4(shader.uniforms.avatarDrawToWorld.value);
      assert.ok(sample.distanceTo(physical)<1e-8);
      assert.ok(shader.fragmentShader.includes('centerUsesCapture(centerPixelSpan(centerSelectionDepth,pixel),pixel)'));
      if(shader.uniforms.centerRimOnly.value){
        rimDepth=shader.uniforms.centerSelectionDepth.value;
        assert.ok(rimDepth);
        assert.notEqual(rimDepth,current?.depthTexture);
        partition=shader.uniforms;
        nativeDecision=decision(shader.fragmentShader);assert.ok(nativeDecision);
      }else assert.equal(shader.uniforms.centerSelectionDepth.value,null);
    }};
  const pass=createNearFieldPass(T,renderer);
  const depth=createAvatarDepth(T,renderer,scene);
  const surface=createEyeSurfacePass(T,scene,depth,eye,pass.bindRimMaterial);
  const volume={planes:[new T.Plane()],floorShadows:[[new T.Plane()]]};
  const clip=createAvatarClipPass(T,renderer,scene,volume);
  const draw=()=>surface(true,()=>clip(camera,()=>pass.draw(scene,camera,true,null,field)),camera);
  try{
    draw();camera.position.x=1;camera.updateMatrixWorld();draw();
    assert.equal(paired,2);
    assert.equal(programs.size,1);
    assert.ok(draws.includes(1<<NEAR_RIM_LAYER));
    assert.ok(draws.includes(1<<NEAR_FIELD_LAYER));
    assert.equal(mesh.layers.mask,1<<NEAR_FIELD_LAYER);
    assert.equal(current,null);
    const budget=centerBufferSize(3840,2160);
    assert.equal(targets.size,2);
    for(const t of targets){assert.ok(t.width<=2*budget.width);assert.ok(t.height<=2*budget.height);}
    // A single foreground slab can span the viewport after the Center has
    // shrunk to a few hundred pixels. The target covers that physical disk.
    mesh.scale.setScalar(100);
    camera.far=40000;camera.updateProjectionMatrix();
    for(const metres of [201,202]){
      targets.clear();partition=null;
      camera.position.set(1,0,eye.z+metres*PLATE_UNITS_PER_METRE);
      camera.lookAt(eye);camera.updateMatrixWorld();draw();
      assert.ok(partition);
      const crop=partition.centerRegion.value;
      assert.ok(crop.z<768 && crop.w<720);
      for(const t of targets){
        assert.ok(crop.z/t.width<1.27 && crop.w/t.height<1.27);
      }
    }
    targets.clear();draws.length=0;
    camera.position.z=30000;camera.updateMatrixWorld();
    draw();
    assert.equal(targets.size,0);
    assert.equal(mesh.layers.mask,1<<NEAR_FIELD_LAYER);
  }finally{depth.dispose();pass.dispose();mesh.geometry.dispose();mesh.material.dispose();}
});

function spriteFixture(t,slots=256){
  const camera=new T.PerspectiveCamera(),scene=new T.Scene(),texture=new T.Texture(),materials=new Set();
  const volume={planes:[new T.Plane()],floorShadows:[[new T.Plane()]]};
  const renderer={properties:new WeakMap(),capabilities:{isWebGL2:true,maxFragmentUniforms:slots}};
  const clip=createAvatarClipPass(T,renderer,scene,volume);
  function add(alphaTest,extra={}){
    const material=new T.SpriteMaterial({map:texture,alphaTest,...extra});
    materials.add(material);scene.add(new T.Sprite(material));
    return material;
  }
  function compile(material){
    const shader={...T.ShaderLib.sprite,uniforms:{}};
    material.onBeforeCompile(shader,renderer);
    renderer.properties.set(material,shader);
    return shader;
  }
  t.after(()=>{texture.dispose();for(const m of materials)m.dispose();});
  return {add,compile,texture,scene,draw:paint=>clip(camera,paint)};
}

test('sprite masks share the same clipped program without changing authored thresholds, depth or blending',t=>{
  const {add,compile,draw}=spriteFixture(t);
  const casts=[add(.25,{transparent:false}),add(.03,{depthWrite:false}),add(0,{depthWrite:false})];
  const state=()=>casts.map(m=>[m.alphaTest,m.transparent,m.depthWrite,m.blending,m.clipIntersection,m.clippingPlanes]);
  const authored=state();
  let shaders;
  draw(()=>{
    shaders=casts.map(compile);
    assert.equal(new Set(casts.map(m=>m.customProgramCacheKey())).size,1);
    assert.equal(new Set(shaders.map(s=>s.fragmentShader)).size,1);
    assert.deepEqual(shaders.map(s=>s.uniforms.avatarSpriteCutoff.value),[.25,.03,0]);
    for(const m of casts){assert.equal(m.alphaTest,0);assert.equal(m.clippingPlanes.length,32);}
    const text=shaders[0].fragmentShader;
    assert.match(text,/#include <alphatest_fragment>\s*#ifndef ALPHATEST\s*if\(avatarSpriteCutoff>0\.0 && diffuseColor.a<avatarSpriteCutoff\)discard;\s*#endif/);
    assert.ok(text.indexOf('#include <alphamap_fragment>')<text.indexOf('diffuseColor.a<avatarSpriteCutoff'));
  });
  assert.deepEqual(state(),authored);
  const versions=casts.map(m=>m.version),flags=shaders.map(s=>s.uniforms.avatarSpriteCutoff);
  for(let i=0;i<24;i++){
    const values=i%2?[.03,.25,0]:[0,.03,.25];
    casts.forEach((m,j)=>m.alphaTest=values[j]);
    draw(()=>assert.deepEqual(flags.map(flag=>flag.value),values));
    assert.deepEqual(casts.map(m=>m.alphaTest),values);
    assert.deepEqual(casts.map(m=>m.version),versions);
  }
  const last=state();
  assert.throws(()=>draw(()=>{throw Error('interrupted');}),/interrupted/);
  assert.deepEqual(state(),last);
});

test('a scripted sprite keeps the original material even when a stock sprite bound the same material first',t=>{
  const {add,compile,draw,scene,texture}=spriteFixture(t);
  const shared=add(.25),custom=add(.03),masked=add(.25,{alphaMap:texture});
  custom.onBeforeCompile=s=>{s.uniforms.custom={value:1};};
  const other=new T.Sprite(shared);other.onBeforeRender=()=>{};scene.add(other);
  for(let i=0;i<3;i++)draw(()=>{
    assert.deepEqual([shared.alphaTest,custom.alphaTest,masked.alphaTest],[.25,.03,.25]);
    for(const material of [shared,custom,masked])assert.equal(compile(material).uniforms.avatarSpriteCutoff,undefined);
    assert.equal(compile(custom).uniforms.custom.value,1);
  });
  const limited=spriteFixture(t,232),full=limited.add(.25);
  limited.draw(()=>{
    assert.equal(full.alphaTest,.25);
    assert.equal(limited.compile(full).uniforms.avatarSpriteCutoff,undefined);
  });
});

test('a one-cell near peer retains body coverage independently of grid phase',()=>{
  const was=centerRasterMode();setCenterRaster('blob',false);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,16/9,1,5000);
  const body=new T.SpriteMaterial({depthWrite:true}),micro=new T.SpriteMaterial({transparent:true,depthWrite:true});
  body.userData.centerPeerMaterial=()=>micro;
  const peer=new T.Sprite(body);peer.scale.set(6,6,1);peer.layers.set(NEAR_FIELD_LAYER);scene.add(peer);
  camera.position.z=18.9*29;camera.updateMatrixWorld();
  const renderer={domElement:{clientWidth:1280,clientHeight:720},getRenderTarget:()=>null,
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getDrawingBufferSize:v=>v.set(1280,720),
    render(world,lens){assert.equal(world,scene);assert.ok(lens.layers.test(peer.layers));
      assert.equal(peer.material,micro);assert.ok(peer.material.depthTest && peer.material.depthWrite);}};
  const pass=createNearFieldPass(T,renderer);
  try{
    for(const offset of [0,.1,.25,.5,.75,1]){
      peer.position.set(-46+offset*30,15+offset*30,14);
      pass.draw(scene,camera,true,null,{primary:new T.Vector3(),radius:464});
      assert.equal(peer.material,body);assert.equal(peer.layers.mask,1<<NEAR_FIELD_LAYER);
    }
  }finally{setCenterRaster(was,false);pass.dispose();body.dispose();micro.dispose();}
});

test('a texel matching the Center rim continues to shrink across both outer fields on one raster',()=>{
  const width=1920,height=1080,center=12,outer=21.75;
  const camera=new T.PerspectiveCamera(60,width/height,.01,1000);
  const initial=worldRasterMode(),fresh=worldPixelRatio(width,height,1,8192);
  assert.equal(fresh,1);
  setWorldRaster('standard',false);
  const standard=worldPixelRatio(width,height,1,8192);
  setWorldRaster(initial,false);
  assert.equal(standard,2/3);
  for(const ratio of [fresh,standard])for(const retreat of [0,6,40]){
    camera.position.z=retreat;camera.updateMatrixWorld();
    const texel=2*(retreat+center)/(height*ratio*camera.projectionMatrix.elements[5]);
    for(const metres of [center,center+.001,18,outer-.001,outer,outer+.001,90]){
      const left=new T.Vector3(0,0,-metres).project(camera);
      const right=new T.Vector3(texel,0,-metres).project(camera);
      const pixels=(right.x-left.x)*width*ratio/2;
      assert.ok(Math.abs(pixels-(retreat+center)/(retreat+metres))<1e-10);
    }
  }
});

test('a full far cache retains every occupied direction and depth for both observers',()=>{
  const groups=Array.from({length:2},(_,observer)=>new Map(Array.from({length:20},(_,level)=>
    [level,{min:level,max:level+.5,items:Array.from({length:6},(_,face)=>[observer+'/'+face+'/'+level])}])));
  const fitted=fitFarBands(groups);
  const count=fitted.reduce((n,bands)=>n+[...bands.values()].reduce((m,b)=>m+b.items.filter(face=>face.length).length,0),0);
  assert.ok(count<=FAR_FACE_CAPACITY);
  for(const [observer,bands] of fitted.entries())for(let face=0;face<6;face++){
    assert.deepEqual([...bands.values()].flatMap(b=>b.items[face]),Array.from({length:20},(_,level)=>observer+'/'+face+'/'+level));
  }
});

test('visible scenery stays in the frame while crossing into an uncaptured far slice',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  const mesh=new T.Mesh(new T.BoxGeometry(2,2,2),new T.MeshBasicMaterial());
  mesh.position.set(0,PLATE_UNITS_PER_METRE,22*PLATE_UNITS_PER_METRE);
  stage.add(mesh);scene.add(stage);
  const camera=new T.PerspectiveCamera(60,1,1,4000);
  camera.position.y=PLATE_UNITS_PER_METRE;camera.lookAt(mesh.position);camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1};
  try{
    fields.indexStage('handoff',new Set([mesh]));
    fields.setRadii(16,29);
    fields.update(actor,0,camera);
    assert.equal(mesh.layers.mask,1);
    actor.z=-10*PLATE_UNITS_PER_METRE;
    fields.update(actor,1,camera);
    assert.equal(fields.inspect().far,1);
    fields.drawVisible(()=>assert.equal(mesh.layers.mask,1));
    assert.equal(mesh.layers.mask,1<<1);
  }finally{fields.dispose();mesh.geometry.dispose();mesh.material.dispose();}
});

test('far captures resolve the actual hardware-limited raster at the same density as the Donut',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,16/9,1,12000);
  const mark=new T.Mesh(new T.BoxGeometry(20,20,20),new T.MeshBasicMaterial());
  mark.position.set(0,0,-8000);stage.add(mark);scene.add(stage);camera.updateMatrixWorld();
  const targets=[];
  const renderer={domElement:{clientWidth:1280,clientHeight:720,width:320,height:180,addEventListener(){},removeEventListener(){}},
    capabilities:{maxTextureSize:512},xr:{enabled:false},getRenderTarget:()=>null,
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,getClearAlpha:()=>1,getClearColor(){},
    setClearColor(){},setRenderTarget(target){if(target)targets.push(target);},render(){}};
  const fields=createPlateFields(T,renderer,scene,stage,[]);
  try{
    fields.indexStage();fields.setFarResolution(512);
    fields.update({x:0,y:16,z:0,lookX:0,lookZ:-1,facing:1},0,camera);
    const required=180*camera.projectionMatrix.elements[5];
    assert.equal(fields.inspect().cache.captures,1);
    assert.ok(required<=targets[0].width && targets[0].width-required<32);
    assert.equal(mark.layers.mask,1<<1);
  }finally{fields.dispose();mark.geometry.dispose();mark.material.dispose();}
});

test('the expanded chart stays readable beside its coarse physical desk in the same near field',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,1,1,5000);
  const geometry=new T.BoxGeometry(10,10,2),material=new T.MeshBasicMaterial();
  const desk=new T.Mesh(geometry,material),chart=new T.Mesh(geometry,material);
  chart.userData.newsroomDetail=true;
  desk.position.set(0,10,100);chart.position.set(0,25,100);
  scene.add(stage);stage.add(desk,chart);
  const actor={x:0,y:0,z:0,lookX:0,lookZ:1,facing:1};
  camera.position.y=16;camera.lookAt(chart.position);camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:1024}},scene,stage,[]);
  try{
    fields.indexStage();fields.update(actor,0,camera);
    assert.equal(fields.inspect().near,2);
    assert.equal(desk.layers.mask,1<<NEAR_FIELD_LAYER);
    assert.equal(chart.layers.mask,1);
    assert.equal(fields.mapSnapshot().solids.length,2);
  }finally{fields.dispose();geometry.dispose();material.dispose();}
});

test('a far solid retains its detail and projects from the inspection lens on every frame',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,1,1,5000);
  scene.add(stage);
  const base=new T.BoxGeometry(10,10,10),detail=new T.BoxGeometry(10,10,10,2,2,2);
  const mesh=new T.Mesh(base,new T.MeshBasicMaterial());
  mesh.workshopLod={base,detail};mesh.position.set(0,16,1200);stage.add(mesh);
  const volume=createVisionVolume(T),actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:1024}},scene,stage,[]);
  try{
    fields.indexStage();
    for(const [height,offset] of [[0,0],[26,-250],[52,230],[26,80],[0,0]]){
      actor.y=-height;volume.update(actor,{});
      camera.position.set(offset,height+16,0);camera.lookAt(mesh.position);camera.updateMatrixWorld(true);
      fields.update(actor,0,camera,null,10000,volume);
      assert.equal(fields.inspect().far,1);
      fields.drawVisible(()=>{assert.equal(mesh.visible,true);assert.equal(mesh.layers.mask,1);});
      assert.equal(mesh.geometry,detail);
      assert.equal(fields.inspect().cache.captures,0);
    }
  }finally{fields.dispose();base.dispose();detail.dispose();mesh.material.dispose();}
});

test('the clipped world only reads archive bytes for roots eligible for a color panorama',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  scene.add(stage);
  function watched(object){
    const data=new T.Float32BufferAttribute([0],1),array=data.array;
    let reads=0;
    Object.defineProperty(data,'array',{get(){reads++;return array;}});
    object.geometry.setAttribute('archiveProbe',data);
    stage.add(object);return ()=>reads;
  }
  const solidReads=watched(new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial()));
  const ownedLine=new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry()),new T.LineBasicMaterial());
  ownedLine.userData.plateId='lower-deck';
  const ownedReads=watched(ownedLine);
  const freeReads=watched(new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry()),new T.LineBasicMaterial()));
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[],undefined,undefined,{});
  try{
    fields.indexStage('court',new Set(stage.children));
    assert.deepEqual([solidReads(),ownedReads()],[0,0]);
    assert.ok(freeReads()>0);
  }finally{fields.dispose();}
});

test('a cached outer image must resolve the display and clear the avatar and terrain cuts',()=>{
  assert.ok(farImageFits(500,1000,1,1024));
  assert.ok(!farImageFits(500,1000,3,1024));
  assert.ok(!farImageFits(500,1000,0,256));
  const box=new T.Box3(new T.Vector3(-3,1,-1),new T.Vector3(3,5,1));
  const clip=new T.Plane(new T.Vector3(0,1,0),0);
  const floor=new T.Plane(new T.Vector3(0,-1,0),0);
  const volume={planes:[clip],floorShadows:[[floor]]};
  assert.ok(farBoundsInsideField(box,volume));
  box.min.y=-1;
  assert.ok(!farBoundsInsideField(box,volume));
  volume.planes=[];
  assert.ok(!farBoundsInsideField(box,volume));
});

test('one transformed scenery group can occupy the Center, Donut and Outer sphere at once',()=>{
  const scene=new T.Scene(),stage=new T.Group(),landmark=new T.Group();
  scene.add(stage);stage.add(landmark);
  landmark.position.set(0,PLATE_UNITS_PER_METRE,30);
  landmark.rotation.y=-Math.PI/2;
  landmark.scale.setScalar(2);
  const box=new T.BoxGeometry(1,1,1),paint=new T.MeshBasicMaterial();
  const parts=[4,22,40].map(metres=>{
    const mesh=new T.Mesh(box,paint);
    mesh.position.x=(metres*PLATE_UNITS_PER_METRE-30)/2;
    landmark.add(mesh);
    return mesh;
  });
  const camera=new T.PerspectiveCamera(60,1,1,3000);
  camera.position.y=PLATE_UNITS_PER_METRE;
  camera.lookAt(0,camera.position.y,300);
  camera.updateMatrixWorld(true);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  try {
    fields.indexStage('compound',new Set([landmark]));
    fields.setRadii(16,29);
    fields.update(actor,0,camera);
    assert.deepEqual(parts.map(mesh=>mesh.layers.mask),[1<<NEAR_FIELD_LAYER,1,1<<1]);
    assert.deepEqual(fields.mapSnapshot().solids.map(s=>Math.round(s.z)),[4,22,40]);
    landmark.visible=false;
    fields.update(actor,0,camera);
    assert.deepEqual(fields.mapSnapshot().solids,[]);
    landmark.visible=true;
    actor.z=18*PLATE_UNITS_PER_METRE;
    fields.update(actor,0,camera);
    assert.deepEqual(parts.map(mesh=>mesh.layers.mask),[1<<NEAR_FIELD_LAYER,1<<NEAR_FIELD_LAYER,1]);
    assert.ok(parts.every(mesh=>mesh.parent===landmark));
  } finally {fields.dispose();box.dispose();paint.dispose();}
});

test('full-sphere comparison exposes source city and workshop meshes while retaining the frozen optical projection',()=>{
  const scene=new T.Scene(),stage=new T.Group(),city=new T.Group();
  scene.add(stage);stage.add(city);city.userData.citySource='test-district';
  const base=new T.BoxGeometry(10,10,10),replacement=new T.BoxGeometry(9,10,10);
  const paint=new T.MeshStandardMaterial();
  for(let i=0;i<8;i++){
    const building=new T.Mesh(base,paint);building.position.set(i*20,16,2500);city.add(building);
  }
  const workshop=new T.Mesh(base,paint);workshop.position.set(40,16,2500);
  workshop.workshopLod={key:'test',base,detail:replacement,defaultMetres:1};stage.add(workshop);
  const camera=new T.PerspectiveCamera(55,16/9,1,1000),actor={x:0,y:0,z:0,facing:1,lookX:0,lookZ:1};
  camera.position.set(20,16,0);camera.lookAt(workshop.position);camera.updateMatrixWorld();
  const field=createPlateFields(T,{capabilities:{maxTextureSize:1024}},scene,stage,[]);
  try{
    field.indexStage(null,new Set([city,workshop]));field.setRadii(2,200);
    const update=reference=>field.update(actor,0,camera,null,3000,null,reference,true);
    const projection=camera.projectionMatrix.clone();
    update(false);assert.equal(workshop.geometry,replacement);
    assert.ok(field.inspect().proxies.cityParcels>0);
    update(true);assert.equal(workshop.geometry,base);assert.equal(field.inspect().proxies.cityParcels,0);
    assert.ok(city.children.every(child=>child.visible));
    assert.ok(camera.projectionMatrix.equals(projection));
    update(false);assert.equal(workshop.geometry,replacement);
    assert.ok(field.inspect().proxies.cityParcels>0);
    assert.ok(camera.projectionMatrix.equals(projection));
  }finally{field.dispose();base.dispose();replacement.dispose();paint.dispose();}
});
