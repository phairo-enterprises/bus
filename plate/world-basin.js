import {worldToPlate} from './world-coordinates.js';

// Changes of grade are shared by adjacent low-poly panels. The center hangs
// 26 metres beneath the landmark. There is no blanket collision plane below.
const xProfile=[[-383,62],[-318,31],[-164,0],[340,0],[552,33],[632,68]];
const zProfile=[[-517,83],[-428,44],[-270,0],[185,0],[314,34],[375,70]];
const divisions=profile=>profile.flatMap(([p,h],i)=>{
  if(!i)return [[p,h]];
  const [q,k]=profile[i-1],count=Math.ceil((p-q)/130);
  return Array.from({length:count},(_,j)=>[Math.round(q+(p-q)*(j+1)/count),Math.round(k+(h-k)*(j+1)/count)]);
});
const xs=divisions(xProfile),zs=divisions(zProfile);
export const basinPlates=[];
function panel(id,x0,x1,z0,z1,h,dx,dz,exposed=15){
  const a=worldToPlate(x0,h,z0),b=worldToPlate(x1,h+dx,z1),c=worldToPlate(x0,h+dz,z1);
  basinPlates.push({id,region:'basin-skin',color:0x414c70,minX:a.x,maxX:b.x,minZ:a.z,maxZ:b.z,
    floor:a.y,gradeX:b.y-a.y,gradeZ:c.y-a.y,thickness:12,exposed});
}
for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
  const [x0,left]=xs[i-1],[x1,right]=xs[i],[z0,near]=zs[j-1],[z1,far]=zs[j];
  const exposed=(i===1?1:0)|(j===zs.length-1?2:0)|(i===xs.length-1?4:0)|(j===1?8:0);
  panel('basin-panel-'+i+'-'+j,x0,x1,z0,z1,-26+left+near,right-left,far-near,exposed);
}
// The earlier basin's north floor is seven metres above the enclosing bowl.
panel('basin-floor-return',-32,-24,-57,-27,-26,0,7);
