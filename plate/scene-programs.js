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
    return {samples,shapes,dispose,raw:kind==='capture'};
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

export function createScenePrograms(T,renderer,scene,volume,{sky,stars,depth,outline},submit){
  const opening=createBatch(renderer,submit),demo=createBatch(renderer,submit),peaks=createBatch(renderer,submit);
  const capture=createBatch(renderer,submit),card=createBatch(renderer,submit);
  const board=()=>compatible(T,renderer,volume) && describe(T,scene,'capture');
  const snapshot=()=>compatible(T,renderer,volume) &&
    describe(T,scene,'card',{depth,precision:renderer.capabilities.precision??'highp'});
  const first=()=>compatible(T,renderer,volume) && describe(T,scene,'opening',{sky,stars,outline});
  const presentation=()=>compatible(T,renderer,volume) && describe(T,scene,'demo');
  const race=ticket=>peaksDescriptors(T,renderer,scene,volume,ticket);
  return {
    start(lens){
      opening.hold(true,lens,first);
      capture.hold(true,lens,board);
      card.hold(true,lens,snapshot);
    },
    present(lens){demo.hold(true,lens,presentation);},
    poll(){opening.poll();demo.poll();peaks.poll();capture.poll();card.poll();},
    afterPaint(lens,film,ticket,world){
      // The first new ground can be assembled before a mark enters the
      // display lens. Retain its program through those empty submissions.
      opening.hold(world?true:null,lens,first);
      capture.hold(world?true:null,lens,board);
      card.hold(world?true:null,lens,snapshot);
      demo.hold(film?true:null,lens,presentation);
      peaks.hold(ticket?.id,lens,race,ticket);
    },
    dispose(){opening.release();demo.release();peaks.release();capture.release();card.release();}
  };
}
