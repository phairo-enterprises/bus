// The movable lens projects the world from behind its avatar. Placing the
// primary depth plane through the avatar removes intervening surfaces for
// every yaw and pitch, including triangles that straddle the plane.
export function setAvatarClip(camera,x,y,z,firstPerson){
  camera.updateMatrixWorld();
  const m=camera.matrixWorldInverse.elements;
  const depth=-(m[2]*x+m[6]*y+m[10]*z+m[14]);
  const near=firstPerson ? 1 : Math.max(1,depth);
  const far=near+24000;
  if(camera.near!==near || camera.far!==far){
    camera.near=near;
    camera.far=far;
    camera.updateProjectionMatrix();
  }
}

export function cameraBasis(camera){
  const m=camera.matrixWorld.elements;
  return {right:{x:m[0],y:m[1],z:m[2]},up:{x:m[4],y:m[5],z:m[6]},
    forward:{x:-m[8],y:-m[9],z:-m[10]},near:camera.near,far:camera.far,fov:camera.fov,aspect:camera.aspect};
}

// Depth bands bound the radial error of one spherical image while allowing
// separate projections for scenery lying at different distances in one face.
export function radialBand(distance){
  return Math.floor(Math.log2(Math.max(1,distance))*6);
}

