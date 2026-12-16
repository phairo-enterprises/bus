import {NEAR_FIELD_LAYER} from './near-field-pass.js';

// Rays through the four deck edges bound the exact patch covered in
// this camera. With the lens behind the bearing plane and the point in
// front, the deck is always between them. A side or overhead view can
// therefore hide a forward surface even when the eye sees it directly.
export function createDeckShadow(T,volume){
  const edges=Array.from({length:4},()=>new T.Plane()),center=new T.Vector3();
  return camera=>{
    const deck=volume.rearDeck;
    if(!deck || volume.planes[0].distanceToPoint(camera)>=0 || !volume.aboveDeck(camera))return null;
    center.lerpVectors(deck[0],deck[2],.5);
    for(let i=0;i<4;i++){
      const plane=edges[i].setFromCoplanarPoints(camera,deck[i],deck[(i+1)%4]);
      if(plane.distanceToPoint(center)<0)plane.negate();
    }
    return edges;
  };
}

// Behind the avatar is a world-space exclusion, not a screen-space veto.
// In an oblique shot a forward map fragment can project onto the same
// pixel as the rear deck. Cover the rear world, add only the proven map
// fragments, then restore the focused body and its controls on top.
export function drawMappedRear(scene,cut,deck,subject,ink,submit){
  const roots=scene.children;
  try{
    if(cut.visible || deck.visible){
      scene.children=[cut,deck];
      submit();
    }
    scene.children=roots;
    ink();
    if(subject){
      scene.children=roots.filter(root=>root!==cut && root!==deck);
      submit();
    }
  }finally{scene.children=roots;}
}

// The survey and the regular view use the same display projection. The
// avatar's depth cube decides which fragments belong to the survey. A
// monitor, another player or a screen texture is never a source of map ink.
export function createLocalMap(T,renderer,stage,volume,depth,submit){
  const scene=new T.Scene(),view=new T.Frustum(),matrix=new T.Matrix4(),sphere=new T.Sphere();
  const deckShadow=createDeckShadow(T,volume);
  scene.autoUpdate=false;
  const proxies=new WeakMap(),layers=1|(1<<NEAR_FIELD_LAYER);
  const uniforms={
    forward:{value:volume.planes[0].normal},radiusSq:{value:0},strength:{value:0},
    tint:{value:new T.Color()},lengths:{value:new T.Vector4()},
    shadow:{value:Array.from({length:32},()=>new T.Vector4())},
    deckEdges:{value:Array.from({length:4},()=>new T.Vector4())}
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
      uniform vec4 shadow[32],lengths,deckEdges[4];
      bool belowFloor(){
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
      bool coveredByDeck(){
        for(int i=0;i<4;i++)if(dot(deckEdges[i],vec4(point,1.))<0.)return false;
        return true;
      }
      void main(){
        vec3 face=cross(dFdx(point),dFdy(point));
        vec3 delta=point-avatarDepthEye;
        if(dot(delta,forward)<0. || dot(delta,delta)>radiusSq)discard;
        bool covered=coveredByDeck();
        avatarRejected=dot(face,delta)>0. || belowFloor() || covered;
        #include <clipping_planes_fragment>
        if(!avatarRejected)discard;
        // The rear cover has replaced the color underneath it. Its old
        // scene depth must not punch holes in the map. Leave every other
        // depth comparison intact and never write depth for the ink.
        gl_FragDepth=covered?0.:gl_FragCoord.z;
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
  function draw(lens,range,opacity,camera=lens.position){
    if(!(range>0 && opacity>0))return;
    radius=range;
    view.setFromProjectionMatrix(matrix.multiplyMatrices(lens.projectionMatrix,lens.matrixWorldInverse));
    for(const root of stage.children)select(root);
    if(!scene.children.length)return;
    const shadows=volume.environment.floorShadows;
    const edges=deckShadow(camera);
    if(edges)for(let i=0;i<4;i++){
      const {normal:n,constant}=edges[i];
      uniforms.deckEdges.value[i].set(n.x,n.y,n.z,constant);
    }else uniforms.deckEdges.value[0].set(0,0,0,-1);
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
