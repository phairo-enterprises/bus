import {VISION_WIDTH,VISION_HEIGHT} from './vision-volume.js';
import {createCameraViewState} from './plate-camera.js';

const openingPitch=.67;
const openingFrame=[-1,0,0,0,0,Math.cos(openingPitch),Math.sin(openingPitch),0,0,Math.sin(openingPitch),-Math.cos(openingPitch)];
const bodyHeading=actor=>actor.lookX || actor.lookZ ? Math.atan2(actor.lookX,actor.lookZ) : (actor.facing<0?-1:1)*Math.PI/2;

// For an eye D units behind its target, each frustum edge gives a linear
// lower bound on D. Maximise its dot product over the forward half-ellipsoid
// and the rear map housing. This keeps the complete display legible on a
// wide screen without cropping a side on a narrow one.
function overviewDistance(fov,aspect,radius,ratio,basis,heading,rayX=0,rayY=0){
  const v=.93*Math.tan(fov*Math.PI/360),h=v*aspect;
  const c=Math.cos(heading),s=Math.sin(heading);
  function extent(axis,weight){
    const wx=basis[8]+basis[axis]*weight,y=basis[9]+basis[axis+1]*weight,wz=basis[10]+basis[axis+2]*weight;
    const x=wx*c-wz*s,z=wx*s+wz*c;
    const wall=Math.hypot(VISION_WIDTH*x,VISION_HEIGHT*y,Math.max(0,z));
    const map=.48*ratio*Math.abs(x)-.06*y+.27*ratio*Math.max(-.39*y,.49*y)-.02*z+.54*ratio*Math.max(0,-z);
    const margin=1+weight*(axis===0?rayX:rayY);
    return Math.max(wall,map)/margin;
  }
  const depth=radius*Math.max(extent(0,1/h),extent(0,-1/h),extent(4,1/v),extent(4,-1/v))+2;
  return depth*Math.hypot(1,rayX,rayY);
}

export function pullBackToOverview(camera,anchor,zoom,aspect,radius,actor,ratio=1,armLength){
  if(zoom===1)return 0;
  const start=camera.position.distanceTo(anchor);
  if(!start)return 0;
  if(zoom>1){
    // The follow rail ends at the actual eye. Keep its viewing direction
    // while moving continuously through the last part of the dolly.
    const distanceFraction=(5/zoom-1)/4;
    camera.position.sub(anchor).multiplyScalar(distanceFraction).add(anchor);
    return 0;
  }
  if(zoom>=.25){camera.position.sub(anchor).multiplyScalar(1/zoom).add(anchor);return 0;}
  camera.updateMatrix();
  const m=camera.matrix.elements,p=camera.position;
  const x=p.x-anchor.x,y=p.y-anchor.y,z=p.z-anchor.z;
  const axial=Math.max(1e-6,x*m[8]+y*m[9]+z*m[10]);
  const tanY=Math.tan(camera.fov*Math.PI/360),tanX=tanY*aspect;
  const slopeX=(x*m[0]+y*m[1]+z*m[2])/axial,slopeY=(x*m[4]+y*m[5]+z*m[6])/axial;
  // Follow normally keeps the body inside the frame. During a fast camera
  // turn it can fall outside; only that limiting case needs a new sightline.
  const rayX=Math.max(-.88*tanX,Math.min(.88*tanX,slopeX));
  const rayY=Math.max(-.88*tanY,Math.min(.88*tanY,slopeY));
  const full=overviewDistance(camera.fov,aspect,radius,ratio,m,bodyHeading(actor),rayX,rayY);
  // Zoom determines what the hologram shows. Use the same opening pose
  // throughout the orbit so turning or crossing a pole cannot unfold the map.
  const arm=armLength??start;
  const parity=4*arm;
  const overview=Math.max(parity+1,overviewDistance(camera.fov,aspect,radius,ratio,openingFrame,0));
  const travel=arm/zoom;
  const progress=Math.min(1,Math.max(0,(travel-parity)/(overview-parity)));
  const coverage=Math.max(1,travel/overview);

  // The eye still fits the actual oriented wall and its off-centre anchor.
  // Interpolate from the existing parity pose, then cap its travel while
  // map coverage continues expanding beyond the fourth overview width.
  const parityDistance=4*start;
  const distance=(parityDistance+progress*Math.max(0,full-parityDistance))*Math.min(coverage,4);
  p.sub(anchor).multiplyScalar(distance/start).add(anchor);
  if(rayX!==slopeX || rayY!==slopeY){
    const depth=distance/Math.hypot(1,rayX,rayY);
    const dx=depth*(m[8]+rayX*m[0]+rayY*m[4]);
    const dy=depth*(m[9]+rayX*m[1]+rayY*m[5]);
    const dz=depth*(m[10]+rayX*m[2]+rayY*m[6]);
    p.set(p.x+progress*(anchor.x+dx-p.x),p.y+progress*(anchor.y+dy-p.y),p.z+progress*(anchor.z+dz-p.z));
  }
  return coverage>1?coverage:progress;
}

