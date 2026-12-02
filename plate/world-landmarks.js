import {court,courtPlate,archFootings} from './arcade-court.js?v=void-20261202-1';
import {plateAt,plateFloorAt,platePatches} from './tectonic-plates.js?v=void-20261202-1';
import {createWorldTerrain} from './world-terrain.js';
import {arcadeDistrictPlates} from './arcade-district.js';
import {arcadeColors,arcadeFinish,courseColors,swatchCss} from './arcade-palette.js';
import {PLATE_UNITS_PER_METRE as unit} from './plate-fields.js?v=void-20261202-1';

// The public World's Fastest map uses metres, increasing height upward.
// Anchor its Dev Spiral just past the cabinet court in the same simulation.
const origin = {x:600, z:320};
export function worldToPlate(x, y, z) {
  return {x:origin.x+x*unit, y:court.floor-y*unit, z:origin.z+z*unit};
}
export function plateToWorld(x, y, z) {
  return {x:(x-origin.x)/unit, y:(court.floor-y)/unit, z:(z-origin.z)/unit};
}

const terrain=Object.freeze(createWorldTerrain(worldToPlate));
const terrainRevision='tectonic-archipelago-3';
const basinExitMarks={
  'undercourt-floor':[0,-1],'undercourt-north-floor':[0,-1],
  'basin-north-turn':[1,0],'basin-east-notch':[0,1],'basin-east-return-shelf':[-1,0],
  'basin-west-bend':[0,1],'basin-south-bend':[0,-1],'basin-east-lower-turn':[-1,0]
};

const destinations = [
  ['spiral','Dev Spiral','spiral',0,0,arcadeColors.green,1.4],
  ['rat','Rat Race','gate',0,10,arcadeColors.orange,1.4],
  ['house','Jungle Skybox','house',-9,11,arcadeColors.blue,2.6],
  ['peer','Peer station','peer',7,5,arcadeColors.cyan,1.5],
  ['halo','Halo city','city',-12,20,arcadeColors.purple,3.9],
  ['gears','Gears of War city','city',14,29,arcadeColors.red,3.9]
];
export const WORLD_PLACES = destinations.map(([id,name,type,x,z,color,approach]) => ({
  id,name,type,color:swatchCss(arcadeFinish(color).accent),...worldToPlate(x,0,z),arrival:worldToPlate(x,0,z-approach)
}));

// These are the six asymmetric towers and central spire drawn by the existing
// city renderer. Retain its corner counts, rotation, taper and .15 radian twist.
const tau = 2*Math.PI;
const cityTowers = Array.from({length:6},(_,j) => ({
  x:2*Math.cos(tau*j/6), z:1.4*Math.sin(tau*j/6), r:.55+j*.08,
  h:2+(j*3)%5, sides:4+j%2, rotation:j*.33, taper:.56
}));
cityTowers.push({x:0,z:0,r:.9,h:5.4,sides:5,rotation:.16,taper:.26});

