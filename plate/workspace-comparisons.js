import {workspaceFileLimit} from './development-workspace.js';
import {comparisonIdentity,comparisonName,comparisonStore,decodeComparison} from './frame-comparison-record.js';
import {decodeSequence,sequenceStore} from './frame-comparison-sequence.js';

const exact=(value,keys)=>value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).length===keys.length && keys.every(key=>Object.hasOwn(value,key));
function check(name,frames,sequence){
  if(comparisonName(name)!==name || !Array.isArray(frames) || !frames.length ||
    frames.length>(sequence?256:1))throw Error('Expected a complete retained comparison.');
}
function limit(name,frames,length){
  const envelope={name,frames:frames.map(({type})=>({type,data:''}))};
  const bytes=new TextEncoder().encode(JSON.stringify(envelope)).length;
  if(length+bytes>workspaceFileLimit)throw Error('Comparison exceeds the 96 MB workspace limit.');
}

// Base64 is only a transport envelope. The original manifest, checksums and
// planes stay byte-for-byte intact, including noncanonical manifest whitespace.
async function encode(blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(bytes.toBase64)return bytes.toBase64();
  let data='';
  for(let i=0;i<bytes.length;i+=12288)data+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)));
  return data;
}
function unpack({data,type}){
  if(!data.length||data.length%4||/[^a-zA-Z0-9+/=]/.test(data))throw Error('Invalid comparison bytes.');
  let bytes;
  if(Uint8Array.fromBase64)bytes=Uint8Array.fromBase64(data,{lastChunkHandling:'strict'});
  else{
    const raw=atob(data);
    if(btoa(raw)!==data)throw Error('Invalid comparison bytes.');
    bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  }
  return new Blob([bytes],{type});
}

function owner(store,kind,label,sequence){
  // Only immutable packets created here can reuse the read-time verification.
  // Parsed files and recovery copies always go back through the proof decoder.
  const verified=new WeakMap();
  const verify=frames=>sequence?decodeSequence(frames):decodeComparison(frames[0]);
  async function proof(payload,id){
    comparisonIdentity(id);
    if(!exact(payload,['name','frames']))throw Error('Invalid comparison selection.');
    const {name,frames}=payload;
    check(name,frames,sequence);
    let size=0;
    for(const frame of frames){
      if(!exact(frame,['type','data']) || typeof frame.data!=='string' || typeof frame.type!=='string' ||
        new Blob([],{type:frame.type}).type!==frame.type)throw Error('Invalid comparison package.');
      size+=frame.data.length;
    }
    limit(name,frames,size);
    const blobs=frames.map(unpack),decoded=await verify(blobs);
    return sequence?decoded.packages:blobs[0];
  }
  return {
    kind,choices:['keep','copy'],copyId:()=>crypto.randomUUID(),
    async list(){
      return (await store.retainedList()).map(({id,name})=>({id,label:label+' · '+name}));
    },
    async read(id){
      comparisonIdentity(id);
      const retained=await store.retained(id);
      if(!retained)return null;
      const {row,blob}=retained,blobs=sequence?blob:[blob];
      check(row.name,blobs,sequence);
      // Reject oversized sequences before reading even the first frame.
      let size=0;
      for(const item of blobs){
        if(!(item instanceof Blob))throw Error('Missing retained comparison package.');
        size+=4*Math.ceil(item.size/3);
      }
      limit(row.name,blobs,size);
      const decoded=await verify(blobs);
      if(decoded.width!==row.width||decoded.height!==row.height||
        (sequence?decoded.capturedAt:decoded.metadata.capturedAt)!==row.capturedAt||
        sequence&&JSON.stringify(decoded.ticks)!==JSON.stringify(row.ticks))
        throw Error('Comparison catalog disagrees with the verified package.');
      const frames=[];
      for(const item of blobs)frames.push(Object.freeze({type:item.type,data:await encode(item)}));
      const payload=Object.freeze({name:row.name,frames:Object.freeze(frames)});
      verified.set(payload,id);
      return payload;
    },
    async validate(payload,id){
      if(!verified.has(payload)||verified.get(payload)!==id)await proof(payload,id);
    },
    matches(actual,payload){
      return actual.name===payload.name && actual.frames.length===payload.frames.length &&
        actual.frames.every(({data,type},i)=>data===payload.frames[i].data&&type===payload.frames[i].type);
    },
    async put(id,payload,expected){
      if(expected!==null)throw Error('Keep the existing comparison or import a separate copy.');
      const name=payload.name,blob=await proof(payload,id);
      await store.addRetained(id,name,blob);
    }
  };
}

export function comparisonWorkspaceOwners({browser=globalThis,factory}={}){
  const device=factory===undefined?browser:{indexedDB:factory};
  return [owner(comparisonStore(device),'comparison','Image comparison',false),
    owner(sequenceStore(device),'comparison-sequence','Matched sequence',true)];
}
