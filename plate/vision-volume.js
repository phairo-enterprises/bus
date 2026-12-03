import {supportBelow,plateFloorAt} from './tectonic-plates.js';
import {unitsPerMetre} from './community-geometry.js';

// The courtyard sky originally used this radius in authored world units.
export const VISION_WALL_RADIUS=10000;
export const VISION_WIDTH=.78,VISION_HEIGHT=.42;
const mapRadii=new WeakMap();
const glassRegions=new Set(['mountain-rim','undercourt-basin','basin-skin','spiral-boards']);
export function visionWallRadius(map){
  if(!map)return VISION_WALL_RADIUS;
  if(map.space?.visionRadius)return Math.max(VISION_WALL_RADIUS,map.space.visionRadius);
  if(mapRadii.has(map))return mapRadii.get(map);
  let minX=0,maxX=map.width||map.room?.width||0,minZ=0,maxZ=map.room?.depth||0;
  for(const plate of map.space?.plates??[]){
    minX=Math.min(minX,plate.minX);maxX=Math.max(maxX,plate.maxX);
    minZ=Math.min(minZ,plate.minZ);maxZ=Math.max(maxZ,plate.maxZ);
  }
  const radius=Math.max(VISION_WALL_RADIUS,Math.hypot(maxX-minX,maxZ-minZ)/.72);
  mapRadii.set(map,radius);
  return radius;
}

