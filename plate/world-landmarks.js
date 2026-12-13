import {locusText} from './locus-canvas.js';
import {distanceGlass} from './plate-materials.js';
import {raisedMarkers} from './enamel-geometry.js';
import {restaurantSections,restaurantCounter} from './restaurant-sections.js';
import {buildRestaurantSections} from './restaurant-scene.js';
import {cityTowers,landmarkPlate,landmarkSolids} from './community-geometry.js';
export {landmarkSolids} from './community-geometry.js';
import {court,courtPlate,archFootings} from './arcade-court.js?v=void-20261202-1';
import {plateAt,plateFloorAt,platePatches} from './tectonic-plates.js?v=void-20261202-1';
import {worldToPlate,plateToWorld} from './world-coordinates.js';
export {worldToPlate,plateToWorld} from './world-coordinates.js';
import {TERRAIN_BOUNDS,TERRAIN_OVERVIEW} from './courtyard-catalog.js';
import {districtDestinations} from './creator-district.js';
import {addTerrainPreviews} from './terrain-preview.js';
import {arcadeDistrictPlates} from './arcade-district.js';
import {startingDistrictFloors,startingDistrictEntrances,NEWSROOM_TABLE,newsroomArrival,newsroomPedestal,districtSigns} from './starting-district.js';
import {basinPlates} from './world-basin.js';
import {nookTrackPlates} from './nook-tracks.js';
import {addNookTrackDetails} from './nook-track-view.js';
import {spiralPlates} from './dev-spiral-path.js';
import {hollowSoulSupercuts} from './hollow-soul-supercuts.js';
import {MUSEUM_PLATES,museumPlate} from './museum-anchors.js';
import {translateTerrain} from './community-drift.js';
import {authoredCityExamples} from './gauge-city-roster.js';
import {placeCityExamples} from './city-example-layout.js';
import {museumExcerptPlates} from './museum-excerpts.js';
import {addHollowFixtures} from './hollow-soul-fixture-view.js';
import {arcadeColors,arcadeFinish,courtyardFinish,vanillaFinish,courseColors,swatchCss,tesseractLook,terrainPaint,wardFinish,dominantSwatch,enclosureColor,enclosureOpacity,courtDeck,courtGlass,isEnclosure,originalCourtyard} from './arcade-palette.js';
import {lightEnamelFacet} from './graphics-edition.js';
import {PLATE_UNITS_PER_METRE as unit} from './plate-fields.js?v=void-20261202-1';

// Standalone deterministic simulation callers can step the full authored world synchronously.
// The browser admits movement through the verified coordinate stream.
const standalone=typeof process!=='undefined' && Boolean(process.versions?.node) && typeof window==='undefined';
const terrain=standalone?(await import('./world-terrain.js')).createWorldTerrain(worldToPlate):[];
const terrainRevision='courtyard-prism-descents-1';
const buildingBodies=new Set([
  'east-tower-shaft','east-tower-podium','east-tower-crown','east-terrace-roof',
  'west-tower-shaft','west-tower-podium','west-tower-crown','west-gallery-corner-roof',
  'west-gallery-lookout','west-tower-rear-roof'
]);
const outcrops=new Set(['split-mountain','ochre-basin','southern-escarpment','quarry-headland','mountain-rim']);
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
  ['halo','West community dock','city',-12,20,arcadeColors.purple,3.9],
  ['gears','East community dock','city',14,29,arcadeColors.red,3.9]
];
const fixedPlaces = destinations.map(([id,name,type,x,z,color,approach]) => ({
  id,name,type,color:swatchCss(vanillaFinish(color).accent),...worldToPlate(x,0,z),arrival:worldToPlate(x,0,z-approach)
})).concat(districtDestinations.map(([id,name,x,z,accent])=>({
  id,name,type:'district',color:swatchCss(arcadeFinish(arcadeColors[accent]).accent),
  x,y:court.floor,z,arrival:{x,y:court.floor,z:id==='creator-start'?z:z-24}
})),{id:NEWSROOM_TABLE.id,name:NEWSROOM_TABLE.name,type:'district',
  x:NEWSROOM_TABLE.x,y:NEWSROOM_TABLE.y,z:NEWSROOM_TABLE.z,arrival:newsroomArrival,
  color:swatchCss(arcadeFinish(arcadeColors.cyan).accent)},startingDistrictEntrances.map(entry=>({
    ...entry,type:'district',x:entry.arrival.x,y:entry.arrival.y,z:entry.arrival.z,color:swatchCss(arcadeFinish(arcadeColors.cyan).accent)
})),MUSEUM_PLATES.map(({id,gameId,cutId,name,x,z})=>({
  id,name,type:'district',museumGame:gameId,museumCut:cutId,color:swatchCss(arcadeFinish(arcadeColors[gameId==='halo'?'cyan':'purple']).accent),
  x,y:court.floor,z,arrival:{x,y:court.floor,z}
})));

export const WORLD_PLACES=placeCityExamples(fixedPlaces,authoredCityExamples());

// The fixed docks join the original slips to existing walkable ground. An
// exhibit can leave its slip without stretching its approach across the world.
const museumDocks=MUSEUM_PLATES.filter(p=>!p.cutId).map(({id,gameId,x,z})=>{
  const neighbor=gameId==='halo'?landmarkPlate(WORLD_PLACES.find(p=>p.id==='halo')):
    hollowSoulSupercuts.find(p=>p.sourceRoom==='starter:A3');
  return {id:id+'-dock',region:'museum-dock',color:0x596e84,minX:x,maxX:neighbor.minX,
    minZ:z-10,maxZ:z+34,floor:court.floor,thickness:12};
});

// Network and saved places retain their original colors. Only the authored
// swatch is replaced; a player-painted landmark keeps its supplied paint.
const landmarkColors=new Map(destinations.map(([id,,,,,accent])=>
  [id,{source:swatchCss(vanillaFinish(accent).accent),paint:swatchCss(courtyardFinish(accent).accent)}]));
function landmarkInk(place){
  const entry=landmarkColors.get(place.id);
  return entry && entry.source===place.color?entry.paint:place.color;
}