// A timed course owns its camera until the player leaves. Keep the outer
// inspector itself so course flight cannot move the parked courtyard eye.
export function createProofCourseCamera(read,apply){
  let currentMap,parked,returnMap,beforeSelection;
  // Borrow the existing free lens. Keep even a flown observer and its
  // underlying return rail intact, without writing a new default camera.
  function frameSelection({min,max}){
    if(currentMap?.id!=='backup-strats' || parked)throw Error('Open the courtyard to frame workshop geometry.');
    if(![min,max].every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)) ||
       min.some((n,i)=>n>max[i]))throw Error('Select current workshop geometry.');
    const center=min.map((n,i)=>(n+max[i])/2);
    const radius=Math.hypot(...max.map((n,i)=>n-center[i]));
    const observer=createObservationCamera({center,radius});
    beforeSelection??=read();
    apply({...beforeSelection,observer,lensState:createCameraViewState('free',observer.reset)});
  }
  function restoreSelectionView(){
    if(!beforeSelection)return false;
    apply(beforeSelection);
    beforeSelection=undefined;
    return true;
  }
  function selectMap(map){
    if(map.id===currentMap?.id)return false;
    const restored=restoreSelectionView();
    const previousMap=currentMap;
    currentMap=map;
    returnMap=undefined;
    if(map.worldActivity==='course' || map.campaign==='Rat Race' || map.cabinetExhibit?.destinationCampaign==='Rat Race'){
      const camera=read();
      if(parked){
        // Starting the race from a manually flown loading room gives the
        // controls back to the racer. Later stages retain the chosen lens.
        if(previousMap?.cabinetExhibit && camera.lensState.view==='free'){
          camera.lensState.select('follow');
          return true;
        }
        return false;
      }
      parked={mapId:previousMap?.id,camera};
      const observer=createObservationCamera();
      const mode=camera.lensState.view;
      const lensState=createCameraViewState(mode==='free'?'follow':mode,observer.reset);
      if(mode!=='free')lensState.setZoom(camera.lensState.zoom);
      apply({...camera,lensState,observer});
      return true;
    }
    if(parked){
      apply(parked.camera);
      if(parked.mapId===map.id)returnMap=map.id;
      else parked.camera.observer.reset();
      parked=undefined;
      return true;
    }
    read().observer.reset();
    return restored;
  }
  function takeReturnPose(id){
    if(id!==returnMap)return false;
    returnMap=undefined;
    return true;
  }
  return {selectMap,takeReturnPose,frameSelection,restoreSelectionView,
    get active(){return Boolean(parked);},get framing(){return Boolean(beforeSelection);}};
}

