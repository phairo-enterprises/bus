import {renderingResources} from './rendering-resources.js';
// .maxframe v1: uint32 LE manifest length, SHA-256 of the UTF-8 manifest,
// manifest, then Fields / Outer sphere / Difference. Each plane is opaque
// RGBA8 in top-left row order. Checksums detect corruption, not authorship.
const schema='max.frame-comparison.v1';
const planes=['fields','sphere','difference'];
const prefixBytes=4+32, headerLimit=64*1024, pixelLimit=4096*4096;
export const MAX_COMPARISON_BYTES=prefixBytes+headerLimit+pixelLimit*12;
const checkedBlobs=new WeakMap();

export function comparisonDimensions(width,height) {
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||
     width>8192||height>8192||width*height>pixelLimit)
    throw Error('Comparison dimensions exceed 8,192 per side or 16,777,216 pixels, or are invalid.');
  return width*height*4;
}

const plain=value=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype;
const exact=(obj,keys)=>plain(obj)&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
const text=value=>typeof value==='string'&&value.length<=512&&!/[\u0000-\u001f\u007f]/.test(value);
function settings(value) {
  return value===null||(plain(value)&&Object.keys(value).length<=64&&Object.entries(value).every(([key,v])=>
    /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(key)&&key!=='prototype'&&key!=='constructor'&&
    (v===null||Number.isFinite(v)||typeof v==='boolean'||text(v))));
}
function checkMetadata(meta) {
  const identifiers=['mapId','environmentRevision','titleBuild','plateBuild','renderer'];
  const groups=['camera','configured','effective'];
  if(!exact(meta,['capturedAt','tick',...identifiers,...groups])||
    !text(meta.capturedAt)||!Number.isFinite(Date.parse(meta.capturedAt))||
    new Date(meta.capturedAt).toISOString()!==meta.capturedAt||
    !(meta.tick===null||Number.isSafeInteger(meta.tick))||
    identifiers.some(key=>meta[key]!==null&&!text(meta[key]))||groups.some(key=>!settings(meta[key])))
    throw Error('Invalid comparison capture metadata.');
}

function checkPixels({fields,sphere,difference},length) {
  for(const data of [fields,sphere,difference]){
    if(!(data instanceof Uint8ClampedArray)||data.length!==length)throw Error('Incomplete comparison image.');
  }
  for(let i=0;i<length;i+=4){
    if(fields[i+3]!==255||sphere[i+3]!==255||difference[i+3]!==255)
      throw Error('Comparison images must be opaque.');
    if(difference[i]!==Math.abs(fields[i]-sphere[i])||difference[i+1]!==Math.abs(fields[i+1]-sphere[i+1])||
       difference[i+2]!==Math.abs(fields[i+2]-sphere[i+2]))
      throw Error('Difference pixels disagree with the captured image pair.');
  }
}

async function digest(data) {
  if(!globalThis.crypto?.subtle)throw Error('SHA-256 is unavailable for comparison packages.');
  return new Uint8Array(await crypto.subtle.digest('SHA-256',data));
}
export async function planeHash(data) {
  return Array.from(await digest(data),byte=>byte.toString(16).padStart(2,'0')).join('');
}
function remember(blob,{width,height,metadata}) {
  // Immutable blobs produced or verified here can be saved without decoding
  // three more full-size images. Never retain the pixel arrays in the index.
  renderingResources.comparison(blob);
  checkedBlobs.set(blob,{width,height,capturedAt:metadata.capturedAt});
}

export function validateComparison(record) {
  const length=comparisonDimensions(record.width,record.height);
  checkMetadata(record.metadata);
  checkPixels(record,length);
  return length;
}

export async function encodeComparison(record) {
  const {width,height}=record,length=validateComparison(record);
  const metadata=structuredClone(record.metadata);
  const pixels=new Blob(planes.map(key=>record[key]));
  const hashes=[];
  // Read one frozen plane at a time to bound temporary hash buffers.
  for(let i=0;i<planes.length;i++)
    hashes.push(await planeHash(await pixels.slice(i*length,(i+1)*length).arrayBuffer()));
  const header=new TextEncoder().encode(JSON.stringify({schema,width,height,metadata,hashes}));
  if(header.length>headerLimit)throw Error('Comparison metadata exceeds the 64 KiB package limit.');
  const prefix=new Uint8Array(prefixBytes);
  new DataView(prefix.buffer).setUint32(0,header.length,true);
  prefix.set(await digest(header),4);
  const blob=new Blob([prefix,header,pixels],{type:'application/octet-stream'});
  remember(blob,{width,height,metadata});
  return blob;
}

