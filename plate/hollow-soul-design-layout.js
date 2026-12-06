import {hollowSoulScenery} from './hollow-soul-scenery.js';
import {surveyChartStep} from './plate-chart-movement.js';

// New full-size staging for the revision-6 candidate space names. Tile outlines,
// dimensions and prop placement are exhibition design, not surveyed campaign assets.
// Rows run from south to north; the campaign view's +y points north.
const plans={
  court:['.........','..#####..','.#######.','.##...##.','.#######.','.##...##.','.#######.','..#####..','.........'],
  hall:['.........','..#####..','..#####..','..##.##..','..#####..','..##.##..','..#####..','..#####..','.........'],
  works:['.........','.####....','.####.##.','.####.##.','.#######.','.##.####.','.##.####.','....####.','.........'],
  road:['.........','..###....','..####...','...###...','.######..','...#####.','....###..','.....##..','.........'],
  bridge:['.........','..#####..','...###...','...###...','.#######.','...###...','...###...','..#####..','.........'],
  basin:['.........','..#####..','.#######.','.##...##.','.##...##.','.##...##.','.#######.','..#####..','.........'],
  cavern:['.........','..###....','.#####...','.######..','..######.','...#####.','....####.','.....##..','.........']
};
const styles={
  court:'court',market:'court',ring:'basin',salvage:'works',rail:'bridge',gallery:'hall',grate:'works',
  forge:'works',pulley:'works',pump:'works',pipe:'works',gantry:'works',crates:'works',kiln:'works',
  counter:'hall',bench:'hall',archive:'hall',shelter:'hall',hall:'hall',rack:'court',dais:'court',
  gauge:'bridge',gate:'bridge',bridge:'bridge',quay:'bridge',ridge:'road',stair:'road',cairn:'road',
  cistern:'basin',channel:'basin',cave:'cavern'
};
const palette={
  city:{floor:0x716763,trace:0x82716b,wall:0xb38d78,edge:0x534847},
  dungeon:{floor:0x475966,trace:0x536974,wall:0x677f86,edge:0x354850},
  wilderness:{floor:0x596b59,trace:0x697863,wall:0x84907d,edge:0x404e45}
};
const slots=[[4,8,0,-1],[8,4,-1,0],[4,0,0,1],[0,4,1,0],[2,8,0,-1],[8,6,-1,0],[6,0,0,1],[0,2,1,0]];
const directions=[[0,1],[1,0],[0,-1],[-1,0]];
const key=(x,y)=>x+','+y;

function elevation(style,x,y){
  if(style==='stair'||style==='ridge')return y;
  if(style==='bridge'||style==='quay')return Math.min(y,8-y,2);
  if(style==='dais'||style==='ring')return Math.max(0,3-Math.max(Math.abs(x-4),Math.abs(y-4)));
  if(style==='cistern'||style==='channel')return Math.max(Math.abs(x-4),Math.abs(y-4))-2;
  return 0;
}

// All rendered and collidable solids share integer endpoints in campaign units.
function box(x0,y0,h0,x1,y1,h1,color){
  return {x0:Math.round(x0),y0:Math.round(y0),h0:Math.round(h0),
    x1:Math.max(Math.round(x0)+1,Math.round(x1)),y1:Math.max(Math.round(y0)+1,Math.round(y1)),
    h1:Math.max(Math.round(h0)+1,Math.round(h1)),color};
}

