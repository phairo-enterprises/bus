import {supportBelow,plateContains,plateFloorAt,platesInBounds} from './tectonic-plates.js';
import {unitsPerMetre} from './community-geometry.js';
import {tesseractLook} from './arcade-palette.js';

// The courtyard sky originally used this radius in authored world units.
export const VISION_WALL_RADIUS=10000;
export const VISION_WIDTH=.78,VISION_HEIGHT=.42;
// The physical eye has a 16-unit radius. Keep the housing and its opaque
// backing together just below its lower tangent, including during a roll.
export const BLIND_SPOT_DROP=16.5;
export const FOOT_CLEARANCE_RADIUS=16;
const mapRadii=new WeakMap();
const glassRegions=new Set(['mountain-rim','undercourt-basin','basin-skin']);
// Keep the fragment plane budget bounded on mobile. Rank adjacent decks by
// distance to their actual shared edge, independently of the inspection camera.
const neighborLimit=2;
function footprint(plate){
  return plate.corners??[[plate.minX,plate.minZ],[plate.minX,plate.maxZ],
    [plate.maxX,plate.maxZ],[plate.maxX,plate.minZ]];
}
function seamDistance(support,plate,outline,other,x,z){
  let best=Infinity;
  for(let i=0;i<outline.length;i++){
    const [ax,az]=outline[i],[bx,bz]=outline[(i+1)%outline.length];
    const dx=bx-ax,dz=bz-az,length2=dx*dx+dz*dz;
    if(!length2)continue;
    for(let j=0;j<other.length;j++){
      const [cx,cz]=other[j],[ex,ez]=other[(j+1)%other.length];
      if(dx*(cz-az)!==dz*(cx-ax) || dx*(ez-az)!==dz*(ex-ax))continue;
      const c=((cx-ax)*dx+(cz-az)*dz)/length2,e=((ex-ax)*dx+(ez-az)*dz)/length2;
      const lo=Math.max(0,Math.min(c,e)),hi=Math.min(1,Math.max(c,e));
      if(hi<=lo)continue;
      const heightDifference=t=>plateFloorAt(plate,ax+t*dx,az+t*dz)-plateFloorAt(support,ax+t*dx,az+t*dz);
      if(Math.abs(heightDifference(lo))>1e-6 || Math.abs(heightDifference(hi))>1e-6)continue;
      const nearest=Math.max(lo,Math.min(hi,((x-ax)*dx+(z-az)*dz)/length2));
      best=Math.min(best,(ax+nearest*dx-x)**2+(az+nearest*dz-z)**2);
    }
  }
  return best;
}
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
  const transform=new T.Matrix4(),normalMatrix=new T.Matrix3(),origin=new T.Vector3(),bodyCenter=new T.Vector3();
  const vertices=local.map(()=>new T.Vector3()),planes=localPlanes.map(p=>p.clone());
  // Keep the rear boundary on the same datum as the map lip. Only the small
  // part of the world inside the player needs clearance down to the feet.
  const footPlane=new T.Plane(),clearance=[new T.Plane()];
  for(const axis of ['x','y','z'])for(const sign of [-1,1]){
    const normal=new T.Vector3();normal[axis]=sign;
    clearance.push(new T.Plane(normal));
  }
  const worldShadows=[];
  function setWorldNear(footY,enabled){
    const n=planes[0].normal;
    const advance=enabled?Math.max(0,n.x*(bodyCenter.x-origin.x)+n.y*(footY-origin.y)+n.z*(bodyCenter.z-origin.z)):0;
    worldShadows.length=0;
    worldShadows.push(...floorShadows);
    environment.near=null;
    if(advance<=1e-6)return;
    footPlane.copy(planes[0]);footPlane.constant-=advance;
    clearance[0].copy(footPlane).negate();
    clearance[0].constant-=1e-6;
    for(let i=1;i<clearance.length;i++){
      const boundary=clearance[i];
      boundary.constant=FOOT_CLEARANCE_RADIUS-boundary.normal.dot(bodyCenter);
    }
    environment.near=footPlane;
    worldShadows.push(clearance);
  }
  const slots=Array.from({length:1+neighborLimit},()=>({
    planes:[],corners:[],eye:new T.Vector3(),center:new T.Vector3(),thickness:NaN
  }));
  const floorShadowPlanes=slots[0].planes,floorShadows=[],starShadows=[];
  const cutPoints=[],cutPolygons=[],intersection=new T.Vector3(),uniformScale=new T.Vector3();
  // From above a convex support, the four rays through its top edges bound the
  // directions it blocks. Start the cut just below its parallel underside so
  // the physical plate retains the full thickness of its sides from any view.
  function updateFloorShadow(slot,support,x,y,z){
    const {planes:floorShadowPlanes,corners:capCorners,eye:shadowEye,center:shadowCenter}=slot;
    if(!support || glassRegions.has(support.region)){
      const changed=floorShadowPlanes.length!==0;
      floorShadowPlanes.length=0;
      return changed;
    }
    const count=support.corners?.length??4,depth=support.thickness??0;
    const track=count===4 && Boolean(support.nookTrack);
    let changed=!floorShadowPlanes.length || slot.count!==count || slot.track!==track || depth!==slot.thickness;
    for(let i=0;i<count;i++){
      const cx=support.corners?support.corners[i][0]:i<2?support.minX:support.maxX;
      const cz=support.corners?support.corners[i][1]:i===1 || i===2?support.maxZ:support.minZ;
      const cy=-plateFloorAt(support,cx,cz),corner=capCorners[i]??=new T.Vector3();
      if(corner.x!==cx || corner.y!==cy || corner.z!==cz)changed=true;
      corner.set(cx,cy,cz);
    }
    if(!changed && shadowEye.x===x && shadowEye.y===y && shadowEye.z===z)return false;
    shadowEye.set(x,y,z);
    if(changed){
      slot.count=count;slot.track=track;slot.thickness=depth;
      shadowCenter.set(0,0,0);
      for(let i=0;i<count;i++)shadowCenter.add(capCorners[i]);
      shadowCenter.multiplyScalar(1/count);
      floorShadowPlanes.length=count+1;
      const cap=floorShadowPlanes[0]??=new T.Plane();
      cap.setFromCoplanarPoints(capCorners[0],capCorners[1],capCorners[2]);
      if(cap.normal.y>0)cap.negate();
      // A banked Nook bends on A-C. Where D falls below A-B-C, its
      // extension clips the second triangle. Require both undersides
      // before cutting the shadow, using the same thickness and bias.
      if(track && cap.distanceToPoint(capCorners[3])>1e-7){
        const bank=slot.bank??=new T.Plane();
        bank.setFromCoplanarPoints(capCorners[0],capCorners[2],capCorners[3]);
        if(bank.normal.y>0)bank.negate();
        bank.constant+=bank.normal.y*depth-.01;
        floorShadowPlanes.push(bank);
      }
      cap.constant+=cap.normal.y*depth-.01;
    }
    for(let i=0;i<count;i++){
      const side=floorShadowPlanes[i+1]??=new T.Plane();
      side.setFromCoplanarPoints(shadowEye,capCorners[i],capCorners[(i+1)%count]);
      if(side.distanceToPoint(shadowCenter)<0)side.negate();
    }
    return true;
  }
  const cutGeometry=new T.BufferGeometry();
  let cutBuffer;
  const raiseLens=new T.Matrix4();
  const rearDeck=Array.from({length:4},()=>new T.Vector3());
  const deckUp=new T.Vector3(),deckRight=new T.Vector3();
  let radius=NaN,yaw=NaN,pitch=0,roll=0,cutHeight=-Infinity;
  // Unknown rooms use the same finite box as the two scene renderers.
  const roomPlate={minX:0,minZ:0,maxX:0,maxZ:0,floor:0,thickness:12};
  function roomSupport(room,actor,z){
    const mesh=room.floorMesh;
    if(mesh){
      return mesh.support?.find(p=>plateContains(p,actor.x,z) && actor.y<=plateFloorAt(p,actor.x,z)+.001)??null;
    }else{
      roomPlate.minX=0;roomPlate.maxX=room.width;roomPlate.minZ=0;roomPlate.maxZ=room.depth;
      roomPlate.floor=room.floor;roomPlate.thickness=12;
    }
    return actor.x>=roomPlate.minX && actor.x<=roomPlate.maxX && z>=roomPlate.minZ &&
      z<=roomPlate.maxZ && actor.y<=roomPlate.floor?roomPlate:null;
  }
  // A detached pin supplies the eye itself. At the player lens endpoint the
  // field and all blockers use the final optical pose, including smoothing.
  // The rear deck and the clearance box stay registered to the physical ball.
  function update(actor,map,support=map.space?.plates?supportBelow(map,actor):null,elevation=actor.lookPitch??0,bank=actor.lookRoll??0,
      range=visionWallRadius(map),eyeOffset=16,opticalEye=null){
    const x=opticalEye?.x??actor.x,height=opticalEye?.y??(eyeOffset-actor.y),z=opticalEye?.z??(actor.z??0);
    const bodyZ=actor.z??0,bodyY=eyeOffset-actor.y;
    const heading=actor.lookX||actor.lookZ?Math.atan2(actor.lookX,actor.lookZ):(actor.facing<0?-1:1)*Math.PI/2;
    const room=map.space?.plates?null:map.room;
    if(!support && room)support=roomSupport(room,actor,bodyZ);
    let changed=updateFloorShadow(slots[0],support,x,height,z);
    const solidSupport=support && floorShadowPlanes.length;
    const neighbors=[];
    if(solidSupport && map.space?.plates){
      const outline=footprint(support);
      const forwardX=Math.sin(heading)*Math.cos(elevation),forwardY=Math.sin(elevation),
        forwardZ=Math.cos(heading)*Math.cos(elevation);
      for(const p of platesInBounds(map,support.minX,support.maxX,support.minZ,support.maxZ)){
        if(p===support || glassRegions.has(p.region))continue;
        // A top viewed from underneath cannot cast this downward shadow.
        // Extend its plane to the eye before testing, including on a ramp.
        const atEye=p.floor+(p.gradeX?(x-p.minX)*p.gradeX/(p.maxX-p.minX):0)+
          (p.gradeZ?(z-p.minZ)*p.gradeZ/(p.maxZ-p.minZ):0);
        if(height<=-atEye)continue;
        // Every ray through a deck wholly behind the bearing plane stays
        // behind it. Keep the available groups for plates in the avatar field.
        const other=footprint(p);
        if(other.every(([cx,cz])=>forwardX*(cx-x)+forwardY*(-plateFloorAt(p,cx,cz)-height)+
          forwardZ*(cz-z)<-1e-6))continue;
        const distance=seamDistance(support,p,outline,other,x,z);
        if(Number.isFinite(distance))neighbors.push({plate:p,distance});
      }
      neighbors.sort((a,b)=>a.distance-b.distance);
    }
    floorShadows.length=0;starShadows.length=0;
    function addShadow(planes,plate){
      if(!planes.length)return;
      floorShadows.push(planes);
      // The main deck contains four glazed corners. Its solid checks occlude
      // stars at draw time; every other foundation can also clip them here.
      const glassChecker=map.id==='backup-strats' && map.space && !map.space.paving &&
        tesseractLook && plate?.id==='backup-strats' && !plate.workshop;
      if(!glassChecker)starShadows.push(planes);
    }
    addShadow(floorShadowPlanes,support);
    for(let i=0;i<neighborLimit;i++){
      const slot=slots[i+1];
      if(updateFloorShadow(slot,neighbors[i]?.plate,x,height,z))changed=true;
      addShadow(slot.planes,neighbors[i]?.plate);
    }
    // Unrecognized authored meshes retain their original rear closure. Their
    // dimensions alone do not describe the walkable surface or its openings.
    const otherMesh=room?.floorMesh && !room.floorMesh.support;
    const bottom=solidSupport?-plateFloorAt(support,actor.x,bodyZ)-(support.thickness||0):otherMesh?-room.floor:-Infinity;
    if(!changed && radius===range && yaw===heading && pitch===elevation && roll===bank && cutHeight===bottom &&
      origin.x===x && origin.y===height && origin.z===z && bodyCenter.x===actor.x && bodyCenter.y===bodyY && bodyCenter.z===bodyZ)return;
    radius=range;yaw=heading;pitch=elevation;roll=bank;cutHeight=bottom;origin.set(x,height,z);
    bodyCenter.set(actor.x,bodyY,bodyZ);
    transform.makeRotationY(yaw);
    if(pitch)transform.multiply(raiseLens.makeRotationX(-pitch));
    if(roll)transform.multiply(raiseLens.makeRotationZ(roll));
    deckUp.setFromMatrixColumn(transform,1);
    deckRight.setFromMatrixColumn(transform,0);
    // A single upper face extends from below the eyeball into the rear half.
    // It travels with the body even in mid-air, outside all collision and picking layers.
    for(let i=0;i<4;i++){
      rearDeck[i].set(i===1 || i===2 ? radius : -radius,-BLIND_SPOT_DROP,i<2 ? 0 : -radius)
        .applyMatrix4(transform).add(bodyCenter);
    }
    transform.scale(uniformScale.setScalar(radius)).setPosition(origin);
    normalMatrix.getNormalMatrix(transform);
    for(let i=0;i<planes.length;i++)planes[i].copy(localPlanes[i]).applyMatrix4(transform,normalMatrix);
    for(let i=0;i<vertices.length;i++)vertices[i].copy(local[i]).applyMatrix4(transform);
    // Seal the exposed shadow on the rear opening. Beyond the support's real
    // silhouette, lower terrain can still be seen through a gap or past a lip.
    cutPoints.length=0;cutPolygons.length=0;
    const masks=floorShadows.length?floorShadows:
      Number.isFinite(cutHeight)?[[new T.Plane(new T.Vector3(0,-1,0),cutHeight)]]:[];
    let vertexCount=0;
    for(const mask of masks){
      let polygon=vertices.slice(0,sides);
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
      if(polygon.length>=3){
        if(mask===masks[0])cutPoints.push(...polygon);
        cutPolygons.push(polygon);
        vertexCount+=(polygon.length-2)*3;
      }
    }
    if(!cutBuffer || vertexCount>cutBuffer.count){
      cutBuffer=new T.Float32BufferAttribute(new Float32Array(Math.max(vertexCount,(sides+5)*3*slots.length)*3),3);
      cutGeometry.setAttribute('position',cutBuffer);
    }
    let index=0;
    for(const polygon of cutPolygons){
      for(let i=1;i<polygon.length-1;i++){
        for(const p of [polygon[0],polygon[i],polygon[i+1]])cutBuffer.setXYZ(index++,p.x,p.y,p.z);
      }
    }
    cutBuffer.needsUpdate=true;cutGeometry.setDrawRange(0,vertexCount);
  }
  // Most scenery is deep inside the wall. Only the rear plane can intersect
  // anything in this inscribed sphere, independent of the avatar's heading.
  const insideCore=p=>origin.distanceToSquared(p)<(.36*radius)**2;
  const inFloorShadow=p=>floorShadows.some(shadow=>shadow.every(plane=>plane.distanceToPoint(p)>=0));
  function containsField(p){return planes[0].distanceToPoint(p)>=-1e-6 &&
    (insideCore(p)||planes.every(plane=>plane.distanceToPoint(p)>=-1e-6));}
  const worldContains=p=>containsField(p) && !(environment.near && clearance.every(plane=>plane.distanceToPoint(p)>0));
  const contains=p=>containsField(p) && !inFloorShadow(p);
  function aboveDeck(p){return deckUp.dot(intersection.subVectors(p,rearDeck[0]))>1e-6;}
  function deckMasks(eye,p){
    const a=deckUp.dot(intersection.subVectors(eye,rearDeck[0])),b=deckUp.dot(intersection.subVectors(p,rearDeck[0]));
    if(a<=0 || b>=0)return false;
    intersection.lerpVectors(eye,p,a/(a-b)).sub(bodyCenter);
    const depth=intersection.dot(planes[0].normal);
    return depth<=0 && depth>=-radius && Math.abs(intersection.dot(deckRight))<=radius;
  }
  function visibleFrom(eye,p){
    if(!contains(p))return false;
    if(deckMasks(eye,p))return false;
    const from=planes[0].distanceToPoint(eye),to=planes[0].distanceToPoint(p);
    if(from>=0 || to-from<1e-6 || !cutPolygons.length)return true;
    intersection.lerpVectors(eye,p,-from/(to-from));
    const covered=floorShadows.length?inFloorShadow(intersection):intersection.y<cutHeight;
    return !covered || !containsField(intersection);
  }
  // A facet can discard pixels only if some submitted vertex can reach its
  // outside. Bound the actual world batches, including their far-image shells.
  // Using a few plane-count variants avoids recompilation for every facet count.
  const batchBox=new T.Box3(),meshBox=new T.Box3(),center=new T.Vector3(),scale=new T.Vector3();
  const versions=new WeakMap(),activePlanes=[];
  function gpuPlanes(opaque,transparent,camera,wallStars,field=planes){
    batchBox.makeEmpty();
    for(const batch of [opaque,transparent])for(const {object,material} of batch){
      // The sky mesh defines the boundary. skyPoint already clips each star
      // against it, so a box around the entire sky would include empty corners.
      if(object.geometry===geometry || object===wallStars)continue;
      if(object.isInstancedMesh || object.isSkinnedMesh || object.morphTargetInfluences?.length)return field;
      if(object.isSprite){
        center.setFromMatrixPosition(object.matrixWorld);scale.setFromMatrixScale(object.matrixWorld);
        let span=Math.hypot(Math.max(object.center.x,1-object.center.x)*scale.x,
          Math.max(object.center.y,1-object.center.y)*scale.y);
        if(material.sizeAttenuation===false)span*=camera.position.distanceTo(center);
        meshBox.set(center,center).expandByScalar(span);
      }else{
        const g=object.geometry,position=g?.attributes?.position;
        if(!position)return field;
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
    activePlanes.length=0;activePlanes.push(field[0]);
    for(let i=1;i<planes.length;i++){
      const p=planes[i],n=p.normal;
      const distance=p.constant+n.x*(n.x>=0?batchBox.min.x:batchBox.max.x)+
        n.y*(n.y>=0?batchBox.min.y:batchBox.max.y)+n.z*(n.z>=0?batchBox.min.z:batchBox.max.z);
      if(distance<=radius*1e-5)activePlanes.push(p);
    }
    const count=activePlanes.length;
    if(count>16)return field;
    const bucket=count<=1?1:count<=4?4:count<=8?8:16;
    while(activePlanes.length<bucket)activePlanes.push(field[0]);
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
    return clipFloor && starShadows.some(shadow=>shadow.every(plane=>plane.distanceToPoint(wallPoint)>=0))?null:wallPoint;
  }
  const environment={planes,near:null,floorShadows:worldShadows,starShadows,containsField:worldContains};
  return {geometry,cutGeometry,cutPoints,cutPolygons,rearDeck,aboveDeck,origin,vertices,triangles,transform,planes,floorShadowPlanes,floorShadows,starShadows,update,containsField,contains,visibleFrom,insideCore,gpuPlanes,skyPoint,environment,setWorldNear,
    get opticalEye(){return origin.equals(bodyCenter)?null:origin;},
    radiusMetres:()=>radius/unitsPerMetre};
}
