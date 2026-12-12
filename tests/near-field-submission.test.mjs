import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createNearFieldPass,NEAR_FIELD_LAYER,NEAR_RIM_LAYER} from '../plate/near-field-pass.js';
import {setCenterRaster,centerRasterMode} from '../plate/plate-display.js';
import {addTerrainPreviews} from '../plate/terrain-preview.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

// Record submissions at the pass boundary, including geometry groups. All
// source meshes fit inside both projections so this fixture isolates ordering.
function trace(surfaces,configure=()=>{},projection=false,webgl2=false){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(46,16/9,.1,5000);
  const background=new T.Color(0x223366);scene.background=background;
  const region={primary:new T.Vector3(),radius:400},records=[],clears=[];
  const ids=new Map([[null,'display']]);
  for(const [name,z,near,materials,wide=false] of surfaces){
    const geometry=new T.PlaneGeometry(wide?1000:5,5);
    const make=([opacity,depthWrite])=>new T.MeshBasicMaterial({transparent:opacity<1,opacity,depthWrite});
    const material=materials.length===1?make(materials[0]):materials.map(make);
    if(Array.isArray(material)){
      geometry.addGroup(0,3,0);geometry.addGroup(3,3,1);
    }
    const mesh=new T.Mesh(geometry,material);
    mesh.position.z=-z;mesh.name=name;
    if(near)mesh.layers.set(NEAR_FIELD_LAYER);
    scene.add(mesh);
  }
  let target=null;
  const renderer={domElement:{clientWidth:1280,clientHeight:720},autoClear:true,capabilities:{isWebGL2:webgl2},
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},
    clear(color,depth){clears.push([ids.get(target),color,depth]);},
    getDrawingBufferSize:v=>v.set(1280,720),
    setRenderTarget(t){target=t;if(!ids.has(t))ids.set(t,ids.size===1?'center':'alpha');},
    render(world,lens){
      if(world!==scene){records.push('display composite');return;}
      if(renderer.autoClear)assert.equal(world.background,background);
      for(const m of world.children)if(m.layers.test(lens.layers)){
        const materials=Array.isArray(m.material)?m.geometry.groups.map(g=>m.material[g.materialIndex]):[m.material];
        for(const mat of materials)if(mat.visible)records.push([ids.get(target),m.name,
          mat.colorWrite?'color':'depth',lens.layers.mask===1<<NEAR_RIM_LAYER?'rim':''].filter(Boolean).join(' '));
      }
    }};
  const pass=createNearFieldPass(T,renderer),mode=centerRasterMode();
  setCenterRaster('standard',false);
  try{
    configure(scene,camera,renderer);
    pass.draw(scene,camera,true,undefined,region,camera,projection);
    assert.equal(scene.background,background);assert.equal(target,null);
    assert.equal(renderer.autoClear,true);assert.equal(camera.layers.mask,1);
    for(const [i,mesh] of scene.children.entries()){
      assert.equal(mesh.layers.mask,surfaces[i][2]?1<<NEAR_FIELD_LAYER:1);
      for(const mat of [mesh.material].flat())assert.equal(mat.colorWrite,true);
    }
    const attachments=[];
    pass.allocations({target(key,t,depth,color=4){
      if(t)attachments.push([ids.get(t),t.texture.format,t.depthTexture.format,depth,color]);
    },geometry(){}});
    return {records,clears,attachments};
  }finally{
    pass.dispose();setCenterRaster(mode,false);
    for(const mesh of scene.children){mesh.geometry.dispose();for(const mat of [mesh.material].flat())mat.dispose();}
  }
}

const solid=[[1,true]],glass=[[.5,false]],cutout=[[.7,true]];
test('only the color-masked WebGL2 glass depth replay uses a single-channel attachment',()=>{
  const scene=[['deck',80,true,solid],['pane',40,true,glass]];
  const direct=trace(scene),modern=trace(scene,undefined,false,true);
  assert.deepEqual(modern.records,direct.records);
  assert.deepEqual(modern.clears,direct.clears);
  assert.ok(modern.records.includes('alpha pane depth'));
  assert.deepEqual(modern.attachments,[
    ['center',T.RGBAFormat,T.DepthFormat,4,4],['alpha',T.RedFormat,T.DepthFormat,4,1]
  ]);
  assert.deepEqual(direct.attachments,[
    ['center',T.RGBAFormat,T.DepthFormat,4,4],['alpha',T.RGBAFormat,T.DepthFormat,4,4]
  ]);
});

