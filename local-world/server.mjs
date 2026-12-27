import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as createProbe } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createLocalDemoHandler } from './demo-api.mjs';
import { createGuestForwarder } from './guest-forward.mjs';
import { createLocalEditionLibrary } from './hollow-soul-library.mjs';
import { createGuestAuthority } from './guest-authority.mjs';
import { createActorLight } from './actor-light.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const data = path.resolve(process.env.MAX_WORLD_DATA || path.join(process.env.LOCALAPPDATA || homedir(),'BackupStrats','World'));
const runtime = path.join(here,'runtime');
const host = '127.0.0.1', dbPort = 3180, gamePort = 3181;
const game = 'http://'+host+':'+gamePort;
const server = 'http://'+host+':'+dbPort;
const homepage='https://backupstrats.com/?local-world=1';
const base = server+'/v1/database/backup-strats-world';
const handleLocalDemo=createLocalDemoHandler({game,server,base,readRecord,writeRecord,fetchLocal});
const actorLight=createActorLight(game);
let forwardGuest, guestAuthority;
const localEditions=createLocalEditionLibrary({game,root,data});
// Both the starting and ready title identify their save folder. A second
// launcher waits only for a title belonging to its own folder.
const siteHeader = 'x-backup-strats-local-world';
const cabinetHeader = 'x-backup-strats-local-cabinet';
const cabinetVersion = '2';
const siteOwner = createHash('sha256').update(process.platform==='win32' ? data.toLowerCase() : data).digest('hex');
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json',
  '.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp',
  '.svg':'image/svg+xml','.txt':'text/plain','.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.webm':'video/webm','.ico':'image/x-icon'};
const publicDirs = new Set(['plate','world','vendor','axiom-gauge','revive','update','games']);
// The local tour reads only shipped fixtures and pure simulation modules.
const tourAsset = /^\/local-world\/cards\/(?:nested\/(?:public\/[a-z0-9-]+\.mjs|original-(?:28|32)\.json|tour-courtyard\.json)|rules\/tour(?:\.mjs|-opening\.json)|referee\/state\/canonical-json\.js)$/;
const publicRoot = /^(?:[\w-]+\.(?:html|m?js|css|webmanifest|png|ico)|map-stream-manifest\.json|(?:c4d?|i[123])(?:\.(?:SOURCE|NOTICES)\.txt)?|INSTALLERS\.txt|INSTALLER-VARIANTS\.json)$/;
let engine, site, cards, stopping = false;
let resolveEngineClosed;
const engineClosed = new Promise(resolve=>{resolveEngineClosed=resolve;});

