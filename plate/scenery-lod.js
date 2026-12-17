// A single display object can have only one distant representation. Keep
// this membership off the authored geometry, map records and save data.
export const tileSources=new WeakSet();

// The survey stores one mesh per paint family. A single family can span
// kilometres. Index the original solids, keeping their vertices, face order
// and paint together. No collision, picking or saved map object is replaced.
export function sceneryKind(object){
  const {geometry:g,material:m,userData:d}=object;
  if(!object.isMesh || object.children.length || !d?.staticGround ||
     !m?.color || m.map || m.alphaMap || m.wireframe || m.alphaTest || object.isInstancedMesh ||
     object.isSkinnedMesh || object.morphTargetInfluences?.length || !g?.attributes.position ||
     g.drawRange.start || g.drawRange.count<(g.index?.count??g.attributes.position.count))return;
  if(d.startingEnds?.length && m.isMeshBasicMaterial && g.index && d.startingEnds.at(-1)*3===g.index.count &&
     d.startingEnds.every((end,i)=>Number.isInteger(end) && end>(d.startingEnds[i-1]??0)))return 'marks';
  if(!d.surveySurface)return;
  if(d.surveyWalkGlass && m.isMeshBasicMaterial && m.transparent && !m.depthWrite)return 'glass';
  if(!m.transparent && m.depthWrite){
    if(g.surveyStride && m.isMeshStandardMaterial && m.flatShading && m.vertexColors)return 'stone';
    if(d.spiralBoard && m.isMeshBasicMaterial && m.side===2)return 'board';
  }
}

export function sceneryRangeSq(part,eye){
  const x=Math.max(0,part.x0-eye.x,eye.x-part.x1);
  const y=Math.max(0,part.y0-eye.y,eye.y-part.y1);
  const z=Math.max(0,part.z0-eye.z,eye.z-part.z1);
  return x*x+y*y+z*z;
}

// The distance tier is a ceiling on simplification. A large silhouette in a
// high resolution capture gets the next finer version, even in a distant cell.
export function sceneryDetail(distance,span,center,outer,resolution){
  if(distance<center)return 0;
  if(distance<outer)return 1;
  const pixels=resolution*.5*span/distance;
  if(pixels>=24)return 1;
  if(distance>=outer*4 && pixels<2)return 3;
  return 2;
}

// Keep an enclosure and its screen together at the handoff. Props have
// individual world transforms and already own the authored near/medium
// models. Only their distant silhouettes enter the shared capture buffer.
function distantProps(stage,roots){
  const props=new Map();
  if(!stage)return props;
  for(const root of stage.children){
    const d=root.userData,cabinet=Boolean(root.cabinetLod && d.cabinetId);
    if(!cabinet && (!(roots.has(root) || d.cityParcel || d.driftingCity || d.citySource) ||
       !(d.staticGround || d.landmarkId) || sceneryKind(root) || d.terrainPreview || d.startingEnds ||
       d.cityWorkshop || d.translatedActivity || d.bonusMotion))continue;
    const meshes=[];
    root.traverse(o=>{
      const m=o.material;
      if(!o.isMesh || !m?.color || m.alphaMap || m.map || m.alphaTest || m.wireframe || m.isShaderMaterial ||
         !o.geometry?.attributes.position || o.isInstancedMesh || o.isSkinnedMesh || o.morphTargetInfluences?.length ||
         o.geometry.drawRange.start || o.geometry.drawRange.count<(o.geometry.index?.count??o.geometry.attributes.position.count))return;
      if(cabinet?o.userData.renderLodVariant!=='simple':o!==root && !o.visible)return;
      meshes.push(o);
    });
    if(!meshes.length)continue;
    const prop={root,meshes,records:[],moving:Boolean(d.driftingCity || d.cityParcel || d.citySource),
      x0:Infinity,y0:Infinity,z0:Infinity,x1:-Infinity,y1:-Infinity,z1:-Infinity};
    props.set(root,prop);
  }
  return props;
}

