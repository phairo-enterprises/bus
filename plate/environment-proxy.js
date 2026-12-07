import {cityView,bakeCityView,cityViewSlices} from './city-view-proxy.js';
import {bakePrimitiveGeometry} from './primitive-proxy.js';
import {createCityParcels} from './city-render-parcels.js';

const TILE=32, MAX_PATCHES=64, AXES=['x','y','z'];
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

// Each atlas patch lies on its original plane. Its alpha comes from the source
// triangles, so separated buildings, arches and courtyards keep their openings.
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
    const d=n.dot(a);
    const key=[...n.toArray().map(v=>Math.round(v*1e6)),Math.round(d/(size*1e-6))].join('/');
    let patch=patches.get(key);
    if(!patch){
      const axis=Math.abs(n.x)>=Math.abs(n.y)&&Math.abs(n.x)>=Math.abs(n.z)?0:Math.abs(n.y)>=Math.abs(n.z)?1:2;
      const u=AXES[(axis+1)%3],v=AXES[(axis+2)%3];
      patch={n:n.clone(),u,v,tris:[]};patches.set(key,patch);
    }
    patch.tris.push(ids);
  }
  const baked=[];
  let projectedCount=original.length,error=0;
  const white=[1,1,1];
  const rgb=id=>colors?[colors.getX(id),colors.getY(id),colors.getZ(id)]:white;
  for(const p of patches.values()){
    if(incremental)yield;
    if(p.tris.length<3 || baked.length>=MAX_PATCHES){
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
    const first=rgb(all[0].id),plain=all.every(v=>rgb(v.id).every((c,k)=>c===first[k]));
    const us=all.map(v=>v.u),vs=all.map(v=>v.v);
    p.u0=Math.min(...us);p.v0=Math.min(...vs);
    p.du=Math.max(...us)-p.u0;p.dv=Math.max(...vs)-p.v0;
    if(!p.du||!p.dv){for(const ids of p.tris)original.push(ids);projectedCount+=p.tris.length;continue;}
    if(!(plain&&solid) && hull.length>4){
      const axis=AXES.find(a=>a!==p.u&&a!==p.v),ref=points[all[0].id],d=p.n.dot(ref);
      hull=[[0,0],[1,0],[1,1],[0,1]].map(([i,j])=>{
        const q=new T.Vector3();q[p.u]=p.u0+i*p.du;q[p.v]=p.v0+j*p.dv;
        q[axis]=(d-p.n[p.u]*q[p.u]-p.n[p.v]*q[p.v])/p.n[axis];
        const id=points.push(q)-1;return {id,u:q[p.u],v:q[p.v]};
      });
      if(cross(...tris[0])<0)hull.reverse();
    }
    p.exact=plain&&solid;p.first=first;p.hull=hull;p.flatTris=tris;
    if(!p.exact)error=Math.max(error,Math.hypot(p.du,p.dv)*Math.sqrt(3)/(TILE-3));
    baked.push(p);projectedCount+=hull.length-2;
  }
  if(!baked.length||projectedCount>sourceCount*.8)return null;
  const textured=baked.filter(p=>!p.exact),columns=2**Math.ceil(Math.log2(Math.ceil(Math.sqrt(textured.length+1))));
  const side=columns*TILE,bytes=new Uint8Array(side*side*4);
  bytes.fill(255,0,4);
  const positions=[],normals=[],tints=[],uv=[];
  const whiteUV=[.5/side,.5/side];
  function emit(id,norm,color,coord){
    positions.push(...points[id].toArray());normals.push(...norm);tints.push(...color);uv.push(...coord);
  }
  for(const ids of original){
    const [a,b,c]=ids.map(id=>points[id]);n.subVectors(b,a).cross(e.subVectors(c,a)).normalize();
    for(const id of ids)emit(id,normal?sourceNormal.fromBufferAttribute(normal,id).toArray():n.toArray(),rgb(id),whiteUV);
  }
  let cell=1;
  for(const p of baked){
    const x=(cell%columns)*TILE,y=Math.floor(cell/columns)*TILE;
    const texel=v=>({u:x+1.5+(v.u-p.u0)/p.du*(TILE-3),v:y+1.5+(v.v-p.v0)/p.dv*(TILE-3)});
    if(!p.exact){
      for(const src of p.flatTris){
        const [a,b,c]=src.map(texel),den=cross(a,b,c),cols=src.map(v=>rgb(v.id));
        for(let row=Math.floor(Math.min(a.v,b.v,c.v));row<=Math.ceil(Math.max(a.v,b.v,c.v));row++){
          if(incremental && row%8===0)yield;
          for(let col=Math.floor(Math.min(a.u,b.u,c.u));col<=Math.ceil(Math.max(a.u,b.u,c.u));col++){
            const v={u:col+.5,v:row+.5},wa=cross(b,c,v)/den,wb=cross(c,a,v)/den,wc=1-wa-wb;
            if(Math.min(wa,wb,wc)<-1e-6)continue;
            const i=(row*side+col)*4;
            for(let k=0;k<3;k++)bytes[i+k]=Math.round(255*Math.max(0,Math.min(1,cols[0][k]*wa+cols[1][k]*wb+cols[2][k]*wc)));
            bytes[i+3]=255;
          }
        }
      }
      cell++;
    }
    for(let i=2;i<p.hull.length;i++)for(const v of [p.hull[0],p.hull[i-1],p.hull[i]]){
      const tc=texel(v);
      emit(v.id,p.n.toArray(),p.exact?p.first:white,p.exact?whiteUV:[tc.u/side,tc.v/side]);
    }
  }
  const geometry=new T.BufferGeometry();
  for(const [key,values,k] of [['position',positions,3],['normal',normals,3],['color',tints,3],['uv',uv,2]])
    geometry.setAttribute(key,new T.Float32BufferAttribute(values,k));
  geometry.boundingBox=g.boundingBox.clone();g.computeBoundingSphere();geometry.boundingSphere=g.boundingSphere.clone();
  let texture=null;
  if(textured.length){
    texture=new T.DataTexture(bytes,side,side,T.RGBAFormat);
    texture.magFilter=texture.minFilter=T.NearestFilter;texture.needsUpdate=true;
  }
  return {geometry,texture,error,sourceCount,proxyCount:positions.length/9};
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

export function createEnvironmentProxies(T){
  let cache=new WeakMap(),objects=new Set(),bakes=new Set(),materials=new Set(),cities=null,spent=0,origins=[];
  const scale=new T.Vector3(),worldBounds=new T.Box3(),snapshots=new Map();
  const ahead=new T.PerspectiveCamera(),eye=new T.Vector3(),up=new T.Vector3(0,1,0);
  const frustum=new T.Frustum(),matrix=new T.Matrix4();
  const unclaimed=new Set();
  let surfaces=null,warming=null;
  function clearStage(){
    surfaces=null;warming=null;unclaimed.clear();
    for(const o of objects){
      const d=o.environmentLod;o.geometry=d.geometry;o.material=d.material;
      if(o[noRaycast]){o.raycast=o[noRaycast];delete o[noRaycast];}
      delete o.environmentLod;delete o.userData.renderLodVariant;
    }
    for(const b of bakes){b.geometry.dispose();b.texture?.dispose();b.normalTexture?.dispose();}
    for(const m of materials)m.dispose();
    cache=new WeakMap();objects.clear();bakes.clear();materials.clear();cities?.dispose();cities=null;spent=0;
  }
  // Rasterize one predicted view into the same color/normal atlas used by
  // select(). No display mesh, camera, world body or active material is changed.
  function warm(point,actor,camera,focal,deadline){
    if(!camera || !objects.size || !(focal>0) || unclaimed.size>=4)return true;
    if(warming && (warming.store.has(warming.key) || (warming.view && warming.store.size>=2)))warming=null;
    if(!warming){
      ahead.copy(camera,false);
      ahead.position.add(eye.set(point.x-actor.x,actor.y-point.y,point.z-(actor.z??0)));
      if(point.yawDelta)ahead.rotateOnWorldAxis(up,point.yawDelta);
      if(point.pitchDelta)ahead.rotateX(point.pitchDelta);
      ahead.updateMatrixWorld();
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(ahead.projectionMatrix,ahead.matrixWorldInverse));
      eye.set(point.x,16-point.y,point.z);
      surfaces??=objects.values();
      for(let i=0;i<24 && performance.now()<deadline;i++){
        const next=surfaces.next();
        if(next.done){surfaces=null;return true;}
        const o=next.value,d=o.environmentLod;
        if(!frustum.intersectsObject(o))continue;
        if((o.userData.cityParcel||o.userData.cityDisplayParcel) && !(d.views?.size>=2)){
          const view=cityView(T,o,ahead,[eye],focal);
          if(view && !d.views?.has(view.key)){
            d.views??=new Map();
            warming={store:d.views,key:view.key,view:true,slices:cityViewSlices(T,d.geometry,view.axis)};
            break;
          }
        }
        // Bounded planar geometry for an ordinary room, plate or course uses
        // the same per-geometry cache as its first real paint. Preserve the
        // dedicated primitive reduction used by the sphere and torus paths.
        const g=d.geometry,key=d.material.vertexColors;
        if(d.planar!==undefined || triangleCount(g)>128 || g.attributes.position.count>384 ||
            g.type==='SphereGeometry' || g.type==='TorusGeometry' || cache.get(g)?.has(key))continue;
        if(!cache.has(g))cache.set(g,new Map());
        warming={store:cache.get(g),key,view:false,slices:environmentSlices(T,g,key)};
        break;
      }
    }
    while(warming && performance.now()<deadline){
      const result=warming.slices.next();
      if(result.done){
        const card=result.value;
        if(card){
          if(warming.view)card.viewKey=warming.key;
          bakes.add(card);unclaimed.add(card);
        }
        warming.store.set(warming.key,card);
        warming=null;
      }
    }
    return unclaimed.size>=4;
  }
  function dispose(){clearStage();for(const s of snapshots.values())s.dispose();snapshots.clear();}
  function index(stage,authored,mapId='world'){
    clearStage();
    cities=createCityParcels(T,stage,snapshots,mapId);
    const ordinals=new Map();
    for(const [i,root] of stage.children.entries()){
      if(!authored?.has(root)&&!root.userData.cityParcel&&!root.userData.driftingCity)continue;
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
        objects.add(o);
      });
    }
  }
  function select(o,metres,threshold,camera,focal){
    const d=o.environmentLod;if(!d)return false;
    let show=o.visible&&Number.isFinite(metres)&&metres>=threshold;
    if(show && d.planar===undefined){
      const now=performance.now();

      const g=d.geometry;
      let variants=cache.get(g);
      if(!variants){variants=new Map();cache.set(g,variants);}
      if(!variants.has(d.material.vertexColors)){
        if(spent>=2)return false;
        const b=(!d.material.vertexColors && bakePrimitiveGeometry(T,g))||bakeEnvironmentGeometry(T,g,d.material.vertexColors);
        variants.set(d.material.vertexColors,b);
        if(b)bakes.add(b);
        spent+=performance.now()-now;
      }
      d.planar=variants.get(d.material.vertexColors);
      unclaimed.delete(d.planar);
    }
    let b=d.planar;
    if(show && (o.userData.cityParcel||o.userData.cityDisplayParcel)){
      const view=cityView(T,o,camera,origins,focal);
      if(view){
        const cards=d.views??=new Map();
        if(!cards.has(view.key)&&spent<2){
          // Keep at most two orientations per parcel. A change of bearing
          // uses the full solid until its replacement texture is available.
          if(cards.size>=2){
            const oldest=cards.keys().next().value,old=cards.get(oldest);cards.delete(oldest);
            if(old){
              const mat=d.paints?.get(old);
              if(mat){mat.dispose();materials.delete(mat);d.paints.delete(old);}
              old.geometry.dispose();old.texture.dispose();old.normalTexture.dispose();bakes.delete(old);unclaimed.delete(old);
            }
          }
          const start=performance.now(),card=bakeCityView(T,d.geometry,view.axis);
          cards.set(view.key,card);if(card){card.viewKey=view.key;bakes.add(card);}spent+=performance.now()-start;
        }
        b=cards.get(view.key)??b;
        unclaimed.delete(b);
      }
    }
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
      if(!b.sourceMaterial)d.paint.vertexColors=!b.card;
      if(b.normalTexture && 'normalMap' in d.paint){d.paint.normalMap=b.normalTexture;d.paint.normalMapType=T.ObjectSpaceNormalMap;}
      if(b.texture){d.paint.map=b.texture;d.paint.alphaTest=.5;}
      if(d.paint!==d.material)materials.add(d.paint);
      if(!o[noRaycast]){o[noRaycast]=o.raycast;o.raycast=sourceRaycast;}
      paints.set(b,d.paint);
    }
    d.bake=b;if(show)d.paint=paints.get(b);
    d.active=show;o.geometry=show?b.geometry:d.geometry;o.material=show?d.paint:d.material;
    o.userData.renderLodVariant=show?(b.card?'city-view/'+b.viewKey:'proxy'):'source';
    return show;
  }
  function prepare(eyes,camera,focal,resolve){origins=eyes;spent=0;cities?.prepare(eyes,camera,focal,resolve);}
  return {index,select,dispose,clearStage,prepare,warm,inspect(){
    let active=0,sourceTriangles=0,proxyTriangles=0;
    for(const o of objects)if(o.visible&&o.environmentLod.active){
      active++;sourceTriangles+=o.environmentLod.bake.sourceCount;proxyTriangles+=o.environmentLod.bake.proxyCount;
    }
    const activeParcels=cities?.parcels.filter(p=>p.active)??[];
    return {eligible:objects.size,active,sourceTriangles,proxyTriangles,cityParcels:activeParcels.length,
      citySourceDraws:activeParcels.reduce((sum,p)=>sum+p.rows.length,0)};
  }};
}
