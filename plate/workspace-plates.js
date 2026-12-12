import {editorId} from './editor-document.js';
import {workshopPackage,readWorkshopPackage} from './workshop-package.js';
import {workshopKey,readWorkshopHistory,workshopTravel} from './workshop-history.js';
import {validVertexDraft} from './workshop-vertex-draft.js';
import {vertexHistory,vertexTravel} from './workshop-vertex-history.js';

const object=v=>v && typeof v==='object' && !Array.isArray(v);
const only=(v,keys)=>object(v) && Object.keys(v).every(k=>keys.includes(k));
const ref=r=>only(r,['id','revision']) && editorId(r.id) && Number.isSafeInteger(r.revision) && r.revision>=0;
const directions=['undo','redo'];
const historyFields=['version','anchor',...directions];
const saved=['original','sources','vertexOwner','history','vertexDraft'];
function equal(a,b){
  if(a===b)return true;
  if(!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) && equal(a[k],b[k]));
}
function requireValid(ok){
  if(!ok)throw Error('Invalid workshop workspace record, source or edit history.');
}
function sourceFields(row){
  const {origin,original,sources,vertexOwner}=row;
  if(origin!==undefined)requireValid(ref(origin));
  if(original!==undefined)requireValid(equal(readWorkshopPackage(original).source,origin));
  if(vertexOwner!==undefined)requireValid(editorId(vertexOwner));
  if(sources===undefined)return;
  requireValid(object(sources));
  for(const [id,s] of Object.entries(sources)){
    requireValid(editorId(id) && only(s,['plate','revision','signature','refs','anchor','offset']) &&
      editorId(s.plate) && Number.isSafeInteger(s.revision) && s.revision>=0 &&
      typeof s.signature==='string' && /^\d+-[0-9a-z]+-[0-9a-z]+$/.test(s.signature) &&
      Array.isArray(s.refs) && s.refs.length>0 && s.refs.length<=512 &&
      s.refs.every(r=>only(r,['item','placement']) && editorId(r.item) && editorId(r.placement)) &&
      Object.hasOwn(s,'anchor')!==Object.hasOwn(s,'offset'));
    const xyz=s.anchor??s.offset;
    requireValid(Array.isArray(xyz) && xyz.length===3 && xyz.every(n=>Number.isInteger(n) && Math.abs(n)<=2**25));
  }
}

// Reopen every step through the normal readers. A round trip must reproduce
// the packed delta, including exact original-file bytes and item sources.
function plateHistory(row,target,checkAssets){
  const {document,history}=row;
  requireValid(only(history,historyFields) && readWorkshopHistory(history,document));
  for(const side of directions){
    let state=row;
    const back=side==='undo'?'redo':'undo';
    for(let i=history[side].length-1;i>=0;i--){
      state=workshopTravel(state,side);
      sourceFields(state);
      checkAssets(state.document);
      requireValid(equal(workshopTravel(state,back).history[side].at(-1),history[side][i]));
    }
  }
  if(target===document.id)return history;
  const copy=structuredClone(history);
  copy.anchor=workshopKey(JSON.stringify({...document,id:target}));
  for(const side of directions)for(const step of copy[side])step.id=target;
  return copy;
}
const draftKeys=['version','plateId','plateName','owner','name','vertices','faces','strip','selected',
  'plane','grid','coordinates','selectedFace','faceInput','source','target'];
function construction(stored,id,target){
  const {draftHistory,cleared,...draft}=stored;
  const valid=d=>only(d,draftKeys) && validVertexDraft(d) && d.plateId===id &&
    (!d.source || only(d.source,['placement','item','kind'])) && (!d.target || only(d.target,['placement','item']));
  requireValid(valid(draft) && (cleared===undefined || typeof cleared==='boolean'));
  // Preserve detached owner tokens and placement links. Only the default
  // plate owner changes with a Copy, including steps preceding Clear.
  const map=d=>({...d,plateId:target,owner:d.owner===id?target:d.owner});
  const result=map(stored);
  if(draftHistory===undefined)return result;
  requireValid(only(draftHistory,historyFields) && vertexHistory(draft,draftHistory)===draftHistory);
  const copy=vertexHistory(result);
  for(const side of directions){
    const back=side==='undo'?'redo':'undo';
    let state={draft,history:draftHistory,empty:cleared===true};
    for(let i=draftHistory[side].length-1;i>=0;i--){
      state=vertexTravel(state.history,state.draft,state.empty,side,valid);
      const step=draftHistory[side][i];
      requireValid(equal(vertexTravel(state.history,state.draft,state.empty,back,valid).history[side].at(-1),step));
      copy[side][i]={...step,data:map(step.data),anchor:vertexHistory(map(state.draft)).anchor};
    }
  }
  result.draftHistory=copy;
  return result;
}
function fields(from){
  return Object.fromEntries(saved.filter(k=>from[k]!==undefined).map(k=>[k,from[k]]));
}
function describe(row){
  const revision=row.revision || (row.workspaceSource?.id===row.document.id?row.workspaceSource.revision:0);
  return {plate:workshopPackage(row.document,revision,row.origin),...fields(row)};
}

// The native unit of storage and conflict review is one named plate. A mesh
// draft refers to placements in that row and cannot be installed separately.
export function plateWorkspaceOwners(workshop){
  const transfer=workshop.localTransfers;
  function read(id){
    requireValid(editorId(id));
    const row=transfer.rows().find(r=>r.document.id===id);
    if(row)return describe(row);
    const remote=workshop.published.find(r=>r.id===id);
    if(remote || workshop.documents.some(d=>d.id===id))return {occupied:id,revision:remote?.revision??null};
    return null;
  }
  function materialize(payload,id,target){
    requireValid(editorId(id) && editorId(target) && only(payload,['plate',...saved]));
    const {document,source,origin}=readWorkshopPackage(JSON.stringify(payload.plate));
    requireValid(document.id===id);
    transfer.checkAssets(document);
    const row={...fields(payload),document,origin};
    sourceFields(row);
    if(row.history!==undefined)row.history=plateHistory(row,target,transfer.checkAssets);
    if(row.vertexDraft!==undefined)row.vertexDraft=construction(row.vertexDraft,id,target);
    // A transferred source revision never authenticates a host receipt.
    row.document={...document,id:target};
    if(!origin && (target!==id || source.revision))row.origin=source;
    return {...row,authoredTurns:true,workspaceSource:source,revision:0,committed:null};
  }
  return [{
    kind:'plate',choices:['keep','copy'],
    list:()=>transfer.rows().map(({document:d,vertexDraft:v})=>({
      id:d.id,label:(v?'Plate + draft · '+(typeof v.name==='string'?v.name.slice(0,64).replace(/[\x00-\x1f]/g,' '):'')+' · ':'Plate · ')+d.name+' · '+d.id
    })),
    read,validate:(payload,id)=>{materialize(payload,id,id);},
    copyId(){
      for(let i=0;i<32;i++){
        const id=transfer.allocate();
        if(editorId(id) && read(id)===null)return id;
      }
      throw Error('Cannot allocate a distinct workshop plate ID.');
    },
    matches(actual,payload,target,id){
      return target===id && equal(actual,payload) || equal(actual,describe(materialize(payload,id,target)));
    },
    put(target,payload,expected,id){
      if(expected!==null)throw Error('A workspace cannot overwrite a local plate.');
      return transfer.append(materialize(payload,id,target));
    }
  }];
}