export function validObservationPose(pose){
  return ['x','y','z'].every(k=>Number.isFinite(pose?.[k]) && Math.abs(pose[k])<Number.MAX_SAFE_INTEGER) &&
    ['yaw','pitch'].every(k=>Number.isFinite(pose[k]) && Math.abs(pose[k])<=2*Math.PI);
}

// Offsets and orbit are in avatar-local space. The observer has no route
// into physics or facing; external avatar motion carries the entire volume.
export function createObservationCamera(selection){
  let x=0,y=0,z=0,yaw=Math.PI,pitch=openingPitch,span=1,height=1,revision=0;
  function reset(){x=y=z=0;yaw=Math.PI;pitch=openingPitch;revision++;}
  function orbit(dx,dy){
    if(Number.isFinite(dx))yaw=(yaw-dx*.008)%(2*Math.PI);
    if(Number.isFinite(dy))pitch=(pitch+dy*.006)%(2*Math.PI);
    revision++;
  }
  function move(right,up,forward){
    const s=Math.sin(yaw),c=Math.cos(yaw),v=Math.sin(pitch),h=Math.cos(pitch);
    x+=right*c-forward*s*h;
    y+=up-forward*v;
    z-=right*s+forward*c*h;
    revision++;
  }
  function pan(dx,dy){
    const units=span/height;
    move(-dx*units,dy*units*Math.cos(pitch),0);
    const horizontal=dy*units*Math.sin(pitch);
    x-=horizontal*Math.sin(yaw);z-=horizontal*Math.cos(yaw);
  }
  function fly(right,up,forward,seconds){
    const strength=Math.max(1,Math.hypot(right,up,forward));
    const step=span*.78*seconds/strength;
    if(step && (right || up || forward))move(right*step,up*step,forward*step);
  }
  function frame(camera,center,actor,w,h,zoom,radius,ratio=1,smooth=false){
    const heading=actor?bodyHeading(actor):0;
    const s=Math.sin(heading),c=Math.cos(heading),worldYaw=heading+yaw;
    const sinYaw=Math.sin(yaw),cosYaw=Math.cos(yaw),sinPitch=Math.sin(pitch),cosPitch=Math.cos(pitch);
    // Fit the combined volume in avatar space. Its right axis stays level
    // through the poles, just like the optical frame used to draw the scene.
    const basis=[cosYaw,0,-sinYaw,0,
      -sinYaw*sinPitch,cosPitch,-cosYaw*sinPitch,0,
      sinYaw*cosPitch,sinPitch,cosYaw*cosPitch];
    // The sphere enclosing the selected bounds must fit the narrower
    // frustum angle and clear the existing one-unit optical near plane.
    const full=selection ? Math.max(1+selection.radius,
      selection.radius/Math.sin(Math.atan(Math.min(1,w/h)*Math.tan(camera.fov*Math.PI/360)))) :
      overviewDistance(camera.fov,w/h,radius,ratio,basis,0);
    const distance=full/zoom;
    height=h;span=2*distance*Math.tan(camera.fov*Math.PI/360);
    // Step the free camera in its own frame before the body's rotation.
    const dx=smooth?x:Math.floor(x),dy=smooth?y:-Math.floor(-y),dz=smooth?z:Math.floor(z);
    const focus=selection?.center;
    center.set((focus?.[0]??actor.x)+c*dx+s*dz,(focus?.[1]??(16-actor.y))+dy,
      (focus?.[2]??actor.z??0)-s*dx+c*dz);
    camera.position.set(center.x+distance*Math.sin(worldYaw)*cosPitch,
      center.y+distance*sinPitch,center.z+distance*Math.cos(worldYaw)*cosPitch);
    return worldYaw;
  }
  function restorePose(pose){
    if(!validObservationPose(pose))return false;
    ({x,y,z,yaw,pitch}=pose);
    revision++;
    return true;
  }
  return {reset,orbit,pan,fly,frame,pose:()=>({x,y,z,yaw,pitch}),restorePose,get revision(){return revision;}};
}