export function landmarkSolids(place) {
  const solids=[];
  function box(x,z,halfWidth,halfDepth,height) {
    // Quantize authored polar geometry once so physics stays on the integer grid.
    solids.push({x:Math.round(place.x+x*unit),z:Math.round(place.z+z*unit),
      halfWidth:Math.round(halfWidth*unit),halfDepth:Math.round(halfDepth*unit),
      top:Math.round(place.y-height*unit)});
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
// Extents of the authored rings, roofs and towers, in metres. Each foundation
// also carries the full body at its destination's actual arrival point.
const footprint={spiral:[1.92,1.92],gate:[1.4,.6],house:[2.1,2.1],peer:[.75,.75],city:[4,3.3]};
function landmarkPlate(place) {
  const [w,d]=footprint[place.type];
  const arrival=place.arrival ?? place;
  return {id:place.id,floor:place.y,thickness:courtPlate.thickness,
    minX:Math.floor(Math.min(place.x-w*unit,arrival.x-court.radius)),
    maxX:Math.ceil(Math.max(place.x+w*unit,arrival.x+court.radius)),
    minZ:Math.floor(Math.min(place.z-d*unit,arrival.z-court.radius)),
    maxZ:Math.ceil(Math.max(place.z+d*unit,arrival.z+court.radius))};
}

export function createWorldLayout(places) {
  const plates=[courtPlate,...places.map(landmarkPlate),...terrain,...arcadeDistrictPlates];
  const space={...court,minX:courtPlate.minX,width:courtPlate.maxX,minZ:courtPlate.minZ,
    maxZ:courtPlate.maxZ,plates,terrainRevision,solids:[...archFootings,...places.flatMap(landmarkSolids)]};
  for (const plate of plates) {
    space.minX=Math.min(space.minX,plate.minX);
    space.width=Math.max(space.width,plate.maxX);
    space.minZ=Math.min(space.minZ,plate.minZ);
    space.maxZ=Math.max(space.maxZ,plate.maxZ);
  }
  const signature=terrainRevision+':'+JSON.stringify(places.map(p=>[p.id,p.name,p.type,p.x,p.y,p.z,p.arrival,p.color]));
  return {places,space,signature};
}
export const worldSpace=createWorldLayout(WORLD_PLACES).space;

export function buildPaving(T,stage,own,space) {
  const tile=own(new T.BoxGeometry(1,1,1));
  const colors=(space.paving??courseColors.paving).map(color=>
    own(new T.MeshStandardMaterial({color,roughness:.88})));
  const regionMaterials=new Map();
  const markings=own(new T.MeshBasicMaterial({color:arcadeFinish(arcadeColors.yellow).shine,side:T.DoubleSide}));
  const rock=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.94,flatShading:true}));
  function cliffGeometry(plate,x0,x1,z0,z1,cx,cz,floor){
    const points=[],colors=[],indices=[];
    const corners=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]].map(([x,z])=>
      [x-cx,floor-plateFloorAt(plate,x,z)+plate.thickness/2,z-cz]);
    const layer=depth=>corners.map(([x,y,z])=>[x,y-depth,z]);
    const cap=layer(Math.min(.25*unit,plate.thickness*.08));
    const strata=layer(plate.thickness*.55);
    const base=layer(plate.thickness);
    const swatch=new T.Color(plate.color);
    function quad(a,b,c,d,shade) {
      const start=points.length/3;
      points.push(...a,...b,...c,...d);
      for(let i=0;i<4;i++)colors.push(swatch.r*shade,swatch.g*shade,swatch.b*shade);
      indices.push(start,start+1,start+2,start,start+2,start+3);
    }
    quad(...corners,1);quad(base[3],base[2],base[1],base[0],.53);
    // Only the exposed rock faces carry strata. Adjacent chunks share their
    // four corner elevations exactly and introduce no internal cliff walls.
    const outside=[x0===plate.minX,z1===plate.maxZ,x1===plate.maxX,z0===plate.minZ];
    for(let i=0;i<4;i++)if(outside[i]){
      const j=(i+1)%4;
      quad(corners[i],cap[i],cap[j],corners[j],.93);
      quad(cap[i],strata[i],strata[j],cap[j],.78);
      quad(strata[i],base[i],base[j],strata[j],.65);
    }
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    return geometry;
  }
  function paintTerrain(plate,x0,x1,z0,z1){
    const w=x1-x0,d=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2,floor=plateFloorAt(plate,cx,cz);
    const cliff=plate.thickness>=unit;
    let material=cliff?rock:regionMaterials.get(plate.color);
    if(!material){
      material=own(new T.MeshStandardMaterial({color:plate.color,roughness:.91,flatShading:true}));
      regionMaterials.set(plate.color,material);
    }
    let geometry=tile;
    if(cliff){
      geometry=cliffGeometry(plate,x0,x1,z0,z1,cx,cz,floor);
    }else if(plate.gradeX||plate.gradeZ){
      geometry=own(new T.BoxGeometry(w,plate.thickness,d));
      const pos=geometry.getAttribute('position');
      for(let i=0;i<pos.count;i++){
        pos.setY(i,pos.getY(i)+floor-plateFloorAt(plate,cx+pos.getX(i),cz+pos.getZ(i)));
      }
      geometry.computeVertexNormals();
    }
    const mesh=new T.Mesh(geometry,material);
    if(geometry===tile)mesh.scale.set(w,plate.thickness,d);
    mesh.position.set(cx,-floor-plate.thickness/2,cz);
    mesh.userData.plateId=plate.id;mesh.userData.staticGround=true;stage.add(mesh);

    // Paired treads indicate the direction and lip on narrow runs. Each
    // chunk batches them into one mesh used by WebGL and the Canvas fallback.
    const alongX=(plate.maxX-plate.minX)>(plate.maxZ-plate.minZ);
    const span=alongX?plate.maxZ-plate.minZ:plate.maxX-plate.minX;
    const exit=basinExitMarks[plate.id];
    if(span>12*unit && !exit)return;
    const marks=[];
    if(exit){
      const mx=(plate.minX+plate.maxX)/2,mz=(plate.minZ+plate.maxZ)/2;
      if(x0<=mx && mx<x1 && z0<=mz && mz<z1){
        for(const [side,along] of [[-.9,-.45],[0,.45],[0,.92],[-.9,-.45],[0,.92],[-.9,.02],
          [0,.45],[.9,-.45],[.9,.02],[0,.45],[.9,.02],[0,.92]]){
          const x=mx+(exit[0]*along+exit[1]*side)*unit,z=mz+(exit[1]*along-exit[0]*side)*unit;
          marks.push(x-cx,floor-plateFloorAt(plate,x,z)+.45,z-cz);
        }
      }
    }
    const quads=(left,right,near,far)=>{
      left=Math.max(left,x0);right=Math.min(right,x1);near=Math.max(near,z0);far=Math.min(far,z1);
      if(right<=left||far<=near)return;
      for(const [x,z] of [[left,near],[left,far],[right,far],[left,near],[right,far],[right,near]]){
        marks.push(x-cx,floor-plateFloorAt(plate,x,z)+.45,z-cz);
      }
    };
    const start=alongX?plate.minX:plate.minZ,end=alongX?plate.maxX:plate.maxZ;
    const sides=alongX?[plate.minZ,plate.maxZ]:[plate.minX,plate.maxX];
    const inset=Math.min(unit*.4,span*.12);
    if(span<=12*unit)for(const cross of [sides[0]+inset,sides[1]-inset]){
      for(let at=start+unit;at<end;at+=4*unit){
        if(alongX)quads(at,Math.min(end,at+unit*.7),cross-1,cross+1);
        else quads(cross-1,cross+1,at,Math.min(end,at+unit*.7));
      }
    }
    if(!marks.length)return;
    const marksGeometry=own(new T.BufferGeometry());
    marksGeometry.setAttribute('position',new T.Float32BufferAttribute(marks,3));
    const ink=new T.Mesh(marksGeometry,markings);
    ink.position.set(cx,-floor,cz);ink.userData.staticGround=true;ink.userData.plateId=plate.id;stage.add(ink);
  }
  for (const plate of platePatches(space.plates.filter(plate=>!plate.workshop))) {
    const width=plate.maxX-plate.minX,depth=plate.maxZ-plate.minZ;
    if(plate.region){
      const cols=Math.ceil(width/(32*unit)),rows=Math.ceil(depth/(32*unit));
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        paintTerrain(plate,plate.minX+width*i/cols,plate.minX+width*(i+1)/cols,
          plate.minZ+depth*j/rows,plate.minZ+depth*(j+1)/rows);
      }
      continue;
    }
    const nx=Math.ceil(width/145),nz=Math.ceil(depth/125);
    const w=width/nx,d=depth/nz;
    for (let i=0;i<nx;i++) for (let j=0;j<nz;j++) {
      const mesh=new T.Mesh(tile,colors[(plate.id===courtPlate.id?0:2)+(i+j)%2]);
      mesh.position.set(plate.minX+(i+.5)*w,-plate.floor-plate.thickness/2,plate.minZ+(j+.5)*d);
      mesh.scale.set(w,plate.thickness,d);
      mesh.userData.plateId=plate.id;
      mesh.userData.staticGround=true;
      stage.add(mesh);
    }
  }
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

export function buildLandmark(T,place,own) {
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
  const map={space:layout?.space ?? worldSpace};
  buildPaving(T,stage,own,map.space);
  for(const place of layout?.places ?? WORLD_PLACES) stage.add(buildLandmark(T,place,own));
  const paint=own(new T.MeshBasicMaterial({color:arcadeFinish(arcadeColors.orange).accent}));
  const dash=own(new T.PlaneGeometry(.09*unit,.35*unit).rotateX(-Math.PI/2));
  for(let i=0;i<9;i++) {
    const p=worldToPlate(-.045,.045,.62+i*1.06);
    // Route markings end at the edge of the supporting slab.
    if (!plateAt(map,p.x,p.z-.18*unit) || !plateAt(map,p.x,p.z+.18*unit)) continue;
    const mesh=new T.Mesh(dash,paint);
    mesh.position.set(p.x,-p.y,p.z);
    mesh.rotation.y=.26;
    mesh.userData.staticGround=true;
    stage.add(mesh);
  }
}
