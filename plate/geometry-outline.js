import {centerPixelPitch,outlineMode} from './plate-display.js';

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
  uniform sampler2D colors;
  uniform ${precision} sampler2D depths;
  uniform mat4 inverseLens;
  uniform vec2 texel,core;
  uniform vec3 eyes[2];
  uniform float radius,nearOverFar,focal;
  uniform vec2 stroke;

  // Window depth is affine across a planar face. Opposite differences
  // cancel a constant slope, even across the diagonal of an indexed quad.
  // Keep the ink on the front side of a depth discontinuity. Where depth
  // is continuous, a panel boundary shares its line between both sides.
  float axis(vec2 uv,vec2 offset,vec3 base,float depth,float tolerance){
    vec2 a=uv-offset,b=uv+offset;
    float delta=(texture2D(depths,a).r-depth)+(texture2D(depths,b).r-depth);
    vec3 contrast=abs((texture2D(colors,a).rgb-base)+(texture2D(colors,b).rgb-base));
    float tint=smoothstep(.075,.25,max(max(contrast.r,contrast.g),contrast.b));
    float ridge=smoothstep(tolerance,tolerance*3.,abs(delta));
    return mix(tint*.5,step(0.,delta),ridge);
  }
  float edge(vec2 uv,vec3 base,float depth,float threshold,float span){
    vec2 stepUV=texel*span;
    return max(axis(uv,vec2(stepUV.x,0.),base,depth,threshold),
               axis(uv,vec2(0.,stepUV.y),base,depth,threshold));
  }
  void main(){
    vec2 uv=gl_FragCoord.xy*texel;
    vec4 paint=texture2D(colors,uv);
    float depth=texture2D(depths,uv).r;
    ${transferDepth?'gl_FragDepthEXT=depth;':''}
    gl_FragColor=paint;
    if(depth>=1. || paint.a<=0.)return;
    vec4 view=inverseLens*vec4(uv*2.-1.,depth*2.-1.,1.);
    vec3 p=view.xyz/view.w;
    vec2 fraction=clamp(vec2(distance(p,eyes[0]),distance(p,eyes[1]))/radius,0.,1.);
    vec2 cells=core/(1.+(core-1.)*fraction);
    float pitch=max(cells.x,cells.y);
    float width=min(stroke.y,stroke.x*pitch)*min(1.,focal/-p.z);
    // A reduced Center texel can produce a depth step on a flat floor.
    // Scale the rejection threshold by the local pitch and depth precision.
    float tolerance=max(0.00000036,(1.-depth+nearOverFar*depth)*max(.015,5.*pitch/focal));
    float whole=max(1.,floor(width));
    float ink=edge(uv,paint.rgb,depth,tolerance,whole)*min(1.,width);
    if(width>whole){
      float outer=edge(uv,paint.rgb,depth,tolerance,whole+1.);
      ink=mix(ink,max(ink,outer),width-whole);
    }
    gl_FragColor.rgb*=1.-.72*ink;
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
  const uniforms={
    eyes:{value:eyes},core:{value:core},texel:{value:new T.Vector2()},
    colors:{value:null},depths:{value:null},inverseLens:{value:null},
    radius:{value:1},nearOverFar:{value:1},focal:{value:1},stroke:{value:new T.Vector2()}
  };
  let target,triangle;
  function prepare(width,height){
    if(target){target.setSize(width,height);return;}
    const depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType);
    if(copy){
      depthTexture.format=T.DepthStencilFormat;
      depthTexture.type=T.UnsignedInt248Type;
    }
    target=new T.WebGLRenderTarget(width,height,{depthBuffer:true,stencilBuffer:copy,
      minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false,depthTexture});
    target.texture.encoding=renderer.outputEncoding;
    uniforms.colors.value=target.texture;uniforms.depths.value=depthTexture;
    const material=new T.ShaderMaterial({
      uniforms,blending:T.NoBlending,toneMapped:false,depthTest:!copy,depthWrite:!copy,
      depthFunc:T.AlwaysDepth,extensions:{fragDepth:!copy},
      vertexShader:'void main(){gl_Position=vec4(position,1.);}',
      fragmentShader:fragment(renderer.capabilities.precision??'highp',!copy)
    });
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
    triangle=new T.Mesh(geometry,material);triangle.frustumCulled=false;view.add(triangle);
  }
  function draw(optical,field,paint){
    renderer.getDrawingBufferSize(size);
    const {x:w,y:h}=size;
    if(!w || !h || renderer.getRenderTarget())return paint();
    prepare(w,h);
    if(copy)paint();
    try{
      renderer.setRenderTarget(target);
      if(copy){
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);
        gl.blitFramebuffer(0,0,w,h,0,0,w,h,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
      }else{
        // WebGL 1 has depth textures but no framebuffer blit. Draw straight
        // into the sampled attachments, then restore depth with the color.
        paint();
      }
    }finally{renderer.setRenderTarget(null);}
    const projectionY=optical.projectionMatrix.elements[5];
    for(let i=0;i<2;i++){
      const eye=eyes[i].copy(i && field.secondary || field.primary).applyMatrix4(optical.matrixWorldInverse);
      core.setComponent(i,centerPixelPitch(w,h,projectionY,-eye.z,field.radius));
    }
    const style=outlineStyle();
    uniforms.texel.value.set(1/w,1/h);
    uniforms.inverseLens.value=optical.projectionMatrixInverse;
    uniforms.radius.value=field.radius;
    uniforms.nearOverFar.value=optical.near/optical.far;
    uniforms.focal.value=h*.5*Math.abs(projectionY);
    uniforms.stroke.value.set(style.amount,Math.min(style.limit,Math.max(core.x,core.y)));
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    try{submit(view,camera);}finally{renderer.autoClear=clear;}
  }
  function dispose(){
    target?.dispose();triangle?.geometry.dispose();triangle?.material.dispose();
  }
  return {draw,dispose,allocations(visit){visit.target('targets',target,4);visit.tree(view);}};
}
