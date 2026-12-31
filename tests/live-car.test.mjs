import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {acceptAndroidPort,watchLiveCar,mountCarEntry,carShortcut,carSignalText,directCarGuidance} from '../plate/live-car.js';
import {discoverPairedCar} from '../plate/pass-app-connection.js';

const publicHost='https://backupstrats.com';
const trip='a4'.repeat(16),pair='b5'.repeat(16),origin='http://192.168.1.10:12783';
test('the title and game entrypoints parse as complete scripts',()=>{
  for(const file of ['../main.js','../plate/plate-ui.js']){
    execFileSync(process.execPath,['--check',fileURLToPath(new URL(file,import.meta.url))]);
  }
});
function packet(index,extra={}){
  return {schema:'wf.comma.live.v1',state:'live',next:index+1,
    chunk:{schema:'wf.comma.trail.v1',trip,segment:0,start:index,
      samples:[{tMs:index*100,xMm:index*30,yMm:index*8,zMm:0,yawMrad:index*27,...extra}]}};
}
function setup(site=publicHost,android=true){
  let time=100000,serial=0;
  const browser=new EventTarget(),doc=new EventTarget(),calls=[],pending=new Map();
  function el(){return {children:[],append(...children){this.children.push(...children);},setAttribute(key,value){this[key]=value;}};}
  Object.assign(doc,{hidden:false,body:el(),createElement:el});
  doc.body.classList={contains:()=>false};
  const key={count:0};
  browser.MAXCommandBoard={spawnTrimmed(root,code){
    assert.equal(root,doc.body);assert.equal(code,'Space');
    key.count++;
    return {panel:el(),show(item){key.item=item;}};
  }};
  browser.key=key;
  Object.assign(browser,{top:browser,parent:browser,location:new URL(site),document:doc,
    Date:{now:()=>time},
    setTimeout:(cb,ms)=>{pending.set(++serial,{cb,deadline:time+ms});return serial;},
    clearTimeout:id=>pending.delete(id)});
  let port;
  if(android){
    port={postMessage(data){
      if(data==='ready')return;
      const {action,args}=JSON.parse(data);
      calls.push([action,args]);
    }};
    assert.equal(acceptAndroidPort(browser,{source:null,isTrusted:true,data:'max.android.v1',ports:[port]}),true);
  }else browser.maxAndroid={directCar:true,send:(...args)=>calls.push(args)};
  function advance(ms){
    time+=ms;
    for(const [id,{cb,deadline}] of pending)if(deadline<=time){pending.delete(id);cb();}
  }
  const send=detail=>port?port.onmessage({data:JSON.stringify({car:detail})}):
    browser.dispatchEvent(new CustomEvent('max-android-car',{detail}));
  const frame=(data,age=0)=>send({state:'frame',frame:data,observedAtMs:time-age});
  const receive=(site,source,data)=>browser.dispatchEvent(Object.assign(new Event('message'),{origin:site,source,data}));
  return {browser,doc,calls,advance,frame,send,receive,pending};
}
test('live signal age uses the recorder and transport clocks, never trip time or the latest duplicate',()=>{
  const {browser,frame,send,advance}=setup();
  const feed=watchLiveCar(browser,{details:true});
  send({state:'waiting'});
  assert.equal(feed.signalAgeMs,null);
  frame({...packet(11),ageMs:250},101);
  assert.equal(feed.signalAgeMs,351);
  advance(41);
  frame({...packet(11),ageMs:0});
  assert.equal(feed.signalAgeMs,392);
  advance(1108);
  assert.equal(feed.signalAgeMs,null);
  frame(packet(12),10);
  assert.equal(feed.state,'live');
  assert.equal(feed.signalAgeMs,null,'legacy receipt has no recorder age');
  frame({...packet(13),ageMs:0});
  assert.equal(feed.signalAgeMs,0);
  send({state:'disconnected'});
  assert.equal(feed.signalAgeMs,null);
});

