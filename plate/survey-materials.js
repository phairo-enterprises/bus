import {finishData as data} from './recovered-finishes.js';
import {survey} from './recovered-blocks.js';

const raw=base64=>Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
let restored;
const resident=new WeakMap();
function compile(scene){
  if(restored)return restored;
  if(data.revision!==survey.revision||data.ground!==scene.digest)throw Error('Surface data belongs to a different survey.');
  const lookup=new DataView(raw(data.face).buffer);
  const uv=new Float32Array(raw(data.texCoords).buffer),colors=new Float32Array(raw(data.tint).buffer);
  const count=scene.parts.length*survey.faces.length;
  if(lookup.byteLength!==5*count)throw Error('Incomplete surface registry');
  const sizes=new Uint32Array(data.images.length);
  for(let j=0;j<count;j++)sizes[lookup.getUint8(j*5)]++;
  const batches=data.images.map((src,i)=>({src,name:data.names[i],index:0,
    points:new Float32Array(9*sizes[i]),uvs:new Float32Array(6*sizes[i]),rgb:new Float32Array(9*sizes[i])}));
  let offset=0;
  for(const {points} of scene.parts){
    for(const face of survey.faces){
      const a=batches[lookup.getUint8(offset)],f=a.index++;
      const tex=lookup.getUint16(offset+1,true)*6,tint=lookup.getUint16(offset+3,true)*3;
      offset+=5;
      a.uvs.set(uv.subarray(tex,tex+6),f*6);
      for(let c=0;c<3;c++){
        const [x,y,z]=points[face[c]],p=f*9+c*3;
        a.points[p]=x;a.points[p+1]=-y;a.points[p+2]=z;
        // The reconstruction encodes tints as pow(displayTint,2.2). MAX
        // stores display values on its basic unlit surface pass.
        for(let k=0;k<3;k++)a.rgb[p+k]=Math.pow(colors[tint+k],1/2.2);
      }
    }
  }
  restored=batches;
  return batches;
}

export function mountSurveyFinishes(T,stage,own,scene,loader=new T.TextureLoader()){
  // Both clipped halves of the exhibit belong to one transient owner.
  // Share the geometry, material and in-flight texture until map disposal.
  const current=resident.get(own);
  if(current?.scene===scene && current.T===T){
    for(const source of current.meshes){
      const copy=source.clone(false);
      copy.userData=source.userData;
      stage.add(copy);
    }
    return;
  }
  const slot={scene,T,meshes:[]};
  for(const batch of compile(scene)){
    if(!batch.index)continue;
    const shape=own(new T.BufferGeometry());
    shape.setAttribute('position',new T.BufferAttribute(batch.points,3));
    shape.setAttribute('uv',new T.BufferAttribute(batch.uvs,2));
    shape.setAttribute('color',new T.BufferAttribute(batch.rgb,3));
    shape.computeVertexNormals();shape.computeBoundingSphere();
    const material=own(new T.MeshBasicMaterial({vertexColors:true}));
    const mesh=new T.Mesh(shape,material);
    mesh.name='Super S9 / '+batch.name;mesh.userData.staticGround=true;
    mesh.userData.surveySurface=true;
    let active=true;
    material.addEventListener('dispose',()=>{
      active=false;
      if(resident.get(own)===slot)resident.delete(own);
    });
    const texture=loader.load(new URL('./'+batch.src,import.meta.url).href,map=>{
      if(!active)return;
      map.flipY=false;
      map.wrapS=map.wrapT=T.RepeatWrapping;
      map.minFilter=T.LinearMipmapLinearFilter;
      map.magFilter=T.LinearFilter;
      map.needsUpdate=true;
      material.map=map;material.needsUpdate=true;
    },undefined,()=>{if(active)mesh.userData.missingTexture=batch.name;});
    own(texture);
    slot.meshes.push(mesh);
    stage.add(mesh);
  }
  resident.set(own,slot);
}
