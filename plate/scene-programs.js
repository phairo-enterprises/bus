import {snapshotMaterial} from './plate-snapshots.js';
import {createPlateOccupants} from './plate-occupants.js';
import {installTerrainOrigins} from './terrain-mark-batch.js';

// The r128 cache includes the color attribute, light counts, clipping and
// material hooks. Describe the existing combinations without drawing a frame,
// loading a map, allocating an image or reserving a place in a race.
function compatible(T,renderer,volume){
  const caps=renderer.capabilities,shadows=volume.environment.floorShadows;
  return T.REVISION==='128' && caps.isWebGL2 && caps.maxFragmentUniforms>=233 &&
    shadows.length<=4 && shadows.every(group=>group.length<=8);
}

function describe(T,scene,kind,{sky,stars,outline,depth,precision}={}){
  const samples=new T.Scene(),empty=new T.BufferGeometry(),map=new T.Texture();
  const shapes=kind==='opening'?new T.Group():kind==='card'?null:samples;
  const materials=[];
  function add(object,ground=false,parent=shapes){
    materials.push(object.material);
    object.geometry=empty;
    if(ground)object.userData.staticGround=object.userData.surveySurface=true;
    object.frustumCulled=false;
    parent.add(object);
    return object.material;
  }
  function dispose(){
    for(const material of materials)material.dispose();
    empty.dispose();map.dispose();samples.clear();
  }
  try{
    samples.fog=scene.fog;samples.environment=scene.environment;
    for(const child of scene.children)if(child.isLight)samples.add(child.clone());
    empty.setAttribute('position',new T.Float32BufferAttribute([],3));
    empty.setAttribute('color',new T.Float32BufferAttribute([],3));
    if(kind==='card')add(new T.Mesh(empty,snapshotMaterial(T,depth,precision,false,{})),false,samples);
    if(kind==='capture'){
      // A distant plate captures boards and district models without the
      // display clip. The later card draws through the regular clip.
      add(new T.Mesh(empty,new T.MeshBasicMaterial({side:T.DoubleSide})),true);
      add(new T.Mesh(empty,new T.MeshBasicMaterial({vertexColors:true})),true);
      add(new T.Mesh(empty,new T.MeshBasicMaterial()));
    }
    if(kind==='opening'){
      // Only the ground and playing pieces use the eye-surface hook.
      samples.add(shapes);
      add(new T.Mesh(empty,new T.MeshStandardMaterial({vertexColors:true,flatShading:true})),true);
      const board=add(new T.Mesh(empty,new T.MeshBasicMaterial({side:T.DoubleSide})),true);
      installTerrainOrigins(board,null,1);
      add(new T.Mesh(empty,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})),true);
      const mark=add(new T.Mesh(empty,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})));
      outline.bindMarks(mark);
      add(new T.Mesh(empty,sky.material.clone()),false,samples);
      add(new T.Points(empty,stars.material.clone()),false,samples);
    }
    if(kind==='opening' || kind==='peaks'){
      add(new T.Sprite(new T.SpriteMaterial({map,transparent:false,alphaTest:.25,toneMapped:false})));
    }
    if(kind==='peaks'){
      add(new T.Mesh(empty,new T.MeshLambertMaterial({vertexColors:true})));
      add(new T.LineSegments(empty,new T.LineBasicMaterial({transparent:true,opacity:.5,depthWrite:false})));
    }
    if(kind==='demo'){
      add(new T.Mesh(empty,new T.MeshBasicMaterial({vertexColors:true})),true);
      add(new T.Mesh(empty,new T.MeshLambertMaterial({side:T.DoubleSide,transparent:true,depthWrite:false})));
      add(new T.LineSegments(empty,new T.LineBasicMaterial({transparent:true,depthWrite:false})));
      add(new T.Mesh(empty,new T.MeshBasicMaterial({side:T.DoubleSide})),true);
      add(new T.Mesh(empty,new T.MeshBasicMaterial({transparent:true,depthWrite:false})));
      add(new T.Mesh(empty,new T.MeshBasicMaterial({map})));
      const {dots}=createPlateOccupants(T);
      dots.visible=true;add(dots);
      add(new T.Mesh(empty,new T.MeshBasicMaterial()));
    }
    return {samples,shapes,dispose,raw:kind==='capture',link:kind==='demo'?submitIndependent:submitScene};
  }catch(error){dispose();throw error;}
}

