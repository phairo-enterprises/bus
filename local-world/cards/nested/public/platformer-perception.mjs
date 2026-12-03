/** Avatar-relative, integer-only observation fixture with sampled static LOS.
 * This is not full ray-traced visibility, Strawman, enemy AI, prediction,
 * a secrecy boundary or a new authority.
 * The current transport still sends the complete public map/state. */
import {exactGeometryRecord,geometryInteger,freezeGeometry} from './integer-geometry.mjs';
import {validatePlatformerProfile,validatePlatformerState} from './platformer-simulation.mjs';

export const AVATAR_PERCEPTION_SCHEMA='avatar-perception.v2';
export const AVATAR_MEMORY_SCHEMA='avatar-terrain-memory.v1';
export const TEST_AVATAR_PERCEPTION_PROFILE=freezeGeometry({
 schema:'avatar-perception-test-profile.v2',id:'candidate-avatar-cone-memory-los.v2',
 provenance:'Engineering avatar-facing/memory fixture with conservative five-point static-solid line-of-sight sampling; angles, ranges, granularity, sampling and bounds are not frozen MAX or original SMB rules.',
 slopeNumerator:'1',slopeDenominator:'1',nearPixels:'96',midPixels:'224',farPixels:'448',
 terrainChunkPixels:'16',maxTerrainChunks:'2048',maxDynamicRecords:'2',lineOfSightPolicy:'static-solid-five-point.v1',maxSightSamples:'5'
});
const fail=code=>{throw Object.assign(new TypeError(code),{code});};
const cmp=(a,b)=>a<b?-1:a>b?1:0,abs=n=>n<0n?-n:n,max=(a,b)=>a>b?a:b,min=(a,b)=>a<b?a:b;
const ids=['a','b'];
const integer=(value,{nonnegative=false,positive=false,derived=false}={})=>{const n=geometryInteger(value);if(abs(n)>(1n<<(derived?126n:62n))||nonnegative&&n<0n||positive&&n<=0n)fail('PERCEPTION_INTEGER_BOUND');return n;};
const identifier=value=>{if(typeof value!=='string'||! /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value))fail('PERCEPTION_IDENTIFIER');return value;};
const array=(value,limit)=>{if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||value.length>limit||Reflect.ownKeys(value).length!==value.length+1)fail('PERCEPTION_ARRAY_BOUND');for(let i=0;i<value.length;i++){const d=Object.getOwnPropertyDescriptor(value,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('PERCEPTION_DENSE_ARRAY');}return value;};
function uniqueSorted(values,limit){const a=array(values,limit).map(identifier).sort(cmp);if(new Set(a).size!==a.length)fail('PERCEPTION_DUPLICATE_ID');return a;}
export function validateAvatarPerceptionProfile(input){
 const p=exactGeometryRecord(input,['schema','id','provenance','slopeNumerator','slopeDenominator','nearPixels','midPixels','farPixels','terrainChunkPixels','maxTerrainChunks','maxDynamicRecords','lineOfSightPolicy','maxSightSamples']);
 if(p.schema!=='avatar-perception-test-profile.v2'||typeof p.provenance!=='string'||p.provenance.length>512||p.lineOfSightPolicy!=='static-solid-five-point.v1'||p.maxSightSamples!=='5')fail('PERCEPTION_TEST_PROFILE');identifier(p.id);
 for(const k of ['slopeNumerator','slopeDenominator','nearPixels','midPixels','farPixels','terrainChunkPixels','maxTerrainChunks','maxDynamicRecords'])integer(p[k],{positive:true});
 if(integer(p.nearPixels)>=integer(p.midPixels)||integer(p.midPixels)>=integer(p.farPixels)||integer(p.maxTerrainChunks)>4096n||integer(p.maxDynamicRecords)!==2n)fail('PERCEPTION_PROFILE_RANGE');
 return freezeGeometry(p);
}
function nativeBox(value){const b=exactGeometryRecord(value,['x','y','w','h']);return {x:integer(b.x),y:integer(b.y),w:integer(b.w,{positive:true}),h:integer(b.h,{positive:true})};}
function facing(value){if(!['left','right'].includes(value))fail('PERCEPTION_AUTHORITATIVE_FACING_REQUIRED');return value;}
/** SMB's face register is authoritative even while skidding opposite its facing.
 * Generic profiles must supply an explicit reducer-owned facing register. */
