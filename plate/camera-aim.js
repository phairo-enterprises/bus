// Keep the horizontal axis stable at the poles and preserve deliberate
// pitch flips. A production shot also has to acquire its own horizon when
// switching stations or arriving from a free or inverted player camera.
export function createCameraAim(T, camera) {
  const back=new T.Vector3(), right=new T.Vector3(), up=new T.Vector3();
  const previousBack=new T.Vector3(), previousRight=new T.Vector3(), frame=new T.Matrix4();
  let previousTarget=null;

  return function aim(center,yaw,station=null) {
    back.subVectors(camera.position,center);
    if (back.lengthSq()<1e-12) return;
    back.normalize();
    if (station) {
      right.set(back.z,0,-back.x);
      const continuous=station===previousTarget && back.dot(previousBack)>.9;
      if (right.lengthSq()<1e-12) {
        if (continuous) right.copy(previousRight);
        else right.set(Math.cos(yaw),0,-Math.sin(yaw));
      } else if (continuous && right.dot(previousRight)<0) {
        // The sight line can cross a pole in either direction. Retain that
        // inversion while keeping the image level between crossings.
        right.negate();
      }
    } else {
      right.set(Math.cos(yaw),0,-Math.sin(yaw));
    }
    right.addScaledVector(back,-right.dot(back));
    if (right.lengthSq()<1e-12) right.set(0,1,0).addScaledVector(back,-back.y);
    right.normalize();
    up.crossVectors(back,right).normalize();
    frame.makeBasis(right,up,back);
    camera.quaternion.setFromRotationMatrix(frame);
    camera.up.copy(up);
    previousBack.copy(back);previousRight.copy(right);previousTarget=station;
  };
}
