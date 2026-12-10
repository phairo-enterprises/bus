import {textureTriangle} from './canvas-panorama.js';
import {surveyExtrema,surveyPrimitiveIndices} from './primitive-proxy.js';

// Compensate the darkest enamel for the translucent projection on black glass.
// The curve preserves both black and white and does not recolor live textures.
function surveyPaint(color){
  const channel=c=>{c=Math.max(0,Math.min(1,c));return Math.round(255*(c+.50*Math.sqrt(c)*(1-c)));};
  return '#'+((channel(color.r)<<16)|(channel(color.g)<<8)|channel(color.b)).toString(16).padStart(6,'0');
}

const topologies=new WeakMap(),models=new WeakMap();

// Protect one connected face at each outer coordinate. A single pinned
// vertex can otherwise disappear when both neighbors collapse into its cell.
function silhouetteAnchors(positions,ids,step){
  const anchors=new Set();
  for(const offset of surveyExtrema(positions,ids).offsets){
    const face=offset-offset%step;
    for(let j=0;j<step && face+j<ids.length;j++)anchors.add(ids[face+j]);
  }
  return anchors;
}

// Collapse vertices of dense meshes into a local grid. Only triangles/lines
// connected in the original mesh can survive. Holes and gaps never become
// the six painted faces of an enclosing measurement box.
function topology(geometry,step,limit,T) {
  const positions=geometry.getAttribute('position'),indexBuffer=geometry.index;
  const positionVersion=positions.data?.version??positions.version;
  let record=topologies.get(geometry);
  if(!record || record.positions!==positions || record.index!==indexBuffer ||
      record.positionVersion!==positionVersion || record.indexVersion!==indexBuffer?.version){
    if(record && geometry.boundingBox)geometry.computeBoundingBox();
    record={positions,index:indexBuffer,positionVersion,indexVersion:indexBuffer?.version,variants:new Map()};
    topologies.set(geometry,record);
  }
  const variants=record.variants;
  const key=step+'/'+limit;
  if(variants.has(key))return variants.get(key);
  const indexed=indexBuffer?.array;
  const count=indexed?.length??positions.count;
  let ids=indexed??Array.from({length:count},(_,i)=>i);
  const primitive=step===3 && count>limit*step && surveyPrimitiveIndices(T,geometry,limit);
  if(primitive)ids=primitive;
  else if(count>limit*step){
    if(!geometry.boundingBox)geometry.computeBoundingBox();
    const {min,max}=geometry.boundingBox;
    const key='anchors/'+step;
    if(!variants.has(key))variants.set(key,silhouetteAnchors(positions,ids,step));
    const anchors=variants.get(key);
    // Reduce all dimensions together until the submitted surface fits.
    for(let n=Math.max(2,Math.ceil(Math.sqrt(limit)));n>=1;n=Math.floor(n/2)){
      const scale=(a,b)=>a===b?0:n/(b-a);
      const sx=scale(min.x,max.x),sy=scale(min.y,max.y),sz=scale(min.z,max.z);
      const cells=new Map(),remap=new Uint32Array(positions.count);
      const k=n+1;
      const cellOf=i=>Math.round((positions.getX(i)-min.x)*sx)*k*k+
          Math.round((positions.getY(i)-min.y)*sy)*k+Math.round((positions.getZ(i)-min.z)*sz);
      for(const i of anchors)cells.set(cellOf(i),i);
      for(let i=0;i<positions.count;i++){
        const cell=cellOf(i);
        if(!cells.has(cell))cells.set(cell,i);
        remap[i]=cells.get(cell);
      }
      for(const i of anchors)remap[i]=i;
      const kept=[],seen=new Set();
      for(let i=0;i+step<=ids.length;i+=step){
        const a=remap[ids[i]],b=remap[ids[i+1]],c=step===3?remap[ids[i+2]]:-1;
        if(a===b || a===c || b===c)continue;
        const face=step===2?(a<b?a+','+b:b+','+a):a<=b&&a<=c?a+','+b+','+c:
          b<=a&&b<=c?b+','+c+','+a:c+','+a+','+b;
        if(seen.has(face))continue;
        seen.add(face);kept.push(a,b);
        if(step===3)kept.push(c);
      }
      if(kept.length<=limit*step || n===1){ids=kept;break;}
    }
  }
  const sources=[...new Set(ids)],index=new Map(sources.map((id,i)=>[id,i]));
  const out={sources,indices:Array.from(ids,id=>index.get(id))};
  variants.set(key,out);
  return out;
}