export function authoritativeAvatarFacing(player){
 if(player.referenceMotion!==null&&player.referenceMotion!==undefined){const f=player.referenceMotion.face;if(!['1','2'].includes(f))fail('PERCEPTION_REFERENCE_FACING');return f==='1'?'right':'left';}
 return facing(player.facing);
}
function visionFor(self,unit,p){return {originX2:(integer(self.x)*2n+integer(self.w)).toString(),originY2:(integer(self.y)*2n+integer(self.h)).toString(),directionX:self.facing==='right'?'1':'-1',directionY:'0',slopeNumerator:p.slopeNumerator,slopeDenominator:p.slopeDenominator,nearUnits:(unit*integer(p.nearPixels)).toString(),midUnits:(unit*integer(p.midPixels)).toString(),farUnits:(unit*integer(p.farPixels)).toString()};}
function nativeVision(v){return {ox:integer(v.originX2,{derived:true}),oy:integer(v.originY2,{derived:true}),directionX:v.directionX,rise:integer(v.slopeNumerator,{positive:true}),run:integer(v.slopeDenominator,{positive:true}),ranges:[['near',integer(v.nearUnits,{positive:true,derived:true})],['mid',integer(v.midUnits,{positive:true,derived:true})],['far',integer(v.farUnits,{positive:true,derived:true})]]};}
function relativeRectangle(box,vision){
 const b=nativeBox(box),{ox,oy}=vision,x0=2n*b.x-ox,x1=2n*(b.x+b.w)-ox;
 return {loX:vision.directionX==='1'?x0:-x1,hiX:vision.directionX==='1'?x1:-x0,loY:2n*b.y-oy,hiY:2n*(b.y+b.h)-oy};
}
const closestToZero=(lo,hi)=>lo>0n?lo:hi<0n?hi:0n;
function sectorIntersects(rect,radius,vision){
 // The closest cone-contained point has y nearest zero and x at least
 // abs(y)*run/rise. Keep x rational: never round a tangent off the cone.
 const {rise,run}=vision;
 const y=closestToZero(rect.loY,rect.hiY),xn=max(max(rect.loX,0n)*rise,abs(y)*run),yn=y*rise,r=2n*radius*rise;
 return xn<=rect.hiX*rise&&xn*xn+yn*yn<=r*r;
}
function distanceBand(rect,vision,cone){
 for(const [band,radius] of vision.ranges){
  if(cone?sectorIntersects(rect,radius,vision):(()=>{const x=closestToZero(rect.loX,rect.hiX),y=closestToZero(rect.loY,rect.hiY);return x*x+y*y<=4n*radius*radius;})())return band;
 }
 return 'outside';
}
function classifyKnownRectangle(box,vision){const r=relativeRectangle(box,vision),visibleBand=distanceBand(r,vision,true);return {visible:visibleBand!=='outside',band:visibleBand==='outside'?distanceBand(r,vision,false):visibleBand};}
function doubledBox(box){return {minX:2n*box.x,maxX:2n*(box.x+box.w),minY:2n*box.y,maxY:2n*(box.y+box.h)};}
/** Closed static rectangles occlude a segment at any parameter 0 < t < 1.
 * Endpoint-only contact is the intended target surface, not an obstruction.
 * Edge/corner tangencies before the endpoint block conservatively. */
function segmentBlocked(ox,oy,tx,ty,b){
 if(max(ox,tx)<b.minX||min(ox,tx)>b.maxX||max(oy,ty)<b.minY||min(oy,ty)>b.maxY)return false;
 let loN=0n,loD=1n,hiN=1n,hiD=1n;
 for(const [origin,target,lower,upper] of [[ox,tx,b.minX,b.maxX],[oy,ty,b.minY,b.maxY]]){
  const delta=target-origin;if(delta===0n){if(origin<lower||origin>upper)return false;continue;}
  const den=abs(delta),lowerN=delta>0n?lower-origin:origin-upper,upperN=delta>0n?upper-origin:origin-lower;
  if(lowerN*loD>loN*den){loN=lowerN;loD=den;}
  if(upperN*hiD<hiN*den){hiN=upperN;hiD=den;}
  if(loN*hiD>hiN*loD)return false;
 }
 return hiN>0n&&loN<loD;
}
/** Exact, separately testable LOS primitive. Point coordinates are doubled
 * finest units, so half-unit centers do not require rounding or floats. */