export function buildDesignLayout(room){
  const {context,style,doors}=room;
  const kind=styles[style],plan=plans[kind];
  const tile=context==='wilderness'?10:8;
  const colors=palette[context],tiles=new Map(),floorBoxes=[],props=[],walls=[];
  function add(x,y){tiles.set(key(x,y),elevation(style,x,y));}
  plan.forEach((row,y)=>Array.from(row,(c,x)=>{if(c==='#')add(x,y);}));
  // Doors open onto an unobstructed spine. Multiple roads meeting at a bike
  // port receive separate physical openings, each with a reciprocal arrival.
  const placed=doors.map((door,index)=>{
    let [x,y,dx,dy]=slots[index];
    const edgeX=x,edgeY=y;
    for(let n=0;n<=4;n++,x+=dx,y+=dy)add(x,y);
    x-=dx;y-=dy;
    while(x!==4){x+=Math.sign(4-x);add(x,y);}
    while(y!==4){y+=Math.sign(4-y);add(x,y);}
    return {...door,x:(edgeX+.5)*tile,y:(edgeY+.5)*tile,edgeX,edgeY,dx,dy};
  });
  add(4,4);
  const baseAt=(x,y)=>tiles.get(key(Math.floor(x/tile),Math.floor(y/tile)));
  for(const [coord,h] of tiles){
    const [x,y]=coord.split(',').map(Number),x0=x*tile,y0=y*tile;
    const tint=(x+y)%3===0?colors.trace:colors.floor;
    floorBoxes.push(box(x0,y0,h-2,x0+tile,y0+tile,h,tint));
    for(const [dx,dy] of directions){
      if(tiles.has(key(x+dx,y+dy))||placed.some(d=>d.edgeX===x&&d.edgeY===y&&d.dx===-dx&&d.dy===-dy))continue;
      // Stone curbs in the open country, taller retaining walls underground.
      const tall=context==='dungeon'?5:context==='city'?3:1;
      const ex=x0+(dx===1?tile:0),ey=y0+(dy===1?tile:0);
      const w=dx===0?tile:1,depth=dy===0?tile:1;
      walls.push(box(ex-(dx<0?1:0),ey-(dy<0?1:0),h-1,
        ex-(dx<0?1:0)+w,ey-(dy<0?1:0)+depth,h+tall,colors.wall));
    }
  }
  // Stage the named function in one or two accessible side bays. The central
  // axes remain free even when the point of interest is a pump or a kiln.
  const bays=[[2,2],[6,6],[2,6],[6,2],[3,2],[5,6]];
  const occupied=[];
  for(const [tx,ty] of bays){
    if(!tiles.has(key(tx,ty))||occupied.some(([x,y])=>Math.abs(x-tx)+Math.abs(y-ty)<4))continue;
    const cx=(tx+.5)*tile,cy=(ty+.5)*tile;
    const scale=.2,base=baseAt(cx,cy);
    for(const [x,h,y,w,t,d,color] of hollowSoulScenery(style)){
      props.push(box(cx+(x-w/2)*scale,cy+(y-d/2)*scale,base+(h-t/2)*scale,
        cx+(x+w/2)*scale,cy+(y+d/2)*scale,base+(h+t/2)*scale,color));
    }
    occupied.push([tx,ty]);
    if(occupied.length>=(['works','hall','bridge'].includes(kind)?2:1))break;
  }
  for(const door of placed){
    const h=baseAt(door.x,door.y),alongX=door.dy!==0;
    for(const offset of [-3,3]){
      const x=door.x+(alongX?offset:0),y=door.y+(alongX?0:offset);
      props.push(box(x,y,h,x+1,y+1,h+7,colors.edge));
    }
    props.push(box(door.x-(alongX?3:0),door.y-(alongX?0:3),h+6,
      door.x+(alongX?4:1),door.y+(alongX?1:4),h+7,0xc2a878));
  }
  const solids=[...props,...walls];
  function canStand(x,y){
    const h=baseAt(x,y);
    if(h===undefined)return false;
    for(const [dx,dy] of directions){
      const around=baseAt(x+dx,y+dy);
      if(around===undefined||Math.abs(around-h)>1)return false;
    }
    return !solids.some(s=>s.h0<h+4&&s.h1>h&&x+1>s.x0&&x-1<s.x1&&y+1>s.y0&&y-1<s.y1);
  }
  return {id:room.id,tile,span:tile*9,doors:placed,floorBoxes,solids,baseAt,canStand};
}

export function stepDesignAvatar(layout,x,y,dx,dy){
  const action=dx>0?'east':dx<0?'west':dy>0?'north':dy<0?'south':null;
  return surveyChartStep({x,y},action,4,layout.canStand);
}

let lastProjection;
// One indexed mesh drives both renderers. Duplicate faces between adjacent
// tiles share no vertices so each top keeps its own material colour and normal.
export function projectDesignFloor(view,scale,floor){
  const layout=view?.designGeometry;
  if(!layout)return null;
  if(lastProjection?.layout===layout&&lastProjection.scale===scale&&lastProjection.floor===floor)return lastProjection.mesh;
  const vertices=[],triangles=[],colors=[],support=[];
  const faces=[[0,1,2,3],[4,7,6,5],[0,4,5,1],[1,5,6,2],[2,6,7,3],[3,7,4,0]];
  function emit(b){
    const x0=b.x0*scale,x1=b.x1*scale,z0=(layout.span-b.y1)*scale,z1=(layout.span-b.y0)*scale;
    const y0=-floor+b.h0*scale,y1=-floor+b.h1*scale;
    const corners=[[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],
      [x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1]];
    const rgb=[b.color>>>16,(b.color>>>8)&255,b.color&255].map(c=>(c/255)**2.2);
    for(const face of faces){
      const i=vertices.length;
      for(const index of face){vertices.push(corners[index]);colors.push(...rgb);}
      triangles.push(i,i+1,i+2,i,i+2,i+3);
    }
  }
  for(const b of layout.floorBoxes){
    emit(b);
    support.push({id:layout.id+'-floor-'+support.length,minX:b.x0*scale,maxX:b.x1*scale,
      minZ:(layout.span-b.y1)*scale,maxZ:(layout.span-b.y0)*scale,floor:floor-b.h1*scale,thickness:(b.h1-b.h0)*scale});
  }
  for(const b of layout.solids)emit(b);
  const mesh={id:layout.id,vertices,triangles,colors,support};
  lastProjection={layout,scale,floor,mesh};
  return mesh;
}