export function indexScenery(T,roots,stage){
  const parts=[],sources=new Map(),groups=[];
  const p=new T.Vector3(),n=new T.Vector3(),normal=new T.Matrix3();
  const families=new Map(),props=distantProps(stage,roots);
  function register(object,kind,owner){
    if(!kind)return;
    const {geometry:g,material:m}=object;
    const count=g.index?.count??g.attributes.position.count;
    const stride=kind==='glass'?6:kind==='stone'?g.surveyStride:count;
    if(!count || !(stride>0) || count%stride || stride%3 || object.matrixWorld.determinant()<=0)return;
    let family=families.get(kind);
    if(!family){
      family={kind,material:m,count:0,parts:[],records:[]};
      groups.push(family);families.set(kind,family);
    }
    // Keep the registered pane identities for each post at all distance levels.
    const panes=owner && object.userData.startingPosts && object.glassLod?.includes(m)
      ? object.glassLod.slice() : null;
    const record={object,g,m,stride,start:family.count,count,position:g.attributes.position,owner,panes,
      color:g.attributes.color,index:g.index,revision:g.attributes.position.version,
      tint:m.color.getHex(),paint:g.attributes.color?.version,indices:g.index?.version,
      world:object.matrixWorld.clone(),family};
    family.records.push(record);family.count+=count;
    if(owner)owner.records.push(record);
    else sources.set(object,record);
  }
  for(const object of roots)register(object,sceneryKind(object));
  for(const prop of props.values())for(const mesh of prop.meshes)register(mesh,'prop',prop);

  for(const family of groups){
    const positions=family.positions=new Float32Array(family.count*3);
    const colors=family.colors=new Float32Array(positions.length);
    const normals=family.normals=family.kind==='stone'?new Float32Array(positions.length):null;
    // A plane per source triangle retains a sloping or warped cap's diagonal.
    const planes=family.planes=new Float64Array(family.count/3*4);
    for(const source of family.records){
      const {start,count,stride,position,color,index,m,g,world}=source;
      normal.getNormalMatrix(world);
      for(let j=0,seat=0;j<count;seat++){
        const first=start+j;
        j=family.kind==='marks'?source.object.userData.startingEnds[seat]*3:j+stride;
        const end=start+j;
        let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
        for(let k=first;k<end;k++){
          const id=index?index.getX(k-start):k-start,b=3*k;
          p.fromBufferAttribute(position,id).applyMatrix4(world).toArray(positions,b);
          x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);
          y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);
          z0=Math.min(z0,p.z);z1=Math.max(z1,p.z);
          if(normals)n.fromBufferAttribute(g.attributes.normal,id).applyMatrix3(normal).normalize().toArray(normals,b);
          colors[b]=m.color.r*(m.vertexColors && color?color.getX(id):1);
          colors[b+1]=m.color.g*(m.vertexColors && color?color.getY(id):1);
          colors[b+2]=m.color.b*(m.vertexColors && color?color.getZ(id):1);
          if((k-first)%3!==2)continue;
          const ux=positions[b-3]-positions[b-6],uy=positions[b-2]-positions[b-5],uz=positions[b-1]-positions[b-4];
          const vx=positions[b]-positions[b-6],vy=positions[b+1]-positions[b-5],vz=positions[b+2]-positions[b-4];
          const at=(k-2)/3*4;
          n.set(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx);
          n.toArray(planes,at);planes[at+3]=-n.dot(p);
        }
        const part={first,end,x0,x1,y0,y1,z0,z1,span:Math.hypot(x1-x0,y1-y0,z1-z0),source};
        const o=source.owner;
        if(o){
          source.part=part;
          o.x0=Math.min(o.x0,x0);o.x1=Math.max(o.x1,x1);o.y0=Math.min(o.y0,y0);
          o.y1=Math.max(o.y1,y1);o.z0=Math.min(o.z0,z0);o.z1=Math.max(o.z1,z1);
        }
        family.parts.push(part);parts.push(part);
      }
    }
  }
  return {parts,groups,sources,props};
}