export function segmentOccludedByRectangle({origin,target,box}){
 const o=exactGeometryRecord(origin,['x2','y2']),t=exactGeometryRecord(target,['x2','y2']);
 return segmentBlocked(integer(o.x2,{derived:true}),integer(o.y2,{derived:true}),integer(t.x2,{derived:true}),integer(t.y2,{derived:true}),doubledBox(nativeBox(box)));
}
function pointAdmitted(x,y,vision){const dx=(x-vision.ox)*(vision.directionX==='1'?1n:-1n),dy=y-vision.oy,radius=vision.ranges[2][1]*2n;return dx>=0n&&abs(dy)*vision.run<=dx*vision.rise&&dx*dx+dy*dy<=radius*radius;}
function confirmSight(box,vision,blockers,work){
 const b=nativeBox(box),x0=2n*b.x,y0=2n*b.y,x1=2n*(b.x+b.w),y1=2n*(b.y+b.h),cx=x0+b.w,cy=y0+b.h;
 // No corner samples: a single shared corner is not enough to discover a face.
 // A confirmed face midpoint discovers the complete bounded observation cell.
 for(const [x,y] of [[cx,cy],[x0,cy],[x1,cy],[cx,y0],[cx,y1]]){
  if(!pointAdmitted(x,y,vision))continue;work.rays++;
  let blocked=false;for(const obstacle of blockers){work.segmentTests++;if(segmentBlocked(vision.ox,vision.oy,x,y,obstacle)){blocked=true;break;}}
  if(!blocked)return true;
 }
 return false;
}
/** Standalone exact AABB/closed cone/closed radius query, useful for test vectors.
 * Doubled origins preserve half-unit avatar centers. Camera data is not accepted. */
export function classifyAvatarRectangle({box,vision}){
 const v=exactGeometryRecord(vision,['originX2','originY2','directionX','directionY','slopeNumerator','slopeDenominator','nearUnits','midUnits','farUnits']);
 for(const k of ['originX2','originY2'])integer(v[k],{derived:true});if(!['1','-1'].includes(v.directionX)||v.directionY!=='0')fail('PERCEPTION_AXIS_FACING');
 for(const k of ['slopeNumerator','slopeDenominator'])integer(v[k],{positive:true});
 for(const k of ['nearUnits','midUnits','farUnits'])integer(v[k],{positive:true,derived:true});
 if(integer(v.nearUnits,{derived:true})>=integer(v.midUnits,{derived:true})||integer(v.midUnits,{derived:true})>=integer(v.farUnits,{derived:true}))fail('PERCEPTION_RANGE_ORDER');
 return Object.freeze(classifyKnownRectangle(box,nativeVision(v)));
}
export function compilePerceptionTerrain(profile,perceptionProfile=TEST_AVATAR_PERCEPTION_PROFILE){
 const p=validatePlatformerProfile(profile),q=validateAvatarPerceptionProfile(perceptionProfile),step=integer(p.unitsPerPixel)*integer(q.terrainChunkPixels),limit=integer(q.maxTerrainChunks),terrain=[];
 for(const source of p.solids){const b=nativeBox({x:source.x,y:source.y,w:source.w,h:source.h}),columns=(b.w+step-1n)/step,rows=(b.h+step-1n)/step;
  if(BigInt(terrain.length)+columns*rows>limit)fail('PERCEPTION_TERRAIN_CHUNK_BOUND');
  for(let row=0n;row<rows;row++)for(let column=0n;column<columns;column++)terrain.push({id:`${source.id}:${column}:${row}`,sourceId:source.id,kind:'terrain',x:(b.x+column*step).toString(),y:(b.y+row*step).toString(),w:min(step,b.w-column*step).toString(),h:min(step,b.h-row*step).toString()});
 }
 return freezeGeometry(terrain.sort((a,b)=>cmp(a.id,b.id)));
}
function selfFor(player,p){return {id:player.id,x:player.x,y:player.y,w:p.bodyWidth,h:p.bodyHeight,facing:authoritativeAvatarFacing(player),phase:player.phase,starRemaining:player.starRemaining};}
function validateSelf(input,recipient,p){const s=exactGeometryRecord(input,['id','x','y','w','h','facing','phase','starRemaining']);if(s.id!==recipient||s.w!==p.bodyWidth||s.h!==p.bodyHeight||!['ground','air','respawning'].includes(s.phase))fail('PERCEPTION_MEMORY_SELF');nativeBox({x:s.x,y:s.y,w:s.w,h:s.h});facing(s.facing);integer(s.starRemaining,{nonnegative:true});return s;}
function dynamicFor(state,p,recipient){const peer=state.players.find(b=>b.id!==recipient);return [
 {id:`peer:${peer.id}`,kind:'peer',x:peer.x,y:peer.y,w:p.bodyWidth,h:p.bodyHeight,facing:authoritativeAvatarFacing(peer),phase:peer.phase,starRemaining:peer.starRemaining,available:null},
 {id:'pickup:star',kind:'pickup',...p.star,facing:null,phase:null,starRemaining:null,available:state.starAvailable}
 ].sort((a,b)=>cmp(a.id,b.id));}