// A forward half-ellipsoid, open at the avatar's bearing plane. The same
// convex facets define the sky wall, Canvas polygon cuts and GPU clip planes.
export function createVisionVolume(T){
  const sides=12,bands=3,local=[],triangles=[],localPlanes=[];
  for(let j=0;j<bands;j++){
    const angle=j*Math.PI/(2*bands);
    for(let i=0;i<sides;i++){
      const phi=i*Math.PI*2/sides;
      local.push(new T.Vector3(VISION_WIDTH*Math.cos(angle)*Math.cos(phi),VISION_HEIGHT*Math.cos(angle)*Math.sin(phi),Math.sin(angle)));
    }
  }
  const tip=local.push(new T.Vector3(0,0,1))-1;
  const inward=new T.Vector3(0,0,.25);
  for(let j=0;j<bands;j++)for(let i=0;i<sides;i++){
    const a=j*sides+i,b=j*sides+(i+1)%sides,c=j+1===bands?tip:b+sides;
    triangles.push(a,b,c);
    if(j+1<bands)triangles.push(a,c,a+sides);
    const plane=new T.Plane().setFromCoplanarPoints(local[a],local[b],local[c]);
    if(plane.distanceToPoint(inward)<0)plane.negate();
    localPlanes.push(plane);
  }
  const rearPlane=new T.Plane(new T.Vector3(0,0,1));
  localPlanes.unshift(rearPlane);
  const transform=new T.Matrix4(),normalMatrix=new T.Matrix3(),origin=new T.Vector3();
  const vertices=local.map(()=>new T.Vector3()),planes=localPlanes.map(p=>p.clone());
  const floorShadowPlanes=[],capCorners=[],shadowCenter=new T.Vector3(),shadowEye=new T.Vector3();
  const cutPoints=[],intersection=new T.Vector3(),uniformScale=new T.Vector3();
  let thickness=NaN;
  // From above a convex support, the four rays through its top edges bound the
  // directions it blocks. Start the cut just below its parallel underside so
  // the physical plate retains the full thickness of its sides from any view.
  function updateFloorShadow(support,x,y,z){
    if(!support || glassRegions.has(support.region)){
      const changed=floorShadowPlanes.length!==0;
      floorShadowPlanes.length=0;
      return changed;
    }
    const count=support.corners?.length??4,depth=support.thickness??0;
    let changed=floorShadowPlanes.length!==count+1 || depth!==thickness ||
      shadowEye.x!==x || shadowEye.y!==y || shadowEye.z!==z;
    for(let i=0;i<count;i++){
      const cx=support.corners?support.corners[i][0]:i<2?support.minX:support.maxX;
      const cz=support.corners?support.corners[i][1]:i===1 || i===2?support.maxZ:support.minZ;
      const cy=-plateFloorAt(support,cx,cz),corner=capCorners[i]??=new T.Vector3();
      if(corner.x!==cx || corner.y!==cy || corner.z!==cz)changed=true;
      corner.set(cx,cy,cz);
    }
    if(!changed)return false;
    shadowEye.set(x,y,z);thickness=depth;shadowCenter.set(0,0,0);
    for(let i=0;i<count;i++)shadowCenter.add(capCorners[i]);
    shadowCenter.multiplyScalar(1/count);
    floorShadowPlanes.length=count+1;
    const cap=floorShadowPlanes[0]??=new T.Plane();
    cap.setFromCoplanarPoints(capCorners[0],capCorners[1],capCorners[2]);
    if(cap.normal.y>0)cap.negate();
    // Move the cap vertically down by the physical thickness, then one small
    // world-space bias along its normal to keep its own underside drawable.
    cap.constant+=cap.normal.y*depth-.01;
    for(let i=0;i<count;i++){
      const side=floorShadowPlanes[i+1]??=new T.Plane();
      side.setFromCoplanarPoints(shadowEye,capCorners[i],capCorners[(i+1)%count]);
      if(side.distanceToPoint(shadowCenter)<0)side.negate();
    }
    return true;
  }
  const cutBuffer=new T.BufferAttribute(new Float32Array((sides+5)*3),3);
  const cutGeometry=new T.BufferGeometry().setAttribute('position',cutBuffer),cutIndices=[];
  for(let i=1;i<cutBuffer.count-1;i++)cutIndices.push(0,i,i+1);
  cutGeometry.setIndex(cutIndices);
  const raiseLens=new T.Matrix4();
  let radius=NaN,yaw=NaN,pitch=0,cutHeight=-Infinity;
  // The two scene renderers build an ordinary room from this finite 12-unit
  // box. The Kilnreach entrance supplies its own projected rectangular prism.
  const roomPlate={minX:0,minZ:0,maxX:0,maxZ:0,floor:0,thickness:12};
  function roomSupport(room,actor,z){
    const mesh=room.floorMesh;
    if(mesh){
      if(mesh.id!=='floor-starter:K0')return null;
      const [a,,c,,bottom]=mesh.vertices;
      roomPlate.minX=Math.min(a[0],c[0]);roomPlate.maxX=Math.max(a[0],c[0]);
      roomPlate.minZ=Math.min(a[2],c[2]);roomPlate.maxZ=Math.max(a[2],c[2]);
      roomPlate.floor=-a[1];roomPlate.thickness=a[1]-bottom[1];
    }else{
      roomPlate.minX=0;roomPlate.maxX=room.width;roomPlate.minZ=0;roomPlate.maxZ=room.depth;
      roomPlate.floor=room.floor;roomPlate.thickness=12;
    }
    return actor.x>=roomPlate.minX && actor.x<=roomPlate.maxX && z>=roomPlate.minZ &&
      z<=roomPlate.maxZ && actor.y<=roomPlate.floor?roomPlate:null;
  }
  function update(actor,map,support=map.space?.plates?supportBelow(map,actor):null,elevation=0){
    const range=visionWallRadius(map),height=16-actor.y,z=actor.z??0;
    const heading=actor.lookX||actor.lookZ?Math.atan2(actor.lookX,actor.lookZ):(actor.facing<0?-1:1)*Math.PI/2;
    const room=map.space?.plates?null:map.room;
    if(!support && room)support=roomSupport(room,actor,z);
    const changed=updateFloorShadow(support,actor.x,height,z);
    const solidSupport=support && floorShadowPlanes.length;
    // Unrecognized authored meshes retain their original rear closure. Their
    // dimensions alone do not describe the walkable surface or its openings.
    const otherMesh=room?.floorMesh && room.floorMesh.id!=='floor-starter:K0';
    const bottom=solidSupport?-plateFloorAt(support,actor.x,z)-(support.thickness||0):otherMesh?-room.floor:-Infinity;
    if(!changed && radius===range && yaw===heading && pitch===elevation && cutHeight===bottom && origin.x===actor.x && origin.y===height && origin.z===z)return;
    radius=range;yaw=heading;pitch=elevation;cutHeight=bottom;origin.set(actor.x,height,z);
    transform.makeRotationY(yaw);
    if(pitch)transform.multiply(raiseLens.makeRotationX(-pitch));
    transform.scale(uniformScale.setScalar(radius)).setPosition(origin);
    normalMatrix.getNormalMatrix(transform);
    for(let i=0;i<planes.length;i++)planes[i].copy(localPlanes[i]).applyMatrix4(transform,normalMatrix);
    for(let i=0;i<vertices.length;i++)vertices[i].copy(local[i]).applyMatrix4(transform);
    // Seal the exposed shadow on the rear opening. Beyond the support's real
    // silhouette, lower terrain can still be seen through a gap or past a lip.
    cutPoints.length=0;
    if(floorShadowPlanes.length || Number.isFinite(cutHeight)){
      let polygon=vertices.slice(0,sides);
      const mask=floorShadowPlanes.length?floorShadowPlanes:[new T.Plane(new T.Vector3(0,-1,0),cutHeight)];
      for(const plane of mask){
        const clipped=[];
        for(let i=0;i<polygon.length;i++){
          const a=polygon[i],b=polygon[(i+1)%polygon.length];
          const da=plane.distanceToPoint(a),db=plane.distanceToPoint(b);
          if(da>=0)clipped.push(a);
          if((da>=0)!==(db>=0))clipped.push(a.clone().lerp(b,da/(da-db)));
        }
        polygon=clipped;
      }
      cutPoints.push(...polygon);
    }
    for(let i=0;i<cutPoints.length;i++)cutBuffer.setXYZ(i,cutPoints[i].x,cutPoints[i].y,cutPoints[i].z);
    cutBuffer.needsUpdate=true;cutGeometry.setDrawRange(0,Math.max(0,cutPoints.length-2)*3);
  }
  // Most scenery is deep inside the wall. Only the rear plane can intersect
  // anything in this inscribed sphere, independent of the avatar's heading.
  const insideCore=p=>origin.distanceToSquared(p)<(.36*radius)**2;
  const inFloorShadow=p=>floorShadowPlanes.length>0 && floorShadowPlanes.every(plane=>plane.distanceToPoint(p)>=0);
  function containsField(p){return planes[0].distanceToPoint(p)>=-1e-6 &&
    (insideCore(p)||planes.every(plane=>plane.distanceToPoint(p)>=-1e-6));}
  const contains=p=>containsField(p) && !inFloorShadow(p);
  function visibleFrom(eye,p){
    if(!contains(p))return false;
    const from=planes[0].distanceToPoint(eye),to=planes[0].distanceToPoint(p);
    if(from>=0 || to-from<1e-6 || !cutPoints.length)return true;
    intersection.lerpVectors(eye,p,-from/(to-from));
    const covered=floorShadowPlanes.length?inFloorShadow(intersection):intersection.y<cutHeight;
    return !covered || !containsField(intersection);
  }
  // A facet can discard pixels only if some submitted vertex can reach its
  // outside. Bound the actual world batches, including their far-image shells.
  // Using a few plane-count variants avoids recompilation for every facet count.
  const batchBox=new T.Box3(),meshBox=new T.Box3(),center=new T.Vector3(),scale=new T.Vector3();
  const versions=new WeakMap(),activePlanes=[];
  function gpuPlanes(opaque,transparent,camera,wallStars){
    batchBox.makeEmpty();
    for(const batch of [opaque,transparent])for(const {object,material} of batch){
      // The sky mesh defines the boundary. skyPoint already clips each star
      // against it, so a box around the entire sky would include empty corners.
      if(object.geometry===geometry || object===wallStars)continue;
      if(object.isInstancedMesh || object.isSkinnedMesh || object.morphTargetInfluences?.length)return planes;
      if(object.isSprite){
        center.setFromMatrixPosition(object.matrixWorld);scale.setFromMatrixScale(object.matrixWorld);
        let span=Math.hypot(Math.max(object.center.x,1-object.center.x)*scale.x,
          Math.max(object.center.y,1-object.center.y)*scale.y);
        if(material.sizeAttenuation===false)span*=camera.position.distanceTo(center);
        meshBox.set(center,center).expandByScalar(span);
      }else{
        const g=object.geometry,position=g?.attributes?.position;
        if(!position)return planes;
        // Procedural line endpoints can move while retaining the same geometry.
        if(!g.boundingBox || versions.get(g)!==position.version){
          g.computeBoundingBox();versions.set(g,position.version);
        }
        meshBox.copy(g.boundingBox);
        if(material.defines?.CUTOUT_GUARD!==undefined){
          const size=material.uniforms.sourceSize.value;
          for(const axis of ['x','y']){
            const factor=1+2/size[axis];meshBox.min[axis]*=factor;meshBox.max[axis]*=factor;
          }
        }
        meshBox.applyMatrix4(object.matrixWorld);
      }
      batchBox.union(meshBox);
    }
    activePlanes.length=0;activePlanes.push(planes[0]);
    for(let i=1;i<planes.length;i++){
      const p=planes[i],n=p.normal;
      const distance=p.constant+n.x*(n.x>=0?batchBox.min.x:batchBox.max.x)+
        n.y*(n.y>=0?batchBox.min.y:batchBox.max.y)+n.z*(n.z>=0?batchBox.min.z:batchBox.max.z);
      if(distance<=radius*1e-5)activePlanes.push(p);
    }
    const count=activePlanes.length;
    if(count>16)return planes;
    const bucket=count<=1?1:count<=4?4:count<=8?8:16;
    while(activePlanes.length<bucket)activePlanes.push(planes[0]);
    return activePlanes;
  }
  const geometry=new T.BufferGeometry().setFromPoints(local);geometry.setIndex(triangles);
  const wallPoint=new T.Vector3();
  function skyPoint(direction,clipFloor=true){
    if(planes[0].normal.dot(direction)<=0)return null;
    let distance=Infinity;
    for(let i=1;i<planes.length;i++){
      const facing=-planes[i].normal.dot(direction);
      if(facing>0)distance=Math.min(distance,localPlanes[i].constant*radius/facing);
    }
    if(!Number.isFinite(distance))return null;
    wallPoint.copy(origin).addScaledVector(direction,distance*.998);
    return clipFloor && inFloorShadow(wallPoint)?null:wallPoint;
  }
  return {geometry,cutGeometry,cutPoints,vertices,triangles,transform,planes,floorShadowPlanes,update,containsField,contains,visibleFrom,insideCore,gpuPlanes,skyPoint,
    radiusMetres:()=>radius/unitsPerMetre};
}
