import {arcadeColors,arcadeFinish} from './arcade-palette.js';
import {createGravyAvatar} from './gravy-avatar.js';
import {plateFloorAt} from './tectonic-plates.js?v=void-20261202-1';
import {buildDestinationGeometry} from './cabinet-preview.js';

const pedestalRadius=316, roomRadius=555, straight=405;
const gateOffset=straight+roomRadius-90, arrivalScale=.8;
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));

function chamberWalls(x,z,floor,color){
  const finish=arcadeFinish(color),walls=[];
  const box=(x,z,width,depth,angle,top,bottom,color)=>walls.push({x,z,width,depth,angle,top,bottom,color});
  const rim=[];
  for(const end of [1,-1])for(let i=0;i<=20;i++){
    const a=(end===1?0:Math.PI)+Math.PI*i/20;
    rim.push([x+roomRadius*Math.cos(a),z+end*straight+roomRadius*Math.sin(a)]);
  }
  for(let i=0;i<rim.length;i++){
    const a=rim[i],b=rim[(i+1)%rim.length],cx=(a[0]+b[0])/2,cz=(a[1]+b[1])/2;
    if(Math.abs(cx-x)<90 && Math.abs(cz-z)>straight+roomRadius*.8)continue;
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]),angle=-Math.atan2(b[1]-a[1],b[0]-a[0]);
    box(cx,cz,length+1,11,angle,floor-144,floor,finish.dark);
    box(cx,cz,length+1,13,angle,floor-146.5,floor-143.5,finish.accent);
  }
  for(const end of [-1,1]){
    const cz=z+end*gateOffset;
    for(const dx of [-42,42])box(x+dx,cz,9,14,0,floor-86,floor,finish.edge);
    box(x,cz,96,16,0,floor-92,floor-84,arcadeFinish(end===1?arcadeColors.green:arcadeColors.orange).accent);
  }
  return walls;
}

export function cabinetExhibit(state,device,zoom,destination) {
  const radius=clamp(166/Math.max(.01,zoom),92,300);
  const {x,y,z}=Math.hypot(state.actor.x-device.x,state.actor.z-device.z)<=radius ? device : state.actor;
  const floor=y+52, base=state.map.space;
  const solids=base.solids.filter(s=>Math.abs(s.x-x)<=radius && Math.abs(s.z-z)<=radius);
  const plates=[],sourcePlates=[];
  for(const p of base.plates) {
    const minX=Math.max(p.minX,x-radius),maxX=Math.min(p.maxX,x+radius);
    const minZ=Math.max(p.minZ,z-radius),maxZ=Math.min(p.maxZ,z+radius);
    if(minX>=maxX || minZ>=maxZ)continue;
    sourcePlates.push(p);
    const top=plateFloorAt(p,minX,minZ);
    plates.push({...p,minX,maxX,minZ,maxZ,floor:top,gradeX:plateFloorAt(p,maxX,minZ)-top,gradeZ:plateFloorAt(p,minX,maxZ)-top});
  }
  const exhibit={x,y,z,radius,device:device.id,name:device.name,color:device.color,destinationCampaign:destination?.campaign,
    devices:state.devices.filter(d=>Math.abs(d.x-x)<radius+38 && Math.abs(d.z-z)<radius+38),
    sourceLayout:state.map.worldLayout && {places:state.map.worldLayout.places,signature:state.map.worldLayout.signature},
    peers:(state.peers??[]).filter(p=>Math.abs(p.x-x)<radius && Math.abs(p.z-z)<radius).map(p=>({x:p.x,y:p.y,z:p.z})),
    sourcePlates,signature:[device.id,x,y,z,radius,state.tick,state.map.worldLayout?.signature,state.map.space.terrainRevision].join('/')};
  const supports=[...plates,{id:'exhibit-plinth',minX:x-pedestalRadius,maxX:x+pedestalRadius,minZ:z-pedestalRadius,maxZ:z+pedestalRadius,floor:y+1,thickness:51}];
  // These same horizontal strips define the rounded, solid floor and its playable footprint.
  for(let i=0;i<32;i++){
    const a=-straight-roomRadius+2*(straight+roomRadius)*i/32, b=-straight-roomRadius+2*(straight+roomRadius)*(i+1)/32;
    const offset=Math.max(0,Math.abs((a+b)/2)-straight), half=Math.sqrt(Math.max(0,roomRadius**2-offset**2));
    supports.push({id:'chamber-'+i,minX:x-half,maxX:x+half,minZ:z+a,maxZ:z+b,floor,thickness:18});
  }
  return {id:'cabinet-exhibit',name:device.name,campaign:"World's Fastest",cabinetExhibit:exhibit,
    spawn:[state.actor.x,state.actor.y],platforms:supports.map(p=>[p.minX,p.floor,p.maxX-p.minX]),exit:null,
    space:{floor,width:x+roomRadius,minX:x-roomRadius,minZ:z-straight-roomRadius,maxZ:z+straight+roomRadius,
      radius:base.radius,spawnZ:state.actor.z,plates:supports,solids,walls:chamberWalls(x,z,floor,device.color),
      gravityFluid:{bottom:floor},terrainRevision:exhibit.signature}};
}