async function writeRecord(name,value) {
  const temporary = path.join(data,name+'.'+randomUUID()+'.tmp');
  await writeFile(temporary,JSON.stringify(value),{mode:0o600,flag:'wx'});
  await rename(temporary,path.join(data,name));
}
async function readRecord(name, missing=null) {
  try { return JSON.parse(await readFile(path.join(data,name),'utf8')); }
  catch(error) { if (error.code==='ENOENT') return missing; throw error; }
}
async function launchTitle() {
  if (process.argv.includes('--local-title')) return game+'/';
  if (process.argv.includes('--website-profile')) return homepage;
  // Older launches opened the website. Browser saves and player credentials
  // remain scoped to that origin even when both titles use the same database.
  const world=await readRecord('world.json');
  return world?.launchOrigin==='loopback' ? game+'/' : homepage;
}
async function fetchLocal(url,options={}) {
  return fetch(url,{signal:AbortSignal.timeout(20000),...options,redirect:'error'});
}
async function ensureDatabase() {
  const bundle=await readFile(path.join(runtime,'world.js'));
  const digest=createHash('sha256').update(bundle).digest('hex');
  const previous=await readRecord('world.json');
  const current=await fetchLocal(base+'/identity');
  const currentId=current.ok ? (await current.text()).trim().replace(/^"|"$/g,'') : null;
  if (!current.ok && current.status!==404) throw new Error('World lookup returned HTTP '+current.status+'.');
  if (previous && currentId!==previous.identity) throw new Error('The saved world identity differs from the running database. Check the game data directory.');
  // A private, one-time practice signal on a new loopback World only.
  // Only the existing database publisher supplies this absolute World tick.
  const go=process.env.MAX_R11_REHEARSAL_GO;
  if(go!==undefined && (!process.argv.includes('--local-title') || !process.env.MAX_WORLD_DATA ||
     previous || currentId || !/^[1-9][0-9]*$/.test(go) || !Number.isSafeInteger(Number(go))))
    throw Error('Set a valid R11 practice tick on a new private local World.');
  if (previous?.digest===digest && currentId) return;
  let owner=await readRecord('publisher.json');
  if (!owner) {
    if (currentId) throw new Error('The local database already exists without its saved publisher identity.');
    const response=await fetchLocal(server+'/v1/identity',{method:'POST'});
    if (!response.ok) throw new Error('Unable to create the local database publisher.');
    owner=await response.json();
    if (!owner.token || !owner.identity) throw new Error('Incomplete publisher identity.');
    await writeRecord('publisher.json',owner);
  }
  const res=await fetchLocal(base+'?host_type=Js',{method:'PUT',headers:{Authorization:'Bearer '+owner.token,
    'Content-Type':'application/octet-stream',...(go?{'spacetime-environment':'R11_REHEARSAL_GO='+go}:{})},body:bundle});
  if (!res.ok) throw new Error('SpacetimeDB could not publish the world (HTTP '+res.status+'). '+(await res.text()).slice(0,500));
  const result=await res.json();
  const identity=result?.Success?.database_identity;
  if (!identity || (currentId && identity!==currentId)) throw new Error('SpacetimeDB did not confirm the world identity.');
  const launchOrigin=previous?.launchOrigin ?? (currentId ? 'website' : 'loopback');
  await writeRecord('world.json',{identity,digest,launchOrigin});
}
async function handle(req,res) {
  if(req.headers.host!==host+':'+gamePort){res.writeHead(403).end();return;}
  if(req.url==='/local-api/actor-light') return actorLight.handle(req,res);
  if(req.url?.startsWith('/api/hollow-soul/'))return localEditions.handle(req,res);
  if (req.url?.startsWith('/guest/')) {
    try {
      if (!forwardGuest) {
        const upstreamOrigin = 'http://127.0.0.1:' + Number(process.env.HOLLOW_GUEST_PORT || 4189);
        guestAuthority = createGuestAuthority({upstreamOrigin, libraryConfigPath:path.join(data,'hollow-soul-library.json')});
        forwardGuest = createGuestForwarder({publicOrigin:game, upstreamOrigin,
          authorityOrigin:process.env.HOLLOW_GUEST_ORIGIN || 'https://backupstrats.com',
          recoverAuthority:guestAuthority.recover,readJournal:guestAuthority.readJournal});
      }
      await forwardGuest(req,res);
    } catch {res.writeHead(503,{'Cache-Control':'no-store'}).end();}
    return;
  }
  if (req.url==='/api/local-demo') return handleLocalDemo(req,res);
  if(req.url?.startsWith('/api/cards/')){
    cards ??= import('./cards/server.mjs').then(({createCardApi})=>createCardApi({
      dataDir:path.join(data,'cards'),origin:game,titleOrigin:'https://backupstrats.com'
    })).catch(error=>{cards=null;throw error;});
    try {await (await cards).handle(req,res);}catch{res.writeHead(503,{'Content-Type':'application/json'}).end(JSON.stringify({error:'Card service unavailable.'}));}
    return;
  }
  if (!['GET','HEAD'].includes(req.method)) {res.writeHead(403).end();return;}
  try {
    const raw=decodeURIComponent(new URL(req.url,game).pathname);
    const parts=raw.split('/').filter(Boolean);
    if (parts.some(p=>p.startsWith('.') || p.includes('\\') || p.includes(':') || p.includes('\0'))) {res.writeHead(404).end();return;}
    if (raw.endsWith('/')) parts.push('index.html');
    if (parts.length===1 ? !publicRoot.test(parts[0]) : !publicDirs.has(parts[0]) && !tourAsset.test(raw)) {res.writeHead(404).end();return;}
    const filename=path.join(root,...parts);
    const info=await stat(filename);
    if (info.isDirectory()) {res.writeHead(308,{Location:raw+'/'}).end();return;}
    if (!info.isFile()) {res.writeHead(404).end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(filename)] || 'application/octet-stream',
      'Content-Length':info.size,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'});
    if (req.method==='HEAD') res.end();
    else createReadStream(filename).on('error',()=>res.destroy()).pipe(res);
  } catch(error) { if (!res.headersSent) res.writeHead(error.code==='ENOENT' ? 404 : 400); res.end(); }
}
function listen(listener,port) {
  return new Promise((resolve,reject)=>{listener.once('error',reject);listener.listen(port,host,()=>{listener.off('error',reject);resolve();});});
}
async function sameRunningWorld() {
  const deadline=Date.now()+75000;
  while (!stopping) {
    let title;
    try { title=await fetchLocal(game+'/',{method:'HEAD',signal:AbortSignal.timeout(2000)}); }
    catch { return false; }
    if (title.headers.get(siteHeader)!==siteOwner) return false;
    if (title.status===200 && title.headers.get('content-type')==='text/html') {
      if (title.headers.get(cabinetHeader)!==cabinetVersion) {
        throw new Error('Close the earlier local World launcher before starting the updated cabinet.');
      }
      break;
    }
    if (title.status!==503) return false;
    if (Date.now()>=deadline) throw new Error('The other local World launcher did not finish starting.');
    await delay(200);
  }
  if (stopping) return false;
  const saved=await readRecord('world.json');
  if (!saved?.identity) return false;
  const response=await fetchLocal(base+'/identity',{signal:AbortSignal.timeout(3000)});
  const identity=response.ok ? (await response.text()).trim().replace(/^"|"$/g,'') : null;
  if (identity!==saved.identity) throw new Error('The running database does not match the identity in this World save folder.');
  const digest=createHash('sha256').update(await readFile(path.join(runtime,'world.js'))).digest('hex');
  const release=await fetchLocal(game+'/map-stream-version.js',{signal:AbortSignal.timeout(3000)});
  if (saved.digest!==digest || !release.ok ||
      await release.text()!==await readFile(path.join(root,'map-stream-version.js'),'utf8')) {
    throw new Error('Another World version is using this save. Close its launcher before starting the updated version.');
  }
  return true;
}
async function stop(consoleInterrupt=false) {
  if (stopping) return;
  stopping=true;
  site?.close(); site?.closeAllConnections();
  actorLight.close();
  await localEditions.close();
  await guestAuthority?.close();
  if(cards)await (await cards).close();
  if (engine && engine.exitCode===null && engine.signalCode===null) {
    // A Windows console interrupt reaches both attached processes. Give the
    // standalone its own shutdown interval before terminating a stalled child.
    if (consoleInterrupt===true && process.platform==='win32') {
      await Promise.race([engineClosed,delay(5000,undefined,{ref:false})]);
    }
    if (engine.exitCode===null && engine.signalCode===null) engine.kill();
    await engineClosed;
  }
  if (process.connected) process.disconnect();
}
async function start() {
  let ready=false;
  site=createServer((req,res)=>{
    if (req.method==='HEAD' && req.url==='/' && req.headers.host===host+':'+gamePort) {
      res.setHeader(siteHeader,siteOwner);
      res.setHeader(cabinetHeader,cabinetVersion);
    }
    if (!ready) res.writeHead(503).end(); else void handle(req,res);
  });
  // Claim the title before probing the database, so concurrent starts have
  // exactly one process responsible for launching and publishing the database.
  try { await listen(site,gamePort); }
  catch (error) {
    if (error.code!=='EADDRINUSE' || !await sameRunningWorld()) throw error;
    await reportLaunch(true);
    if (process.connected) process.disconnect();
    return;
  }
  if (stopping) {site.close(); return;}
  const guard=createProbe();
  await listen(guard,dbPort);
  await new Promise(resolve=>guard.close(resolve));
  await mkdir(data,{recursive:true});
  if (stopping) return;
  engine=spawn(path.join(runtime,'spacetimedb-standalone'+(process.platform==='win32'?'.exe':'')),
    ['start','--listen-addr',host+':'+dbPort,'--data-dir',path.join(data,'database'),'--jwt-key-dir',data,'--non-interactive'],
    {windowsHide:true,stdio:['ignore','inherit','inherit']});
  let startError;
  engine.once('error',error=>{startError=error;});
  engine.once('close',()=>{resolveEngineClosed();if (ready && !stopping) {process.exitCode=1;void stop();}});
  const deadline=Date.now()+45000;
  for (;;) {
    if (stopping) return;
    if (startError || engine.exitCode!==null || engine.signalCode!==null) throw startError || new Error('SpacetimeDB exited before startup completed.');
    let key;
    try { key=await fetchLocal(server+'/v1/identity/public-key',{signal:AbortSignal.timeout(2000)}); } catch {}
    if (key) {
      // The port guard must release its socket before the child can bind. If
      // another service gets there first, never send it the publisher token.
      const localKey=await readFile(path.join(data,'id_ecdsa.pub'),'utf8');
      if (!key.ok || (await key.text()).trim().replaceAll('\r\n','\n')!==localKey.trim().replaceAll('\r\n','\n')) {
        throw new Error('The local database port is serving a different World signing key.');
      }
      break;
    }
    if (Date.now()>=deadline) throw new Error('The local SpacetimeDB server did not become ready.');
    await delay(200);
  }
  await ensureDatabase();
  if (stopping) return;
  ready=true;
  await reportLaunch(false);
}
async function reportLaunch(reused) {
  const title=await launchTitle();
  console.log('The local World is ready at '+title);
  console.log('Local database: backup-strats-world at '+server);
  if (title!==game+'/') console.log('Offline title: '+game+'/');
  if (title!==homepage) console.log('Website profile: '+homepage);
  console.log('World data: '+data);
  if (process.connected) {
    await new Promise((resolve,reject)=>process.send({ready:true,url:game+'/',launchUrl:title,reused},error=>error?reject(error):resolve()));
  }
  if (process.platform==='win32' && !process.argv.includes('--no-browser')) {
    const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',title],{detached:true,stdio:'ignore',windowsHide:true});
    browser.on('error',()=>{});browser.unref();
  }
}
process.once('SIGINT',()=>void stop(true));
process.once('SIGTERM',stop);
process.once('disconnect',stop);
process.on('message',message=>{if (message==='shutdown') void stop();});
try { await start(); } catch(error) {console.error(error.message);process.exitCode=1;await stop();}
