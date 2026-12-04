import {centerBufferSize,worldPixelRatio} from './plate-display.js';

// Stage objects select this layer from the observing avatar's position. The
// display camera only projects them. Far-cube captures use a separate layer.
export const NEAR_FIELD_LAYER = 3;

export function createNearFieldPass(T, renderer) {
  const size = new T.Vector2(), clearColor = new T.Color();
  const projected = new T.Vector3(), projection = new T.Matrix4(), frustum = new T.Frustum();
  let target, alphaDepth, quad, overlay, lens;

  function prepare(width, height) {
    // Keep at least two display samples per near-field pixel, including on
    // smaller devices. The middle field retains the full drawing buffer.
    const {width:w,height:h}=centerBufferSize(width,height);
    if (target) {
      if (target.width !== w || target.height !== h) {target.setSize(w, h); alphaDepth.setSize(w, h);}
      return;
    }
    target = new T.WebGLRenderTarget(w, h, {
      format:T.RGBAFormat, minFilter:T.NearestFilter, magFilter:T.NearestFilter,
      depthBuffer:true, stencilBuffer:false, depthTexture:new T.DepthTexture(w, h, T.UnsignedIntType)
    });
    target.texture.generateMipmaps = false;
    alphaDepth = new T.WebGLRenderTarget(w,h,{depthBuffer:true,stencilBuffer:false,
      depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});
    alphaDepth.texture.generateMipmaps=false;
    // Match the authored materials' output to the native pass. The quad
    // transfers these encoded values directly to the same destination.
    target.texture.encoding = renderer.outputEncoding;
    const material = new T.ShaderMaterial({
      uniforms:{colorMap:{value:target.texture}, depthMap:{value:target.depthTexture}},
      extensions:{fragDepth:true}, transparent:true, premultipliedAlpha:true,
      depthTest:true, depthWrite:false, toneMapped:false,
      vertexShader:`varying vec2 sampleUv;
        void main(){sampleUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`uniform sampler2D colorMap,depthMap;
        varying vec2 sampleUv;
        void main(){
          vec4 color=texture2D(colorMap,sampleUv);
          if(color.a<=0.) discard;
          gl_FragDepthEXT=texture2D(depthMap,sampleUv).r;
          gl_FragColor=color;
        }`
    });
    quad = new T.Mesh(new T.PlaneGeometry(2,2), material);
    quad.frustumCulled = false;
    overlay = new T.Scene();
    overlay.add(quad);
    lens = new T.Camera();
  }

  // Use the same transparent ordering as Three r128. Each consecutive run at
  // one resolution blends in that order; normal glass never writes color-pass depth.
  function renderItems(scene,camera,mask) {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    const opaque=[], transparent=[];
    let multipleMaterials=false;
    function collect(object,groupOrder) {
      if (!object.visible) return;
      if (object.isGroup) groupOrder=object.renderOrder;
      const material=object.material, layers=object.layers.mask;
      if(Array.isArray(material) && (layers & mask))multipleMaterials=true;
      if (material?.visible && (layers & mask) && (!object.frustumCulled ||
          (object.isSprite ? frustum.intersectsSprite(object) : object.geometry && frustum.intersectsObject(object)))) {
        const entry={object,material,layers,near:Boolean(layers & (1<<NEAR_FIELD_LAYER)),groupOrder};
        if (material.transparent) {
          entry.z=projected.setFromMatrixPosition(object.matrixWorld).applyMatrix4(projection).z;
          transparent.push(entry);
        } else opaque.push(entry);
      }
      for(const child of object.children) collect(child,groupOrder);
    }
    collect(scene,0);
    transparent.sort((a,b)=>a.groupOrder-b.groupOrder || a.object.renderOrder-b.object.renderOrder || b.z-a.z || a.object.id-b.object.id);
    return {opaque,transparent,multipleMaterials};
  }

  function onlyDepth(items, force, paint) {
    const previous = new Map();
    for(const {material} of items) {
      if(previous.has(material)) continue;
      previous.set(material,[material.colorWrite,material.depthWrite]);
      material.colorWrite=false;
      if(force && material.depthTest && material.opacity>0) material.depthWrite=true;
    }
    try { paint(); }
    finally { for(const [m,[color,depth]] of previous) {m.colorWrite=color; m.depthWrite=depth;} }
  }

  function draw(scene, camera, hasNear = true, selectPlanes) {
    const originalMask=camera.layers.mask;
    const batches=hasNear || selectPlanes?renderItems(scene,camera,hasNear?originalMask | (1<<NEAR_FIELD_LAYER):originalMask):null;
    if(selectPlanes && !batches.multipleMaterials)renderer.clippingPlanes=selectPlanes(batches.opaque,batches.transparent,camera);
    if (!hasNear) { renderer.render(scene, camera); return; }
    const previousTarget = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel();
    renderer.getDrawingBufferSize(size);
    const {clientWidth:w,clientHeight:h}=renderer.domElement;
    const reference=worldPixelRatio(w,h,globalThis.devicePixelRatio);
    prepare(previousTarget?.width ?? Math.min(w*reference,size.x),previousTarget?.height ?? Math.min(h*reference,size.y));
    const previousBackground = scene.background, previousAutoClear = renderer.autoClear;
    const previousAlpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    const {opaque,transparent}=batches;
    const destination=()=>renderer.setRenderTarget(previousTarget,face,mip);
    function composite(depth,writesDepth) {
      destination();
      quad.material.uniforms.depthMap.value=depth;
      quad.material.depthWrite=writesDepth;
      renderer.render(overlay,lens);
    }
    const previousSceneUpdate=scene.autoUpdate;
    try {
      // renderItems updated the world matrices. These synchronous color and
      // depth passes only change layers, material flags and render targets.
      scene.autoUpdate=false;
      for(const item of transparent) item.object.layers.mask=0;
      camera.layers.mask=originalMask;
      camera.layers.disable(NEAR_FIELD_LAYER);
      renderer.render(scene,camera);
      scene.background=null;
      renderer.autoClear=false;
      renderer.setClearColor(0,0);
      camera.layers.set(NEAR_FIELD_LAYER);
      renderer.setRenderTarget(target);
      renderer.clear(true,true,false);
      renderer.render(scene,camera);
      composite(target.depthTexture,true);
      if (!transparent.length) return;

      // The coarse color buffer must reject glass behind real opaque objects
      // from either field, including the area behind a transparent logo.
      renderer.setRenderTarget(target);
      camera.layers.mask=originalMask;
      camera.layers.disable(NEAR_FIELD_LAYER);
      onlyDepth(opaque,false,()=>renderer.render(scene,camera));
      for(const item of opaque) item.object.layers.mask=0;
      for(let first=0;first<transparent.length;) {
        const {near,material}=transparent[first];
        let end=first+1;
        while(end<transparent.length && transparent[end].near===near &&
          (!near || transparent[end].material.depthWrite===material.depthWrite)) end++;
        const batch=transparent.slice(first,end);
        for(const item of batch) item.object.layers.mask=item.layers;
        if(near) {
          camera.layers.set(NEAR_FIELD_LAYER);
          renderer.setRenderTarget(target);
          renderer.clear(true,false,false);
          renderer.render(scene,camera);
          // Capture the depth of contributing glass fragments separately so a
          // depthWrite:false wire can still be composited over a distant screen.
          renderer.setRenderTarget(alphaDepth);
          renderer.clear(false,true,false);
          onlyDepth(batch,true,()=>renderer.render(scene,camera));
          composite(alphaDepth.depthTexture,material.depthWrite);
        } else {
          camera.layers.mask=originalMask;
          camera.layers.disable(NEAR_FIELD_LAYER);
          destination();
          renderer.render(scene,camera);
          // Depth-writing native cutouts must also occlude later coarse draws.
          if(batch.some(item=>item.material.depthWrite)) {
            renderer.setRenderTarget(target);
            onlyDepth(batch,false,()=>renderer.render(scene,camera));
          }
        }
        for(const item of batch) item.object.layers.mask=0;
        first=end;
      }
    } finally {
      scene.autoUpdate=previousSceneUpdate;
      for(const item of [...opaque,...transparent]) item.object.layers.mask=item.layers;
      scene.background=previousBackground;
      destination(); renderer.setClearColor(clearColor,previousAlpha);
      renderer.autoClear=previousAutoClear;
      camera.layers.mask=originalMask;
    }
  }

  function dispose() {
    if (!target) return;
    target.dispose();
    alphaDepth.dispose();
    quad.geometry.dispose();
    quad.material.dispose();
  }
  return {draw, dispose};
}
