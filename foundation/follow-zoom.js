// Primary lens zoom geometry retained from plate/observation-camera.js.
const VISION_WIDTH=.78, VISION_HEIGHT=.42;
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