test('projected opaque apertures replace the destination, while glass keeps blending in the original passes',()=>{
  const objects=[['slab',80,true,solid],['pane',40,true,glass]],composites=[];
  const baseline=trace(objects);
  const projected=trace(objects,(scene,camera,renderer)=>{
    const render=renderer.render;
    renderer.render=function(world,lens){
      if(world!==scene){
        const m=world.children[0].material;
        composites.push([m.uniforms.opaqueProjection.value,m.blending,m.depthWrite]);
        assert.match(m.fragmentShader,/if\(!opaqueProjection \|\| depth>=1\.\)discard;/);
      }
      render.call(this,world,lens);
    };
  },true);
  assert.deepEqual(projected,baseline);
  assert.deepEqual(composites,[[true,T.NoBlending,true],[false,T.NormalBlending,false]]);
});

test('multipass glass uses one set of world transforms and releases it after each paint',()=>{
  let world,updates=0,draws=0;
  trace([['ground',80,false,solid],['pane',40,true,glass]],(scene,camera,renderer)=>{
    world=scene;
    const update=scene.updateMatrixWorld.bind(scene),render=renderer.render.bind(renderer);
    scene.updateMatrixWorld=(...args)=>{updates++;update(...args);};
    scene.children[1].position.x=2;
    renderer.render=(target,lens)=>{
      if(target===scene){
        draws++;
        if(scene.autoUpdate)scene.updateMatrixWorld();
        assert.equal(scene.children[1].matrixWorld.elements[12],2);
      }
      render(target,lens);
    };
  });
  assert.ok(draws>1);
  assert.equal(updates,1);
  assert.equal(world.autoUpdate,true);
});

