import {normalizeEditorDocument} from './editor-document.js';

export const workshopStorageKey='max.tectonic-workshop.v1';
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const pose=p=>({x:p.x,y:p.y,z:p.z,turn:p.turn});
const indexed=entries=>new Map(entries.map(e=>[e.id,e]));
const fileOf=row=>({original:row?.original,origin:row?.origin,vertexOwner:row?.vertexOwner});
const reference=row=>row?.origin?{...row.origin,owner:row.vertexOwner}:null;
const sameDraft=(a,b)=>same(a?.document,b?.document) && a?.original===b?.original &&
  same(a?.origin,b?.origin) && same(a?.sources??{},b?.sources??{});

// Never pair rows by position. Parts inside a reusable item have no stable
// identity, so geometry and asset provenance travel together.
export function comparePlates(base,saved,proposal,choices={},row,change){
  if(saved.id!==proposal.id || base && base.id!==saved.id)throw Error('Plate identity mismatch.');
  const changes=[];
  function pick(key,label,original,a,b){
    if(same(a,b))return a;
    const local=!same(original,b),existing=!same(original,a),conflict=local&&existing;
    const side=conflict?Object.hasOwn(choices,key)?choices[key]:null:local?'alternative':'saved';
    changes.push({key,label,conflict,side,saved:a,alternative:b});
    return side==='alternative'?b:a;
  }
  const result={schema:1,id:saved.id};
  for(const [field,label] of [['name','Name'],['subscriptionId','Subscription'],['vertexBudget','Vertex target'],['polygonBudget','Polygon target']]){
    const value=pick(field,label,base?.[field],saved[field],proposal[field]);
    if(value!==undefined)result[field]=value;
  }
  for(const group of ['items','placements']){
    const before=indexed(base?.[group]??[]),current=indexed(saved[group]),incoming=indexed(proposal[group]);
    const label=group==='items'?'Item ':'Placement ';
    result[group]=[];
    for(const id of new Set([...current.keys(),...incoming.keys()])){
      const key=group+'/'+id,was=before.get(id),a=current.get(id),b=incoming.get(id);
      if(!was || !a || !b){
        const row=pick(key,label+id+(was?' · removal':' · addition'),was,a,b);
        if(row)result[group].push(row);
      }else if(group==='placements'){
        result[group].push({id,item:pick(key+'/item',label+id+' · source item',was.item,a.item,b.item),
          ...pick(key+'/pose',label+id+' · transform',pose(was),pose(a),pose(b))});
      }else{
        result[group].push({id,name:pick(key+'/name',label+id+' · name',was.name,a.name,b.name),
          parts:pick(key+'/parts',label+id+' · geometry and source assets',was.parts,a.parts,b.parts)});
      }
    }
  }
  if(change?.alternativeFile)
    pick('source','Imported plate source',change.baseFile,reference(row),reference(change.alternativeFile));
  if(change?.alternativeSources || change?.baseSources){
    for(const item of result.items){
      const key=item.id;
      pick('items/'+key+'/source','Item '+key+' · source',change.baseSources?.[key],
        row.sources?.[key],change.alternativeSources?.[key]);
    }
  }
  const unresolved=changes.some(c=>c.conflict && !['saved','alternative'].includes(c.side));
  return {changes,unresolved,combined:unresolved?null:normalizeEditorDocument(result)};
}

// Serialize editor commands across same-origin windows. Never hold the lock
// across a network request or a file picker. Also used by checkpoint restore.
export function withWorkshopLock(run,locks=globalThis.navigator?.locks){
  return locks?.request?locks.request(workshopStorageKey,run):run();
}

function stale(){
  throw Error('Workshop storage changed or contains unreadable records. Reopen the saved Workshop before editing.');
}
function rowsById(rows){
  if(!Array.isArray(rows))stale();
  const table=new Map();
  for(const row of rows){
    const id=row?.document?.id;
    if(!id || table.has(id))stale();
    table.set(id,row);
  }
  return table;
}
export function parseWorkshop(raw,load){
  if(raw===null)return {documents:[]};
  let data;
  try{data=JSON.parse(raw);}catch{stale();}
  if(!Array.isArray(data?.documents) || data.version!==undefined && data.version!==1)stale();
  const documents=data.documents.map(row=>{
    const loaded=load(row);
    if(!loaded)stale();
    if(row.localRevisions!==undefined){
      if(!Array.isArray(row.localRevisions))stale();
      const ids=new Set(),valid=d=>d?.id===loaded.document.id && normalizeEditorDocument(d);
      for(const change of row.localRevisions){
        if(!change?.id || ids.has(change.id) || !valid(change.alternative) ||
            change.base!==null && !valid(change.base) ||
            change.accepted!==undefined && (!valid(change.accepted)||!valid(change.saved)))stale();
        ids.add(change.id);
      }
    }
    return loaded;
  });
  return {...data,documents};
}

