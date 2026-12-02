import {court} from './arcade-court.js?v=local-world-20261202-2';
import {PLATE_UNITS_PER_METRE as unit} from './plate-fields.js?v=unified-arcade-2';

// The public World's Fastest map uses metres, increasing height upward.
// Anchor its Dev Spiral just past the cabinet court in the same simulation.
const origin = {x:600, z:320};
export function worldToPlate(x, y, z) {
  return {x:origin.x+x*unit, y:court.floor-y*unit, z:origin.z+z*unit};
}
export function plateToWorld(x, y, z) {
  return {x:(x-origin.x)/unit, y:(court.floor-y)/unit, z:(z-origin.z)/unit};
}

const destinations = [
  ['spiral','Dev Spiral','spiral',0,0,'#91f3d1',1.4],
  ['rat','Rat Race','gate',0,10,'#f3c680',1.4],
  ['house','Jungle Skybox','house',-9,11,'#afcced',2.6],
  ['peer','Peer station','peer',7,5,'#99ded0',1.5],
  ['halo','Halo city','city',-12,20,'#aca4ee',3.9],
  ['gears','Gears of War city','city',14,29,'#efaa8e',3.9]
];
export const WORLD_PLACES = destinations.map(([id,name,type,x,z,color,approach]) => ({
  id,name,type,color,...worldToPlate(x,0,z),arrival:worldToPlate(x,0,z-approach)
}));

// These are the six asymmetric towers and central spire drawn by the existing
// city renderer. Retain its corner counts, rotation, taper and .15 radian twist.
const tau = 2*Math.PI;
const cityTowers = Array.from({length:6},(_,j) => ({
  x:2*Math.cos(tau*j/6), z:1.4*Math.sin(tau*j/6), r:.55+j*.08,
  h:2+(j*3)%5, sides:4+j%2, rotation:j*.33, taper:.56
}));
cityTowers.push({x:0,z:0,r:.9,h:5.4,sides:5,rotation:.16,taper:.26});

function landmarkSolids(place) {
  const solids=[];
  function box(x,z,halfWidth,halfDepth,height) {
    // Quantize authored polar geometry once so physics stays on the integer grid.
    solids.push({x:Math.round(place.x+x*unit),z:Math.round(place.z+z*unit),
      halfWidth:Math.round(halfWidth*unit),halfDepth:Math.round(halfDepth*unit),
      top:Math.round(court.floor-height*unit)});
  }
  if (place.type==='city') {
    for (const t of cityTowers) box(t.x,t.z,t.r*.76,t.r*.76,t.h);
  } else if (place.type==='gate') {
    for (const x of [-1.15,1.15]) box(x,.14,.045,.14,2.1);
  } else if (place.type==='house') {
    box(0,0,Math.SQRT2,Math.SQRT2,1.8);
  } else if (place.type==='peer') {
    box(0,0,.55,.55,2.05);
  }
  return solids;
}
export const worldSpace = {...court,width:Math.max(court.width,1250),
  maxZ:Math.max(court.maxZ,1330),solids:WORLD_PLACES.flatMap(landmarkSolids)};

// A saved local scene owns its ranked cities. The shared online courtyard
// always uses the six authored landmarks above.
export function createWorldLayout(places) {
  const space={...worldSpace,minX:0,solids:[]};
  for (const place of places) {
    const margin=5*unit;
    space.minX=Math.min(space.minX,Math.floor(place.x-margin));
    space.width=Math.max(space.width,Math.ceil(place.x+margin));
    space.minZ=Math.min(space.minZ,Math.floor(place.z-margin));
    space.maxZ=Math.max(space.maxZ,Math.ceil(place.z+margin));
    space.solids.push(...landmarkSolids(place));
  }
  const signature=JSON.stringify(places.map(p=>[p.id,p.name,p.x,p.z,p.color]));
  return {places,space,signature};
}

function buildPaving(T,stage,own,space) {
  // Older editions of the cabinet court end at its cross aisles. The larger
  // court already supplies these tiles, so there is never overlapping paving.
  const tile=own(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2));
  const colors=[0x293d47,0x2c424b].map(color=>own(new T.MeshStandardMaterial({color,roughness:.88})));
  function pave(left,right,front,back) {
    if (left>=right || front>=back) return;
    const nx=Math.min(16,Math.ceil((right-left)/185)), nz=Math.min(16,Math.ceil((back-front)/185));
    const w=(right-left)/nx,d=(back-front)/nz;
    for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
      const mesh=new T.Mesh(tile,colors[(i+j)%2]);
      mesh.position.set(left+(i+.5)*w,-court.floor,front+(j+.5)*d);
      mesh.scale.set(w,1,d);
      mesh.userData.staticGround=true;
      stage.add(mesh);
    }
  }
  const left=space.minX ?? 0;
  pave(left,space.width,space.minZ,court.minZ);
  pave(left,space.width,court.maxZ,space.maxZ);
  pave(left,0,court.minZ,court.maxZ);
  pave(court.width,space.width,court.minZ,court.maxZ);
}