export function peaksDescriptors(T,renderer,scene,volume,ticket){
  if(ticket?.phase!=='reserved' || ticket.destination!=='rat-002' ||
      (ticket.kind!=='advance' && ticket.kind!=='spectator') || !(ticket.remaining>0) ||
      !compatible(T,renderer,volume))return;
  return describe(T,scene,'peaks');
}

// Each lifetime retains validated programs across the first real submission.
// Shader errors and context changes must leave the normal renderer available.
function createBatch(renderer,submit){
  let key,context,links,ready;
  function fail(error){console.warn('Optional scene program preparation failed.',error);}
  function drop(){
    const previous=links;
    links=null;ready=false;
    try{previous?.cleanup();}catch(error){fail(error);}
  }
  function release(){
    key=context=undefined;
    drop();
  }
  function poll(){
    if(!links || ready)return;
    if(context!==renderer.capabilities){release();return;}
    try{ready=links.ready();}
    catch(error){drop();fail(error);}
  }
  function hold(id,lens,make,value){
    if(id==null){if(key!=null)release();return;}
    if(key!==id || context!==renderer.capabilities){
      release();
      key=id;context=renderer.capabilities;
      try{
        if(!renderer.prelinkClipped || !renderer.extensions.has('KHR_parallel_shader_compile'))return;
        const source=make(value);
        if(!source)return;
        try{links=submit(source,lens);}
        finally{source.dispose();}
      }catch(error){drop();fail(error);}
    }
    poll();
  }
  return {hold,poll,release};
}

/**
 * During a registered exterior cut the last opaque snapshot and plain
 * two-sided distance writer can disappear. Keep only the ordinary r128
 * disposal handles until the first restored draw. No tile, geometry,
 * texture, depth or clipping value is carried into a replacement draw.
 */
export function createExteriorPrograms(T,renderer){
  let hidden=false,card,writer;
  function clear(){
    hidden=false;
    // The lost context already invalidates every driver program.
    if((card || writer) && !renderer.getContext().isContextLost()){
      card?.dispose();writer?.dispose();
    }
    card=writer=undefined;
  }
  function retire(m,snapshot=false){
    if(!hidden || T.REVISION!=='128' || renderer.debug?.checkShaderErrors!==true)return false;
    if(snapshot){
      if(card || !m.isShaderMaterial || m.transparent)return false;
    }else if(writer || !m.isMeshDistanceMaterial || m.side!==T.DoubleSide || m.map ||
             m.alphaMap || m.displacementMap || m.alphaTest)return false;
    // Inspect r128 ownership only. New draws still use the regular cache
    // key and fresh uniforms. Material disposal owns the reference count.
    const state=renderer.properties?.get(m),p=state?.currentProgram;
    if(!p?.program || p.usedTimes!==1 || p.diagnostics?.runnable===false || state.programs?.size!==1 ||
        state.programs.get(p.cacheKey)!==p || renderer.getContext().isContextLost())return false;
    if(!snapshot){
      if(!state.uniforms || Object.values(state.uniforms).some(item=>item?.value?.isTexture))return false;
      writer=m;
    }else{
      if(!m.uniforms || state.uniforms!==m.uniforms)return false;
      // The renderer shares this retiring material's dictionary. Detach
      // references without touching the shared eye and floor uniform values.
      for(const name of Object.keys(m.uniforms))delete m.uniforms[name];
      card=m;
    }
    m.onBeforeCompile=T.Material.prototype.onBeforeCompile;
    m.customProgramCacheKey=T.Material.prototype.customProgramCacheKey;
    return true;
  }
  renderer.domElement?.addEventListener('webglcontextlost',clear);
  return {retire,clear,begin(value){hidden=value;},finish(){if(!hidden && (card || writer))clear();},
    dispose(){renderer.domElement?.removeEventListener('webglcontextlost',clear);clear();}};
}

function submitScene(renderer,samples,lens){
  return renderer.prelinkClipped(samples,lens);
}

