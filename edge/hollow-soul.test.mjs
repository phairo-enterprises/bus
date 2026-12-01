import test from 'node:test';
import assert from 'node:assert/strict';
import edge from './hollow-soul.mjs';

const publicRoot = 'https://backupstrats.com';
const env = {HOLLOW_SOUL_ORIGIN:'https://guest.example', HOLLOW_SOUL_COOKIE:'__Secure-hollow-soul-guest'};
const ready = {'X-Hollow-Soul-Entry':'isolated-guest-v1'};
const call = (path, options) => edge.fetch(new Request(publicRoot+path,options), env);

test('readiness comes from the native HEAD response', async t => {
  const origin = t.mock.method(globalThis,'fetch',async request => {
    assert.equal(request.url, env.HOLLOW_SOUL_ORIGIN+'/guest/');
    assert.equal(request.method,'HEAD');
    return new Response(null,{headers:ready});
  });
  const result = await call('/guest/',{method:'HEAD'});
  assert.equal(result.status,200);
  assert.equal(result.body,null);
  assert.equal(result.headers.get('X-Hollow-Soul-Entry'),ready['X-Hollow-Soul-Entry']);
  origin.mock.mockImplementation(async()=>new Response(null,{status:200}));
  const absent=await call('/guest/',{method:'HEAD'});
  assert.equal(absent.status,503);
  assert.equal(absent.headers.has('X-Hollow-Soul-Entry'),false);
});

test('the upstream owns both sessions and receives only its own visitor cookie', async t => {
  const sessionPath = '/guest/api/hollow-soul/session';
  const inputPath = '/guest/api/hollow-soul/input';
  const sessions = new Map();
  t.mock.method(globalThis,'fetch',async request => {
    const visitor=request.headers.get('Cookie');
    assert.equal(request.headers.has('Authorization'),false);
    assert.equal(request.headers.get('Origin'),publicRoot);
    assert.equal(request.method,'POST');
    const path = new URL(request.url).pathname;
    if (!visitor) {
      assert.equal(path,sessionPath);
      const cookie=env.HOLLOW_SOUL_COOKIE+'=v'+(sessions.size+1);
      sessions.set(cookie,'opening');
      const headers=new Headers(ready);
      // Either upstream form must resume on the whole public guest mount.
      const pathAttribute=sessions.size===1?'':'; Path=/';
      headers.append('Set-Cookie',cookie+'; Domain=guest.example'+pathAttribute+'; HttpOnly; SameSite=Lax');
      headers.append('Set-Cookie','other=unrelated; Path=/');
      return new Response('campaign',{headers});
    }
    assert.ok(sessions.has(visitor));
    assert.ok(path===inputPath||path===sessionPath);
    if(path===inputPath) sessions.set(visitor,await request.text());
    return new Response(sessions.get(visitor));
  });
  async function enter() {
    const result=await call(sessionPath,{method:'POST',headers:{Origin:publicRoot,Cookie:'unrelated=1'}});
    const fields=result.headers.getSetCookie();
    assert.equal(fields.length,1);
    assert.match(fields[0],/;\s*HttpOnly(?:;|$)/i);
    assert.match(fields[0],/;\s*Secure(?:;|$)/i);
    assert.doesNotMatch(fields[0],/Domain=/i);
    assert.deepEqual(fields[0].split(';').map(field=>field.trim()).filter(field=>/^Path=/i.test(field)),['Path=/guest/']);
    return fields[0].split(';')[0];
  }
  const [a,b]=await Promise.all([enter(),enter()]);
  const forVisitor=cookie=>({Origin:publicRoot,Cookie:'world=outside; '+cookie,Authorization:'Bearer outer-seat'});
  assert.equal((await call(inputPath,{method:'POST',headers:forVisitor(a),body:'kilnreach'})).status,200);
  assert.equal(await (await call(sessionPath,{method:'POST',headers:forVisitor(b)})).text(),'opening');
  assert.equal(await (await call(sessionPath,{method:'POST',headers:forVisitor(a)})).text(),'kilnreach');
});

test('outer game paths and cross-site writes never reach the guest service',async t=>{
  const origin=t.mock.method(globalThis,'fetch',()=>{throw Error('unexpected request')});
  assert.equal((await call('/world/join',{method:'POST'})).status,404);
  assert.equal((await call('/guest/action',{method:'POST',headers:{Origin:'https://other.example'}})).status,403);
  assert.equal((await edge.fetch(new Request(publicRoot+'/guest/'),{})).status,503);
  assert.equal(origin.mock.callCount(),0);
});

test('only redirects within the guest mount return to the public hostname',async t=>{
  const origin=t.mock.method(globalThis,'fetch',async()=>Response.redirect(env.HOLLOW_SOUL_ORIGIN+'/guest/room?a=1'));
  assert.equal((await call('/guest/select')).headers.get('Location'),publicRoot+'/guest/room?a=1');
  origin.mock.mockImplementation(async()=>Response.redirect(env.HOLLOW_SOUL_ORIGIN+'/operator/'));
  assert.equal((await call('/guest/select')).status,502);
});