// Both renderers use the source mesh at its current world pose, even when
// the forward view uses an angle-specific texture. The map has its own lens.
export function cabinetHologram(root,units,limit=Infinity,T=globalThis.THREE,onlyRoot=false){
  root.userData.prepareHologram?.();
  let variants=models.get(root);
  if(!variants){variants=new Map();models.set(root,variants);}
  const key=units+'/'+limit+(onlyRoot?'/mesh':'');
  let model=variants.get(key);
  if(!model){
    const color=new T.Color(),point=new T.Vector3(),parts=[],byMesh=new WeakMap();
    let cost=0;
    function appendPart(part,material,colors){
      const tint=material.color?.getHex()??0xffffff;
      const vertexPaint=Boolean(colors && material.vertexColors && material.color);
      if(part.tint!==tint || part.vertexPaint!==vertexPaint || part.colorVersion!==colors?.version){
        part.tint=tint;part.vertexPaint=vertexPaint;part.colorVersion=colors?.version;
        part.base=surveyPaint(color.setHex(tint));
        part.paint.length=0;
        if(vertexPaint)for(let i=0;i<part.indices.length;i+=part.step){
          part.paint.push(surveyPaint(color.fromBufferAttribute(colors,part.sources[part.indices[i]]).multiply(material.color)));
        }
      }
      part.material=material;parts.push(part);
      cost+=(part.group?Math.min(part.group.count,part.indices.length-part.group.start):part.indices.length)/part.step;
    }
    function refresh(){
      parts.length=0;cost=0;
      root.updateWorldMatrix(true,true);
      function read(mesh){
        if(!mesh.isMesh && !mesh.isLineSegments)return;
        const geo=mesh.environmentLod?.geometry??mesh.geometry;
        const material=mesh.environmentLod?.material??mesh.material;
        if(!geo?.attributes.position || !material)return;
        const grouped=Array.isArray(material);
        if(grouped ? !onlyRoot || limit!==Infinity : !material.visible)return;
        const step=mesh.isLineSegments?2:3;
        const positions=geo.attributes.position,uv=geo.attributes.uv,colors=geo.attributes.color;
        const positionVersion=positions.data?.version??positions.version;
        let part=byMesh.get(mesh);
        if(!part || part.geometry!==geo || part.positions!==positions || part.positionVersion!==positionVersion ||
            part.indexBuffer!==geo.index || part.indexVersion!==geo.index?.version){
          const {sources,indices}=topology(geo,step,limit,T);
          part={mesh,geometry:geo,step,sources,indices,vertices:sources.map(i=>({x:0,y:0,z:0,u:uv?.getX(i)??0,v:uv?.getY(i)??0})),
            paint:[],matrix:null,visible:true,positions,indexBuffer:geo.index,indexVersion:geo.index?.version};
          byMesh.set(mesh,part);
        }
        if(!part.matrix?.equals(mesh.matrixWorld) || part.positionVersion!==positionVersion){
          if(!part.matrix)part.matrix=new T.Matrix4();
          part.matrix.copy(mesh.matrixWorld);part.positionVersion=positionVersion;
          for(let j=0;j<part.sources.length;j++){
            point.fromBufferAttribute(positions,part.sources[j]).applyMatrix4(part.matrix).divideScalar(units);
            const v=part.vertices[j];v.x=point.x;v.y=point.y;v.z=point.z;
          }
          part.mirrored=part.matrix.determinant()<0;
        }
        if(!grouped){appendPart(part,material,colors);return;}
        // Exact pin geometry retains the original indices. Material groups can
        // share transforms and vertices while casting different shadow shapes.
        part.groups??=new WeakMap();
        for(const group of geo.groups){
          const faceMaterial=material[group.materialIndex];
          if(!faceMaterial?.visible || group.count<=0 || group.start>=part.indices.length)continue;
          let face=part.groups.get(group);
          if(!face){
            face=Object.assign(Object.create(part),{group,paint:[],tint:NaN});
            part.groups.set(group,face);
          }
          appendPart(face,faceMaterial,colors);
        }
      }
      if(onlyRoot)read(root);
      else if(Number.isFinite(limit) && root.cabinetLod?.visitSurvey)root.cabinetLod.visitSurvey(limit,read);
      else root.traverseVisible(read);
    }
    model={parts,get cost(){return cost;},textureTriangle,refresh};
    variants.set(key,model);
  }
  model.refresh();return model;
}