// A medium solid retains its entire eye-facing skin. At low detail, measured
// solids can omit subpixel faces and fall back to the strongest original quad.
export function appendScenery(indices,part,eye,tier,resolution=0,distance=0){
  const {first,end,source}=part,{planes,kind}=source.family;
  if(kind==='marks'){
    // The first sixteen triangles trace that seat's two rim bands.
    // Numerals return as soon as the tile can resolve the strokes.
    const limit=tier>1?Math.min(end,first+48):end;
    for(let k=first;k<limit;k++)indices.push(k);
    return;
  }
  if(tier===0 || kind==='glass' || kind==='board' && tier===1){
    for(let k=first;k<end;k++)indices.push(k);
    return;
  }
  // One prop mesh can contain several bodies with no guaranteed quad pairs.
  // Bake the full eye-facing skin and let the distant texture reduce it.
  if(kind==='prop' && tier>1)tier=1;
  const start=indices.length,limit=tier===2 ? .7*distance*distance*distance/(resolution*resolution) : 0;
  let best=0,dominant=-1;
  for(let k=first;k<end;k+=3){
    const i=k/3*4;
    let area=planes[i]*eye.x+planes[i+1]*eye.y+planes[i+2]*eye.z+planes[i+3];
    if(kind==='board' || kind==='prop' && source.m.side===2)area=Math.abs(area);
    if(area>best){dominant=k;best=area;}
    if(tier<3 && area>=limit)indices.push(k,k+1,k+2);
  }
  if(tier>=2 && indices.length===start && dominant>=0){
    const a=first+Math.floor((dominant-first)/6)*6;
    for(let k=a;k<Math.min(a+6,end);k++)indices.push(k);
  }
}

export function sameScenerySource(s){
  const {object:o,g,m,panes}=s;
  // WebGL selects the opaque distance level before tile capture. The pane
  // must share depth with its post and the terrain, even on that first frame.
  if(o.material!==m){
    const pane=o.material;
    if(!panes?.includes(pane) || !o.glassLod?.includes(pane) || !pane?.visible ||
       !pane.isMeshBasicMaterial || pane.side!==m.side || pane.vertexColors!==m.vertexColors ||
       pane.color.getHex()!==s.tint || pane.map || pane.alphaMap || pane.alphaTest || pane.wireframe)return false;
  }
  return o.geometry===g && (s.owner?.moving || o.matrixWorld.equals(s.world)) &&
    g.attributes.position===s.position && s.position.version===s.revision &&
    g.index===s.index && g.index?.version===s.indices && g.attributes.color===s.color &&
    s.color?.version===s.paint && m.color.getHex()===s.tint && m.visible && (Boolean(s.owner) || sceneryKind(o)===s.family.kind);
}

// A district can translate between sparse captures. Track motion in units
// of its captured pixels. Rotation, rescaling, replacement or an edit puts
// that model back on its original live path.
export function propMotion(prop){
  if(!prop.moving)return 0;
  let shift=0;
  for(const s of prop.records){
    const a=s.world.elements,b=s.object.matrixWorld.elements;
    for(let j=0;j<12;j++)if(a[j]!==b[j])return Infinity;
    shift=Math.max(shift,(a[12]-b[12])**2+(a[13]-b[13])**2+(a[14]-b[14])**2);
  }
  return shift;
}

export function moveProp(prop){
  prop.x0=prop.y0=prop.z0=Infinity;prop.x1=prop.y1=prop.z1=-Infinity;
  for(const s of prop.records){
    const {part,family,position,index,world,object}=s;
    const a=world.elements,b=object.matrixWorld.elements;
    const dx=b[12]-a[12],dy=b[13]-a[13],dz=b[14]-a[14];
    const {positions:v,planes:f}=family;
    for(let k=part.first;k<part.end;k++){
      const j=index?index.getX(k-part.first):k-part.first;
      const x=position.getX(j),y=position.getY(j),z=position.getZ(j);
      v[k*3]=x*b[0]+y*b[4]+z*b[8]+b[12];
      v[k*3+1]=x*b[1]+y*b[5]+z*b[9]+b[13];
      v[k*3+2]=x*b[2]+y*b[6]+z*b[10]+b[14];
      if(k%3===0){
        const i=k/3*4;
        f[i+3]-=f[i]*dx+f[i+1]*dy+f[i+2]*dz;
      }
    }
    part.x0+=dx;part.x1+=dx;part.y0+=dy;part.y1+=dy;part.z0+=dz;part.z1+=dz;
    prop.x0=Math.min(prop.x0,part.x0);prop.x1=Math.max(prop.x1,part.x1);
    prop.y0=Math.min(prop.y0,part.y0);prop.y1=Math.max(prop.y1,part.y1);
    prop.z0=Math.min(prop.z0,part.z0);prop.z1=Math.max(prop.z1,part.z1);
    world.copy(object.matrixWorld);
    family.moved=true;
  }
}
