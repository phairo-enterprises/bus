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

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const data = path.resolve(process.env.MAX_WORLD_DATA || path.join(process.env.LOCALAPPDATA || homedir(),'BackupStrats','World'));
const runtime = path.join(here,'runtime');
const host = '127.0.0.1', dbPort = 3180, gamePort = 3181;
const game = 'http://'+host+':'+gamePort;
const server = 'http://'+host+':'+dbPort;
const homepage='https://backupstrats.com/?local-world=1';
const base = server+'/v1/database/backup-strats-world';
const types = {'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json',
  '.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp',
  '.svg':'image/svg+xml','.txt':'text/plain','.woff':'font/woff','.woff2':'font/woff2','.mp4':'video/mp4','.webm':'video/webm','.ico':'image/x-icon'};
const publicDirs = new Set(['plate','world','vendor','axiom-gauge','revive']);
const publicRoot = /^(?:[\w-]+\.(?:html|m?js|css|webmanifest|png|ico)|map-stream-manifest\.json|(?:c4d?|i[123])(?:\.(?:SOURCE|NOTICES)\.txt)?|INSTALLERS\.txt|INSTALLER-VARIANTS\.json)$/;
let engine, site, stopping = false;
let resolveEngineClosed;
const engineClosed = new Promise(resolve=>{resolveEngineClosed=resolve;});

async function writeRecord(name,value) {
  const temporary = path.join(data,name+'.'+randomUUID()+'.tmp');
  await writeFile(temporary,JSON.stringify(value),{mode:0o600,flag:'wx'});
  await rename(temporary,path.join(data,name));
}
async function readRecord(name) {
  try { return JSON.parse(await readFile(path.join(data,name),'utf8')); }
  catch(error) { if (error.code==='ENOENT') return null; throw error; }
}
async function fetchLocal(url,options={}) {
  return fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(20000)});
}
async function ensureDatabase() {
  const bundle=await readFile(path.join(runtime,'world.js'));
  const digest=createHash('sha256').update(bundle).digest('hex');
  const previous=await readRecord('world.json');
  const current=await fetchLocal(base+'/identity');
  const currentId=current.ok ? (await current.text()).trim().replace(/^"|"$/g,'') : null;
  if (!current.ok && current.status!==404) throw new Error('World lookup returned HTTP '+current.status+'.');
  if (previous && currentId!==previous.identity) throw new Error('The saved world identity differs from the running database. Check the game data directory.');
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
    'Content-Type':'application/octet-stream'},body:bundle});
  if (!res.ok) throw new Error('SpacetimeDB could not publish the world (HTTP '+res.status+'). '+(await res.text()).slice(0,500));
  const result=await res.json();
  const identity=result?.Success?.database_identity;
  if (!identity || (currentId && identity!==currentId)) throw new Error('SpacetimeDB did not confirm the world identity.');
  await writeRecord('world.json',{identity,digest});
}
async function handle(req,res) {
  if (req.headers.host!==host+':'+gamePort || !['GET','HEAD'].includes(req.method)) {res.writeHead(403).end();return;}
  try {
    const raw=decodeURIComponent(new URL(req.url,game).pathname);
    const parts=raw.split('/').filter(Boolean);
    if (parts.some(p=>p.startsWith('.') || p.includes('\\') || p.includes(':') || p.includes('\0'))) {res.writeHead(404).end();return;}
    if (raw.endsWith('/')) parts.push('index.html');
    if (parts.length===1 ? !publicRoot.test(parts[0]) : !publicDirs.has(parts[0])) {res.writeHead(404).end();return;}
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
async function stop(consoleInterrupt=false) {
  if (stopping) return;
  stopping=true;
  site?.close(); site?.closeAllConnections();
  if (engine && engine.exitCode===null && engine.signalCode===null) {
    // A Windows console interrupt reaches both attached processes. Give the
    // standalone its own shutdown interval before terminating a stalled child.
    if (consoleInterrupt===true && process.platform==='win32') {
      await Promise.race([engineClosed,delay(5000,undefined,{ref:false})]);
    }
    if (engine.exitCode===null && engine.signalCode===null) engine.kill();
    await engineClosed;
  }
  process.disconnect?.();
}
async function start() {
  const guard=createProbe();
  await listen(guard,dbPort);
  await new Promise(resolve=>guard.close(resolve));
  await mkdir(data,{recursive:true});
  if (stopping) return;
  let ready=false;
  site=createServer((req,res)=>{if (!ready) res.writeHead(503).end(); else void handle(req,res);});
  await listen(site,gamePort);
  if (stopping) {site.close(); return;}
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
    try { if ((await fetchLocal(server+'/v1/ping')).ok) break; } catch {}
    if (Date.now()>=deadline) throw new Error('The local SpacetimeDB server did not become ready.');
    await delay(200);
  }
  await ensureDatabase();
  if (stopping) return;
  ready=true;
  console.log('SpacetimeDB is ready. Open '+homepage+' and choose Play online to join this world.');
  console.log('Shared host: '+server+'   Database: backup-strats-world');
  console.log('Offline copy: '+game+'/');
  console.log('World data: '+data);
  process.send?.({ready:true,url:game+'/'});
  if (process.platform==='win32' && !process.argv.includes('--no-browser')) {
    const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',homepage],{detached:true,stdio:'ignore',windowsHide:true});
    browser.on('error',()=>{});browser.unref();
  }
}
process.once('SIGINT',()=>void stop(true));
process.once('SIGTERM',stop);
process.once('disconnect',stop);
process.on('message',message=>{if (message==='shutdown') void stop();});
try { await start(); } catch(error) {console.error(error.message);process.exitCode=1;await stop();}
