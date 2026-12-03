import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {Readable} from 'node:stream';
import {createGuestForwarder} from '../local-world/guest-forward.mjs';

const session='/guest/api/hollow-soul/session', input='/guest/api/hollow-soul/input';
const canonicalCookie='__Secure-hollow-soul-guest';
const asset='/guest/plate/story-art/highfold-door.webp';
const inspection='/guest/plate/story-art/T1_Inspection_Plate.png';
const bytes=Buffer.from([0x52,0x49,0x46,0x46,0,0,0,0,0x57,0x45,0x42,0x50,0x80,0xff]);
const inspectionBytes=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,0xff]);

async function loopback(t,handler) {
  const server=createServer(handler);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const port=server.address().port;
  const close=()=>new Promise(resolve=>{
    if (!server.listening) return resolve();
    server.close(resolve);
    server.closeAllConnections();
  });
  t.after(close);
  async function start() {
    server.listen(port,'127.0.0.1');
    await once(server,'listening');
  }
  return {origin:'http://127.0.0.1:'+port, close, start};
}

async function readBody(req) {
  const chunks=[];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
}

async function fixture(t,recoverAuthority) {
  const seats=new Map(), calls=[];
  let committed=0, ready=true, discardReply=false, nextResponse=null;
  const authorityOrigin='https://backupstrats.com';
  const authority=await loopback(t,async (req,res)=>{
    const body=await readBody(req);
    calls.push({url:req.url,method:req.method,headers:req.headers,body});
    if (nextResponse) {
      const {status,headers,content}=nextResponse;
      nextResponse=null;
      res.writeHead(status,headers).end(content);
      return;
    }
    const supplied=req.headers.cookie?.split('=')[1];
    if (req.method==='HEAD' && req.url==='/guest/') {
      const admitted=ready || seats.has(supplied);
      res.writeHead(admitted?200:503,admitted?{'X-Hollow-Soul-Entry':'isolated-guest-v1'}:{'Retry-After':'3'}).end();
      return;
    }
    if (req.url===asset || req.url===inspection) {
      const image=req.url===asset?bytes:inspectionBytes;
      res.writeHead(200,{'Content-Type':req.url===asset?'image/webp':'image/png','Content-Length':image.length});
      res.end(req.method==='HEAD'?undefined:image);
      return;
    }
    if (req.method!=='POST' || ![session,input].includes(req.url)) {res.writeHead(404).end();return;}
    if (req.headers.origin!==authorityOrigin) {res.writeHead(403).end();return;}
    let seat=seats.get(supplied);
    if (!seat) {
      if (supplied || req.url!==session) {res.writeHead(401).end();return;}
      if (!ready) {res.writeHead(503).end();return;}
      const token=(seats.size+1).toString(16).padStart(64,'0');
      seat={revision:1250,requests:new Map()};
      seats.set(token,seat);
      res.setHeader('Set-Cookie',[
        canonicalCookie+'='+token+'; Path=/guest/; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000',
        'other_visitor=upstream-private; Path=/'
      ]);
    }
    let revision=seat.revision;
    if (req.url===input) {
      const action=JSON.parse(body);
      if (seat.requests.has(action.requestId)) revision=seat.requests.get(action.requestId);
      else if (action.revision!==seat.revision) {
        res.writeHead(409,{'Content-Type':'application/json'}).end(JSON.stringify({error:'Stale journal revision'}));return;
      }
      else {revision=++seat.revision;seat.requests.set(action.requestId,revision);committed++;}
      if (discardReply) {discardReply=false;res.destroy();return;}
    }
    res.setHeader('X-Private-Diagnostic','fixture-private');
    res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({campaign:{revision}}));
  });
  let forward;
  const game=await loopback(t,async(req,res)=>{
    const handled=await forward(req,res);
    if (handled===false && !res.headersSent) res.writeHead(404).end();
  });
  forward=createGuestForwarder({upstreamOrigin:authority.origin,publicOrigin:game.origin,authorityOrigin,recoverAuthority});
  function send(path,{method='GET',headers={},...options}={}) {
    return fetch(game.origin+path,{method,redirect:'manual',...options,headers:{
      ...(method==='POST'?{'Content-Type':'application/json',Origin:game.origin}:{}),...headers}});
  }
  function post(path,data,cookie) {
    return send(path,{method:'POST',body:JSON.stringify(data),headers:{
      Authorization:'Bearer local-world-private',Cookie:'world_private=local-secret'+(cookie?'; '+cookie:'')}});
  }
  return {send,post,seats,calls,authority,commits:()=>committed,setReady:value=>{ready=value;},
    loseNextReply:()=>{discardReply=true;}, respondOnce:response=>{nextResponse=response;}};
}

