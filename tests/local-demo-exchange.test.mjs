import test from 'node:test';
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {createLocalDemoSave} from '../plate/local-demo-save.js';
import {createLocalDemoHandler} from '../local-world/demo-api.mjs';
import {localDemoCheckpoint} from '../spacetimedb/src/local-demo.mjs';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createSavedSceneRecording} from '../plate/saved-scene-recording.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

const origin='http://127.0.0.1:3181',limit=2*1024*1024;
const receipt='max.local-demo.receipt.v1',player='max.local-demo.player-scene.v1';
const clock='max.sandbox.v1.clock',seed='max.sandbox.v1.seed',housing='max.sandbox.housing.v1';
const hash=text=>createHash('sha256').update(text).digest('hex');
const packet=(...records)=>JSON.stringify({version:1,records});
const decoded=text=>text.startsWith('gz1:')?gunzipSync(Buffer.from(text.slice(4),'base64')).toString():text;
function device(...entries){
  const rows=new Map(entries);
  const localStorage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
  return {location:{origin,search:''},localStorage,rows,setTimeout,clearTimeout};
}

// Invoke the launcher's real handler and procedure with streams and an
// in-memory owner table. No sockets, persisted credentials or live database.
function exchange(){
  let row;
  const store=value=>{row=value;};
  const tx={sender:'fixture',db:{worldLocalDemo:{insert:store,owner:{find:()=>row,update:store}}}};
  const checkpoint=(...args)=>localDemoCheckpoint(tx,...args);
  const identity='a'.repeat(64),claims=Buffer.from(JSON.stringify({hex_identity:identity})).toString('base64url');
  const handler=createLocalDemoHandler({game:origin,base:'fixture',readRecord:()=>({identity,token:'fixture.'+claims+'.test'}),
    fetchLocal:(_,init)=>Response.json(JSON.stringify(checkpoint(...JSON.parse(init.body))))});
  const sizes=[];
  async function fetch(url,init){
    assert.equal(url,origin+'/api/local-demo');
    const body=Buffer.from(init.body);
    sizes.push(body.length);
    const req=Object.assign(Readable.from([body]),{url:'/api/local-demo',method:init.method,headers:{
      origin,'content-length':String(body.length),'content-type':init.headers['Content-Type']}});
    let status,text;
    await handler(req,{setHeader(){},writeHead(s){status=s;},end(value){text=value;}});
    return new Response(text,{status});
  }
  return {fetch,sizes,checkpoint,read:()=>checkpoint('0','')};
}

test('the browser accepts exactly 2 MiB of UTF-8 request JSON and holds the first excess byte',async t=>{
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'CompressionStream');
  Object.defineProperty(globalThis,'CompressionStream',{value:undefined,configurable:true});
  t.after(()=>Object.defineProperty(globalThis,'CompressionStream',descriptor));
  const db=exchange(),key='max.local-demo.attract.v1',value=n=>JSON.stringify('🏠'+'x'.repeat(n));
  const n=limit-Buffer.byteLength(JSON.stringify(['0',packet([key,value(0)])]));
  const browser=device([key,value(n)]);browser.fetch=db.fetch;
  const save=createLocalDemoSave(browser);
  await save.initialize();
  assert.deepEqual(db.sizes,[8,limit]);
  assert.equal(db.read().revision,'1');
  browser.rows.set(key,value(n+1));
  await save.flush();
  assert.match(save.status,/request size/);
  assert.deepEqual(db.sizes,[8,limit]);
  assert.equal(db.read().checkpoint,packet([key,value(n)]));
  assert.equal(browser.rows.get(key),value(n+1));
  const over=await db.fetch(origin+'/api/local-demo',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(['1',packet([key,value(n+1)])])});
  assert.equal(over.status,413);assert.equal(db.read().revision,'1');
});

test('startup hydrates missing progress even with a supplied matching or pending receipt',async()=>{
  const db=exchange(),saved=packet([clock,'29']);
  db.checkpoint('0',saved);
  for(const last of [
    {revision:'1',hash:hash(saved)},
    {revision:'0',hash:'',pending:hash(saved)}
  ]){
    const browser=device([receipt,JSON.stringify(last)]);
    const save=createLocalDemoSave(browser,db.checkpoint);
    await save.initialize();
    assert.equal(browser.rows.get(clock),'29');
    assert.deepEqual(JSON.parse(browser.rows.get(receipt)),{revision:'1',hash:hash(saved)});
    assert.equal(db.read().revision,'1');
  }
});

