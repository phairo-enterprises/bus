import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

// node terrain-handoff.mjs path/to/release [vanilla|tesseract] [path/to/baseline]
const game=pathToFileURL(path.resolve(process.argv[2])+'/');
const look=process.argv[3]??'tesseract';
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>key==='backup-strats.arcade-look'?look:null}});
const T=createRequire(game)('./vendor/three-r128.min.js');
const load=name=>import(new URL('plate/'+name+'.js',game));
const {TERRAIN_CHUNKS:chunks,TERRAIN_CELLS:cells,TERRAIN_CELL_SIZE:cellSize,TERRAIN_OVERVIEW:catalog}=await load('courtyard-catalog');
const {createCourtyardStream}=await load('courtyard-stream');
const {buildPaving}=await load('world-landmarks');
const {plateFloorAt}=await load('tectonic-plates');
const {groupCoursePreview}=await load('creator-district');
const {titleBuild}=await import(new URL('map-stream-version.js',game));
const tiles=new Map(),full=new Map();
for(const [owner,ref] of Object.entries(chunks)){
  const bytes=await readFile(new URL(ref.url.slice(1),game));
  assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),ref.integrity);
  const rows=JSON.parse(bytes);tiles.set(owner,rows);
  for(const [,plate] of rows)full.set(plate.id,plate);
}
const previewList=groupCoursePreview(catalog);
const oldById=new Map();
if(process.argv[4]){
  const oldUrl=pathToFileURL(path.resolve(process.argv[4])+'/');
  const {TERRAIN_OVERVIEW:o}=await import(new URL('plate/courtyard-catalog.js',oldUrl));
  for(const p of groupCoursePreview(o))oldById.set(p.id,p);
}
const direct=previewList.filter(p=>!p.region.startsWith('course-'));
const ramps=direct.filter(p=>{const f=full.get(p.id);return f.gradeX||f.gradeZ;});
const apron=960,base={signature:'review',places:[],space:{plates:[]}};
const owners=(x,z)=>{
  const ids=new Set();
  for(let i=Math.floor((x-apron)/cellSize);i<=Math.floor((x+apron)/cellSize);i++){
    for(let j=Math.floor((z-apron)/cellSize);j<=Math.floor((z+apron)/cellSize);j++){
      for(const id of cells[i+','+j]??[])ids.add(id);
    }
  }
  return ids;
};
function crossing(p){
  const cx=Math.round((p.minX+p.maxX)/2),cz=Math.round((p.minZ+p.maxZ)/2);
  assert(owners(cx,cz).has(p.owner));
  for(let d=128;d<cellSize*25;d+=128){
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      if(owners(cx+dx*d,cz+dz*d).has(p.owner))continue;
      let lo=d-128,hi=d;
      while(hi-lo>1){
        const middle=(lo+hi)>>1;
        if(owners(cx+dx*middle,cz+dz*middle).has(p.owner))lo=middle;else hi=middle;
      }
      return {far:[cx+dx*hi,cz+dz*hi],near:[cx+dx*lo,cz+dz*lo]};
    }
  }
  throw Error('No tile edge for '+p.id);
}
async function arrive(s,where){
  for(let tries=0;tries<6;tries++){
    if(s.around(...where,apron))return;
    await new Promise(resolve=>setImmediate(resolve));
  }
  throw Error('Tile did not settle');
}
function meshData(space,plate,preview){
  const stage=new T.Group(),resources=new Set(),own=o=>{resources.add(o);return o;};
  buildPaving(T,stage,own,space);stage.updateMatrixWorld(true);
  const points=[],caps=[],corners=[],materials=new Set(),faces=new Set(),bounds=new T.Box3();
  let marks=0,capVertices=0;
  const top=(x,z)=>-plateFloorAt(plate,x,z);
  for(const m of stage.children){
    if(!m.geometry.index){marks++;continue;}
    const pos=m.geometry.attributes.position,idx=m.geometry.index.array;
    const vertices=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(m.matrixWorld));
    points.push(...vertices);for(const v of vertices)bounds.expandByPoint(v);
    materials.add(m.material.type+'/'+m.material.transparent+'/'+m.material.opacity+'/'+m.material.depthWrite);
    faces.add(m.material.side);
    for(let i=0;i<idx.length;i+=3){
      const tri=[vertices[idx[i]],vertices[idx[i+1]],vertices[idx[i+2]]];
      if(tri.every(v=>Math.abs(v.y-top(v.x,v.z))<.001)){
        caps.push(tri);capVertices+=3;
      }
    }
  }
  for(const x of [plate.minX,plate.maxX])for(const z of [plate.minZ,plate.maxZ]){
    const matched=points.filter(v=>Math.abs(v.x-x)<.001&&Math.abs(v.z-z)<.001);
    assert(matched.length,plate.id+' missing surface corner');
    corners.push(Math.max(...matched.map(v=>v.y)));
    assert(Math.abs(corners.at(-1)-top(x,z))<.001,plate.id+' top does not meet authored corner');
  }
  // Compare three interior samples against the actually indexed triangle cap.
  function sample(x,z){
    const ray=new T.Ray(new T.Vector3(x,bounds.max.y+20,z),new T.Vector3(0,-1,0)),hit=new T.Vector3();
    for(const tri of caps)if(ray.intersectTriangle(...tri,false,hit))return hit.y;
    throw Error('No cap hit for '+plate.id);
  }
  const interiors=[[.181,.731],[.527,.459],[.887,.131]].map(([u,v])=>{
    const x=plate.minX+(plate.maxX-plate.minX)*u,z=plate.minZ+(plate.maxZ-plate.minZ)*v;
    const y=sample(x,z);assert(Math.abs(y-top(x,z))<.002);return y;
  });
  if(preview){assert.equal(stage.children.length,1);assert.equal(stage.children[0].geometry.index.count,36);}
  for(const r of resources)r.dispose();
  return {corners,interiors,materials:[...materials].join(','),faceSides:[...faces].join(','),marks,capVertices};
}