test('the local cabinet admits independent saves and replays the same action receipt',async t=>{
  let recoveries=0;
  const app=await fixture(t,async()=>{recoveries++;return true;});
  async function enter() {
    const result=await app.post(session,{});
    assert.equal(result.status,200);
    assert.equal((await result.json()).campaign.revision,1250);
    assert.equal(result.headers.has('x-private-diagnostic'),false);
    assert.match(result.headers.get('cache-control')??'',/no-store/i);
    const cookies=result.headers.getSetCookie();
    assert.equal(cookies.length,1);
    assert.match(cookies[0],/^hollow-soul-guest=[a-f0-9]{64};/);
    assert.match(cookies[0],/;\s*Path=\/guest\/(?:;|$)/i);
    assert.match(cookies[0],/;\s*HttpOnly(?:;|$)/i);
    assert.match(cookies[0],/;\s*SameSite=Strict(?:;|$)/i);
    assert.doesNotMatch(cookies[0],/;\s*(?:Secure(?:;|$)|Domain=)/i);
    return cookies[0].split(';')[0];
  }
  const first=await enter(), second=await enter();
  assert.notEqual(first,second);
  const action={action:'east',revision:1250,requestId:'same-input-1'};
  app.loseNextReply();
  assert.ok([502,503].includes((await app.post(input,action,first)).status));
  assert.equal(recoveries,0);
  const reply=await app.post(input,action,first);
  assert.equal(reply.status,200);
  assert.equal((await reply.json()).campaign.revision,1251);
  assert.equal(app.commits(),1);
  app.setReady(false);
  assert.equal((await app.post(session,{})).status,503);
  assert.equal((await (await app.post(session,{},second)).json()).campaign.revision,1250);
  const native=canonicalCookie+'='+first.split('=')[1];
  assert.equal((await (await app.post(session,{},native)).json()).campaign.revision,1251);
  assert.equal(app.seats.size,2);
  const inputs=app.calls.filter(call=>call.url===input);
  assert.equal(inputs[0].body,inputs[1].body);
  assert.equal(inputs[0].headers.cookie,native);
  assert.ok(app.calls.every(call=>!call.headers.authorization && !call.headers.cookie?.includes('world_private')));
  assert.equal(app.calls[0].headers.origin,'https://backupstrats.com');
  assert.equal(app.calls[0].headers.cookie,undefined);
  const stale=await app.post(input,{...action,requestId:'another-tab-stale'},first);
  assert.equal(stale.status,409);
  assert.deepEqual(await stale.json(),{error:'Stale journal revision'});
  assert.equal(app.commits(),1);
});

test('readiness and both binary asset methods preserve response semantics without opening a save',async t=>{
  const app=await fixture(t);
  const ready=await app.send('/guest/',{method:'HEAD'});
  assert.equal(ready.status,200);
  assert.equal(ready.headers.get('x-hollow-soul-entry'),'isolated-guest-v1');
  assert.equal(await ready.text(),'');
  app.setReady(false);
  assert.equal((await app.send('/guest/',{method:'HEAD'})).status,503);
  for (const [path,mime,data] of [[asset,'image/webp',bytes],[inspection,'image/png',inspectionBytes]]) {
    const image=await app.send(path);
    assert.equal(image.status,200);
    assert.equal(image.headers.get('content-type'),mime);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()),data);
    const head=await app.send(path,{method:'HEAD'});
    assert.equal(head.status,200);
    assert.equal(await head.text(),'');
  }
  assert.equal(app.seats.size,0);
});

test('missing Highfold artwork uses the packaged original for GET and HEAD without serving other paths',async t=>{
  const app=await fixture(t);
  // SHA-256 of the original guest release's highfold-door.webp.
  const original='e7c86a87035d45301ee84821450445d0ddd099a4637bcbedd1a8cb74be3fc2b3';
  let size;
  for (const method of ['GET','HEAD']) {
    app.respondOnce({status:404,headers:{'Content-Type':'text/plain'},content:'Unknown guest route.'});
    const response=await app.send(asset,{method});
    assert.equal(response.status,200);
    assert.equal(response.headers.get('content-type'),'image/webp');
    const body=Buffer.from(await response.arrayBuffer());
    if (method==='GET') {
      assert.equal(createHash('sha256').update(body).digest('hex'),original);
      size=body.length;
    } else assert.equal(body.length,0);
    assert.equal(Number(response.headers.get('content-length')),size);
    assert.equal((await app.send('/guest/plate/story-art/unlisted.webp',{method})).status,404);
  }
  assert.deepEqual(app.calls.map(({url,method})=>[url,method]),[[asset,'GET'],[asset,'HEAD']]);
  assert.equal(app.seats.size,0);
});

