export const cameraModes=[['follow','Third person'],['director','Cinematic camera'],['close','Close follow'],
  ['wide','Wide follow'],['first','First person'],['free','Free camera']];

// The movement lattice is finer than a visible pixel. Keep the exact pose
// for physics and meter reads. Floor gives the same cell on both sides of zero.
export function pixelPose(actor){
  const x=Math.floor(actor.x),y=Math.floor(actor.y),z=Math.floor(actor.z??0);
  return x===actor.x && y===actor.y && z===(actor.z??0) ? actor : {...actor,x,y,z};
}

// Move the lens by the unconsumed fraction only when smoothing is enabled.
// The displayed body stays on its simulation cell. At the first-person
// stop the visibility origin tracks the final fractional lens position.
export function applyCameraFraction(camera,source,body,view,station) {
  if(source===body || (view==='director' && station))return;
  camera.position.x+=source.x-body.x;
  camera.position.y+=body.y-source.y;
  camera.position.z+=(source.z??0)-(body.z??0);
}

const initialZoom=view=>view==='first'?5:1;

export const cameraZoomPercents=[.0001,.001,.01,.1,1,3,5,10,20,40,65,85,100,125,160,200,250,350,500];
export const followHeightOptions=[[-100,'Body height'],[-50,'Low'],[0,'Standard'],[25,'Elevated']];
export const hasFollowHeight=view=>view==='follow' || view==='close' || view==='wide';
export const atAvatarEye=(view,zoom)=>view==='first' || (hasFollowHeight(view) && zoom>=5);
// The collision/render sphere has a 16-unit radius and its origin is at its feet.
export const avatarCrownHeight=32;
export const avatarRadius=avatarCrownHeight/2;
const shoulderRight=avatarRadius+2, shoulderUp=4;

// At the ordinary follow stop the avatar center sits 72% down the viewport.
// Blend back to the established close rail before its shared second-eye stop.
export function defaultFollowLift(depth,fov,zoom,closeLift){
  const framed=.44*depth*Math.tan(fov*Math.PI/360);
  return closeLift+(framed-closeLift)*Math.max(0,Math.min(1,2-zoom));
}

export function shoulderZoomPivot(camera,bodyCenter){
  camera.updateMatrix();
  const m=camera.matrix.elements;
  bodyCenter.x+=shoulderRight*m[0]+shoulderUp*m[4];
  bodyCenter.y+=shoulderRight*m[1]+shoulderUp*m[5];
  bodyCenter.z+=shoulderRight*m[2]+shoulderUp*m[6];
}

export function createFollowCameraHeight(storage){
  const key='max.plate.camera-height.v1',saved=new Map();
  const stop=zoom=>{
    const rounded=Number(zoom.toPrecision(9));
    return rounded===5 && zoom<5?zoom:Math.max(Number.EPSILON,rounded);
  };
  const validZoom=z=>Number.isFinite(z) && z>=Number.EPSILON && z<5;
  const validHeight=value=>followHeightOptions.some(([height])=>height===value);
  let sightline='elevated',nearEndpoint='head';
  try{
    storage??=globalThis.localStorage;
    if(storage?.getItem('max.plate.near-endpoint')==='barrel')nearEndpoint='barrel';
    const savedSightline=storage?.getItem('max.plate.follow-sightline');
    if(['elevated','level','shoulder'].includes(savedSightline))sightline=savedSightline;
    else if(storage?.getItem('max.plate.level-follow')==='true')sightline='level';
    const pairs=JSON.parse(storage?.getItem(key)??'[]');
    if(Array.isArray(pairs))for(const pair of pairs){
      if(Array.isArray(pair) && validZoom(pair[0]) && validHeight(pair[1]))saved.set(stop(pair[0]),pair[1]);
    }
  }catch{}
  let sorted=[],lastZoom,lastHeight;
  function rebuild(){
    // Untouched menu stops keep their factory height. A hand-set wheel or
    // pinch position also becomes a stop, so revisiting it works both ways.
    const stops=new Map([Number.EPSILON,...cameraZoomPercents.map(n=>n/100)].map(z=>[stop(z),0]));
    for(const [z,value] of saved)stops.set(z,value);
    sorted=[...stops].sort(([a],[b])=>a-b);lastZoom=undefined;
  }
  rebuild();
  function at(zoom){
    if(!saved.size || !validZoom(zoom))return 0;
    if(zoom===lastZoom)return lastHeight;
    lastZoom=zoom;
    const z=stop(zoom),upper=sorted.findIndex(([level])=>level>=z);
    if(upper===0 || sorted[upper][0]===z)return lastHeight=sorted[upper][1];
    const [lo,a]=sorted[upper-1],[hi,b]=sorted[upper];
    return lastHeight=a+(b-a)*Math.log(zoom/lo)/Math.log(hi/lo);
  }
  function set(view,zoom,value){
    if(!hasFollowHeight(view) || !validZoom(zoom) || !validHeight(value))return false;
    saved.set(stop(zoom),value);rebuild();
    try{storage?.setItem(key,JSON.stringify([...saved]));}catch{}
    return true;
  }
  function orbitPitch(view,zoom,pitch,arm,lift){
    const height=hasFollowHeight(view)?at(zoom):0;
    if(!height)return pitch;
    // Calibrate shoulder against each follow rig's neutral lift above the eye.
    // Rotate around the existing aim and restore the eye direction at 500%.
    const angle=Math.asin(Math.min(1,lift/arm));
    return pitch+height/100*angle*Math.min(1,(5-zoom)/4);
  }
  function setSightline(value){
    if(!['elevated','level','shoulder'].includes(value))return false;
    sightline=value;
    try{
      storage?.setItem('max.plate.follow-sightline',value);
      storage?.setItem('max.plate.level-follow',String(value==='level'));
    }catch{}
    return true;
  }
  function setNearEndpoint(value){
    if(value!=='head' && value!=='barrel')return false;
    nearEndpoint=value;
    try{storage?.setItem('max.plate.near-endpoint',value);}catch{}
    return true;
  }
  return {at,set,orbitPitch,setSightline,setNearEndpoint,setLevel:value=>setSightline(value?'level':'elevated'),
    get nearEndpoint(){return nearEndpoint;},get sightline(){return sightline;},get level(){return sightline==='level';}};
}