test('only a confirmed native waiting reply opens the parked view before the first reading',()=>{
  const {browser,doc,send,frame,advance}=setup();
  let opens=0;
  mountCarEntry(browser,()=>opens++);
  const feed=watchLiveCar(browser),key=browser.key;
  function check(state,allowed){
    assert.equal(feed.state,state);assert.equal(feed.canView,allowed);
    assert.equal(Boolean(key.item),allowed);
    if(allowed)assert.equal(key.item.title,'Teleport to LA VT cabinet');
  }
  send({state:'permission'});check('permission',false);feed.connecting();feed.authorize();advance(1500);
  check('waiting',false);
  send({state:'stale'});check('waiting',false);
  doc.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason:'waiting'}}));
  browser.dispatchEvent(new CustomEvent('max-android-car',{detail:{state:'waiting'}}));
  assert.equal(key.count,0);assert.equal(opens,0);
  send({state:'waiting'});check('parked',true);
  assert.equal(key.item.label,'View Car · LA VT');assert.equal(feed.current,null);
  assert.equal(carSignalText(feed.state),'Connected · Local origin · Waiting for live motion');
  key.item.run();assert.equal(opens,1);
  send({state:'disconnected'});check('disconnected',false);
  send({state:'waiting'});check('parked',true);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));check('idle',false);
  send({state:'waiting'});check('idle',false);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));check('idle',false);
  send({state:'waiting'});check('parked',true);
  frame(packet(3));check('live',true);
  send({state:'waiting'});check('stale',false);
  frame(packet(3));check('stale',false);
  frame(packet(4));check('live',true);
  doc.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled:false}}));
  send({state:'waiting'});check('idle',false);
});

test('only accepted waiting replies renew a parked offer, even on a delayed event loop',()=>{
  const {browser,doc,send,advance,frame,pending}=setup();
  let visits=0,changes=0;
  mountCarEntry(browser,()=>visits++);
  const feed=watchLiveCar(browser);
  doc.addEventListener('max-car-state',()=>changes++);
  send({state:'waiting'});
  const press=browser.key.item;
  assert.equal(pending.size,1);
  advance(500);send({state:'waiting'});
  assert.equal(changes,1);assert.equal(pending.size,1);
  advance(1499);assert.equal(feed.state,'parked');assert.equal(feed.canView,true);
  advance(1);assert.equal(feed.state,'disconnected');assert.equal(feed.canView,false);
  press.run();assert.equal(visits,0);assert.equal(pending.size,0);
  send({state:'waiting'});assert.equal(feed.canView,true);assert.equal(browser.key.count,1);
  const clock=browser.Date.now;
  browser.Date.now=()=>clock()+6000;
  press.run();assert.equal(visits,0);assert.equal(feed.canView,false);
  browser.Date.now=clock;
  frame(packet(1));assert.equal(feed.state,'live');
  advance(1499);assert.equal(feed.current.sample.tMs,100);
  advance(1);assert.equal(feed.state,'stale');
  send({state:'waiting'});assert.equal(feed.canView,false);assert.equal(feed.state,'stale');
  frame(packet(2));assert.equal(feed.current.sample.tMs,200);
});

test('the first due frame expires a parked body or measured preview without replacing the pending timer',()=>{
  for(const waiting of [true,false]){
    const {browser,doc,frame,send,pending}=setup();
    const feed=watchLiveCar(browser,{details:true});
    let transitions=0;
    doc.addEventListener('max-car-state',()=>transitions++);
    const clock=browser.Date.now;
    if(waiting)send({state:'waiting'});
    else frame({...packet(1),ageMs:200,preview:{path:[[0,0,0],[0,200,0]],lanes:[]}},300);
    const [[id,alarm]]=pending;
    assert.equal(alarm.deadline,clock()+(waiting?1500:1000));
    assert.equal(transitions,1);
    browser.Date.now=()=>alarm.deadline-1;
    feed.expireIfDue();feed.expireIfDue();
    assert.equal(feed.canView,true);assert.equal(transitions,1);
    if(!waiting)assert.equal(feed.current.preview.path.length,2);
    assert.deepEqual([...pending.keys()],[id]);
    browser.Date.now=()=>alarm.deadline;
    feed.expireIfDue();
    assert.equal(feed.canView,false);assert.equal(feed.current,null);
    assert.equal(feed.state,waiting?'disconnected':'stale');
    assert.equal(pending.size,0);assert.equal(transitions,2);
    alarm.cb();feed.expireIfDue();assert.equal(transitions,2);
    browser.Date.now=clock;
    assert.equal(feed.canView,false);
  }
});

