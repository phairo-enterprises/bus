// A page can have a primary renderer, dock, scope and isolated replay. These
// costs are logical allocations. No GPU driver, JS heap or disk usage is inferred.
const maxJobs=4,maxCopyBytes=16*1024*1024;

export function createRenderingResources(){
  const views=new Set(),copies=new Set(),images=new Set(),observed=new WeakSet();
  const weak=typeof WeakRef!=='undefined' && typeof FinalizationRegistry!=='undefined';
  const collected=weak?new FinalizationRegistry(ref=>images.delete(ref)):null;
  let reserved=0,deferred=0;

  // Comparison work owns its canvases, buffers and immutable packages. Avoid
  // keeping them alive just to report their allocation at a later inspection.
  function comparison(value){
    if(!value || !weak || typeof value!=='object' || observed.has(value))return value;
    observed.add(value);
    const ref=new WeakRef(value);
    images.add(ref);collected.register(value,ref);
    return value;
  }
  function register(read){
    views.add(read);
    return ()=>views.delete(read);
  }

  // Share the existing panorama copy ceiling. This can defer a rebuildable
  // archive copy, never an on-screen draw, a detail level or a user capture.
  function canCopy(bytes){
    const ok=Number.isSafeInteger(bytes) && bytes>=0 && copies.size<maxJobs && bytes<=maxCopyBytes-reserved;
    if(!ok)deferred++;
    return ok;
  }
  function reserve(bytes,kind){
    const job={bytes,kind};
    copies.add(job);reserved+=bytes;
    return ()=>{if(copies.delete(job))reserved-=bytes;};
  }
  function encode(bytes,work){
    if(!canCopy(bytes))return null;
    const release=reserve(bytes,'encode');
    try{return Promise.resolve(work()).finally(release);}
    catch(error){release();throw error;}
  }

  function inspect(map){
    const list=inventory();
    for(const read of views)read(list);
    map?.(list);
    for(const ref of images){
      const image=ref.deref();
      if(image)list.image('comparisons',image);
      else images.delete(ref);
    }
    const record=list.finish();
    const pending={count:copies.size,bytes:reserved,readbacks:0,readbackBytes:0,deferred,maxJobs,maxBytes:maxCopyBytes};
    for(const job of copies)if(job.kind==='readback'){
      pending.readbacks++;pending.readbackBytes+=job.bytes;
    }
    return {...record,pending,views:views.size,comparisonTracking:weak};
  }
  return {register,comparison,canCopy,readback:bytes=>canCopy(bytes)?reserve(bytes,'readback'):null,encode,inspect};
}

export const renderingResources=createRenderingResources();

