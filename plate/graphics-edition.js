const key='max.world.graphics-edition.v1';
let edition='5.0';
try{if(globalThis.localStorage?.getItem(key)==='4.0')edition='4.0';}catch{}

export const graphicsEdition=()=>edition;
export function setGraphicsEdition(value){
  if(value!=='4.0' && value!=='5.0')return false;
  edition=value;
  try{globalThis.localStorage?.setItem(key,value);}catch{}
  return true;
}

// Bake light into the existing vertex colors once per mesh. Both rendering
// backends and the streamed terrain use the same world-space key direction.
export function lightEnamelFacet(color,x,y,z){
  const sun=Math.max(0,.86*y+.44*z-.25*x);
  if(edition==='4.0')return color.multiplyScalar(.58+.42*sun);
  const sky=.5+.5*y;
  color.r*=.34+.20*sky+.66*sun;
  color.g*=.39+.24*sky+.48*sun;
  color.b*=.51+.36*sky+.19*sun;
  return color;
}
