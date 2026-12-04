import {replayDigest} from './replay-digest.js';
import {WORLD_PLACES,worldSpace} from './world-landmarks.js';

const schema='wf.city.example.v1';
const geometryKeys=['id','name','color','region','floor','thickness','gradeX','gradeZ','minX','maxX','minZ','maxZ',
  'x','y','z','top','bottom','halfWidth','halfDepth','shape','vertices','corners','fixtures','markers','normal',
  'gameId','museumId','dockId','sourceRoom','supercutId','entranceName','workshop'];
const partKeys=['asset','plateId','placement','serial','x','y','z','turn','size','rise','color','baseColor','mesh','detail'];
const pick=(source,keys)=>Object.fromEntries(keys.filter(k=>source[k]!=null).map(k=>[k,structuredClone(source[k])]));

// Sort object keys only. Face winding, asset order and the route through the compilation are significant.
function canonical(value) {
  if(value===null||typeof value==='string'||typeof value==='boolean')return JSON.stringify(value);
  if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  throw Error('Archive contains an unsupported geometry value.');
}

function geometry(source,x,z) {
  const copy=pick(source,geometryKeys);
  for(const k of ['x','minX','maxX'])if(copy[k]!=null)copy[k]-=x;
  for(const k of ['z','minZ','maxZ'])if(copy[k]!=null)copy[k]-=z;
  for(const v of copy.vertices??[]){v[0]-=x;v[2]-=z;}
  for(const p of copy.corners??[]){p[0]-=x;p[1]-=z;}
  for(const p of copy.markers??[]){p.point[0]-=x;p.point[1]-=z;}
  for(const p of copy.fixtures??[]){p.x-=x;p.z-=z;}
  return copy;
}

function inMotion(part) {
  const t=part.travel;
  return [part.x+(t?t.city.x-t.x:0),part.z+(t?t.city.z-t.z:0)];
}

function excerpt(visit,layout) {
  const space=layout.space, id=visit.id;
  const local=id.startsWith('workshop/');
  let plateId=id;
  if(local){
    try {plateId=decodeURIComponent(id.slice('workshop/'.length));}
    catch {return {id,label:visit.label,available:false};}
  }
  const place=layout.places.find(p=>p.id===id);
  const sourceParts=(layout.workshopParts??[]).filter(p=>p.plateId===plateId&&(!local||!p.community));
  if(local&&!sourceParts.length)return {id,label:visit.label,available:false};
  const sourceSlabs=(space.plates??[]).filter(p=>p.museumId===id||p.dockId===id||p.workshop===plateId||
    (place?.museumCut && p.supercutId===place.museumCut && !p.workshop));
  if(!sourceParts.length&&!sourceSlabs.length)return {id,label:visit.label,available:false};
  const first=sourceParts[0], position=place?.arrival??place;
  const [x,z]=position?[position.x,position.z]:first?inMotion(first):[sourceSlabs[0].minX,sourceSlabs[0].maxZ];
  const y=position?.y??(first?worldSpace.floor-first.y:sourceSlabs[0].floor);
  const parts=sourceParts.map(part=>{
    const copy=pick(part,partKeys), [px,pz]=inMotion(part);
    copy.x=px-x;copy.z=pz-z;
    return copy;
  });
  const owned=rows=>(rows??[]).filter(p=>p.workshop===plateId).map(p=>geometry(p,x,z));
  return {id,label:visit.label,available:true,arrival:{x:0,y,z:0},
    slabs:sourceSlabs.map(p=>geometry(p,x,z)),parts,solids:owned(space.solids),roundSolids:owned(space.roundSolids)};
}

export function captureCityExample(place,map) {
  const row=place?.exampleRow;
  if(!row?.id || !row.title || !row.destination)throw Error('Choose an active example compilation.');
  const layout=map?.worldLayout??map??{};
  const source={places:layout.places??WORLD_PLACES,space:layout.space??map?.space??worldSpace,
    workshopParts:layout.workshopParts??[]};
  const routes=row.visits?.length?row.visits:[{id:row.destination,label:row.title}];
  const visits=routes.map(v=>excerpt(v,source));
  if(!visits.some(v=>v.available))throw Error('The source geometry for this compilation is unavailable.');
  const payload={schema,id:row.id,title:row.title,destination:row.destination,visits};
  return {sha256:replayDigest(canonical(payload)),payload};
}

