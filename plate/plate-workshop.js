import {buildArcadeDistrict} from './arcade-district.js';
import {court,buildCourt} from './arcade-court.js';
import {terrainTemplate} from './terrain-templates.js';
import {worldSpace,workshopSlabs,WORLD_PLACES} from './world-landmarks.js';
import {normalizeEditorDocument,subscriptionTarget} from './editor-document.js';
import {workshopEdit,workshopHistoryLimit,workshopKey,workshopTravel,readWorkshopHistory} from './workshop-history.js';
export {workshopKey} from './workshop-history.js';
import {workshopPackage,readWorkshopPackage} from './workshop-package.js';
import {createVertexDraft} from './workshop-vertex-draft.js';
import {assemblyOperations} from './workshop-assembly.js';
import {arrange} from './workshop-selection.js';
import {localLibrary} from './workshop-library.js';
import {transformMeshes,primitiveMesh} from './workshop-mesh-transforms.js';
import {diagnosePlate} from './workshop-diagnostics.js';
import {comparePlates,parseWorkshop,saveWorkshop,withWorkshopLock,workshopStorageKey} from './workshop-revisions.js';
import {localAtlasDocument,mergeLocalAtlasPage} from './phone-atlas-import.js';
import {deliveryHouse,deliveryDrop,deliveryDropOffset} from './delivery-layout.js';
import {alignedMeshes,normalizeMesh,plateCost,validPlateBudget,joinBoxes,weldMeshes} from './editor-mesh.js';
import {physicalWorkshopPart,shapeDefaults,workshopPartBounds} from './community-workshop-geometry.js';
import {workshopSources} from './browser-workshop-geometry.js';
export {shapeDefaults} from './community-workshop-geometry.js';
import {expandWorkshopParts,rotate,transformPart} from './workshop-parts.js';
export {rotate,transformPart} from './workshop-parts.js';
import {assembleCommunity,attachToCity} from './community-assembly.js';

function uuid(prefix){
  return prefix+'-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
}
const origin=()=>({x:0,y:0,z:0,turn:0});
export function primitiveDimensions(parts){
  const part=parts[0];
  if(parts.length!==1||!part.asset.startsWith('shape/'))return null;
  const defaults=shapeDefaults[part.asset.slice(6)];
  if(!defaults)return null;
  return {size:[...(part.size??defaults.size)],...(defaults.rise?{rise:[...(part.rise??defaults.rise)]}:{})};
}
export function colorParts(parts,color){
  return parts.map(part=>{
    const p={...part};
    if(color===null){
      if(!Object.hasOwn(p,'baseColor'))return p;
      if(p.baseColor===null)delete p.color;else p.color=p.baseColor;
      delete p.baseColor;
    }else{
      if(!Number.isInteger(color)||color<0||color>0xffffff)throw Error('Select a valid tint.');
      if(!Object.hasOwn(p,'baseColor'))p.baseColor=p.color??null;
      p.color=color;
    }
    return p;
  });
}
const ordered=rows=>rows.slice().sort((a,b)=>a.name.localeCompare(b.name));
const words=s=>s.split('-').map(x=>x[0]?.toUpperCase()+x.slice(1)).join(' ');
const node=(asset,pose=origin())=>({asset,...pose});
function newPlate(name,id=uuid('plate')){return {schema:1,id,name,items:[],placements:[]};}
export function captureCourt(T,own){
  const stage=new T.Group();buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)),{workshopCatalog:true});
  for(const mesh of stage.children){
    if(mesh.userData.workshopTurn)mesh.rotation.y-=mesh.userData.workshopTurn*Math.PI/2;
  }
  const annex=new T.Group();buildArcadeDistrict(T,annex,own);
  const labels=['West driving marquee','East driving marquee','Driving bay frames','Propeller guide tower','Propeller carriage','Propeller rotor'];
  annex.children.forEach((m,i)=>{m.userData.workshopName=labels[i];});
  return [...stage.children,...annex.children];
}