test('detailed legacy replies keep cabin annotations outside the game and page events',()=>{
  const {browser,frame}=setup(),feed=watchLiveCar(browser,{details:true});
  const payload=packet(1,{telemetry:{gear:'park',standstill:true,pitchMrad:0,speedMmps:0,cabin:{state:'observed',x:.2,y:0}}});
  let notified;
  browser.addEventListener('max-android-car',event=>notified=event.detail);
  frame(payload);
  assert.equal(payload.chunk.samples[0].telemetry.cabin.state,'observed');
  assert.equal('cabin' in notified.frame.chunk.samples[0].telemetry,false);
  assert.equal('cabin' in feed.current.sample.telemetry,false);
  assert.equal(feed.current.sample.telemetry.gear,'park');
});

test('the Android title and mounted feed share the remaining 1,500 ms of the recorder sample',()=>{
  const {browser,doc,frame,advance}=setup();
  let taps=0;
  mountCarEntry(browser,()=>taps++);
  const feed=watchLiveCar(browser),key=browser.key;
  frame({...packet(1),ageMs:1100},310);
  assert.equal(feed.current.observedAtMs,browser.Date.now()-1410);
  advance(89);
  assert.equal(feed.state,'live');assert.ok(key.item);const pressed=key.item;
  advance(1);
  assert.equal(feed.current,null);assert.ok(!key.item);assert.match(carSignalText(feed.state),/Stale/);
  pressed.run();assert.equal(taps,0);
  frame({...packet(1),ageMs:0});assert.equal(feed.current,null);
  for(const ageMs of [1190,1500,1550,-1,0.1,null,'34']){
    frame({...packet(2),ageMs},310);
    assert.equal(feed.current,null);
  }
  frame({...packet(2),ageMs:800},-1);assert.equal(feed.current,null);
  frame({...packet(2),ageMs:1490});assert.equal(feed.state,'live');
  advance(10);assert.equal(feed.state,'stale');
  frame(packet(3),1499);assert.equal(feed.state,'live');
  key.item.run();assert.equal(taps,1);
  advance(1);assert.equal(feed.state,'stale');
});

test('fresh native motion reaches the title before mount, one View Car press opens the existing game',()=>{
  const {browser,doc,calls,frame,advance,send}=setup();
  let taps=0;
  mountCarEntry(browser,()=>taps++);
  const feed=watchLiveCar(browser),key=browser.key;
  assert.deepEqual(calls,[['car.watch',{enabled:true,details:false}]]);
  assert.equal(key.count,0);
  frame(packet(2),300);
  assert.equal(key.count,1); const button=key.item;
  assert.equal(button.label,'View Car · LA VT');
  assert.match(carSignalText(feed.state),/Live.*Local origin/);
  button.run();assert.equal(taps,1);
  assert.deepEqual(feed.current.sample,packet(2).chunk.samples[0]);
  advance(1100);frame(packet(2));advance(100);
  assert.equal(feed.current,null);assert.ok(!key.item);
  assert.match(carSignalText(feed.state),/Stale/);button.run();assert.equal(taps,1);
  send({state:'disconnected'});assert.match(carSignalText(feed.state),/disconnected/);
  frame(packet(3));assert.ok(key.item);
  frame({schema:'wf.comma.live.v1',state:'waiting'});assert.equal(feed.current,null);
  assert.equal(feed.state,'stale');
  frame(packet(4));assert.equal(feed.current.sample.tMs,400);
});
test('timestamps, missing measurements, disabled input, hidden pages and repeated samples fail closed',()=>{
  const {browser,doc,frame,calls,advance,pending}=setup(),feed=watchLiveCar(browser);
  for(const age of [-1,1500,60000]){frame(packet(1),age);assert.equal(feed.current,null);}
  for(const field of ['xMm','yMm','zMm','yawMrad','tMs']){
    frame(packet(1,{[field]:undefined}));assert.equal(feed.current,null);
  }
  frame(packet(1));assert.equal(feed.state,'live');
  advance(800);frame(packet(2,{tMs:100}));advance(700);assert.equal(feed.current,null);
  frame(packet(3));assert.equal(feed.state,'live');
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(feed.current,null);assert.equal(pending.size,0);
  assert.deepEqual(calls.at(-1),['car.watch',{enabled:false,details:false}]);
  frame(packet(4));assert.equal(feed.current,null);
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  frame(packet(4));assert.equal(feed.current.sample.tMs,400);
  doc.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled:false,details:true}}));
  assert.equal(feed.state,'idle');assert.equal(feed.current,null);
  frame(packet(5));assert.equal(feed.current,null);
  assert.equal(carSignalText('idle'),'');
});
test('permission, history-only waiting, expired readings, loss and rejoin retain a single title action',()=>{
  const {browser,doc,send,frame,calls,advance,pending}=setup();
  mountCarEntry(browser,assert.fail);
  const feed=watchLiveCar(browser),key=browser.key;
  assert.equal(feed.direct,true);
  assert.match(directCarGuidance(browser),/Join trail Wi-Fi/);
  browser.dispatchEvent(new CustomEvent('max-android-car',{detail:{
    state:'frame',frame:packet(1),observedAtMs:browser.Date.now()
  }}));
  assert.equal(feed.current,null);
  send({state:'permission'});
  assert.equal(key.count,0);feed.connecting();feed.authorize();
  assert.equal(feed.state,'connecting');
  assert.match(carSignalText(feed.state),/Connecting/);
  assert.deepEqual(calls.at(-1),['car.permission',{}]);
  assert.ok(!key.item);
  send({state:'permission'});advance(1900);
  assert.equal(feed.state,'permission');
  feed.connecting();feed.authorize();advance(1500);
  assert.equal(feed.state,'waiting');
  assert.equal(feed.current,null);
  frame(packet(10));advance(110);
  feed.connecting();
  assert.equal(feed.state,'live');
  feed.disconnected();
  assert.equal(pending.size,0);
  assert.match(carSignalText(feed.state),/Offline/);assert.ok(!key.item);
  frame(packet(10));
  assert.equal(feed.state,'disconnected');
  frame(packet(11));assert.equal(feed.state,'live');
  advance(1500);assert.equal(feed.state,'stale');
  assert.equal(key.count,1);assert.ok(!key.item);
});

