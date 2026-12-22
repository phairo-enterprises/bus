import {editorId} from '../../editor-document.js';
import {plateWorkspaceOwners} from '../../workspace-plates.js';
import {workshopStorageKey} from '../../workshop-revisions.js';
import {court} from '../../arcade-court.js';
import {expandWorkshopParts} from '../../workshop-parts.js';
import {quadrilateral} from '../terrain-mesh.js';
import {boxOf,bounds} from '../block.js';
import {connectedGround} from './ground.js';
import {swatches,editGround,changePlate} from './edit.js';

const reference='33e51ef068fbfdde89d10ff3026c3358d2dd09d9';
const key=workshopStorageKey+'.rat-race.'+reference;
const native=new Set(['add','edit','remove']);
const attached=new Set(['place','update','detach']);
const stale=()=>{throw Error('Selection or revision changed. Reopen the exact plate.');};

function placement(doc,op,input,palette){
 const {itemId,placementId,part,pose}=input;
 if(!editorId(itemId)||!editorId(placementId))throw Error('Exact itemId and placementId required.');
 const item=doc.items.find(v=>v.id===itemId),at=doc.placements.find(v=>v.id===placementId);
 if(op==='place'){
  if(item||at||!part||!pose)throw Error('Supply a new item, placement, part and pose.');
  doc.items.push({id:itemId,name:itemId.slice(0,64),parts:[]});
  doc.placements.push({id:placementId,item:itemId});
 }else if(!item||!at||at.item!==itemId)stale();
 if(op==='detach'){
  doc.placements.splice(doc.placements.indexOf(at),1);
  if(!doc.placements.some(p=>p.item===itemId))doc.items.splice(doc.items.indexOf(item),1);
  return;
 }
 if(part){
  if(!part.asset?.startsWith('shape/')||!palette.has(part.color))throw Error('Supply a Workshop shape and palette color.');
  (item??doc.items.at(-1)).parts=[{x:0,y:0,z:0,turn:0,...part}];
 }
 if(pose){
  if(Object.keys(pose).some(k=>!['x','y','z','turn'].includes(k)))throw Error('Expected x, y, z, turn.');
  Object.assign(at??doc.placements.at(-1),pose);
 }
}