// Rotate the destination's forward course axis into the far half of the pill.
// The saved guest position or course spawn coincides with the walk-through gate.
export function setExhibitDestination(zone,{map,actor,markers=[],peers=[]}){
  const e=zone.cabinetExhibit, s=arrivalScale, gateZ=e.z+gateOffset;
  if(e.arrival)return;
  const start=actor ? {x:actor.x,y:actor.y,z:actor.z??0} :
    {x:map.spawn[0],y:map.spawn[1],z:map.space?.spawnZ??0};
  const bounds={minX:e.x-190,maxX:e.x+190,minZ:gateZ-470,maxZ:gateZ+48};
  const floor=zone.space.floor;
  const arrivals=[];
  function surface(x0,x1,z0,z1,y,grade=0){
    const minX=Math.max(bounds.minX,e.x+s*(z0-start.z)),maxX=Math.min(bounds.maxX,e.x+s*(z1-start.z));
    const sourceNear=gateZ-s*(x1-start.x),sourceFar=gateZ-s*(x0-start.x);
    const minZ=Math.max(bounds.minZ,sourceNear),maxZ=Math.min(bounds.maxZ,sourceFar);
    if(minX>=maxX || minZ>=maxZ)return;
    const slope=grade/(x1-x0);
    arrivals.push({id:'arrival-'+arrivals.length,minX,maxX,minZ,maxZ,
      floor:floor+s*(y-start.y)+(sourceFar-minZ)*slope,gradeZ:-(maxZ-minZ)*slope,thickness:10});
  }
  if(map.room)surface(0,map.room.width,0,map.room.depth,map.room.floor);
  else{
    if(map.surveyRevision){
      for(const p of map.space.plates)surface(p.minX,p.maxX,p.minZ,p.maxZ,p.floor,p.gradeX??0);
    }else for(const [x,y,w] of map.platforms)surface(x,x+w,-24,24,y);
    for(const [x,left,w,right] of map.slopes??[])surface(x,x+w,-24,24,left,right-left);
    for(const p of map.depthCourse?.plates??[])surface(p.minX,p.maxX,p.minZ,p.maxZ,p.floor,p.gradeX??0);
  }
  e.arrival={map,start,bounds,floor,markers,peers};
  e.signature+='/arrival/'+map.id+'/'+[start.x,start.y,start.z].join(',');
  zone.space.terrainRevision=e.signature;
  // Changing this reference invalidates both renderers and fixed-point spatial indexes.
  zone.space.plates=[...zone.space.plates,...arrivals];
}

