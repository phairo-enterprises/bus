/* A local TextMe fork maps one source page slot to an independently retained
 * object. No HTTP fetch, original-page write, cross-account authorization,
 * media extraction, execution, or physical deletion happens here.
 */
const validHex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const token=x=>typeof x==='string'&&x.length>0&&x.length<=256&&!/[\u0000-\u001f\u007f]/.test(x);
const check=(ok,message)=>{if(!ok)throw Error(message)};
const bytes=x=>x instanceof Uint8Array;
const identity=raw=>{const u=new URL(raw);check(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password,'Invalid source page');u.hash='';return u.href};
const digest=async(sha,b)=>{const h=await sha(b);check(validHex(h),'Invalid digest provider');return h};
const stable=x=>new TextEncoder().encode(JSON.stringify(x));
// Only inert, recognized image/video formats are accepted by this local editor.
export function mediaMatches(type,content){
 if(!(content instanceof Uint8Array))return false;
 const ascii=(at,len)=>String.fromCharCode(...content.slice(at,at+len));
 const starts=values=>values.every((v,i)=>content[i]===v);
 switch(type){
 case 'image/png':return starts([137,80,78,71,13,10,26,10]);
 case 'image/jpeg':return starts([255,216,255]);
 case 'image/gif':return ['GIF87a','GIF89a'].includes(ascii(0,6));
 case 'image/webp':return ascii(0,4)==='RIFF'&&ascii(8,4)==='WEBP';
 case 'video/mp4':return content.length>=12&&ascii(4,4)==='ftyp';
 case 'video/webm':return starts([26,69,223,163]);
 case 'video/ogg':return ascii(0,4)==='OggS';
 default:return false;
 }
}
const isMine=(row,fork,page,slot,sourceVersion)=>row?.fork===fork&&row?.page===page&&row?.slot===slot&&row?.sourceVersion===sourceVersion;
export async function stageReplacement({fork,sourcePage,slot,sourceVersion=null,actor,previous=null,expectedParent=null,objectHash,mediaType,content},sha){
 check(token(fork)&&token(slot)&&token(actor),'Missing fork, slot or authorized actor');
 check(sourceVersion===null||validHex(sourceVersion),'Invalid source version');
 const page=identity(sourcePage);
 check(expectedParent===null||validHex(expectedParent),'Invalid parent revision');
 if(previous){check(isMine(previous,fork,page,slot,sourceVersion)&&previous.revision===expectedParent,'Fork revision conflict');}
 else check(expectedParent===null,'Missing parent reference');
 check(validHex(objectHash)&&bytes(content)&&await digest(sha,content)===objectHash,'Replacement object hash mismatch');
 check(mediaMatches(mediaType,content),'Unsupported or mismatched media type');
 const body={fork,page,slot,sourceVersion,actor,parentRevision:expectedParent,object:{hash:objectHash,bytes:content.length,mediaType}};
 return Object.freeze({...body,object:Object.freeze(body.object),revision:await digest(sha,stable(body))});
}
export function logicalReferences(rows){
 const refs=new Map();
 for(const row of rows){
  check(validHex(row?.revision)&&validHex(row?.object?.hash)&&Number.isSafeInteger(row.object.bytes),'Invalid fork reference');
  const one=refs.get(row.object.hash)||{hash:row.object.hash,bytes:row.object.bytes,revisions:new Set()};
  check(one.bytes===row.object.bytes,'Conflicting byte length for same hash');one.revisions.add(row.revision);refs.set(one.hash,one);
 }
 return [...refs.values()].map(x=>({hash:x.hash,bytes:x.bytes,referenceCount:x.revisions.size}));
}
// Selection takes an explicitly selected fork and the latest known rows.
// Missing reference leaves the original unchanged; physical availability and
// authority are separately checked by the existing storage/network system.
export function resolveReplacement(rows,{fork,sourcePage,slot,sourceVersion=null}){
 const page=identity(sourcePage);const matches=rows.filter(row=>isMine(row,fork,page,slot,sourceVersion));
 check(matches.length<=1,'Ambiguous active fork slot');return matches[0]??null;
}