test('a damaged receipt gives no authority to overwrite divergent work and can be rebuilt from equal bytes',async()=>{
  const db=exchange(),saved=packet([clock,'7']);
  db.checkpoint('0',saved);
  for(const bad of ['{',JSON.stringify({revision:'broken',hash:hash(packet([clock,'9']))})]){
    const browser=device([clock,'9'],[receipt,bad]),save=createLocalDemoSave(browser,db.checkpoint);
    await save.initialize();
    assert.equal(save.conflict,true);assert.equal(browser.rows.get(clock),'9');
    browser.rows.set(clock,'7');
    await createLocalDemoSave(browser,db.checkpoint).initialize();
    assert.deepEqual(JSON.parse(browser.rows.get(receipt)),{revision:'1',hash:hash(saved)});
    assert.equal(db.read().revision,'1');
  }
});

test('a stale or forked database reply cannot roll a confirmed browser save backwards',async()=>{
  const local=packet([clock,'18']),last=JSON.stringify({revision:'3',hash:hash(local)});
  for(const revision of ['2','3']){
    const browser=device([clock,'18'],[receipt,last]);
    const save=createLocalDemoSave(browser,()=>({revision,checkpoint:packet([clock,'4'])}));
    await save.initialize();
    assert.equal(save.conflict,true);
    assert.equal(browser.rows.get(clock),'18');
    assert.equal(browser.rows.get(receipt),last);
  }
});

test('a write echo needs the exact next decimal revision before acknowledging progress',async()=>{
  const current=packet([clock,'11']);
  for(const revision of ['0','2','01',1]){
    const browser=device([clock,'11']);
    const save=createLocalDemoSave(browser,(_,checkpoint)=>({revision:checkpoint?revision:'0',checkpoint}));
    await save.initialize();
    const saved=JSON.parse(browser.rows.get(receipt));
    assert.deepEqual(saved,{revision:'0',hash:'',pending:hash(current)});
    assert.doesNotMatch(save.status,/Local SpacetimeDB · save/);
  }
});

test('the last accepted receipt survives a late reply to a different in-flight save',async()=>{
  const db=exchange(),browser=device([clock,'5']);
  let next;
  const save=createLocalDemoSave(browser,(revision,payload)=>{
    const reply=db.checkpoint(revision,payload);
    if(payload){
      browser.rows.set(clock,'9');
      const latest=db.checkpoint(reply.revision,packet([clock,'9']));
      next=JSON.stringify({revision:latest.revision,hash:hash(latest.checkpoint)});
      browser.rows.set(receipt,next);
    }
    return reply;
  });
  await save.initialize();
  assert.equal(browser.rows.get(receipt),next);
  assert.equal(browser.rows.get(clock),'9');
  await save.flush();
  assert.equal(save.conflict,false);assert.equal(db.read().revision,'2');
  assert.equal(browser.rows.get(receipt),next);
});

test('hydration cannot commit new records without the matching receipt after a quota failure',async()=>{
  const db=exchange(),browser=device([clock,'7']);
  const first=packet([clock,'7']),second=packet([clock,'13'],[seed,'318']);
  db.checkpoint('0',first);db.checkpoint('1',second);
  const last=JSON.stringify({revision:'1',hash:hash(first)});
  browser.rows.set(receipt,last);
  const set=browser.localStorage.setItem;
  browser.localStorage.setItem=(key,value)=>{
    if(key===receipt)throw new DOMException('Full store','QuotaExceededError');
    set(key,value);
  };
  const save=createLocalDemoSave(browser,db.checkpoint);
  await save.initialize();
  assert.equal(browser.rows.get(clock),'7');assert.equal(browser.rows.has(seed),false);
  assert.equal(browser.rows.get(receipt),last);
  assert.match(save.status,/could not restore/i);
  browser.localStorage.setItem=set;
  await save.initialize();
  assert.equal(browser.rows.get(clock),'13');assert.equal(browser.rows.get(seed),'318');
  assert.equal(JSON.parse(browser.rows.get(receipt)).revision,'2');
});

test('an intervening edit to a later record survives hydration and rolls back earlier writes',async()=>{
  const db=exchange(),browser=device(),set=browser.localStorage.setItem;
  db.checkpoint('0',packet([clock,'8'],[seed,'318']));
  browser.localStorage.setItem=(key,value)=>{
    set(key,value);
    if(key===clock)browser.rows.set(seed,'77');
  };
  const save=createLocalDemoSave(browser,db.checkpoint);
  await save.initialize();
  assert.equal(browser.rows.get(seed),'77');assert.equal(browser.rows.has(clock),false);
  assert.equal(browser.rows.has(receipt),false);assert.equal(save.conflict,true);
});