export function verifyCityExample(record) {
  if(record?.payload?.schema!==schema || !Array.isArray(record.payload.visits) ||
    !record.payload.visits.some(v=>v.available) || record.sha256!==replayDigest(canonical(record.payload)))
    throw Error('The archived geometry does not match its SHA-256.');
  const {id,title,visits}=record.payload;
  const finite=v=>Number.isFinite(v)&&Math.abs(v)<=2**32;
  const point=p=>p&&[p.x,p.y,p.z].every(finite);
  const vector=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(finite);
  const optional=(values,test)=>values==null||Array.isArray(values)&&values.every(test);
  const allowed=(value,keys)=>value&&typeof value==='object'&&Object.keys(value).every(k=>keys.includes(k));
  let pavingCells=0;
  if(typeof id!=='string'||!id||typeof title!=='string'||!title||visits.length>8192)
    throw Error('Invalid archived compilation.');
  for(const v of visits){
    if(typeof v.id!=='string'||typeof v.label!=='string'||typeof v.available!=='boolean')throw Error('Invalid archived route.');
    if(!v.available)continue;
    if(!point(v.arrival)||![v.slabs,v.parts,v.solids,v.roundSolids].every(Array.isArray)||
      !v.slabs.every(p=>[p.minX,p.maxX,p.minZ,p.maxZ,p.floor,p.thickness].every(finite)&&p.minX<=p.maxX&&p.minZ<=p.maxZ)||
      !v.parts.every(p=>point(p)&&typeof p.asset==='string'&&Number.isInteger(p.turn))||
      ![...v.solids,...v.roundSolids].every(p=>[p.x,p.z,p.top,p.halfWidth,p.halfDepth].every(finite)))
      throw Error('Invalid geometry in archived route.');
    for(const slab of v.slabs){
      if(!allowed(slab,geometryKeys)||typeof slab.id!=='string'||
        !optional(slab.corners,p=>vector(p,2))||!optional(slab.vertices,p=>vector(p,3))||
        !optional(slab.markers,p=>typeof p?.label==='string'&&vector(p.point,2))||
        !optional(slab.fixtures,p=>p&&finite(p.x)&&finite(p.z)))
        throw Error('Invalid archived terrain.');
      pavingCells+=Math.max(1,Math.ceil((slab.maxX-slab.minX)/145))*Math.max(1,Math.ceil((slab.maxZ-slab.minZ)/125));
    }
    if(pavingCells>100000)throw Error('This map exceeds the local preview paving budget.');
    if(![...v.solids,...v.roundSolids].every(p=>allowed(p,geometryKeys)&&
      optional(p.vertices,vert=>vector(vert,3))&&(p.shape!=='triangle'||p.vertices?.length===3)))
      throw Error('Invalid archived contact geometry.');
    for(const part of v.parts){
      if(!allowed(part,partKeys)||!optional(part.size,finite)||!optional(part.rise,finite))
        throw Error('Invalid archived Workshop part.');
      for(const mesh of [part.mesh,part.detail].filter(Boolean)){
      if(!Array.isArray(mesh.vertices)||!Array.isArray(mesh.faces)||
         !mesh.vertices.every(p=>Array.isArray(p)&&p.length===3&&p.every(finite))||
         !mesh.faces.every(f=>Array.isArray(f)&&f.length===3&&f.every(i=>Number.isSafeInteger(i)&&i>=0&&i<mesh.vertices.length)))
        throw Error('Invalid indexed surface in archived route.');
      }
    }
  }
  return record.payload;
}