// Clip crossing triangles and line segments in world coordinates. Preserve the
// cabinet materials, UVs and shading, including the low-resolution screen art.
function limitGeometry(T,obj,bounds,own) {
  const src=obj.geometry, pos=src.getAttribute('position'),uv=src.getAttribute('uv'),normal=src.getAttribute('normal');
  const color=src.getAttribute('color');
  const index=src.index?.array, count=index?.length??pos.count, pts=[],uvs=[],normals=[],colors=[], line=obj.isLineSegments;
  const p=new T.Vector3(),n=new T.Vector3(),normalMatrix=new T.Matrix3().getNormalMatrix(obj.matrixWorld);
  const vertex=i=>{
    const j=index?index[i]:i;
    p.fromBufferAttribute(pos,j).applyMatrix4(obj.matrixWorld);
    if(normal)n.fromBufferAttribute(normal,j).applyMatrix3(normalMatrix).normalize();
    return [p.x,p.y,p.z,uv?uv.getX(j):0,uv?uv.getY(j):0,n.x,n.y,n.z,color?.getX(j)??1,color?.getY(j)??1,color?.getZ(j)??1];
  };
  const put=a=>{pts.push(a[0],a[1],a[2]);if(uv)uvs.push(a[3],a[4]);if(normal)normals.push(a[5],a[6],a[7]);if(color)colors.push(a[8],a[9],a[10]);};
  const planes=[[0,bounds.min.x,1],[0,bounds.max.x,-1],[2,bounds.min.z,1],[2,bounds.max.z,-1]];
  const stride=line?2:3;
  // Reject non-intersecting survey faces before allocating clip polygons.
  // Use the same world transform as the full UV and normal interpolation.
  const measured=obj.userData.surveySurface && !index && stride===3;
  const outside=i=>{
    let left=true,right=true,front=true,back=true;
    for(let k=0;k<3;k++){
      p.fromBufferAttribute(pos,i+k).applyMatrix4(obj.matrixWorld);
      if(p.x>=bounds.min.x)left=false;
      if(p.x<=bounds.max.x)right=false;
      if(p.z>=bounds.min.z)front=false;
      if(p.z<=bounds.max.z)back=false;
    }
    return left||right||front||back;
  };
  for(let i=0;i+stride<=count;i+=stride){
    if(measured&&outside(i))continue;
    let v=Array.from({length:stride},(_,j)=>vertex(i+j));
    for(const [axis,edge,side] of planes){
      const clipped=[];
      for(let k=0;k<v.length;k++){
        const a=v[k],b=v[(k+1)%v.length];
        if((a[axis]-edge)*side>=0)clipped.push(a);
        if((a[axis]<edge && b[axis]>edge)||(a[axis]>edge && b[axis]<edge)){
          const t=(edge-a[axis])/(b[axis]-a[axis]);
          clipped.push(a.map((v,j)=>v+(b[j]-v)*t));
        }
        if(line){if((b[axis]-edge)*side>=0)clipped.push(b);break;}
      }
      v=clipped;if(v.length<stride)break;
    }
    if(line && v.length===2){put(v[0]);put(v[1]);}
    else if(!line)for(let j=1;j+1<v.length;j++){put(v[0]);put(v[j]);put(v[j+1]);}
  }
  if(!pts.length)return null;
  const geo=own(new T.BufferGeometry());
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  if(uv)geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  if(normal)geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  if(color)geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geo;
}

export function freezeCabinetScreens(devices,readFeed,doc) {
  const sources=new Map(),stills=new Map();
  for(const {id} of devices){
    const image=readFeed(id)?.image;
    if(!image)continue;
    let copy=sources.get(image);
    if(!copy){
      const width=image.videoWidth||image.width,height=image.videoHeight||image.height;
      if(!width || !height)continue;
      copy=doc.createElement('canvas');copy.width=width;copy.height=height;
      copy.getContext('2d').drawImage(image,0,0);sources.set(image,copy);
    }
    stills.set(id,copy);
  }
  return stills;
}

