import {TERRAIN_BOUNDS,TERRAIN_CELL_SIZE,TERRAIN_CELLS,TERRAIN_CHUNKS,TERRAIN_OVERVIEW} from './courtyard-catalog.js';
import {loadMapChunk} from './map-stream.js';
import {groupCoursePreview} from './creator-district.js';
import {canPrefetchBytes} from './play-budget.js';

const previewBatches=groupCoursePreview(TERRAIN_OVERVIEW);
const byId=new Map(TERRAIN_OVERVIEW.map((p,i)=>[p.id,{...p,order:i}]));
const ownerCounts=new Map();
for(const p of TERRAIN_OVERVIEW)ownerCounts.set(p.owner,(ownerCounts.get(p.owner)??0)+1);
// The release catalog bounds the cache (51 chunks, 188 kB of source data).
// Cache successful reads only. A new release loads a fresh catalog.
const templates=new Map(), loading=new Map(), decoded=new Map();
// Reuse the verified release tiles without changing the editor's live request
// or retiring a template still referenced by saved work. Values point into
// the same bounded decoded tile cache.
const savedTemplates=new Map();
export function terrainTemplate(id) {return templates.get(id)??savedTemplates.get(id);}
export async function prepareSavedTerrain(ids){
  const needed=new Map();
  for(const id of new Set(ids)){
    if(!byId.has(id) || savedTemplates.has(id))continue;
    const owner=byId.get(id).owner;
    if(!needed.has(owner))needed.set(owner,new Set());
    needed.get(owner).add(id);
  }
  const tiles=await Promise.all([...needed].map(async ([owner,entries])=>{
    try{return (await readTile(owner)).filter(([,p])=>entries.has(p.id));}
    catch{throw Error('Unavailable courtyard tile '+owner+' for '+[...entries].join(', ')+'.');}
  }));
  for(const rows of tiles)for(const [,p] of rows)savedTemplates.set(p.id,p);
}

async function readTile(id) {
  if(decoded.has(id))return decoded.get(id);
  let request=loading.get(id);
  if(!request){
    request=loadMapChunk(TERRAIN_CHUNKS[id],true).then(rows=>{
      if(!Array.isArray(rows) || rows.length!==ownerCounts.get(id) || rows.some((entry,index)=>{
        const [i,p]=Array.isArray(entry)?entry:[];
        const record=byId.get(p?.id);
        return !record || record.owner!==id || record.order!==i || (index>0 && rows[index-1][0]>=i);
      }))throw Error('Invalid courtyard terrain tile.');
      decoded.set(id,rows);
      return rows;
    }).finally(()=>loading.delete(id));
    loading.set(id,request);
  }
  return request;
}
let templateGeneration=0;
export async function loadTerrainTemplates(ids) {
  const generation=++templateGeneration, wanted=new Set(ids.filter(id=>byId.has(id)));
  const owners=new Set([...wanted].filter(id=>!templates.has(id)).map(id=>byId.get(id).owner));
  const tiles=await Promise.all([...owners].map(readTile));
  if(generation!==templateGeneration)return false;
  for(const id of templates.keys())if(!wanted.has(id))templates.delete(id);
  for(const rows of tiles)for(const [,p] of rows)if(wanted.has(p.id))templates.set(p.id,p);
  return true;
}
export const hasTerrainTemplate=id=>!byId.has(id) || templates.has(id) || savedTemplates.has(id);
export async function readPopulationSupport(site) {
  const tile=await readTile(site.owner);
  return tile.find(([,p])=>p.id===site.id)?.[1];
}

