import {normalizeEditorDocument} from './editor-document.js';

export const workshopHistoryLimit=32;
export function workshopKeyWriter(){
  let a=0x811c9dc5,b=5381,length=0;
  return {
    append(text){
      length+=text.length;
      for(let i=0;i<text.length;i++){
        const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;
      }
    },
    value:()=>length+'-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36)
  };
}
export function workshopKey(text){
  const key=workshopKeyWriter();key.append(text);return key.value();
}
const signature=doc=>workshopKey(JSON.stringify(doc));

// Store unchanged immutable items and placements as indices into the adjacent
// document. Moving a mesh 32 times should not serialize 32 copies of the mesh.
function pack(rows,prior){
  const slots=new Map(rows.map((row,index)=>[row.id,index]));
  return prior.map(row=>{
    const index=slots.get(row.id);
    return index!==undefined&&JSON.stringify(rows[index])===JSON.stringify(row)?index:row;
  });
}
function step(from,to){
  return {...to,items:pack(from.items,to.items),placements:pack(from.placements,to.placements)};
}
function unpack(rows,entries){
  return entries.map(entry=>Number.isInteger(entry)?rows[entry]:entry);
}
function restore(source,delta){
  if(delta?.id!==source.id||!Array.isArray(delta.items)||!Array.isArray(delta.placements))return null;
  return normalizeEditorDocument({...delta,items:unpack(source.items,delta.items),
    placements:unpack(source.placements,delta.placements)});
}
// A packed placement can point into any adjacent snapshot. Follow indices
// through the stack rather than counting only inline placement records.
export function historyReferences(row,id){
  const result={undo:0,redo:0};
  for(const action of ['undo','redo']){
    const steps=row.history?.[action]??[];
    let placements=row.document.placements;
    for(let i=steps.length-1;i>=0;i--){
      placements=unpack(placements,steps[i].placements);
      if(placements.some(p=>p.item===id))result[action]++;
    }
  }
  return result;
}
export function readWorkshopHistory(history,doc){
  if(!doc||history?.version!==1||!Array.isArray(history.undo)||!Array.isArray(history.redo)||
      history.undo.length+history.redo.length>workshopHistoryLimit||history.anchor!==signature(doc))return;
  // A damaged or obsolete history never blocks opening a valid current draft.
  for(const steps of [history.undo,history.redo]){
    let current=doc;
    for(let i=steps.length-1;i>=0;i--){
      current=restore(current,steps[i]);
      if(!current)return;
    }
  }
  return history;
}
function updated(row,document,undo,redo){
  // The host revision and receipt stay attached to the device row.
  return {...row,document,history:{version:1,anchor:signature(document),undo,redo}};
}
// Only a reviewed change of source needs extra history. Store changed
// fields, retaining the exact bytes without copying a file on each move.
const provenance=['original','origin','vertexOwner','sources'];
function stepWithSource(from,to){
  const delta=step(from.document,to.document);
  for(const key of provenance){
    if(from[key]===to[key] || key!=='original' && JSON.stringify(from[key])===JSON.stringify(to[key]))continue;
    (delta.provenance??={})[key]=to[key]??null;
  }
  return delta;
}
export function workshopEdit(row,next,source){
  const result=source?{...row,...source,document:next}:{...row,document:next};
  const delta=stepWithSource(result,row);
  if(!delta.provenance && JSON.stringify(row.document)===JSON.stringify(next))return row;
  const undo=[...(row.history?.undo??[]),delta].slice(-workshopHistoryLimit);
  return updated(result,next,undo,[]);
}
export function workshopTravel(row,action){
  const {history,document}=row;
  const delta=history?.[action].at(-1);
  if(!delta)return row;
  const next=restore(document,delta);
  if(!next||history.anchor!==signature(document))throw Error('Workshop history no longer matches the active draft.');
  const result={...row,document:next};
  for(const key of provenance)if(Object.hasOwn(delta.provenance??{},key))
    result[key]=delta.provenance[key]??undefined;
  const inverse=stepWithSource(result,row);
  return action==='undo'?
    updated(result,next,history.undo.slice(0,-1),[...history.redo,inverse]):
    updated(result,next,[...history.undo,inverse],history.redo.slice(0,-1));
}
