export const localCampaignEditions=[
  ['crosswell','Crosswell · Opening'],['waterline','Waterline · Crosswell continuation'],
  ['quiet-station','Quiet Station · Preserve'],['tinwater','Tinwater · Soul’s repair opening'],
  ['mill-verge','Mill Verge · Soul’s continuation']
];
export const isLocalEdition=id=>localCampaignEditions.some(([value])=>value===id);
const base='/api/hollow-soul/';

// The story launcher scopes a fallback World profile to a single library and
// browser origin. Only look up its exact key. The ordinary seat is HTTP-only.
export function createEditionConnection({location=globalThis.location,send=globalThis.fetch,
  locks=globalThis.navigator?.locks,readProfile=key=>globalThis.localStorage.getItem(key)}={}){
  const local=location?.hostname==='127.0.0.1';
  async function fetchJSON(path,{method='GET',headers,body}={}){
    if(!local)throw Error('Open the local Windows title to play this edition.');
    const response=await send(base+path,{method,mode:'same-origin',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...headers},
      ...(body===undefined?{}:{body:JSON.stringify(body)})});
    if(!response.ok)throw Object.assign(Error('Local campaign request failed'),{status:response.status});
    return response.json();
  }
  async function discover(){
    if(!local)return null;
    const catalog=await fetchJSON('library');
    if(!/^[a-f0-9]{24}$/.test(catalog?.libraryId))throw Error('Missing local library');
    let profile;
    try{profile=readProfile('hollow-soul.direct-seat.v1.'+catalog.libraryId);}catch{}
    if(!/^[a-f0-9]{64}$/.test(profile))profile=null;
    return {catalog,profile};
  }
  async function status(){
    const connection=await discover();
    return connection && {returning:!!(connection.catalog.hasSeat||connection.profile)};
  }
  async function bind(){
    const current=await discover();
    if(!current)throw Error('Open the local Windows title to play this edition.');
    let mount='',headers={};
    if(current.profile){
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(current.profile)));
      mount='profile/'+Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')+'/';
      headers={'X-Hollow-Soul-Profile':current.profile};
    }
    const admit=()=>fetchJSON(mount+'binding',{method:'POST',body:{},headers});
    if(locks)await locks.request('hollow-soul.private.'+current.catalog.libraryId,admit);
    else await admit();
    const request=(path,options)=>fetchJSON(mount+path,options);
    const scope=current.profile?mount.split('/')[1]:current.catalog.saveScope;
    if(/^[a-f0-9]{64}$/.test(scope))request.saveScope=current.catalog.libraryId+'/'+scope;
    return request;
  }
  return {status,bind};
}

export async function createLocalEditionClient(edition,connection){
  if(!isLocalEdition(edition))throw Error('Unknown local edition');
  let request;
  const options={edition,request:(...args)=>request(...args)};
  let client;
  if(edition==='quiet-station')client=(await import('./hollow-soul-preserve.js')).createPreserveEdition(options);
  else if(edition==='tinwater'||edition==='mill-verge')client=(await import('./hollow-soul-party.js')).createPartyEdition(options);
  else client=(await import('./hollow-soul-v47.js')).createV47Edition(options);
  return {async open(onRestore){request=await connection.bind();return client.open(onRestore);},input:client.input,retry:client.retry};
}
