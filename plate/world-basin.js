import {worldToPlate} from './world-coordinates.js';

const bed=-26,glass=0x414c70;
// Keep the floor and perimeter seams anchored to the existing world. Each
// inclined wall has a lower talus and a steeper lip. Horizontal shelves
// remain a single pane and there is still open void below the finite bowl.
const xs=[[-383,62],[-318,31],[-241,16],[-164,0],[-38,0],[88,0],[214,0],[340,0],[446,17],[552,33],[632,68]];
const zs=[[-517,83],[-428,44],[-349,22],[-270,0],[-156,0],[-42,0],[71,0],[185,0],[314,34],[375,70]];
function facets(profile){
  const spans=[];
  for(let i=1;i<profile.length;i++){
    const [a,ha]=profile[i-1],[b,hb]=profile[i];
    if(ha===hb){spans.push({i,a,b,ha,hb});continue;}
    const middle=Math.round((a+b)/2);
    const ledge=Math.min(ha,hb)+Math.round(Math.abs(ha-hb)*.29);
    spans.push({i,a,b:middle,ha,hb:ledge},{i,a:middle,b,ha:ledge,hb,extra:true});
  }
  return spans;
}
export const basinPlates=[];
function panel(id,x0,x1,z0,z1,h,dx,dz,exposed=15,color=glass){
  const a=worldToPlate(x0,h,z0),b=worldToPlate(x1,h+dx,z1),c=worldToPlate(x0,h+dz,z1);
  basinPlates.push({id,region:'basin-skin',color,minX:a.x,maxX:b.x,minZ:a.z,maxZ:b.z,
    floor:a.y,gradeX:b.y-a.y,gradeZ:c.y-a.y,thickness:12,exposed});
}
const facesX=facets(xs),facesZ=facets(zs);
const strata=[0x394968,0x494666,0x345464,0x51465a];
for(const x of facesX)for(const z of facesZ){
  const exposed=(x.a===xs[0][0]?1:0)|(z.b===zs.at(-1)[0]?2:0)|
    (x.b===xs.at(-1)[0]?4:0)|(z.a===zs[0][0]?8:0);
  const suffix=(x.extra?'-x':'')+(z.extra?'-z':'');
  const color=suffix?strata[(x.i+2*z.i+(x.extra?1:0))%strata.length]:glass;
  panel('basin-panel-'+x.i+'-'+z.i+suffix,x.a,x.b,z.a,z.b,bed+x.ha+z.ha,x.hb-x.ha,z.hb-z.ha,exposed,color);
}
// The existing shortcut reaches the undercourt seven metres above the floor.
panel('basin-floor-return',-32,-24,-57,-27,bed,0,7);

// The four climbs dock flush to actual shelves in the public map. Each stop
// is [x, elevation, z] in metres. Each sloping flight has square-on seams;
// the diagonal crossovers stay level through the octagonal turns.
export const basinAscents=[
  {id:'quarry',dock:'quarry-bench',color:0xa97440,stops:[
    [-138,bed,98],[-110,-16,98],[-97,-16,85],[-97,-6,65]]},
  {id:'ridge',dock:'ridge-step-one',color:0x8a6dac,stops:[
    [-50,bed,-212],[-50,-13,-244],[-32,-13,-262],[11,10,-262],[40,10,-233],[40,24,-206]]},
  {id:'shelf',dock:'eastern-sill',color:0x458e95,stops:[
    [260,bed,80],[260,-9,42],[236,-9,18],[209,3,18],[209,10,2]]},
  {id:'viaduct',dock:'south-deck',color:0xae6060,stops:[
    [-60,bed,85],[-60,-15,58],[-39,-15,37],[-22,-11,37],[-22,-1,64],[-10,-1,76],[-10,10,100]]}
];

// Edges face NW, W, SW, S, SE, E, NE and N. The whole cross-section of the
// deck meets the matching edge of the landing even on the diagonal flights.
const octagon=[[-2,-5],[-5,-2],[-5,2],[-2,5],[2,5],[5,2],[5,-2],[2,-5]];
const directions=[[-1,-1],[-1,0],[-1,1],[0,1],[1,1],[1,0],[1,-1],[0,-1]];
function mouth(stop,i,terminal){
  const a=octagon[i],b=octagon[(i+1)%8];
  const ox=stop[0]-(terminal?(a[0]+b[0])/2:0),oz=stop[2]-(terminal?(a[1]+b[1])/2:0);
  return [a,b].map(([x,z])=>[ox+x,oz+z]);
}
function deck(route,id,quad,from,to,finish,exposed){
  const [x0,h0,z0]=from,[x1,h1,z1]=to,dx=x1-x0,dz=z1-z0;
  const rise=(h1-h0)/(dx*dx+dz*dz||1);
  const minX=Math.min(...quad.map(p=>p[0])),maxX=Math.max(...quad.map(p=>p[0]));
  const minZ=Math.min(...quad.map(p=>p[1])),maxZ=Math.max(...quad.map(p=>p[1]));
  const h=h0+rise*((minX-x0)*dx+(minZ-z0)*dz);
  panel('basin-return-'+route.id+'-'+id,minX,maxX,minZ,maxZ,h,(maxX-minX)*dx*rise,(maxZ-minZ)*dz*rise,exposed,route.color);
  const plate=basinPlates.at(-1);
  plate.corners=quad.map(([x,z])=>{const p=worldToPlate(x,0,z);return [p.x,p.z];});
  plate.thickness=20;
  plate.basinReturn=finish;
}
function middle(section,height){
  return [(section[0][0]+section[1][0])/2,height,(section[0][1]+section[1][1])/2];
}
function exitSide(a,b){
  const dx=Math.sign(b[0]-a[0]),dz=Math.sign(b[2]-a[2]);
  return directions.findIndex(([x,z])=>x===dx && z===dz);
}
for(const route of basinAscents){
  const stops=route.stops;
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i],side=exitSide(a,b),entrance=(side+4)%8;
    const start=mouth(a,side,i===1),end=mouth(b,entrance,i===stops.length-1);
    deck(route,'flight-'+i,[start[1],start[0],end[1],end[0]],middle(start,a[1]),middle(end,b[1]),'flight',10);
    if(i===stops.length-1)continue;
    const ring=octagon.map(([x,z])=>[b[0]+x,b[2]+z]);
    const departure=exitSide(b,stops[i+1]);
    // The engine's convex-quad collision footprint is also the rendered cap.
    // Three adjacent panels partition one octagon with no coplanar overlap.
    for(const [j,indices] of [[0,1,2,3],[0,3,4,7],[7,4,5,6]].entries()){
      let exposed=0;
      indices.forEach((k,n)=>{
        if(indices[(n+1)%4]===(k+1)%8 && k!==entrance && k!==departure)exposed|=1<<n;
      });
      deck(route,'landing-'+i+'-'+j,indices.map(k=>ring[k]),b,b,'landing',exposed);
    }
  }
}
