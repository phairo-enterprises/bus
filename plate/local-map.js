import {NEAR_FIELD_LAYER} from './near-field-pass.js';

// The survey and the regular view use the same display projection. The
// avatar's depth cube decides which fragments belong to the survey. A
// monitor, another player or a screen texture is never a source of map ink.
export function createLocalMap(T,renderer,stage,volume,depth,submit){
  const scene=new T.Scene(),view=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere();
  scene.autoUpdate=false;
  const proxies=new WeakMap(),layers=1|(1<<NEAR_FIELD_LAYER);
  const uniforms={
    forward:{value:volume.planes[0].normal},radiusSq:{value:0},strength:{value:0},
    tint:{value:new T.Color()},lengths:{value:new T.Vector4()},
    shadow:{value:Array.from({length:32},()=>new T.Vector4())}
  };
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,depthTest:true,depthWrite:false,transparent:true,toneMapped:false,
    vertexColors:true,extensions:{derivatives:true},
    // Limit coincident decks and the two sides of a closed solid, as in
    // the survey canvas. A rejected depth test consumes no ink.
    stencilWrite:true,stencilRef:8,stencilFunc:T.GreaterStencilFunc,stencilZPass:T.IncrementStencilOp,
    vertexShader:`varying vec3 point,paint;
      uniform vec3 tint;
      void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        paint=tint*color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 point,paint;
      uniform vec3 forward;
      uniform float radiusSq,strength;
      uniform vec4 shadow[32],lengths;
      bool underDeck(){
        for(int i=0;i<4;i++){
          if(lengths[i]<.5)break;
          bool inside=true;
          for(int j=0;j<8;j++){
            if(float(j)>=lengths[i])break;
            if(dot(shadow[8*i+j],vec4(point,1.))<0.){inside=false;break;}
          }
          if(inside)return true;
        }
        return false;
      }
      void main(){
        vec3 face=cross(dFdx(point),dFdy(point));
        vec3 delta=point-avatarDepthEye;
        if(dot(delta,forward)<0. || dot(delta,delta)>radiusSq)discard;
        avatarRejected=dot(face,delta)>0. || underDeck();
        #include <clipping_planes_fragment>
        if(!avatarRejected)discard;
        gl_FragColor=vec4(vec3(25.,64.,65.)/255.+paint*vec3(.57,.69,.67),.42*strength);
      }`
  });
  material.onBeforeCompile=shader=>depth.patchShader(shader,'point',true,'face');
  let radius=0;
  function select(object){
    if(!object.visible || object.userData.plateOccupant || object.userData.cachedSky)return;
    for(const child of object.children)select(child);
    if(!object.isMesh || !(object.layers.mask & layers) || object.isInstancedMesh || object.isSkinnedMesh ||
       object.userData.surveyWalkGlass || object.userData.cabinetPane || object.userData.liveScreen)return;
    const m=object.material;
    if(!m?.visible || !m.color || m.transparent || m.wireframe || !m.colorWrite || !m.depthTest ||
       m.alphaMap || m.alphaTest || m.polygonOffset)return;
    const g=object.userData.mapGeometry??object.geometry;
    if(!g?.attributes.position?.count)return;
    if(!g.boundingSphere)g.computeBoundingSphere();
    sphere.copy(g.boundingSphere).applyMatrix4(object.matrixWorld);
    if(sphere.center.distanceToSquared(volume.origin)>(sphere.radius+radius)**2 ||
       volume.planes[0].distanceToPoint(sphere.center)<-sphere.radius || !view.intersectsSphere(sphere))return;
    let proxy=proxies.get(object);
    if(!proxy){
      proxy=new T.Mesh(g,material);proxy.matrixAutoUpdate=false;proxy.frustumCulled=false;
      proxy.onBeforeRender=()=>{
        uniforms.tint.value.copy(object.material.color);
        material.uniformsNeedUpdate=true;
      };
      proxies.set(object,proxy);
    }
    proxy.geometry=g;proxy.matrixWorld.copy(object.matrixWorld);
    scene.children.push(proxy);
  }
  function draw(lens,range,opacity){
    if(!(range>0 && opacity>0))return;
    radius=range;
    view.setFromProjectionMatrix(matrix.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    for(const root of stage.children)select(root);
    if(!scene.children.length)return;
    const shadows=volume.environment.floorShadows;
    uniforms.lengths.value.set(0,0,0,0);
    for(let i=0;i<Math.min(4,shadows.length);i++){
      const group=shadows[i];
      uniforms.lengths.value.setComponent(i,Math.min(8,group.length));
      for(let j=0;j<Math.min(8,group.length);j++){
        const {normal:n,constant}=group[j];
        uniforms.shadow.value[8*i+j].set(n.x,n.y,n.z,constant);
      }
    }
    uniforms.radiusSq.value=range*range;uniforms.strength.value=opacity;
    const clear=renderer.autoClear;
    renderer.autoClear=false;depth.setEnabled(true);
    try{submit(scene,lens);}
    finally{depth.setEnabled(false);renderer.autoClear=clear;scene.children.length=0;}
  }
  function sampleMaterial(){
    const copy=material.clone();
    copy.onBeforeCompile=material.onBeforeCompile;
    return copy;
  }
  return {draw,sampleMaterial,dispose:()=>material.dispose()};
}