function withoutTicks(value){const {firstSeenTick,lastSeenTick,...rest}=value;return rest;}
function dynamicSignature(value){const {starRemaining,...rest}=withoutTicks(value);return {...rest,starActive:starRemaining===null?null:integer(starRemaining)>0n};}
function contextFor(p,q,roomId,recipient){return {roomId,mapId:p.mapId,profileId:p.id,recipient,perceptionProfileId:q.id};}
function emptyMemory(contextKey){return {schema:AVATAR_MEMORY_SCHEMA,contextKey,frame:null,terrain:[],dynamic:[]};}
function validateMemory(input,{contextKey,terrain,dynamicIds,p,q,recipient}){
 const m=exactGeometryRecord(input,['schema','contextKey','frame','terrain','dynamic']);if(m.schema!==AVATAR_MEMORY_SCHEMA||typeof m.contextKey!=='string'||m.contextKey.length>1000000)fail('PERCEPTION_MEMORY_SCHEMA');
 if(m.contextKey!==contextKey)return emptyMemory(contextKey);
 const terrainIds=new Set(terrain.map(t=>t.id)),maxTerrain=Number(integer(q.maxTerrainChunks));
 m.terrain=array(m.terrain,maxTerrain).map(value=>{const r=exactGeometryRecord(value,['id','firstSeenTick','lastSeenTick']);if(!terrainIds.has(r.id))fail('PERCEPTION_MEMORY_TERRAIN');integer(r.firstSeenTick,{nonnegative:true});if(integer(r.lastSeenTick)<integer(r.firstSeenTick))fail('PERCEPTION_MEMORY_TIME');return r;}).sort((a,b)=>cmp(a.id,b.id));
 if(new Set(m.terrain.map(v=>v.id)).size!==m.terrain.length)fail('PERCEPTION_DUPLICATE_ID');
 m.dynamic=array(m.dynamic,2).map(value=>{const r=exactGeometryRecord(value,['id','kind','x','y','w','h','facing','phase','starRemaining','available','firstSeenTick','lastSeenTick']);if(!dynamicIds.includes(r.id)||!['peer','pickup'].includes(r.kind))fail('PERCEPTION_MEMORY_DYNAMIC');nativeBox({x:r.x,y:r.y,w:r.w,h:r.h});if(r.kind==='peer'){if(!r.id.startsWith('peer:')||!['ground','air','respawning'].includes(r.phase)||r.available!==null)fail('PERCEPTION_MEMORY_PEER');facing(r.facing);integer(r.starRemaining,{nonnegative:true});}else if(r.id!=='pickup:star'||r.facing!==null||r.phase!==null||r.starRemaining!==null||typeof r.available!=='boolean')fail('PERCEPTION_MEMORY_PICKUP');integer(r.firstSeenTick,{nonnegative:true});if(integer(r.lastSeenTick)<integer(r.firstSeenTick))fail('PERCEPTION_MEMORY_TIME');return r;}).sort((a,b)=>cmp(a.id,b.id));
 if(new Set(m.dynamic.map(v=>v.id)).size!==m.dynamic.length)fail('PERCEPTION_DUPLICATE_ID');
 if(m.frame===null){if(m.terrain.length||m.dynamic.length)fail('PERCEPTION_MEMORY_FRAME');return m;}
 const f=exactGeometryRecord(m.frame,['tick','mode','self','visibleTerrainIds','visibleDynamicIds','observationKey']);integer(f.tick,{nonnegative:true});if(!['realtime','discrete','turn-based'].includes(f.mode)||typeof f.observationKey!=='string'||f.observationKey.length>1000000)fail('PERCEPTION_MEMORY_FRAME');f.self=validateSelf(f.self,recipient,p);
 f.visibleTerrainIds=uniqueSorted(f.visibleTerrainIds,maxTerrain);f.visibleDynamicIds=uniqueSorted(f.visibleDynamicIds,2);
 if(f.visibleTerrainIds.some(id=>!m.terrain.some(t=>t.id===id))||f.visibleDynamicIds.some(id=>!m.dynamic.some(d=>d.id===id))||[...m.terrain,...m.dynamic].some(v=>integer(v.lastSeenTick)>integer(f.tick)))fail('PERCEPTION_MEMORY_FRAME');
 const observedDynamic=m.dynamic.filter(d=>f.visibleDynamicIds.includes(d.id)).map(withoutTicks);
 if(f.observationKey!==JSON.stringify({self:f.self,mode:f.mode,visibleTerrainIds:f.visibleTerrainIds,visibleDynamic:observedDynamic}))fail('PERCEPTION_MEMORY_OBSERVATION');
 m.frame=f;return m;
}
function projectionFromMemory(memory,{p,q,terrain,dynamicIds,context}){
 const f=memory.frame,vision=visionFor(f.self,integer(p.unitsPerPixel),q),native=nativeVision(vision),known=new Map(memory.terrain.map(r=>[r.id,r])),visible=new Set(f.visibleTerrainIds),visibleDynamic=new Set(f.visibleDynamicIds);
 const observedTerrain=terrain.filter(t=>known.has(t.id)).map(t=>({...t,status:visible.has(t.id)?'current-visible':'remembered',band:classifyKnownRectangle({x:t.x,y:t.y,w:t.w,h:t.h},native).band,...known.get(t.id)}));
 const dynamic=memory.dynamic.map(d=>({...d,status:visibleDynamic.has(d.id)?'current-visible':'remembered',band:classifyKnownRectangle({x:d.x,y:d.y,w:d.w,h:d.h},native).band}));
 return {schema:AVATAR_PERCEPTION_SCHEMA,context,tick:f.tick,mode:f.mode,self:f.self,vision,terrain:observedTerrain,neverObservedTerrainIds:terrain.filter(t=>!known.has(t.id)).map(t=>t.id),dynamic,neverObservedDynamicIds:dynamicIds.filter(id=>!memory.dynamic.some(d=>d.id===id)),limits:{terrainChunks:terrain.length.toString(),maxTerrainChunks:q.maxTerrainChunks,maxDynamicRecords:q.maxDynamicRecords,maxSightSamples:q.maxSightSamples,maxOccluderSolids:'128',maxSegmentTests:((integer(q.maxTerrainChunks)+2n)*5n*128n).toString()},provenance:q.provenance};
}
/** Exact canonical key, not a cryptographic proof. Observation timestamps and
 * authority ticks are excluded; geometry, facing, status, range and appearance
 * are included. Outer-scene caches must not use this inner-view signature. */