const tau=2*Math.PI;
export function createWorldLayout(places) {
  const foundations=places.map(p=>p.museumCut||p.districtFloor||p.id===NEWSROOM_TABLE.id?null:landmarkPlate(p));
  const obstacles=places.map(landmarkSolids),sections=restaurantSections(places),counters=sections.map(restaurantCounter);
  const drifts=new Map();
  const exhibits=places.flatMap(place=>{
    if(!place.museumGame)return [];
    let pieces;
    if(place.museumCut){
      const origin=museumPlate(place.id);
      pieces=hollowSoulSupercuts.filter(p=>p.supercutId===place.museumCut).map(p=>{
        const copy=structuredClone(p);
        translateTerrain(copy,place.x-origin.x,place.z-origin.z);
        copy.dockId=place.id;
        return copy;
      });
    }else pieces=museumExcerptPlates(place.museumGame,place);
    if(place.driftTarget){
      for(const piece of pieces){
        piece.drifting=true;piece.cityId=place.id;
      }
    }
    return pieces;
  });
  const ground=[courtPlate,...foundations.filter(Boolean)];
  const plates=[...ground,...terrain,...arcadeDistrictPlates,...startingDistrictFloors,...basinPlates,...spiralPlates,...museumDocks,...exhibits,...nookTrackPlates];
  const space={...court,minX:courtPlate.minX,width:courtPlate.maxX,minZ:courtPlate.minZ,
    maxZ:courtPlate.maxZ,plates,foundationCount:ground.length,terrainRevision,solids:[...archFootings,...obstacles.flat(),...counters,newsroomPedestal],
    visionRadius:Math.hypot(TERRAIN_BOUNDS.maxX-TERRAIN_BOUNDS.minX,TERRAIN_BOUNDS.maxZ-TERRAIN_BOUNDS.minZ)/.72};
  for (const plate of [TERRAIN_BOUNDS,...plates]) {
    space.minX=Math.min(space.minX,plate.minX);
    space.width=Math.max(space.width,plate.maxX);
    space.minZ=Math.min(space.minZ,plate.minZ);
    space.maxZ=Math.max(space.maxZ,plate.maxZ);
  }
  places.forEach((place,i)=>{
    if(!place.driftTarget)return;
    const slab=foundations[i],counter=counters[sections.findIndex(s=>s.placeId===place.id)];
    const carrying=counter?[...obstacles[i],counter]:obstacles[i];
    for(const body of carrying)body.drifting=true;
    if(slab)slab.drifting=true;
    const dx=place.driftTarget.x-place.x,dz=place.driftTarget.z-place.z;
    const movingSlabs=exhibits.filter(p=>p.cityId===place.id);
    if(slab)movingSlabs.unshift(slab);
    for(const part of movingSlabs){
      space.minX=Math.min(space.minX,part.minX+dx);space.width=Math.max(space.width,part.maxX+dx);
      space.minZ=Math.min(space.minZ,part.minZ+dz);space.maxZ=Math.max(space.maxZ,part.maxZ+dz);
    }
    drifts.set(place.id,{place,slab:slab??movingSlabs[0],carrying,movingSlabs});
  });
  const signature=terrainRevision+':'+JSON.stringify(places.map(p=>[p.id,p.name,p.type,p.x,p.y,p.z,p.arrival,p.color,
    ...(p.driftTarget?[p.driftTarget]:[]),...(p.exampleId?[p.exampleId,p.exampleDestination,(p.exampleVisits??[]).map(v=>v.id)]:[]),
    ...(p.cityTectonics?[p.cityTectonics.halfWidth,p.cityTectonics.halfDepth]:[])]));
  return {places,space,signature,drifts};
}
export const worldSpace=createWorldLayout(WORLD_PLACES).space;
const foundations=worldSpace.foundationCount;
export const workshopSlabs=standalone?worldSpace.plates:
  [...worldSpace.plates.slice(0,foundations),...TERRAIN_OVERVIEW,...worldSpace.plates.slice(foundations)];

// Keep the clear sheet on the authored plane and the tinted facets on
// a second, parallel plane inside the slab. At grazing angles a depth
// texel can straddle two facets. A shared support plane keeps the eye's
// slope correction exact, including at a grade or a panel seam.
function insetCap(top,thickness,face){
  const recess=Math.min(court.radius/4,thickness/3);
  const rim=top.map(([x,y,z])=>[x,y-recess,z]);
  const center=rim[0].map((v,i)=>(v+rim[2][i])*.5);
  const tones=[.93,.65,1,.53];
  for(let i=0;i<4;i++)face(rim[i],rim[(i+1)%4],center,tones[i]);
}

