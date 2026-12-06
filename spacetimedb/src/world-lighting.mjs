import {TERRAIN_OVERVIEW} from '../../plate/courtyard-catalog.js';
import {lightRevision} from '../../plate/light-revision.js';
import {addLightVote,encodeLightVotes,lightInk} from '../../plate/light-votes.js';
import {LIGHT_HUB_PLATES,TUTORIAL_LIGHT_PLATES} from './light-hub-catalog.mjs';
import {roomLightCatalog} from '../../plate/room-light-catalog.js';

const day=24*3600_000,full=0xffffffff;
const fail=error=>({status:400,error});
const validInt=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const catalog=new Map(TERRAIN_OVERVIEW.map(p=>[p.id,p]));
for(const [id,region,x,z,lightRevision] of LIGHT_HUB_PLATES)catalog.set(id,{id,region,x,z,lightRevision});
for(const [shortId,region,x,z,lightRevision] of TUTORIAL_LIGHT_PLATES){
  const id='engine-tutorial/'+shortId;
  catalog.set(id,{id,region,x,z,lightRevision,mapId:'engine-tutorial'});
}
const revisions=new WeakMap();
for(const [room,,,,,lightRevision] of roomLightCatalog){
  const id='hollow-soul/'+room;
  catalog.set(id,{id,lightRevision,mapId:'hollow-soul'});
}
function revision(plate){
  if(plate.lightRevision)return plate.lightRevision;
  let value=revisions.get(plate);
  if(!value){value=lightRevision(plate);revisions.set(plate,value);}
  return value;
}
function tile(plate,row){
  const rev=revision(plate);
  if(row?.revision===rev)return {...row,votes:Uint8Array.from(row.votes)};
  return {id:plate.id,revision:rev,cycle:0,directions:0,votes:new Uint8Array(48),
    samples:0,updated:0n,lease:'',leaseUntil:0n};
}
function due(row,time){return row.directions===full && time-Number(row.updated)>=day;}
function rotate(row){
  row.cycle++;row.directions=0;
  // Retain prior measurements with bounded weight so new checks can change the result.
  for(let i=0;i<row.votes.length;i++)row.votes[i]>>=1;
}
function texture(row,evidence){
  const tile={id:row.id,revision:row.revision,cycle:row.cycle,directions:row.directions,
    samples:row.samples,ink:lightInk(row.votes)};
  if(evidence && row.samples && row.directions!==full)tile.evidence=encodeLightVotes(row.votes);
  return tile;
}
function eligible(p){return p && !p.drifting && !p.dynamic && !p.continuouslyDynamic;}
const locate=p=>({x:p.x??Math.round((p.minX+p.maxX)/2),z:p.z??Math.round((p.minZ+p.maxZ)/2)});

// Each call runs inside one host transaction. A ray direction contributes
// at most once per sector revision and verification cycle, across retries and observers.
export function exchangeLighting(table,packet,time,plates=catalog){
  if(typeof packet!=='string'||packet.length>16000)return fail('Lighting batch is too large.');
  let request;try{request=JSON.parse(packet);}catch{return fail('Invalid lighting batch.');}
  if(!request || !Array.isArray(request.read)||!Array.isArray(request.observations) ||
      request.read.length>24 || request.observations.length>24)return fail('Invalid lighting batch.');
  const ticket=request.ticket;
  if(ticket!==undefined && (typeof ticket!=='string'||!/^[-\w]{8,64}$/.test(ticket)))return fail('Invalid survey ticket.');
  const quest=request.quest;
  if(quest && (!ticket || !Number.isSafeInteger(quest.x)||!Number.isSafeInteger(quest.z)))return fail('Invalid survey origin.');
  const validId=id=>typeof id==='string'&&id.length>0&&id.length<=160;
  for(const id of request.read)if(!validId(id))return fail('Invalid lighting sector.');
  for(const o of request.observations){
    if(!o||!validId(o.id)||typeof o.revision!=='string'||o.revision.length>96||!validInt(o.cycle,0,full)||
      !validInt(o.direction,0,31)||!validInt(o.ink,0,65535)||
      [0,4,8,12].some(shift=>((o.ink>>shift)&15)>11))return fail('Invalid lighting observation.');
  }
  const rows=new Map(),missing=[];
  function get(id){
    if(rows.has(id))return rows.get(id);
    const p=plates.get(id);
    if(!eligible(p)){missing.push(id);return null;}
    const previous=table.id.find(id),row=tile(p,previous);
    if(due(row,time))rotate(row);
    rows.set(id,row);
    return row;
  }
  function save(row){
    if(table.id.find(row.id))table.id.update(row);
    else table.insert(row);
  }
  for(const id of request.read)get(id);
  let completed=null;
  const changed=new Set();
  for(const o of request.observations){
    const row=get(o.id);
    if(!row || row.revision!==o.revision || row.cycle!==o.cycle)continue;
    const bit=(1<<o.direction)>>>0;
    if(row.directions&bit)continue;
    row.directions=(row.directions|bit)>>>0;
    row.samples=Math.min(65535,row.samples+1);
    addLightVote(row.votes,o.ink);
    row.updated=BigInt(time);
    if(row.lease && row.lease===ticket && Number(row.leaseUntil)>time){
      completed=row.id;row.lease='';row.leaseUntil=0n;
    }
    changed.add(row);
  }
  for(const row of changed)save(row);
  let assignment=null;
  if(quest){
    const known=new Map(Array.from(table.iter(),row=>[row.id,row]));
    let best=null,bestClass=Infinity,bestDistance=Infinity;
    for(const p of plates.values()){
      if(!eligible(p)||p.mapId)continue;
      const row=known.get(p.id),stale=row && row.revision!==revision(p);
      if(row && !stale && row.directions===full && !due(row,time))continue;
      const reserved=row && !stale && Number(row.leaseUntil)>time;
      if(reserved && row.lease!==ticket)continue;
      const rank=reserved?-1:stale?0:row && due(row,time)?1:row?.samples?3:2;
      const pos=locate(p),d=(pos.x-quest.x)**2+(pos.z-quest.z)**2;
      if(rank<bestClass || rank===bestClass && d<bestDistance){best=p;bestClass=rank;bestDistance=d;}
    }
    if(best){
      const row=get(best.id);
      row.lease=ticket;row.leaseUntil=BigInt(time+5*60_000);save(row);
      assignment={plateId:best.id,revision:row.revision,position:locate(best),region:best.region??'courtyard'};
    }
  }
  return {tiles:Array.from(rows.values(),row=>texture(row,request.evidence===true)),missing,assignment,completed};
}
