import {guestDisplayName} from './online-profile.js?v=courtyard-20261202-1';

const curve={name:'ECDSA',namedCurve:'P-256'};
const signature={name:'ECDSA',hash:'SHA-256'};
const bytes=new TextEncoder();
const hex=buffer=>Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('');
const binary=buffer=>btoa(String.fromCharCode(...new Uint8Array(buffer)));
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
export const validIdentity=id=>typeof id==='string' && /^[0-9a-f]{64}$/.test(id);
export const validNonce=value=>typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

function openIdentityStore(browser){
  return new Promise((resolve,reject)=>{
    const open=browser.indexedDB.open('wf-strawman-identity',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('device');
    open.onsuccess=()=>resolve(open.result);
    open.onerror=()=>reject(open.error);
  });
}
function transact(db,change){
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('device','readwrite'),store=transaction.objectStore('device');
    const read=store.get('identity');
    let selected,failure;
    read.onsuccess=()=>{
      try{
        selected=change(read.result);
        if(selected!==read.result)store.put(selected,'identity');
      }catch(error){failure=error;transaction.abort();}
    };
    transaction.oncomplete=()=>resolve(selected);
    transaction.onabort=()=>reject(failure??transaction.error);
  });
}
async function evidenceSecret(subtle,file){
  if(!file)return null;
  if(!Number.isSafeInteger(file.size)||file.size<1)throw Error('Choose a nonempty evidence file.');
  // The fixed-block commitment is independent of the browser's stream chunk sizes.
  let digest=new Uint8Array(await subtle.digest('SHA-256',bytes.encode('wf.strawman.evidence/1')));
  const block=1024*1024;
  for(let start=0;start<file.size;start+=block){
    const part=await file.slice(start,start+block).arrayBuffer();
    const pair=new Uint8Array(64);pair.set(digest);
    pair.set(new Uint8Array(await subtle.digest('SHA-256',part)),32);
    digest=new Uint8Array(await subtle.digest('SHA-256',pair));
  }
  return subtle.importKey('raw',digest,'HKDF',false,['deriveKey']);
}
async function wrappingKey(subtle,secret,record){
  if(record.deviceKey)return record.deviceKey;
  if(!secret)throw Error('Select the original enrolled evidence file to unlock the device key.');
  return subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:record.salt,info:bytes.encode(record.id)},
    secret,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
}
function wrapping(record){
  return {name:'AES-GCM',iv:record.iv,additionalData:bytes.encode('wf.strawman.key/1 '+record.id)};
}
async function wrapDevice(browser,signer,publicKey,id,secret){
  const subtle=browser.crypto.subtle;
  const record={id,publicKey,iv:browser.crypto.getRandomValues(new Uint8Array(12)),revision:browser.crypto.randomUUID()};
  if(secret)record.salt=browser.crypto.getRandomValues(new Uint8Array(32));
  else record.deviceKey=await subtle.generateKey({name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
  record.wrapped=await subtle.wrapKey('pkcs8',signer,await wrappingKey(subtle,secret,record),wrapping(record));
  return record;
}
async function unwrapDevice(subtle,record,secret,extractable=false){
  const key=await wrappingKey(subtle,secret,record);
  try{return await subtle.unwrapKey('pkcs8',record.wrapped,key,wrapping(record),curve,extractable,['sign']);}
  catch{throw Error('Select the original enrolled evidence file to unlock the device key.');}
}
export async function unlockStrawmanIdentity(browser,rawName,file){
  const name=guestDisplayName(rawName);
  if(!name)throw Error('Enter a player name of 1–20 letters, numbers, spaces, underscores, or hyphens.');
  if(!browser.crypto?.subtle || !browser.indexedDB)throw Error('A secure origin and browser device storage are required.');
  const subtle=browser.crypto.subtle,secret=await evidenceSecret(subtle,file),db=await openIdentityStore(browser);
  try{
    let identity=await transact(db,existing=>existing);
    if(!identity){
      // Only the transient key used to wrap the initial identity is extractable.
      const keys=await subtle.generateKey(curve,true,['sign','verify']);
      const raw=await subtle.exportKey('raw',keys.publicKey);
      const fresh=await wrapDevice(browser,keys.privateKey,binary(raw),hex(await subtle.digest('SHA-256',raw)),secret);
      identity=await transact(db,existing=>existing??fresh);
    }
    if(secret && identity.deviceKey){
      const signer=await unwrapDevice(subtle,identity,null,true);
      const enrolled=await wrapDevice(browser,signer,identity.publicKey,identity.id,secret);
      identity=await transact(db,existing=>existing.revision===identity.revision?enrolled:existing);
    }
    const privateKey=await unwrapDevice(subtle,identity,secret);
    return {name,id:identity.id,publicKey:identity.publicKey,
      sign:async payload=>binary(await subtle.sign(signature,privateKey,bytes.encode(JSON.stringify(payload))))};
  }finally{db.close();}
}
export async function checkSignature(browser,publicKey,id,fields,proof){
  if(typeof publicKey!=='string'||publicKey.length!==88||typeof proof!=='string'||proof.length!==88||!validIdentity(id))return false;
  const raw=decode(publicKey),subtle=browser.crypto.subtle;
  if(hex(await subtle.digest('SHA-256',raw))!==id)return false;
  const key=await subtle.importKey('raw',raw,curve,false,['verify']);
  return subtle.verify(signature,key,decode(proof),bytes.encode(JSON.stringify(fields)));
}
export async function encodeSignal(identity,room,ticket,description){
  const fields=['wf.strawman/1',description.type,room,ticket,identity.publicKey,identity.name,description.sdp];
  return JSON.stringify([...fields,await identity.sign(fields)]);
}
export async function verifySignal(browser,text,type){
  if(typeof text!=='string'||text.length>65536)throw Error('Connection code exceeds the size limit.');
  let packet;
  try{packet=JSON.parse(text);}catch{throw Error('Paste the complete Strawman connection code.');}
  if(!Array.isArray(packet)||packet.length!==8)throw Error('Invalid connection code.');
  const [version,kind,room,ticket,publicKey,name,sdp,proof]=packet;
  if(version!=='wf.strawman/1'||kind!==type||!validIdentity(room)||!validNonce(ticket)||
    guestDisplayName(name)!==name||typeof name!=='string'||typeof publicKey!=='string'||publicKey.length!==88||
    typeof proof!=='string'||proof.length!==88||typeof sdp!=='string'||!/^m=application /m.test(sdp)||/^m=(?!application )/m.test(sdp))
    throw Error('Invalid Strawman '+type+' code.');
  const raw=decode(publicKey),subtle=browser.crypto.subtle;
  const key=await subtle.importKey('raw',raw,curve,false,['verify']);
  if(!await subtle.verify(signature,key,decode(proof),bytes.encode(JSON.stringify(packet.slice(0,7)))))
    throw Error('Device signature did not match the connection code.');
  const id=hex(await subtle.digest('SHA-256',raw));
  if(type==='offer'&&id!==room)throw Error('The room owner signature did not match.');
  return {room,ticket,id,name,description:{type,sdp}};
}
