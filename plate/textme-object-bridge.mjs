/* MAX package manifest -> TextMe object adapter.
 * No storage assumption, no network or invoice side effect, no package execution.
 * Call with the exact manifest bytes and a separately trusted release digest.
 */
const hex=/^[a-f0-9]{64}$/;
const safePath=/^\/[A-Za-z0-9_.\/-]+$/;
const bytesOf=value=>value instanceof Uint8Array?value: (()=>{throw Error('Exact bytes required')})();
const check=(ok,message)=>{if(!ok)throw Error(message)};
const decodeHash=integrity=>{
  check(typeof integrity==='string'&&/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity),'Invalid manifest integrity');
  const raw=atob(integrity.slice(7));
  check(raw.length===32&&btoa(raw)===integrity.slice(7),'Noncanonical digest');
  return [...raw].map(c=>c.charCodeAt(0).toString(16).padStart(2,'0')).join('');
};
const validPath=path=>typeof path==='string'&&safePath.test(path)&&path.split('/').slice(1).every(x=>x&&x!=='.'&&x!=='..');
const digest=async(sha256,bytes)=>{
  const result=await sha256(bytesOf(bytes));
  check(typeof result==='string'&&hex.test(result),'Invalid SHA-256 provider output');
  return result;
};
export async function indexManifest(manifestBytes,trustedDigest,sha256){
  check(hex.test(trustedDigest),'Trusted manifest digest required');
  check(await digest(sha256,manifestBytes)===trustedDigest,'Manifest digest mismatch');
  const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(manifestBytes));
  check(data.files&&typeof data.files==='object'&&!Array.isArray(data.files),'Missing files');
  const objects=[];
  for(const [path,entry] of Object.entries(data.files)){
    check(validPath(path),'Unapproved object path');
    check(Number.isSafeInteger(entry?.bytes)&&entry.bytes>=0,'Invalid object size');
    const objectHash=decodeHash(entry.integrity);
    objects.push(Object.freeze({path,objectHash,version:trustedDigest,bytes:entry.bytes}));
  }
  objects.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  return Object.freeze({version:trustedDigest,objects:Object.freeze(objects)});
}
export async function verifyObject(object,content,sha256){
  check(validPath(object?.path)&&hex.test(object.objectHash)&&hex.test(object.version),'Invalid object');
  check(bytesOf(content).length===object.bytes,'Object length mismatch');
  check(await digest(sha256,content)===object.objectHash,'Object hash mismatch');
  return Object.freeze({path:object.path,objectHash:object.objectHash,version:object.version,bytes:content.length});
}
// A change is a proposed immutable child, not a published release or an overwrite.
export async function stageEdit(object,original,replacement,sha256){
  const parent=await verifyObject(object,original,sha256);
  const childHash=await digest(sha256,replacement);
  return Object.freeze({path:parent.path,baseVersion:parent.version,parentHash:parent.objectHash,objectHash:childHash,bytes:replacement.length});
}
// Record an actual verified transfer only. Actor roles are supplied by the
// established authorization/receipt system; no synthetic identities or fees.
export async function transferEvidence(object,content,sha256,roles){
  const verified=await verifyObject(object,content,sha256);
  for(const name of ['creator','servingDevice','recipient','sponsor']){
    check(Object.hasOwn(roles,name),'Missing attribution field: '+name);
    check(roles[name]===null||(typeof roles[name]==='string'&&roles[name].length>0),'Invalid attribution');
  }
  check(roles.servingDevice!==null&&roles.recipient!==null,'Known serving and receiving devices required');
  return Object.freeze({...verified,creator:roles.creator,servingDevice:roles.servingDevice,recipient:roles.recipient,sponsor:roles.sponsor});
}
