import {checkSignature,unlockStrawmanIdentity} from './strawman-identity.js';
import {guestDisplayName} from './online-profile.js';

const format='wf.runner-profile.v1';
function base64(data){
  return btoa(Array.from(data,byte=>String.fromCharCode(byte)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}
export async function signRunnerProfile(browser,snapshot,evidence){
  let identity;
  try{identity=await unlockStrawmanIdentity(browser,snapshot.name);}
  catch(error){
    if(!evidence)throw error;
    identity=await unlockStrawmanIdentity(browser,snapshot.name,evidence);
  }
  const fields=[format,identity.id,snapshot];
  const record=[identity.publicKey,fields,await identity.sign(fields)];
  const fragment=base64(new TextEncoder().encode(JSON.stringify(record)));
  if(fragment.length>60000)throw Error('Profile exceeds the link limit.');
  return fragment;
}
export async function readRunnerProfile(browser,fragment){
  if(typeof fragment!=='string'||!fragment.length||fragment.length>60000)throw Error('Invalid profile link.');
  const raw=atob(fragment.replaceAll('-','+').replaceAll('_','/'));
  const [key,fields,signature]=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
  const [kind,fingerprint,p]=fields;
  if(kind!==format || !await checkSignature(browser,key,fingerprint,fields,signature) ||
    !p || !guestDisplayName(p.name) || !Array.isArray(p.categories) || !p.categories.every(c=>
      c && typeof c.title==='string' && c.title.length<=160 && typeof c.owner==='string' && c.owner.length<=32 &&
      Array.isArray(c.times) && c.times.length<=5 && c.times.every(r=>r && ['historical','traversal','companion'].includes(r.source) &&
        Number.isSafeInteger(r.microseconds) && r.microseconds>0 && typeof r.bonus==='boolean')))throw Error('Invalid profile signature or contents.');
  return {...p,fingerprint};
}
