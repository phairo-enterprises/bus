import {editorId,normalizeEditorDocument} from './editor-document.js';
import {normalizeMesh,alignedMeshes,plateCost} from './editor-mesh.js';

const range=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const triple=v=>Array.isArray(v)&&v.length===3;
const problem=(path,message)=>({path,message:path.join('.')+' · '+message});
const name=s=>typeof s==='string'&&s.trim()&&s.length<=64&&!/[\x00-\x1f\x7f]/.test(s);
function pose(p,path){
  for(const key of ['x','y','z'])if(!range(p?.[key],-(2**25),2**25))
    return problem([...path,key],'Enter a whole number within ±33554432.');
  if(!range(p.turn,0,3))return problem([...path,'turn'],'Use 0–3 quarter-turns.');
}
export function meshError(mesh,path){
  if(!mesh||typeof mesh!=='object'||Array.isArray(mesh))return problem(path,'Enter a mesh with vertices and triangles.');
  if(!Array.isArray(mesh.vertices)||!range(mesh.vertices.length,3,512))return problem([...path,'vertices'],'Use 3–512 vertices.');
  for(const [i,v] of mesh.vertices.entries()){
    if(!triple(v)||!v.every(n=>range(n,-65536,65536)))return problem([...path,'vertices',i],'Use three whole numbers within ±65536.');
  }
  if(!Array.isArray(mesh.faces)||!range(mesh.faces.length,1,512))return problem([...path,'faces'],'Use 1–512 triangles.');
  const used=new Set();
  for(const [i,face] of mesh.faces.entries()){
    if(!triple(face)||!face.every(n=>range(n,0,mesh.vertices.length-1))||
        !normalizeMesh({vertices:face.map(i=>mesh.vertices[i]),faces:[[0,1,2]]}))
      return problem([...path,'faces',i],'Choose three distinct non-collinear vertex indices from 0 to '+(mesh.vertices.length-1)+'.');
    face.forEach(n=>used.add(n));
  }
  if(used.size!==mesh.vertices.length)return problem([...path,'faces'],'Add a face using vertex '+mesh.vertices.findIndex((_,i)=>!used.has(i))+'.');
}
// Advisory diagnostics only. Acceptance still requires the canonical editor
// and closed package validators. Paths only contain known field names or indices.
export function diagnosePlate(doc){
  if(!editorId(doc?.id))return problem(['id'],'Use an editor ID.');
  if(!name(doc.name))return problem(['name'],'Use a plate name of 1–64 characters.');
  const ids=new Map(),placements=new Set();
  if(!Array.isArray(doc.items)||doc.items.length>256)return problem(['items'],'Use up to 256 definitions.');
  for(const [i,item] of doc.items.entries()){
    const path=['items',i];
    if(!item||typeof item!=='object'||Array.isArray(item))return problem(path,'Enter an item definition.');
    if(!editorId(item?.id)||ids.has(item.id))return problem([...path,'id'],'Use a unique item ID.');
    if(!name(item.name))return problem([...path,'name'],'Use an item name of 1–64 characters.');
    if(!Array.isArray(item.parts)||!range(item.parts.length,1,512))return problem([...path,'parts'],'Use 1–512 parts.');
    ids.set(item.id,item.parts.length);
    for(const [j,p] of item.parts.entries()){
      const at=[...path,'parts',j];
      if(!p||typeof p.asset!=='string')return problem(at,'Enter a workshop part.');
      const invalid=pose(p,at);if(invalid)return invalid;
      for(const [key,n,lo] of [['size',3,1],['rise',2,-65536]]){
        if(p[key]!==undefined&&(!Array.isArray(p[key])||p[key].length!==n||!p[key].every(v=>range(v,lo,65536))))
          return problem([...at,key],'Use '+n+' whole numbers from '+lo+' to 65536.');
      }
      if(p.color!==undefined&&!range(p.color,0,0xffffff))return problem([...at,'color'],'Enter an RGB integer.');
      if(p.baseColor!=null&&!range(p.baseColor,0,0xffffff))return problem([...at,'baseColor'],'Enter an RGB integer or null.');
      if(p.asset==='shape/mesh'){
        const error=meshError(p.mesh,[...at,'mesh']);if(error)return error;
        if(p.detail!==undefined){
          const detail=meshError(p.detail,[...at,'detail']);if(detail)return detail;
          if(!alignedMeshes(p.mesh,p.detail))return problem([...at,'detail','vertices'],'Match physical mesh bounds.');
          if(p.lodMetres!==undefined&&(!Number.isFinite(p.lodMetres)||p.lodMetres<0))
            return problem([...at,'lodMetres'],'Enter a nonnegative distance.');
        }
      }
      if(!normalizeEditorDocument({schema:1,id:'check',name:'Check',items:[{...item,parts:[p]}],placements:[]}))
        return problem([...at,'asset'],'Check the asset and supported part fields.');
    }
  }
  if(!Array.isArray(doc.placements)||doc.placements.length>512)return problem(['placements'],'Use up to 512 placements.');
  let total=0;
  for(const [i,p] of doc.placements.entries()){
    const path=['placements',i];
    if(!p||typeof p!=='object'||Array.isArray(p))return problem(path,'Enter a placement.');
    if(!editorId(p?.id)||placements.has(p.id))return problem([...path,'id'],'Use a unique placement ID.');
    placements.add(p.id);
    if(!ids.has(p.item))return problem([...path,'item'],'Missing item reference at placement '+p.id+'.');
    const invalid=pose(p,path);if(invalid)return invalid;
    total+=ids.get(p.item);
    if(total>2048)return problem([...path,'item'],'Expanded plate exceeds 2048 parts.');
  }
  if(doc.items.some(i=>i.parts.some(p=>p.mesh))){
    const cost=plateCost(doc);
    for(const field of ['vertices','polygons','detailVertices'])if(cost[field]>65536)
      return problem(['placements'],field+' exceeds 65536.');
  }
  for(const key of ['vertexBudget','polygonBudget','subscriptionId']){
    if(doc[key]!==undefined&&!normalizeEditorDocument({schema:1,id:'check',name:'Check',items:[],placements:[],[key]:doc[key]}))
      return problem([key],'Invalid plate setting.');
  }
}

export function repairPlate(ctx,{text,packet,issue,download,retry,back,key}){
  const parent=issue.path.slice(0,-1).reduce((row,k)=>row?.[k],packet.document),field=issue.path.at(-1);
  const value=parent[field];
  const string=['id','name','item','asset','subscriptionId'].includes(field);
  const initial=string?String(value??''):JSON.stringify(value)??'';
  const show=()=>ctx.show({id:'workshop-repair',title:'Repair local import',back,
    description:issue.message+'\nZero-based indices. The original file stays unchanged. Correct one field and revalidate the entire copy.',
    items:[key('correct','Edit rejected field',()=>ctx.edit(issue.path.join('.')+(string?'':' · JSON value'),initial,async input=>{
      if(string)parent[field]=input;
      else try{parent[field]=JSON.parse(input);}catch{throw Error('Enter a JSON number, array or object.');}
      await retry(JSON.stringify(packet),text);
    },show)),key('original','Export rejected original',()=>download(text,'-rejected')),
    key('save-copy','Export working copy',()=>download(JSON.stringify(packet),'-working')),
    key('cancel','Cancel repair',back)]});
  show();
}