export function createPieceLibrary(devices,T){
  const entries=[],assets=new Map(),sets=new Map();
  function add(id,name,parts,group){entries.push({id,name,parts,group});}
  function element(asset,name,at,group){
    const part=node(asset,{...origin(),turn:at.turn});
    add(asset,name,[part],group);assets.set(asset,{name,at,...part});return {...part,...at};
  }
  function group(id,name,parts,category){
    if(!parts.length)return;
    const base=parts[0];
    const centered=parts.map(part=>({...part,x:part.x-base.x,y:part.y-base.y,z:part.z-base.z}));
    add(id,name,centered,category);
  }
  for(const [id,props] of Object.entries(shapeDefaults))add('shape/'+id,words(id),[{...node('shape/'+id),...props}],'Primitives');
  entries.push(deliveryHouse,deliveryDrop);
  for(const plate of workshopSlabs){
    const region=plate.region??'foundations';
    const part=element('terrain/'+plate.id,plate.supercutId?plate.name:words(plate.id),{x:Math.round(plate.minX),y:Math.round(court.floor-plate.floor),z:Math.round(plate.minZ),turn:0},words(region));
    if(!sets.has(region))sets.set(region,[]);
    sets.get(region).push(part);
  }
  for(const [id,parts] of sets)group('region/'+id,words(id)+' · terrain group',parts,'Terrain groups');
  const cabinetParts=[];
  for(const d of devices){
    const parts=[];
    for(const k of ['body','glass','screen']){
      const at={x:Math.round(d.x),y:Math.round(court.floor-d.y),z:Math.round(d.z),turn:0};
      const part=element('cabinet/'+d.id+'/'+k,d.name+' · '+k,at,'Cabinet pieces');
      parts.push(part);cabinetParts.push({...part,turn:(Math.round(d.yaw/(Math.PI/2))+4)%4});
    }
    group('cabinet/'+d.id,d.name+' · cabinet',parts,'Cabinets');
  }
  group('cabinet-bank','Backup Strats cabinet banks',cabinetParts,'Cabinets');
  for(const p of WORLD_PLACES){
    if(p.districtFloor)continue;
    const parts=['body','label'].map(k=>element('landmark/'+p.id+'/'+k,p.name+' · '+k,
      {x:Math.round(p.x),y:Math.round(court.floor-p.y),z:Math.round(p.z),turn:0},'Landmark pieces'));
    group('landmark/'+p.id,p.name,parts,'Landmarks');
  }
  let catalog;
  function includeArchitecture(){
    if(!T)return;
    const resources=[],parts=[];
    for(const [i,mesh] of captureCourt(T,r=>(resources.push(r),r)).entries()){ 
      const at={x:Math.round(mesh.position.x),y:Math.round(mesh.position.y+court.floor),z:Math.round(mesh.position.z),turn:mesh.userData.workshopTurn??0};
      const category=mesh.userData.staticGround?'Aisle marking':mesh.geometry.type==='TorusGeometry'?'Arch ring':'Arcade frame';
      parts.push(element('court/'+i,mesh.userData.workshopName??category+' '+(i+1),at,'Arcade architecture'));
    }
    group('court/architecture','Backup Strats arcade architecture',parts,'Architecture groups');
    group('court/driving-bays','Driving bay marquees',parts.slice(-6,-3),'Architecture groups');
    group('court/propeller','Propeller ride tower and carriage',parts.slice(-3),'Architecture groups');
    for(const r of new Set(resources))r.dispose();
  }
  return {get entries(){if(!catalog){includeArchitecture();catalog=ordered(entries);}return catalog;},assets};
}
// The saved first-gallery architecture group was relative to court/0 at
// (390, -62). Record the five colored bays in their original wire coordinates.
const firstGalleryBayOffsets=[
  ['court/53',-1640],['court/54',-1140],['court/55',-1810],['court/56',-1470],['court/57',-1980]
];
function readWorkshopDocument(raw){
  const doc=normalizeEditorDocument(raw);
  for(const item of doc?.items??[]){
    const anchor=item.parts[0];
    if(anchor.asset!=='court/0' || anchor.x!==0 || anchor.y!==0 || anchor.z!==0 || anchor.turn!==0)continue;
    // All five must still occupy that release's exact gallery layout.
    // Individual placements have no release or source-orientation metadata.
    const bays=firstGalleryBayOffsets.map(([asset,x])=>item.parts.find(p=>
      p.asset===asset && p.x===x && p.y===0 && p.z===82 && p.turn===0));
    if(bays.every(Boolean))for(const p of bays)p.turn=1;
  }
  return doc;
}
function loadRow(row){
  const document=row?.authoredTurns?normalizeEditorDocument(row.document):readWorkshopDocument(row?.document);
  if(!document)return null;
  let committed=typeof row.committed==='string'?row.committed:null;
  if(committed && committed===workshopKey(JSON.stringify(row.document)))committed=workshopKey(JSON.stringify(document));
  return {...row,document,revision:Math.max(0,Number(row.revision)||0),committed,history:readWorkshopHistory(row.history,document)};
}
export function createWorkshop({storage,library,makeId=uuid,atlas=false}){
  let data,lastSaved;
  try{
    lastSaved=storage.getItem(workshopStorageKey)??null;
    data=parseWorkshop(lastSaved,loadRow);
  }catch(error){
    if(atlas)throw error;
    // Retain the previous read-only projection of valid geometry. Never
    // replace the original record if history or a sibling row is damaged.
    try{data=JSON.parse(lastSaved);}catch{}
    if(Array.isArray(data?.documents))data.documents=data.documents.map(loadRow).filter(Boolean)
      .map(({document,revision,committed,workspaceSource})=>({document,revision,committed,workspaceSource}));
  }
  let documents=Array.isArray(data?.documents)?data.documents:[];
  let active=documents.some(r=>r.document.id===data?.active)?data.active:documents[0]?.document.id;
  if(!atlas && !documents.length){const doc=newPlate('Tectonic plate');documents.push({document:doc,revision:0});active=doc.id;}
  let remote=[],subscriptions=[];
  const own=()=>documents.find(row=>row.document.id===active);
  // Keep the confirmed snapshot and active plate together. Publication,
  // revision review and keyboard edits all use the same version-one writer.
  function persist(resolving,rows=documents,next=active){
    const packet=saveWorkshop(storage,lastSaved,rows,next,loadRow,makeId,resolving);
    lastSaved=packet.text;documents=packet.rows;active=next;
    return !packet.conflicts.includes(next);
  }
  function commit(prior,row,next=active,resolving){
    const candidate={...row,authoredTurns:true};
    return persist(resolving,prior?documents.map(value=>value===prior?candidate:value):[...documents,candidate],next);
  }
  const openChoices=()=>own().localRevisions?.filter(c=>!c.accepted)??[];
  function choice(id){
    const row=openChoices().find(c=>c.id===id);
    if(!row)throw Error('Review the latest saved plate alternatives.');
    return row;
  }
  function checkAssets(document){
    // Architecture uses a lazy catalog. Resolve referenced assets before changing drafts.
    for(const item of document.items)for(const {asset} of item.parts){
      if(asset.startsWith('shape/'))continue;
      if(asset.startsWith('court/'))void library.entries;
      if(!library.assets.has(asset))throw Error('Missing workshop asset '+asset+'.');
    }
  }
  function importedPlate(text,choice){
    const {document,source}=readWorkshopPackage(text);
    checkAssets(document);
    const prior=documents.find(row=>row.document.id===document.id);
    const shared=remote.find(row=>row.id===document.id);
    const same=prior&&JSON.stringify(prior.document)===JSON.stringify(document);
    if(same){
      if(active!==document.id)persist(undefined,documents,document.id);
      return {status:'unchanged',document:prior.document};
    }
    const conflict=prior||shared;
    if(conflict&&!choice)return {status:'conflict',document,local:prior?.document,shared:shared?.name};
    if(choice==='keep')return {status:'kept',document:own().document};
    if(choice==='fork'){
      document.id=makeId('plate');
      document.name=document.name.slice(0,57)+' (fork)';
      if(!normalizeEditorDocument(document)||documents.some(row=>row.document.id===document.id)||
          remote.some(row=>row.id===document.id))throw Error('Cannot allocate a new workshop plate ID.');
    }else if(choice==='replace'){
      if(!prior)throw Error('No local draft available for replacement.');
    }else if(choice)throw Error('Unknown workshop import choice.');

    const replaced=choice==='replace'?prior:null;
    // A file is evidence of its source, never proof of ownership or a host
    // receipt. A replacement keeps the device's real host baseline.
    commit(replaced,{...replaced,history:undefined,sources:undefined,document,revision:replaced?.revision??0,committed:replaced?.committed??null,
      ...(replaced?{vertexOwner:uuid('owner'),vertexDraft:replaced.vertexDraft}:{}),
      original:text,origin:source},document.id);
    return {status:choice==='fork'?'forked':replaced?'replaced':'imported',document};
  }
  function projectedDocuments(){
    const rows=documents.filter(row=>!row.workspaceSource),localIds=new Set(rows.map(row=>row.document.id));
    for(const row of remote)if(row.document&&!localIds.has(row.id)){
      const document=readWorkshopDocument(row.document);
      if(document)rows.push({document,revision:row.revision});
    }
    for(const row of remote){
      const meta=row.community,document=readWorkshopDocument(meta?.document);
      if(document)rows.push({document,revision:row.revision,
        community:{title:meta.title,ordinal:meta.ordinal,handle:meta.handle}});
    }
    return rows.filter(row=>row.document.placements.length);
  }
  function edit(fn,consume){
    const row=own(),before=row.document,copy=structuredClone(before);
    const result=fn(copy),validated=normalizeEditorDocument(copy);
    if(!validated)throw Error(diagnosePlate(copy)?.message??'Plate limits exceeded or an item has invalid dimensions.');
    const next=workshopEdit(row,validated);
    // Consume only the exact row supplied by the draft owner, in the same
    // transaction as the validated edit. A no-op replacement still consumes.
    if(consume){
      if(consume!==row)throw Error('The mesh draft changed. Reopen vertex construction.');
      commit(row,{...next,vertexDraft:undefined});
    }else if(next!==row)commit(row,next);
    return result;
  }
  function travel(action){
    const row=own(),next=workshopTravel(row,action);
    if(next!==row)commit(row,next);
  }
  function itemFor(doc,name,parts){
    const signature=JSON.stringify(parts);
    const prior=doc.items.find(i=>i.name===name&&JSON.stringify(i.parts)===signature);
    if(prior)return prior;
    const item={id:makeId('item'),name,parts:structuredClone(parts)};doc.items.push(item);return item;
  }
  function placeItem(doc,entry,pose){
    const local=doc.items.find(i=>entry.id===doc.id+'/'+i.id&&i.name===entry.name&&JSON.stringify(i.parts)===JSON.stringify(entry.parts));
    const item=local??itemFor(doc,entry.name,entry.parts),id=makeId('instance');
    doc.placements.push({...pose,id,item:item.id});return id;
  }
  function mutatePlaced(ids,action,consume){
    return edit(doc=>{
      const selected=doc.placements.filter(p=>ids.includes(p.id));
      if(!selected.length||selected.length!==ids.length)throw Error('Select placed pieces. The selection changed.');
      return action(doc,selected);
    },consume);
  }
  // The workspace reads confirmed saves, never a failed in-memory draft.
  // Keep its additions off the current editor and the live world projection.
  function retained(){
    const raw=storage.getItem(workshopStorageKey)??null;
    const saved=parseWorkshop(raw,loadRow);
    const ids=new Set(saved.documents.map(r=>r.document.id));
    if(ids.size!==saved.documents.length || lastSaved!==null && documents.some(r=>!ids.has(r.document.id)))
      throw Error('Workshop storage changed. Reopen the saved Workshop.');
    return {raw,rows:saved.documents};
  }
  const localTransfers={
    checkAssets,
    allocate:()=>makeId('plate'),
    rows:()=>retained().rows,
    append(row){
      // Reject the lock callback as a promise even for synchronous quota failures.
      return withWorkshopLock(async()=>{
        if(!row?.workspaceSource || row.authoredTurns!==true || row.revision!==0 ||
            row.committed!==null || row.localRevisions!==undefined)
          throw Error('Expected a staged workshop plate without a host receipt or local reviews.');
        const {document,origin:workspaceSource}=workshopPackage(row.document,0,row.workspaceSource);
        checkAssets(document);
        const {raw}=retained(),id=document.id;
        // Keep unrelated rows in their original form, including extension
        // fields and obsolete history that the editor reads defensively.
        const checked=r=>loadRow(r)&&r;
        const current=parseWorkshop(raw,checked),rows=current.documents;
        if(rows.some(r=>r.document.id===id)||documents.some(r=>r.document.id===id)||remote.some(r=>r.id===id))
          throw Error('The workshop destination changed. Review the workspace again.');
        if(!rows.length)rows.push(...documents);
        saveWorkshop(storage,raw,[...rows,{...row,document,workspaceSource}],current.active??active,checked,makeId,id,true);
      });
    }
  };
  const workshop={
    localTransfers,library,get document(){return own().document;},get revision(){return own().revision;},get canUndo(){return this.undoDepth>0;},
    get canRedo(){return this.redoDepth>0;},
    get undoDepth(){return own().history?.undo.length??0;},
    get redoDepth(){return own().history?.redo.length??0;},
    historyLimit:workshopHistoryLimit,
    get documents(){return documents.map(r=>r.document);},get published(){return remote;},get subscriptions(){return subscriptions;},
    // A native support owns a normal Workshop document. Its identity is
    // independent of the active menu row, even for IDs outside editorId.
    editAttachment(plateId,change){
      const prior=documents.find(row=>row.nativePlate===plateId);
      const row=prior??{nativePlate:plateId,document:newPlate(plateId.slice(0,64)),revision:0};
      const draft=structuredClone(row.document);
      change(draft);
      const next=normalizeEditorDocument(draft);
      if(!next || next.id!==row.document.id)throw Error('Invalid Workshop geometry or placement.');
      if(!commit(prior,workshopEdit(row,next),next.id))throw Error('Workshop attachment changed.');
    },
    newPlate(name,id){const doc=normalizeEditorDocument(newPlate(name,id));if(!doc)throw Error('Enter a plate name of 1–64 characters.');
      if(documents.some(r=>r.document.id===doc.id)){persist(undefined,documents,doc.id);return;}
      commit(null,{document:doc,revision:0},doc.id);
    },
    select(id){if(documents.some(r=>r.document.id===id))persist(undefined,documents,id);},
    exportPlate(id=active){
      const row=documents.find(row=>row.document.id===id);
      if(!row)throw Error('Missing local workshop plate '+id+'.');
      return workshopPackage(row.document,row.revision,row.origin);
    },
    get originalPlate(){return own().original??null;},
    importPlate:importedPlate,
    reload(){
      const raw=storage.getItem(workshopStorageKey)??null;
      if(raw===lastSaved)return false;
      const data=parseWorkshop(raw,loadRow);
      if(!data.documents.length || new Set(data.documents.map(r=>r.document.id)).size!==data.documents.length)
        throw Error('Workshop save missing or ambiguous. The current editor remains open.');
      documents=data.documents;lastSaved=raw;
      if(!own())active=documents.find(r=>r.document.id===data.active)?.document.id??documents[0].document.id;
      return true;
    },
    get alternatives(){return structuredClone(openChoices());},
    get resolutions(){return structuredClone(own().localRevisions?.filter(c=>c.accepted)??[]);},
    compare(id,choices){
      const change=choice(id);
      return structuredClone(comparePlates(change.base,own().document,change.alternative,choices,own(),change));
    },
    resolve(id,use,choices={}){
      const row=own(),before=row.document,oldChoices=row.localRevisions,change=choice(id);
      const review=comparePlates(change.base,before,change.alternative,choices,row,change);
      const selected=use==='saved'?before:use==='alternative'?change.alternative:use==='combine'?review.combined:null;
      const accepted=normalizeEditorDocument(selected);
      if(!accepted || accepted.id!==active)throw Error('Choose valid changes for every conflict and keep all placement sources.');
      const take=key=>use==='alternative' || use==='combine' && review.changes.some(c=>c.key===key && c.side==='alternative');
      const source={};
      if(change.alternativeFile && take('source')){
        const {original,origin,vertexOwner}=change.alternativeFile;
        Object.assign(source,{original,origin,vertexOwner});
      }
      if(use!=='saved' && change.alternativeSources){
        const sources={...row.sources};
        for(const item of accepted.items){
          if(!take('items/'+item.id+'/source'))continue;
          if(Object.hasOwn(change.alternativeSources,item.id))sources[item.id]=change.alternativeSources[item.id];
          else delete sources[item.id];
        }
        source.sources=sources;
      }
      const next=workshopEdit(row,accepted,source);
      const localRevisions=oldChoices.map(c=>c!==change?c:{...c,saved:before,accepted,use,choices:structuredClone(choices)});
      commit(row,{...next,localRevisions},active,active);
    },
    importPhoneAtlas(source){
      const doc=localAtlasDocument(source),prior=documents.find(row=>row.document.id===doc.id);
      const merged=mergeLocalAtlasPage(prior?.document,doc);
      const row=prior?.document===merged?prior:{revision:0,...prior,document:merged,history:undefined};
      commit(prior,row,doc.id);
      return merged;
    },
    rename(name){edit(d=>{d.name=name;});},
    budget(){return plateCost(own().document);},
    setBudget(n,polygons=plateCost(own().document).polygonLimit){
      if(!validPlateBudget(n))throw Error('Enter a target from 3 to 65536 vertices.');
      if(!Number.isInteger(polygons)||polygons<1||polygons>65536)throw Error('Enter a target from 1 to 65536 polygons.');
      edit(d=>{d.vertexBudget=n;d.polygonBudget=polygons;});
    },
    placeMesh(name,source,pose,color,consume){
      const mesh=normalizeMesh(source);
      if(!mesh)throw Error('Each triangle needs three distinct, non-collinear vertices. Use at most 512 vertices and faces.');
      return edit(d=>placeItem(d,{name,parts:[{asset:'shape/mesh',...origin(),color,mesh}]},pose),consume);
    },
    attachDetail(ids,source,consume){
      const detail=normalizeMesh(source);
      if(!detail)throw Error('Complete a valid detail mesh first.');
      return mutatePlaced(ids,(doc,selected)=>{
        const p=selected[0],item=doc.items.find(i=>i.id===p.item),base=item.parts[0];
        if(selected.length!==1||item.parts.length!==1||!base.mesh)throw Error('Select one vertex mesh as the physical base.');
        if(!alignedMeshes(base.mesh,detail))throw Error('The detail must share all six local bounds with the physical base.');
        p.item=itemFor(doc,item.name,[{...base,detail}]).id;
        return p.id;
      },consume);
    },
    replaceMesh(ids,source,consume){
      const mesh=normalizeMesh(source);if(!mesh)throw Error('Complete a valid base mesh first.');
      return mutatePlaced(ids,(doc,selected)=>{
        const p=selected[0],item=doc.items.find(i=>i.id===p.item),base=item.parts[0];
        if(selected.length!==1||item.parts.length!==1||!base.mesh)throw Error('Select one vertex mesh to update.');
        if(base.detail&&!alignedMeshes(mesh,base.detail))throw Error('Preserve the bounds of the attached detail.');
        p.item=itemFor(doc,item.name,[{...base,mesh}]).id;return p.id;
      },consume);
    },
    optimize(ids,name){return mutatePlaced(ids,(doc,selected)=>{
      const base=selected[0],parts=selected.flatMap(p=>doc.items.find(i=>i.id===p.item).parts.map(a=>transformPart(p,a)));
      const joined=joinBoxes(parts,rotate,shapeDefaults.box.size),welded=weldMeshes(joined.parts,rotate);
      if(!(joined.removed||welded.removed))throw Error('No shared mesh vertices or matching full box faces in the selection.');
      const local=welded.parts.map(p=>({...p,x:p.x-base.x,y:p.y-base.y,z:p.z-base.z}));
      const item=itemFor(doc,name,local);doc.placements=doc.placements.filter(p=>!ids.includes(p.id));
      doc.placements.push({...base,item:item.id,turn:0});
      return base.id;
    });},
    subscribePlate(target){
      if(!subscriptionTarget(target))throw Error('Enter a plate ID, resource or cause of 1–80 characters.');
      edit(d=>{d.subscriptionId=target.trim();});
    },
    commitments(){
      const sources=new Map(remote.map(row=>[row.id,{id:row.id,name:row.name,
        subscriptionId:row.subscriptionId??row.document?.subscriptionId??row.id}]));
      for(const {document:d} of documents)sources.set(d.id,{id:d.id,name:d.name,subscriptionId:d.subscriptionId??d.id});
      return [...sources.values()];
    },
    entries(){
      const list=[...library.entries];
      for(const row of documents)for(const it of row.document.items)list.push({...it,id:row.document.id+'/'+it.id,group:row.document.name});
      for(const row of remote)if(!documents.some(d=>d.document.id===row.id))for(const it of readWorkshopDocument(row.document)?.items??[])
        list.push({...it,id:row.id+'/'+it.id,group:row.name});
      return list;
    },
    place(entry,pose){
      return edit(doc=>placeItem(doc,entry,pose));
    },
    placeDeliveryExercise(pose){
      return edit(doc=>{
        const houseId=placeItem(doc,deliveryHouse,pose);
        const dropPose=transformPart(pose,deliveryDropOffset);
        const dropId=placeItem(doc,deliveryDrop,dropPose);
        return {houseId,dropId,dropPose};
      });
    },
    ...assemblyOperations(mutatePlaced,makeId),
    ...localLibrary({own,lookup:id=>documents.find(d=>d.document.id===id),commit,makeId,edit,
      draftReferences:id=>workshop.vertexDraft.references(id)}),
    arrange(ids,axis,mode){return mutatePlaced(ids,(doc,rows)=>arrange(doc,rows,axis,mode));},
    replaceInstances(ids,itemId){return mutatePlaced(ids,(doc,rows)=>{
      if(!doc.items.some(item=>item.id===itemId))throw Error('Select a definition from the active plate.');
      for(const p of rows)p.item=itemId;
    });},
    transformMesh(ids,parameters){return mutatePlaced(ids,(doc,rows)=>{
      const p=rows[0],item=doc.items.find(i=>i.id===p.item);
      if(rows.length!==1||item.parts.length!==1)throw Error('Select a single mesh.');
      const transformed=transformMeshes(item.parts[0],parameters);
      p.item=itemFor(doc,item.name,[transformed]).id;
      return p.id;
    });},
    convertPrimitive(ids){return mutatePlaced(ids,(doc,rows)=>{
      const p=rows[0],item=doc.items.find(i=>i.id===p.item);
      if(rows.length!==1||item.parts.length!==1)throw Error('Select one box or ramp.');
      const part=primitiveMesh(item.parts[0]);
      p.item=itemFor(doc,item.name,[part]).id;
      return p.id;
    });},
    resize(ids,size,rise){return mutatePlaced(ids,(doc,selected)=>{
      if(ids.length!==1||selected.length!==1)throw Error('Select one placement to resize.');
      const p=selected[0],item=doc.items.find(i=>i.id===p.item);
      if(item.parts.length!==1)throw Error('Ungroup pieces before resizing.');
      const current=primitiveDimensions(item.parts);
      if(!current)throw Error('Resize supports a box, ramp, sphere or column.');
      if(!Array.isArray(size))throw Error('Enter width, height and depth.');
      if(rise!==undefined&&(!current.rise||!Array.isArray(rise)))throw Error('Only ramps accept X and Z rise.');
      const same=(a,b)=>a.length===b.length&&b.every((value,i)=>a[i]===value);
      // Accepting the displayed defaults must not fork an item or consume Undo.
      if(same(size,current.size)&&(rise===undefined||same(rise,current.rise)))return p.id;
      const part={...item.parts[0],size:[...size],...(rise===undefined?{}:{rise:[...rise]})};
      if(own().sources?.[item.id]||doc.placements.some(other=>other!==p&&other.item===item.id)){
        p.item=itemFor(doc,item.name,[part]).id;
      }else item.parts[0]=part;
      return p.id;
    });},
    recolor(ids,color){return mutatePlaced(ids,(doc,placed)=>{
      for(const p of placed){
        const previous=doc.items.find(item=>item.id===p.item);
        const parts=colorParts(previous.parts,color);
        p.item=itemFor(doc,previous.name,parts).id;
      }
      return placed.map(p=>p.id);
    });},
    remove(ids){mutatePlaced(ids,doc=>{doc.placements=doc.placements.filter(p=>!ids.includes(p.id));});},
    compile(ids,name){return mutatePlaced(ids,(doc,selected)=>{
      const base=selected[0],parts=selected.flatMap(p=>doc.items.find(i=>i.id===p.item).parts.map(a=>transformPart(p,a)));
      const item=itemFor(doc,name,parts.map(p=>({...p,x:p.x-base.x,y:p.y-base.y,z:p.z-base.z})));
      doc.placements=doc.placements.filter(p=>!ids.includes(p.id));
      const id=makeId('instance');doc.placements.push({id,item:item.id,x:base.x,y:base.y,z:base.z,turn:0});return id;
    });},
    decompile(ids){return mutatePlaced(ids,(doc,selected)=>{
      const expanded=[];
      for(const p of selected){
        const it=doc.items.find(i=>i.id===p.item);
        if(it.parts.length===1)continue;
        doc.placements=doc.placements.filter(q=>q.id!==p.id);
        for(const part of it.parts){
          const local={...part,...origin()},name=library.assets.get(part.asset)?.name??words(part.asset.split('/').at(-1));
          const child=itemFor(doc,name,[local]),at=transformPart(p,part),id=makeId('instance');
          doc.placements.push({id,item:child.id,x:at.x,y:at.y,z:at.z,turn:at.turn});expanded.push(id);
        }
      }
      if(!expanded.length)throw Error('The selected pieces are already primitives.');return expanded;
    });},
    undo(){travel('undo');},
    redo(){travel('redo');},
    replaceRemote(snapshot){
      const next=snapshot?.plates??[],before=documents;
      documents=documents.map(row=>({...row}));
      let modified=false;
      for(const published of next){
        if(!published.owned)continue;
        const doc=readWorkshopDocument(published.document);
        if(!doc)continue;
        const row=documents.find(r=>r.document.id===doc.id),signature=workshopKey(JSON.stringify(doc));
        if(!row){documents.push({document:doc,revision:published.revision,committed:signature});modified=true;continue;}
        if(row.revision>=published.revision)continue;
        const current=workshopKey(JSON.stringify(row.document));
        if(current===signature||current===row.committed){
          if(current!==signature){row.history=undefined;row.vertexOwner=uuid('owner');row.sources=undefined;}
          row.document=doc;row.revision=published.revision;row.committed=signature;modified=true;
        }
      }
      if(modified){
        try{persist();}catch(error){documents=before;throw error;}
      }else documents=before;
      remote=next;subscriptions=snapshot?.subscriptions??[];
    },
    async publish(network,expectedRevision){
      const sent=own().document,base=own().revision;
      const receipt=await network.publish(sent,expectedRevision);
      if(sent.subscriptionId!==undefined&&receipt.subscriptionId!==sent.subscriptionId)
        throw Error('Plate geometry published. This host did not confirm the whole-plate subscription. The choice is saved locally.');
      const committed=workshopKey(JSON.stringify(sent));
      // Edits replace the document object. The host acknowledged only the
      // snapshot sent above, even if this plate changed while waiting.
      return withWorkshopLock(()=>{
        const find=()=>documents.find(r=>r.document.id===sent.id),row=find();
        if(row.revision===base || receipt.revision>row.revision){
          const index=documents.indexOf(row);
          documents[index]={...row,revision:receipt.revision,committed};
          try{persist();}catch(error){documents[index]=row;throw error;}
        }
        return {name:sent.name,hasLaterEdits:workshopKey(JSON.stringify(find().document))!==committed};
      });
    },
    projected(){
      return projectedDocuments().flatMap(row=>expandWorkshopParts(row.document,row.community));
    },
    projectedPackages(){
      return projectedDocuments().map(({document,revision,origin,community})=>({
        packet:workshopPackage(document,revision,origin),...(community?{community}:{})
      }));
    }
  };
  workshop.vertexDraft=createVertexDraft(workshop,own,(row,vertexDraft)=>commit(row,{...row,vertexDraft}));
  return workshop;
}
// Only immutable local parts can be prepared before the current city layout
// is known. Keep all derived data off saved documents and network payloads.
const preparedContacts=new WeakMap();

