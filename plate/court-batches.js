// Keep the same plate objects for collision, visibility, LOD, picking and the
// map. Merge only immutable opaque triangle data at the point of submission.
// Eye faces and display passes can select different subsets of that data.
export function createCourtBatches(T,stage){
  const groups=[],writers=new WeakMap(),clip=new T.Frustum(),vp=new T.Matrix4();
  const proxies=new WeakMap();
  const point=new T.Vector3(),normal=new T.Matrix3();
  const identity=new T.Matrix4(),translation=new T.Matrix4(),view=new T.Matrix4();
  const markMaterials=new WeakMap();
  // Markings use translation-only transforms. Preserve the two independently
  // rounded translations of the original distance shader. Pre-adding the
  // world offset to Float32 positions moves thin edges in a distant cube face.
  function markWriter(source){
    let material=markMaterials.get(source);
    if(!material){
      material=source.clone();
      material.extensions=source.extensions;
      material.onBeforeCompile=(shader,renderer)=>{
        source.onBeforeCompile(shader,renderer);
        shader.vertexShader='attribute vec3 markWorld;\nattribute vec3 markView;\n'+shader.vertexShader
          .replace('#include <project_vertex>',`
mat4 lens = modelViewMatrix;
lens[3] = vec4(markView, 1.0);
vec4 mvPosition = lens * vec4(transformed, 1.0);
gl_Position = projectionMatrix * mvPosition;`)
          .replace('#include <worldpos_vertex>',`
mat4 world = modelMatrix;
world[3] = vec4(markWorld, 1.0);
vec4 worldPosition = world * vec4(transformed, 1.0);`);
      };
      markMaterials.set(source,material);
      source.addEventListener('dispose',()=>{material.dispose();markMaterials.delete(source);});
    }
    material.referencePosition=source.referencePosition;
    material.farDistance=source.farDistance;material.nearDistance=source.nearDistance;
    if(material.side!==source.side){material.side=source.side;material.needsUpdate=true;}
    return material;
  }
  const ordinary=attr=>!attr || !attr.normalized && !attr.isInterleavedBufferAttribute && !attr.isGLBufferAttribute &&
    !attr.isFloat16BufferAttribute && attr.itemSize===3;
  const plain=mesh=>mesh.onBeforeRender===T.Object3D.prototype.onBeforeRender &&
    mesh.onAfterRender===T.Object3D.prototype.onAfterRender;
  const opaque=m=>m.visible && !m.transparent && m.depthWrite && m.opacity===1 && !m.wireframe &&
    !m.lightMap && !m.aoMap && !m.specularMap && !m.envMap && !m.normalMap && !m.bumpMap && !m.roughnessMap &&
    !m.metalnessMap && !m.emissiveMap && !m.polygonOffset && !m.map && !m.alphaMap && !m.displacementMap &&
    !m.alphaTest && !m.vertexTangents;
  // Link the current depth proxy and the mounted tile slot once. A proxy
  // can arrive before its tile or outlive a detach, and an older proxy
  // can still be in a face list after its replacement.
  function writerFor(object){
    let link=writers.get(object);
    if(!link){link={proxy:null,part:null};writers.set(object,link);}
    return link;
  }
  function writer(object,proxy){
    const link=writerFor(object);
    link.proxy=proxy;proxies.set(proxy,link);
  }
  function remove(object){
    const link=writers.get(object);
    if(link)link.proxy=null;
  }
  function register(group,active){
    for(const part of group.parts){
      if(active){
        part.writer=writerFor(part.object);
        part.writer.part=part;
      }else if(part.writer){
        if(part.writer.part===part)part.writer.part=null;
        part.writer=null;
      }
    }
  }
  function clear(){
    for(const group of groups){register(group,false);group.mesh.geometry.dispose();}
    groups.length=0;
  }
  function build(){
    clear();
    stage.updateWorldMatrix(true,true);
    collect(stage.children,groups);
    for(const group of groups)register(group,true);
  }
  // Retain the static courtyard buffer on boundary crossings. A tile owns
  // its packed buffers for as long as the original meshes are cached.
  function attach(roots,own,cached){
    const tile=cached??[];
    if(!cached){
      for(const root of roots)root.updateWorldMatrix(true,false);
      collect(roots,tile);
      for(const {mesh} of tile)own(mesh.geometry);
    }
    for(const group of tile)register(group,true);
    groups.push(...tile);
    return tile;
  }
  function detach(tile){
    for(const group of tile){
      const at=groups.indexOf(group);
      if(at!==-1){register(group,false);groups.splice(at,1);}
    }
  }
  function collect(roots,target){
    if(!stage.matrixWorld.equals(identity))return;
    const families=new Map(),marks=new Map();
    for(const mesh of roots){
      if(!mesh.isMesh || mesh.children.length || mesh.isSkinnedMesh || mesh.isInstancedMesh ||
          mesh.previewRange || mesh.glassLod ||
          !(mesh.userData.staticGround || mesh.userData.nookTrackCell || mesh.userData.plateId))continue;
      const {material:m,geometry:g}=mesh;
      const mark=mesh.terrainMarking || mesh.userData.spiralBoard;
      if(mark && !translation.makeTranslation(mesh.position.x,mesh.position.y,mesh.position.z).equals(mesh.matrixWorld))continue;
      if(!plain(mesh) || Object.keys(g.morphAttributes).length || mesh.renderOrder ||
          !ordinary(g.attributes.position) || !ordinary(g.attributes.normal) || !ordinary(g.attributes.color) ||
          !(m.isMeshStandardMaterial || m.isMeshBasicMaterial) || !opaque(m) ||
          !g.index || !g.attributes.position || !mark && !g.attributes.normal || mesh.matrixWorld.determinant()<=0 ||
          (m.vertexColors && g.attributes.color?.itemSize!==3) || g.drawRange.start!==0 || g.drawRange.count<g.index.count)continue;
      const family=mark?marks:families;
      if(!family.has(m))family.set(m,[]);
      family.get(m).push(mesh);
    }
    for(const family of [families,marks])for(const [material,members] of family){
      const mark=family===marks;
      if(members.length<3)continue;
      const parts=[];
      let count=0,capacity=0;
      for(const object of members){
        const {geometry,geometry:{index,attributes:{position,normal,color}}}=object;
        const coarse=object.reliefLod?.geometry;
        // A coarse track can draw a prefix of the exact same vertices.
        const prefix=coarse && coarse.attributes.position===position && coarse.index?.array.buffer===index.array.buffer &&
          coarse.index.array.byteOffset===index.array.byteOffset && coarse.index.count<=index.count?coarse:null;
        parts.push({object,geometry,index,position,normal,color,prefix,prefixIndex:prefix?.index,prefixVersion:prefix?.index.version,base:count,matrix:object.matrixWorld.clone(),
          iv:index.version,pv:position.version,nv:normal?.version,cv:color?.version});
        count+=position.count;capacity+=index.count;
      }
      const geometry=new T.BufferGeometry(),Index=count>65535?Uint32Array:Uint16Array;
      const vertices=new Float32Array(count*3),directions=new Float32Array(count*3);
      const colors=!mark && material.vertexColors?new Float32Array(count*3):null;
      for(const part of parts){
        const {base,matrix,index,position}=part;
        if(mark){
          vertices.set(position.array,3*base);
          point.setFromMatrixPosition(matrix);
          for(let j=0;j<position.count;j++)point.toArray(directions,3*(base+j));
        }else{
          normal.getNormalMatrix(matrix);
          for(let j=0;j<position.count;j++){
            point.fromBufferAttribute(position,j).applyMatrix4(matrix).toArray(vertices,3*(base+j));
            point.fromBufferAttribute(part.normal,j).applyNormalMatrix(normal).toArray(directions,3*(base+j));
            if(colors)point.fromBufferAttribute(part.color,j).toArray(colors,3*(base+j));
          }
        }
        part.indices=new Index(index.count);
        for(let j=0;j<index.count;j++)part.indices[j]=base+index.getX(j);
      }
      geometry.setAttribute('position',new T.BufferAttribute(vertices,3));
      geometry.setAttribute(mark?'markWorld':'normal',new T.BufferAttribute(directions,3));
      if(mark)geometry.setAttribute('markView',new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage));
      if(colors)geometry.setAttribute('color',new T.BufferAttribute(colors,3));
      geometry.setIndex(new T.BufferAttribute(new Index(capacity),1).setUsage(T.DynamicDrawUsage));
      const mesh=new T.Mesh(geometry,material);
      mesh.matrixAutoUpdate=false;mesh.frustumCulled=false;
      mesh.name=mark?'Eye terrain markings':'Resident court surfaces';
      const group={mesh,mark,parts,candidates:[],material,selected:[],sources:[],last:[]};
      for(const part of parts)part.group=group;
      target.push(group);
    }
  }
  function eligible(part,object){
    const g=object.geometry;
    return (g===part.geometry || g===part.prefix) && object.matrixWorld.equals(part.matrix) &&
      g.attributes.position===part.position && part.pv===part.position.version &&
      g.attributes.normal===part.normal && part.nv===part.normal?.version &&
      g.attributes.color===part.color && part.cv===part.color?.version &&
      (g.index===part.index || g===part.prefix && g.index===part.prefixIndex && g.index.version===part.prefixVersion) && part.iv===part.index.version &&
      g.drawRange.start===0 && g.drawRange.count>=g.index.count;
  }
  // Three r128 clears a partial range only after bufferSubData returns.
  // Merge pending writes across skipped or interrupted submissions. Initial
  // allocations still copy the entire buffer, including inactive vertices.
  function updateSpan(attribute,start,end){
    const range=attribute.updateRange;
    if(range.count>=0){
      end=Math.max(end,range.offset+range.count);
      start=Math.min(start,range.offset);
    }
    range.offset=start;range.count=end-start;
    attribute.needsUpdate=true;
  }
  function draw(scene,camera,submit,depth=false){
    if(!groups.length || !depth && (scene!==stage.parent || !(camera.layers.mask&1) || !stage.visible || scene.overrideMaterial) ||
        !stage.matrixWorld.equals(identity))return submit(scene,camera);
    const root=depth?scene:stage,children=root.children,start=children.length;
    const touched=[];
    let frustumReady=false;
    try{
      // The depth camera supplies a different, already culled set of
      // writers on each face. A parent reference alone does not admit a mesh.
      if(depth)for(const child of children){
        const link=proxies.get(child),part=link?.part;
        if(part && link.proxy===child){
          const group=part.group;
          if(!group.candidates.length)touched.push(group);
          group.candidates.push(part);
        }
      }
      for(const group of groups){
        const {mesh,mark,material,parts,selected,sources,last}=group;
        // Display markings have their own pass. Later glass submissions
        // suppress opaque layers, often leaving no batchable object at all.
        if(depth?group.candidates.length<2:mark)continue;
        for(const part of depth?group.candidates:parts){
          const object=part.object,source=depth?part.writer.proxy:object;
          if(!source?.visible || !source.layers.test(camera.layers))continue;
          if(!selected.length && (!opaque(material) ||
              !mark && Boolean(material.vertexColors)!==Boolean(mesh.geometry.attributes.color)))break;
          if(object.parent!==stage || object.renderOrder || object.children.length || !plain(object) ||
              object.material!==material || depth && source.parent!==root || !eligible(part,source))continue;
          if(source.frustumCulled){
            if(!frustumReady){
              clip.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
              frustumReady=true;
            }
            if(!clip.intersectsObject(source))continue;
          }
          if(depth && (!source.material.isMeshDistanceMaterial || source.material.side!==material.side))continue;
          if(mark && sources.length && source.material!==sources[0].material)continue;
          if(!depth && !selected.length)touched.push(group);
          selected.push(part);sources.push(source);
        }
        if(selected.length<2)continue;
        const index=mesh.geometry.index,origins=mesh.geometry.attributes.markView;
        let first=-1,end=0,low=Infinity,high=0;
        for(let j=0;j<selected.length;j++){
          const part=selected[j],source=sources[j],length=source.geometry.index.count;
          if(mark){
            const start=3*part.base,stop=start+3*part.position.count;
            low=Math.min(low,start);high=Math.max(high,stop);
            const lens=view.multiplyMatrices(camera.matrixWorldInverse,part.matrix).elements;
            const x=lens[12],y=lens[13],z=lens[14],values=origins.array;
            for(let k=start;k<stop;k+=3){
              values[k]=x;values[k+1]=y;values[k+2]=z;
            }
          }
          // A count change can shift every later index, even with the same
          // members. Copy from the first changed part through the new end.
          if(first<0 && (part!==last[j] || part.lastCount!==length))first=end;
          last[j]=part;part.lastCount=length;
          if(first>=0)index.array.set(length===part.indices.length?part.indices:part.indices.subarray(0,length),end);
          end+=length;
          source.visible=false;
        }
        if(first>=0 || last.length!==selected.length){
          updateSpan(index,Math.max(0,first),end);
          mesh.geometry.setDrawRange(0,end);
        }
        last.length=selected.length;
        mesh.layers.mask=camera.layers.mask;
        if(mark)updateSpan(origins,low,high);
        mesh.material=mark?markWriter(sources[0].material):depth?sources[0].material:material;
        mesh.parent=root;children.push(mesh);
      }
      return submit(scene,camera);
    }finally{
      children.length=start;
      for(const {mesh,selected,sources,candidates} of touched){
        if(selected.length>=2)for(const source of sources)source.visible=true;
        mesh.parent=null;selected.length=sources.length=candidates.length=0;
      }
    }
  }
  return {build,clear,attach,detach,draw,writer,remove};
}