// The center and four arms share all meeting edges. Cut the glass apertures
// out of the deck itself. Keep every piece in the same local coordinates so
// WebGL rounds the positions on both sides of a joint identically.
function courtPanels(T,own,w,d,h,cover){
  const x=[-w/2,-w/3,w/3,w/2],z=[-d/2,-d/4,d/4,d/2];
  const opaque=[],panes=[],tones=[];
  function quad(vertices,a,b,c,d){vertices.push(...a,...b,...c,...a,...c,...d);}
  function build(vertices){
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geometry.computeVertexNormals();
    return geometry;
  }
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const glass=i!==1 && j!==1,vertices=glass?[]:opaque;
    const cap=[[x[i],z[j]],[x[i],z[j+1]],[x[i+1],z[j+1]],[x[i+1],z[j]]];
    const ring=y=>cap.map(([x,z])=>[x,y,z]);
    const top=ring(h/2),base=ring(-h/2);
    if(cover && !glass){
      cover(top);
      insetCap(top,h,(a,b,c,tone)=>{
        tones.push([opaque.length,tone]);opaque.push(...a,...b,...c);
      });
    }else quad(vertices,...top);
    quad(vertices,base[3],base[2],base[1],base[0]);
    // Omit interior faces. The deck owns the opaque walls around the glass.
    const outside=[i===0,j===2,i===2,j===0];
    for(let k=0;k<4;k++){
      if(!outside[k] && (glass || (k%2===0?j:i)===1))continue;
      const n=(k+1)%4;
      quad(vertices,top[k],base[k],base[n],top[n]);
    }
    if(glass)panes.push([build(vertices),courtGlass[i/2]]);
  }
  const body=build(opaque);
  if(tones.length){
    const shades=new Float32Array(opaque.length).fill(1);
    for(const [start,tone] of tones)shades.fill(tone,start,start+9);
    body.setAttribute('color',new T.BufferAttribute(shades,3));
  }
  return {body,panes};
}
// Preserve the shallow beveled profile of explicitly painted workshop blocks.
function workshopTile(T){
  const vertices=[],indices=[];
  const ring=(r,y)=>[[-r,y,-r],[-r,y,r],[r,y,r],[r,y,-r]];
  const top=ring(.487,.5),lip=ring(.5,.30),base=ring(.5,-.5);
  function face(a,b,c,d){
    const first=vertices.length/3;
    vertices.push(...a,...b,...c,...d);indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  face(...top);
  face(...base.slice().reverse());
  for(let i=0;i<4;i++){
    const next=(i+1)%4;
    face(top[i],lip[i],lip[next],top[next]);
    face(lip[i],base[i],base[next],lip[next]);
  }
  const geo=new T.BufferGeometry();geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
  return geo;
}
export function pavingPlates(space){
  return space.plates.filter(p=>!p.workshop && !p.nookTrack && p.region!=='basin-skin' && p.region!=='spiral-boards');
}

export function buildPaving(T,stage,own,space,patches=platePatches(pavingPlates(space))) {
  const tile=own(new T.BoxGeometry(1,1,1));
  const checker=space.paving && tesseractLook?own(workshopTile(T)):tile;
  // Supplied paving belongs to a workshop finish or a separately authored room.
  const courtFinish=tesseractLook && !space.paving;
  const colors=courtFinish?[own(new T.MeshBasicMaterial({color:courtDeck,vertexColors:true}))]:
    (space.paving??courseColors.paving).map(color=>own(new T.MeshStandardMaterial({color,roughness:.88})));
  const regionMaterials=new Map();
  const markings=own(originalCourtyard?
    new T.MeshStandardMaterial({color:arcadeColors.wire,roughness:.8,flatShading:true,side:T.DoubleSide}):
    new T.MeshBasicMaterial({color:courtyardFinish(arcadeColors.yellow).shine,side:T.DoubleSide}));
  const rock=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.94,flatShading:true}));
  let facadeGlass;
  const enclosureMaterials=new Map();
  let enclosureBox;
  const shaded=new WeakSet();
  const facetColor=new T.Color();
  function shadeFacets(geometry){
    if(shaded.has(geometry))return;
    shaded.add(geometry);
    const normals=geometry.getAttribute('normal'),paint=geometry.getAttribute('color'),shades=[];
    for(let i=0;i<normals.count;i++){
      if(paint)facetColor.fromBufferAttribute(paint,i);
      else facetColor.setRGB(1,1,1);
      lightEnamelFacet(facetColor,normals.getX(i),normals.getY(i),normals.getZ(i));
      shades.push(facetColor.r,facetColor.g,facetColor.b);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  }
  let footing;
  function glassMesh(geometry,tint){
    if(!enclosureMaterials.has(tint)){
      const material=tesseractLook?
        new T.MeshBasicMaterial({color:tint,vertexColors:true,transparent:true,opacity:enclosureOpacity,depthWrite:false}):
        new T.MeshStandardMaterial({color:tint,roughness:.94,flatShading:true,transparent:true,opacity:.84});
      enclosureMaterials.set(tint,own(material));
    }
    if(tesseractLook){
      if(geometry===tile)geometry=enclosureBox??=own(tile.clone());
      // The same baked facet values reach Canvas and WebGL, including the
      // boxes seen before the full mountain mesh streams into view.
      shadeFacets(geometry);
    }
    return new T.Mesh(geometry,enclosureMaterials.get(tint));
  }
  const enclosureMesh=(geometry,plate)=>glassMesh(geometry,tesseractLook?terrainPaint(plate):enclosureColor);
  // A long approach can be split across dozens of contact patches. Keep one
  // clear sheet per plate, using local coordinates for the same shared edges.
  const covers=new Map();
  function addCover(plate,cx,cz,floor,top,tint){
    let sheet=covers.get(plate.id);
    if(!sheet){
      sheet={x:cx,y:-floor,z:cz,tint,points:[],indices:[],grade:Boolean(plate.gradeX||plate.gradeZ)};
      covers.set(plate.id,sheet);
    }
    const start=sheet.points.length/3;
    for(const [x,y,z] of top)sheet.points.push(cx-sheet.x+x,-floor-sheet.y+y-plate.thickness/2,cz-sheet.z+z);
    sheet.indices.push(start,start+1,start+2,start,start+2,start+3);
  }
  function slabGeometry(plate,x0,x1,z0,z1,cx,cz,floor,cut,building,walk){
    const solid={points:[],colors:[],indices:[]},panes={points:[],colors:[],indices:[]};
    const {points,colors,indices}=solid;
    const corners=[[x0,z0],[x0,z1],[x1,z1],[x1,z0]].map(([x,z])=>
      [x-cx,floor-plateFloorAt(plate,x,z)+plate.thickness/2,z-cz]);
    const layer=depth=>corners.map(([x,y,z])=>[x,y-depth,z]);
    const cap=layer(building?Math.min(.85*unit,plate.thickness*.15):Math.min(.25*unit,plate.thickness*.08));
    const lower=layer(building?plate.thickness-Math.min(1.5*unit,plate.thickness*.19):plate.thickness*.55);
    const base=layer(plate.thickness);
    const swatch=new T.Color(tesseractLook && isEnclosure(plate)?0xffffff:terrainPaint(plate));
    const ward=wardFinish(plate);
    const trim=ward?new T.Color(dominantSwatch(ward.trim)):swatch;
    const glazing=ward?new T.Color(dominantSwatch(ward.glass)):swatch;
    const shop=ward && !building && /-market-(front-|middle-|high-|upper-)?roof$/.test(plate.id);
    function quad(a,b,c,d,shade,target=solid,paint=swatch) {
      const start=target.points.length/3;
      target.points.push(...a,...b,...c,...d);
      for(let i=0;i<4;i++)target.colors.push(paint.r*shade,paint.g*shade,paint.b*shade);
      target.indices.push(start,start+1,start+2,start,start+2,start+3);
    }
    function facet(a,b,c,shade){
      const start=points.length/3;
      points.push(...a,...b,...c);
      for(let k=0;k<3;k++)colors.push(swatch.r*shade,swatch.g*shade,swatch.b*shade);
      indices.push(start,start+1,start+2);
    }
    if(walk){
      addCover(plate,cx,cz,floor,corners,terrainPaint(plate));
      insetCap(corners,plate.thickness,facet);
    }else if(building){
      quad(...corners,1);
    }else if(tesseractLook && cut){
      // Carry the original diagonal's two colors through a long strip,
      // including the sample where the diagonal crosses the new tile edge.
      const [a,b,c,d]=corners;
      const lerp=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t);
      if(cut.alongX){
        const p=lerp(a,b,cut.from),q=lerp(d,c,cut.to);
        quad(p,b,c,q,1);quad(a,p,q,d,.94);
      }else{
        const p=lerp(a,d,cut.from),q=lerp(b,c,cut.to);
        quad(a,b,q,p,1);quad(p,q,c,d,.94);
      }
    }else if(tesseractLook){
      // Two planes of slightly different value expose the diagonal fracture
      // in a cliff without moving its walkable surface or adding a draw call.
      const start=points.length/3;
      for(const [a,b,c,tone] of [[0,1,2,1],[0,2,3,.94]]){
        points.push(...corners[a],...corners[b],...corners[c]);
        for(let j=0;j<3;j++)colors.push(swatch.r*tone,swatch.g*tone,swatch.b*tone);
      }
      indices.push(start,start+1,start+2,start+3,start+4,start+5);
    }else quad(...corners,1);
    quad(base[3],base[2],base[1],base[0],.53);
    // Paint exposed faces only. A split slab shares its original corners and
    // cannot gain internal walls or an extra corner pier along a tile seam.
    const outside=[x0===plate.minX,z1===plate.maxZ,x1===plate.maxX,z0===plate.minZ];
    for(let i=0;i<4;i++)if(outside[i]){
      const j=(i+1)%4;
      if(walk){quad(corners[i],base[i],base[j],corners[j],.78);continue;}
      const width=Math.hypot(cap[j][0]-cap[i][0],cap[j][2]-cap[i][2]);
      const across=i%2?z1-z0:x1-x0;
      const along=(row,t)=>row[i].map((value,k)=>value+(row[j][k]-value)*t);
      const recess=(v,depth)=>[v[0]+[1,0,-1,0][i]*depth,v[1],v[2]+[0,-1,0,1][i]*depth];
      if(tesseractLook && outcrops.has(plate.region) && width>=2*unit && across>=unit){
        // Carve a fracture into each exposed wall. All four corners and
        // the rim remain welded, including at a streamed slab boundary.
        const depth=Math.min(.08*plate.thickness,.12*across,.09*width,unit*.8);
        const turn=(Math.abs(Math.floor((cx+cz)/unit))+i)%3;
        if(plate.region==='mountain-rim'){
          // The far translucent enclosure keeps six triangles per wall.
          // A recessed crease replaces the two flat bands below the cap.
          const fold=recess(along(lower,.36+.12*turn),depth);
          quad(corners[i],cap[i],cap[j],corners[j],.92);
          facet(cap[i],base[i],fold,.73);facet(base[i],base[j],fold,.54);
          facet(base[j],cap[j],fold,.66);facet(cap[j],cap[i],fold,.84);
          continue;
        }
        const a=recess(along(cap,.36+.12*turn),depth*.45);
        const b=recess(along(lower,.61-.12*turn),depth);
        const high=along(corners,.36+.12*turn),low=along(base,.61-.12*turn);
        quad(corners[i],cap[i],a,high,.94);quad(high,a,cap[j],corners[j],.84);
        quad(cap[i],lower[i],b,a,.78);quad(a,b,lower[j],cap[j],.67);
        quad(lower[i],base[i],low,b,.53);quad(b,low,base[j],lower[j],.64);
        continue;
      }
      quad(corners[i],cap[i],cap[j],corners[j],building?.96:.93,solid,trim);
      if(building){
        const pier=Math.min(.15,unit/width);
        const start=outside[(i+3)%4]?pier:0,end=outside[j]?1-pier:1;
        const topLeft=along(cap,start),bottomLeft=along(lower,start);
        const topRight=along(cap,end),bottomRight=along(lower,end);
        if(start>0)quad(cap[i],lower[i],bottomLeft,topLeft,.83);
        if(tesseractLook){
          // Splay the returns around actual openings. The receding pane
          // changes opacity with distance. Its lintel and sill stay solid.
          const height=topLeft[1]-bottomLeft[1],span=width*(end-start);
          const cols=1+2*Math.min(2,Math.floor(span/(10*unit)));
          const rows=Math.min(9,Math.ceil(height/(16*unit)));
          const depth=Math.min(.1*span/cols,.08*height/rows,.16*across,.46*unit);
          function at(u,v){
            const point=along(cap,start+u*(end-start));
            point[1]-=v*height;
            return point;
          }
          const dx=depth/span*.5,dy=depth/height*.62;
          for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
            const l=col/cols,r=(col+1)/cols,t=row/rows,b=(row+1)/rows;
            const a=at(l,t),h=at(l,b),k=at(r,b),m=at(r,t);
            const A=recess(at(l+dx,t+dy),depth),H=recess(at(l+dx,b-dy),depth);
            const K=recess(at(r-dx,b-dy),depth),M=recess(at(r-dx,t+dy),depth);
            quad(a,h,H,A,.79);quad(M,K,k,m,.61);
            quad(a,A,M,m,.56);quad(h,k,K,H,.95,solid,trim);
            quad(A,H,K,M,ward?(i%2?.70:.64):(i%2?.60:.53),panes,glazing);
          }
        }else quad(topLeft,bottomLeft,bottomRight,topRight,i%2?.60:.53,solid,glazing);
        if(end<1)quad(topRight,bottomRight,lower[j],cap[j],.83);
      }else if(shop){
        // Recess each shop sign into the market fascia. End returns and the
        // lower lip catch the light around the same unbroken walkable roof.
        const dx=[1,0,-1,0][i],dz=[0,-1,0,1][i],depth=Math.min(plate.thickness*.11,unit*.40);
        const inset=(a,b,t)=>[a[0]+(b[0]-a[0])*t+dx*depth,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t+dz*depth];
        const a=inset(cap[i],cap[j],.055),b=inset(cap[i],cap[j],.945);
        const c=inset(lower[i],lower[j],.945),d=inset(lower[i],lower[j],.055);
        quad(cap[i],a,b,cap[j],.64);quad(lower[i],lower[j],c,d,.77,solid,trim);
        quad(cap[i],lower[i],d,a,.93);quad(b,c,lower[j],cap[j],.83);
        quad(a,d,c,b,.57,solid,glazing);
      }else quad(cap[i],lower[i],lower[j],cap[j],.78);
      quad(lower[i],base[i],base[j],lower[j],building?.74:.65);
    }
    function indexed(faces){
      const geometry=own(new T.BufferGeometry());
      geometry.setAttribute('position',new T.Float32BufferAttribute(faces.points,3));
      geometry.setAttribute('color',new T.Float32BufferAttribute(faces.colors,3));
      geometry.setIndex(faces.indices);geometry.computeVertexNormals();
      return geometry;
    }
    return {stone:indexed(solid),glazing:panes.indices.length?indexed(panes):null};
  }
  function paintTerrain(plate,x0,x1,z0,z1,cut){
    const w=x1-x0,d=z1-z0,cx=(x0+x1)/2,cz=(z0+z1)/2,floor=plateFloorAt(plate,cx,cz);
    const cliff=plate.thickness>=unit;
    const building=buildingBodies.has(plate.id);
    const paint=terrainPaint(plate);
    const enclosure=isEnclosure(plate);
    // Stock paths only. Keep architect-painted blocks, walls, rooms and
    // enclosures on the original material and retain every collision height.
    const walk=originalCourtyard && !space.paving && !plate.workshop && !cliff && paint!==plate.color &&
      (['concourse','arcade','museum-dock','creator-walk'].includes(plate.region) ||
       plate.region==='starting-district' && ['west-cabinet-gallery','east-street-turn','newsroom-walk','axiom-hall-walk'].includes(plate.id));
    let material=cliff || walk?rock:regionMaterials.get(paint);
    if(!enclosure && !material){
      material=own(new T.MeshStandardMaterial({color:paint,roughness:.91,flatShading:true}));
      regionMaterials.set(paint,material);
    }
    let geometry=tile;
    if(cliff || walk){
      const {stone,glazing}=slabGeometry(plate,x0,x1,z0,z1,cx,cz,floor,cut,building,walk);
      geometry=stone;
      if(glazing){
        // Only the windows change opacity. The same roof, sill, corner
        // piers and footing continue to supply depth around each opening.
        facadeGlass??=distanceGlass(rock,.55,own);
        const pane=new T.Mesh(glazing,facadeGlass[0]);
        pane.glassLod=facadeGlass;pane.position.set(cx,-floor-plate.thickness/2,cz);
        pane.userData.plateId=plate.id;stage.add(pane);
      }
    }else if(plate.gradeX||plate.gradeZ){
      geometry=own(new T.BoxGeometry(w,plate.thickness,d));
      const pos=geometry.getAttribute('position');
      for(let i=0;i<pos.count;i++){
        pos.setY(i,pos.getY(i)+floor-plateFloorAt(plate,cx+pos.getX(i),cz+pos.getZ(i)));
      }
      geometry.computeVertexNormals();
    }
    const mesh=enclosure?enclosureMesh(geometry,plate):new T.Mesh(geometry,material);
    if(geometry===tile)mesh.scale.set(w,plate.thickness,d);
    mesh.position.set(cx,-floor-plate.thickness/2,cz);
    if(plate.gradeX || plate.gradeZ)mesh.userData.terrainGrade=true;
    mesh.userData.surveySurface=true;mesh.userData.plateId=plate.id;mesh.userData.staticGround=true;stage.add(mesh);
    if(building)return;

    // Paired treads indicate the direction and lip on narrow runs. Each
    // chunk batches them into one mesh used by WebGL and the Canvas fallback.
    const alongX=(plate.maxX-plate.minX)>(plate.maxZ-plate.minZ);
    const span=alongX?plate.maxZ-plate.minZ:plate.maxX-plate.minX;
    const exit=basinExitMarks[plate.id];
    if(span>12*unit && !exit)return;
    const marks=[],indices=[];
    const vertex=(x,z,rise)=>marks.push(x-cx,floor-plateFloorAt(plate,x,z)+rise,z-cz);
    if(exit){
      const mx=(plate.minX+plate.maxX)/2,mz=(plate.minZ+plate.maxZ)/2;
      if(x0<=mx && mx<x1 && z0<=mz && mz<z1){
        const outline=[[-.9,-.45],[-.9,.02],[0,.92],[.9,.02],[.9,-.45],[0,.45]];
        for(const rise of originalCourtyard?[3,0]:[.45]){
          for(const [side,along] of outline)vertex(mx+(exit[0]*along+exit[1]*side)*unit,
            mz+(exit[1]*along-exit[0]*side)*unit,rise);
        }
        indices.push(0,1,2,0,2,5,5,2,3,5,3,4);
        if(originalCourtyard)for(let i=0;i<6;i++){
          const j=(i+1)%6;
          indices.push(i,i+6,j+6,i,j+6,j);
        }
      }
    }
    const quads=(left,right,near,far)=>{
      left=Math.max(left,x0);right=Math.min(right,x1);near=Math.max(near,z0);far=Math.min(far,z1);
      if(right<=left||far<=near)return;
      const i=marks.length/3;
      if(!originalCourtyard){
        vertex(left,near,.45);vertex(left,far,.45);vertex(right,far,.45);vertex(right,near,.45);
        indices.push(i,i+1,i+2,i,i+2,i+3);
        return;
      }
      // A folded tread sits on the real grade. Six shared vertices keep
      // the same position buffer size as the old pair of hovering triangles.
      if(alongX){
        vertex(left,near,0);vertex(left,far,0);vertex(right,far,0);vertex(right,near,0);
        vertex(left,(near+far)/2,1.5);vertex(right,(near+far)/2,1.5);
      }else{
        vertex(left,far,0);vertex(right,far,0);vertex(right,near,0);vertex(left,near,0);
        vertex((left+right)/2,far,1.5);vertex((left+right)/2,near,1.5);
      }
      indices.push(i,i+4,i+5,i,i+5,i+3,i+4,i+1,i+2,i+4,i+2,i+5,i,i+1,i+4,i+3,i+5,i+2);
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
    marksGeometry.setIndex(indices);
    const ink=new T.Mesh(marksGeometry,markings);ink.terrainMarking=true;
    ink.position.set(cx,-floor,cz);ink.userData.staticGround=true;ink.userData.plateId=plate.id;stage.add(ink);
  }
  if(space.terrainPreview)addTerrainPreviews(T,stage,own,space.terrainPreview);
  // The procedural bowl and ribbon use the same integer vertices as the floors
  // under the runner. Two faces per cap suffice at either raster resolution.
  const panels=space.plates.filter(p=>!p.workshop && (p.region==='basin-skin'||p.region==='spiral-boards'));
  const boardPaint=(originalCourtyard?[0x00a4fa,0x00b3ff]:[0x64789c,0x697c9e]).map(color=>own(new T.MeshBasicMaterial({color,side:T.DoubleSide})));
  const ascentPaint=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.84,flatShading:true}));
  for(const [i,p] of panels.entries()){
    const quad=p.corners??[[p.minX,p.minZ],[p.minX,p.maxZ],[p.maxX,p.maxZ],[p.maxX,p.minZ]];
    const cx=(p.minX+p.maxX)/2,cz=(p.minZ+p.maxZ)/2;
    const cap=quad.map(([x,z])=>[x-cx,p.floor-plateFloorAt(p,x,z),z-cz]);
    const points=[...cap,...cap.map(([x,y,z])=>[x,y-p.thickness,z])].flat();
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    const indices=[0,1,2,0,2,3,4,6,5,4,7,6];
    for(let j=0;j<4;j++)if((p.exposed??15)&(1<<j)){
      const k=(j+1)%4;indices.push(j,j+4,k+4,j,k+4,k);
    }
    if(p.basinReturn){
      const flight=p.basinReturn==='flight',colors=[],ink=new T.Color(terrainPaint(p));
      const tread=ink.clone().lerp(new T.Color(0xffedd2),.48),underside=ink.clone().multiplyScalar(.48);
      for(let j=0;j<8;j++){
        const swatch=j>=4?underside:flight?tread:ink;
        colors.push(swatch.r,swatch.g,swatch.b);
      }
      if(flight){
        // Inlay the bright outer edges in the cap, so a distant runner sees
        // the exit road without overlapping faces or extra mesh submissions.
        indices.splice(0,6);
        for(const [a,b] of [[0,1],[3,2]])for(const t of [.07,.93]){
          const at=cap[a].map((v,k)=>v+t*(cap[b][k]-v));
          points.push(...at,...at);
          colors.push(tread.r,tread.g,tread.b,ink.r,ink.g,ink.b);
        }
        indices.push(0,8,12,0,12,3,9,11,15,9,15,13,10,1,2,10,2,14);
        geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      }
      geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    }
    geometry.setIndex(indices);
    if(!p.corners||p.basinReturn)geometry.computeVertexNormals();
    const mesh=p.basinReturn?new T.Mesh(geometry,ascentPaint):
      p.corners?new T.Mesh(geometry,boardPaint[i%2]):enclosureMesh(geometry,p);
    if(p.region==='spiral-boards')mesh.userData.spiralBoard=true;
    mesh.position.set(cx,-p.floor,cz);mesh.userData.surveySurface=true;mesh.userData.plateId=p.id;mesh.userData.staticGround=true;stage.add(mesh);
  }
  addNookTrackDetails(T,stage,own,space.plates.filter(p=>!p.workshop && p.nookTrack));
  for (const plate of patches) {
    const width=plate.maxX-plate.minX,depth=plate.maxZ-plate.minZ;
    if(plate.region){
      const artCols=Math.ceil(width/(32*unit)),artRows=Math.ceil(depth/(32*unit));
      // A thin run can reach across a whole field. Cut only the long axis
      // of these runs, leaving broad terrain and distant stand-ins batched.
      // The authored strip length is independent of the selected display fields.
      const stripLength=13*unit;
      const tileWidth=width/artCols,tileDepth=depth/artRows,alongX=tileWidth>tileDepth;
      const long=Math.max(tileWidth,tileDepth),short=Math.min(tileWidth,tileDepth);
      const parts=long>2*short ? Math.ceil(long/stripLength) : 1;
      const cols=artCols*(alongX?parts:1),rows=artRows*(alongX?1:parts);
      for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
        const part=(alongX?i:j)%parts;
        const cut=parts>1?{alongX,from:part/parts,to:(part+1)/parts}:null;
        paintTerrain(plate,plate.minX+width*i/cols,plate.minX+width*(i+1)/cols,
          plate.minZ+depth*j/rows,plate.minZ+depth*(j+1)/rows,cut);
      }
      continue;
    }
    function mount(mesh,x,z){
      mesh.position.set(x,-plate.floor-plate.thickness/2,z);
      mesh.userData.surveySurface=true;mesh.userData.plateId=plate.id;
      mesh.userData.staticGround=true;
      stage.add(mesh);
    }
    if(courtFinish){
      const cx=(plate.minX+plate.maxX)/2,cz=(plate.minZ+plate.maxZ)/2;
      if(plate.id===courtPlate.id){
        const cover=originalCourtyard?top=>addCover(plate,cx,cz,plate.floor,top,courtGlass[0]):null;
        const {body,panes}=courtPanels(T,own,width,depth,plate.thickness,cover);
        shadeFacets(body);
        mount(new T.Mesh(body,colors[0]),cx,cz);
        for(const [geometry,tint] of panes)mount(glassMesh(geometry,tint),cx,cz);
      }else{
        if(!footing){
          footing=own(tile.clone().deleteAttribute('uv'));
          shadeFacets(footing);
        }
        const mesh=new T.Mesh(footing,colors[0]);
        mesh.scale.set(width,plate.thickness,depth);
        mount(mesh,cx,cz);
      }
      continue;
    }
    const nx=Math.ceil(width/145),nz=Math.ceil(depth/125);
    const w=width/nx,d=depth/nz;
    for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){
      const check=(plate.id===courtPlate.id?0:2)+(i+j)%2;
      const mesh=new T.Mesh(checker,colors[check]);
      mesh.scale.set(w,plate.thickness,d);
      mount(mesh,plate.minX+(i+.5)*w,plate.minZ+(j+.5)*d);
    }
  }
  const filters=new Map();
  for(const [id,{x,y,z,tint,points,indices,grade}] of covers){
    const geometry=own(new T.BufferGeometry());
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    if(!filters.has(tint))filters.set(tint,own(new T.MeshBasicMaterial({
      color:tint,transparent:true,opacity:.44,depthWrite:false
    })));
    const cover=new T.Mesh(geometry,filters.get(tint));
    cover.position.set(x,y,z);
    Object.assign(cover.userData,{plateId:id,staticGround:true,surveySurface:true,terrainGrade:grade,walkGlass:true});
    stage.add(cover);
  }
}

