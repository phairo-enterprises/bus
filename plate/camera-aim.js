// A camera's right axis remains defined when its view passes straight up or
// down. Rebuilding that axis from world-up would turn it over at either pole.
export function createCameraAim(T, camera) {
  const back=new T.Vector3(), right=new T.Vector3(), up=new T.Vector3();
  const previousBack=new T.Vector3(), previousRight=new T.Vector3();
  const turn=new T.Quaternion(), frame=new T.Matrix4();
  let hasFrame=false;

  return function aim(center, yaw, trackTarget=false) {
    back.subVectors(camera.position,center);
    // A cinematic station can coincide with its target. Retain the last
    // orientation until there is a viewing direction again.
    if (back.lengthSq()<1e-12) return;
    back.normalize();
    if (trackTarget && hasFrame) {
      // Transport the previous cinematic frame with its moving sight line;
      // a world-up lookAt would introduce an unrelated roll at a vertical aim.
      turn.setFromUnitVectors(previousBack,back);
      right.copy(previousRight).applyQuaternion(turn);
    } else if (trackTarget) {
      right.set(back.z,0,-back.x);
    } else {
      // This is also the existing ground movement right axis. It remains
      // unchanged by pitch, including when the image is upside down.
      right.set(Math.cos(yaw),0,-Math.sin(yaw));
    }
    right.addScaledVector(back,-right.dot(back));
    if (right.lengthSq()<1e-12) {
      right.set(Math.cos(yaw),0,-Math.sin(yaw));
      right.addScaledVector(back,-right.dot(back));
      if (right.lengthSq()<1e-12) right.set(0,1,0).addScaledVector(back,-back.y);
    }
    right.normalize();
    up.crossVectors(back,right).normalize();
    frame.makeBasis(right,up,back);
    camera.quaternion.setFromRotationMatrix(frame);
    camera.up.copy(up);
    previousBack.copy(back);previousRight.copy(right);hasFrame=true;
  };
}