// Store sparse native edits alongside the existing version-one Workshop rows.
// Both changes share a single confirmed write and the Workshop writer lock.
export function atlasCommands({atlas,storage},{workshop,changed,lock,frameSelection}){
 const source=connectedGround(atlas),palette=swatches(source.ratWorld);
 let current,selected,visit=0;
 function read(raw){
  const data=raw===null?{version:1,documents:[],revision:0,changes:[],reference}:JSON.parse(raw);
  if(data.reference!==reference||!Number.isSafeInteger(data.revision)||data.revision<0||
     !Array.isArray(data.changes)||!Array.isArray(data.documents)||data.version!==1)
   throw Error('Invalid Rat Race Workshop revision. Saved bytes retained.');
  const changes=new Map(data.changes);
  if(changes.size!==data.changes.length)throw Error('Ambiguous plate changes.');
  const map=editGround(atlas,source,palette,changes);
  return project(raw,data,map,changes);
 }
 function project(raw,data,map,changes){
  // Work on an isolated candidate until both native and Workshop reads succeed.
  let record=JSON.stringify(data);
  const drafts=workshop({getItem:()=>record,setItem:(_key,text)=>{record=text;}});
  const [owner]=plateWorkspaceOwners(drafts),rows=new Map(),workshopParts=[];
  for(const row of drafts.localTransfers.rows()){
   const {nativePlate,document}=row,p=map.space.residentSupport.get(nativePlate);
   if(!document.placements.length)continue;
   if(!p||rows.has(nativePlate))throw Error('Missing or ambiguous Workshop support '+nativePlate);
   rows.set(nativePlate,document);
   for(const part of expandWorkshopParts(document)){
    // Workshop height is up, relative to the native minimum corner.
    part.x+=p.minX;part.z+=p.minZ;part.y+=court.floor-p.floor;
    part.plateId=nativePlate;workshopParts.push(part);
   }
  }
  const revision=data.revision;
  const world={...map,worldLayout:{...map.worldLayout,workshopParts}};
  return {raw,revision,changes,map:world,rows,owner,drafts,record:()=>JSON.parse(record)};
 }
 function support(id){
  const p=current.map.space.residentSupport.get(id);
  if(!p)throw Error('Unknown plate ID '+id);
  return p;
 }
 function inspect(id=selected){
  const p=support(id),model=current.map.ratWorld,doc=current.rows.get(id);
  const block=model.ctx.blocks.get(Number(p.region?.slice(4)));
  return structuredClone({plateId:id,revision:current.revision,plate:p,top:quadrilateral(p),
   role:block?.roles[id],native:model.ctx.pieces.has(id),
   sites:[...model.ctx.sites.values()].filter(s=>s.support===id),
   workshop:doc?current.owner.read(doc.id).plate:null});
 }
 function summary(){
  const {map,revision}=current;
  return {reference,revision,selected,levels:map.ratWorld.courses.length,
   solids:map.ratWorld.pieces.length,surfaces:map.space.plates.length,
   placements:[...current.rows.values()].reduce((n,d)=>n+d.placements.length,0)};
 }
 function focus(id){
  const model=current.map.ratWorld;
  const region=model.courses.find(c=>c.id===id);
  const box=id==='*'?bounds(current.map.space.plates.map(boxOf)):region?.extent??boxOf(support(id));
  frameSelection(box);
  return {...box};
 }
 function attach(id){
  const result=inspect(id);
  selected=id;visit++;focus(id);return result;
 }
 function check(){
  if(storage.getItem(key)!==current.raw)stale();
 }
 function reopen(){
  const next=read(storage.getItem(key));
  if(!current)selected=next.record().selected;
  current=next;visit++;
  if(!next.map.space.residentSupport.has(selected))selected=null;
  changed(next.map);
  return summary();
 }
 function prepare(op,values={}){
  if(!native.has(op)&&!attached.has(op))throw Error('Unknown Workshop command '+op);
  const input=structuredClone(values);
  if(input===null||typeof input!=='object'||Array.isArray(input))throw Error('Expected numeric geometry or placement fields.');
  const plateId=support(selected).id,{revision}=current,epoch=visit;
  const {itemId,placementId}=input;
  if(op==='add'&&typeof input.id!=='string')throw Error('New plate ID required.');
  if(op==='remove'&&Object.keys(input).length)throw Error('Remove operates on the attached plate only.');
  if(attached.has(op)&&(!editorId(itemId)||!editorId(placementId)))throw Error('Item and placement IDs required.');
  function validate(){
   check();
   if(selected!==plateId||visit!==epoch||current.revision!==revision)stale();
   return support(plateId);
  }
  return Object.freeze({op,plateId,newPlateId:op==='add'?input.id:undefined,itemId,placementId,revision,write:()=>lock(async()=>{
   const plate=validate(),changes=new Map(current.changes);
   let id=plateId,data=current.record(),map=current.map;
   if(native.has(op)){
    if(op==='remove'&&current.rows.has(id))throw Error('Detach the placed geometry first.');
    id=changePlate(changes,source,map,palette,plate,op,input);
    map=editGround(atlas,source,palette,changes);
   }else{
    const candidate=project(current.raw,data,map,changes);
    candidate.drafts.editAttachment(plateId,d=>placement(d,op,input,palette));
    data=candidate.record();
   }
   data.changes=[...changes];data.revision=revision+1;data.selected=id;
   if(!Number.isSafeInteger(data.revision))throw Error('Workshop revision exceeds the exact integer range.');
   const raw=JSON.stringify(data),next=project(raw,data,map,changes);
   validate();
   storage.setItem(key,raw);
   if(storage.getItem(key)!==raw)throw Error('Workshop save unconfirmed.');
   current=next;selected=id;visit++;
   changed(next.map);
   if(id&&native.has(op))focus(id);
   return id?inspect(id):summary();
  })});
 }
 reopen();
 return Object.freeze({summary,inspect,attach,prepare,focus,reopen,
  palette:()=>[...palette],save:()=>lock(async()=>{check();return summary();}),
  levels:()=>current.map.ratWorld.courses.map(({id,title,plates})=>({id,title,solids:plates.length})),
  course:id=>{
   const c=current.map.ratWorld.courses.find(c=>c.id===id);
   if(!c)throw Error('Unknown course '+id);
   return structuredClone(c);
  },
  plates:region=>current.map.space.plates.filter(p=>region===undefined||p.region===region).map(p=>p.id)});
}
