import {plateFloorAt} from './tectonic-plates.js';
import {terrainPaint,enclosureColor,enclosureOpacity,tesseractLook} from './arcade-palette.js';
import {graphicsEdition,lightEnamelFacet} from './graphics-edition.js';
import {unitsPerMetre} from './community-geometry.js';

const preparedEditions={'4.0':new WeakMap(),'5.0':new WeakMap()};
const rangeCallbacks=new WeakMap();

// These callbacks select a subset of the existing indices. Replacing either
// callback invalidates the guarantee that vertices stay inside their box.
export function usesTerrainDrawRange(object){
  const pair=rangeCallbacks.get(object);
  return Boolean(pair && object.onBeforeRender===pair[0] && object.onAfterRender===pair[1]);
}

function firstPlaneAtOrAbove(faces,eye){
  let lo=0,hi=faces.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(faces[mid].plane<eye)lo=mid+1;
    else hi=mid;
  }
  return lo;
}

// Opposing parallel faces are ordered as a negative-facing suffix followed
// by a positive-facing prefix. One contiguous draw covers all front faces
// for any eye position, including an eye between two decks. The canonical
// index remains valid for raycasts and a panorama can use its own camera.
export function addTerrainPreviews(T,stage,own,batches) {
  const preparedBatches=preparedEditions[graphicsEdition()],facetColor=new T.Color();
  const materials=new Map(),viewport=new T.Vector4(),swatch=new T.Color();
  const normal=new T.Vector3(),edge=new T.Vector3();
  function attach(spec,material){
    // A stream change replaces the stage, but most preview tiles survive.
    // Each stage owns its GPU buffers while reusing immutable vertex bytes.
    const geometry=own(new T.BufferGeometry());
    for(const [name,attr] of Object.entries(spec.geometry.attributes))
      geometry.setAttribute(name,new T.BufferAttribute(attr.array,attr.itemSize,attr.normalized));
    geometry.setIndex(new T.BufferAttribute(spec.geometry.index.array,1));
    geometry.boundingBox=spec.geometry.boundingBox.clone();
    geometry.setDrawRange(0,spec.count);
    const mesh=new T.Mesh(geometry,material);
    mesh.position.copy(spec.center);
    mesh.userData.staticGround=true;mesh.userData.terrainPreview=true;
    if(spec.range){
      mesh.previewRange=spec.range;
      mesh.onBeforeRender=(renderer,scene,camera)=>{
        renderer.getCurrentViewport(viewport);
        const [start,count]=spec.range(camera,viewport.z,viewport.w);
        geometry.setDrawRange(start,count);
      };
      mesh.onAfterRender=()=>geometry.setDrawRange(0,spec.count);
      rangeCallbacks.set(mesh,[mesh.onBeforeRender,mesh.onAfterRender]);
    }
    stage.add(mesh);
  }
  for(const batch of batches){
    const {kind,plates}=batch;
    const enclosure=kind==='enclosure';
    if(!materials.has(enclosure)){
      const unlit=enclosure&&tesseractLook;
      const options=unlit?{vertexColors:true}:{vertexColors:true,roughness:.93,flatShading:true};
      if(enclosure)Object.assign(options,{transparent:true,opacity:tesseractLook?enclosureOpacity:.84,depthWrite:!tesseractLook});
      materials.set(enclosure,own(unlit?new T.MeshBasicMaterial(options):new T.MeshStandardMaterial(options)));
    }
    const material=materials.get(enclosure);
    if(preparedBatches.has(batch)){
      for(const spec of preparedBatches.get(batch))attach(spec,material);
      continue;
    }
    const specs=[];
    const split=!enclosure;
    const families=new Map();
    for(const p of plates){
      swatch.setHex(enclosure&&!tesseractLook?enclosureColor:terrainPaint(p));
      const top=[[p.minX,p.minZ],[p.minX,p.maxZ],[p.maxX,p.maxZ],[p.maxX,p.minZ]]
        .map(([x,z])=>[x,-plateFloorAt(p,x,z),z]);
      const bottom=top.map(([x,y,z])=>[x,y-p.thickness,z]);
      const flat=!p.gradeX&&!p.gradeZ;
      // The resident thin BoxGeometry takes its face values entirely from the
      // world lights. The resident cliff mesh also bakes darker edge strata.
      const cliff=p.thickness>=unitsPerMetre&&(!enclosure||tesseractLook);
      const add=(axis,positive,plane,a,b,c,d,shade)=>{
        facetColor.copy(swatch).multiplyScalar(shade);
        if(enclosure && tesseractLook){
          normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
          edge.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
          normal.cross(edge).normalize();
          lightEnamelFacet(facetColor,normal.x,normal.y,normal.z);
        }
        const family=split?axis:'solid';
        let data=families.get(family);
        if(!data){
          data={positions:[],colors:[],negative:[],positive:[],thickness:0};families.set(family,data);
        }
        const index=data.positions.length/3;
        data.positions.push(...a,...b,...c,...d);
        for(let i=0;i<4;i++)data.colors.push(facetColor.r,facetColor.g,facetColor.b);
        (positive?data.positive:data.negative).push({plane,index,top:-p.floor});
        data.thickness=Math.max(data.thickness,p.thickness);
      };
      add(flat?'y':'solid',true,top[0][1],...top,1);
      add(flat?'y':'solid',false,bottom[0][1],bottom[3],bottom[2],bottom[1],bottom[0],cliff?.53:1);
      add('x',false,p.minX,top[0],bottom[0],bottom[1],top[1],cliff?.74:1);
      add('z',true,p.maxZ,top[1],bottom[1],bottom[2],top[2],cliff?.74:1);
      add('x',true,p.maxX,top[2],bottom[2],bottom[3],top[3],cliff?.74:1);
      add('z',false,p.minZ,top[3],bottom[3],bottom[0],top[0],cliff?.74:1);
    }
    for(const [axis,data] of families){
      const {negative,positive,thickness}=data;
      negative.sort((a,b)=>a.plane-b.plane);
      positive.sort((a,b)=>a.plane-b.plane);
      const indices=[],faces=[...negative,...positive];
      const writeFace=({index:i})=>indices.push(i,i+1,i+2,i,i+2,i+3);
      for(const face of faces)writeFace(face);
      const canonicalCount=indices.length;
      // Far thin decks still need their vertical face when the eye sees the
      // slab edge-on. Pack that narrow elevation interval in a second range.
      const edgeFaces=kind==='deck'&&(axis==='x'||axis==='z')?
        faces.map(face=>({plane:face.top,index:face.index})).sort((a,b)=>a.plane-b.plane):null;
      if(edgeFaces)for(const face of edgeFaces)writeFace(face);
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(data.colors,3));
      geometry.setIndex(indices);geometry.setDrawRange(0,canonicalCount);
      geometry.computeVertexNormals();geometry.computeBoundingBox();
      const box=geometry.boundingBox.clone(),center=box.getCenter(new T.Vector3());
      geometry.translate(-center.x,-center.y,-center.z);
      const spec={geometry,center,count:canonicalCount};
      if(axis!=='solid'){
        const axisIndex={x:12,y:13,z:14}[axis],{min,max}=box;
        spec.range=(camera,width,height)=>{
          const eye=camera.matrixWorld.elements;
          if(edgeFaces){
            const m=camera.matrixWorldInverse.elements,p=camera.projectionMatrix.elements;
            const depth=-(m[14]+m[2]*(m[2]>0?max.x:min.x)+m[6]*(m[6]>0?max.y:min.y)+m[10]*(m[10]>0?max.z:min.z));
            const focal=Math.max(width*Math.abs(p[0]),height*Math.abs(p[5]))*.5;
            // Pitch can change clip W as well as clip Y. Require the full
            // projected side height below one pixel before omitting the edge.
            if(depth>thickness*(focal+Math.hypot(width,height)*.5*Math.abs(m[6]))){
              const first=firstPlaneAtOrAbove(edgeFaces,eye[13]);
              const end=firstPlaneAtOrAbove(edgeFaces,eye[13]+thickness+1e-6);
              return [canonicalCount+6*first,6*(end-first)];
            }
          }
          const first=firstPlaneAtOrAbove(negative,eye[axisIndex]);
          const last=negative.length+firstPlaneAtOrAbove(positive,eye[axisIndex]);
          return [6*first,6*(last-first)];
        };
      }
      specs.push(spec);attach(spec,material);
    }
    preparedBatches.set(batch,specs);
  }
}