export function createCourtyardStream(changed,read=readTile) {
  const resident=new Map(),pending=new Map(),failed=new Map();
  // The four speculative slots limit new requests in the current area.
  // The catalog bounds completed reads independently of that allowance.
  const prefetched=new Set(),loaded=new Map();
  let courtBounds=null;
  let forecastOrigin=null;
  let signature='',rows=[],preview=previewBatches,wanted=new Set(),installedOwners=new Set(),lastBounds='';
  let siteSignature,siteBase,sites,revision=0;
  function install(){
    if([...wanted].some(id=>!resident.has(id)))return;
    const key=[...wanted].sort().join('/');
    if(key===signature){
      if(courtBounds && lastBounds===courtBounds.key)courtBounds.owners=installedOwners;
      return;
    }
    signature=key;revision++;
    installedOwners=new Set(wanted);
    if(courtBounds && lastBounds===courtBounds.key) courtBounds.owners=installedOwners;
    rows=[...wanted].flatMap(id=>resident.get(id)).sort((a,b)=>a[0]-b[0]).map(([,p])=>p);
    preview=previewBatches.filter(batch=>!wanted.has(batch.owner));
    for(const id of resident.keys())if(!wanted.has(id))resident.delete(id);
    changed();
  }
  function requestTile(id,forecast=false){
    if(pending.has(id) || Date.now()<(failed.get(id)??0))return;
    const request=Promise.resolve().then(()=>read(id)).then(content=>{
      // Retain verified rows across reversals and half-cell boundaries.
      // Only install() changes the visible and collidable set.
      loaded.set(id,content);
      if(wanted.has(id))resident.set(id,content);
      else if(forecast)prefetched.add(id);
      failed.delete(id);
    }).catch(()=>{failed.set(id,Date.now()+1500);}).finally(()=>{
      pending.delete(id);
    });
    pending.set(id,request);
  }
  // A forecast may fill the read cache. Only the admitted
  // movement apron below can install geometry or change collision.
  function warm(point,approaching=false){
    if((!approaching && pending.size) || pending.size+prefetched.size>=4 || !Number.isFinite(point.x) || !Number.isFinite(point.z))return;
    const apron=960;
    if(point.x<TERRAIN_BOUNDS.minX-apron || point.x>TERRAIN_BOUNDS.maxX+apron ||
        point.z<TERRAIN_BOUNDS.minZ-apron || point.z>TERRAIN_BOUNDS.maxZ+apron)return;
    // Crossing a single cell edge can require several owners. Count their
    // combined bytes before fetching, including any earlier idle request.
    let reserved=0;
    for(const id of pending.keys()){
      if(wanted.has(id))return;
      reserved+=TERRAIN_CHUNKS[id].bytes;
    }
    for(let x=Math.floor((point.x-apron)/TERRAIN_CELL_SIZE);x<=Math.floor((point.x+apron)/TERRAIN_CELL_SIZE);x++)
      for(let z=Math.floor((point.z-apron)/TERRAIN_CELL_SIZE);z<=Math.floor((point.z+apron)/TERRAIN_CELL_SIZE);z++)
        for(const id of TERRAIN_CELLS[x+','+z]??[]){
          if(!wanted.has(id) && !loaded.has(id) && !pending.has(id) &&
              Date.now()>=(failed.get(id)??0) && canPrefetchBytes(reserved+TERRAIN_CHUNKS[id].bytes)){
            requestTile(id,true);reserved+=TERRAIN_CHUNKS[id].bytes;
            if(!approaching || pending.size+prefetched.size>=4)return;
          }
        }
  }
  // Busy frames can leave no idle callback for the view predictor. A
  // moving apron needs only the leading cell edge to hint the same reads.
  // Keep the real cell set, collision and previews under around() alone.
  function approach(x,z,dx,dz){
    if(pending.size+prefetched.size>=4 || Math.abs(dx)>960 || Math.abs(dz)>960)return;
    const apron=960;
    const crosses=(at,delta)=>{
      if(!delta)return false;
      const edge=at+Math.sign(delta)*apron;
      return Math.floor(edge/TERRAIN_CELL_SIZE)!==Math.floor((edge+delta)/TERRAIN_CELL_SIZE);
    };
    if(crosses(x,dx) || crosses(z,dz))warm({x:x+dx,z:z+dz},true);
  }
  function around(x,z,radius,recall=null) {
    if(courtBounds && !recall && radius===courtBounds.radius &&
        x>=courtBounds.minX && x<=courtBounds.maxX && z>=courtBounds.minZ && z<=courtBounds.maxZ &&
        lastBounds===courtBounds.key && installedOwners===courtBounds.owners)return true;
    const areas=[[x,z,radius]];
    if(recall)areas.push([recall.x,recall.z,radius]);
    const bounds=areas.map(([cx,cz,r])=>[cx-r,cx+r,cz-r,cz+r].map(n=>Math.floor(n/TERRAIN_CELL_SIZE)));
    const key=bounds.join('/');
    if(key!==lastBounds){
      wanted=new Set();
      for(const [loX,hiX,loZ,hiZ] of bounds)
        for(let ix=loX;ix<=hiX;ix++)for(let iz=loZ;iz<=hiZ;iz++)
          for(const owner of TERRAIN_CELLS[ix+','+iz]??[])wanted.add(owner);
      for(const id of resident.keys())if(!wanted.has(id) && !installedOwners.has(id))resident.delete(id);
      lastBounds=key;
    }
    let ready=true;
    for(const id of wanted){
      if(loaded.has(id)){resident.set(id,loaded.get(id));prefetched.delete(id);}
      if(resident.has(id))continue;
      ready=false;
      requestTile(id);
    }
    if(!forecastOrigin || Math.hypot(x-forecastOrigin.x,z-forecastOrigin.z)>TERRAIN_CELL_SIZE/2){
      prefetched.clear();forecastOrigin={x,z};
    }
    if(ready)install();
    return ready;
  }
  // The entire starting slab and its movement apron use one immutable set
  // of source tiles. Keep decoded records across excursions, never their
  // collision footprint when the actor is in another part of the world.
  async function prepareCourt(plate,radius){
    const x=(plate.minX+plate.maxX)/2,z=(plate.minZ+plate.maxZ)/2;
    const cell=value=>Math.floor(value/TERRAIN_CELL_SIZE);
    const fixed=(a,b)=>cell(a-radius)===cell(b-radius) && cell(a+radius)===cell(b+radius);
    if(!fixed(plate.minX,plate.maxX) || !fixed(plate.minZ,plate.maxZ))return false;
    if(!around(x,z,radius)){
      const key=lastBounds;
      await Promise.all([...wanted].map(id=>pending.get(id)));
      if(lastBounds!==key || !around(x,z,radius))return false;
    }
    courtBounds={...plate,radius,key:lastBounds,owners:installedOwners};
    return true;
  }
  function layout(base,baseRevision=0) {
    const plates=base.space.plates.filter(p=>!byId.has(p.id)), at=base.space.foundationCount??base.places.length+1;
    const physical=[...plates.slice(0,at),...rows,...plates.slice(at)];
    if(!sites || siteSignature!==base.signature || siteBase!==baseRevision) {
      sites=[...plates.slice(0,at),...TERRAIN_OVERVIEW,...plates.slice(at)];
      siteSignature=base.signature;siteBase=baseRevision;
    }
    return {...base,signature:base.signature+';terrain:'+signature,
      space:{...base.space,plates:physical,courtyardResidency:{base:baseRevision,layout:base.signature,revision},terrainPreview:preview,installedTerrainOwners:installedOwners,populationSites:sites,
        residentSupport:new Map(physical.map(p=>[p.id,p]))}};
  }
  return {around,layout,warm,approach,prepareCourt,
    get courtReady(){return Boolean(courtBounds && lastBounds===courtBounds.key && installedOwners===courtBounds.owners);},
    get loading(){return pending.size>0;}};
}