test('a silently discarded record cannot be reported as a retained checkpoint',async()=>{
  const db=exchange(),browser=device(),set=browser.localStorage.setItem;
  db.checkpoint('0',packet([clock,'25'],[seed,'16']));
  browser.localStorage.setItem=(key,value)=>{if(key!==seed)set(key,value);};
  const save=createLocalDemoSave(browser,db.checkpoint);
  await save.initialize();
  assert.equal(browser.rows.size,0);assert.equal(db.read().revision,'1');
  assert.doesNotMatch(save.status,/Local SpacetimeDB · save|Saved in this browser/);
  assert.match(save.status,/restore/i);
  browser.localStorage.setItem=set;
  await save.initialize();
  assert.equal(browser.rows.get(clock),'25');
  assert.equal(browser.rows.get(seed),'16');
  assert.equal(save.status,'Local SpacetimeDB · save 1');
});

test('invalid player progress cannot displace a working local save or be posted',async()=>{
  const first=packet([clock,'6']),invalid=packet([player,'{}']);
  const db=exchange(),last=JSON.stringify({revision:'1',hash:hash(first)});
  db.checkpoint('0',first);db.checkpoint('1',invalid);
  const browser=device([clock,'6'],[receipt,last]);
  await createLocalDemoSave(browser,db.checkpoint).initialize();
  assert.equal(browser.rows.get(clock),'6');assert.equal(browser.rows.get(receipt),last);
  const empty=exchange(),bad=device([player,'{}']);
  await createLocalDemoSave(bad,empty.checkpoint).initialize();
  assert.equal(empty.read().revision,'0');assert.equal(bad.rows.get(player),'{}');
});

test('a queued flush retains the latest edit after a lost in-flight confirmation',async()=>{
  const db=exchange(),browser=device([clock,'1']);
  const accepted=Promise.withResolvers(),release=Promise.withResolvers();
  let drop=true;
  const save=createLocalDemoSave(browser,async(revision,value)=>{
    const result=db.checkpoint(revision,value);
    if(value && drop){
      drop=false;accepted.resolve();await release.promise;throw Error('Reply lost');
    }
    return result;
  });
  const first=save.initialize();
  await accepted.promise;
  browser.rows.set(clock,'2');
  const second=save.flush();
  release.resolve();
  await Promise.all([first,second]);
  assert.deepEqual(db.read(),{revision:'2',checkpoint:packet([clock,'2'])});
  assert.deepEqual(JSON.parse(browser.rows.get(receipt)),{revision:'2',hash:hash(db.read().checkpoint)});
});

test('a pending receipt must survive readback before sending the checkpoint',async()=>{
  const db=exchange(),browser=device([clock,'7']),set=browser.localStorage.setItem;
  browser.localStorage.setItem=(key,value)=>{if(key!==receipt || !JSON.parse(value).pending)set(key,value);};
  const save=createLocalDemoSave(browser,db.checkpoint);
  await save.initialize();
  assert.equal(db.read().revision,'0');
  assert.equal(browser.rows.get(clock),'7');
  browser.localStorage.setItem=set;
  await save.flush();
  assert.equal(db.read().revision,'1');
});