// A Storage adapter may itself trigger a synchronous nested save. Retain the
// completed inner packet until the outer writer has reconciled and confirmed it.
const writing=new WeakMap();
export function saveWorkshop(storage,before,documents,active,load,makeId,resolving,preserveActive=false){
  const prior=rowsById(parseWorkshop(before,load).documents),local=rowsById(documents);
  const parent=writing.get(storage),writer={nested:null};
  let current=storage.getItem(workshopStorageKey)??null,lastAttempt;
  function plan(raw){
    const data=parseWorkshop(raw,load),latest=rowsById(data.documents);
    for(const id of prior.keys())if(!latest.has(id)||!local.has(id))stale();
    const conflicts=[];
    for(const [id,proposed] of local){
      const base=prior.get(id),saved=latest.get(id);
      if(!saved || same(saved,base)){
        latest.set(id,proposed);
        continue;
      }
      if(id===resolving)throw Error('The compared plate changed. Reopen the Workshop and review the latest revision.');
      if(same(proposed,base))continue;
      const row={...saved};
      if(!sameDraft(proposed,base)){
        if(sameDraft(saved,base)){
          // A receipt or a review record can advance independently of geometry.
          // Carry the accepted document and its own edit chain together.
          if(!same(saved.vertexDraft,base?.vertexDraft))throw Error('A mesh draft changed in another window. Reopen the Workshop.');
          row.document=proposed.document;
          for(const key of ['history','authoredTurns','original','origin','vertexOwner','sources']){
            if(!same(proposed[key],base?.[key]))row[key]=proposed[key];
          }
        }
        else if(!sameDraft(proposed,saved)){
          const change={id:makeId('choice'),base:base?.document??null,alternative:proposed.document};
          if(proposed.original!==saved.original || !same(proposed.origin,saved.origin)){
            change.baseFile=reference(base);
            change.alternativeFile=fileOf(proposed);
          }
          if(!same(proposed.sources,saved.sources)){
            change.baseSources=base?.sources;
            change.alternativeSources=proposed.sources??{};
          }
          row.localRevisions=[...(saved.localRevisions??[]),change];
          conflicts.push(id);
        }
      }
      if(!same(proposed.vertexDraft,base?.vertexDraft) && !conflicts.includes(id)){
        if(!same(saved.vertexDraft,base?.vertexDraft) || !same(saved.vertexOwner,base?.vertexOwner))
          throw Error('The saved mesh draft changed. Reopen the Workshop before editing.');
        row.vertexDraft=proposed.vertexDraft;
      }
      // A publication receipt can advance the committed base without
      // replacing an edit made while the host was responding.
      if(proposed.revision>saved.revision){
        row.revision=proposed.revision;row.committed=proposed.committed;
      }
      latest.set(id,row);
    }
    // A nested editor can change selection during a workspace append.
    const selected=preserveActive?data.active??active:active;
    if(!latest.has(selected))stale();
    const rows=[...latest.values()];
    const text=JSON.stringify({...data,active:selected,documents:rows});
    return {text,rows,conflicts};
  }
  writing.set(storage,writer);
  try{
    for(;;){
      const packet=plan(current);
      if(!writer.nested && (storage.getItem(workshopStorageKey)??null)!==current)stale();
      const previous=writer.nested;
      lastAttempt=packet.text;
      storage.setItem(workshopStorageKey,lastAttempt);
      if(previous!==writer.nested){current=writer.nested;continue;}
      if(storage.getItem(workshopStorageKey)!==packet.text)throw Error('Workshop save could not be confirmed.');
      if(parent)parent.nested=packet.text;
      return packet;
    }
  }catch(error){
    if(writer.nested && storage.getItem(workshopStorageKey)===lastAttempt)storage.setItem(workshopStorageKey,writer.nested);
    throw error;
  }finally{
    if(parent)writing.set(storage,parent);else writing.delete(storage);
  }
}
