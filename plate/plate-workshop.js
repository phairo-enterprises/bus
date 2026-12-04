import {buildArcadeDistrict} from './arcade-district.js';
import {court,buildCourt} from './arcade-court.js';
import {terrainTemplate} from './courtyard-stream.js';
import {worldSpace,workshopSlabs,WORLD_PLACES,landmarkSolids} from './world-landmarks.js';
import {normalizeEditorDocument,subscriptionTarget} from './editor-document.js';
import {localAtlasDocument,mergeLocalAtlasPage} from './phone-atlas-import.js';
import {deliveryHouse,deliveryDrop,deliveryDropOffset} from './delivery-layout.js';
import {alignedMeshes,normalizeMesh,plateCost,validPlateBudget,joinBoxes,weldMeshes} from './editor-mesh.js';
import {triangleCollider} from './editor-face-contact.js';
import {assembleCommunity,attachToCity} from './community-assembly.js';

function uuid(prefix){
  return prefix+'-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
}
export function workshopKey(text){
  let a=0x811c9dc5,b=5381;
  for(let i=0;i<text.length;i++){
    const c=text.charCodeAt(i);a=Math.imul(a^c,16777619);b=Math.imul(b,33)^c;
  }
  return text.length+'-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}
const origin=()=>({x:0,y:0,z:0,turn:0});
export const shapeDefaults={box:{size:[116,24,87],color:0x637b8a},ramp:{size:[174,18,87],rise:[58,0],color:0x758c77},
  sphere:{size:[45,45,45],color:0x9bf5d8},column:{size:[44,87,44],color:0xb78768}};
export function rotate(x,z,q){
  switch(q&3){case 1:return [z,-x];case 2:return [-x,-z];case 3:return [-z,x];default:return [x,z];}
}
export function transformPart(parent,part){
  const [x,z]=rotate(part.x,part.z,parent.turn);
  return {...part,x:parent.x+x,y:parent.y+part.y,z:parent.z+z,turn:(parent.turn+part.turn)&3};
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
  const stage=new T.Group();buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)));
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
function setLocal(storage,key,value){
  const raw=JSON.stringify(value);
  storage.setItem(key,raw);
}
const key='max.tectonic-workshop.v1';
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
export function createWorkshop({storage,library,makeId=uuid}){
  let data;
  try{data=JSON.parse(storage.getItem(key));}catch{}
  const documents=(Array.isArray(data?.documents)?data.documents:[]).map(row=>{
    const document=readWorkshopDocument(row.document);
    let committed=typeof row.committed==='string'?row.committed:null;
    if(document && committed && committed===workshopKey(JSON.stringify(row.document)))committed=workshopKey(JSON.stringify(document));
    return {document,revision:Math.max(0,Number(row.revision)||0),committed};
  }).filter(row=>row.document);
  let active=documents.some(r=>r.document.id===data?.active)?data.active:documents[0]?.document.id;
  if(!documents.length){const doc=newPlate('Tectonic plate');documents.push({document:doc,revision:0});active=doc.id;}
  let remote=[],subscriptions=[],undo=null;
  const own=()=>documents.find(row=>row.document.id===active);
  function persist(){setLocal(storage,key,{active,documents});}
  function edit(fn){
    const row=own(),before=row.document,copy=structuredClone(before);
    const result=fn(copy),validated=normalizeEditorDocument(copy);
    if(!validated)throw Error('Plate limits exceeded or an item has invalid dimensions.');
    const cost=plateCost(validated),previous=plateCost(before);
    if(cost.vertices>cost.limit&&(cost.vertices>previous.vertices||cost.limit<previous.limit))
      throw Error('This edit uses '+cost.vertices+' base vertices. The plate allowance is '+cost.limit+'.');
    if(cost.polygons>cost.polygonLimit&&(cost.polygons>previous.polygons||cost.polygonLimit<previous.polygonLimit))
      throw Error('This edit uses '+cost.polygons+' base polygons. The polygon allowance is '+cost.polygonLimit+'.');
    row.document=validated;
    try{persist();}catch(error){row.document=before;throw error;}
    undo={plate:active,document:before};return result;
  }
  function itemFor(doc,name,parts){
    const signature=JSON.stringify(parts);
    const prior=doc.items.find(i=>i.name===name&&JSON.stringify(i.parts)===signature);
    if(prior)return prior;
    const item={id:makeId('item'),name,parts:structuredClone(parts)};doc.items.push(item);return item;
  }
  function placeItem(doc,entry,pose){
    const item=itemFor(doc,entry.name,entry.parts),id=makeId('instance');
    doc.placements.push({...pose,id,item:item.id});return id;
  }
  function mutatePlaced(ids,action){
    return edit(doc=>{
      const selected=doc.placements.filter(p=>ids.includes(p.id));
      if(!selected.length)throw Error('Select placed pieces.');
      return action(doc,selected);
    });
  }
  return {
    library,get document(){return own().document;},get revision(){return own().revision;},get canUndo(){return undo?.plate===active;},
    get documents(){return documents.map(r=>r.document);},get published(){return remote;},get subscriptions(){return subscriptions;},
    newPlate(name,id){const doc=normalizeEditorDocument(newPlate(name,id));if(!doc)throw Error('Enter a plate name of 1–64 characters.');
      if(documents.some(r=>r.document.id===doc.id)){active=doc.id;return;}
      const was=active;documents.push({document:doc,revision:0});active=doc.id;
      try{persist();}catch(e){documents.pop();active=was;throw e;}
      undo=null;},
    select(id){if(documents.some(r=>r.document.id===id)){active=id;persist();}},
    importPhoneAtlas(source){
      const doc=localAtlasDocument(source),prior=documents.find(row=>row.document.id===doc.id);
      const old=prior?.document,merged=mergeLocalAtlasPage(old,doc),was=active;
      if(prior)prior.document=merged;else documents.push({document:merged,revision:0});
      active=doc.id;
      try{persist();}catch(error){if(prior)prior.document=old;else documents.pop();active=was;throw error;}
      undo=null;
      return merged;
    },
    rename(name){edit(d=>{d.name=name;});},
    budget(){return plateCost(own().document);},
    setBudget(n,polygons=plateCost(own().document).polygonLimit){
      if(!validPlateBudget(n))throw Error('Enter a plate allowance from 3 to 65536 vertices.');
      if(!Number.isInteger(polygons)||polygons<1||polygons>65536)throw Error('Enter a plate allowance from 1 to 65536 polygons.');
      edit(d=>{d.vertexBudget=n;d.polygonBudget=polygons;});
    },
    placeMesh(name,source,pose,color){
      const mesh=normalizeMesh(source);
      if(!mesh)throw Error('Each triangle needs three distinct, non-collinear vertices. Use at most 512 vertices and faces.');
      return edit(d=>placeItem(d,{name,parts:[{asset:'shape/mesh',...origin(),color,mesh}]},pose));
    },
    attachDetail(ids,source){
      const detail=normalizeMesh(source);
      if(!detail)throw Error('Complete a valid detail mesh first.');
      return mutatePlaced(ids,(doc,selected)=>{
        const p=selected[0],item=doc.items.find(i=>i.id===p.item),base=item.parts[0];
        if(selected.length!==1||item.parts.length!==1||!base.mesh)throw Error('Select one vertex mesh as the physical base.');
        if(!alignedMeshes(base.mesh,detail))throw Error('The detail must share all six local bounds with the physical base.');
        p.item=itemFor(doc,item.name,[{...base,detail}]).id;
        return p.id;
      });
    },
    replaceMesh(ids,source){
      const mesh=normalizeMesh(source);if(!mesh)throw Error('Complete a valid base mesh first.');
      return mutatePlaced(ids,(doc,selected)=>{
        const p=selected[0],item=doc.items.find(i=>i.id===p.item),base=item.parts[0];
        if(selected.length!==1||item.parts.length!==1||!base.mesh)throw Error('Select one vertex mesh to update.');
        if(base.detail&&!alignedMeshes(mesh,base.detail))throw Error('Preserve the bounds of the attached detail.');
        p.item=itemFor(doc,item.name,[{...base,mesh}]).id;return p.id;
      });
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
    move(ids,pose){return mutatePlaced(ids,(doc,parts)=>{
      const base=parts[0],old={...base},q=(pose.turn-old.turn+4)%4;
      for(const p of parts){const [x,z]=rotate(p.x-old.x,p.z-old.z,q);Object.assign(p,{x:pose.x+x,y:pose.y+p.y-old.y,z:pose.z+z,turn:(p.turn+q)&3});}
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
    undo(){if(undo?.plate!==active)return;const old=own().document;own().document=undo.document;
      try{persist();}catch(e){own().document=old;throw e;}undo=null;},
    replaceRemote(snapshot){
      remote=snapshot?.plates??[];subscriptions=snapshot?.subscriptions??[];
      let modified=false;
      for(const published of remote){
        if(!published.owned)continue;
        const doc=readWorkshopDocument(published.document);
        if(!doc)continue;
        const row=documents.find(r=>r.document.id===doc.id),signature=workshopKey(JSON.stringify(doc));
        if(!row){documents.push({document:doc,revision:published.revision,committed:signature});modified=true;continue;}
        if(row.revision===published.revision)continue;
        const current=workshopKey(JSON.stringify(row.document));
        if(current===signature||current===row.committed){
          row.document=doc;row.revision=published.revision;row.committed=signature;modified=true;
        }
      }
      if(modified)persist();
    },
    async publish(network,expectedRevision){
      const row=own(),sent=row.document,base=row.revision;
      const receipt=await network.publish(sent,expectedRevision);
      if(sent.subscriptionId!==undefined&&receipt.subscriptionId!==sent.subscriptionId)
        throw Error('Plate geometry published. This host did not confirm the whole-plate subscription. The choice is saved locally.');
      const committed=workshopKey(JSON.stringify(sent));
      // Edits replace the document object. The host acknowledged only the
      // snapshot sent above, even if this plate changed while waiting.
      if(row.revision===base || receipt.revision>row.revision){
        row.revision=receipt.revision;
        row.committed=committed;
        persist();
      }
      return {name:sent.name,hasLaterEdits:row.document!==sent &&
        workshopKey(JSON.stringify(row.document))!==committed};
    },
    projected(){
      const docs=documents.map(row=>row.document),ids=new Set(docs.map(d=>d.id));
      for(const row of remote)if(!ids.has(row.id)&&row.document){const d=readWorkshopDocument(row.document);if(d)docs.push(d);}
      function expand(d,community){
        const items=new Map(d.items.map(i=>[i.id,i.parts]));
        return d.placements.flatMap(p=>(items.get(p.item)??[]).map((a,i)=>
          ({...transformPart(p,a),plateId:community?'community/'+d.id:d.id,placement:p.id,serial:i,...(community?{community}:{})})));
      }
      const parts=docs.flatMap(d=>expand(d));
      for(const row of remote){
        const meta=row.community,doc=readWorkshopDocument(meta?.document);
        if(doc)parts.push(...expand(doc,{title:meta.title,ordinal:meta.ordinal,handle:meta.handle}));
      }
      return parts;
    }
  };
}
function rotatedPlate(original,anchor,part,group){
  const corners=[];
  for(const a of [0,1])for(const b of [0,1]){
    const localX=(a?original.maxX:original.minX)-anchor.x, localZ=(b?original.maxZ:original.minZ)-anchor.z;
    const [x,z]=rotate(localX,localZ,part.turn);
    corners.push([part.x+x,part.z+z,court.floor+anchor.y-part.y-(court.floor-original.floor)+(original.gradeX??0)*a+(original.gradeZ??0)*b]);
  }
  const minX=Math.min(...corners.map(c=>c[0])),maxX=Math.max(...corners.map(c=>c[0])),
    minZ=Math.min(...corners.map(c=>c[1])),maxZ=Math.max(...corners.map(c=>c[1]));
  const height=(x,z)=>corners.find(p=>p[0]===x&&p[1]===z)[2],floor=height(minX,minZ);
  const plate={id:'workshop-'+part.plateId+'-'+part.placement+'-'+part.serial,workshop:part.plateId,
    region:group,color:original.color??0x576a73,thickness:original.thickness,
    minX,maxX,minZ,maxZ,floor,gradeX:height(maxX,minZ)-floor,gradeZ:height(minX,maxZ)-floor};
  if(original.supercutId)Object.assign(plate,{supercutId:original.supercutId,gameId:original.gameId,sourceRoom:original.sourceRoom});
  if(original.corners)plate.corners=original.corners.map(([x,z])=>{
    const [dx,dz]=rotate(x-anchor.x,z-anchor.z,part.turn);
    return [part.x+dx,part.z+dz];
  });
  return plate;
}
export function composeWorkshop(base,parts,library,devices,signature){
  if(!parts.length)return base;
  const layout=base??{places:WORLD_PLACES,space:worldSpace,signature:'courtyard'};
  const source=new Map(worldSpace.plates.map(p=>[p.id,p])),placed=[],solids=[],roundSolids=[],cabinets=[];
  if(parts.some(p=>p.community))parts=assembleCommunity(parts,layout.places,p=>{
    const [type,id]=p.asset.split('/');
    let points;
    if(p.mesh){points=p.mesh.vertices.map(([x,,z])=>[x,z]);}
    else{
      let x0=-32,x1=32,z0=-32,z1=32;
      if(type==='shape'){
        const [w,,d]=p.size??shapeDefaults[id].size;
        const centered=id==='sphere'||id==='column';
        x0=centered?-w/2:0;x1=x0+w;z0=centered?-d/2:0;z1=z0+d;
      }else if(type==='terrain'){
        const template=source.get(id)??terrainTemplate(id);
        if(template){x0=z0=0;x1=template.maxX-template.minX;z1=template.maxZ-template.minZ;}
      }else if(type==='landmark'){
        const p=source.get(id),place=WORLD_PLACES.find(q=>q.id===id);
        if(p&&place){x0=p.minX-place.x;x1=p.maxX-place.x;z0=p.minZ-place.z;z1=p.maxZ-place.z;}
      }
      points=[[x0,z0],[x0,z1],[x1,z0],[x1,z1]];
    }
    const corners=points.map(([x,z])=>rotate(x,z,p.turn));
    return {minX:p.x+Math.floor(Math.min(...corners.map(c=>c[0]))),maxX:p.x+Math.ceil(Math.max(...corners.map(c=>c[0]))),
      minZ:p.z+Math.floor(Math.min(...corners.map(c=>c[1]))),maxZ:p.z+Math.ceil(Math.max(...corners.map(c=>c[1])))};
  });
  for(const part of parts){
    const collections=part.travel||part.plateId?[placed,solids,roundSolids,cabinets]:null;
    const offsets=collections?.map(rows=>rows.length);
    const [type,id,layer]=part.asset.split('/');
    const asset=library.assets.get(part.asset);
    if(part.mesh){
      const transformed=part.mesh.vertices.map(([x,y,z])=>{
        const [dx,dz]=rotate(x,z,part.turn);return [part.x+dx,court.floor-part.y-y,part.z+dz];
      });
      for(const f of part.mesh.faces)roundSolids.push(triangleCollider(f.map(i=>transformed[i])));
    }else if(type==='terrain' && (source.has(id) || terrainTemplate(id))){
      const p=source.get(id)??terrainTemplate(id);placed.push(rotatedPlate(part.color===undefined?p:{...p,color:part.color},asset.at,part,'workshop-'+part.plateId));
    }else if(type==='shape' && (id==='box'||id==='ramp')){
      const defaults=shapeDefaults[id],[w,h,d]=part.size??defaults.size;
      const [rx,rz]=id==='ramp'?(part.rise??defaults.rise):[0,0];
      placed.push(rotatedPlate({minX:0,minZ:0,maxX:w,maxZ:d,floor:court.floor,thickness:h,
        gradeX:-rx,gradeZ:-rz,color:part.color??defaults.color},origin(),part,'workshop-'+part.plateId));
    }else if(type==='shape' && (id==='sphere'||id==='column')){
      const [w,h,d]=part.size??shapeDefaults[id].size,bottom=court.floor-part.y;
      roundSolids.push({shape:id,x:part.x,z:part.z,top:bottom-h,bottom,
        halfWidth:(part.turn%2?d:w)/2,halfDepth:(part.turn%2?w:d)/2});
    }else if(type==='cabinet' && layer==='body'){
      const d=devices.find(d=>d.id===id);if(!d)continue;
      const small=d.kind==='handheld',w=small?28:27,z=small?12:23;
      solids.push({x:part.x,z:part.z,top:court.floor-part.y-(small?71:100),halfWidth:part.turn%2?z:w,halfDepth:part.turn%2?w:z});
      cabinets.push({...d,...(part.color!==undefined?{color:part.color}:{}),x:part.x,y:court.floor-part.y,z:part.z,yaw:part.turn*Math.PI/2,normalX:rotate(0,1,part.turn)[0],normalZ:rotate(0,1,part.turn)[1]});
    }else if(type==='landmark'&&layer==='body'){
      const target=WORLD_PLACES.find(p=>p.id===id);if(!target)continue;
      for(const s of landmarkSolids({...target,x:0,y:0,z:0})){
        const [x,z]=rotate(s.x,s.z,part.turn);
        solids.push({...s,x:part.x+x,z:part.z+z,top:court.floor-part.y+s.top,
          halfWidth:part.turn%2?s.halfDepth:s.halfWidth,halfDepth:part.turn%2?s.halfWidth:s.halfDepth});
      }
    }
    if(collections)collections.forEach((rows,index)=>{
      for(let i=offsets[index];i<rows.length;i++){
        if(part.plateId)rows[i].workshop=part.plateId;
        if(!part.travel)continue;
        rows[i].drifting=true;rows[i].cityId=part.travel.city.id;
        attachToCity(rows[i],part.travel);
      }
    });
  }
  const space={...layout.space,plates:[...layout.space.plates,...placed],solids:[...layout.space.solids,...solids]};
  if(roundSolids.length)space.roundSolids=[...(space.roundSolids??[]),...roundSolids];
  for(const s of roundSolids){
    space.minX=Math.min(space.minX,s.x-s.halfWidth);space.width=Math.max(space.width,s.x+s.halfWidth);
    space.minZ=Math.min(space.minZ,s.z-s.halfDepth);space.maxZ=Math.max(space.maxZ,s.z+s.halfDepth);
  }
  for(const p of placed){
    space.minX=Math.min(space.minX,p.minX);space.width=Math.max(space.width,p.maxX);
    space.minZ=Math.min(space.minZ,p.minZ);space.maxZ=Math.max(space.maxZ,p.maxZ);
  }
  for(const body of [...placed,...solids,...roundSolids]){
    if(!body.cityId)continue;
    const city=layout.drifts?.get(body.cityId)?.place;
    if(!city?.driftTarget)continue;
    const dx=city.driftTarget.x-city.x,dz=city.driftTarget.z-city.z;
    space.minX=Math.min(space.minX,dx+(body.minX??body.x-body.halfWidth));space.width=Math.max(space.width,dx+(body.maxX??body.x+body.halfWidth));
    space.minZ=Math.min(space.minZ,dz+(body.minZ??body.z-body.halfDepth));space.maxZ=Math.max(space.maxZ,dz+(body.maxZ??body.z+body.halfDepth));
  }
  return {...layout,space,signature:layout.signature+';workshop:'+signature,workshopParts:parts,workshopDevices:cabinets,
    workshopDrifting:parts.some(p=>p.travel)};
}