function* collectContacts(parts,devices,layout,local){
  const source=new Map(worldSpace.plates.map(p=>[p.id,p]));
  const placed=local?.placed.slice()??[],solids=local?.solids.slice()??[];
  const roundSolids=local?.roundSolids.slice()??[],cabinets=local?.cabinets.slice()??[];
  const sources=workshopSources(devices);
  let minX=local?.minX??Infinity,width=local?.width??-Infinity;
  let minZ=local?.minZ??Infinity,maxZ=local?.maxZ??-Infinity;
  function include(body,dx=0,dz=0){
    minX=Math.min(minX,dx+(body.minX??body.x-body.halfWidth));
    width=Math.max(width,dx+(body.maxX??body.x+body.halfWidth));
    minZ=Math.min(minZ,dz+(body.minZ??body.z-body.halfDepth));
    maxZ=Math.max(maxZ,dz+(body.maxZ??body.z+body.halfDepth));
  }
  for(const part of parts){
    if(local && !part.community)continue;
    const collections=part.travel||part.plateId?[placed,solids,roundSolids,cabinets]:null;
    const offsets=collections?.map(rows=>rows.length);
    const [type,id,layer]=part.asset.split('/');
    const geometry=physicalWorkshopPart(part,court.floor,sources);
    for(const slab of geometry.plates){
      const terrain=type==='terrain'?(source.get(id)??terrainTemplate(id)):null;
      slab.region='workshop-'+part.plateId;
      slab.color=part.color??terrain?.color??shapeDefaults[id]?.color??0x576a73;
      if(terrain?.supercutId)Object.assign(slab,{supercutId:terrain.supercutId,gameId:terrain.gameId,sourceRoom:terrain.sourceRoom});
      placed.push(slab);
    }
    solids.push(...geometry.solids);
    roundSolids.push(...geometry.roundSolids);
    if(type==='cabinet' && layer==='body'){
      const device=devices.find(d=>d.id===id);
      if(device)cabinets.push({...device,...(part.color!==undefined?{color:part.color}:{}),x:part.x,y:court.floor-part.y,
        z:part.z,yaw:part.turn*Math.PI/2,normalX:rotate(0,1,part.turn)[0],normalZ:rotate(0,1,part.turn)[1]});
    }
    if(collections)collections.forEach((rows,index)=>{
      for(let i=offsets[index];i<rows.length;i++){
        if(part.plateId)rows[i].workshop=part.plateId;
        if(!part.travel)continue;
        rows[i].drifting=true;rows[i].cityId=part.travel.city.id;
        attachToCity(rows[i],part.travel);
      }
    });
    for(const row of geometry.plates)include(row);
    for(const row of geometry.roundSolids)include(row);
    if(part.travel)for(const rows of [geometry.plates,geometry.solids,geometry.roundSolids])for(const row of rows){
      const city=layout.drifts?.get(row.cityId)?.place;
      if(city?.driftTarget)include(row,city.driftTarget.x-city.x,city.driftTarget.z-city.z);
    }
    yield;
  }
  return {placed,solids,roundSolids,cabinets,minX,width,minZ,maxZ};
}