test('public pages and frames cannot activate the Android network reader',()=>{
  for(const site of [publicHost,publicHost+'/plate/','http://192.168.66.1:12783']){
    const {browser,doc,frame,calls}=setup(site,false);
    if(site.endsWith('/plate/'))browser.top={};
    const feed=watchLiveCar(browser);
    assert.equal(directCarGuidance(browser),'');
    frame(packet(1));
    doc.dispatchEvent(new CustomEvent('wf-comma-input',{detail:{trip,segment:0,sample:packet(1).chunk.samples[0]}}));
    assert.equal(feed.current,null);assert.deepEqual(calls,[]);
  }
});
test('the private paired opener can advertise a live hint without transferring data',()=>{
  const {browser,receive}=setup(publicHost+'/?open=comma#source='+encodeURIComponent(origin)+'&pair='+pair,false);
  const sent=[],opener=browser.opener={postMessage:(...args)=>sent.push(args)};
  let check,timer=null,actions=0,available;
  browser.setInterval=(f,ms)=>{assert.equal(ms,1000);check=f;return timer=1;};
  browser.clearInterval=id=>{assert.equal(id,timer);timer=null;};
  discoverPairedCar(browser,connect=>{actions++;available=connect;});
  const caps={type:'wf.comma.capabilities',pair,capabilities:{schema:'wf.comma.capabilities.v1',transport:'bridge',
    chunk:{schema:'wf.comma.trail.v1',ack:true,maxSamples:512,liveHintMs:1500}}};
  receive(origin,{},caps);receive('https://example.org',opener,caps);
  receive(origin,opener,{...caps,pair:'0'.repeat(32)});
  receive(origin,opener,{...caps,capabilities:{...caps.capabilities,transport:'paired'}});
  assert.equal(actions,0);
  receive(origin,opener,caps);receive(origin,opener,caps);assert.equal(actions,1);
  assert.deepEqual(sent,[[{type:'wf.comma.discover',pair},origin]]);
  assert.equal(typeof available,'function');
  check();assert.equal(actions,1);
  opener.closed=true;
  check();assert.equal(actions,2);
  assert.equal(available,null);assert.equal(timer,null);
  assert.equal(sent.length,1);
});