function makeLabel(T,own,place,fontSize=30) {
  const canvas=document.createElement('canvas');
  canvas.width=384; canvas.height=64;
  // Both panorama backends read these pixels to identify the baked label.
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.font='600 '+fontSize+'px monospace';
  const text=place.name.toUpperCase(), ink=Math.min(384,Math.ceil(locusText.width(ctx,text))+18);
  ctx.fillStyle=tesseractLook?'#0b1033e8':'#0a1a1de0'; ctx.fillRect((384-ink)/2,8,ink,46);
  ctx.fillStyle=landmarkInk(place); ctx.textAlign='center'; ctx.textBaseline='middle';
  locusText.fill(ctx,text,192,32,376);
  const texture=own(new T.CanvasTexture(canvas));
  texture.magFilter=T.NearestFilter;
  const label=new T.Sprite(own(new T.SpriteMaterial({map:texture,transparent:true,alphaTest:.03,depthWrite:false})));
  label.position.y=place.type==='city'?6.45:place.type==='spiral'?.6:3.35;
  label.scale.set(4.8,.8,1);
  label.userData.hitUv=[(384-ink)/768,(384+ink)/768,10/64,56/64];
  return label;
}

export function buildLandmark(T,place,own) {
  const group=new T.Group();
  group.userData.landmarkId=place.id;
  if(place.exampleId)group.userData.cityExample=place.exampleId;
  if(place.exampleId)group.userData.cityVisits=place.exampleVisits?.length
    ?place.exampleVisits.map(visit=>visit.id):[place.exampleDestination].filter(Boolean);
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
    case 'district':
      ring(0,.025,0,1.4,1.4,12);
      for(const x of [-1.2,1.2])path([[x,0,0],[x,2.5,0],[x*.75,2.9,0]]);
      break;
    case 'city':
      ring(0,.025,0,4,3.3,8);
      if(!place.exampleId)for(const t of cityTowers) solid(t.x,0,t.z,t.r,t.h,t.sides,t.rotation,t.taper);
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
  const ink=landmarkInk(place),panes=geometry(faces);
  const building=place.type==='house' || (place.type==='city' && !place.exampleId);
  const opacity=tesseractLook?(building?.62:.34):.14;
  const faceParameters={color:ink,transparent:true,opacity,depthWrite:false,side:T.DoubleSide};
  if(tesseractLook)panes.computeVertexNormals();
  const faceMaterial=tesseractLook
    ?new T.MeshLambertMaterial(faceParameters):new T.MeshBasicMaterial(faceParameters);
  group.add(new T.Mesh(panes,own(faceMaterial)));
  const lineMaterial=own(new T.LineBasicMaterial({color:ink,transparent:true,opacity:.86,depthWrite:false}));
  group.add(new T.LineSegments(geometry(edges),lineMaterial));
  if(place.type==='city' && place.exampleId)for(const part of group.children)part.userData.unloadedCityDisplay=true;
  group.add(makeLabel(T,own,place));
  return group;
}

