import {createPanoramaArchive} from './panorama-archive.js?v=void-20261202-1';

// Each resident texture is one 90-degree face of the spherical far image.
// A cell, direction and exact set of observed objects identify reusable pixels.
const faceSize = 256;
const maxFaces = 72;
const cellSize = 4 * 29;
const maxStep = 1000 / 60;
const faceDirections = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];

export function createFarPanoramas(T, renderer, scene, layers) {
  const faces = new Map(), clearColor = new T.Color();
  const archive=createPanoramaArchive(), restoring=new Set();
  let generation=0;
  const clear = new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);
  clear.needsUpdate = true;
  // Three r128 requires a cube target to construct the six oriented cameras.
  // Only their individual 2D targets are ever bound to the GPU.
  const cameraTarget=new T.WebGLCubeRenderTarget(1);
  const fields = layers.map(layer => {
    const capture = new T.CubeCamera(1,24000,cameraTarget);
    capture.layers.set(layer);
    return {layer,origin:new T.Vector3(),anchor:new T.Vector3(),capture,slots:Array.from({length:6},()=>({items:[]}))};
  });
  let lastStart, frameStart, frameStep=maxStep, frameCost=0, pressure=0, faceCost=1;
  let captures=0, reuses=0, lastCapture=-Infinity;

  function beginFrame(now=performance.now()) {
    if (lastStart!==undefined) {
      const interval=now-lastStart;
      if (interval>=4 && interval<250) {
        // A faster display establishes its shorter deadline immediately.
        frameStep=Math.min(maxStep,frameStep*1.001,Math.max(4,interval));
        const missed=Math.max(0,Math.min(1,(interval/frameStep-1.1)*2));
        pressure=Math.max(missed,pressure*.93);
      }
    }
    frameStart=lastStart=now;
  }
  function endFrame(now=performance.now()) {
    if (frameStart!==undefined) frameCost=frameCost*.8+Math.max(0,now-frameStart)*.2;
    frameStart=undefined;
  }
  function prepare(field) {
    field.anchor.copy(field.origin).divideScalar(cellSize).round().multiplyScalar(cellSize);
    field.cell=field.anchor.toArray().join(',');
    for (const slot of field.slots) slot.items.length=0;
  }
  function observe(field,entry,bounds) {
    const a=field.anchor, lo=bounds.min, hi=bounds.max;
    const x=Math.max(0,lo.x-a.x,a.x-hi.x), y=Math.max(0,lo.y-a.y,a.y-hi.y), z=Math.max(0,lo.z-a.z,a.z-hi.z);
    const yz=Math.max(y,z), xz=Math.max(x,z), xy=Math.max(x,y);
    // Intersect the box with each 90-degree face conservatively, including seams.
    const f=field.slots;
    if(hi.x-a.x>=yz)f[0].items.push(entry);
    if(a.x-lo.x>=yz)f[1].items.push(entry);
    if(hi.y-a.y>=xz)f[2].items.push(entry);
    if(a.y-lo.y>=xz)f[3].items.push(entry);
    if(hi.z-a.z>=xy)f[4].items.push(entry);
    if(a.z-lo.z>=xy)f[5].items.push(entry);
  }
  function buildOrb(field) {
    const uniforms=Object.fromEntries(field.slots.map((_,i)=>['f'+i,{value:clear}]));
    const material=new T.ShaderMaterial({
      uniforms,side:T.BackSide,depthTest:false,depthWrite:false,
      blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      vertexShader:`varying vec3 dir;
        void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
          gl_Position.z=gl_Position.w*0.99999;}`,
      fragmentShader:`varying vec3 dir;uniform sampler2D f0,f1,f2,f3,f4,f5;
        void main(){vec3 a=abs(dir);vec4 c;
          if(a.x>=a.y && a.x>=a.z){
            if(dir.x>=0.)c=texture2D(f0,.5+.5*vec2(-dir.z,-dir.y)/a.x);
            else c=texture2D(f1,.5+.5*vec2(dir.z,-dir.y)/a.x);
          }else if(a.y>=a.z){
            if(dir.y>=0.)c=texture2D(f2,.5+.5*vec2(dir.x,dir.z)/a.y);
            else c=texture2D(f3,.5+.5*vec2(dir.x,-dir.z)/a.y);
          }else{
            if(dir.z>=0.)c=texture2D(f4,.5+.5*vec2(dir.x,-dir.y)/a.z);
            else c=texture2D(f5,.5+.5*vec2(-dir.x,-dir.y)/a.z);
          }
          if(c.a<.004)discard;gl_FragColor=c;}`
    });
    field.orb=new T.Mesh(new T.SphereGeometry(1,48,24),material);
    field.orb.renderOrder=field===fields[0] ? -1000 : -1001;
    scene.add(field.orb);
  }

  // Detect pose, appearance, screen content and visibility changes only when
  // the frame scheduler admits an inspection of an already captured face.
  function appearance(items) {
    const state=[];
    for(const {object} of items) object.traverseVisible(part=>{
      if(part.userData.peerLabel)return;
      state.push(part.id,part.userData.screenRevision,...part.position.toArray(),...part.quaternion.toArray(),...part.scale.toArray());
      if(!part.material)return;
      for(const m of Array.isArray(part.material)?part.material:[part.material]){
        const t=m.map;
        state.push(m.id,m.version,m.visible,m.opacity,m.color?.getHex(),m.emissive?.getHex(),
          t?.id,t?.version,t?.isVideoTexture ? t.image?.currentTime : undefined);
      }
    });
    return state.join('/');
  }
  function renderFace(job,stamp) {
    const {field,index,slot,key}=job, start=performance.now();
    const tile=faces.get(key);
    const target=tile?.target ?? new T.WebGLRenderTarget(faceSize,faceSize,{
      minFilter:T.LinearFilter,magFilter:T.LinearFilter,format:T.RGBAFormat,stencilBuffer:false
    });
    let prepared=false;
    for(const {object} of slot.items)if(object.userData.prepareFarCapture){
      object.userData.prepareFarCapture();prepared=true;
    }
    if(prepared)stamp=appearance(slot.items);
    target.texture.generateMipmaps=false;
    const lens=field.capture.children[index];
    field.capture.position.copy(field.anchor);
    field.capture.updateMatrixWorld(true);
    if(field.extent+cellSize*2>=lens.far){
      lens.far=Math.ceil((field.extent+cellSize*2)*1.1);
      lens.updateProjectionMatrix();
    }
    const previous=renderer.getRenderTarget(), side=renderer.getActiveCubeFace(), mip=renderer.getActiveMipmapLevel();
    const background=scene.background, alpha=renderer.getClearAlpha(), xr=renderer.xr.enabled, auto=renderer.autoClear;
    renderer.getClearColor(clearColor);
    try {
      scene.background=null;
      renderer.xr.enabled=false;
      renderer.autoClear=true;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(target);
      renderer.render(scene,lens);
    } catch(error) {
      if(!tile)target.dispose();
      throw error;
    } finally {
      renderer.setRenderTarget(previous,side,mip);
      renderer.setClearColor(clearColor,alpha);
      renderer.autoClear=auto;
      renderer.xr.enabled=xr;
      scene.background=background;
    }
    const poses=slot.items.map(({object})=>object.position.clone());
    if(tile && !tile.target)tile.texture.dispose();
    faces.set(key,{target,texture:target.texture,stamp,checked:frameStart,poses,captured:frameStart});
    faceCost=faceCost*.7+Math.max(.1,performance.now()-start)*.3;
    lastCapture=frameStart;
    captures++;
  }
  function evict(key,tile) {
    if(!tile.archived || !archive.has(key)){
      const pixels=tile.target ? new Uint8Array(faceSize*faceSize*4) : tile.texture.image.data;
      if(tile.target)renderer.readRenderTargetPixels(tile.target,0,0,faceSize,faceSize,pixels);
      const raw=new Blob([pixels]);
      const compressed=typeof CompressionStream!=='undefined' && typeof DecompressionStream!=='undefined';
      const data=compressed ? new Response(raw.stream().pipeThrough(new CompressionStream('deflate'))).blob() : raw;
      archive.put(key,Promise.resolve(data).then(blob=>({blob,compressed,poses:tile.poses.map(p=>p.toArray()),
        stamp:tile.stamp,captured:tile.captured})));
    }
    if(tile.target)tile.target.dispose();else tile.texture.dispose();
    faces.delete(key);
  }
  function restore(key){
    if(restoring.has(key))return;
    restoring.add(key);
    const epoch=generation;
    archive.restore(key,async saved=>{
      try{
        if(!saved)return;
        const bytes=saved.compressed ?
          await new Response(saved.blob.stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer() :
          await saved.blob.arrayBuffer();
        if(epoch!==generation || faces.has(key) || !fields.some(f=>f.count && f.slots.some(s=>s.key===key)))return;
        const texture=new T.DataTexture(new Uint8Array(bytes),faceSize,faceSize,T.RGBAFormat);
        texture.minFilter=texture.magFilter=T.LinearFilter;
        texture.needsUpdate=true;
        faces.set(key,{texture,archived:true,checked:lastStart,captured:saved.captured,
          stamp:saved.stamp,poses:saved.poses.map(p=>new T.Vector3(...p))});
        reuses++;
      }catch{
        archive.forget(key);
      }finally{if(epoch===generation)restoring.delete(key);}
    });
  }
  function display(camera,forward,middleRadius) {
    if(frameStart===undefined)beginFrame();
    const full=Math.max(pressure,Math.min(1,Math.max(0,(frameCost/frameStep-.5)*2)));
    const spare=frameStep-Math.max(frameCost,performance.now()-frameStart);
    const interval=350+7650*full*full;
    const jobs=[];
    for(const field of fields){
      if(!field.count){if(field.orb)field.orb.visible=false;continue;}
      if(!field.orb)buildOrb(field);
      field.orb.visible=true;
      field.orb.position.copy(field.anchor);
      field.orb.scale.setScalar(Math.max(middleRadius,camera ? camera.position.distanceTo(field.anchor)+10 : 0));
      for(const [index,slot] of field.slots.entries()){
        const key=slot.items.length ? field.cell+'|'+index+'|'+slot.items.map(e=>e.object.id).join(',') : null;
        const tile=faces.get(key);
        if(key!==slot.key && tile)reuses++;
        slot.key=key;
        if(!key)continue;
        if(!tile && archive.has(key)){restore(key);continue;}
        if(tile){faces.delete(key);faces.set(key,tile);}
        const d=faceDirections[index], facing=d[0]*forward.x+d[1]*forward.y+d[2]*forward.z;
        if(!tile || frameStart-tile.checked>=interval)
          jobs.push({field,index,slot,key,tile,priority:(!tile?100:0)+facing+(tile?Math.min(5,(frameStart-tile.checked)/interval):0)});
      }
    }
    jobs.sort((a,b)=>b.priority-a.priority);
    const job=jobs[0];
    if(job) {
      const elapsed=frameStart-lastCapture;
      const canCapture=spare>faceCost+1 && full<.8 || elapsed>=(job.tile ? 8000 : 160);
      if(canCapture){
        const stamp=appearance(job.slot.items);
        if(job.tile && stamp===job.tile.stamp)job.tile.checked=frameStart;
        else renderFace(job,stamp);
      }
    }
    for(const field of fields){
      if(!field.orb?.visible)continue;
      for(const [i,slot] of field.slots.entries()){
        const tile=faces.get(slot.key);
        field.orb.material.uniforms['f'+i].value=tile?.texture ?? clear;
        if(tile) for(let j=0;j<slot.items.length;j++){
          const entry=slot.items[j];
          if(tile.captured>=entry.capturedTime){
            entry.capturedTime=tile.captured;
            entry.capturedPosition=tile.poses[j];
          }
        }
      }
    }
    while(faces.size>maxFaces){
      const oldest=faces.keys().next().value;
      evict(oldest,faces.get(oldest));
    }
  }
  function clearStage(){
    generation++;restoring.clear();archive.clear();
    for(const tile of faces.values()){
      if(tile.target)tile.target.dispose();else tile.texture.dispose();
    }
    faces.clear();
    for(const field of fields){
      if(field.orb)field.orb.visible=false;
      for(const slot of field.slots){slot.key=null;slot.items.length=0;}
    }
  }
  function dispose(){
    clearStage();
    for(const {orb} of fields)if(orb){scene.remove(orb);orb.geometry.dispose();orb.material.dispose();}
    clear.dispose();
    cameraTarget.dispose();
  }
  return {fields,beginFrame,endFrame,prepare,observe,display,clearStage,dispose,
    inspect:()=>({captures,reuses,residentFaces:faces.size,archivedFaces:archive.size,framePressure:pressure})};
}