export function perceptionRelevantSignature(projection){
 const {starRemaining,...self}=projection.self;
 return JSON.stringify({schema:projection.schema,context:projection.context,mode:projection.mode,self:{...self,starActive:integer(starRemaining)>0n},vision:projection.vision,terrain:projection.terrain.map(withoutTicks),neverObservedTerrainIds:projection.neverObservedTerrainIds,dynamic:projection.dynamic.map(dynamicSignature),neverObservedDynamicIds:projection.neverObservedDynamicIds});
}
/** Pure recipient observation. Persist returned memory outside view lifetime;
 * same room/map/avatar/profile survives close/reentry, changed context resets.
 * Older packets and equal-tick contradictory observations cannot erase memory. */
export function projectAvatarPerception({profile,state,recipient,roomId,memory=null,perceptionProfile=TEST_AVATAR_PERCEPTION_PROFILE}){
 if(!ids.includes(recipient))fail('PERCEPTION_RECIPIENT');identifier(roomId);
 const p=validatePlatformerProfile(profile),s=validatePlatformerState(state,p),q=validateAvatarPerceptionProfile(perceptionProfile),terrain=compilePerceptionTerrain(p,q),context=contextFor(p,q,roomId,recipient),dynamic=dynamicFor(s,p,recipient),dynamicIds=dynamic.map(d=>d.id);
 const contextKey=JSON.stringify({context,unitsPerPixel:p.unitsPerPixel,bodyWidth:p.bodyWidth,bodyHeight:p.bodyHeight,solids:p.solids,star:p.star,perceptionProfile:q});
 let m=memory===null?emptyMemory(contextKey):validateMemory(memory,{contextKey,terrain,dynamicIds,p,q,recipient});
 const work={terrainCandidates:0n,dynamicCandidates:0n,occluderSolids:0n,rays:0n,segmentTests:0n};
 const finish=(accepted,reason)=>{const projection=projectionFromMemory(m,{p,q,terrain,dynamicIds,context});return freezeGeometry({accepted,reason,projection,memory:m,relevantSignature:perceptionRelevantSignature(projection),work:Object.fromEntries(Object.entries(work).map(([k,v])=>[k,v.toString()]))});};
 if(m.frame&&integer(s.tick)<integer(m.frame.tick))return finish(false,'stale-tick');
 const self=selfFor(s.players.find(b=>b.id===recipient),p),vision=nativeVision(visionFor(self,integer(p.unitsPerPixel),q)),canObserve=self.phase!=='respawning';
 const blockers=canObserve?p.solids.filter(b=>classifyKnownRectangle({x:b.x,y:b.y,w:b.w,h:b.h},vision).visible).map(b=>doubledBox(nativeBox({x:b.x,y:b.y,w:b.w,h:b.h}))):[];work.occluderSolids=BigInt(blockers.length);
 const observable=(item,kind)=>{const b={x:item.x,y:item.y,w:item.w,h:item.h};if(!classifyKnownRectangle(b,vision).visible)return false;work[kind]++;return confirmSight(b,vision,blockers,work);};
 const visibleTerrainIds=canObserve?terrain.filter(t=>observable(t,'terrainCandidates')).map(t=>t.id):[];
 const visibleDynamic=canObserve?dynamic.filter(d=>observable(d,'dynamicCandidates')):[];
 const observationKey=JSON.stringify({self,mode:s.mode,visibleTerrainIds,visibleDynamic});
 if(m.frame&&s.tick===m.frame.tick)return finish(observationKey===m.frame.observationKey,observationKey===m.frame.observationKey?'duplicate':'conflicting-tick');
 const known=new Map(m.terrain.map(t=>[t.id,t])),lastSeen=new Map(m.dynamic.map(d=>[d.id,d]));
 for(const id of visibleTerrainIds)known.set(id,{id,firstSeenTick:known.get(id)?.firstSeenTick??s.tick,lastSeenTick:s.tick});
 for(const d of visibleDynamic)lastSeen.set(d.id,{...d,firstSeenTick:lastSeen.get(d.id)?.firstSeenTick??s.tick,lastSeenTick:s.tick});
 m={schema:AVATAR_MEMORY_SCHEMA,contextKey,frame:{tick:s.tick,mode:s.mode,self,visibleTerrainIds,visibleDynamicIds:visibleDynamic.map(d=>d.id),observationKey},terrain:[...known.values()].sort((a,b)=>cmp(a.id,b.id)),dynamic:[...lastSeen.values()].sort((a,b)=>cmp(a.id,b.id))};
 return finish(true,'observed');
}
export function serializeAvatarMemory(memory){return JSON.stringify(memory);}