// The normal rail already interpolates toward the crown. Replace just that
// endpoint's contribution, preserving the optical axis and the outer frame.
// Equipment reports a barrel offset from the feet in world X/Z and Y-up units.
export function applyNearEndpoint(camera,zoom,nearEndpoint,barrel) {
  if(nearEndpoint!=='barrel' || zoom<=1)return;
  const weight=Math.min(1,1-(5/zoom-1)/4);
  const x=(barrel?.x??0)*weight, y=((barrel?.height??20)-avatarCrownHeight)*weight, z=(barrel?.z??0)*weight;
  camera.position.x+=x;camera.position.y+=y;camera.position.z+=z;
  const shell=camera.userData.followShell;
  if(shell){
    camera.updateMatrix();
    const m=camera.matrix.elements;
    shell.x-=x*m[0]+y*m[1]+z*m[2];
    shell.y-=x*m[4]+y*m[5]+z*m[6];
    shell.depth+=x*m[8]+y*m[9]+z*m[10];
  }
}

// Preserve the neutral framing of the lens in its own right/up/back basis.
// Orbiting only its arm about a world-up offset otherwise sends the body up
// the screen during a pitch turn and across it during a bank. The optical
// axis stays parallel to the original aim, including the shoulder sightline.
export function stabilizeFollowFrame(camera,body,{zoom,arm,advance,lift,neutralPitch,sightline}){
  if(zoom>=5){camera.userData.followShell=null;return;}
  const position=camera.position,level=sightline!=='elevated';
  const cosine=Math.cos(neutralPitch),sine=Math.sin(neutralPitch);
  const restUp=lift*cosine+advance*sine,restDepth=arm+lift*sine-advance*cosine;
  const pivot=(zoom>1 || level)?avatarRadius:0;
  const travel=zoom>1?(5/zoom-1)/4:1/zoom;
  const refUp=pivot*cosine+(restUp-pivot*cosine)*travel;
  const refDepth=pivot*sine+(restDepth-pivot*sine)*travel;
  camera.updateMatrix();
  const m=camera.matrix.elements,x=position.x-body.x,y=position.y-body.y,z=position.z-body.z;
  const depth=x*m[8]+y*m[9]+z*m[10],up=x*m[4]+y*m[5]+z*m[6];
  if(sightline==='shoulder'){
    // The outer lens travels on a line through the shoulder. A viewport
    // percentage would move that line farther from the avatar at every stop.
    const outer=Math.min(1,travel),side=shoulderRight*outer,raise=shoulderUp*outer;
    const axial=zoom<.25?depth:arm*travel;
    const crown=avatarRadius*(1-outer);
    // Retain registration through pitch and bank until the camera enters
    // the sphere. The final span connects to the crown in world space.
    const t=Math.max(0,Math.min(1,axial/avatarRadius)),local=t*t*(3-2*t);
    const upOffset=raise+crown*local;
    position.set(body.x+side*m[0]+upOffset*m[4]+axial*m[8],
      body.y+crown*(1-local)+side*m[1]+upOffset*m[5]+axial*m[9],
      body.z+side*m[2]+upOffset*m[6]+axial*m[10]);
    if(zoom>1){
      const ref=camera.userData.followShell??={};
      ref.x=-side;ref.y=-(crown+raise);ref.depth=axial;
    }else camera.userData.followShell=null;
    return;
  }
  // The enclosing overview already fits the rotated vision volume. Preserve
  // its chosen depth and adjust by the same screen slope as ordinary follow.
  const far=zoom<.25;
  const targetDepth=far?depth:refDepth;
  const targetUp=far && refDepth>0?refUp/refDepth*depth:refUp;
  // Once the center has passed below the close lens and is less than one
  // radius deep, meet the physical crown continuously at the 500% stop.
  // The crown is fixed in world space even when the eye looks straight down.
  const t=Math.max(0,Math.min(1,refDepth/avatarRadius));
  const weight=t*t*(3-2*t);
  const dy=(targetUp-up)*weight,dz=(targetDepth-depth)*weight;
  if(zoom>1){
    const ref=camera.userData.followShell??={};
    ref.x=0;ref.y=-refUp;ref.depth=refDepth;
  }else camera.userData.followShell=null;
  position.x+=dy*m[4]+dz*m[8];
  position.y+=dy*m[5]+dz*m[9];
  position.z+=dy*m[6]+dz*m[10];
}

