// Native geometry stays in the Block context. Persist only changes against
// the registered map, before Region.serialize and chart rebuild their indexes.
import {plateContains,plateFloorAt} from '../../tectonic-plates.js';
import {paints} from '../block.js';
import {connectedGround} from './ground.js';

const fields=['minX','maxX','minZ','maxZ','floor','thickness','gradeX','gradeZ','corners','color'];
const required=['minX','maxX','minZ','maxZ','floor','thickness','color'];
const geometryOf=p=>Object.fromEntries(fields.filter(k=>k in p).map(k=>[k,p[k]]));
export function swatches(model){
 return new Set([...Object.values(paints),...model.pieces.map(p=>p.color)]);
}
function geometry(source,patch,palette){
 if(!patch || typeof patch!=='object' || Array.isArray(patch) || Object.keys(patch).some(k=>!fields.includes(k)))
  throw Error('Expected native geometry fields only.');
 const p={...source,...patch};
 if(p.corners===null)delete p.corners;
 const {minX,maxX,minZ,maxZ,thickness,color,corners}=p;
 if(!required.every(k=>Number.isSafeInteger(p[k])) ||
    !['gradeX','gradeZ'].every(k=>!(k in p)||Number.isSafeInteger(p[k])) ||
    !(minX<maxX && minZ<maxZ && thickness>0) || !palette.has(color))
  throw Error('Expected native integer coordinates, positive dimensions and a map swatch.');
 if(corners!==undefined){
  if(!Array.isArray(corners)||corners.length!==4||!corners.every(q=>Array.isArray(q)&&q.length===2&&q.every(Number.isSafeInteger)))
   throw Error('Expected four signed X,Z pairs.');
  const xs=corners.map(q=>q[0]),zs=corners.map(q=>q[1]);
  if(Math.min(...xs)!==minX||Math.max(...xs)!==maxX||Math.min(...zs)!==minZ||Math.max(...zs)!==maxZ)
   throw Error('Corner bounds must match the footprint.');
  const turns=corners.map(([x,z],i)=>{
   const [a,b]=corners[(i+1)%4],[u,v]=corners[(i+2)%4];
   return Math.sign((a-x)*(v-b)-(b-z)*(u-a));
  });
  if(!turns[0]||!turns.every(t=>t===turns[0]))throw Error('Expected a convex quadrilateral.');
 }
 return p;
}

function apply(ctx,race,changes,source,palette){
 const regions=new Map([...ctx.blocks.values()].map(b=>[b.id,b]));
 const linked=new Set();
 for(const block of regions.values())for(const r of block.routes)
  for(const edge of r.transitions)if(edge.via)linked.add(edge.via);
 const supports=new Map();
 for(const point of [...ctx.sites.values(),...race.coins]){
  if(!supports.has(point.support))supports.set(point.support,[]);
  supports.get(point.support).push(point);
 }
 const gates=['first-gold','second-gold','third-gold','finish-line'];
 const first=ctx.blocks.get(1);
 for(const [id,change] of changes){
  const p=ctx.pieces.get(id),anchors=supports.get(id)??[];
  if(!p){
   const block=regions.get(change?.region);
   if(!block || source.space.residentSupport.has(id) || !id.startsWith(block.id+'-'))
    throw Error('Unknown course, duplicate or invalid plate ID '+id);
   const data=geometry({},change.geometry,palette);
   block.add(id.slice(block.id.length+1),data,data.color,'structure');
   continue;
  }
  const block=regions.get(p.region);
  if(change===null){
   if(linked.has(id)||anchors.length)throw Error('Plate in use by an atlas site or route '+id);
   block.plates.splice(block.plates.indexOf(p),1);
   delete block.roles[id];ctx.pieces.delete(id);
   continue;
  }
  if(change.region!==p.region)throw Error('Course mismatch for '+id);
  const next=geometry(geometryOf(p),change.geometry,palette);
  // Retain local offsets at shared sites and supported pickups. No scaling.
  for(const point of anchors){
   const x=point.x+(next.minX-p.minX),z=point.z+(next.minZ-p.minZ);
   if(plateContains(p,point.x,point.z)&&!plateContains(next,x,z))throw Error('Edit detaches '+point.id);
   point.y+=plateFloorAt(next,x,z)-plateFloorAt(p,point.x,point.z);
   point.x=x;point.z=z;
  }
  if(!next.corners)delete p.corners;
  Object.assign(p,next);
 }
 for(const [i,name] of gates.entries()){
  const {x,y,z,support}=first.axis(name);
  if(!changes.has(support))continue;
  if(i===3)race.exit=[x,y,z];else Object.assign(race.checkpoints[i],{x,y,z});
 }
}

export function editGround(ground,source,palette,changes){
 return changes.size?connectedGround(ground,(ctx,race)=>apply(ctx,race,changes,source,palette)):source;
}

export function changePlate(changes,source,map,palette,plate,op,input){
 const prior=map.ratWorld.ctx.pieces.get(plate.id);
 if(op==='add'){
  const {id,region=plate.region,geometry:patch}=input;
  if((prior && region!==prior.region)||typeof id!=='string'||map.space.residentSupport.has(id)||source.space.residentSupport.has(id))
   throw Error('Supply a distinct plate ID in the attached course.');
  changes.set(id,{region,geometry:geometry({},patch,palette)});
  return id;
 }
 if(!prior)throw Error('Retained base surface. Use a Workshop attachment for edits.');
 if(op==='remove'){
  if(source.ratWorld.ctx.pieces.has(plate.id))changes.set(plate.id,null);
  else changes.delete(plate.id);
  return null;
 }
 const next=geometry(geometryOf(plate),input,palette);
 // Explicit null clears a quadrilateral on reload, including later edits.
 const original=source.ratWorld.ctx.pieces.get(plate.id);
 if(original?.corners&&!next.corners)next.corners=null;
 changes.set(plate.id,{region:plate.region,geometry:next});
 return plate.id;
}