export async function decodeComparison(blob) {
  if(!(blob instanceof Blob)||blob.size<=prefixBytes||blob.size>MAX_COMPARISON_BYTES)
    throw Error('Invalid comparison package size.');
  const prefix=new Uint8Array(await blob.slice(0,prefixBytes).arrayBuffer());
  const size=new DataView(prefix.buffer).getUint32(0,true);
  let offset=prefixBytes+size;
  if(!size||size>headerLimit||offset>=blob.size)throw Error('Invalid comparison manifest size.');
  const header=new Uint8Array(await blob.slice(prefixBytes,offset).arrayBuffer());
  if((await digest(header)).some((byte,i)=>byte!==prefix[i+4]))throw Error('Comparison metadata checksum failed.');
  const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(header));
  if(!exact(manifest,['schema','width','height','metadata','hashes'])||manifest.schema!==schema||
    !Array.isArray(manifest.hashes)||manifest.hashes.length!==planes.length||
    !manifest.hashes.every(hash=>typeof hash==='string'&&/^[0-9a-f]{64}$/.test(hash)))
    throw Error('Unrecognized comparison manifest.');
  const {width,height,metadata,hashes}=manifest,length=comparisonDimensions(width,height);
  if(offset+length*planes.length!==blob.size)throw Error('Comparison dimensions disagree with package size.');
  checkMetadata(metadata);
  const record={width,height,metadata};
  for(const [i,key] of planes.entries()){
    const data=new Uint8ClampedArray(await blob.slice(offset,offset+length).arrayBuffer());
    if(await planeHash(data)!==hashes[i])throw Error('Comparison image checksum failed for '+key+'.');
    record[key]=data;offset+=length;
  }
  checkPixels(record,length);
  remember(blob,record);
  for(const data of [record.fields,record.sphere,record.difference])renderingResources.comparison(data);
  return record;
}

function database(browser,name,create) {
  return new Promise((resolve,reject)=>{
    if(!browser.indexedDB)throw Error('Comparison storage is unavailable.');
    const request=browser.indexedDB.open(name,1);
    let blocked=false,absent=false;
    request.onupgradeneeded=()=>{
      if(!create){absent=true;request.transaction.abort();return;}
      request.result.createObjectStore('catalog',{keyPath:'id',autoIncrement:true});
      request.result.createObjectStore('packages');
    };
    request.onblocked=()=>{blocked=true;reject(Error('Comparison storage is blocked by another window.'));};
    request.onerror=()=>absent?resolve(null):reject(request.error);
    request.onsuccess=()=>{if(blocked)request.result.close();else resolve(request.result);};
  });
}
function key(id) {
  const n=Number(id);
  if(!Number.isSafeInteger(n)||n<1||id!==String(n))throw Error('Choose a saved comparison.');
  return n;
}

// Local row numbers remain the normal reader's keys. A workspace identity
// travels with its immutable record, independent of another device's counter.
// Rows written before identities were introduced need no migration.
function retainedId(row){return row.workspaceId??'local-'+row.id;}
// Keep the device identity with the exact displayed row. The public listing
// and legacy numeric reader continue to expose the original small directory.
const reviewedIds=new WeakMap();
function listed(row){
  const {workspaceId,...summary}=row;
  summary.id=String(row.id);
  reviewedIds.set(summary,retainedId(row));
  return summary;
}
function sameSummary(a,b){
  return a.width===b.width && a.height===b.height && a.capturedAt===b.capturedAt &&
    JSON.stringify(a.ticks)===JSON.stringify(b.ticks);
}
export function checkComparisonCatalog(row,record){
  const capturedAt=record.metadata?.capturedAt??record.capturedAt;
  if(!sameSummary(row,{...record,capturedAt}))throw Error('Comparison catalog disagrees with the verified package.');
}
export function comparisonIdentity(id){
  if(typeof id!=='string'||!(/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)||
    /^local-[1-9]\d{0,15}$/.test(id)&&Number.isSafeInteger(Number(id.slice(6)))))
    throw Error('Invalid retained comparison identity.');
}
export function comparisonName(name){
  if(typeof name!=='string'||!name.trim()||name.trim().length>100||!text(name.trim()))
    throw Error('Enter a comparison name of 1–100 characters.');
  return name.trim();
}

export function comparisonStore(browser=window) {
  return comparisonArchive(browser,'max.frame-comparisons',async blob=>{
    if(!checkedBlobs.has(blob))await decodeComparison(blob);
    return checkedBlobs.get(blob);
  },decodeComparison);
}

