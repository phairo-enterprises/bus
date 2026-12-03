import assert from 'node:assert/strict';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {copyFile,mkdir,mkdtemp,readFile,readdir,realpath,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import test from 'node:test';
import {createGuestAuthority} from '../local-world/guest-authority.mjs';

const marker='isolated-guest-v1', authorityOrigin='https://backupstrats.com';
const refusal=()=>Object.assign(new Error('Connection refused'),{code:'ECONNREFUSED'});
const embeddedRefusal=()=>new TypeError('fetch failed',{cause:refusal()});
const guestModule=`
import {appendFileSync,readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import path from 'node:path';
const log=path.join(process.env.HOLLOW_GUEST_SAVE_ROOT,'launches.jsonl');
appendFileSync(log,JSON.stringify({start:process.pid,root:process.cwd(),origin:process.env.HOLLOW_GUEST_ORIGIN})+'\\n');
const server=createServer((req,res)=>{
  appendFileSync(log,JSON.stringify({method:req.method,url:req.url,hasCookie:!!req.headers.cookie})+'\\n');
  if(process.env.TEST_FULL_STORE==='1'){
    if(req.url==='/guest/plate/story-art/T1_Inspection_Plate.png'){
      const art=readFileSync('test-art.png');
      res.writeHead(200,{'Content-Type':'image/png','Content-Length':art.length}).end(art);return;
    }
    if(req.url==='/guest/api/hollow-soul/session' && req.headers.cookie==='__Secure-hollow-soul-guest='+'0'.repeat(64)){
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({campaign:{revision:1279}}));return;
    }
    res.writeHead(503,{'Retry-After':'30'}).end();return;
  }
  res.writeHead(200,{'X-Hollow-Soul-Entry':'isolated-guest-v1'}).end();
});
server.listen(Number(process.env.HOLLOW_GUEST_PORT),'127.0.0.1');
setTimeout(()=>{server.closeAllConnections();server.close();},12000).unref();
`;

async function listening(handler){
  const server=createServer(handler);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const port=server.address().port;
  assert.ok(port>1024 && port!==4189 && port!==4190);
  return {origin:'http://127.0.0.1:'+port,close:()=>new Promise((done,fail)=>{
    server.close(error=>error?fail(error):done());server.closeAllConnections();
  })};
}

async function fixture(t,{existing,store='guest',full=false}={}){
  const folder=await realpath(await mkdtemp(path.join(tmpdir(),'max-guest-authority-')));
  const libraryRoot=path.join(folder,'installed'),guestDataDir=path.join(folder,'saves');
  await mkdir(path.join(libraryRoot,'guest-host'),{recursive:true});await mkdir(guestDataDir);
  await writeFile(path.join(libraryRoot,'guest-host','server.mjs'),guestModule);
  if(full)await copyFile(new URL('../plate/hollow-soul-assets/T1_Inspection_Plate.png',import.meta.url),path.join(libraryRoot,'test-art.png'));
  if(store!=='missing'){
    const file=path.join(guestDataDir,store==='private'?'kilnreach.sqlite':'kilnreach-guests.sqlite');
    const db=new DatabaseSync(file);
    try{
      db.exec(store==='wrong-schema'?'CREATE TABLE other (id INTEGER)':`
        CREATE TABLE guests (owner TEXT PRIMARY KEY, edition TEXT NOT NULL, revision INTEGER NOT NULL, replay TEXT);
        CREATE TABLE inputs (owner TEXT NOT NULL, request_id TEXT NOT NULL, action TEXT NOT NULL, expected INTEGER NOT NULL,
          PRIMARY KEY(owner,request_id));
        CREATE TABLE spoken_replies (owner TEXT NOT NULL, request_id TEXT NOT NULL, revision INTEGER NOT NULL, exchange TEXT NOT NULL,
          PRIMARY KEY(owner,request_id));`);
    }finally{db.close();}
  }
  const libraryConfigPath=path.join(folder,'library.json');
  await writeFile(libraryConfigPath,JSON.stringify({libraryRoot,guestDataDir}));
  const listener=await listening(existing??((req,res)=>res.end()));
  if(!existing)await listener.close();
  const upstreamOrigin=listener.origin;
  const authority=createGuestAuthority({upstreamOrigin,authorityOrigin,libraryConfigPath,
    env:{...process.env,LOCALAPPDATA:folder,HOLLOW_GUEST_SAVE_ROOT:guestDataDir,TEST_FULL_STORE:full?'1':'0'},startupTimeoutMs:4000});
  const log=path.join(guestDataDir,'launches.jsonl');
  async function events(){return existsSync(log)?(await readFile(log,'utf8')).trim().split('\n').map(line=>JSON.parse(line)):[];}
  t.after(async()=>{
    try{await authority.close();}
    finally{
      if(existing)await listener.close();
      await rm(folder,{recursive:true,force:true,maxRetries:4});
    }
  });
  return {authority,events,guestDataDir,libraryRoot,upstreamOrigin};
}

for(const store of ['missing','private','wrong-schema']){
  test('a '+store+' guest store never launches a server or provisions a database',async t=>{
    const {authority,events,guestDataDir}=await fixture(t,{store});
    const before=await readdir(guestDataDir);
    assert.equal(await authority.recover(embeddedRefusal()),false);
    assert.deepEqual(await events(),[]);
    assert.deepEqual(await readdir(guestDataDir),before);
  });
}

test('concurrent first requests start one installed guest authority and probe readiness without a session',async t=>{
  const {authority,events,libraryRoot,upstreamOrigin}=await fixture(t);
  const recoveries=Array.from({length:8},(_,i)=>authority.recover(i%2?embeddedRefusal():refusal()));
  assert.deepEqual(await Promise.all(recoveries),Array(8).fill(true));
  const log=await events(),launches=log.filter(line=>line.start),requests=log.filter(line=>line.method);
  assert.equal(launches.length,1);assert.equal(launches[0].root,libraryRoot);assert.equal(launches[0].origin,authorityOrigin);
  assert.ok(requests.length>=1);assert.ok(requests.every(item=>item.method==='HEAD' && item.url==='/guest/' && !item.hasCookie));
  await authority.close();assert.equal(await authority.recover(refusal()),false);
  await assert.rejects(fetch(upstreamOrigin+'/guest/',{method:'HEAD',signal:AbortSignal.timeout(1000)}));
});

test('a full original guest host can start for a returning seat without creating a new session',async t=>{
  const {authority,events,upstreamOrigin}=await fixture(t,{full:true});
  assert.equal(await authority.recover(embeddedRefusal()),true);
  const probes=(await events()).filter(e=>e.method);
  assert.ok(probes.some(e=>e.method==='HEAD' && e.url==='/guest/'));
  assert.ok(probes.some(e=>e.method==='GET' && e.url==='/guest/plate/story-art/T1_Inspection_Plate.png'));
  assert.ok(probes.every(e=>!e.hasCookie && e.method!=='POST'));
  assert.equal((await fetch(upstreamOrigin+'/guest/',{method:'HEAD'})).status,503);
  const resumed=await fetch(upstreamOrigin+'/guest/api/hollow-soul/session',{method:'POST',
    headers:{Cookie:'__Secure-hollow-soul-guest='+'0'.repeat(64)}});
  assert.equal(resumed.status,200);assert.equal((await resumed.json()).campaign.revision,1279);
});

test('an error other than connection refused cannot start the guest host',async t=>{
  const {authority,events}=await fixture(t);
  assert.equal(await authority.recover(Object.assign(Error('Timed out'),{code:'ETIMEDOUT'})),false);
  assert.deepEqual(await events(),[]);
});

for(const [status,value,expected] of [[200,marker,true],[200,'another-service',false],[503,marker,false]]){
  test('an existing listener with HTTP '+status+' and marker '+value+' survives close',async t=>{
    const {authority,events,upstreamOrigin}=await fixture(t,{existing:(req,res)=>{
      res.writeHead(status,{'X-Hollow-Soul-Entry':value}).end();
    }});
    assert.equal(await authority.recover(embeddedRefusal()),expected);
    await authority.close();
    assert.deepEqual(await events(),[]);
    const stillRunning=await fetch(upstreamOrigin+'/guest/',{method:'HEAD',signal:AbortSignal.timeout(1000)});
    assert.equal(stillRunning.status,status);assert.equal(stillRunning.headers.get('x-hollow-soul-entry'),value);
  });
}

test('a different plate of the published size cannot qualify a full responder as the original guest',async t=>{
  const wrongPlate=await readFile(new URL('../plate/hollow-soul-assets/T1_Inspection_Plate.png',import.meta.url));
  wrongPlate[wrongPlate.length-1]^=1;
  const requests=[];
  const {authority,events,upstreamOrigin}=await fixture(t,{existing:(req,res)=>{
    requests.push({method:req.method,path:req.url});
    if(req.url==='/guest/plate/story-art/T1_Inspection_Plate.png'){
      res.writeHead(200,{'Content-Type':'image/png','Content-Length':wrongPlate.length}).end(wrongPlate);
    }else res.writeHead(503,{'Retry-After':'30'}).end();
  }});
  assert.equal(await authority.recover(embeddedRefusal()),false);
  assert.deepEqual(requests,[{method:'HEAD',path:'/guest/'},{method:'GET',path:'/guest/plate/story-art/T1_Inspection_Plate.png'}]);
  await authority.close();
  assert.deepEqual(await events(),[]);
  assert.equal((await fetch(upstreamOrigin+'/guest/',{method:'HEAD'})).status,503);
});
