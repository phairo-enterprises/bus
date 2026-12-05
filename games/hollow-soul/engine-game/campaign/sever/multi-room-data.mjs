/** New provisional subspaces in existing rooms. Shelter's old north template
 * overlapped its station contact; use south notch, leaving north aperture clear. */
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const SEVER_LOCAL_SPURS_V2=freeze([
 {objectId:'campaign:test-gallery',spur:[-2,4,2,10],barV:4,control:{u:3,v:3}},
 {objectId:'campaign:shelter-gallery',spur:[-2,-10,2,-4],barV:-4,control:{u:3,v:-3}},
 {objectId:'campaign:intake',spur:[-2,4,2,8],barV:4,control:{u:3,v:3}}
]);
