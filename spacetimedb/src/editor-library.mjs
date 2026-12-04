import {editorId,normalizeEditorDocument} from '../../plate/editor-document.js';
import {plateCost} from '../../plate/editor-mesh.js';
import {nameCommunityPlate,chooseCommunityExcerpt,communityExcerpt,updateCommunityItems} from './community-plate.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const failure=(status,code,error)=>({status,code,error});
const initial=()=>({id:1,count:0,version:0n});
const blank=owner=>({owner,version:0n,choices:'[]'});
function seatOwner(tx,session){
  if(!uuid.test(session))return null;
  const admission=tx.db.worldAdmission.sessionKey.find(tx.sender.toHexString()+'/'+session.toLowerCase());
  if(!admission)return null;
  const seat=tx.db.worldSeat.id.find(admission.serial.toString(16).padStart(16,'0'));
  if(!seat||Number(tx.timestamp.microsSinceUnixEpoch/1000n)-JSON.parse(seat.body).lastSeen>=30000)return null;
  return admission.profileKey;
}
export function editorVersion(db,owner){
  if(!db.editorCatalog||!db.editorReader)return undefined;
  return (db.editorCatalog.id.find(1)?.version??0n).toString()+'/'+(db.editorReader.owner.find(owner)?.version??0n).toString();
}
function page(db,owner,cursor,voter){
  const catalog=db.editorCatalog.id.find(1)??initial();
  const reader=db.editorReader.owner.find(owner)??blank(owner);
  if(!Number.isSafeInteger(cursor)||cursor<0||cursor>catalog.count)return failure(400,'library_cursor','Invalid library page.');
  const subscriptions=JSON.parse(reader.choices),byPlate=new Map();
  for(const {plateId,itemId} of subscriptions){
    if(!byPlate.has(plateId))byPlate.set(plateId,new Set());
    byPlate.get(plateId).add(itemId);
  }
  const plates=[];let size=0;
  for(;cursor<catalog.count&&plates.length<32;cursor++){
    const row=db.editorPlate.ordinal.find(cursor+1);
    const items=JSON.parse(row.items),owned=row.owner===owner,selected=byPlate.get(row.id);
    const doc=JSON.parse(row.document);
    const plate={id:row.id,name:row.name,revision:row.revision,owned,items,subscriptionId:doc.subscriptionId??row.id};
    const community=communityExcerpt(db,voter,row,doc);
    if(community)plate.community=community;
    if(owned||selected?.size){
      plate.document=owned||selected.has('')?doc:{...doc,items:doc.items.filter(i=>selected.has(i.id)),
        placements:doc.placements.filter(p=>selected.has(p.item))};
    }
    const length=JSON.stringify(plate).length;
    if(plates.length&&size+length>300_000)break;
    size+=length;plates.push(plate);
  }
  return {version:catalog.version+'/'+reader.version,plates,...(cursor===catalog.count?{next:null}:{next:cursor}),subscriptions};
}
function publish(db,owner,expected,input){
  const doc=normalizeEditorDocument(input);
  if(!doc||!Number.isSafeInteger(expected)||expected<0)return failure(400,'library_document','Invalid plate geometry or revision.');
  const previous=db.editorPlate.id.find(doc.id);
  if(previous&&previous.owner!==owner)return failure(403,'library_owner','Another player owns this plate.');
  const prior=previous&&JSON.parse(previous.document);
  if(prior){
    for(const key of ['subscriptionId','vertexBudget','polygonBudget','roomBinding']){
      if(doc[key]===undefined&&prior[key]!==undefined)doc[key]=prior[key];
    }
  }
  const cost=plateCost(doc),before=prior&&plateCost(prior);
  // Existing primitive-only publications may predate the per-plate budgets.
  // Keep them editable while enforcing declared allowances for new growth.
  if((doc.vertexBudget!==undefined||doc.polygonBudget!==undefined||doc.items.some(i=>i.parts.some(p=>p.mesh)))&&
      (cost.vertices>cost.limit&&(!before||cost.vertices>before.vertices||cost.limit<before.limit)||
       cost.polygons>cost.polygonLimit&&(!before||cost.polygons>before.polygons||cost.polygonLimit<before.polygonLimit)))
    return failure(413,'library_capacity','This edit exceeds the plate geometry allowances.');
  const document=JSON.stringify(doc),subscriptionId=doc.subscriptionId??doc.id;
  if(document.length>262144)return failure(413,'library_capacity','This plate exceeds the shared geometry budget.');
  const binding=doc.roomBinding===undefined?{}:{roomBinding:doc.roomBinding};
  if(previous?.document===document)return {id:doc.id,revision:previous.revision,subscriptionId,...binding};
  if(expected!==(previous?.revision??0))return failure(409,'library_revision','The shared plate changed. Refresh the library before publishing.');
  const saved=db.editorCatalog.id.find(1),catalog=saved?{...saved}:initial();
  const revision=expected+1;
  const row={id:doc.id,ordinal:previous?.ordinal??++catalog.count,owner,name:doc.name,revision,
    items:JSON.stringify(doc.items.map(({id,name})=>({id,name}))),document};
  if(previous)db.editorPlate.id.update(row);else db.editorPlate.insert(row);
  updateCommunityItems(db,doc,revision);
  catalog.version++;
  if(saved)db.editorCatalog.id.update(catalog);else db.editorCatalog.insert(catalog);
  return {id:doc.id,revision,subscriptionId,...binding};
}
function subscribe(db,owner,plateId,itemId,enabled){
  if(!editorId(plateId)||(itemId!==''&&!editorId(itemId))||typeof enabled!=='boolean')return failure(400,'library_choice','Invalid subscription.');
  const row=db.editorPlate.id.find(plateId);
  if(enabled&&(!row||(itemId&&!JSON.parse(row.items).some(i=>i.id===itemId))))return failure(404,'library_missing','The selected plate or item is unavailable.');
  const previous=db.editorReader.owner.find(owner),reader=previous?{...previous}:blank(owner);
  const choices=JSON.parse(reader.choices),at=choices.findIndex(i=>i.plateId===plateId&&i.itemId===itemId);
  if((at>=0)===enabled)return {ok:true};
  if(enabled){
    if(choices.length>=2048)return failure(409,'library_choices','The shared subscription list is full.');
    choices.push({plateId,itemId});
  }else choices.splice(at,1);
  reader.choices=JSON.stringify(choices);reader.version++;
  if(previous)db.editorReader.owner.update(reader);else db.editorReader.insert(reader);
  return {ok:true};
}
export function editorLibrary(tx,session,raw){
  const owner=seatOwner(tx,session);
  if(!owner)return failure(401,'seat_expired','Join a shared World to use its plate library.');
  if(typeof raw!=='string'||raw.length>270000)return failure(413,'library_capacity','This plate exceeds the shared geometry budget.');
  let request;try{request=JSON.parse(raw);}catch{}
  switch(request?.op){
    case 'read':return page(tx.db,owner,request.cursor,tx.sender.toHexString());
    case 'nameCommunity':return nameCommunityPlate(tx.db,owner,tx.sender.toHexString(),request);
    case 'chooseExcerpt':return chooseCommunityExcerpt(tx.db,tx.sender.toHexString(),request);
    case 'publish':return publish(tx.db,owner,request.expectedRevision,request.document);
    case 'subscribe':return subscribe(tx.db,owner,request.plateId,request.itemId,request.enabled);
    default:return failure(400,'library_action','Unknown plate library operation.');
  }
}