function inventory(){
  const categories=['geometry','textures','surfaces','targets','panoramas','snapshots','minimap','comparisons'];
  const groups=Object.fromEntries(categories.map(key=>[key,{buffers:0,bytes:0,rasters:0,estimated:0,unknown:0}]));
  const buffers=new Set(),images=new Set(),geometries=new Set(),paints=new Set();
  const targets=new Set(),textures=new Map(),attachments=new Set(),surveys=new Set();
  const queries=new Set(),parts=new Set(),selections=new Set();
  let cells=0,slabs=0,fragments=0,unknownDepth=0;
  function buffer(key,value){
    const data=ArrayBuffer.isView(value)?value.buffer:value;
    if(!data || !Number.isSafeInteger(data.byteLength) || buffers.has(data))return;
    buffers.add(data);groups[key].buffers++;groups[key].bytes+=data.byteLength;
  }
  function image(key,source){
    if(!source || images.has(source))return;
    images.add(source);
    if(ArrayBuffer.isView(source)){buffer(key,source);return;}
    if(ArrayBuffer.isView(source.data)){buffer(key,source.data);return;}
    if(typeof Blob!=='undefined' && source instanceof Blob){
      groups[key].bytes+=source.size;return;
    }
    const width=source.videoWidth||source.naturalWidth||source.width;
    const height=source.videoHeight||source.naturalHeight||source.height;
    if(!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<0 || height<0){
      groups[key].unknown++;return;
    }
    groups[key].rasters++;groups[key].estimated+=width*height*4;
  }
  function texture(t,key='textures'){
    if(t?.isTexture && (key!=='textures' || !textures.has(t)))textures.set(t,key);
  }
  function target(key,t,depthBytes=0,colorBytes=4){
    if(!t || targets.has(t))return;
    targets.add(t);
    const faces=t.isWebGLCubeRenderTarget?6:1;
    const pixels=t.width*t.height*faces;
    // Color attachments default to RGBA8. Depth-only passes may use R8.
    // Target owners supply depth texture sizes. Default renderbuffers vary.
    if(!t.texture || !attachments.has(t.texture)){
      if(t.texture)attachments.add(t.texture);
      groups[key].rasters+=faces;groups[key].estimated+=colorBytes*pixels;
    }
    if(t.depthTexture){
      if(attachments.has(t.depthTexture))return;
      attachments.add(t.depthTexture);
      if(depthBytes)groups[key].estimated+=depthBytes*pixels;
      else unknownDepth++;
    }else if(t.depthBuffer)unknownDepth++;
  }
  function attribute(a){buffer('geometry',a?.isInterleavedBufferAttribute?a.data.array:a?.array);}
  function geometry(g){
    if(!g || geometries.has(g))return;
    geometries.add(g);attribute(g.index);
    for(const a of Object.values(g.attributes??{}))attribute(a);
    for(const morph of Object.values(g.morphAttributes??{}))for(const a of morph)attribute(a);
  }
  function material(m){
    if(!m || paints.has(m))return;
    if(Array.isArray(m)){for(const item of m)material(item);return;}
    paints.add(m);
    for(const value of Object.values(m))if(value?.isTexture)texture(value);
    for(const u of Object.values(m.uniforms??{})){
      if(Array.isArray(u.value)){for(const t of u.value)texture(t);}
      else texture(u.value);
    }
  }
  function tree(root){
    root?.traverse?.(o=>{
      geometry(o.geometry);attribute(o.instanceMatrix);attribute(o.instanceColor);
      geometry(o.workshopLod?.base);geometry(o.workshopLod?.detail);geometry(o.environmentLod?.geometry);
      material(o.material);material(o.glassLod);
      texture(o.background);texture(o.environment);
    });
  }
  function owned(set){
    for(const r of set){
      if(r.isTexture)texture(r);
      else if(r.isBufferGeometry)geometry(r);
      else if(r.isMaterial)material(r);
      else if(r.isWebGLRenderTarget)target('targets',r);
    }
  }
  function survey(s){
    if(!s || surveys.has(s))return;
    surveys.add(s);cells+=s.cells.length;slabs+=s.ids.size;
  }
  function selection(cache,selected,portraits){
    // Keep ordinary JS arrays and clipping records in counts, not byte guesses.
    function part(p){
      if(parts.has(p))return;
      parts.add(p);
      if(p.geometry?.isBufferGeometry)geometry(p.geometry);
      material(p.material);
      buffer('minimap',p.indices);
      image('minimap',p.mesh?.portrait?.image);
    }
    for(const q of cache.values()){
      if(queries.has(q))continue;
      queries.add(q);
      for(const p of q.parts)part(p);
    }
    for(const p of portraits.values())part(p);
    if(selected && !selections.has(selected)){
      selections.add(selected);fragments+=selected.length;
    }
  }
  function finish(){
    for(const [t,key] of textures){
      if(attachments.has(t))continue;
      if(!t.image){groups[key].unknown++;continue;}
      if(Array.isArray(t.image)){for(const part of t.image)image(key,part?.isTexture?part.image:part);}
      else image(key,t.image);
    }
    return {groups,unknownDepth,geometryCount:geometries.size,targetCount:targets.size,
      surveys:surveys.size,cells,slabs,queries:queries.size,parts:parts.size,fragments,deviceBytes:null,heapBytes:null};
  }
  return {tree,owned,image,buffer,target,texture,geometry,survey,selection,finish};
}
