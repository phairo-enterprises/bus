export const panoramaPatchSteps=12;

export function createPanoramaMaterial(T,clear,cropped=false){
  const uniforms=Object.fromEntries(Array.from({length:6},(_,i)=>['f'+i,{value:clear}]));
  const faceSamplers=Array.from({length:6},(_,i)=>{
    if(!cropped)return 'vec4 face'+i+'(vec2 uv){return texture2D(f'+i+',uv);}';
    uniforms['rect'+i]={value:new T.Vector4(0,0,1,1)};
    uniforms['limits'+i]={value:new T.Vector4(0,0,1,1)};
    return `uniform vec4 rect${i},limits${i};
      vec4 face${i}(vec2 uv){
        vec2 sampleUv=(uv-rect${i}.xy)/rect${i}.zw;
        return texture2D(f${i},clamp(sampleUv,limits${i}.xy,limits${i}.zw));
      }`;
  }).join('\n');
  uniforms.captureOffset={value:new T.Vector3()};
  return new T.ShaderMaterial({
    uniforms,clipping:true,side:T.BackSide,depthTest:false,depthWrite:false,
    blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:`#include <clipping_planes_pars_vertex>
      varying vec3 dir;varying float primaryClip;uniform vec3 captureOffset;
      void main(){
        // The texture is observed at the cell anchor. Place each capture ray
        // on the sphere around the live eye, carrying its length through
        // interpolation so neighboring patches share the same source ray.
        float along=dot(position,captureOffset);
        float travel=sqrt(max(0.,1.-dot(captureOffset,captureOffset)+along*along))-along;
        dir=position*travel;
        vec4 mvPosition=modelViewMatrix*vec4(captureOffset+dir,1.0);gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
        primaryClip=gl_Position.z+gl_Position.w;
        gl_Position.z=gl_Position.w*0.99999;}`,
    fragmentShader:`#include <clipping_planes_pars_fragment>
      varying vec3 dir;varying float primaryClip;uniform sampler2D f0,f1,f2,f3,f4,f5;
      ${faceSamplers}
      void main(){
        #include <clipping_planes_fragment>
        if(primaryClip<0.)discard;vec3 a=abs(dir);vec4 c;
        if(a.x>=a.y && a.x>=a.z){
          if(dir.x>=0.)c=face0(.5+.5*vec2(-dir.z,-dir.y)/a.x);
          else c=face1(.5+.5*vec2(dir.z,-dir.y)/a.x);
        }else if(a.y>=a.z){
          if(dir.y>=0.)c=face2(.5+.5*vec2(dir.x,dir.z)/a.y);
          else c=face3(.5+.5*vec2(dir.x,-dir.z)/a.y);
        }else{
          if(dir.z>=0.)c=face4(.5+.5*vec2(dir.x,-dir.y)/a.z);
          else c=face5(.5+.5*vec2(-dir.x,-dir.y)/a.z);
        }
        if(c.a<.004)discard;gl_FragColor=c;}`
  });
}

// Each occupied directional patch lies on the unit sphere.
export function createPanoramaPatches(T,mask){
  const positions=[],indices=[],steps=panoramaPatchSteps;
  for(let face=0;face<6;face++){
    if(!(mask & (1<<face)))continue;
    const start=positions.length/3;
    for(let j=0;j<=steps;j++)for(let i=0;i<=steps;i++){
      const u=i*2/steps-1,v=j*2/steps-1;
      const pos=[[1,-v,-u],[-1,-v,u],[u,1,v],[u,-1,-v],[u,-v,1],[-u,-v,-1]][face];
      const length=Math.hypot(...pos);
      positions.push(pos[0]/length,pos[1]/length,pos[2]/length);
      if(i<steps && j<steps){
        const a=start+j*(steps+1)+i,b=a+steps+1;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);return geometry;
}
