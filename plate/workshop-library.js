import {normalizeEditorDocument} from './editor-document.js';
import {transformPart} from './workshop-parts.js';
import {workshopEdit,workshopKey,historyReferences} from './workshop-history.js';

// Source records belong to the device. They never alter the public editor
// schema, a host receipt, the original imported file or an existing placement.
function sourceRecord(row,rows,extra={}){
  return {plate:row.document.id,revision:row.revision,signature:workshopKey(JSON.stringify(row.document)),
    refs:rows.map(({item,id})=>({item,placement:id})),...extra};
}
function selected(row,ids){
  const rows=row.document.placements.filter(p=>ids.includes(p.id));
  if(!rows.length||rows.length!==ids.length)throw Error('Choose current placements.');
  return rows;
}
function checkOffset(v){
  if(!Array.isArray(v)||v.length!==3||!v.every(n=>Number.isInteger(n)&&Math.abs(n)<=2**25))
    throw Error('Use integer X, height and Z within ±33554432.');
}
function allocate(rows,makeId,type){
  for(let i=0;i<32;i++){
    const id=makeId(type);
    if(!rows.some(r=>r.id===id))return id;
  }
  throw Error('Cannot allocate a distinct '+type+' ID.');
}
function validated(doc){
  const next=normalizeEditorDocument(doc);
  if(!next)throw Error('Invalid geometry or plate limit. Use 1–64 characters, 256 items, 512 placements and 2048 parts at most.');
  return next;
}
export function localLibrary({own,lookup,commit,makeId,edit,draftReferences}){
  function inspectItem(id){
    const row=own(),doc=row.document,item=doc.items.find(i=>i.id===id);
    if(!item)throw Error('Local definition unavailable.');
    const count=doc.placements.filter(p=>p.item===id).length,history=historyReferences(row,id);
    return {item,count,...history,draft:draftReferences(id),source:row.sources?.[id]};
  }
  function removeItem(id){
    const {count,undo,redo,draft}=inspectItem(id);
    if(count||undo||redo||draft)throw Error('Placement, mesh draft or history still references the definition.');
    edit(doc=>{doc.items=doc.items.filter(i=>i.id!==id);});
  }
  return {inspectItem,removeItem,
    renameItem(id,name){
      inspectItem(id);
      edit(doc=>{doc.items.find(i=>i.id===id).name=name;});
    },
    extract(ids,name,anchor){
      checkOffset(anchor);
      const row=own(),rows=selected(row,ids),doc=structuredClone(row.document);
      const parts=rows.flatMap(p=>doc.items.find(i=>i.id===p.item).parts.map(a=>{
        const at=transformPart(p,a);
        return {...at,x:at.x-anchor[0],y:at.y-anchor[1],z:at.z-anchor[2]};
      }));
      const id=allocate(doc.items,makeId,'item');
      doc.items.push({id,name,parts});
      const sources={...row.sources,[id]:sourceRecord(row,rows,{anchor:[...anchor]})};
      commit(row,{...workshopEdit(row,validated(doc)),sources});
      return id;
    },
    copyTo(ids,destination,offset){
      checkOffset(offset);
      const row=own(),target=lookup(destination),rows=selected(row,ids);
      if(!target||row===target)throw Error('Choose a different local plate.');
      const doc=structuredClone(target.document),remap=new Map(),sources={...target.sources},created=[];
      const [dx,dy,dz]=offset;
      for(const p of rows){
        if(!remap.has(p.item)){
          const original=row.document.items.find(i=>i.id===p.item);
          const id=allocate(doc.items,makeId,'item');
          doc.items.push({...original,id});
          remap.set(p.item,id);
          sources[id]=sourceRecord(row,rows.filter(q=>q.item===p.item),{offset:[...offset]});
        }
        const id=allocate(doc.placements,makeId,'instance');
        doc.placements.push({...p,id,item:remap.get(p.item),x:p.x+dx,y:p.y+dy,z:p.z+dz});
        created.push(id);
      }
      commit(target,{...workshopEdit(target,validated(doc)),sources},destination);
      return created;
    }
  };
}
