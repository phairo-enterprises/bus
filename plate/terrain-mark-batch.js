export function installTerrainOrigins(batchMaterial,origins,count){
  batchMaterial.onBeforeCompile=shader=>{
    shader.uniforms.markOrigins={value:origins};
    shader.uniforms.markTexel={value:1/count};
    shader.vertexShader='uniform sampler2D markOrigins;\nuniform float markTexel;\nattribute float markSlot;\n'+
      shader.vertexShader.replace('#include <project_vertex>',`
mat4 markView=modelViewMatrix;
markView[3]=vec4(texture2D(markOrigins,vec2((markSlot+0.5)*markTexel,0.5)).xyz,1.0);
vec4 mvPosition=markView*vec4(transformed,1.0);
gl_Position=projectionMatrix*mvPosition;
`);
  };
}

// Field ownership, plate snapshots and visibility operate on individual treads.
// Only combine the opaque pieces admitted to this particular world submission.
export function createTerrainMarkBatch(T,stage,own,submit,allowUint32,maxTextureSize,roots=stage.children){
  const groups=new Map();
  for(const object of roots){
    if(!object.terrainMarking && !object.userData.spiralBoard)continue;
    const material=object.material;
    if(!groups.has(material))groups.set(material,[]);
    groups.get(material).push(object);
  }
  for(const sources of groups.values()){
    submit=createSurfaceBatch(T,stage,own,submit,allowUint32,maxTextureSize,sources);
  }
  return submit;
}

function createSurfaceBatch(T,stage,own,submit,allowUint32,maxTextureSize,sources){
  if(sources.length<2 || sources.length>maxTextureSize)return submit;
  const parts=[],material=sources[0].material,unitScale=new T.Vector3(1,1,1);
  let count=0,indexCount=0;
  for(const object of sources){
    const {geometry}=object,position=geometry.attributes.position;
    if(object.material!==material || object.children.length ||
       object.quaternion.w!==1 || !object.scale.equals(unitScale))continue;
    const index=geometry.index,length=index?.count??position.count;
    parts.push({object,geometry,position,version:position.version,index,indexVersion:index?.version,start:count,length,slot:parts.length});
    indexCount+=length;
    count+=position.count;
  }
  if(parts.length<2 || (count>65535 && !allowUint32))return submit;

  const geometry=own(new T.BufferGeometry()),vertices=new Float32Array(count*3);
  for(const part of parts)vertices.set(part.position.array,part.start*3);
  geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  const slots=new Float32Array(count),pixels=new Float32Array(parts.length*4);
  for(const part of parts)slots.fill(part.slot,part.start,part.start+part.position.count);
  geometry.setAttribute('markSlot',new T.BufferAttribute(slots,1));
  const indices=new T.BufferAttribute(count>65535?new Uint32Array(indexCount):new Uint16Array(indexCount),1).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(indices);
  const origins=own(new T.DataTexture(pixels,parts.length,1,T.RGBAFormat,T.FloatType));
  origins.needsUpdate=true;

  // Retain Three's separately rounded model-view translation in one texel per
  // tread. The authoring material remains the ordinary shader during capture.
  const batchMaterial=own(material.clone());
  material.terrainMarkBatch=batchMaterial;
  installTerrainOrigins(batchMaterial,origins,parts.length);
  const batch=new T.Mesh(geometry,batchMaterial);
  batch.name=sources[0].userData.spiralBoard?'Visible Dev Spiral boards':'Visible terrain markings';batch.visible=false;batch.frustumCulled=false;
  // Three raycasts invisible meshes. Picking belongs to the original treads.
  batch.raycast=()=>{};
  stage.add(batch);
  const frustum=new T.Frustum(),projection=new T.Matrix4(),sourceView=new T.Matrix4();
  const selected=[],last=[],originalRoots=stage.children;
  return function draw(scene,camera){
    if(scene!==stage.parent || !(camera.layers.mask&1) || !stage.visible || scene.overrideMaterial)return submit(scene,camera);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    // A cached field temporarily replaces some stage roots. The original
    // objects stay visible for picking and the separate survey camera.
    const admitted=stage.children===originalRoots?null:new Set(stage.children);
    for(const part of parts){
      const {object,position,geometry}=part;
      if(admitted && !admitted.has(object))continue;
      if(object.visible && object.layers.mask===1 && object.material===material &&
          object.geometry===geometry && geometry.attributes.position===position && position.version===part.version &&
          geometry.index===part.index && geometry.index?.version===part.indexVersion && geometry.drawRange.start===0 && geometry.drawRange.count>=part.length &&
          object.quaternion.w===1 && object.scale.equals(unitScale) && frustum.intersectsObject(object))selected.push(part);
    }
    try{
      if(selected.length<2)return submit(scene,camera);
      if(selected.length!==last.length || selected.some((part,i)=>part!==last[i])){
        let end=0;
        last.length=0;
        for(const part of selected){
          last.push(part);
          const sourceIndex=part.index?.array;
          for(let i=0;i<part.length;i++)indices.array[end++]=part.start+(sourceIndex?sourceIndex[i]:i);
        }
        indices.updateRange.count=end;indices.needsUpdate=true;geometry.setDrawRange(0,end);
      }
      let changed=false;
      for(const part of selected){
        sourceView.multiplyMatrices(camera.matrixWorldInverse,part.object.matrixWorld);
        const m=sourceView.elements,x=Math.fround(m[12]),y=Math.fround(m[13]),z=Math.fround(m[14]);
        if(part.x===x && part.y===y && part.z===z)continue;
        part.x=x;part.y=y;part.z=z;
        const offset=4*part.slot;
        pixels[offset]=x;pixels[offset+1]=y;pixels[offset+2]=z;changed=true;
      }
      if(changed)origins.needsUpdate=true;
      batchMaterial.colorWrite=material.colorWrite;batchMaterial.depthWrite=material.depthWrite;
      for(const part of selected)part.object.visible=false;
      batch.visible=true;
      return submit(scene,camera);
    }finally{
      if(batch.visible)for(const part of selected)part.object.visible=true;
      batch.visible=false;selected.length=0;
    }
  };
}
