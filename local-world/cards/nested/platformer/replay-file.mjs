import {validateReplayProducerCodeId} from './replay-compatibility.mjs';
/** Private recorded-history retention only. Never restores live rooms or leases. */
import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,realpath,lstat,mkdir,link,unlink,rmdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {PLATFORMER_DOMAIN_ID,PLATFORMER_CODE_ID} from './room.mjs';
import {SMB_REFERENCE_PLATFORMER_PROFILE} from '../public/platformer-reference-profile.mjs';
import {validatePlatformerProfile,validatePlatformerState,validatePlatformerInput,createPlatformerState,replayPlatformer,serializePlatformerState} from '../public/platformer-simulation.mjs';
import {parseStrictJson} from '../production-review-strict-json.mjs';
export const PLATFORMER_REPLAY_SCHEMA='private-platformer-recorded-history.v1';
export const MAX_REPLAY_FRAMES=65536;
// Each exact two-actor boolean frame is <=256 bytes; allow 1 MiB metadata.
export const MAX_REPLAY_BYTES=MAX_REPLAY_FRAMES*256+1048576;
const ROOT=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const sha=b=>createHash('sha256').update(b).digest('hex'),id=v=>'sha256:'+sha(v);
const fail=code=>{throw new TypeError(code);};
const exact=(v,keys)=>{if(!v||typeof v!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(v))||Reflect.ownKeys(v).length!==keys.length)fail('REPLAY_EXACT_RECORD');for(const k of keys){const d=Object.getOwnPropertyDescriptor(v,k);if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('REPLAY_DATA_FIELDS');}return v;};
const freeze=v=>{if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;};
const PROFILE=validatePlatformerProfile(SMB_REFERENCE_PLATFORMER_PROFILE),CONFIG=id(JSON.stringify(PROFILE));
const KEYS=['schema','domainId','codeId','configId','profile','initial','frames','final','stateHash','completedTick'];
function copyPlain(value){
 let nodes=0,bytes=0;const ancestors=new Set();
 function copy(v,depth=0){
  if(++nodes>MAX_REPLAY_FRAMES*16+100000||depth>32)fail('REPLAY_COPY_BOUND');
  if(v===null||typeof v==='boolean'){bytes+=5;return v;}
  if(typeof v==='string'){bytes+=Buffer.byteLength(v)+2;if(bytes>MAX_REPLAY_BYTES)fail('REPLAY_COPY_BOUND');return v;}
  if(typeof v==='number'){if(!Number.isFinite(v))fail('REPLAY_NUMBER');bytes+=24;return v;}
  if(!v||typeof v!=='object'||ancestors.has(v))fail('REPLAY_PLAIN_DATA');
  const array=Array.isArray(v);if(array?Object.getPrototypeOf(v)!==Array.prototype:![Object.prototype,null].includes(Object.getPrototypeOf(v)))fail('REPLAY_PLAIN_DATA');
  ancestors.add(v);let out;
  if(array){if(v.length>MAX_REPLAY_FRAMES||Reflect.ownKeys(v).length!==v.length+1)fail('REPLAY_ARRAY_BOUND');out=Array.from({length:v.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('REPLAY_DATA_FIELDS');return copy(d.value,depth+1);});}
  else{out={};for(const key of Reflect.ownKeys(v)){const d=Object.getOwnPropertyDescriptor(v,key);if(typeof key!=='string'||!d?.enumerable||!Object.hasOwn(d,'value'))fail('REPLAY_DATA_FIELDS');bytes+=Buffer.byteLength(key)+3;if(bytes>MAX_REPLAY_BYTES)fail('REPLAY_COPY_BOUND');Object.defineProperty(out,key,{value:copy(d.value,depth+1),enumerable:true,writable:true,configurable:true});}}
  ancestors.delete(v);return out;
 }
 return copy(value);
}
function normalize(value){
 const v=copyPlain(exact(value,KEYS));if(v.schema!==PLATFORMER_REPLAY_SCHEMA||v.domainId!==PLATFORMER_DOMAIN_ID||v.configId!==CONFIG)fail('REPLAY_IDENTITY');
 validateReplayProducerCodeId(v.codeId,PLATFORMER_CODE_ID);
 const profile=validatePlatformerProfile(v.profile);if(JSON.stringify(profile)!==JSON.stringify(PROFILE))fail('REPLAY_ADMITTED_PROFILE');
 const initial=validatePlatformerState(v.initial,profile),final=validatePlatformerState(v.final,profile);
 if(serializePlatformerState(initial,profile)!==serializePlatformerState(createPlatformerState(profile),profile))fail('REPLAY_INITIAL');
 if(!Array.isArray(v.frames)||Object.getPrototypeOf(v.frames)!==Array.prototype||v.frames.length>MAX_REPLAY_FRAMES||Reflect.ownKeys(v.frames).length!==v.frames.length+1)fail('REPLAY_FRAME_BOUND');
 const frames=Array.from({length:v.frames.length},(_,i)=>{const d=Object.getOwnPropertyDescriptor(v.frames,String(i));if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('REPLAY_FRAME_DATA');const f=exact(d.value,['a','b']),frame={a:validatePlatformerInput(f.a),b:validatePlatformerInput(f.b)};if(Buffer.byteLength(JSON.stringify(frame))+1>256)fail('REPLAY_FRAME_BYTES');return frame;});
 if(v.completedTick!==final.tick||BigInt(final.tick)!==BigInt(frames.length))fail('REPLAY_COMPLETED_TICK');
 const stateHash=id(serializePlatformerState(final,profile));if(v.stateHash!==stateHash)fail('REPLAY_FINAL_HASH');
 const envelope={schema:PLATFORMER_REPLAY_SCHEMA,domainId:PLATFORMER_DOMAIN_ID,codeId:v.codeId,configId:CONFIG,profile,initial,frames,final,stateHash,completedTick:final.tick};
 if(Buffer.byteLength(JSON.stringify({...envelope,frames:[]}))>1048576)fail('REPLAY_METADATA_BOUND');
 return freeze(envelope);
}
export function capturePlatformerReplay(snapshot){
 // Perception is intentionally ignored; frame/state validators reject nested extras.
 const fields=['domainId','codeId','configId','profile','initial','frames','final','stateHash'];
 if(!snapshot||typeof snapshot!=='object')fail('REPLAY_SNAPSHOT');
 const copied={};for(const key of fields){const d=Object.getOwnPropertyDescriptor(snapshot,key);if(!d?.enumerable||!Object.hasOwn(d,'value'))fail('REPLAY_SNAPSHOT_DATA');copied[key]=d.value;}
 const tick=Object.getOwnPropertyDescriptor(copied.final??{},'tick');if(!tick?.enumerable||!Object.hasOwn(tick,'value'))fail('REPLAY_FINAL_DATA');
 return normalize({schema:PLATFORMER_REPLAY_SCHEMA,...copied,completedTick:tick.value});
}
export function serializePlatformerReplay(envelope){const bytes=Buffer.from(JSON.stringify(normalize(envelope))+'\n');if(bytes.length>MAX_REPLAY_BYTES)fail('REPLAY_BYTES_BOUND');return bytes;}
export function verifyPlatformerReplay(bytes,{expectedSha256}={}){
 if(!Buffer.isBuffer(bytes)&&!(bytes instanceof Uint8Array))fail('REPLAY_BYTES');
 if(bytes.byteLength<1||bytes.byteLength>MAX_REPLAY_BYTES||typeof expectedSha256!=='string'||! /^[a-f0-9]{64}$/.test(expectedSha256))fail('REPLAY_EXPECTED_HASH');
 const data=Buffer.from(bytes);if(sha(data)!==expectedSha256)fail('REPLAY_BYTES_HASH');
 const text=data.toString('utf8');if(!Buffer.from(text).equals(data))fail('REPLAY_UTF8');
 const envelope=normalize(parseStrictJson(text,MAX_REPLAY_BYTES));if(!serializePlatformerReplay(envelope).equals(data))fail('REPLAY_NONCANONICAL');
 const final=replayPlatformer(envelope.profile,envelope.initial,envelope.frames),stateHash=id(serializePlatformerState(final,envelope.profile));
 if(stateHash!==envelope.stateHash||serializePlatformerState(final,envelope.profile)!==serializePlatformerState(envelope.final,envelope.profile))fail('REPLAY_RECOMPUTATION');
 return freeze({envelope,sha256:expectedSha256,final,stateHash});
}
const inside=(p,base)=>p===base||p.startsWith(base+path.sep);
async function canonicalDirectory(directory,placement=true){if(typeof directory!=='string'||!path.isAbsolute(directory)||path.resolve(directory)!==directory||directory.includes('\0')||placement&&(inside(directory,ROOT)||inside(ROOT,directory)))fail('PRIVATE_REPLAY_LOCATION');if(await realpath(directory)!==directory)fail('REPLAY_CANONICAL_DIRECTORY');for(let q=directory;;){const s=await lstat(q);if(s.isSymbolicLink()||!s.isDirectory())fail('REPLAY_DIRECTORY');const next=path.dirname(q);if(next===q)break;q=next;}return directory;}
function canceled(signal){if(signal?.aborted)throw Object.assign(Error('REPLAY_WRITE_CANCELED'),{name:'AbortError'});}
export async function writePlatformerReplay({outputDirectory,replay,signal}={}){
 const bytes=serializePlatformerReplay(replay),digest=sha(bytes);const captured=verifyPlatformerReplay(bytes,{expectedSha256:digest}).envelope;canceled(signal);
 if(typeof outputDirectory!=='string'||path.resolve(outputDirectory)!==outputDirectory||inside(outputDirectory,ROOT)||inside(ROOT,outputDirectory))fail('PRIVATE_REPLAY_LOCATION');
 await canonicalDirectory(path.dirname(outputDirectory),false);canceled(signal);await mkdir(outputDirectory,{mode:0o700});
 const temporary=path.join(outputDirectory,'.pending-'+randomUUID()),file=path.join(outputDirectory,'replay.json');let handle=null,committed=false;
 try{await canonicalDirectory(outputDirectory);handle=await open(temporary,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);await handle.writeFile(bytes);await handle.sync();await handle.close();handle=null;canceled(signal);await link(temporary,file);committed=true;await unlink(temporary);// Windows file data is flushed above; Node does not expose directory fsync there.
 if(process.platform!=='win32'){const dir=await open(outputDirectory,constants.O_RDONLY);try{await dir.sync();}finally{await dir.close();}}
 return Object.freeze({status:'committed',directory:outputDirectory,path:file,sha256:digest,bytes:bytes.length,codeId:captured.codeId,configId:captured.configId,stateHash:captured.stateHash,completedTick:captured.completedTick,frameCount:captured.frames.length});
 }catch(error){await handle?.close().catch(()=>{});await unlink(temporary).catch(()=>{});if(!committed)await rmdir(outputDirectory).catch(()=>{});throw error;}
}
export async function readPlatformerReplay({directory,expectedSha256}={}){
 await canonicalDirectory(directory);if(typeof expectedSha256!=='string'||! /^[a-f0-9]{64}$/.test(expectedSha256))fail('REPLAY_EXPECTED_HASH');
 const file=path.join(directory,'replay.json'),entry=await lstat(file);if(!entry.isFile()||entry.isSymbolicLink()||entry.nlink!==1)fail('REPLAY_REGULAR_FILE');
 const handle=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const before=await handle.stat();if(!before.isFile()||before.nlink!==1||before.size<1||before.size>MAX_REPLAY_BYTES)fail('REPLAY_BYTES_BOUND');const bytes=Buffer.alloc(before.size);let offset=0;while(offset<bytes.length){const read=await handle.read(bytes,offset,bytes.length-offset,offset);if(!read.bytesRead)fail('REPLAY_TRUNCATED');offset+=read.bytesRead;}const extra=Buffer.alloc(1);if((await handle.read(extra,0,1,offset)).bytesRead)fail('REPLAY_CHANGED');const after=await handle.stat();if(after.size!==before.size||after.mtimeMs!==before.mtimeMs||after.ino!==entry.ino||after.dev!==entry.dev)fail('REPLAY_CHANGED');return verifyPlatformerReplay(bytes,{expectedSha256});}finally{await handle.close();}
}