// First person occupies the eye endpoint of the follow rail. Free camera
// keeps its own zoom and restores the previous rail on return.
export function createCameraViewState(savedMode,onChange=()=>{}){
  let view=cameraModes.some(([id])=>id===savedMode)?savedMode:'follow';
  // The car borrows the current camera. Its temporary zoom stays separate
  // from the underlying avatar, opening and free-camera return stops.
  let vehicle;
  function focusVehicle(mode){
    if(!mode){vehicle=null;return;}
    if(mode!=='follow' && mode!=='director')return;
    vehicle={mode,zoom:vehicle?.zoom??(borrowed()?openingZoom:zoom)};
  }
  let zoom=initialZoom(view),returnView,returnZoom,cinematic=false,opening=false,openingZoom=1;
  function select(mode){
    if(mode===view || !cameraModes.some(([id])=>id===mode))return;
    if(mode==='free'){returnView=view;returnZoom=zoom;}
    zoom=view==='free' && mode===returnView?returnZoom:initialZoom(mode);
    view=mode;
    onChange(view);
  }
  const minimum=()=>view==='free'?1:view==='director'?2**-20:Number.EPSILON;
  function setZoom(value){
    if(!Number.isFinite(value))return;
    if(vehicle){
      vehicle.zoom=Math.max(vehicle.mode==='director'?2**-20:Number.EPSILON,Math.min(5,value));
      return;
    }
    if(opening&&borrowed()){
      // Pulling the opening lens back never writes to the gameplay rail.
      openingZoom=Math.max(2**-20,Math.min(5,value));return;
    }
    if(view==='first' && value<5)select('follow');
    zoom=Math.max(minimum(),Math.min(5,value));
  }
  // A macro borrows the cinematic lens for its fixed simulation ticks. Keep
  // the selected lens and zoom intact, including the full first-person stop.
  const borrowed=()=>opening || cinematic && view!=='director' && view!=='free';
  return {select,setZoom,focusVehicle,get vehicle(){return vehicle?.mode;},setCinematic(active,demo=false){
      cinematic=Boolean(active);opening=cinematic&&Boolean(demo);
      if(!opening)openingZoom=1;
    },
    get view(){return vehicle?.mode??(borrowed()?'director':view);},
    get zoom(){return vehicle?.zoom??(borrowed()?openingZoom:zoom);},
    get minZoom(){
      if(vehicle)return vehicle.mode==='director'?2**-20:Number.EPSILON;
      return opening&&borrowed()?2**-20:minimum();
    }};
}

// The observer can orbit the avatar's field from either side. The optical
// near plane protects precision. The body owns the visibility boundary.
export function setAvatarClip(camera,x,y,z,radius,rearDeck=[]){
  camera.updateMatrixWorld();
  const m=camera.matrixWorld.elements;
  const depth=-((x-m[12])*m[8]+(y-m[13])*m[9]+(z-m[14])*m[10]);
  // The rectangular backing's diagonal is longer than the field radius.
  // Include the actual rotated corners at both ends of the depth interval.
  let nearest=depth-radius,farthest=depth+radius;
  for(const corner of rearDeck){
    const d=depth-(corner.x-x)*m[8]-(corner.y-y)*m[9]-(corner.z-z)*m[10];
    nearest=Math.min(nearest,d);farthest=Math.max(farthest,d);
  }
  const near=Math.max(1,Math.floor(nearest)-1);
  const far=Math.max(near+2,Math.ceil(farthest)+1);
  if(camera.near!==near || camera.far!==far){
    camera.near=near;camera.far=far;camera.updateProjectionMatrix();
  }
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
    {x:(1+nx)*width/2,y:(1-ny)*height/2,radius:height*.5*p[5]*avatarRadius/depth}:null;
}