function makeLabel(T,own,place) {
  const canvas=document.createElement('canvas');
  canvas.width=384; canvas.height=64;
  const ctx=canvas.getContext('2d');
  ctx.font='600 30px monospace';
  const text=place.name.toUpperCase(), ink=Math.min(384,Math.ceil(ctx.measureText(text).width)+18);
  ctx.fillStyle='#0a1a1de0'; ctx.fillRect((384-ink)/2,8,ink,46);
  ctx.fillStyle=place.color; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(text,192,32,376);
  const texture=own(new T.CanvasTexture(canvas));
  const label=new T.Sprite(own(new T.SpriteMaterial({map:texture,transparent:true,alphaTest:.03,depthWrite:false})));
  label.position.y=place.type==='city'?6.45:place.type==='spiral'?.6:3.35;
  label.scale.set(4.8,.8,1);
  label.userData.hitUv=[(384-ink)/768,(384+ink)/768,10/64,56/64];
  return label;
}

function buildLandmark(T,place,own) {
  const group=new T.Group();
  group.userData.landmarkId=place.id;
  group.position.set(place.x,-place.y,place.z);
  group.scale.setScalar(unit);
  // Batch the authored translucent faces and their edges once per landmark,
  // while leaving individual places available to the observation field.
  const edges=[],faces=[];
  function path(points) {
    for (let j=1;j<points.length;j++) edges.push(...points[j-1],...points[j]);
  }
  function face(points) {
    for (let j=2;j<points.length;j++) faces.push(...points[0],...points[j-1],...points[j]);
  }
  function ring(x,y,z,rx,rz,n) {
    const points=Array.from({length:n},(_,i)=>[x+rx*Math.cos(tau*i/n),y,z+rz*Math.sin(tau*i/n)]);
    path([...points,points[0]]);
    // A narrow band gives floor markings a real surface in the picking and
    // near-field passes. Raised antenna rings retain their wire silhouette.
    if (y<.1) {
      const inner=points.map(([px,py,pz])=>[x+(px-x)*(1-.045/rx),py,z+(pz-z)*(1-.045/rz)]);
      for (let i=0;i<n;i++) {const k=(i+1)%n;face([points[i],points[k],inner[k],inner[i]]);}
    }
  }
  function solid(x,y,z,r,h,n,rotation,taper) {
    const base=[],top=[];
    for(let i=0;i<n;i++) {
      const a=tau*i/n+rotation;
      base.push([x+r*Math.cos(a),y,z+r*Math.sin(a)]);
      top.push([x+r*taper*Math.cos(a+.15),y+h,z+r*taper*Math.sin(a+.15)]);
    }
    path([...base,base[0]]); path([...top,top[0]]); face(top);
    for(let i=0;i<n;i++) {
      const k=(i+1)%n;
      path([base[i],top[i]]);
      face([base[i],base[k],top[k],top[i]]);
    }
  }
  switch(place.type) {
    case 'city':
      ring(0,.025,0,4,3.3,8);
      for(const t of cityTowers) solid(t.x,0,t.z,t.r,t.h,t.sides,t.rotation,t.taper);
      break;
    case 'spiral':
      for(let i=1;i<5;i++) ring(0,.025,0,i*.48,i*.48,24);
      break;
    case 'gate': {
      const front=[[-1.15,0,0],[-1.15,2.1,0],[-.62,2.65,0],[.62,2.65,0],[1.15,2.1,0],[1.15,0,0]];
      const back=front.map(([x,y])=>[x,y,.28]);
      path(front); path(back);
      for(let i=0;i<front.length;i++) {
        path([front[i],back[i]]);
        if(i) face([front[i-1],front[i],back[i],back[i-1]]);
      }
      ring(0,.035,0,1.4,.6,10);
      break;
    }
    case 'house':
      solid(0,0,0,2,1.8,4,Math.PI/4,.99);
      solid(0,1.8,0,2.1,.91,4,Math.PI/4,.04);
      path([[-.34,0,-1.42],[-.34,.98,-1.42],[.34,.98,-1.42],[.34,0,-1.42]]);
      break;
    case 'peer':
      solid(0,.05,0,.7,2,4,.4,.12);
      for(let i=0;i<3;i++) ring(0,1.95+i*.2,0,.31+i*.22,.31+i*.22,20);
      break;
  }
  function geometry(points) {
    const geo=own(new T.BufferGeometry());
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
    return geo;
  }
  const faceMaterial=own(new T.MeshBasicMaterial({color:place.color,transparent:true,opacity:.14,depthWrite:false,side:T.DoubleSide}));
  group.add(new T.Mesh(geometry(faces),faceMaterial));
  const lineMaterial=own(new T.LineBasicMaterial({color:place.color,transparent:true,opacity:.86,depthWrite:false}));
  group.add(new T.LineSegments(geometry(edges),lineMaterial));
  group.add(makeLabel(T,own,place));
  return group;
}

export function buildWorldLandmarks(T,stage,own,layout) {
  buildPaving(T,stage,own,layout?.space ?? worldSpace);
  for(const place of layout?.places ?? WORLD_PLACES) stage.add(buildLandmark(T,place,own));
  const paint=own(new T.MeshBasicMaterial({color:0xf2c67f}));
  const dash=own(new T.PlaneGeometry(.09*unit,.35*unit).rotateX(-Math.PI/2));
  for(let i=0;i<9;i++) {
    const p=worldToPlate(-.045,.045,.62+i*1.06);
    const mesh=new T.Mesh(dash,paint);
    mesh.position.set(p.x,-p.y,p.z);
    mesh.rotation.y=.26;
    mesh.userData.staticGround=true;
    stage.add(mesh);
  }
}