export function buildHollowCutDetails(T,stage,own,cuts) {
  if(cuts.length){
    const markShape=own(new T.BoxGeometry(6,24,6));
    const markPaint=own(new T.MeshBasicMaterial({color:courseColors.roomMark}));
    const palette=new Map();
    const paint=color=>{
      if(!palette.has(color))palette.set(color,own(new T.MeshBasicMaterial({color})));
      return palette.get(color);
    };
    for(const p of cuts){
      const from=stage.children.length;
      addHollowFixtures(T,stage,own,p.fixtures,p.floor,paint);
      for(const {label,point:[x,z]} of p.markers){
        const mark=new T.Mesh(markShape,markPaint);
        mark.name=label;mark.position.set(x,-p.floor+12,z);stage.add(mark);
      }
      if(p.entranceName){
        const sign=makeLabel(T,own,{name:p.entranceName,color:swatchCss(arcadeColors.wire)});
        sign.scale.multiplyScalar(unit);
        sign.position.set((p.minX+p.maxX)/2,-p.floor+44,p.maxZ);
        if(p.dockId)sign.userData.landmarkId=p.dockId;
        stage.add(sign);
      }
      for(let i=from;i<stage.children.length;i++)stage.children[i].userData.plateId=p.id;
    }
  }
}

function addCourtDashes(T,stage,own,map,markerPaint){
  const route=raisedMarkers(T);
  route.bar(courtyardFinish(arcadeColors.orange).accent,0,0,.09*unit,.35*unit,.045*unit);
  const dash=own(route.build());
  for(let i=0;i<9;i++) {
    const p=worldToPlate(-.045,.045,.62+i*1.06);
    // Route markings end at the edge of the supporting slab.
    if (!plateAt(map,p.x,p.z-.18*unit) || !plateAt(map,p.x,p.z+.18*unit)) continue;
    const mesh=new T.Mesh(dash,markerPaint);
    mesh.position.set(p.x,-p.y-.045*unit,p.z);
    mesh.rotation.y=.26;
    mesh.userData.staticGround=true;
    stage.add(mesh);
  }
}