const circleDirections=Array.from({length:96},(_,i)=>{
  const a=i*2*Math.PI/96;
  return [Math.cos(a),Math.sin(a)];
});

// A close sphere can cover the display even when its center is behind the
// near plane or below the screen. For each direction in the image, the
// silhouette is the tangent to the sphere's circular section in that plane,
// or a rim of the section where the lens clips it.
export function avatarScreenFootprint(camera,anchor,width,height,radius=avatarRadius){
  const m=camera.matrixWorldInverse.elements;
  const x=anchor.x,y=anchor.y,z=anchor.z;
  const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13];
  const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
  return projectedBall(camera,cx,cy,depth,width,height,camera.near,camera.far,radius);
}

function projectedBall(camera,cx,cy,depth,width,height,near,far,r=avatarRadius){
  const p=camera.projectionMatrix.elements;
  const lo=Math.max(near,depth-r),hi=Math.min(far,depth+r);
  if(hi<=lo)return [];
  const span=d=>Math.sqrt(Math.max(0,r*r-(d-depth)**2));
  const loSpan=span(lo),hiSpan=span(hi);
  let points=circleDirections.map(([u,v])=>{
    const a=cx*u+cy*v,l2=a*a+depth*depth;
    let d=(a+loSpan)/lo>=(a+hiSpan)/hi?lo:hi;
    if(l2>r*r){
      const tangent=depth*(1-r*r/l2)-a*r*Math.sqrt(l2-r*r)/l2;
      if(tangent>lo && tangent<hi && (a+span(tangent))/tangent>(a+span(d))/d)d=tangent;
    }
    const s=span(d);
    return [width*.5*(1-p[8]+p[0]*(cx+s*u)/d),height*.5*(1+p[9]-p[5]*(cy+s*v)/d)];
  });
  for(const [axis,edge,side] of [[0,0,1],[0,width,-1],[1,0,1],[1,height,-1]]){
    const clipped=[];
    if(!points.length)break;
    let a=points.at(-1),da=side*(a[axis]-edge);
    for(const b of points){
      const db=side*(b[axis]-edge);
      if((da<0)!==(db<0)){
        const t=da/(da-db);
        clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
      }
      if(db>=0)clipped.push(b);
      a=b;da=db;
    }
    points=clipped;
  }
  return points;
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

// Solve the close stop with the same rail equations as the primary lens.
// Freeze only optical distance. Turning, banking and actor motion remain live.
export const secondViewZoom=2;
export function setSecondViewEye(camera,body,frame,nearEndpoint,barrel){
  camera.userData.secondEye=null;
  if(!frame)return;
  const close=camera.userData.secondCamera??=new camera.constructor();
  close.position.copy(body);close.quaternion.copy(camera.quaternion);
  stabilizeFollowFrame(close,body,{...frame,zoom:secondViewZoom});
  applyNearEndpoint(close,secondViewZoom,nearEndpoint,barrel);
  camera.userData.secondEye=close.position;
}

export function cameraBasis(camera){
  const m=camera.matrixWorld.elements;
  const ref=camera.userData.followShell,p=camera.projectionMatrix.elements;
  if(ref){
    const key=[ref.x,ref.y,ref.depth,p[0],p[5],p[8],p[9]];
    // Keep the aperture where the neutral view revealed it. Current pitch
    // still clips it to the real shell when that shell crosses the viewport.
    if(!ref.last || key.some((v,i)=>v!==ref.last[i])){
      ref.last=key;ref.points=projectedBall(camera,ref.x,ref.y,ref.depth,1,1,1,Infinity);
    }
  }
  return {right:{x:m[0],y:m[1],z:m[2]},up:{x:m[4],y:m[5],z:m[6]},
    forward:{x:-m[8],y:-m[9],z:-m[10]},eye:{x:m[12],y:m[13],z:m[14]},
    projection:{x:p[0],y:p[5],offsetX:p[8],offsetY:p[9]},
    neutralShell:ref?.points,
    secondEye:camera.userData.secondEye,near:camera.near,far:camera.far,fov:camera.fov,aspect:camera.aspect,levelFollowDepth:camera.userData.levelFollowDepth};
}

// Depth bands bound the radial error of one spherical image while allowing
// separate projections for scenery lying at different distances in one face.
export function radialBand(distance){
  return Math.floor(Math.log2(Math.max(1,distance))*6);
}