test('unsupported paths, cross-origin writes and invalid seats stay outside the guest service',async t=>{
  const app=await fixture(t),post={method:'POST',body:'{}'};
  const legacy=await app.send('/guest/guest-entry.js');
  assert.ok(legacy.status>=400);
  const bookmark=await app.send('/guest/');
  assert.equal(bookmark.status,302);
  assert.equal(bookmark.headers.get('location'),'/?open=hollow-soul');
  assert.ok(!(await bookmark.text()).includes('/guest/guest-entry.js'));
  assert.ok((await app.send(asset,post)).status>=400);
  assert.ok((await app.send(session,{...post,headers:{Origin:'https://another.example'}})).status>=400);
  assert.ok((await app.send(session,{...post,headers:{'Sec-Fetch-Site':'cross-site'}})).status>=400);
  for (const cookie of ['hollow-soul-guest=invalid',
    'hollow-soul-guest='+'1'.repeat(64)+'; '+canonicalCookie+'='+'2'.repeat(64)]) {
    assert.ok((await app.send(session,{...post,headers:{Cookie:cookie}})).status>=400);
  }
  assert.equal((await app.send(input,{method:'POST',body:JSON.stringify({padding:'x'.repeat(65536)})})).status,413);
  const chunks=Readable.from([Buffer.alloc(1500,32),Buffer.alloc(549,32)]);
  assert.equal((await app.send(input,{method:'POST',body:chunks,duplex:'half'})).status,413);
  assert.equal(app.calls.length,0);
});

test('a guest redirect or HTML document cannot become a campaign response or earned illustration',async t=>{
  const app=await fixture(t);
  const initial=await app.post(session,{});
  const cookie=initial.headers.getSetCookie()[0].split(';')[0];
  const redirectedTo=app.authority.origin+'/internal-diagnostic';
  app.respondOnce({status:302,headers:{Location:redirectedTo},content:''});
  const redirect=await app.post(session,{},cookie);
  assert.equal(redirect.status,502);
  assert.equal(redirect.headers.has('location'),false);
  assert.ok(!app.calls.some(call=>call.url==='/internal-diagnostic'));
  for (const request of [()=>app.post(session,{},cookie),()=>app.post(input,{},cookie),()=>app.send(asset)]) {
    app.respondOnce({status:200,headers:{'Content-Type':'text/html'},content:'<h1>fixture-private diagnostic</h1>'});
    const invalid=await request();
    assert.equal(invalid.status,502);
    assert.doesNotMatch(await invalid.text(),/fixture-private/);
    assert.equal(invalid.headers.has('set-cookie'),false);
  }
  app.respondOnce({status:503,headers:{'Content-Type':'text/html'},content:'<p>fixture-private diagnostic</p>'});
  const outage=await app.post(session,{},cookie);
  assert.equal(outage.status,503);
  assert.match(outage.headers.get('content-type')??'',/application\/json/);
  assert.doesNotMatch(await outage.text(),/fixture-private/);
  assert.equal(app.commits(),0);
});

test('a stopped authority fails locally and does not expose internal endpoint details',async t=>{
  const app=await fixture(t);
  await app.authority.close();
  const result=await app.post(session,{});
  assert.ok([502,503].includes(result.status));
  assert.doesNotMatch(await result.text(),/127\.0\.0\.1|ECONNREFUSED|local-secret|Bearer local-world-private/);
  assert.equal(result.headers.getSetCookie().length,0);
});

test('one session request admits exactly once after a refused connection starts its authority',async t=>{
  let recoveries=0;
  const app=await fixture(t,async error=>{
    assert.equal(error.cause?.code,'ECONNREFUSED');
    recoveries++;
    await app.authority.start();
    return true;
  });
  await app.authority.close();
  const result=await app.post(session,{});
  assert.equal(result.status,200);
  assert.equal((await result.json()).campaign.revision,1250);
  assert.match(result.headers.getSetCookie()[0],/^hollow-soul-guest=[0-9a-f]{64};/);
  assert.equal(recoveries,1);
  assert.equal(app.seats.size,1);
  assert.deepEqual(app.calls.map(({url,body})=>[url,body]),[[session,'{}']]);
});

for (const outcome of ['declines','rejects','still unavailable']) {
  test(`recovery ${outcome}: the refused request creates no seat and never starts another retry`,async t=>{
    let recoveries=0;
    const app=await fixture(t,async()=>{
      recoveries++;
      if (outcome==='still unavailable') return true;
      // Any unintended retry would now reach a functioning authority.
      await app.authority.start();
      if (outcome==='rejects') throw Error('Fixture declined startup');
      return false;
    });
    await app.authority.close();
    const result=await app.post(session,{});
    assert.equal(result.status,503);
    assert.equal(result.headers.getSetCookie().length,0);
    assert.equal(recoveries,1);
    assert.equal(app.calls.length,0);
    assert.equal(app.seats.size,0);
  });
}