test('Exit Demo preserves a confirmed car visit across loss and resets protection for the next unpaired visit',async t=>{
  const [{createTouchDemo},{demoSave},{createPlateGame},{sharedJungleWorld}]=await Promise.all([
    import('../plate/touch-demo.js'),import('../plate/demo-save.js'),import('../plate/plate-runtime.js'),
    import('../plate/shared-jungle-world.js')
  ]);
  const {browser,doc,send,frame,advance}=setup(),feed=watchLiveCar(browser);
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const element=()=>Object.assign(new EventTarget(),{dataset:{},append(){},setAttribute(){},remove(){},replaceChildren(){}});
  doc.createElement=element;
  for(const [key,value] of Object.entries({window:browser,document:doc,ObservationMap:{hide(){},clearBackdrop(){}}})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>{if(prior)Object.defineProperty(globalThis,key,prior);else delete globalThis[key];});
  }
  let saved=null;
  const storage={getItem:()=>saved,setItem:(_,v)=>{saved=v;},removeItem:()=>{saved=null;}};
  const root=element();root.demoSlot=demoSave('build',storage);
  const demo=createTouchDemo({root,local:()=>game.getState(),deck:{refresh(){}},leave(){},
    renderer:{setCinematic(){},resetView(){}},canPlay:()=>true,keepCheckpoint:()=>feed.canView});
  const key=code=>demo.context().demo.keys.find(k=>k.code===code).run();
  function pause(){
    demo.start({fresh:true});key('KeyI');assert.ok(root.demoSlot.read().traffic.paused);return saved;
  }
  function exit(expected){
    key('KeyO');
    assert.equal(demo.active,false);
    assert.equal(saved===expected,true,expected?'lost or changed checkpoint':'ordinary Exit retained a checkpoint');
  }
  pause();send({state:'permission'});feed.connecting();advance(1500);exit(null);
  const parked=pause();send({state:'waiting'});assert.equal(feed.canView,true);
  send({state:'disconnected'});assert.equal(feed.canView,false);exit(parked);
  assert.equal(demoSave('build',storage).read().traffic.paused,true);
  pause();exit(null);
  send({state:'waiting'});const ready=pause();
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(feed.canView,false);exit(ready);
  const moving=pause();frame(packet(1));advance(1500);
  assert.equal(feed.state,'stale');exit(moving);
  pause();exit(null);
  pause();frame(packet(2));
  const other=demoSave('build',storage),copy=other.read();
  assert.equal(other.write({...copy,display:{...copy.display,split:!copy.display.split}}),true);
  const newer=saved;
  send({state:'disconnected'});exit(newer);
});

// The public single shell preloads plate-ui behind the still-visible title.
// The mounted-but-hidden game must not replace the title's fresh car action.
test('fresh native car key returns after title expiry even when the world preloaded in the background',()=>{
  const {browser,doc,frame,advance,send}=setup();
  const modes=new Set(['single-shell','immersive-entry']);
  doc.body.classList={contains:mode=>modes.has(mode)};
  let titleCalls=0,gameCalls=0,gameVisible=false;
  mountCarEntry(browser,()=>titleCalls++);
  frame(packet(1));assert.equal(browser.key.item?.id,'app.car.visit');
  advance(1500);assert.ok(!browser.key.item);
  const feed=watchLiveCar(browser);
  // This is the normal main.js background mount, without playing/paused.
  carShortcut(browser,feed).mounted(()=>gameCalls++,()=>gameVisible);
  frame(packet(2));assert.ok(feed.canView);assert.equal(browser.key.item?.id,'app.car.visit');
  browser.key.item.run();assert.equal(titleCalls,1);assert.equal(gameCalls,0);
  modes.add('loading-game');doc.dispatchEvent(new Event('shellstatechange'));assert.ok(!browser.key.item);
  modes.delete('loading-game');modes.add('playing');gameVisible=true;doc.dispatchEvent(new Event('shellstatechange'));
  browser.key.item.run();assert.equal(gameCalls,1);
  send({state:'disconnected'});assert.ok(!browser.key.item);
});
test('standalone mounted plate and paused shell keep their established entry ownership',()=>{
  const {browser,doc,frame}=setup();
  const modes=new Set();doc.body.classList={contains:mode=>modes.has(mode)};
  let gameCalls=0,titleCalls=0;
  const feed=watchLiveCar(browser);
  carShortcut(browser,feed).mounted(()=>gameCalls++,()=>true);
  frame(packet(1));browser.key.item.run();assert.equal(gameCalls,1);
  mountCarEntry(browser,()=>titleCalls++);modes.add('single-shell');modes.add('playing');modes.add('paused');
  doc.dispatchEvent(new Event('shellstatechange'));browser.key.item.run();assert.equal(titleCalls,1);assert.equal(gameCalls,1);
});