// Pairs and sequences have separate private catalogs. Both commit an entire
// payload and its small index row together in a single strict transaction.
export function comparisonArchive(browser,databaseName,describe,decode) {
  async function transact(mode,operation,missing) {
    const db=await database(browser,databaseName,missing===undefined);
    if(!db)return missing;
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(['catalog','packages'],mode,mode==='readwrite'?{durability:'strict'}:undefined);
        let request,failure;
        function fail(error){failure=error;tx.abort();}
        tx.oncomplete=()=>resolve(request.result);
        tx.onabort=()=>reject(failure??tx.error??Error('Comparison storage transaction interrupted.'));
        try{request=operation(tx.objectStore('catalog'),tx.objectStore('packages'),fail);}
        catch(error){fail(error);}
      });
    }finally{db.close();}
  }
  function append(catalog,packages,entry,blob,workspaceId){
    const add=catalog.add({...entry,workspaceId});
    add.onsuccess=()=>packages.add(blob,add.result);
    return add;
  }
  // Check identity in the same transaction that reads or adds the package.
  // Only the small catalog is searched. No new index or database upgrade.
  function selected(mode,id,visit){
    return transact(mode,(catalog,packages,fail)=>{
      const answer={result:null},lookup=catalog.getAll();
      lookup.onsuccess=()=>{
        try{
          const matches=lookup.result.filter(row=>retainedId(row)===id);
          if(matches.length>1)throw Error('Duplicate retained comparison identity.');
          visit(matches[0],catalog,packages,value=>{answer.result=value;});
        }catch(error){fail(error);}
      };
      return answer;
    },mode==='readonly'?null:undefined);
  }
  // A rebuilt device catalog can reuse a local row number. The reviewed
  // record and the package read or removal must share the same transaction.
  function lookup(mode,id,expected){
    const n=key(id);
    return transact(mode,(catalog,packages,fail)=>{
      const answer={},query=catalog.get(n);
      query.onsuccess=()=>{
        try{
          const row=query.result;
          if(expected && (!row || expected.id!==id || reviewedIds.get(expected)!==retainedId(row) ||
             expected.name!==row.name || !sameSummary(row,expected)))
            throw Error('Saved comparison changed. Reopen the list.');
          if(mode==='readwrite'){
            catalog.delete(n);
            packages.delete(n);
          }else if(row){
            const data=packages.get(n);
            data.onsuccess=()=>{answer.result={row,blob:data.result};};
          }
        }catch(error){fail(error);}
      };
      return answer;
    });
  }
  return {
    async list() {
      const rows=await transact('readonly',catalog=>catalog.getAll());
      return rows.reverse().map(listed);
    },
    async save(name,blob) {
      const entry={name:comparisonName(name),...await describe(blob)};
      const workspaceId=globalThis.crypto?.randomUUID?.();
      const id=await transact('readwrite',(catalog,packages)=>append(catalog,packages,entry,blob,workspaceId));
      return listed({...entry,id,workspaceId});
    },
    async retainedList(){
      // An environment without IndexedDB can still export its other owners.
      // Explicit comparison reads and writes still require the real store.
      if(!browser.indexedDB)return [];
      const rows=await transact('readonly',catalog=>catalog.getAll(),[]);
      return rows.reverse().map(row=>({id:retainedId(row),name:row.name}));
    },
    retained(id){
      return selected('readonly',id,(row,catalog,packages,done)=>{
        if(!row)return;
        const read=packages.get(row.id);
        read.onsuccess=()=>done({row,blob:read.result});
      });
    },
    async addRetained(id,name,blob){
      comparisonIdentity(id);
      if(comparisonName(name)!==name)throw Error('Invalid retained comparison.');
      const entry={name,...await describe(blob)};
      await selected('readwrite',id,(row,catalog,packages)=>{
        if(row)throw Error('Saved comparison changed. Review workspace conflicts again.');
        append(catalog,packages,entry,blob,id);
      });
    },
    async open(id,expected) {
      // Direct readers can still recover verified bytes from a damaged index.
      const saved=expected?await lookup('readonly',id,expected):
        {blob:await transact('readonly',(_,packages)=>packages.get(key(id)))};
      if(!saved?.blob)throw Error('Saved comparison unavailable.');
      const record=await decode(saved.blob);
      if(expected)checkComparisonCatalog(saved.row,record);
      return record;
    },
    async remove(id,expected) {
      await lookup('readwrite',id,expected);
    }
  };
}
