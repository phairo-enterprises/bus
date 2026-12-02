// Each bank faces its aisle. Positions, collisions and cabinet arrivals share
// the same placement; the side-view course maps keep their own coordinates.
export const court = Object.freeze({width:2260, floor:430, minZ:-810, maxZ:1390, radius:16});
const cabinetCourt = {width:780,minZ:-210,maxZ:256};
const banks = {
  north:{yaw:0, normalX:0, normalZ:1, color:0xffbc74},
  west:{yaw:Math.PI/2, normalX:1, normalZ:0, color:0x69d5c9},
  east:{yaw:-Math.PI/2, normalX:-1, normalZ:0, color:0x93adf9}
};
const positions = {
  'subgame-0':['north',390,-120], 'subgame-1':['north',246,-120], 'subgame-2':['north',534,-120],
  'subgame-3':['west',76,-184], 'subgame-4':['west',76,-4], 'subgame-5':['west',76,104],
  'subgame-6':['east',704,-112], 'subgame-7':['east',704,-4], 'subgame-8':['east',704,104],
  'hollow-soul':['north',144,-120], 'backup-strats-card':['west',76,212], 'backup-strats-pocket':['east',704,212]
};
export function placeDevice(device) {
  const [bank,x,z]=positions[device.id];
  return Object.freeze({...device, x, y:court.floor, z, bank, ...banks[bank]});
}
export function deviceSolid(device) {
  const small=device.kind==='handheld';
  const width=small?28:27, depth=small?12:23;
  return {x:device.x,z:device.z,halfWidth:device.normalX?depth:width,
    halfDepth:device.normalX?width:depth,top:device.y-(small?71:100)};
}

