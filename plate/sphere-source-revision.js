import {usesTerrainDrawRange} from './terrain-preview.js';

// Native source state can change between physics ticks. In particular,
// refreshed cabinet textures, rebuilt terrain and the independent star clock
// all affect a stationary camera. Compare the prepared scene by identity and
// value, without a digest collision or a readback from the displayed frame.
export function createSphereSourceRevision(T){
  // Revisit mutable fields even on a stationary tick. Keep the prior scalars
  // and identities in place so repeated views don't allocate, spread and
  // compare a second array containing every matrix in the scene.
  const values=[],geometries=new WeakMap(),materials=new WeakMap();
  let cursor=0,scan=0,revision=0,changed=false,valid=false,reusable=true;
  function track(value){
    if(values[cursor]!==value){values[cursor]=value;changed=true;}
    cursor++;
  }
  function elements(array){
    for(let i=0;i<array.length;i++)track(array[i]);
  }
  function uniform(v){
    if(v==null || typeof v!=='object'){track(v);return;}
    if(v.isTexture){
      track(v);track(v.version);track(v.matrixAutoUpdate);elements(v.matrix.elements);
      track(v.offset.x);track(v.offset.y);track(v.repeat.x);track(v.repeat.y);
      track(v.center.x);track(v.center.y);track(v.rotation);
      if(v.isVideoTexture || v.isRenderTargetTexture)reusable=false;
    }else if(v.isColor){track(v.r);track(v.g);track(v.b);}
    else if(v.isMatrix3 || v.isMatrix4)elements(v.elements);
    else if(v.isVector2 || v.isVector3 || v.isVector4 || v.isQuaternion){
      track(v.x);track(v.y);if(!v.isVector2)track(v.z);
      if(v.isVector4 || v.isQuaternion)track(v.w);
    }else if(Array.isArray(v) || ArrayBuffer.isView(v)){
      track(v.length);for(const entry of v)uniform(entry);
    }else changed=true;
  }
  function material(m){
    track(m);
    if(materials.get(m)===scan)return;
    materials.set(m,scan);
    track(m.version);track(m.visible);track(m.opacity);track(m.transparent);track(m.side);
    track(m.depthTest);track(m.depthWrite);track(m.colorWrite);track(m.alphaTest);track(m.emissiveIntensity);
    track(m.roughness);track(m.metalness);track(m.rotation);track(m.size);track(m.linewidth);track(m.vertexColors);
    uniform(m.color);uniform(m.emissive);uniform(m.map);uniform(m.alphaMap);uniform(m.normalMap);
    if(m.uniforms)for(const name of Object.keys(m.uniforms)){track(name);uniform(m.uniforms[name].value);}
  }
  function geometry(g){
    if(geometries.get(g)===scan)return;
    geometries.set(g,scan);
    track(g.drawRange.start);track(g.drawRange.count);track(g.index);track(g.index?.version);
    for(const name in g.attributes){
      const a=g.attributes[name],source=a.isInterleavedBufferAttribute?a.data:a;
      track(name);track(a);track(source);track(source.version);
    }
    track(g.groups.length);
    for(const group of g.groups){track(group.start);track(group.count);track(group.materialIndex);}
  }
  function inspect(o){
    if(!o.geometry && !o.isLight)return;
    track(o);track(o.layers.mask);track(o.renderOrder);elements(o.matrixWorld.elements);
    track(o.material);track(o.geometry);
    if(o.isLight){uniform(o.color);uniform(o.groundColor);track(o.intensity);}
    if(o.isInstancedMesh){
      track(o.count);track(o.instanceMatrix);track(o.instanceMatrix.version);
      track(o.instanceColor);track(o.instanceColor?.version);
    }
    if(o.isSkinnedMesh || o.morphTargetInfluences?.length ||
        (o.onBeforeRender!==T.Object3D.prototype.onBeforeRender || o.onAfterRender!==T.Object3D.prototype.onAfterRender) &&
        !usesTerrainDrawRange(o))reusable=false;
    if(o.geometry)geometry(o.geometry);
    if(Array.isArray(o.material)){track(o.material.length);for(const m of o.material)material(m);}
    else if(o.material)material(o.material);
  }
  function planes(list){
    track(list.length);
    for(const p of list){track(p.normal.x);track(p.normal.y);track(p.normal.z);track(p.constant);}
  }
  return (scene,tick,volume)=>{
    const previousLength=values.length;
    cursor=0;scan++;changed=!valid;valid=false;reusable=true;
    track(tick);uniform(scene.background);
    if(scene.fog){uniform(scene.fog.color);track(scene.fog.near);track(scene.fog.far);track(scene.fog.density);}
    scene.updateMatrixWorld();
    scene.traverseVisible(inspect);
    track(volume.origin.x);track(volume.origin.y);track(volume.origin.z);
    const world=volume.environment??volume;
    planes(world.planes);track(world.floorShadows.length);
    for(const list of world.floorShadows)planes(list);
    track(volume.starShadows?.length??0);
    if(volume.starShadows)for(const list of volume.starShadows)planes(list);
    if(changed || !reusable || cursor!==previousLength)revision++;
    // A dynamic draw may change its pixels without changing the tracked fields.
    // The first subsequent clean draw must replace that image as well.
    values.length=cursor;valid=reusable;
    return revision;
  };
}