test('a full native moving window reopens through the launcher and the actual player and housing readers',async t=>{
  const db=exchange(),source=device([seed,'318']),fresh=device(),outputs=new Map();
  function play(browser,observe){
    const camera=()=>({rightX:1024,rightZ:0,invertedPitch:false});
    const sandbox=createWorldSandbox(browser);
    const game=createPlateGame(null,{cameraBasis:camera,stepSandbox:sandbox.step});
    t.after(()=>{game.destroy();sandbox.housing.destroy();});
    game.start({mode:'play'});
    const listen=game.onMovementSample;
    if(observe)game.onMovementSample=(record,prepare)=>listen((tick,body,input,sample)=>{
      outputs.set(tick,JSON.parse(JSON.stringify(body)));
      record(tick,body,input,sample);
    },prepare);
    const world=createWorldPlay(game,camera,()=>{},browser,sandbox);
    return {game,sandbox,world};
  }
  const {game,sandbox,world}=play(source,true);
  game.press('forward');game.step(58);game.press('forward',false);game.step(3580);
  sandbox.population.checkpoint();sandbox.mobile.checkpoint();sandbox.housing.checkpoint();
  const text=JSON.stringify(world.capture()),homes=sandbox.housing.view();
  assert.ok(homes.homes.length>0);assert.ok(homes.residents.length>0);
  source.localStorage.setItem(player,text);
  const privateKeys=['wf-scene-catalog-v2','max-development-restore-v1','max.sandbox.housing.v1.writer',
    'max.spacetime.identity.v1:another-host','max.local-demo.restore','wf.movement-library.v1/private',
    'wf.movement-variant.v1/private','max.movement-macro.v1/private','max.minimap-pin.v1/private',
    'max.minimap-set.v1/private','max.spiral-challenge.v1/private'];
  for(const name of privateKeys){
    source.rows.set(name,'outside-source-workspace');
    fresh.rows.set(name,'outside-fresh-workspace');
  }
  // Lose the first full reply after the procedure has already committed it.
  const writer={...source,async fetch(...args){
    const response=await db.fetch(...args);
    if(db.sizes.length===2)throw Error('Reply lost');
    return response;
  }};
  await createLocalDemoSave(writer).initialize();
  const first=db.read(),raw=decoded(first.checkpoint),sent=new Map(JSON.parse(raw).records);
  const bytes=Buffer.byteLength(JSON.stringify(['0',raw]));
  assert.ok(bytes>limit);assert.ok(first.checkpoint.startsWith('gz1:'));
  assert.ok(db.sizes[1]<=limit);assert.equal(first.revision,'1');
  assert.equal(JSON.parse(source.rows.get(receipt)).pending,hash(raw));
  assert.ok(!raw.includes('outside-source-workspace'));
  assert.equal(sent.has(receipt),false);
  assert.equal(hash(sent.get(player)),hash(text));
  assert.equal(sent.get(housing),source.rows.get(housing));
  await createLocalDemoSave(writer).initialize();
  assert.deepEqual(JSON.parse(source.rows.get(receipt)),{revision:'1',hash:hash(raw)});
  await createLocalDemoSave({...fresh,fetch:db.fetch}).initialize();
  assert.equal(db.read().revision,'1');
  assert.deepEqual(db.sizes,[8,Buffer.byteLength(JSON.stringify(['0',first.checkpoint])),8,8]);
  for(const name of privateKeys)assert.equal(fresh.rows.get(name),'outside-fresh-workspace');
  assert.equal(hash(fresh.rows.get(player)),hash(text));
  assert.equal(fresh.rows.get(housing),source.rows.get(housing));
  const scene=parseSceneSnapshot(fresh.rows.get(player)),reopened=play(fresh,false);
  assert.ok(reopened.world.restore(scene));
  const after=reopened.sandbox.housing.view();
  for(const field of ['clock','homes','residents','economy'])assert.deepEqual(after[field],homes[field],field);
  const exact=scene.sharedPlate.nativeRecording.exact,reader=createSavedSceneRecording(scene);
  assert.equal(exact.steps.length,3600);
  assert.equal(exact.steps[0].tick,39);assert.equal(exact.steps.at(-1).tick,3638);
  assert.ok(exact.layouts.some(row=>row.data.space.housingPlates.length));
  assert.ok(new Set(exact.collisions.map(row=>JSON.stringify(row.data.positions))).size>1);
  for(let tick=39;tick<=3638;tick++){
    const frame=reader.inspect(tick);
    assert.equal(frame.mode,'exact',frame.dependency);
    assert.deepEqual(JSON.parse(JSON.stringify(frame.state)),outputs.get(tick),'Native tick '+tick);
  }
  t.diagnostic(JSON.stringify({playerBytes:Buffer.byteLength(text),rawRequestBytes:bytes,wireBytes:db.sizes[1],
    records:[...sent.keys()],layouts:exact.layouts.length,collisions:exact.collisions.length,
    homes:homes.homes.length,residents:homes.residents.length,housingClock:homes.clock,
    matchedTicks:exact.steps.length,revision:db.read().revision,attemptBytes:db.sizes,playerHash:hash(text)}));
});

test('a lost reply with the old browser image cannot republish that image over the accepted update',async()=>{
  const db=exchange(),before=packet([clock,'7']),accepted=packet([clock,'8']);
  db.checkpoint('0',before);db.checkpoint('1',accepted);
  const pending=JSON.stringify({revision:'1',hash:hash(before),pending:hash(accepted)});
  const browser=device([clock,'7'],[receipt,pending]);
  await createLocalDemoSave(browser,db.checkpoint).initialize();
  assert.deepEqual(db.read(),{revision:'2',checkpoint:accepted});
  assert.equal(browser.rows.get(clock),'8');
  assert.deepEqual(JSON.parse(browser.rows.get(receipt)),{revision:'2',hash:hash(accepted)});
});