export function buildCourt(T,stage,own,unitBox,perimeter=court) {
  const baseY=-court.floor;
  const finishes=new Map();
  function finish(color,lit=true) {
    const key=color+':'+lit;
    if (!finishes.has(key)) finishes.set(key, own(lit ?
      new T.MeshStandardMaterial({color,roughness:.88,metalness:.12,flatShading:true}) :
      new T.MeshBasicMaterial({color})));
    return finishes.get(key);
  }
  function part(shape,color,x,y,z,sx=1,sy=1,sz=1,lit=true) {
    const object=new T.Mesh(shape,finish(color,lit));
    object.position.set(x,baseY+y,z);
    object.scale.set(sx,sy,sz);
    stage.add(object);
    return object;
  }
  const ground=own(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2));
  function strip(color,x,z,w,d) {
    const surface=part(ground,color,x,.35,z,w,1,d,false);
    surface.userData.staticGround=true;
    return surface;
  }
  // One-sided paving lets the camera see through from below while retaining
  // the fixed-point collision plane for the player.
  function pavingGrid(x,z,w,d,columns,rows,colours) {
    const dx=w/columns,dz=d/rows;
    for(let row=0;row<rows;row++) for(let col=0;col<columns;col++) {
      const tile=part(ground,colours[(col+row)%colours.length],x+(col+.5)*dx,0,z+(row+.5)*dz,dx,1,dz);
      tile.userData.staticGround=true;
    }
  }
  const {width,minZ,maxZ}=cabinetCourt;
  pavingGrid(0,minZ,width,maxZ-minZ,6,4,[0x243943,0x20323c]);
  pavingGrid(0,court.minZ,width,minZ-court.minZ,5,4,[0x293d47,0x2b414b]);
  pavingGrid(0,maxZ,width,court.maxZ-maxZ,5,7,[0x2c424b,0x304750]);
  pavingGrid(width,court.minZ,court.width-width,court.maxZ-court.minZ,8,11,[0x293c45,0x30454d]);
  for (const [x,colour] of [[388,0x8a765a],[1220,0x617d8b],[1870,0x617d8b]]) {
    strip(colour,x,800,3,1040);
    for (let z=315;z<1320;z+=100) strip(colour,x,z,28,2);
  }
  for (const z of [-570,358,903]) {
    strip(0x8a765a,1495,z,1390,3);
    for (let x=840;x<2220;x+=130) strip(0x8a765a,x,z,2,20);
  }
  // A warm cross-aisle joins the cool-colored branch routes. Short dashes
  // supply motion parallax while leaving the center of the floor quiet.
  for (const z of [-62,-57]) strip(0xb18459,390,z,566,1.5);
  for (const [x,color] of [[132,0x4d9793],[648,0x748abb]]) {
    strip(color,x,70,3,318);
    for (let z=-48;z<=208;z+=32) strip(color,x+(x<390?6:-6),z,9,2);
  }
  for (const z of [-30,0,30,60,90,120,150,180,210]) {
    strip(0x46646b,383,z,7,2); strip(0x46646b,397,z,7,2);
  }
  for (const x of [144,246,390,534]) {
    strip(0xd69a66,x,-88,66,3);
    for (const dx of [-32,32]) strip(0xc49469,x+dx,-83,2,10);
  }
  for (const z of [-112,-4,104,212]) {
    strip(0x77c5ba,110,z,3,51); strip(0x92ace7,670,z,3,51);
  }
  for (const [x,z,angle] of [[304,29,-.74],[476,29,.74]]) {
    const stripe=strip(0x6e8b8c,x,z,1.8,212);
    stripe.rotation.y=angle;
  }
  const ring=own(new T.TorusGeometry(1,.055,8,48));
  const copper=0xd79c64, dark=0x233e47;
  // The far ring, stepped fins and pitched frames give each side a distinct
  // silhouette. All standing architecture lies outside the walkable boundary.
  const left=perimeter.minX ?? 0;
  const north=perimeter.minZ-15;
  part(unitBox,dark,390,23,north,276,46,18);
  for (const x of [302,478]) part(unitBox,0x4a5c60,x,69,north,10,138,16);
  part(unitBox,copper,390,136,north,186,4,12);
  part(ring,copper,390,138,north,58,58,58,false);
  part(ring,0x446568,390,138,north+2,48,48,48);
  for (let j=0;j<5;j++) {
    const z=-160+j*90, height=106-j*12;
    part(unitBox,0x2e6569,left-14,height/2,z,18,height,22);
    part(unitBox,0x71bab0,left-14,height,z,19,3,24);
    const x=perimeter.width+16;
    part(unitBox,0x45577a,x,48,z,18,96,13);
    const cap=part(unitBox,0x7f93bf,x,104,z+13,17,38,9);
    cap.rotation.x=.72;
  }
  // Shallow folded ridgelines at the horizon keep the open frame readable
  // when the camera orbits. These silhouettes never intersect playable space.
  const outline=[[0,26],[.1,46],[.17,35],[.31,83],[.45,42],[.6,71],[.76,34],[.89,69],[1,40]];
  function ridge(cx,cz,width,yaw,color,rise) {
    const verts=[];
    for (let i=1;i<outline.length;i++) {
      const [u,h]=outline[i-1], [v,k]=outline[i], x=(u-.5)*width, nx=(v-.5)*width;
      verts.push(x,-60,0,nx,-60,0,x,h*rise,0, nx,-60,0,nx,k*rise,0,x,h*rise,0);
    }
    const shape=own(new T.BufferGeometry());
    shape.setAttribute('position',new T.Float32BufferAttribute(verts,3));
    const mesh=part(shape,color,cx,0,cz,1,1,1,false);
    mesh.rotation.y=yaw;
  }
  ridge(1130,perimeter.minZ-250,2800,0,0x425961,1.6);
  ridge(left-250,290,2700,Math.PI/2,0x37505b,1.7);
  ridge(perimeter.width+250,290,2700,-Math.PI/2,0x3c4a62,1.5);
  ridge(1130,perimeter.maxZ+250,2800,Math.PI,0x455660,1.4);
  // The outer silhouettes sit beyond the default 29-metre middle band
  // from anywhere in the courtyard. The avatar's far capture owns them.
  ridge(1130,perimeter.minZ-1460,3660,0,0x758591,5.4);
  ridge(left-1470,-190,3500,Math.PI/2,0x738792,5.8);
  ridge(perimeter.width+1460,120,3760,-Math.PI/2,0x7d899c,6.1);
  ridge(1130,perimeter.maxZ+1460,3920,Math.PI,0x809196,5.2);
}