// Independent materials can link separately. One unfinished program must not force
// the first wide shot to build all the completed programs a second time.
// The descriptor owns this detached scene. Keep all light counts and
// restore its full child list before the caller disposes the descriptors.
// Prepare the surface and clipping hooks once before splitting the links.
function submitIndependent(renderer,samples,lens){
  const children=samples.children,planes=renderer.clippingPlanes;
  const lights=children.filter(o=>o.isLight),links=[],pending=new Set();
  function cleanup(){
    pending.clear();
    while(links.length)links.pop().cleanup();
  }
  try{
    for(const child of children){
      if(child.isLight)continue;
      samples.children=[...lights,child];
      // The Center pass submits its quad while the global planes are bound.
      // r128 includes their count even for a shader with no clip declaration.
      renderer.clippingPlanes=child.userData.displayPlanes??planes;
      const result=submitScene(renderer,samples,lens);
      if(!result){cleanup();return;}
      pending.add(result);
      links.push(result);
    }
  }catch(error){cleanup();throw error;}
  finally{samples.children=children;renderer.clippingPlanes=planes;}
  return {cleanup,ready(){
    for(const item of pending)if(item.ready())pending.delete(item);
    return !pending.size;
  }};
}

// Depth writers, screen composites and the local ball are submitted without
// scene lights or environment. Link their real material variants
// using empty geometry and no image allocation. Retain through one frame.
function firstDisplay(T,assemble){
  const samples=new T.Scene(),empty=new T.BufferGeometry();
  // r128 distinguishes an absent color attribute from an RGB attribute
  // when vertex colors are enabled, including on a zero-vertex sample.
  empty.setAttribute('color',new T.Float32BufferAttribute([],3));
  function dispose(){
    for(const mesh of samples.children)mesh.material.dispose();
    empty.dispose();samples.clear();
  }
  try{
    assemble((material,planes)=>{
      const mesh=new T.Mesh(empty,material);
      if(planes)mesh.userData.displayPlanes=planes;
      samples.add(mesh);
    });
    return {samples,dispose,raw:true,link:submitIndependent};
  }catch(error){dispose();throw error;}
}

export function createScenePrograms(T,renderer,scene,volume,{sky,stars,depth,outline},submit){
  const opening=createBatch(renderer,submit),peaks=createBatch(renderer,submit);
  const demo=createBatch(renderer,submit),display=createBatch(renderer,submit);
  const detached=createBatch(renderer,submit);
  const capture=createBatch(renderer,submit),card=createBatch(renderer,submit);
  const board=()=>compatible(T,renderer,volume) && describe(T,scene,'capture');
  const snapshot=()=>compatible(T,renderer,volume) &&
    describe(T,scene,'card',{depth,precision:renderer.capabilities.precision??'highp'});
  const first=()=>compatible(T,renderer,volume) && describe(T,scene,'opening',{sky,stars,outline});
  const presentation=()=>compatible(T,renderer,volume) && describe(T,scene,'demo');
  const race=ticket=>peaksDescriptors(T,renderer,scene,volume,ticket);
  return {
    start(lens,assemble){
      opening.hold(true,lens,first);
      capture.hold(true,lens,board);
      card.hold(true,lens,snapshot);
      if(assemble)display.hold(true,lens,()=>compatible(T,renderer,volume) && firstDisplay(T,assemble));
    },
    present(lens){demo.hold(true,lens,presentation);},
    prepareDetached(lens,assemble){
      detached.hold(assemble?true:null,lens,()=>compatible(T,renderer,volume) && firstDisplay(T,assemble));
    },
    finishDisplay(){display.hold(null);},
    poll(){opening.poll();display.poll();detached.poll();demo.poll();peaks.poll();capture.poll();card.poll();},
    afterPaint(lens,film,ticket,world){
      // The first new ground can be assembled before a mark enters the
      // display lens. Retain its program through those empty submissions.
      opening.hold(world?true:null,lens,first);
      capture.hold(world?true:null,lens,board);
      card.hold(world?true:null,lens,snapshot);
      demo.hold(film?true:null,lens,presentation);
      peaks.hold(ticket?.id,lens,race,ticket);
    },
    dispose(){opening.release();display.release();detached.release();demo.release();peaks.release();capture.release();card.release();}
  };
}