test('stale native detail beyond the scene tick cannot replace an openable player image',async t=>{
  const browser=device([seed,'318']),camera=()=>({rightX:1024,rightZ:0,invertedPitch:false});
  const game=createPlateGame(null,{cameraBasis:camera});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,camera,()=>{},browser);
  game.press('right');game.step(7);
  const scene=world.capture(),valid=JSON.stringify(scene);
  assert.ok(world.restore(scene));
  const stale=JSON.parse(valid);
  stale.session.tick--;
  assert.equal(world.restore(stale),false);
  const previous=packet([player,valid],[seed,'318']),db=exchange();
  db.checkpoint('0',previous);db.checkpoint('1',packet([player,JSON.stringify(stale)],[seed,'318']));
  const last=JSON.stringify({revision:'1',hash:hash(previous)});
  browser.rows.set(receipt,last);browser.rows.set(player,valid);
  await createLocalDemoSave(browser,db.checkpoint).initialize();
  assert.equal(hash(browser.rows.get(player)),hash(valid));assert.equal(browser.rows.get(receipt),last);
});

test('an interrupted upload retries, but a competing accepted update stays separate',async()=>{
  const db=exchange(),browser=device([clock,'1']);
  let stop=true,compete=false;
  const save=createLocalDemoSave(browser,(revision,value)=>{
    if(value && stop){stop=false;throw Error('Interrupted before delivery');}
    if(value && compete)db.checkpoint(revision,packet([clock,'4']));
    return db.checkpoint(revision,value);
  });
  await save.initialize();
  assert.equal(db.read().revision,'0');
  assert.equal(JSON.parse(browser.rows.get(receipt)).pending,hash(packet([clock,'1'])));
  await save.flush();
  assert.equal(db.read().revision,'1');
  browser.rows.set(clock,'3');compete=true;
  await save.flush();await save.flush();
  assert.equal(save.conflict,true);assert.equal(browser.rows.get(clock),'3');
  assert.deepEqual(db.read(),{revision:'2',checkpoint:packet([clock,'4'])});
});

test('workspace keys and duplicate records in a supplied checkpoint fail before the first progress write',async()=>{
  const original=packet([clock,'5']),last=JSON.stringify({revision:'1',hash:hash(original)});
  for(const extra of [['wf-scene-catalog-v2','{}'],['max-development-restore-v1','{}'],[clock,'6']]){
    const db=exchange(),browser=device([clock,'5'],[receipt,last],['wf-scene-catalog-v2','private']);
    db.checkpoint('0',original);db.checkpoint('1',packet([clock,'9'],extra));
    const before=[...browser.rows];
    await createLocalDemoSave(browser,db.checkpoint).initialize();
    assert.deepEqual([...browser.rows],before);assert.equal(db.read().revision,'2');
  }
});

test('writer failures remain visible through unrelated flushes until a confirmed player checkpoint',async()=>{
  const prior=JSON.stringify({format:'wf-plate-scene-1',app:{room:'world'},
    session:{format:'wf-plate-session-1',tick:5,actor:{x:1,y:2,z:3}}});
  const browser=device([player,prior]),db=exchange(),alerts=[];
  let cycle,yieldPlayer,eligible=true,mode='quota';
  Object.assign(browser,{setInterval:run=>{cycle=run;},document:{addEventListener(){}},addEventListener(){}});
  const normal=browser.localStorage.setItem;
  browser.localStorage.setItem=(key,text)=>{
    if(key===player && mode==='quota')throw new DOMException('Full','QuotaExceededError');
    if(key!==player || mode!=='discard')normal(key,text);
  };
  const sandbox={onSavePlayer:fn=>{yieldPlayer=fn;},housing:{canAdvance:true,checkpoint(){}},
    population:{checkpoint(){}},mobile:{checkpoint(){}}};
  const save=createLocalDemoSave(browser,db.checkpoint);
  await save.initialize();
  const next=JSON.parse(prior);next.session.tick++;
  save.start(sandbox,()=>{if(eligible)return save.retainPlayer(next);},()=>true,error=>alerts.push(error));
  cycle();await save.flush();
  assert.equal(browser.rows.get(player),prior);
  assert.match(save.status,/checkpoint.*space/i);
  assert.equal(alerts.length,1);
  yieldPlayer();assert.equal(alerts.length,1);
  eligible=false;cycle();await save.flush();
  assert.match(save.status,/checkpoint.*space/i);
  eligible=true;mode='discard';yieldPlayer();
  assert.match(save.status,/checkpoint.*confirm/i);
  assert.equal(browser.rows.get(player),prior);
  mode='confirmed';cycle();await save.flush();
  assert.deepEqual(JSON.parse(browser.rows.get(player)),next);
  assert.match(save.status,/Local SpacetimeDB · save/);
  assert.equal(JSON.parse(decoded(db.read().checkpoint)).records.find(([key])=>key===player)[1],JSON.stringify(next));
});
