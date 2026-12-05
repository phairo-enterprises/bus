// Local practice layout. Landing positions and launch duration are shared with the round host.
export const reviveLandingPads = [[130,100],[510,100],[130,165]].map(([x,z]) =>
  ({x,z,halfWidth:26,halfDepth:17}));
export const reviveUfo = {x:320,z:220,height:78,radius:42};
export const reviveFlightTicks = 24;

// Draw the playable plane, its landing zones and the launch deck as one static batch.
// The mesh uses rendering coordinates (positive height above the floor).
export function arenaFloor(floor,width,depth,stations=null) {
  const vertices=[], triangles=[], colors=[];
  function point(x,y,z,color) {
    colors.push(...color);
    return vertices.push([x,y-floor,z])-1;
  }
  function panel(x0,z0,x1,z1,height,color) {
    const a=point(x0,height,z0,color),b=point(x0,height,z1,color);
    const c=point(x1,height,z1,color),d=point(x1,height,z0,color);
    triangles.push(a,b,c,a,c,d);
  }
  const ground=[.085,.14,.20], lane=[.12,.25,.30], edge=[.22,.66,.62];
  panel(0,0,width,depth,0,ground);
  if(stations) {
    for(const {x,z,targetX} of stations) {
      panel(x-24,z-16,targetX+18,z+16,.3,lane);
      panel(x-24,z-17,targetX+18,z-15,.6,edge);
      panel(x-24,z+15,targetX+18,z+17,.6,edge);
    }
  } else {
    // Paint stays flush with the ground so the referee and visible routes agree.
    panel(130,92,510,108,.3,lane);
    panel(122,100,138,165,.3,lane);
    for(const {x,z,halfWidth,halfDepth} of reviveLandingPads) {
      panel(x-halfWidth,z-halfDepth,x+halfWidth,z+halfDepth,.55,edge);
      panel(x-halfWidth+3,z-halfDepth+3,x+halfWidth-3,z+halfDepth-3,.8,lane);
    }
    const {x,z,height,radius}=reviveUfo;
    const rings=[[.30,height-16,[.13,.18,.25]],[1,height-5,[.21,.35,.45]],
      [1,height-2,[.35,.90,.72]],[.68,height,[.36,.51,.59]]];
    const sides=12;
    const loops=rings.map(([scale,y,color])=>Array.from({length:sides},(_,i)=>{
      const angle=2*Math.PI*i/sides;
      return point(x+radius*scale*Math.cos(angle),y,z+radius*scale*Math.sin(angle),color);
    }));
    const top=point(x,height,z,[.33,.50,.55]),bottom=point(x,height-16,z,[.13,.18,.25]);
    for(let i=0;i<sides;i++) {
      const j=(i+1)%sides;
      triangles.push(top,loops[3][j],loops[3][i],bottom,loops[0][i],loops[0][j]);
      for(let k=1;k<loops.length;k++) {
        const a=loops[k-1],b=loops[k];
        triangles.push(a[i],b[i],b[j],a[i],b[j],a[j]);
      }
    }
  }
  return {id:stations?'revive-equipment-lanes':'revive-ufo-field',vertices,triangles,colors};
}
