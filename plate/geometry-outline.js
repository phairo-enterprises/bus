import {startingDistances,startingStyles} from './starting-outline.js';
import {centerPixelPitch,outlineMode,playerPitchShader} from './plate-display.js';

// A pencil stroke belongs to the output raster. One projected Center sample
// limits its width up close, then the apparent size tapers with optical depth.
const styles={
  fine:{amount:.375,limit:1},
  pencil:{amount:.75,limit:2},
  pixel:{amount:1,limit:Infinity}
};
export const outlineStyle=()=>styles[outlineMode()];
export function outlineWidth(pitch,focal,depth,style=outlineStyle()){
  return Math.min(style.limit,style.amount*pitch)*Math.min(1,focal/depth);
}

const fragment=(precision,transferDepth)=>`
  ${transferDepth?'uniform sampler2D colors;':''}
  uniform ${precision} sampler2D depths;
  uniform mat4 inverseLens;
  uniform vec2 texel,core;
  uniform bool holdCenter;
  uniform vec3 eyes[2];
  uniform float radius,nearOverFar,focal;
  uniform vec2 stroke;
  ${playerPitchShader}

  // Window depth is affine across a planar face. Opposite differences
  // cancel a constant slope, even across the diagonal of an indexed quad.
  // Only depth can mark a surface. A glint or a ribbon painted on a
  // billboard has the same depth as its neighbours and receives no ink.
  float axis(vec2 uv,vec2 offset,float depth){
    return (texture2D(depths,uv-offset).r-depth)+(texture2D(depths,uv+offset).r-depth);
  }
  // A single edge of a held cell is not an outline on a receding
  // surface. Check that the apparent ridge persists across adjacent
  // cells before inking it. Keep discontinuities and isolated features.
  float sampleRidge(vec2 uv,vec2 delta,float depth,float span,float pitch,float threshold){
    float ridge=axis(uv,delta*span,depth);
    if(holdCenter && pitch>1. && ridge>threshold){
      vec2 across=delta*(pitch*2.+.5);
      float a=texture2D(depths,uv-across).r-depth;
      float b=texture2D(depths,uv+across).r-depth;
      if(a*b<0. && min(abs(a),abs(b))>.2*max(abs(a),abs(b)))return 0.;
    }
    return ridge;
  }
  float edge(vec2 uv,float depth,float threshold,float span,float pitch){
    float ridge=max(sampleRidge(uv,vec2(texel.x,0.),depth,span,pitch,threshold),
                    sampleRidge(uv,vec2(0.,texel.y),depth,span,pitch,threshold));
    return smoothstep(threshold,threshold*3.,ridge);
  }
  void main(){
    vec2 uv=gl_FragCoord.xy*texel;
    float depth=texture2D(depths,uv).r;
    ${transferDepth?'gl_FragDepthEXT=depth;gl_FragColor=texture2D(colors,uv);if(depth>=1.)return;':'if(depth>=1.)discard;'}
    vec4 view=inverseLens*vec4(uv*2.-1.,depth*2.-1.,1.);
    vec3 p=view.xyz/view.w;
    vec2 fraction=clamp(vec2(distance(p,eyes[0]),distance(p,eyes[1]))/radius,0.,1.);
    vec2 cells=core/(1.+(core-1.)*fraction);
    float pitch=max(cells.x,cells.y);
    if(holdCenter){
      float face=portraitPitch(gl_FragCoord.xy);
      pitch=face>0.?face/(1.+(face-1.)*fraction.x):playerPitch(core.x,fraction.x);
    }
    float width=min(stroke.y,stroke.x*pitch)*min(1.,focal/-p.z);
    // A reduced Center texel can produce a depth step on a flat floor.
    // Scale the rejection threshold by the local pitch and depth precision.
    float tolerance=max(0.00000036,(1.-depth+nearOverFar*depth)*max(.015,5.*pitch/focal));
    float whole=max(1.,floor(width));
    float ink=edge(uv,depth,tolerance,whole,pitch)*min(1.,width);
    if(width>whole){
      float outer=edge(uv,depth,tolerance,whole+1.,pitch);
      ink=mix(ink,max(ink,outer),width-whole);
    }
    ${transferDepth?'gl_FragColor.rgb*=1.-.72*ink;':'gl_FragColor=vec4(0.,0.,0.,.72*ink);'}
  }`;