export function exhibitScreenMaterial(T,own,image){
  const texture=own(new T.CanvasTexture(image));texture.encoding=T.sRGBEncoding;
  return own(new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
}

function boundedMeshes(T,group,own,bounds,courtyard=false){
  group.updateMatrixWorld(true);
  const frozen=[];
  group.traverseVisible(o=>{
    if(!o.isMesh && !o.isLineSegments && !o.isSprite)return;
    if(o.userData.exhibitOmit)return;
    const b=new T.Box3().setFromObject(o);
    if(!bounds.intersectsBox(b))return;
    const exact=bounds.containsBox(b);
    if(o.isSprite && !exact)return;
    const geo=exact||o.isSprite?o.geometry:limitGeometry(T,o,bounds,own);
    if(!geo&&!o.isSprite)return;
    const c=o.isSprite?new T.Sprite(o.material):o.isLineSegments?new T.LineSegments(geo,o.material):new T.Mesh(geo,o.material);
    if(o.glassLod)c.glassLod=o.glassLod;
    if(exact)o.matrixWorld.decompose(c.position,c.quaternion,c.scale);
    if(o.userData.cabinetScreen)c.userData.frozenCabinetScreen=true;
    c.userData.staticGround=!!o.userData.staticGround;
    if(o.userData.surveySurface){c.userData.surveySurface=true;c.name=o.name;}
    if(courtyard && o.userData.plateId)c.userData.plateId=o.userData.plateId;
    frozen.push(c);
  });
  return frozen;
}

export function mountCabinetExhibit(T,stage,own,box,map) {
  const {x,y,z,radius,color,arrival}=map.cabinetExhibit, bounds=new T.Box3(
    new T.Vector3(x-radius,-Infinity,z-radius),new T.Vector3(x+radius,Infinity,z+radius));
  for(const peer of map.cabinetExhibit.peers){
    const figure=createGravyAvatar(T,own);
    figure.position.set(peer.x,-peer.y,peer.z);figure.children[0].rotation.set(peer.z/16,0,-peer.x/16);
    stage.add(figure);
  }
  const frozen=boundedMeshes(T,stage,own,bounds,true);
  stage.clear();
  for(const mesh of frozen)stage.add(mesh);
  if(arrival){
    const {map:destination,start,floor,bounds:b}=arrival,s=arrivalScale;
    const model=new T.Group();
    buildDestinationGeometry(T,model,own,destination,box,arrival.markers,true);
    for(const peer of arrival.peers){
      const figure=createGravyAvatar(T,own);
      figure.position.set(peer.x,-peer.y,peer.z);model.add(figure);
    }
    model.scale.setScalar(s);model.rotation.y=Math.PI/2;
    // Lift only the paint to avoid z-fighting where the two walkable floors meet.
    model.position.set(x-s*start.z,-floor+s*start.y+.15,z+gateOffset+s*start.x);
    const clip=new T.Box3(new T.Vector3(b.minX,-Infinity,b.minZ),new T.Vector3(b.maxX,Infinity,b.maxZ));
    for(const mesh of boundedMeshes(T,model,own,clip))stage.add(mesh);
  }
  const materials=new Map();
  function paint(c){if(!materials.has(c))materials.set(c,own(new T.MeshStandardMaterial({color:c,flatShading:true,roughness:.88})));return materials.get(c);}
  function block(cx,cy,cz,w,h,d,c){
    const m=new T.Mesh(box,paint(c));m.position.set(cx,-cy,cz);m.scale.set(w,h,d);stage.add(m);return m;
  }
  const finish=arcadeFinish(color);
  // The pedestal dimensions do not depend on the departure lens.
  block(x,y+27,z,pedestalRadius*2,50,pedestalRadius*2,finish.enamel);
  block(x,y+3,z,pedestalRadius*2+2,4,pedestalRadius*2+2,finish.accent);
  const floor=y+52;
  for(const p of map.space.plates.filter(p=>p.id.startsWith('chamber-'))){
    block((p.minX+p.maxX)/2,floor+9,(p.minZ+p.maxZ)/2,p.maxX-p.minX,18,p.maxZ-p.minZ,finish.dark);
  }
  for(const w of map.space.walls){
    const mesh=block(w.x,(w.top+w.bottom)/2,w.z,w.width,w.bottom-w.top,w.depth,w.color);
    mesh.rotation.y=w.angle;
  }
}

export function exhibitEntrancePose(exhibit) {
  // A resident advances up to two pixels per sample. Its final visible
  // chamber pose must cross the arch before the next sample enters the game.
  return {x:exhibit.x,y:exhibit.y+52,z:exhibit.z+gateOffset+2};
}
export function exhibitReturnPath(exhibit,side) {
  const entry=exhibitEntrancePose(exhibit);
  // Stay on the chamber floor outside the raised courtyard snapshot.
  const clearance=pedestalRadius+24;
  const x=exhibit.x+side*clearance;
  return [entry,{x,y:entry.y,z:exhibit.z+clearance},{x,y:entry.y,z:exhibit.z-clearance},
    {...entry,z:exhibit.z-gateOffset-2}];
}
export function exhibitWalkFloor(exhibit,z) {
  return exhibit.y+(Math.abs(z-exhibit.z)<=pedestalRadius?1:52);
}
export function exhibitGate(map,actor) {
  const e=map.cabinetExhibit;
  if(!e || Math.abs(actor.x-e.x)>37 || Math.abs(actor.y-(e.y+52))>52)return null;
  for(const [end,id] of [[1,'enter'],[-1,'return']]){
    if(end*(actor.z-e.z)>=gateOffset)return id;
  }
  return null;
}

// Local chamber recovery only: an admitted step must cross the lateral rim.
// The full cap around either exit is excluded, even outside the arch itself.
function withinExhibitCap(e,pose) {
  return Math.abs(pose.z-e.z)>=gateOffset-52;
}
function outsideExhibitRim(e,pose) {
  return Math.hypot(pose.x-e.x,Math.max(0,Math.abs(pose.z-e.z)-straight))>roomRadius;
}
export function beyondExhibitSide(map,pose) {
  const e=map.cabinetExhibit;
  return Boolean(e && Number.isFinite(pose.x) && Number.isFinite(pose.z) &&
    !withinExhibitCap(e,pose) && outsideExhibitRim(e,pose));
}
export function crossedExhibitSide(map,before,after) {
  const e=map.cabinetExhibit;
  return Boolean(beyondExhibitSide(map,after) && [before.x,before.y,before.z].every(Number.isFinite) &&
    Math.abs(before.y-(e.y+52))<=300 && !withinExhibitCap(e,before) && !outsideExhibitRim(e,before));
}