let installs=0,pendingRetained=0,cornerError=0,interiorError=0,residentMarks=0;
const materialHandoffs={},crossedOwners=new Set(),examples={};
for(const p of ramps){
  const edges=crossing(p);crossedOwners.add(p.owner);
  const stream=createCourtyardStream(()=>installs++,async id=>tiles.get(id));
  await arrive(stream,edges.far);
  const far=stream.layout(base).space,representative=far.terrainPreview.find(v=>v.id===p.id);
  assert(representative && !far.residentSupport.has(p.id));
  assert.equal(stream.around(...edges.near,apron),false);
  const waiting=stream.layout(base).space;
  assert(waiting.terrainPreview.some(v=>v.id===p.id) && !waiting.residentSupport.has(p.id));
  pendingRetained++;
  await arrive(stream,edges.near);
  const near=stream.layout(base).space,authored=near.residentSupport.get(p.id);
  assert.deepEqual(authored,full.get(p.id));
  assert(!near.terrainPreview.some(v=>v.id===p.id));
  const a=meshData({plates:[],terrainPreview:[representative]},authored,true);
  const b=meshData({plates:[authored]},authored,false);
  for(let i=0;i<4;i++)cornerError=Math.max(cornerError,Math.abs(a.corners[i]-b.corners[i]));
  for(let i=0;i<3;i++)interiorError=Math.max(interiorError,Math.abs(a.interiors[i]-b.interiors[i]));
  assert.equal(a.faceSides,b.faceSides);
  const material=a.materials+' -> '+b.materials;
  materialHandoffs[material]=(materialHandoffs[material]??0)+1;if(b.marks)residentMarks++;
  await arrive(stream,edges.far);
  const reverse=stream.layout(base).space;
  assert.deepEqual(reverse.terrainPreview.find(v=>v.id===p.id),representative);
  assert(!reverse.residentSupport.has(p.id));
  if(['quarry-descent','headland-cliff-road','creator-ridge-ascent'].includes(p.id)){
    examples[p.id]={apronCoordinates:edges,owner:p.owner,topCorners:b.corners,material,addedMarkingMeshes:b.marks};
  }
}

