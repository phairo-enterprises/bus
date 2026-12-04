// This wire format is shared by the local composer and the SpacetimeDB publisher.
// Transforms stay editable after joining geometry into render batches.
import {normalizeMesh,alignedMeshes,validPlateBudget,plateCost} from './editor-mesh.js';
import {normalizeRoomBinding} from './editor-room-binding.js';
const idPattern=/^[A-Za-z0-9_-]{1,80}$/;
const coordinate=value=>Number.isInteger(value)&&Math.abs(value)<=2**25;
const safeName=value=>typeof value==='string'&&value.trim().length>0&&value.length<=64&&!/[\u0000-\u001f\u007f]/.test(value);
export const editorId=value=>typeof value==='string'&&idPattern.test(value);
export const subscriptionTarget=value=>typeof value==='string'&&value.trim().length>0&&
  value.length<=80&&!/[\u0000-\u001f\u007f]/.test(value);
const assetPattern=/^(?:shape\/(?:box|ramp|sphere|column)|terrain\/[A-Za-z0-9_-]{1,100}|cabinet\/[A-Za-z0-9_-]{1,80}\/(?:body|glass|screen)|landmark\/[A-Za-z0-9_-]{1,80}\/(?:body|label)|court\/\d{1,5})$/;
function transform(part){
  if(!part||![part.x,part.y,part.z].every(coordinate)||!Number.isInteger(part.turn)||part.turn<0||part.turn>3)return null;
  return {x:part.x,y:part.y,z:part.z,turn:part.turn};
}
function dimensions(value,n,minimum){
  return Array.isArray(value)&&value.length===n&&value.every(v=>Number.isInteger(v)&&v>=minimum&&v<=65536);
}
function geometry(input){
  const pose=transform(input);
  if(!pose||typeof input.asset!=='string'||!(input.asset==='shape/mesh'||assetPattern.test(input.asset)))return null;
  const part={asset:input.asset,...pose};
  if(input.asset==='shape/mesh'){
    const mesh=normalizeMesh(input.mesh);if(!mesh)return null;
    part.mesh=mesh;
    if(input.detail!==undefined){
      const detail=normalizeMesh(input.detail);
      if(!detail||!alignedMeshes(mesh,detail))return null;
      part.detail=detail;
    }
  }else if(input.mesh!==undefined||input.detail!==undefined)return null;
  for(const key of ['size','rise','color']){
    if(input[key]===undefined)continue;
    if(key!=='color'&&!input.asset.startsWith('shape/'))return null;
    if(key==='size'&&dimensions(input.size,3,1))part.size=input.size.slice();
    else if(key==='rise'&&dimensions(input.rise,2,-65536))part.rise=input.rise.slice();
    else if(key==='color'&&Number.isInteger(input.color)&&input.color>=0&&input.color<=0xffffff)part.color=input.color;
    else return null;
  }
  if(input.baseColor!==undefined){
    if(input.baseColor!==null&&(!Number.isInteger(input.baseColor)||input.baseColor<0||input.baseColor>0xffffff))return null;
    part.baseColor=input.baseColor;
  }
  return part;
}
export function normalizeEditorDocument(value){
  if(value?.schema!==1||!editorId(value.id)||!safeName(value.name)||!Array.isArray(value.items)||value.items.length>256||
      !Array.isArray(value.placements)||value.placements.length>512)return null;
  const items=[],placements=[],counts=new Map(),placed=new Set();
  for(const item of value.items){
    if(!item||!editorId(item.id)||counts.has(item.id)||!safeName(item.name)||!Array.isArray(item.parts)||!item.parts.length||item.parts.length>512)return null;
    const parts=item.parts.map(geometry);
    if(parts.includes(null))return null;
    items.push({id:item.id,name:item.name.trim(),parts});counts.set(item.id,parts.length);
  }
  let expanded=0;
  for(const placement of value.placements){
    const pose=transform(placement);
    if(!pose||!editorId(placement.id)||placed.has(placement.id)||!counts.has(placement.item))return null;
    expanded+=counts.get(placement.item);
    if(expanded>2048)return null;
    placed.add(placement.id);placements.push({id:placement.id,item:placement.item,...pose});
  }
  if(value.subscriptionId!==undefined&&!subscriptionTarget(value.subscriptionId))return null;
  if(value.vertexBudget!==undefined&&!validPlateBudget(value.vertexBudget))return null;
  if(value.polygonBudget!==undefined&&(!Number.isInteger(value.polygonBudget)||value.polygonBudget<1||value.polygonBudget>65536))return null;
  const roomBinding=value.roomBinding===undefined?undefined:normalizeRoomBinding(value.roomBinding);
  if(value.roomBinding!==undefined&&!roomBinding)return null;
  const doc={schema:1,id:value.id,name:value.name.trim(),items,placements,
    ...(roomBinding===undefined?{}:{roomBinding}),
    ...(value.vertexBudget===undefined?{}:{vertexBudget:value.vertexBudget}),
    ...(value.polygonBudget===undefined?{}:{polygonBudget:value.polygonBudget}),
    ...(value.subscriptionId===undefined?{}:{subscriptionId:value.subscriptionId.trim()})};
  // Bound the amount of physical geometry a single shared document can expand
  // into. Older primitive-only plates retain the existing format and limits.
  if(items.some(item=>item.parts.some(p=>p.mesh))){
    const {vertices,polygons,detailVertices}=plateCost(doc);
    if(vertices>65536||polygons>65536||detailVertices>65536)return null;
  }
  return doc;
}
