import test from 'node:test';
import assert from 'node:assert/strict';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';
import {createHollowSoulSession} from '../plate/hollow-soul-session.js';

const initial = {revision:1250,room:'starter:K0',roomLabel:'Kilnreach Forecourt',avatar:{x:222.5,y:126},
  bounds:{minX:222,maxX:242,minY:116,maxY:136},offers:[{action:'board',label:'Read work notice'}]};
const confirmed = {...initial,revision:1251,records:[{id:'READ_KILNREACH_BOARD',revision:1251}]};
const ok = campaign => Response.json({campaign});
const fail = status => new Response(null,{status});

function cabinet(reply) {
  const sent=[];
  const client=createHollowSoulSession({requestId:()=>'visitor-input-1',locks:null,send:async (url,options)=>{
    const route=url.split('/').at(-1), body=JSON.parse(options.body);
    sent.push({route,body});
    assert.equal(url,'/guest/api/hollow-soul/'+route);
    assert.equal(options.credentials,'same-origin');
    assert.equal(options.redirect,'error');
    assert.equal(options.method,'POST');
    return reply(route,body);
  }});
  return {sent,scene:createHollowSoulScene({loadClient:()=>client})};
}

test('the cabinet retries first admission after an outage and hands the prepared save to the same canvas',async()=>{
  let requests=0;
  const {scene,sent}=cabinet(()=>++requests===1 ? fail(503) : ok(initial));
  await assert.rejects(scene.prepareEntrance('campaign'),{status:503});
  assert.equal(scene.getState().visible,false);
  const ready=await scene.prepareEntrance('campaign');
  assert.equal(await scene.open(ready),true);
  assert.deepEqual(sent.map(call=>call.route),['session','session']);
  assert.equal(scene.getState().plate.map.id,'hollow-soul:starter:K0');
  assert.equal(scene.getState().view.revision,1250);
});

test('lost acknowledgments retain one command ID, revision and journal until explicit recovery',async()=>{
  let attempts=0;
  const {scene,sent}=cabinet(route=>{
    if (route==='session') return ok(initial);
    if (++attempts===1) throw new TypeError('connection closed after commit');
    return ok(confirmed);
  });
  await scene.open();
  const {plate,view}=scene.getState();
  assert.equal(await scene.input('board'),false);
  assert.equal(scene.getState().plate,plate);
  assert.equal(scene.getState().view,view);
  assert.equal(scene.getState().retryLabel,'Retry action');
  assert.equal(scene.input('north'),false);
  assert.equal(await scene.input('use'),true);
  assert.deepEqual(sent[1],sent[2]);
  assert.deepEqual(sent[2].body,{action:'board',revision:1250,requestId:'visitor-input-1'});
  assert.deepEqual(scene.getState().view.records,confirmed.records);
});

test('a stale input reads the newer journal without resubmitting the command',async()=>{
  let opens=0;
  const {scene,sent}=cabinet(route=>route==='input' ? fail(409) : ok(++opens===1 ? initial : confirmed));
  await scene.open();
  assert.equal(await scene.input('board'),false);
  assert.equal(scene.getState().retryLabel,'Reopen journal');
  assert.equal(await scene.retry(),true);
  assert.deepEqual(sent.map(call=>call.route),['session','input','session']);
  assert.deepEqual(scene.getState().view.records,confirmed.records);
});

test('returning during a lost reply reads the committed journal before showing the next visit',async()=>{
  let contacted,loseReply,saved=initial;
  const submitted=new Promise(resolve=>{contacted=resolve;});
  const reply=new Promise((_,reject)=>{loseReply=reject;});
  const {scene,sent}=cabinet(route=>{
    if (route==='session') return ok(saved);
    saved=confirmed;
    contacted();
    return reply;
  });
  await scene.open();
  const oldVisit=scene.input('board');
  await submitted;
  scene.close();
  const newVisit=scene.open();
  assert.equal(scene.getState().plate,null);
  loseReply(new Error('Acknowledgment lost'));
  assert.equal(await oldVisit,false);
  assert.equal(await newVisit,true);
  assert.equal(scene.getState().canRetry,false);
  assert.equal(scene.getState().view.revision,confirmed.revision);
  assert.deepEqual(sent.map(call=>call.route),['session','input','session']);
});

for (const status of [401,403]) {
  test(`an input denied with ${status} retries its original seat without opening a fresh save`,async()=>{
    let attempts=0;
    const {scene,sent}=cabinet(route=>route==='session' ? ok(initial) : ++attempts<3 ? fail(status) : ok(confirmed));
    await scene.open();
    assert.equal(await scene.input('board'),false);
    assert.match(scene.getState().status,/did not admit/);
    assert.equal(await scene.retry(),false);
    assert.equal(await scene.retry(),true);
    assert.deepEqual(sent.map(call=>call.route),['session','input','input','input']);
    assert.deepEqual(sent[1],sent[3]);
  });
}

test('independent first admissions use the same browser lock as the original guest',async()=>{
  let tail=Promise.resolve(), visitor, admissions=0;
  const locks={request(key,fn){
    assert.equal(key,'hollow-soul:/guest/api/hollow-soul/session');
    const result=tail.then(fn);
    tail=result.catch(()=>{});
    return result;
  }};
  const send=async()=>{
    const owner=visitor ?? ++admissions;
    await Promise.resolve();
    visitor=owner;
    return ok({...initial,visitor:owner});
  };
  const tabs=[createHollowSoulSession({send,locks}),createHollowSoulSession({send,locks})];
  const opened=await Promise.all(tabs.map(tab=>tab.open()));
  assert.deepEqual(opened.map(view=>view.visitor),[1,1]);
  assert.equal(admissions,1);
});