export function createCityArchive(browser) {
  let opening;
  function database() {
    if(!opening)opening=new Promise((resolve,reject)=>{
      if(!browser.indexedDB){reject(Error('Browser storage is unavailable.'));return;}
      const request=browser.indexedDB.open('max-city-example-archive',1);
      request.onupgradeneeded=()=>{
        request.result.createObjectStore('bodies',{keyPath:'sha256'});
        request.result.createObjectStore('index',{keyPath:'sha256'});
      };
      request.onerror=()=>reject(request.error);
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>{db.close();opening=null;};
        resolve(db);
      };
    }).catch(error=>{opening=null;throw error;});
    return opening;
  }
  async function read(store,method,key) {
    const db=await database();
    return new Promise((resolve,reject)=>{
      const req=db.transaction(store).objectStore(store)[method](...(key==null?[]:[key]));
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  async function storeRecord(record,basis,scope) {
      const index={sha256:record.sha256,id:record.payload.id,title:record.payload.title,firstSeen:Date.now(),
        basis,scope};
      const db=await database();
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(['bodies','index'],'readwrite');
        const summaries=tx.objectStore('index');
        const has=summaries.getKey(index.sha256);
        has.onsuccess=()=>{
          if(has.result!==undefined)return;
          tx.objectStore('bodies').add(record);summaries.add(index);
        };
        tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??Error('Archive write interrupted.'));
      });
      return record;
  }
  return {
    async remember(place,map) {
      // Capture before waiting for storage. A refresh can immediately move or retire this place.
      const record=captureCityExample(place,map);
      verifyCityExample(record);
      return storeRecord(record,place.exampleBasis??place.exampleRow.basis??'',place.exampleScope??place.exampleRow.scope??'');
    },
    async importRecord(record) {
      const payload=verifyCityExample(record);
      return storeRecord({payload,sha256:record.sha256},'Imported and verified against the supplied SHA-256.','import');
    },
    async get(sha) {
      if(!/^[a-f0-9]{64}$/.test(sha))throw Error('Choose a SHA-256 archive entry.');
      const record=await read('bodies','get',sha);
      if(!record || record.sha256!==sha)throw Error('Archived example unavailable on this device.');
      verifyCityExample(record);return record;
    },
    async list() {return (await read('index','getAll')).sort((a,b)=>b.firstSeen-a.firstSeen||a.title.localeCompare(b.title));}
  };
}

export function createCityArchivePanel(archive,onRestore,canRestore=()=>true) {
  const el=(tag,text)=>{const node=document.createElement(tag);if(text)node.textContent=text;return node;};
  const box=el('details'),body=el('div'),status=el('p');
  status.setAttribute('role','status');
  const pickFile=el('input'),label=el('label','Import an archived example map ');
  pickFile.type='file';pickFile.accept='application/json,.json';label.append(pickFile);
  box.append(el('summary','Archived example maps'),label,body,status);
  async function refresh(){
    if(!box.open)return;
    try {
      const entries=await archive.list();
      body.replaceChildren();status.textContent=entries.length?'':'No examples archived on this device yet.';
      for(const e of entries){
        const details=el('details'),actions=el('div');
        details.append(el('summary',e.title),el('code',e.sha256),el('p',e.basis),actions);
        details.addEventListener('toggle',async()=>{
          if(!details.open)return;
          try {
            const record=await archive.get(e.sha256);
            actions.replaceChildren();
            const save=el('button','Export verified map');save.type='button';save.className='panel-option';
            save.onclick=()=>{
              const url=URL.createObjectURL(new Blob([JSON.stringify(record)],{type:'application/json'}));
              const link=el('a');link.href=url;link.download='MAX-example-'+e.sha256+'.json';link.click();
              setTimeout(()=>URL.revokeObjectURL(url),60000);
            };
            actions.append(save);
            for(const visit of record.payload.visits.filter(v=>v.available)){
              const button=el('button','Restore locally · '+visit.label);
              button.type='button';button.className='panel-option';
              button.onclick=async()=>{try {
                if(!canRestore() || await onRestore(record,visit.id)===false)throw Error('Open the local courtyard to enter this archived map.');
                status.textContent='Restored '+record.payload.title+'.';
              }catch(err){status.textContent=err.message;}};
              actions.append(button);
            }
          }catch(err){status.textContent=err.message;}
        });
        body.append(details);
      }
    }catch(err){status.textContent=err.message;}
  }
  box.addEventListener('toggle',refresh);
  pickFile.addEventListener('change',async()=>{
    try {
      const file=pickFile.files?.[0];if(!file)return;
      if(file.size>32*1024*1024)throw Error('Choose an archive file under 32 MiB.');
      await archive.importRecord(JSON.parse(await file.text()));await refresh();
    }catch(err){status.textContent=err.message;}finally{pickFile.value='';}
  });
  return box;
}