// Private rooms can inherit the registered map through a shallow copy.
// Only the free World and its in-place trial use the replacement exterior.
export function isWorldFoundation(map){
  return map.worldFoundation===true && !!map.sharedJungle && !map.waitRoom && !map.cabinetExhibit;
}

// A device edit can replace the records or update their coordinates in
// place without replacing the course. Keep value copies for both renderers.
export function foundationCabinets(devices){
  const slots=devices.map(({id,x,y,z,yaw,normalX,normalZ,kind,form,color,title,name,slot,lodMetres})=>
    ({id,x,y,z,yaw,normalX,normalZ,kind,form,color,title,name,slot,lodMetres}));
  function changed(current){
    if(slots.length!==current.length)return true;
    for(let i=0;i<slots.length;i++){
      const a=slots[i],b=current[i];
      if(a.id!==b.id || a.x!==b.x || a.y!==b.y || a.z!==b.z || a.yaw!==b.yaw ||
         a.normalX!==b.normalX || a.normalZ!==b.normalZ || a.slot!==b.slot || a.lodMetres!==b.lodMetres ||
         a.kind!==b.kind || a.form!==b.form || a.color!==b.color || a.title!==b.title || a.name!==b.name)return true;
    }
    return false;
  }
  return {slots,changed};
}