test('Center depth reads preserve the same precision in the sampler argument and the composite',()=>{
  let composite;
  trace([['floor',160,false,solid],['pillar',100,true,solid]],(scene,camera,renderer)=>{
    const render=renderer.render.bind(renderer);
    renderer.render=(s,c)=>{
      if(s!==scene)composite=s.children[0].material.fragmentShader;
      render(s,c);
    };
  });
  assert.match(composite,/centerPixelSpan\(highp sampler2D depths/);
  assert.match(composite,/uniform highp sampler2D depthMap;/);
});

test('native glass after the last Center run never replays opaque or transparent depth',()=>{
  assert.deepEqual(trace([['floor',160,false,solid],['pillar',100,true,solid],['glass',30,false,cutout]]).records,
    ['display floor color','center pillar color','display composite','display glass color']);
});

test('only native writers ahead of later Center glass reach its depth buffer; the crop still clears and the rim shares its depth',()=>{
  const {records,clears}=trace([['sky',220,false,[[1,false]]],['floor',80,false,solid],['rear-cutout',160,false,cutout],
    ['rear-glass',140,false,glass],['center-glass',100,true,glass,true],['front-cutout',30,false,cutout]]);
  assert.deepEqual(records,[
    'display sky color','display floor color','center floor depth',
    'display rear-cutout color','display rear-glass color',
    'center center-glass color','alpha center-glass depth','display center-glass color rim','display composite','display front-cutout color'
  ]);
  assert.deepEqual(clears,[['center',true,true],['center',true,false],['alpha',false,true]]);
});

test('back-facing glass skips only its color, depth and rim draws while preserving the capture schedule',()=>{
  for(const [z,near,count] of [[50,true,2],[250,true,3],[250,false,1]]){
    const items=[['floor',200,true,solid],['pane',z,near,glass],['window',40,true,glass]];
    const draw=enabled=>trace(items,world=>{
      const [,pane,window]=world.children;
      pane.rotation.y=Math.PI;
      pane.material=window.material;
      if(enabled)pane.glassLod=[pane.material];
    });
    const baseline=draw(false),actual=draw(true);
    const kept=baseline.records.filter(record=>!record.includes(' pane '));
    assert.equal(baseline.records.length-kept.length,count);
    assert.deepEqual(actual,{...baseline,records:kept});
  }
});

test('pane culling preserves front faces, uncertain projections, material hooks and animated geometry',()=>{
  const items=[['floor',200,true,solid],['pane',100,true,glass]];
  const cases=[
    pane=>{pane.rotation.y=0;},
    pane=>{pane.rotation.y=Math.PI/2+1e-7;},
    pane=>{pane.geometry.setIndex([0,2,1,2,1,3]);},
    pane=>{pane.position.x=75;},
    pane=>{pane.scale.x=-1;},
    pane=>{pane.material.side=T.DoubleSide;},
    pane=>{pane.material.side=T.BackSide;},
    pane=>{pane.material.wireframe=true;},
    pane=>{pane.material.precision='mediump';},
    pane=>{pane.geometry.index.setUsage(T.DynamicDrawUsage);},
    pane=>{pane.material.alphaTest=.25;},
    pane=>{pane.material.depthWrite=true;},
    pane=>{pane.material.onBeforeCompile=()=>{};},
    pane=>{pane.onBeforeRender=()=>{};},
    pane=>{pane.onAfterRender=()=>{};},
    pane=>{pane.morphTargetInfluences=[.4];},
    pane=>{pane.geometry.attributes.position.setUsage(T.DynamicDrawUsage);},
    pane=>{pane.geometry.setDrawRange(1,3);},
    (_,world)=>{world.overrideMaterial=world.children[0].material;},
    (_,world,camera,renderer)=>{renderer.shadowMap={enabled:true};},
    (_,world,camera,renderer)=>{renderer.xr={isPresenting:true};}
  ];
  for(const configure of cases){
    const draw=enabled=>trace(items,(world,camera,renderer)=>{
      const pane=world.children[1];
      pane.rotation.y=Math.PI;
      if(enabled)pane.glassLod=[pane.material];
      configure(pane,world,camera,renderer);
    });
    const baseline=draw(false);
    assert.ok(baseline.records.includes('center pane color'));
    assert.deepEqual(draw(true),baseline,String(configure));
  }
});

test('only the duplicate opaque depth draw behind all Center glass is removed',()=>{
  const scene=[['front',60,false,solid],['equal',100,false,solid],['far',240,false,solid],
    ['crossing',240,false,solid,true],['pane',100,true,glass]];
  const {records}=trace(scene,(world)=>{
    const [front,equal,far,crossing,pane]=world.children;
    equal.material=far.material=front.material;
    crossing.rotation.y=Math.PI/3;
    pane.material.polygonOffset=true;pane.material.polygonOffsetFactor=-1;
  });
  assert.ok(records.includes('center front depth'));
  assert.ok(records.includes('center equal depth'));
  assert.ok(records.includes('center crossing depth'));
  assert.ok(records.includes('display far color'));
  assert.ok(!records.includes('center far depth'));
});

test('transparent replay follows moving occluder bounds while keeping the display draw and sort position',()=>{
  const panels=[['board',165,false,cutout,true],['window',100,true,glass]];
  function render(z,tilt,configure=()=>{}){
    return trace(panels,(world)=>{
      const [board,pane]=world.children;
      // A fixed authored order keeps the board ahead of the window in all poses.
      board.renderOrder=-1;board.position.z=-z;board.rotation.y=tilt;
      configure(board,pane);
    }).records;
  }
  for(const [z,tilt,needsDepth] of [[165,0,false],[100,0,true],[75,0,true],[165,.25,true],[165,0,false]]){
    const records=render(z,tilt);
    assert.equal(records.includes('center board depth'),needsDepth);
    assert.ok(records.indexOf('display board color')<records.indexOf('center window color'));
  }
  assert.ok(render(165,0,board=>{board.material.onBeforeCompile=()=>{};}).includes('center board depth'));
  assert.ok(render(165,0,(_,pane)=>{pane.material.depthFunc=T.GreaterDepth;}).includes('center board depth'));
});

test('unknown projection, animation and depth semantics keep the original replay',()=>{
  const surfaces=[['far',240,false,solid],['pane',100,true,glass]];
  const settings=[
    ([far])=>{far.material.onBeforeCompile=()=>{};},
    ([far])=>{far.customDepthMaterial=far.material;},
    ([,pane])=>{pane.material.isShaderMaterial=true;},
    ([,pane])=>{pane.onBeforeRender=()=>{};},
    ([,pane])=>{pane.geometry.attributes.position.setUsage(T.DynamicDrawUsage);},
    ([,pane])=>{pane.morphTargetInfluences=[.25];},
    ([far])=>{far.material.polygonOffset=true;far.material.polygonOffsetUnits=-1;},
    ([,pane])=>{pane.material.polygonOffset=true;pane.material.polygonOffsetUnits=1;},
    ([,pane])=>{pane.material.depthFunc=T.GreaterDepth;},
    (_,camera)=>{camera.projectionMatrix.elements[2]=.05;},
    (_,camera,renderer)=>{renderer.capabilities={logarithmicDepthBuffer:true};}
  ];
  for(const configure of settings){
    const {records}=trace(surfaces,(world,camera,renderer)=>configure(world.children,camera,renderer));
    assert.ok(records.includes('center far depth'));
  }
});

test('a streaming preview behind Center glass only replays depth if its draw-range callbacks were replaced',()=>{
  for(const replacement of [null,'onBeforeRender','onAfterRender']){
    const {records}=trace([['deck',240,false,solid],['pane',100,true,glass]],world=>{
      const group=new T.Group();
      addTerrainPreviews(T,group,g=>g,[{kind:'deck',plates:[{minX:-4,maxX:4,minZ:-244,maxZ:-236,
        floor:0,thickness:2,color:0xdddddd,region:'course-test'}]}]);
      const mesh=group.children[0],old=world.children[0];
      mesh.name=old.name;old.geometry.dispose();old.material.dispose();
      world.remove(old);world.add(mesh);
      world.children.reverse();
      if(replacement)mesh[replacement]=()=>{};
    });
    assert.ok(records.includes('display deck color'));
    assert.equal(records.includes('center deck depth'),Boolean(replacement));
  }
});

test('materials drawn as geometry groups keep their passes even when single-material lists lack a writer',()=>{
  const scene=[['grouped',180,false,[[1,true],[.5,false]]],['center',100,true,glass],['tail',30,false,cutout]];
  const {records}=trace(scene);
  assert.ok(records.includes('display composite'));
  assert.ok(records.includes('center tail depth'));
  assert.ok(records.filter(r=>r==='display grouped color').length>=2);
});

test('sparse glass passes preserve the ordered full-stage layer trace, lights and compound roots',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,16/9,.1,5000);
  scene.add(stage);
  const shape=new T.PlaneGeometry(1000,5),solid=new T.MeshBasicMaterial();
  const glass=new T.MeshBasicMaterial({transparent:true,depthWrite:false,opacity:.5});
  const add=(parent,material,z)=>{
    const item=new T.Mesh(shape,material);parent.add(item);
    item.position.z=-z;item.layers.set(NEAR_FIELD_LAYER);
    return item;
  };
  for(let i=0;i<100;i++)add(stage,solid,200+i);
  const compound=new T.Group(),nested=new T.Group();
  stage.add(compound);compound.add(nested);compound.renderOrder=2;
  const pane=add(nested,glass,72);
  const light=new T.DirectionalLight();
  light.layers.enable(NEAR_FIELD_LAYER);light.layers.enable(NEAR_RIM_LAYER);stage.add(light);
  add(stage,glass,80);add(stage,glass,90);add(nested,glass,100);
  const outside=add(stage,glass,110);outside.position.x=5000;
  add(stage,glass,60).visible=false;
  add(stage,glass,65).layers.set(0);
  const detached=add(scene,glass,95);
  const roots=stage.children,original=roots.slice(),masks=[];
  scene.traverse(o=>masks.push(o.layers.mask));
  let target=null,observed,visits,fail;
  const renderer={domElement:{clientWidth:1280,clientHeight:720},autoClear:true,
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},clear(){},
    getDrawingBufferSize:v=>v.set(1280,720),setRenderTarget:t=>{target=t;},
    render(world,lens){
      if(world!==scene){observed.push('composite');return;}
      const row=[Boolean(target),lens.layers.mask];
      world.traverseVisible(o=>{
        visits++;
        if((o.material || o.isLight) && o.layers.test(lens.layers))row.push([o.id,o.material?.colorWrite,o.material?.depthWrite]);
      });
      if(fail && stage.children!==roots && !glass.colorWrite)throw Error('interrupted alpha pass');
      observed.push(row);
    }};
  const baseline=createNearFieldPass(T,renderer),sparse=createNearFieldPass(T,renderer,undefined,stage);
  function draw(pass){
    observed=[];visits=0;
    pass.draw(scene,camera,true,null,{primary:new T.Vector3(),radius:400});
    return {observed,visits};
  }
  function restored(){
    assert.equal(stage.children,roots);assert.deepEqual(roots,original);
    assert.equal(target,null);assert.equal(glass.colorWrite,true);assert.equal(glass.depthWrite,false);
    const current=[];scene.traverse(o=>current.push(o.layers.mask));assert.deepEqual(current,masks);
  }
  const mode=centerRasterMode();setCenterRaster('standard',false);
  try{
    const full=draw(baseline),reduced=draw(sparse);
    assert.deepEqual(reduced.observed,full.observed);
    assert.ok(reduced.visits<full.visits*.6);restored();
    fail=true;assert.throws(()=>draw(sparse),/interrupted alpha/);restored();fail=false;
    pane.visible=false;outside.position.x=0;detached.visible=false;
    assert.deepEqual(draw(sparse).observed,draw(baseline).observed);restored();
    renderer.shadowMap={enabled:true};assert.deepEqual(draw(sparse),draw(baseline));
  }finally{
    baseline.dispose();sparse.dispose();shape.dispose();solid.dispose();glass.dispose();setCenterRaster(mode,false);
  }
});
