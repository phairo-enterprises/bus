import {usesTerrainDrawRange} from './terrain-preview.js';

// Native source state can change between physics ticks. In particular,
// refreshed cabinet textures, rebuilt terrain and the independent star clock
// all affect a stationary camera. Compare the prepared scene by identity and
// value, without a digest collision or a readback from the displayed frame.
export function createSphereSourceRevision(T){
  let previous=[],revision=0;
  return (scene,tick,volume)=>{
    const values=[tick],geometries=new Set(),materials=new Set();
    let reusable=true;
    function uniform(v){
      if(v==null || typeof v!=='object'){values.push(v);return;}
      if(v.isTexture){
        values.push(v,v.version,v.matrixAutoUpdate,...v.matrix.elements,v.offset.x,v.offset.y,v.repeat.x,v.repeat.y,v.center.x,v.center.y,v.rotation);
        if(v.isVideoTexture || v.isRenderTargetTexture)reusable=false;
      }else if(v.isColor)values.push(v.r,v.g,v.b);
      else if(v.isVector2 || v.isVector3 || v.isVector4 || v.isQuaternion || v.isMatrix3 || v.isMatrix4)values.push(...v.toArray());
      else if(Array.isArray(v) || ArrayBuffer.isView(v)){values.push(v.length);for(const entry of v)uniform(entry);}
      else reusable=false;
    }
    function material(m){
      if(materials.has(m))return;
      materials.add(m);
      values.push(m,m.version,m.visible,m.opacity,m.transparent,m.side,m.depthTest,m.depthWrite,m.colorWrite,
        m.alphaTest,m.emissiveIntensity,m.roughness,m.metalness,m.rotation,m.size,m.linewidth,m.vertexColors);
      for(const v of [m.color,m.emissive,m.map,m.alphaMap,m.normalMap])uniform(v);
      if(m.uniforms)for(const u of Object.values(m.uniforms))uniform(u.value);
    }
    function geometry(g){
      if(geometries.has(g))return;
      geometries.add(g);
      values.push(g,g.drawRange.start,g.drawRange.count,g.index,g.index?.version);
      for(const a of Object.values(g.attributes))values.push(a,a.isInterleavedBufferAttribute?a.data.version:a.version);
      for(const group of g.groups)values.push(group.start,group.count,group.materialIndex);
    }
    uniform(scene.background);
    if(scene.fog){uniform(scene.fog.color);values.push(scene.fog.near,scene.fog.far,scene.fog.density);}
    scene.updateMatrixWorld();
    scene.traverseVisible(o=>{
      if(!o.geometry && !o.isLight)return;
      values.push(o,o.layers.mask,o.renderOrder,...o.matrixWorld.elements,o.material,o.geometry);
      if(o.isLight){uniform(o.color);uniform(o.groundColor);values.push(o.intensity);}
      if(o.isInstancedMesh)values.push(o.count,o.instanceMatrix.version,o.instanceColor?.version);
      if(o.isSkinnedMesh || o.morphTargetInfluences?.length ||
          (o.onBeforeRender!==T.Object3D.prototype.onBeforeRender || o.onAfterRender!==T.Object3D.prototype.onAfterRender) &&
          !usesTerrainDrawRange(o))reusable=false;
      if(o.geometry)geometry(o.geometry);
      if(o.material)for(const m of Array.isArray(o.material)?o.material:[o.material]){values.push(m);material(m);}
    });
    values.push(volume.origin.x,volume.origin.y,volume.origin.z);
    const world=volume.environment??volume;
    for(const planes of [world.planes,...world.floorShadows,...(volume.starShadows??[])]){
      values.push(planes.length);
      for(const p of planes)values.push(p.normal.x,p.normal.y,p.normal.z,p.constant);
    }
    if(!reusable || values.length!==previous.length || values.some((v,i)=>v!==previous[i]))revision++;
    previous=values;
    return revision;
  };
}
