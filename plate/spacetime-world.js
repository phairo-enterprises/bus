// Player credentials belong to the selected SpacetimeDB instance. The local
// launcher serves this same client and publishes the same database module.
const localGame = 'http://127.0.0.1:3181';
export const localWorldUrl = localGame + '/';

function target(browser) {
  const meta = name => browser.document?.querySelector?.('meta[name="'+name+'"]')?.content;
  let server = meta('spacetimedb-server'), database = meta('spacetimedb-database');
  if (!server && !database && browser.location.origin === localGame) {
    server = 'http://127.0.0.1:3180';
    database = 'backup-strats-world';
  }
  if (!server || !database) return null;
  const url = new URL(server);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1'))) {
    throw new Error('Invalid SpacetimeDB server address.');
  }
  return {origin:url.origin, base:url.origin+'/v1/database/'+encodeURIComponent(database)};
}

function stored(browser, key) {
  for (const store of ['localStorage','sessionStorage']) {
    try { const value = browser[store].getItem(key); if (value) return value; } catch {}
  }
  return null;
}
function save(browser, key, token) {
  for (const store of ['localStorage','sessionStorage']) {
    try {
      browser[store].setItem(key,token);
      if (browser[store].getItem(key)===token) return store==='localStorage'?'device':'tab';
    } catch {}
  }
  return 'unavailable';
}

export function createSpacetimeWorld(browser) {
  const connections = new Map(), identities = new Map(), pending = new Map();
  async function post(url, args, token, keepalive=false) {
    const abort = new AbortController();
    const timer = browser.setTimeout(()=>abort.abort(),8000);
    try {
      const response = await browser.fetch(url,{method:'POST',mode:'cors',credentials:'omit',
        referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',keepalive,signal:abort.signal,
        headers:{...(args ? {'Content-Type':'application/json'} : {}),...(token ? {Authorization:'Bearer '+token} : {})},
        ...(args ? {body:JSON.stringify(args)} : {})});
      if (!response.ok) throw Object.assign(new Error('SpacetimeDB returned HTTP '+response.status+'.'),{status:response.status});
      return await response.json();
    } finally { browser.clearTimeout(timer); }
  }
  async function account(db,name) {
    const key='max.spacetime.identity.v1:'+db.base+':'+name.toLowerCase();
    async function acquire() {
      if (identities.has(key)) return identities.get(key);
      let token=stored(browser,key);
      if (!token) {
        const identity=await post(db.origin+'/v1/identity');
        if (!identity || typeof identity.token!=='string' || !identity.token) throw new Error('SpacetimeDB returned an incomplete player identity.');
        token=identity.token;
      }
      const identity={token,profileStatus:save(browser,key,token)};
      identities.set(key,identity);
      return identity;
    }
    const locks=browser.navigator?.locks;
    return locks ? locks.request(key,acquire) : acquire();
  }
  async function call(seat,name,args,keepalive=false) {
    const encoded=await post(seat.base+'/call/'+name,args,seat.token,keepalive);
    const data=typeof encoded==='string'?JSON.parse(encoded):encoded;
    if (!data || typeof data!=='object') throw Object.assign(new Error('SpacetimeDB returned an invalid world receipt.'),{protocol:true});
    if (data.error || data.status>=400) throw Object.assign(new Error(data.error || 'The database declined the command.'),{status:data.status,code:data.code});
    return data;
  }
  async function join(name,pose) {
    const db=target(browser);
    if (!db) throw Object.assign(new Error('Local play · Open the local server to join a shared world.'),{code:'local_host_required'});
    const accountInfo=await account(db,name);
    let seat=pending.get(name);
    if (!seat) {
      seat={...accountInfo,base:db.base,id:browser.crypto.randomUUID(),pose:pose ? JSON.stringify(pose) : ''};
      pending.set(name,seat);
    }
    try {
      const joined=await call(seat,'world_join',[name,seat.id,seat.pose]);
      connections.set(seat.id,seat);
      pending.delete(name);
      return {...joined,token:seat.id,profileStatus:seat.profileStatus};
    } catch(error) {
      if (error.status>=400 && error.status<500 && error.status!==408 && error.status!==429) pending.delete(name);
      throw error;
    }
  }
  function connection(id) {
    const seat=connections.get(id);
    if (!seat) throw Object.assign(new Error('World seat expired.'),{status:401});
    return seat;
  }
  function sync(id,command,peerCursor,packCursor,catalogVersion,scopeYaw) {
    const cursor=JSON.stringify({cursor:peerCursor || '',catalogVersion,
      ...(Number.isFinite(scopeYaw) ? {scopeYaw} : {})});
    return call(connection(id),'world_sync',[id,JSON.stringify(command),cursor,packCursor || '']);
  }
  function editPlate(id,command) {
    return call(connection(id),'world_plate_edit',[id,JSON.stringify(command)]);
  }
  async function leave(id) {
    const seat=connections.get(id);
    connections.delete(id);
    if (seat) await call(seat,'world_leave',[id],true).catch(()=>{});
  }
  return {join,sync,leave,editPlate};
}