// Find every positive-length shared boundary aligned in authored XYZ space.
// Point contacts and many-to-one distant course groups are excluded.
const joints={gradedPeers:0,flatPeers:0,acrossDifferentOwners:0,flatPeerOffsets:0,maxErrorGradedPair:0,maxErrorFlatPair:0};
const jointChange={improved:0,same:0,worse:0,worstNewGapUnits:0,beforeMaximumGapUnits:0};
const seen=new Set(),jointExamples=[];
function endpoints(a,b){
  for(const [low,high,lowOther,highOther,axis] of [
    ['minX','maxX','minZ','maxZ','x'],['minZ','maxZ','minX','maxX','z']
  ]){
    const f=a[high]===b[low]?a[high]:b[high]===a[low]?b[high]:undefined;
    const lo=Math.max(a[lowOther],b[lowOther]),hi=Math.min(a[highOther],b[highOther]);
    if(f!==undefined && lo<hi)return axis==='x'?[[f,lo],[f,hi]]:[[lo,f],[hi,f]];
  }
}
function proxyTop(p,x,z){
  const fraction=(a,lo,hi)=>(a-lo)/(hi-lo)-.5;
  return -p.previewFloor-(p.previewGradeX??0)*fraction(x,p.minX,p.maxX)-(p.previewGradeZ??0)*fraction(z,p.minZ,p.maxZ);
}
for(const a of ramps)for(const b of direct){
  if(a.id===b.id)continue;
  const ends=endpoints(a,b);if(!ends)continue;
  const key=[a.id,b.id].sort().join('/');if(seen.has(key))continue;seen.add(key);
  if(!ends.every(v=>Math.abs(plateFloorAt(full.get(a.id),...v)-plateFloorAt(full.get(b.id),...v))<.0001))continue;
  const gap=Math.max(...ends.map(v=>Math.abs(proxyTop(a,...v)-proxyTop(b,...v))));
  if(oldById.size){
    const oldA=oldById.get(a.id),oldB=oldById.get(b.id);
    const oldGap=Math.max(...ends.map(v=>Math.abs(proxyTop(oldA,...v)-proxyTop(oldB,...v))));
    jointChange.beforeMaximumGapUnits=Math.max(jointChange.beforeMaximumGapUnits,oldGap);
    if(gap>oldGap+.0001){jointChange.worse++;jointChange.worstNewGapUnits=Math.max(jointChange.worstNewGapUnits,gap);}
    else if(gap<oldGap-.0001)jointChange.improved++;
    else jointChange.same++;
  }
  if(a.owner!==b.owner)joints.acrossDifferentOwners++;
  if(b.previewGradeX||b.previewGradeZ){joints.gradedPeers++;joints.maxErrorGradedPair=Math.max(joints.maxErrorGradedPair,gap);}
  else{joints.flatPeers++;joints.maxErrorFlatPair=Math.max(joints.maxErrorFlatPair,gap);if(gap>.0001)joints.flatPeerOffsets++;}
  if(a.region==='west-quarry')jointExamples.push({a:a.id,b:b.id,units:gap});
}
assert.equal(ramps.length,146);assert(cornerError<.001);assert(interiorError<.002);
const routeStart=[600,320],landing=full.get('east-runway-landing');
const routeEnd=[(landing.minX+landing.maxX)/2,(landing.minZ+landing.maxZ)/2];
const distance=Math.hypot(routeEnd[0]-routeStart[0],routeEnd[1]-routeStart[1]);
let layoutChanges=0,requestedChunks=0;
const routeStream=createCourtyardStream(()=>layoutChanges++,async id=>{requestedChunks++;return tiles.get(id);});
const steps=Math.ceil(distance/12);
for(const [a,b] of [[routeStart,routeEnd],[routeEnd,routeStart]]){
  for(let i=0;i<=steps;i++){
    await arrive(routeStream,[a[0]+i/steps*(b[0]-a[0]),a[1]+i/steps*(b[1]-a[1])]);
  }
}
const runwayRoundTrip={metres:2*distance/29,positions:2*(steps+1),layoutChangesIncludingInitial:layoutChanges,requestedChunks};
console.log(JSON.stringify({titleBuild,look,slopes:ramps.length,crossedOwners:crossedOwners.size,
  cornerComparisons:ramps.length*4,interiorComparisons:ramps.length*3,pendingRetained,installs,
  cornerMaxErrorInPlateUnits:cornerError,interiorMaxErrorInPlateUnits:interiorError,
  materialHandoffs,residentRampsGainingMarkings:residentMarks,joints,jointChange:oldById.size?jointChange:undefined,jointExamples,examples,runwayRoundTrip},null,2));
