// The movable lens projects the world from behind its avatar. Placing the
// primary depth plane through the avatar removes intervening surfaces for
// every yaw and pitch, including triangles that straddle the plane.
export function setAvatarClip(camera,x,y,z,firstPerson){
  camera.updateMatrixWorld();
  const m=camera.matrixWorld.elements;
  const depth=-((x-m[12])*m[8]+(y-m[13])*m[9]+(z-m[14])*m[10]);
  const near=firstPerson ? 1 : Math.max(1,depth);
  const far=near+24000;
  if(camera.near!==near || camera.far!==far){
    camera.near=near;
    camera.far=far;
    camera.updateProjectionMatrix();
  }
}

export function floorInFollowView(view,plate,eye){
  if(!plate || !['follow','close','wide'].includes(view))return null;
  const top=-plate.floor-(plate.gradeX||0)*(eye.x-plate.minX)/(plate.maxX-plate.minX)
    -(plate.gradeZ||0)*(eye.z-plate.minZ)/(plate.maxZ-plate.minZ);
  return eye.y>top ? plate.id : null;
}

// The body still clips the world. Only its real supporting ground can
// continue in front of that plane, using the same authored meshes and gaps.
export function createForegroundFloor(T,renderer,lights,apertureMask){
  const scene=new T.Scene(),floor=new T.Group(),lens=new T.PerspectiveCamera();
  const lamps=lights.map(light=>light.clone());
  scene.add(floor,...lamps);
  if(apertureMask)scene.add(apertureMask);
  const byPlate=new Map(),drawing=createDrawingCamera(T);
  let lastId;
  function index(stage){
    floor.clear();byPlate.clear();lastId=null;
    stage.traverse(mesh=>{
      const id=mesh.userData.plateId;
      if(!id || !mesh.userData.staticGround || !mesh.isMesh)return;
      if(!byPlate.has(id))byPlate.set(id,[]);
      byPlate.get(id).push(mesh);
    });
  }
  function draw(id,camera,anchor){
    const sources=byPlate.get(id);
    if(!sources || camera.near<=1)return;
    if(id!==lastId){
      floor.clear();lastId=id;
      for(const source of sources){
        const copy=new T.Mesh(source.geometry,source.material);
        copy.matrixAutoUpdate=false;floor.add(copy);
      }
    }
    for(let i=0;i<sources.length;i++){
      floor.children[i].matrix.copy(sources[i].matrixWorld);
      floor.children[i].matrixWorldNeedsUpdate=true;
    }
    for(let i=0;i<lights.length;i++)lamps[i].color.copy(lights[i].color);
    lens.copy(camera,false);lens.near=Math.max(1,camera.near*.00001);lens.far=camera.near+.005;
    lens.updateProjectionMatrix();
    const auto=renderer.autoClear;
    try{
      renderer.autoClear=false;renderer.clearDepth();
      renderer.render(scene,drawing(lens,anchor));
    }finally{renderer.autoClear=auto;}
  }
  return {index,draw};
}

// The caller first aims the 100% view. Moving the lens along the original
// ray through the anchor preserves its screen position for every zoom. The
// orientation and perspective projection remain those of the optical camera.
export function zoomAbout(camera,anchor,zoom){
  if(zoom!==1)camera.position.sub(anchor).multiplyScalar(1/zoom).add(anchor);
}

export function avatarScreenAnchor(camera,anchor,width,height,firstPerson){
  if(firstPerson)return {x:width/2,y:height/2,radius:16};
  const m=camera.matrixWorld.elements,p=camera.projectionMatrix.elements;
  const x=anchor.x-m[12],y=anchor.y-m[13],z=anchor.z-m[14];
  const depth=-(m[8]*x+m[9]*y+m[10]*z);
  if(depth<camera.near || depth>camera.far)return null;
  const nx=p[0]*(m[0]*x+m[1]*y+m[2]*z)/depth-p[8];
  const ny=p[5]*(m[4]*x+m[5]*y+m[6]*z)/depth-p[9];
  return Math.abs(nx)<=1 && Math.abs(ny)<=1 ?
    {x:(1+nx)*width/2,y:(1-ny)*height/2,radius:height*.5*p[5]*16/depth}:null;
}

// At the widest zoom the optical eye can be hundreds of millions of units
// away. Move the GPU's view origin nearer the geometry and fold exactly the
// inverse translation into projection on the CPU, in double precision.
export function createDrawingCamera(T){
  const drawing=new T.PerspectiveCamera(), offset=new T.Vector3(), shift=new T.Matrix4();
  const maxOffset=32768;
  return (optical,anchor)=>{
    const distance=optical.position.distanceTo(anchor);
    if(distance<=maxOffset)return optical;
    drawing.position.copy(optical.position).sub(anchor).multiplyScalar(maxOffset/distance).add(anchor);
    drawing.quaternion.copy(optical.quaternion);drawing.up.copy(optical.up);
    drawing.layers.mask=optical.layers.mask;
    drawing.near=optical.near;drawing.far=optical.far;drawing.fov=optical.fov;drawing.aspect=optical.aspect;
    drawing.updateMatrixWorld();
    offset.copy(drawing.position).applyMatrix4(optical.matrixWorldInverse);
    drawing.projectionMatrix.copy(optical.projectionMatrix).multiply(shift.makeTranslation(offset.x,offset.y,offset.z));
    drawing.projectionMatrixInverse.copy(drawing.projectionMatrix).invert();
    return drawing;
  };
}

export function projectSpeechPoint(T,camera,point){
  const spot=new T.Vector3(point.x,-point.y+48,point.z).applyMatrix4(camera.matrixWorldInverse);
  // The play camera clips geometry at the body's midpoint. An overhead label
  // can be slightly nearer than that plane and still lie in front of the eye.
  if(spot.z>=-1 || spot.z < -camera.far)return null;
  spot.applyMatrix4(camera.projectionMatrix);
  if(!Number.isFinite(spot.z) || Math.abs(spot.x)>1 || Math.abs(spot.y)>1)return null;
  return {x:(spot.x+1)/2,y:(1-spot.y)/2};
}

export function cameraBasis(camera){
  const m=camera.matrixWorld.elements;
  return {right:{x:m[0],y:m[1],z:m[2]},up:{x:m[4],y:m[5],z:m[6]},
    forward:{x:-m[8],y:-m[9],z:-m[10]},eye:{x:m[12],y:m[13],z:m[14]},
    near:camera.near,far:camera.far,fov:camera.fov,aspect:camera.aspect};
}

// Depth bands bound the radial error of one spherical image while allowing
// separate projections for scenery lying at different distances in one face.
export function radialBand(distance){
  return Math.floor(Math.log2(Math.max(1,distance))*6);
}

