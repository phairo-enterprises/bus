import {eyeHeading} from './avatar-eye.js';
import {avatarCrownHeight} from './plate-camera.js';

// Along either side of the display a ray is affine in screen height.
// Multiply the near/far and finite deck tests by the positive ray denominator.
// Their intersection gives the full-width blind strip without pixel readback,
// a search, or a dependency on the previous frame's compact canvas height.
export function rearDeckHeight(snapshot,width,height){
  const {cameraBasis:b,rearDeck:deck}=snapshot??{};
  if(!b || deck?.length!==4 || !(width>0 && height>0))return 0;
  const {eye,projection:p,forward,right,up}=b;
  const sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const across=sub(deck[1],deck[0]),back=sub(deck[3],deck[0]),offset=sub(eye,deck[0]);
  const n={x:across.y*back.z-across.z*back.y,y:across.z*back.x-across.x*back.z,z:across.x*back.y-across.y*back.x};
  const above=dot(offset,n),ox=dot(offset,across),oz=dot(offset,back);
  if(!(above>0 && oz>0 && p.y>0 && b.near>0 && b.far>=b.near))return 0;
  const ax=dot(across,across),az=dot(back,back),fx=p.y*height/width;
  // s=0 is the bottom edge, s=1 the top edge. All four corners must fit.
  let span=1;
  function constrain(value,delta){
    if(value<0)span=0;
    else if(delta<0)span=Math.min(span,-value/delta);
  }
  const slope=2/p.y,dd=-dot(n,up)*slope,di=ox*dd+above*dot(across,up)*slope,dj=oz*dd+above*dot(back,up)*slope;
  for(const x of [-1,1]){
    const u=(x+p.offsetX)/fx,v=(p.offsetY-1)/p.y;
    const ray={x:forward.x+u*right.x+v*up.x,y:forward.y+u*right.y+v*up.y,z:forward.z+u*right.z+v*up.z};
    const d=-dot(n,ray),i=ox*d+above*dot(ray,across),j=oz*d+above*dot(ray,back);
    constrain(d-above/b.far,dd);
    constrain(above/b.near-d,-dd);
    constrain(i,di);constrain(ax*d-i,ax*dd-di);
    constrain(j,dj);constrain(az*d-j,az*dd-dj);
  }
  return span*height;
}
export function fitsRearDeck(snapshot,width,height,top){
  return top>0 && top<height && rearDeckHeight(snapshot,width,height)>=height-top;
}

// Use the character's crown and look axes even with the primary camera
// pulled out, rolled or pointed in a different direction.
export function dockEye(actor,fov=46){
  const yaw=eyeHeading(actor),pitch=actor.lookPitch??0,roll=actor.lookRoll??0;
  const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
  const sr=Math.sin(roll),cr=Math.cos(roll);
  return {dock:true,fromLens:true,x:actor.x,y:actor.y+16-avatarCrownHeight,z:actor.z??0,
    lookX:sy*cp,lookY:sp,lookZ:cy*cp,fov,
    up:{x:-sy*sp*cr-cy*sr,y:cp*cr,z:-cy*sp*cr+sy*sr}};
}

// All first-person slots share one sensor. The regular feed is a copy of
// the completed display buffer before the browser releases the WebGL frame.
export function createDockViews(createSensor){
  let sensor,bitmap;
  function clear(){
    sensor?.destroy();sensor=null;bitmap=null;
  }
  function draw(requests,state,renderer,feeds,paint){
    let first=requests.find(request=>request.frame)?.frame;
    for(const {pane,source,width,height} of requests){
      if(source==='first' && !first){
        if(!sensor){
          bitmap=pane.ownerDocument.createElement('canvas');
          sensor=createSensor(bitmap);
        }
        if(!sensor)continue;
        const ratio=Math.min(1,320/Math.max(width,height));
        const w=Math.max(1,Math.round(width*ratio)),h=Math.max(1,Math.round(height*ratio));
        if(bitmap.width!==w)bitmap.width=w;
        if(bitmap.height!==h)bitmap.height=h;
        const opticalEye=dockEye(state.actor,w/h<.85?58:46);
        sensor.draw(state,{...feeds,opticalEye,sampledOccupants:renderer.sampledOccupants?.()});
        first=bitmap;
      }
      paint(pane,source==='first'?first:renderer.frameSource(),width,height);
    }
    if(!first)clear();
  }
  return {draw,clear,get hasSensor(){return Boolean(sensor);}};
}
