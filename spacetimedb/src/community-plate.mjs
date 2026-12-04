import {editorId} from '../../plate/editor-document.js';
import {COMMUNITY_HANDLE_FEE,communityName,communityNameKey} from '../../plate/community-plate-names.js';
import {chargePlateFee} from './creator-currency.mjs';

const fail=(status,code,error)=>({status,code,error});
function changed(db){
  const catalog=db.editorCatalog.id.find(1);
  db.editorCatalog.id.update({...catalog,version:catalog.version+1n});
}
function itemVersions(doc,revision,previous=[]){
  const prior=new Map(previous),placed=new Set(doc.placements.map(p=>p.item));
  return [...placed].map(id=>[id,prior.get(id)??revision]);
}
// An old ballot cannot silently endorse a new excerpt that reuses an ID after
// deletion. Live IDs keep their endorsements across ordinary geometry edits.
export function updateCommunityItems(db,doc,revision){
  const plate=db.communityPlate?.id.find(doc.id);
  if(!plate)return;
  const items=itemVersions(doc,revision,JSON.parse(plate.items)),live=new Map(items);
  const counts=JSON.parse(plate.counts).filter(([id])=>live.has(id));
  db.communityPlate.id.update({...plate,items:JSON.stringify(items),counts:JSON.stringify(counts)});
}
function currentBallot(row,items){
  return new Map(JSON.parse(row?.items??'[]').filter(([id,since])=>items.get(id)===since));
}

export function nameCommunityPlate(db,profile,payer,request){
  const {plateId,expectedRevision}=request;
  const handle=communityName(request.handle),title=communityName(request.title);
  if(!editorId(plateId)||!handle||!title||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)
    return fail(400,'plate_name','Enter a handle and game title of 1–64 characters.');
  const source=db.editorPlate.id.find(plateId);
  if(!source)return fail(404,'plate_missing','Publish the plate before naming it.');
  if(source.owner!==profile)return fail(403,'plate_owner','Only the plate owner can change its handle.');
  const previous=db.communityPlate.id.find(plateId),handleKey=communityNameKey(handle);
  if(previous?.handle===handle && previous.title===title)return {ok:true,revision:previous.revision};
  if(expectedRevision!==(previous?.revision??0))return fail(409,'plate_revision','The name changed. Refresh the plate library.');
  const taken=db.communityPlate.handleKey.find(handleKey);
  if(taken && taken.id!==plateId)return fail(409,'plate_handle_taken','Another plate already uses that handle.');
  const revision=expectedRevision+1;
  if(!previous || previous.handle!==handle){
    const fee=chargePlateFee(db,payer,COMMUNITY_HANDLE_FEE,'community-name/'+plateId+'/'+revision);
    if(fee.error)return fee;
  }
  const row={id:plateId,handle,handleKey,title,revision,counts:previous?.counts??'[]',
    items:previous?.items??JSON.stringify(itemVersions(JSON.parse(source.document),source.revision))};
  if(previous)db.communityPlate.id.update(row);else db.communityPlate.insert(row);
  changed(db);
  return {ok:true,revision};
}

export function chooseCommunityExcerpt(db,voter,{plateId,itemId,enabled}){
  if(!editorId(plateId)||!editorId(itemId)||typeof enabled!=='boolean')return fail(400,'plate_choice','Choose a published map excerpt.');
  const plate=db.communityPlate.id.find(plateId),source=db.editorPlate.id.find(plateId);
  if(!plate||!source)return fail(404,'plate_missing','Choose a registered community plate.');
  const items=new Map(JSON.parse(plate.items)),key=voter+'/'+plateId,ballot=db.communityBallot.id.find(key),mine=currentBallot(ballot,items);
  if(mine.has(itemId)===enabled)return {ok:true};
  if(enabled && !items.has(itemId))return fail(404,'excerpt_missing','This item has no placements on the published plate.');
  const counts=new Map(JSON.parse(plate.counts));
  if(enabled){mine.set(itemId,items.get(itemId));counts.set(itemId,(counts.get(itemId)??0)+1);}
  else{mine.delete(itemId);const n=(counts.get(itemId)??1)-1;if(n)counts.set(itemId,n);else counts.delete(itemId);}
  const row={id:key,items:JSON.stringify([...mine])};
  if(ballot)db.communityBallot.id.update(row);else db.communityBallot.insert(row);
  db.communityPlate.id.update({...plate,counts:JSON.stringify([...counts])});
  changed(db);
  return {ok:true};
}

export function publishedCommunityExcerpt(plate,source,doc){
  const counts=new Map(JSON.parse(plate.counts));
  const selected=doc.items.filter(item=>counts.has(item.id));
  return {handle:plate.handle,title:plate.title,revision:plate.revision,ordinal:source.ordinal,
    counts:[...counts],
    ...(selected.length?{document:{...doc,items:selected,placements:doc.placements.filter(p=>counts.has(p.item))}}:{})};
}

export function communityExcerpt(db,voter,source,doc){
  const plate=db.communityPlate?.id.find(source.id);
  if(!plate)return undefined;
  return {...publishedCommunityExcerpt(plate,source,doc),
    choices:[...currentBallot(db.communityBallot.id.find(voter+'/'+source.id),new Map(JSON.parse(plate.items))).keys()]};
}
