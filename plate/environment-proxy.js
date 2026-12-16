import {bakePrimitiveGeometry,primitiveSlices} from './primitive-proxy.js';
import {createCityParcels} from './city-render-parcels.js';
import {tileSources} from './scenery-lod.js';

const AXES=['x','y','z'];
const cross=(a,b,p)=>(b.u-a.u)*(p.v-a.v)-(b.v-a.v)*(p.u-a.u);

function outline(points){
  const sorted=points.slice().sort((a,b)=>a.u-b.u||a.v-b.v);
  function chain(list){
    const result=[];
    for(const p of list){
      while(result.length>1 && cross(result.at(-2),result.at(-1),p)<=0)result.pop();
      result.push(p);
    }
    return result.slice(0,-1);
  }
  return chain(sorted).concat(chain(sorted.reverse()));
}

function triangleCount(g){return (g.index?.count??g.attributes.position.count)/3;}

// A convex region with one face normal and one paint can share its boundary.
// Retain source triangles for gaps, paint gradients and concave outlines.
function* environmentSlices(T,g,paint,incremental=true){
  const pos=g.attributes.position,colors=paint&&g.attributes.color,normal=g.attributes.normal,index=g.index;
  const sourceCount=triangleCount(g);
  if(sourceCount<8||sourceCount>12000||g.drawRange.start!==0||g.drawRange.count<sourceCount*3)return null;
  g.computeBoundingBox();
  const size=g.boundingBox.getSize(new T.Vector3()).length();
  if(!size)return null;
  const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  const patches=new Map(),original=[];
  const n=new T.Vector3(),e=new T.Vector3(),sourceNormal=new T.Vector3();
  for(let i=0;i<sourceCount;i++){
    if(incremental && i && i%64===0)yield;
    const ids=[0,1,2].map(k=>index?index.getX(i*3+k):i*3+k),[a,b,c]=ids.map(id=>points[id]);
    n.subVectors(b,a).cross(e.subVectors(c,a));
    if(!n.lengthSq())continue;
    n.normalize();
    if(normal && ids.some(j=>sourceNormal.fromBufferAttribute(normal,j).dot(n)<.99999)){
      original.push(ids);continue;
    }
    const ink=colors?[colors.getX(ids[0]),colors.getY(ids[0]),colors.getZ(ids[0])]:[1,1,1];
    if(colors && ids.some(id=>colors.getX(id)!==ink[0] || colors.getY(id)!==ink[1] || colors.getZ(id)!==ink[2])){
      original.push(ids);continue;
    }
    const d=n.dot(a);
    const key=[...n.toArray().map(v=>Math.round(v*1e6)),Math.round(d/(size*1e-6)),...ink].join('/');
    let patch=patches.get(key);
    if(!patch){
      const axis=Math.abs(n.x)>=Math.abs(n.y)&&Math.abs(n.x)>=Math.abs(n.z)?0:Math.abs(n.y)>=Math.abs(n.z)?1:2;
      const u=AXES[(axis+1)%3],v=AXES[(axis+2)%3];
      patch={n:n.clone(),u,v,tris:[]};patches.set(key,patch);
    }
    patch.tris.push(ids);
  }
  const baked=[];
  let projectedCount=original.length;
  const white=[1,1,1];
  const rgb=id=>colors?[colors.getX(id),colors.getY(id),colors.getZ(id)]:white;
  for(const p of patches.values()){
    if(incremental)yield;
    if(p.tris.length<3){
      for(const ids of p.tris)original.push(ids);
      projectedCount+=p.tris.length;continue;
    }
    const vertices=new Map();
    function vertex(id){
      if(!vertices.has(id))vertices.set(id,{id,u:points[id][p.u],v:points[id][p.v]});
      return vertices.get(id);
    }
    const tris=p.tris.map(ids=>ids.map(vertex)),all=[...vertices.values()];
    let hull=outline(all);
    if(hull.length<3){
      for(const ids of p.tris)original.push(ids);
      projectedCount+=p.tris.length;continue;
    }
    if(cross(...tris[0])<0)hull.reverse();
    const signedArea=t=>Math.abs(cross(t[0],t[1],t[2]));
    const area=tris.reduce((sum,t)=>sum+signedArea(t),0), hullArea=hull.slice(2).reduce((sum,v,i)=>sum+signedArea([hull[0],hull[i+1],v]),0);
    // Only identical contiguous coplanar triangles may use the exact, unmasked hull.
    // Cancel the internal half-edges; each remaining edge must lie on the convex boundary.
    const boundary=new Map();
    const location=v=>v.u+','+v.v;
    for(const t of tris)for(let k=0;k<3;k++){
      const a=t[k],b=t[(k+1)%3],ab=location(a)+'/'+location(b),ba=location(b)+'/'+location(a);
      if(boundary.has(ba))boundary.delete(ba);else boundary.set(ab,[a,b]);
    }
    const solid=Math.abs(area-hullArea)<=Math.max(1e-9,hullArea*1e-8) && [...boundary.values()].every(([a,b])=>
      hull.some((h,j)=>{const k=hull[(j+1)%hull.length];return Math.abs(cross(h,k,a))+Math.abs(cross(h,k,b))<Math.max(1e-12,hullArea*1e-9);}));
    if(!solid){
      original.push(...p.tris);projectedCount+=p.tris.length;continue;
    }
    baked.push({hull,normal:p.n.toArray(),color:rgb(all[0].id)});
    projectedCount+=hull.length-2;
  }
  if(!baked.length || projectedCount>sourceCount*.8)return null;
  const positions=[],normals=[],tints=[];
  function emit(id,norm,color){
    positions.push(...points[id].toArray());normals.push(...norm);tints.push(...color);
  }
  for(const ids of original){
    const [a,b,c]=ids.map(id=>points[id]);n.subVectors(b,a).cross(e.subVectors(c,a)).normalize();
    for(const id of ids)emit(id,normal?sourceNormal.fromBufferAttribute(normal,id).toArray():n.toArray(),rgb(id));
  }
  for(const p of baked)for(let i=2;i<p.hull.length;i++){
    for(const v of [p.hull[0],p.hull[i-1],p.hull[i]])emit(v.id,p.normal,p.color);
  }
  const geometry=new T.BufferGeometry();
  for(const [key,values] of [['position',positions],['normal',normals],['color',tints]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(values,3));
  geometry.boundingBox=g.boundingBox.clone();g.computeBoundingSphere();geometry.boundingSphere=g.boundingSphere.clone();
  return {geometry,error:0,sourceCount,proxyCount:positions.length/9};
}
export function bakeEnvironmentGeometry(T,g,paint){
  return environmentSlices(T,g,paint,false).next().value;
}

const noRaycast=Symbol('originalRaycast');
function sourceRaycast(ray,hits){
  const base=this.environmentLod,geometry=this.geometry,material=this.material;
  try{this.geometry=base.geometry;this.material=base.material;this[noRaycast](ray,hits);}
  finally{this.geometry=geometry;this.material=material;}
}

function eligible(o){
  const m=o.material,g=o.geometry;
  if(g?.type==='BoxGeometry'&&[g.parameters.widthSegments,g.parameters.heightSegments,g.parameters.depthSegments].every(s=>s===1))return false;
  return o.isMesh && !o.workshopLod && !o.isSkinnedMesh && !o.isInstancedMesh && !o.morphTargetInfluences?.length &&
    g?.attributes.position && (m?.isMeshBasicMaterial||m?.isMeshStandardMaterial||m?.isMeshLambertMaterial) &&
    !m.map&&!m.wireframe&&!m.alphaMap&&!m.displacementMap&&!m.normalMap&&!m.transparent && !m.alphaTest &&
    m.onBeforeCompile===Object.getPrototypeOf(m).onBeforeCompile;
}

const primitive=g=>g.type==='SphereGeometry' || g.type==='TorusGeometry';
function warmable({geometry:g,material,planar}){
  if(planar!==undefined)return false;
  if(!primitive(g))return triangleCount(g)<=128 && g.attributes.position.count<=384;
  // Bound the authored buffers and the reference mesh built from the
  // parameters. The courtyard arch uses 441 vertices.
  const p=g.parameters;
  const columns=p?.widthSegments??p?.tubularSegments,rows=p?.heightSegments??p?.radialSegments;
  return !material.vertexColors && g.attributes.normal && g.attributes.uv &&
    g.index?.count<=3072 && g.attributes.position.count<=512 &&
    (columns+1)*(rows+1)===g.attributes.position.count && columns>=12 && rows>=8 && !(columns%2 || rows%2);
}

// The first distance crossing can occur long after the speculative bake.
function primitiveGuard(g){
  const source=[g.index,g.attributes.position,g.attributes.normal,g.attributes.uv];
  const versions=source.map(a=>a.version),parameters=Object.entries(g.parameters);
  return ()=>g.drawRange.start===0 && g.drawRange.count>=source[0].count &&
    source[0]===g.index && source[1]===g.attributes.position && source[2]===g.attributes.normal &&
    source[3]===g.attributes.uv && source.every((a,i)=>a.version===versions[i]) &&
    Object.keys(g.attributes).length===3 && !Object.keys(g.morphAttributes).length &&
    parameters.every(([k,v])=>g.parameters?.[k]===v);
}

export function createEnvironmentProxies(T,budget={spent:0,unclaimed:0}){
  const terrain=new Map();
  let warmTurn=0,scan=null;
  let cache=new WeakMap(),objects=new Set(),bakes=new Set(),materials=new Set(),cities=null;
  const scale=new T.Vector3(),worldBounds=new T.Box3(),snapshots=new Map();
  const ahead=new T.PerspectiveCamera(),eye=new T.Vector3(),up=new T.Vector3(0,1,0);
  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  const unclaimed=new Set(),candidates=new Set();
  const sweepMatrix=new T.Matrix4();
  let surfaces=null,warming=null,singleView=false;
  function clearStage(){
    scan=null;
    for(const lod of terrain.values())lod.dispose();terrain.clear();
    surfaces=null;warming=null;candidates.clear();budget.unclaimed-=unclaimed.size;unclaimed.clear();
    for(const o of objects){
      const d=o.environmentLod;o.geometry=d.geometry;o.material=d.material;
      if(o[noRaycast]){o.raycast=o[noRaycast];delete o[noRaycast];}
      delete o.environmentLod;delete o.userData.renderLodVariant;
    }
    for(const b of bakes)b.geometry.dispose();
    for(const m of materials)m.dispose();
    cache=new WeakMap();objects.clear();bakes.clear();materials.clear();cities?.dispose();cities=null;
  }
  // Prepare the same reductions used at the first real distance crossing.
  function warm(point,actor,camera,focal,deadline,finishing){
    // A local recovery holds a fixed image until the selected view finishes.
    // Several candidate meshes can have no cheaper representation. Continue
    // with the next batch in the same idle grant, leaving the minimum start
    // budget for a primitive. Travel and shared planning take one batch.
    do{
      if(warmBatch(point,actor,camera,focal,deadline,finishing))return true;
    }while(finishing && deadline-performance.now()>=1);
    return false;
  }
  function warmBatch(point,actor,camera,focal,deadline,finishing){
    if(!camera || !(focal>0) || budget.unclaimed>=4)return true;
    if(warming && warming.store.has(warming.key))warming=null;
    if(!warming){
      if(!candidates.size)return true;
      if(performance.now()>=deadline)return false;
      ahead.copy(camera,false);
      ahead.position.add(eye.set(point.x-actor.x,actor.y-point.y,point.z-(actor.z??0)));
      if(point.yawDelta)ahead.rotateOnWorldAxis(up,point.yawDelta);
      if(point.pitchDelta)ahead.rotateX(point.pitchDelta);
      ahead.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(ahead.projectionMatrix,ahead.matrixWorldInverse));
      // Keep moving scans advancing. A fixed final view must also check
      // the prefix skipped by an earlier view pointing elsewhere.
      if(surfaces && !sweepMatrix.equals(matrix))singleView=false;
      if(!surfaces || finishing && !singleView){
        surfaces=candidates.values();sweepMatrix.copy(matrix);singleView=true;
      }
      for(let i=0;i<24 && performance.now()<deadline;i++){
        const next=surfaces.next();
        if(next.done){surfaces=null;return true;}
        const o=next.value,d=o.environmentLod;
        const g=d.geometry,key=d.material.vertexColors;
        // A frustum test can compute an entire missing bounding sphere.
        if(tileSources.has(o) || !warmable(d) || cache.get(g)?.has(key)){candidates.delete(o);continue;}
        if(o.bounceLightBake || !frustum.intersectsObject(o))continue;
        candidates.delete(o);
        if(!cache.has(g))cache.set(g,new Map());
        const current=primitive(g)?primitiveGuard(g):null;
        warming={store:cache.get(g),key,d,current,slices:current?primitiveSlices(T,g):environmentSlices(T,g,key)};
        break;
      }
    }
    while(warming && performance.now()<deadline){
      const {slices,d,key,store,current}=warming;
      if(current){
        if(!warmable(d) || !current()){warming=null;break;}
        const minimum=warming.checked ? .5 : 1;
        if(deadline-performance.now()<minimum)return false;
        warming.checked=true;
      }
      const result=slices.next();
      if(result.done){
        const card=result.value;
        if(card){
          if(current)card.current=current;
          bakes.add(card);unclaimed.add(card);budget.unclaimed++;
        }
        // An edited primitive can still take the planar fallback on demand.
        if(card || !current)store.set(key,card);
        warming=null;
      }
    }
    return budget.unclaimed>=4 || !warming && !candidates.size;
  }
  function dispose(){clearStage();for(const s of snapshots.values())s.dispose();snapshots.clear();}
  function index(stage,authored,mapId='world'){
    clearStage();
    cities=createCityParcels(T,stage,snapshots,mapId);
    indexRoots(stage.children,mapId,root=>authored?.has(root)||root.userData.cityParcel||root.userData.driftingCity);
  }
  function indexRoots(roots,mapId,include){
    scan=null;
    const ordinals=new Map();
    for(const [i,root] of roots.entries()){
      if(include && !include(root))continue;
      root.traverse(o=>{
        if(!eligible(o)||triangleCount(o.geometry)<8||o.userData.terrainPreview)return;
        const tag=o.userData,key=tag.cityParcel??tag.plateId??root.userData.landmarkId??('scenery-'+i);
        const address='environment/'+mapId+'/'+key;
        const serial=ordinals.get(address)??0;ordinals.set(address,serial+1);
        const label=tag.cityParcel??tag.plateId??(root.name||o.geometry.type.replace(/Geometry$/,''));
        const pose=o.matrixWorld.elements;
        const location=[12,13,14].map(axis=>Math.round(pose[axis]/29*10)/10).join(', ');
        o.environmentLod={key:tag.cityParcel??(address+'/'+serial),label:tag.cityParcel??(label+' '+(serial+1)+' ('+location+' m)'),defaultMetres:tag.cityParcel?32:28,
          geometry:o.geometry,material:o.material,active:false};
        // A relief mesh can supply a simpler version of the same surface.
        // The stage owns both buffers. Reuse the projection error test and
        // the source-only raycast used for the built-in primitive reductions.
        const coarse=o.reliefLod;
        if(coarse && coarse.error>0 && triangleCount(coarse.geometry)<triangleCount(o.geometry)){
          o.environmentLod.planar={...coarse,sourceMaterial:true,sourceCount:triangleCount(o.geometry),
            proxyCount:triangleCount(coarse.geometry)};
        }
        objects.add(o);
        if(warmable(o.environmentLod))candidates.add(o);
      });
    }
  }
  function select(o,metres,threshold,camera,focal){
    const d=o.environmentLod;if(!d || o.bounceLightBake || tileSources.has(o))return false;
    let show=o.visible&&Number.isFinite(metres)&&metres>=threshold;
    if(d.planar?.current && (d.material.vertexColors || !d.planar.current()))d.planar=undefined;
    if(show && d.planar===undefined){
      const now=performance.now();

      const g=d.geometry;
      let variants=cache.get(g);
      if(!variants){variants=new Map();cache.set(g,variants);}
      const cached=variants.get(d.material.vertexColors);
      if(cached?.current && !cached.current()){
        variants.delete(d.material.vertexColors);
        if(unclaimed.delete(cached)){
          budget.unclaimed--;bakes.delete(cached);cached.geometry.dispose();
        }
      }
      if(!variants.has(d.material.vertexColors) && budget.spent<2){
        const b=(!d.material.vertexColors && bakePrimitiveGeometry(T,g))||bakeEnvironmentGeometry(T,g,d.material.vertexColors);
        variants.set(d.material.vertexColors,b);
        if(b)bakes.add(b);
        budget.spent+=performance.now()-now;
      }
      d.planar=variants.get(d.material.vertexColors);
      if(unclaimed.delete(d.planar))budget.unclaimed--;
    }
    const b=d.planar;
    show=Boolean(show&&b);
    if(show && b.error){
      o.getWorldScale(scale);
      const distortion=b.error*Math.max(Math.abs(scale.x),Math.abs(scale.y),Math.abs(scale.z));
      if(!d.geometry.boundingBox)d.geometry.computeBoundingBox();
      const optical=camera && worldBounds.copy(d.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const depth=optical?-optical.max.z:0;
      const offset=optical?Math.hypot(Math.max(Math.abs(optical.min.x),Math.abs(optical.max.x)),Math.max(Math.abs(optical.min.y),Math.abs(optical.max.y))):0;
      show=focal>0 && depth>distortion && distortion*focal*Math.hypot(1,offset/depth)<=(depth-distortion)*.75;
    }
    if(show===d.active && (!show||d.bake===b))return show;
    const paints=d.paints??=new Map();
    if(show && !paints.has(b)){
      d.paint=b.sourceMaterial?d.material:d.material.clone();
      if(!b.sourceMaterial)d.paint.vertexColors=true;
      if(d.paint!==d.material)materials.add(d.paint);
      if(!o[noRaycast]){o[noRaycast]=o.raycast;o.raycast=sourceRaycast;}
      paints.set(b,d.paint);
    }
    d.bake=b;if(show)d.paint=paints.get(b);
    d.active=show;o.geometry=show?b.geometry:d.geometry;o.material=show?d.paint:d.material;
    o.userData.renderLodVariant=show?'proxy':'source';
    return show;
  }
  function prepare(eyes,camera,focal,resolve){budget.spent=0;cities?.prepare(eyes,camera,focal,resolve);}
  function addTerrain(key,roots,mapId){
    scan=null;
    const lod=createEnvironmentProxies(T,budget);
    lod.indexRoots(roots,mapId);terrain.set(key,lod);return lod;
  }
  function removeTerrain(key){scan=null;terrain.get(key)?.dispose();terrain.delete(key);}
  function warmView(point,actor,camera,focal,deadline,finishing){
    if(!terrain.size)return warm(point,actor,camera,focal,deadline,finishing);
    if(!camera || !(focal>0) || budget.unclaimed>=4){scan=null;return true;}
    if(performance.now()>=deadline)return false;
    // Each tile can need several idle slices. Remember completed scans of
    // this predicted view instead of requiring every iterator to end on
    // the same callback. A new lens or a terrain edit starts a new sweep.
    const x=camera.position.x+point.x-actor.x,y=camera.position.y+actor.y-point.y,
      z=camera.position.z+point.z-(actor.z??0),yaw=point.yawDelta??0,pitch=point.pitchDelta??0;
    if(!scan)scan={workers:[warm,...Array.from(terrain.values(),lod=>lod.warm)],done:new Set(),
      rotation:new T.Quaternion(),projection:new T.Matrix4()};
    if(scan.x!==x || scan.y!==y || scan.z!==z || scan.yaw!==yaw || scan.pitch!==pitch || scan.finishing!==finishing ||
        !scan.rotation.equals(camera.quaternion) || !scan.projection.equals(camera.projectionMatrix)){
      scan.done.clear();
      Object.assign(scan,{x,y,z,yaw,pitch,finishing});
      scan.rotation.copy(camera.quaternion);scan.projection.copy(camera.projectionMatrix);
    }
    const {workers,done}=scan,start=warmTurn++%workers.length;
    for(let i=0;i<workers.length;i++){
      const step=workers[(start+i)%workers.length];
      if(done.has(step))continue;
      if(performance.now()>=deadline || !step(point,actor,camera,focal,deadline,finishing))return false;
      if(budget.unclaimed>=4)break;
      done.add(step);
    }
    done.clear();
    return true;
  }
  return {index,indexRoots,addTerrain,removeTerrain,select,dispose,clearStage,prepare,warm:warmView,inspect(){
    let active=0,sourceTriangles=0,proxyTriangles=0;
    for(const o of objects)if(o.visible&&o.environmentLod.active){
      active++;sourceTriangles+=o.environmentLod.bake.sourceCount;proxyTriangles+=o.environmentLod.bake.proxyCount;
    }
    const activeParcels=cities?.parcels.filter(p=>p.active)??[];
    const stats={eligible:objects.size,active,sourceTriangles,proxyTriangles,cityParcels:activeParcels.length,
      citySourceDraws:activeParcels.reduce((sum,p)=>sum+p.rows.length,0)};
    for(const lod of terrain.values()){
      const child=lod.inspect();for(const key of Object.keys(stats))stats[key]+=child[key];
    }
    return stats;
  }};
}