// Only local receipt updates retain this identity. A copied or restored
// exterior, including a broadcast into a second view, needs a fresh stage.
const foundationSeries=new WeakMap();
export function setFoundationCitySeries(space,series){foundationSeries.set(space,series);}

export function buildWorldLandmarks(T,stage,own,layout,retainedPatches,foundationSpace) {
  const series=tesseractLook && foundationSeries.get(foundationSpace);
  if(series)retainedPatches=[...platePatches(pavingPlates(foundationSpace))];
  const map={space:foundationSpace ?? layout?.space ?? worldSpace};
  const firstSurface=stage.children.length;
  buildPaving(T,stage,own,retainedPatches?{...map.space,terrainPreview:null}:map.space,retainedPatches);
  buildHollowCutDetails(T,stage,own,map.space.plates.filter(p=>p.supercutId && !p.workshop));
  const cityBySlab=new Map(map.space.plates.filter(p=>p.museumId||p.dockId||p.supercutId).map(p=>[p.id,p.dockId??p.museumId??p.supercutId]));
  for(const surface of stage.children.slice(firstSurface)){
    const city=cityBySlab.get(surface.userData.plateId);
    if(city)surface.userData.citySource=city;
  }
  const places=layout?.places ?? (foundationSpace?[]:WORLD_PLACES);
  for(const place of places){
    if(place.id==='creator-start' || place.museumCut || place.districtFloor || place.id===NEWSROOM_TABLE.id)continue;
    stage.add(buildLandmark(T,place,own));
  }
  // Keep the actual route legible from the starting floor and each branch.
  const markerPaint=foundationSpace?null:own(new T.MeshBasicMaterial({vertexColors:true,transparent:tesseractLook,
    opacity:tesseractLook?enclosureOpacity:1,depthWrite:!tesseractLook}));
  if(!foundationSpace && map.space.plates.some(p=>p.id==='newsroom-floor')){
    // The floor arrow holds a world heading even when its label turns to
    // face a player approaching from another aisle.
    const signs=raisedMarkers(T);
    signs.arrow(tesseractLook?arcadeColors.cyan:0x9fe8ef);
    const arrow=own(signs.build());
    for(const sign of districtSigns){
      const label=makeLabel(T,own,{name:sign.name,color:'#9fe8ef'},sign.toward?54:30);
      label.position.set(sign.x,-court.floor+(sign.height??42),sign.z);
      label.scale.multiplyScalar(unit);
      label.userData.plateId=sign.plateId;
      stage.add(label);
      if(sign.toward){
        const mark=new T.Mesh(arrow,markerPaint);
        mark.rotation.y=Math.atan2(sign.toward.x-sign.x,sign.toward.z-sign.z);
        mark.position.set(sign.x,-court.floor,sign.z);
        mark.userData.staticGround=true;mark.userData.plateId=sign.plateId;
        stage.add(mark);
      }
    }
  }
  // The ordinary restaurant list always prepends the fixed court counter.
  const sections=restaurantSections(places);
  buildRestaurantSections(T,stage,own,foundationSpace?sections.filter(p=>p.placeId!=='backup-strats'):sections);
  if(!foundationSpace)addCourtDashes(T,stage,own,map,markerPaint);
  // A reader arriving at a city changes its support footprint. Register the
  // movable roots before the first visit, while every other root stays cached.
  const growable=series || (tesseractLook && retainedPatches && map.space.courtyardResidency?.citySeries);
  const cities=new Set(growable?places.filter(p=>p.exampleId).map(p=>p.id):[]);
  const moving=[];
  if(layout?.drifts?.size || cities.size){
    const owners=new Map(places.filter(p=>cities.has(p.id)).map(p=>[p.id,p]));
    for(const {place,movingSlabs} of layout.drifts?.values()??[]){
      owners.set(place.id,place);
      for(const part of movingSlabs??[])owners.set(part.id,place);
    }
    for(const object of stage.children){
      const id=object.userData.plateId??object.userData.landmarkId?.replace(/^restaurant-/,'');
      const place=owners.get(id);
      if(place){
        if(!series || layout?.drifts?.has(place.id))object.userData.driftingCity=true;
        moving.push({object,place,dx:object.position.x-place.x,dz:object.position.z-place.z});
      }
    }
  }
  if(!moving.length)return null;
  function update(){
    for(const {object,place,dx,dz} of moving){
      object.position.x=place.x+dx;object.position.z=place.z+dz;
    }
  }
  if(cities.size && moving.every(m=>cities.has(m.place.id))){
    // Only the single, untiled foundation can change scale in place. A
    // different arrangement of cut surfaces still requires a fresh stage.
    let fixed=retainedPatches;
    update.rebind=(next,patches)=>{
      if(!next?.places || next.places.length!==places.length || patches.length!==fixed.length)return false;
      const byId=new Map(),slabs=new Map();
      for(const [i,place] of next.places.entries()){
        const old=places[i];
        if(place.id!==old.id || place.exampleId!==old.exampleId || place.y!==old.y ||
            place.name!==old.name || place.color!==old.color || place.type!==old.type)return false;
        if(cities.has(place.id))byId.set(place.id,place);
        else if(place.x!==old.x || place.z!==old.z || place.driftTarget)return false;
      }
      for(const [i,p] of patches.entries()){
        const old=fixed[i];
        if(old.id!==p.id || old.floor!==p.floor || old.thickness!==p.thickness)return false;
        if(cities.has(p.id)){
          if(p.region || slabs.has(p.id) || !p.drifting)return false;
          slabs.set(p.id,p);
        }else if(old.minX!==p.minX || old.maxX!==p.maxX || old.minZ!==p.minZ || old.maxZ!==p.maxZ)return false;
      }
      if(slabs.size!==cities.size)return false;
      for(const m of moving){
        const id=m.place.id,slab=slabs.get(id);
        m.place=byId.get(id);
        if(m.object.userData.plateId===id){
          m.dx=(slab.minX+slab.maxX)/2-m.place.x;
          m.dz=(slab.minZ+slab.maxZ)/2-m.place.z;
          m.object.scale.set(slab.maxX-slab.minX,slab.thickness,slab.maxZ-slab.minZ);
        }
      }
      fixed=patches;update();
      return true;
    };
    if(series){
      // Match the center-field stepping origin of a newly indexed stage.
      for(const {object} of moving)object.userData.cityOrigin=new T.Vector3();
      let mounted=foundationSpace.plates;
      update.rebindFoundation=(next,space)=>{
        if(next?.space!==space || foundationSeries.get(space)!==series || mounted===space.plates ||
           !update.rebind(next,[...platePatches(pavingPlates(space))]))return false;
        mounted=space.plates;
        for(const {object} of moving){
          object.userData.driftingCity=true;
          object.getWorldPosition(object.userData.cityOrigin);
        }
        return true;
      };
    }
  }
  return update;
}
