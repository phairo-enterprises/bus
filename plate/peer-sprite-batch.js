// A stock r128 billboard uses the view matrix only to transform its origin.
// Keep the per-sprite matrix product in exactly the same CPU order as r128.
const source='vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );';
const byDepth=(a,b)=>a.z-b.z || a.object.id-b.object.id;
export function createPeerSpriteBatch(T,renderer,admitted){
  // r128 recreates capabilities and render lists on context restoration.
  function deviceReady(){
    const caps=renderer.capabilities;
    return caps?.isWebGL2 && caps.precision==='highp' && !caps.logarithmicDepthBuffer && caps.maxAttributes>=6 &&
      typeof renderer.renderLists?.get==='function' && typeof renderer.renderBufferDirect==='function' &&
      T.ShaderLib?.sprite?.vertexShader?.includes(source);
  }
  if(T.REVISION!=='128' || !deviceReady())return;
  const view=new T.Matrix4(),projection=new T.Matrix4(),point=new T.Vector3(),hidden={visible:false};
  const base=T.Object3D.prototype,groups=new Map();
  function supported(scene,camera,layer,replay){
    return !scene.overrideMaterial && scene.autoUpdate===false && scene.onBeforeRender===base.onBeforeRender &&
      scene.onAfterRender===base.onAfterRender && !renderer.shadowMap?.enabled && !renderer.xr?.isPresenting &&
      renderer.sortObjects && camera.isPerspectiveCamera && !camera.isArrayCamera &&
      (camera.layers.mask===layer || (replay && camera.layers.mask===replay)) && deviceReady();
  }
  let mesh,sourceGeometry,origins,run,material,primary=1,rim=0,active=false,retiring=false;
  function eligible(o,m){
    const body=o.parent;
    return o.isSprite && o.constructor===T.Sprite && !o.isInstancedMesh && !o.children.length && body?.visible && body.userData?.plateOccupant &&
      !body.userData.plateOccupant.ghost && body.children[0]===o && !o.userData.peerLabel && o.visible &&
      o.onBeforeRender===base.onBeforeRender && o.onAfterRender===base.onAfterRender &&
      !o.customDepthMaterial && !o.customDistanceMaterial && o.center.x===.5 && o.center.y===.5 && m===o.material;
  }
  function standard(m,g){
    return !g.isInstancedBufferGeometry && !g.attributes.instanceMatrix && !g.attributes.peerViewOrigin && !g.groups.length &&
      g.drawRange.start===0 && g.drawRange.count===Infinity && g.index?.count===6 &&
      g.attributes.position?.count===4 && g.attributes.uv?.count===4 &&
      m.constructor===T.SpriteMaterial && m.visible && m.map && !m.transparent &&
      m.map.isCanvasTexture && !m.map.onUpdate && m.blending===T.NormalBlending && m.side===T.FrontSide &&
      (m.alphaTest===0 || m.alphaTest===.25) && m.opacity===1 && m.depthWrite && m.depthTest && m.depthFunc===T.LessEqualDepth &&
      !m.alphaMap && !m.stencilWrite && !m.polygonOffset && m.sizeAttenuation && m.rotation===0 &&
      !m.onBeforeRender && !m.onAfterRender && m.onBuild===T.Material.prototype.onBuild &&
      (!m.precision || m.precision==='highp') && admitted(m);
  }
  function releaseGeometry(){
    if(!mesh)return;
    // The stock sprite owns the quad. Release only the extra instance buffer.
    const g=mesh.geometry;
    mesh=sourceGeometry=origins=null;
    g.setIndex(null);g.deleteAttribute('position');g.deleteAttribute('uv');
    g.dispose();
  }
  function plan(opaque,scene,camera,minimumRun=2,field){
    const layer=field?camera.layers.mask:1;
    // A partial rim can only follow a live near plan. Never resurrect a
    // released carrier when a callback disposed the pass during the crop.
    if(field && layer!==field.near && (layer!==field.rim || !mesh || !run || primary!==field.near))return;
    if(active || opaque.length<2 || !supported(scene,camera,layer))return;
    primary=layer;rim=field && layer===field.near?field.rim:0;
    run=material=null;groups.clear();
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    for(const item of opaque){
      const {object:o,material:m}=item;
      if(field){
        const layers=item.spanning?field.near|field.rim:field.near;
        if(!item.near || item.original!==field.near || item.layers!==layers || !(layers&layer))continue;
      }else if(item.near || item.layers!==1)continue;
      if(!eligible(o,m))continue;
      let list=groups.get(m);
      if(list===undefined)groups.set(m,list=standard(m,o.geometry)?[]:null);
      if(!list)continue;
      item.z=point.setFromMatrixPosition(o.matrixWorld).applyMatrix4(projection).z;
      if(!Number.isFinite(item.z))continue;
      list.push(item);
      if(!run || list.length>run.length){run=list;material=m;}
    }
    if(!run || run.length<minimumRun)return;
    run.sort(byDepth);
    const first=run[0].object;
    if(!mesh || origins.count<run.length || sourceGeometry!==first.geometry){
      releaseGeometry();
      sourceGeometry=first.geometry;
      const geometry=new T.InstancedBufferGeometry();
      geometry.setIndex(sourceGeometry.index);
      geometry.setAttribute('position',sourceGeometry.attributes.position);
      geometry.setAttribute('uv',sourceGeometry.attributes.uv);
      origins=new T.InstancedBufferAttribute(new Float32Array(3*Math.max(100,run.length)),3);
      origins.setUsage(T.DynamicDrawUsage);
      geometry.setAttribute('peerViewOrigin',origins);
      mesh=new T.Mesh(geometry,hidden);
      mesh.isSprite=true;mesh.isMesh=false;mesh.frustumCulled=false;
      mesh.matrixAutoUpdate=false;mesh.center=first.center;
    }
    mesh.geometry.instanceCount=run.length;
    // Only a complete run crossing the near boundary can repeat on the rim.
    if(rim && !run.every(item=>item.spanning))rim=0;
    mesh.layers.mask=primary|rim;
    const buffer=origins.array;
    let changed=false;
    for(let i=0;i<run.length;i++){
      const m=view.multiplyMatrices(camera.matrixWorldInverse,run[i].object.matrixWorld).elements;
      if(Math.fround(m[15])!==1){if(changed)origins.needsUpdate=true;return;}
      for(let j=0;j<3;j++){
        const at=3*i+j,value=Math.fround(m[12+j]);
        if(!Number.isFinite(value)){
          if(changed)origins.needsUpdate=true;
          return;
        }
        if(!Object.is(buffer[at],value)){buffer[at]=value;changed=true;}
      }
    }
    if(changed)origins.needsUpdate=true;
    return draw;
  }
  function matches(list,first,camera){
    if(!Array.isArray(list) || !standard(material,sourceGeometry) ||
      mesh.geometry.index!==sourceGeometry.index || mesh.geometry.attributes.position!==sourceGeometry.attributes.position ||
      mesh.geometry.attributes.uv!==sourceGeometry.attributes.uv)return false;
    let start=0;
    while(start<list.length && list[start]?.object!==first){
      if(!list[start]?.object)return false;
      start++;
    }
    if(start+run.length>list.length)return false;
    const scale=first.matrixWorld.elements,buffer=origins.array;
    for(let i=0;i<run.length;i++){
      const slot=list[start+i],o=run[i].object;
      const layers=primary===1?1:run[i].layers;
      if(slot?.object!==o || slot.id!==undefined && slot.id!==o.id || slot.group || slot.material!==material ||
        slot.geometry!==sourceGeometry || o.geometry!==sourceGeometry || o.layers.mask!==layers ||
        !(layers&camera.layers.mask) || !eligible(o,material))return false;
      const e=o.matrixWorld.elements;
      for(let j=0;j<12;j++)if(!Object.is(e[j],scale[j]))return false;
      view.multiplyMatrices(camera.matrixWorldInverse,o.matrixWorld);
      if(Math.fround(view.elements[15])!==1)return false;
      for(let j=0;j<3;j++)if(!Object.is(Math.fround(view.elements[12+j]),buffer[i*3+j]))return false;
    }
    return true;
  }
  function draw(scene,camera,submit){
    if(active || !mesh || !run || !material || mesh.geometry.instanceCount!==run.length ||
       !supported(scene,camera,primary,rim))return submit(scene,camera);
    const emit=renderer.renderBufferDirect;
    const first=run[0].object,roots=scene.children;
    let next=0;
    // A hidden material uploads the view origins during projectObject,
    // without adding the carrier itself to either sorted draw list.
    roots.push(mesh);mesh.parent=scene;
    renderer.renderBufferDirect=function(lens,target,g,m,o,group){
      if(target===scene && lens===camera && m===material && g===sourceGeometry && !group){
        if(next && next<run.length && run[next].object===o){next++;return;}
        // Compare with the final sorted render list after all culling and
        // crop-specific layer choices. Never batch across an intervening draw.
        if(!next && !retiring && o===first && matches(renderer.renderLists.get(scene,0)?.opaque,first,lens)){
          next=1;
          mesh.center=o.center;
          mesh.matrixWorld.copy(o.matrixWorld);
          mesh.modelViewMatrix.copy(o.modelViewMatrix);
          mesh.normalMatrix.copy(o.normalMatrix);
          return emit.call(this,lens,target,mesh.geometry,m,mesh,group);
        }
      }
      return emit.call(this,lens,target,g,m,o,group);
    };
    active=true;
    try{return submit(scene,camera);}
    finally{
      active=false;renderer.renderBufferDirect=emit;
      const i=roots.lastIndexOf(mesh);
      if(i>=0)roots.splice(i,1);
      mesh.parent=null;
      if(retiring)dispose();
    }
  }
  function dispose(){
    // A render callback may release the pass before the carrier is unlinked.
    if(active){retiring=true;return;}
    retiring=false;groups.clear();run=material=null;
    releaseGeometry();
  }
  return {
    plan,
    compile(shader,m){
      // WebGL 2 reports instance zero for an ordinary draw. Keep the stock
      // uniform for the first sprite and share the existing warm program.
      if(m.isSpriteMaterial && !shader.instancing && deviceReady() && shader.vertexShader.includes(source))
        shader.vertexShader='attribute vec3 peerViewOrigin;\n'+shader.vertexShader.replace(source,
          source+'\nif(gl_InstanceID>0)mvPosition=vec4(peerViewOrigin,1.0);');
    },
    end(){if(!active){groups.clear();run=material=null;}},
    dispose,
    allocations(visit){if(mesh)visit.buffer('geometry',origins.array);}
  };
}
