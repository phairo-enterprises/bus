import {avatarRadius} from './plate-camera.js';

// The followed shell is translucent, so the opaque-surface outline pass
// has no depth edge to ink. Keep the center and the ground visible through it.
export function raceSight(state){
  return state.mode==='demo'&&!!state.raceDisplay&&state.demoCamera?.shot?.id==='demo/rat-race';
}

export function raceSilhouette(T,scene,own){
  const points=Array.from({length:48},(_,i)=>{
    const a=i*Math.PI/24;
    return new T.Vector3(Math.cos(a),Math.sin(a),0);
  });
  const loop=new T.LineLoop(own(new T.BufferGeometry().setFromPoints(points)),
    own(new T.LineBasicMaterial({color:0x080821,transparent:true,opacity:.85,depthWrite:false,toneMapped:false})));
  const axis=new T.Vector3(),normal=new T.Vector3(0,0,1);
  scene.add(loop);
  return (eye,center)=>{
    loop.visible=!!eye;
    if(!eye)return;
    const distance=axis.subVectors(eye,center).length();
    if(distance<=avatarRadius){loop.visible=false;return;}
    // Tangent circle of the sphere from the current view. Retain the
    // scene depth test so an intervening racer can cover the far edge.
    const ratio=avatarRadius/distance;
    axis.normalize();
    loop.position.copy(center).addScaledVector(axis,avatarRadius*ratio);
    loop.scale.setScalar(avatarRadius*Math.sqrt(1-ratio*ratio));
    loop.quaternion.setFromUnitVectors(normal,axis);
  };
}
