import {createPanoramaMaterial,createPanoramaPatches} from './panorama-surface.js';

// A diagnostic capture uses a fresh depth buffer for each square 90-degree
// camera. Its display geometry and directional texture lookup are also used
// by the ordinary Outer Sphere.
export function createSphereComparison(T,renderer,submit=(scene,camera)=>renderer.render(scene,camera)){
  const clear=new T.DataTexture(new Uint8Array(4),1,1,T.RGBAFormat);
  clear.needsUpdate=true;
  const material=createPanoramaMaterial(T,clear);
  const views=new T.CubeCamera(.1,10000,new T.WebGLCubeRenderTarget(1));
  const shell=new T.Mesh(createPanoramaPatches(T,63),material),scene=new T.Scene();
  shell.frustumCulled=false;shell.userData.outerComparisonRole='sphere';scene.add(shell);
  const display=new T.PerspectiveCamera(),orientation=new T.Quaternion(),origin=new T.Vector3(),forward=new T.Vector3();
  const viewProjection=new T.Matrix4(),rotation=new T.Matrix4(),corner=new T.Vector4();
  const targetFaces=new Array(6).fill(null),clipPlanes=[new T.Plane(),new T.Plane()];
  const spareTargets=[];
  const spriteRight={value:new T.Vector3()},spriteUp={value:new T.Vector3()};
  const sprites=new Map();
  const faceCorners=views.children.map(face=>{
    face.updateMatrixWorld(true);
    return [[-1,-1],[-1,1],[1,-1],[1,1]].map(([x,y])=>new T.Vector3(x,y,-1).applyQuaternion(face.quaternion));
  });
  let captures=0,draws=0,faceSize=0,visible=[],sourceWidth=0,sourceHeight=0,ready=false;
  let lastRevision,lastProjection=new T.Matrix4(),lastWorld=new T.Matrix4();
  function invalidate(){ready=false;}
  renderer.domElement?.addEventListener('webglcontextrestored',invalidate);
  function releaseSprite(source){
    const entry=sprites.get(source);
    source.removeEventListener('dispose',entry.release);entry.material.dispose();sprites.delete(source);
  }
  function spriteMaterial(source){
    let entry=sprites.get(source);
    if(!entry){
      const material=new T.SpriteMaterial();
      entry={material,sourceVersion:-1,key:null,release:()=>releaseSprite(source)};
      material.customProgramCacheKey=()=>entry.key+'/optical-sprite';
      material.onBeforeCompile=(shader,gl)=>{
        entry.compile.call(source,shader,gl);
        shader.uniforms.opticalSpriteRight=spriteRight;shader.uniforms.opticalSpriteUp=spriteUp;
        // Keep the stock atlas UV, center, material rotation and model scale.
        // Rotate the already aligned corners from the original observer's
        // billboard plane into this capture camera's view space.
        shader.vertexShader='uniform vec3 opticalSpriteRight,opticalSpriteUp;\n'+shader.vertexShader
          .replace('scale *= - mvPosition.z;', 'scale *= -dot(mvPosition.xyz,cross(opticalSpriteRight,opticalSpriteUp));')
          .replace('mvPosition.xy += rotatedPosition;', 'mvPosition.xyz += opticalSpriteRight*rotatedPosition.x + opticalSpriteUp*rotatedPosition.y;');
      };
      source.addEventListener('dispose',entry.release);sprites.set(source,entry);
    }
    entry.material.copy(source);
    entry.material.extensions=source.extensions;
    entry.compile=source.onBeforeCompile;
    const key=source.customProgramCacheKey();
    if(entry.key!==key || entry.sourceVersion!==source.version){
      entry.key=key;entry.sourceVersion=source.version;entry.material.needsUpdate=true;
    }
    return entry.material;
  }
  function paintSprites(world,face,paint){
    if(face.userData.outerComparisonFace===undefined)return paint();
    // Three r128 omits viewMatrix uploads for a stock SpriteMaterial.
    // Supply the axes already expressed in the cardinal camera's view space.
    spriteRight.value.set(1,0,0).applyQuaternion(orientation).transformDirection(face.matrixWorldInverse);
    spriteUp.value.set(0,1,0).applyQuaternion(orientation).transformDirection(face.matrixWorldInverse);
    const restore=[];
    try{
      world.traverseVisible(object=>{
        if(!object.isSprite || !object.material?.isSpriteMaterial || !object.layers.test(face.layers))return;
        const source=object.material;
        restore.push([object,source]);object.material=spriteMaterial(source);
      });
      return paint();
    }finally{for(const [object,source] of restore)object.material=source;}
  }
  function intersects(face){
    // A rejection plane must exclude all four cardinal face corners. Shared
    // edges are kept to avoid a hole when a viewing ray crosses a cube seam.
    let planes=0;
    for(const point of faceCorners[face]){
      corner.set(point.x,point.y,point.z,0).applyMatrix4(viewProjection);
      const {x,y,w}=corner,epsilon=1e-7;
      if(x>=-w-epsilon)planes|=1;
      if(x<=w+epsilon)planes|=2;
      if(y>=-w-epsilon)planes|=4;
      if(y<=w+epsilon)planes|=8;
      if(w>0)planes|=16;
    }
    return planes===31;
  }
  function draw(camera,optical,width,height,paintInward,revision){
    if(!(width>0 && height>0 && optical?.isPerspectiveCamera))return false;
    const p=optical.projectionMatrix.elements;
    const size=Math.min(renderer.capabilities.maxTextureSize||2048,2048,
      Math.max(64,2**Math.ceil(Math.log2(Math.max(width*Math.abs(p[0]),height*Math.abs(p[5]))))));
    const fresh=ready && revision!==undefined && lastRevision===revision && faceSize===size &&
      sourceWidth===width && sourceHeight===height && lastProjection.equals(optical.projectionMatrix) && lastWorld.equals(optical.matrixWorld);
    const previous=renderer.getRenderTarget(),side=renderer.getActiveCubeFace(),mip=renderer.getActiveMipmapLevel();
    const auto=renderer.autoClear,xr=renderer.xr.enabled;
    try{
      renderer.xr.enabled=false;
      if(!fresh){
        ready=false;
        if(size!==faceSize){
          for(const [i,target] of targetFaces.entries()){target?.dispose();targetFaces[i]=null;}
          for(const target of spareTargets)target.dispose();spareTargets.length=0;
        }
        optical.getWorldPosition(origin);optical.getWorldQuaternion(orientation);optical.getWorldDirection(forward);
        rotation.makeRotationFromQuaternion(orientation).transpose();
        viewProjection.multiplyMatrices(optical.projectionMatrix,rotation);
        clipPlanes[0].normal.copy(forward);clipPlanes[0].constant=-forward.dot(origin)-optical.near;
        clipPlanes[1].normal.copy(forward).negate();clipPlanes[1].constant=forward.dot(origin)+optical.far;
        const slopeX=(1+Math.abs(p[8]))/Math.abs(p[0]),slopeY=(1+Math.abs(p[9]))/Math.abs(p[5]);
        const far=Math.max(1,optical.far*Math.hypot(1,slopeX,slopeY)+1);
        views.position.copy(origin);views.updateMatrixWorld(true);
        visible=[];
        // Reuse attachments from faces outside the new sightline. Turning
        // through six directions does not require six resident depth buffers.
        for(let face=0;face<6;face++){
          if(intersects(face)){visible.push(face);continue;}
          material.uniforms['f'+face].value=clear;
          if(targetFaces[face])spareTargets.push(targetFaces[face]);
          targetFaces[face]=null;
        }
        for(const face of visible){
          const lens=views.children[face];
          const target=targetFaces[face]??=spareTargets.pop()??new T.WebGLRenderTarget(size,size,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,
            generateMipmaps:false,depthBuffer:true,stencilBuffer:false});
          target.texture.encoding=renderer.outputEncoding;
          target.texture.name='Outer comparison face '+face;
          // The dominant cube axis has at least 1/sqrt(3) of a ray's
          // length. Retain every optical near-plane sample without forcing a
          // large detached view to use a sub-unit depth range.
          lens.near=optical.near/Math.sqrt(3)*.999999;
          lens.far=far;lens.updateProjectionMatrix();lens.layers.mask=camera.layers.mask;
          lens.userData.outerComparisonFace=face;lens.userData.opticalClipPlanes=clipPlanes;
          renderer.setRenderTarget(target);renderer.autoClear=true;
          paintInward(lens);
          material.uniforms['f'+face].value=target.texture;
        }
        lastProjection.copy(optical.projectionMatrix);lastWorld.copy(optical.matrixWorld);lastRevision=revision;
        faceSize=size;sourceWidth=width;sourceHeight=height;captures++;ready=visible.length>0;
      }
      if(!ready)return false;
      renderer.setRenderTarget(previous,side,mip);renderer.autoClear=true;
      // Display the direction only. The original optical near/far planes
      // already cut the world during face capture and must not cut this shell.
      display.quaternion.copy(orientation);display.updateMatrixWorld(true);
      display.projectionMatrix.copy(optical.projectionMatrix);
      display.projectionMatrix.elements[10]=-1.001;display.projectionMatrix.elements[14]=-.001;
      display.projectionMatrixInverse.copy(display.projectionMatrix).invert();
      submit(scene,display);draws++;return true;
    } finally {
      renderer.setRenderTarget(previous,side,mip);renderer.autoClear=auto;renderer.xr.enabled=xr;
    }
  }
  function dispose(){
    renderer.domElement?.removeEventListener('webglcontextrestored',invalidate);
    for(const target of targetFaces)target?.dispose();
    for(const target of spareTargets)target.dispose();spareTargets.length=0;
    for(const source of sprites.keys())releaseSprite(source);
    views.renderTarget.dispose();shell.geometry.dispose();material.dispose();clear.dispose();invalidate();
  }
  return {draw,dispose,invalidate,paintSprites,inspect:()=>({ready,draws,captures,faces:visible.slice(),faceSize,sourceWidth,sourceHeight})};
}