export function* prepareWorkshopContacts(parts,devices){
  if(parts.some(part=>part.travel))return;
  const local=parts.filter(part=>!part.community);
  if(local.length)preparedContacts.set(parts,yield* collectContacts(local,devices,null,null));
}

export function composeWorkshop(base,parts,library,devices,signature){
  if(!parts.length)return base;
  const layout=base??{places:WORLD_PLACES,space:worldSpace,signature:'courtyard'};
  const local=preparedContacts.get(parts),attached=parts.some(p=>p.community);
  if(attached){
    const sources=workshopSources(devices);
    parts=assembleCommunity(parts,layout.places,part=>workshopPartBounds(part,sources));
  }
  let contacts=local;
  if(!local || attached){
    const job=collectContacts(parts,devices,layout,local);
    let step;do{step=job.next();}while(!step.done);
    contacts=step.value;
  }
  const {placed,solids,roundSolids,cabinets,minX,width,minZ,maxZ}=contacts;
  const space={...layout.space,plates:layout.space.plates.concat(placed),solids:layout.space.solids.concat(solids)};
  if(roundSolids.length)space.roundSolids=(space.roundSolids??[]).concat(roundSolids);
  if(placed.length || roundSolids.length || minX!==Infinity){
    space.minX=Math.min(space.minX,minX);space.width=Math.max(space.width,width);
    space.minZ=Math.min(space.minZ,minZ);space.maxZ=Math.max(space.maxZ,maxZ);
  }
  return {...layout,space,signature:layout.signature+';workshop:'+signature,workshopParts:parts,workshopDevices:cabinets,
    workshopDrifting:parts.some(p=>p.travel)};
}
