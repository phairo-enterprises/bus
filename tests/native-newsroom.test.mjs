import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {existsSync} from 'node:fs';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const runtime=fileURLToPath(new URL('../local-world/runtime/',import.meta.url));
const binary=path.join(runtime,process.platform==='win32'?'spacetimedb-standalone.exe':'spacetimedb-standalone');
const bundle=path.join(runtime,'world.js');
const required=process.env.GITHUB_WORKFLOW==='Windows native world verification';
const prepared=existsSync(binary)&&existsSync(bundle);

test('compiled World admits two seats and refreshes their shared newsroom bulletin', {
  skip:!required&&!prepared&&'requires the prepared standalone host and production module',timeout:55000
}, async t=>{
  assert.ok(prepared,'Prepare the production module with local-world/start.ps1 -PrepareOnly');
  const dir=await mkdtemp(path.join(tmpdir(),'max-newsroom-test-'));
  const guard=createServer().listen(0,'127.0.0.1');
  await once(guard,'listening');
  const address='127.0.0.1:'+guard.address().port,origin='http://'+address;
  await new Promise(resolve=>guard.close(resolve));
  const host=spawn(binary,['start','--listen-addr',address,'--data-dir',path.join(dir,'db'),
    '--jwt-key-dir',dir,'--non-interactive'],{windowsHide:true,stdio:'ignore'});
  let stopped=false;
  const closed=once(host,'close').finally(()=>{stopped=true;});
  // Consume a spawn error immediately. The readiness loop surfaces its result.
  closed.catch(()=>{});
  t.after(async()=>{
    if(!stopped)host.kill();
    try{await closed;}finally{await rm(dir,{recursive:true,force:true,maxRetries:4,retryDelay:100});}
  });
  const deadline=Date.now()+35000;
  let ready=false;
  while(!ready && !stopped && Date.now()<deadline){
    const reply=await fetch(origin+'/v1/identity/public-key',{signal:AbortSignal.timeout(1000)}).catch(()=>null);
    if(reply?.ok){
      const normalize=s=>s.trim().replaceAll('\r\n','\n');
      assert.equal(normalize(await reply.text()),normalize(await readFile(path.join(dir,'id_ecdsa.pub'),'utf8')));
      ready=true;
    }else await delay(100);
  }
  assert(ready,'The isolated native host did not become ready');
  async function request(endpoint,method,token,body,type){
    const headers={};
    if(token)headers.Authorization='Bearer '+token;
    if(type)headers['Content-Type']=type;
    const response=await fetch(origin+endpoint,{method,headers,body,signal:AbortSignal.timeout(8000)});
    if(!response.ok)assert.fail(method+' '+endpoint+' '+response.status+' '+(await response.text()).slice(0,600));
    return response.json();
  }
  const database='/v1/database/test-newsroom';
  const identity=()=>request('/v1/identity','POST');
  const owner=await identity();
  const publish=await request(database+'?host_type=Js','PUT',owner.token,await readFile(bundle),'application/octet-stream');
  assert(publish.Success?.database_identity);
  async function join(name){
    const guest=await identity(),session=randomUUID();
    const call=async(proc,args)=>JSON.parse(await request(database+'/call/'+proc,'POST',guest.token,JSON.stringify(args),'application/json'));
    const admission=await call('world_join',[name,session,'']);
    assert.match(admission.id,/^[0-9a-f]{16}$/);
    return {id:admission.id,session,call};
  }
  const first=await join('Native A'),second=await join('Native B');
  assert.notEqual(first.id,second.id);
  const subscription=await first.call('world_axiom_gauge',[first.session,JSON.stringify({
    type:'citySubscribe',id:randomUUID(),compilationId:'halo',enabled:true})]);
  assert.equal(subscription.rows[0].subscribers,1);
  for(const guest of [first,second]){
    const packet=await guest.call('world_sync',[guest.session,JSON.stringify({seq:1,x:0,z:0,jump:false}),'','']);
    assert.equal(packet.accepted,1);
    const byWork=new Map(packet.catalog.cityBulletin.map(place=>[place.exampleId,place]));
    assert.equal(byWork.get('halo').cityProfile.participantSubscribers,1);
    assert.equal(byWork.get('halo').cityProfile.residentSubscribers,1);
    assert.equal(byWork.get('gears').cityProfile.platePoints,2);
    assert.equal(byWork.get('jojo').cityProfile.genres[0].id,'museum:function/journeying-party');
    assert.match(byWork.get('jojo').cityProfile.outsideRevision,/^[0-9a-f]{64}$/);
    assert.equal(new Set(packet.frame.population.newsReaders.map(r=>r.readerId)).size,3);
  }
});