// Resolve the completed world exactly once, after the Center crops and glass
// have been composited. The default WebGL 2 framebuffer retains its original
// multisample depth for the rear mask and avatar. No readback or mesh replay.
export function createGeometryOutline(T,renderer,submit){
  const gl=renderer.getContext();
  const copy=renderer.capabilities.isWebGL2 && typeof gl.blitFramebuffer==='function' &&
    gl.getContextAttributes()?.stencil && gl.getParameter(gl.DEPTH_BITS)===24;
  const view=new T.Scene(),camera=new T.Camera(),size=new T.Vector2();
  const eyes=[new T.Vector3(),new T.Vector3()],core=new T.Vector2();
  const noPortraits=new Float32Array(16);
  const uniforms={
    playerPortrait:{value:noPortraits},
    holdCenter:{value:false},markActive:{value:false},eyes:{value:eyes},core:{value:core},texel:{value:new T.Vector2()},
    colors:{value:null},depths:{value:null},inverseLens:{value:null},
    radius:{value:1},nearOverFar:{value:1},focal:{value:1},stroke:{value:new T.Vector2()}
  };
  let target,triangle;
  function outlineMaterial(){
    return new T.ShaderMaterial({
      uniforms,toneMapped:false,depthTest:!copy,depthWrite:!copy,
      // Multiply destination RGB only. Preserve the exact alpha of every
      // aperture and retain the original antialiased color in place.
      transparent:copy,blending:copy?T.CustomBlending:T.NoBlending,
      blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor,
      blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor,
      depthFunc:T.AlwaysDepth,extensions:{fragDepth:!copy},
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',
      fragmentShader:fragment(renderer.capabilities.precision??'highp',!copy)
    });
  }
  function prepare(width,height){
    if(target){target.setSize(width,height);return;}
    const depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);
    if(copy){
      depthTexture.format=T.DepthStencilFormat;
      depthTexture.type=T.UnsignedInt248Type;
    }
    // r128 always attaches color. The multisample blit copies only depth,
    // so a single unused R8 channel suffices. The direct pass samples RGBA.
    target=new T.WebGLRenderTarget(width,height,{depthBuffer:true,stencilBuffer:copy,
      format:copy?T.RedFormat:T.RGBAFormat,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false,depthTexture});
    target.texture.encoding=renderer.outputEncoding;
    if(!copy)uniforms.colors.value=target.texture;
    uniforms.depths.value=depthTexture;
    const material=outlineMaterial();
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    triangle=new T.Mesh(geometry,material);triangle.frustumCulled=false;view.add(triangle);
  }
  function draw(optical,field,paint){
    renderer.getDrawingBufferSize(size);
    const {x:w,y:h}=size;
    if(!w || !h || renderer.getRenderTarget())return paint();
    const projectionY=optical.projectionMatrix.elements[5];
    for(let i=0;i<2;i++){
      const eye=eyes[i].copy(i && field.secondary || field.primary).applyMatrix4(optical.matrixWorldInverse);
      core.setComponent(i,centerPixelPitch(w,h,projectionY,-eye.z,field.radius));
    }
    const profile=field.sampling;
    uniforms.holdCenter.value=Boolean(profile);
    if(profile)core.setScalar(profile.core);
    const style=outlineStyle();
    uniforms.texel.value.set(1/w,1/h);
    uniforms.inverseLens.value=optical.projectionMatrixInverse;
    uniforms.radius.value=field.radius;
    uniforms.nearOverFar.value=optical.near/optical.far;
    uniforms.focal.value=h*.5*Math.abs(projectionY);
    uniforms.stroke.value.set(style.amount,Math.min(style.limit,Math.max(core.x,core.y)));
    prepare(w,h);
    uniforms.markActive.value=true;
    try{
      if(copy)paint();
      renderer.setRenderTarget(target);
      if(copy){
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      }else{
        // WebGL 1 has depth textures but no framebuffer blit. Draw straight
        // into the sampled attachments, then restore depth with the color.
        paint();
      }
    }finally{uniforms.markActive.value=false;renderer.setRenderTarget(null);}
    uniforms.playerPortrait.value=profile?.portraits??noPortraits;
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    try{submit(view,camera);}finally{renderer.autoClear=clear;}
  }
  function dispose(){
    target?.dispose();triangle?.geometry.dispose();triangle?.material.dispose();
  }
  function bindMarks(material){startingStyles.set(material,uniforms);}
  function startingMarks(mesh,seats){
    if(!mesh.userData?.startingEnds || !mesh.material?.transparent || mesh.material.depthWrite)return;
    if(!renderer.capabilities.isWebGL2 && !renderer.extensions?.has('OES_standard_derivatives'))return;
    const data=startingDistances(T,mesh.geometry,mesh.userData.startingEnds,seats);
    if(!data)return;
    mesh.geometry.setAttribute('markLocal',new T.BufferAttribute(data.points,4));
    mesh.geometry.setAttribute('markX',new T.BufferAttribute(data.x,4));
    mesh.geometry.setAttribute('markY',new T.BufferAttribute(data.y,4));
    bindMarks(mesh.material);
  }
  return {draw,dispose,startingMarks,bindMarks,outlineMaterial,allocations(visit){visit.target('targets',target,4,copy?1:4);visit.tree(view);}};
}
