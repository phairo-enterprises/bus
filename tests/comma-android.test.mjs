import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptAndroidPort,watchLiveCar} from '../plate/live-car.js';

function title(url='https://backupstrats.com/'){
  const browser=new EventTarget();
  Object.assign(browser,{top:browser,location:new URL(url),document:new EventTarget(),clearTimeout});
  const classes=new Set();
  browser.document.body={classList:{contains:key=>classes.has(key)}};
  const port={sent:[],postMessage(msg){this.sent.push(msg);}};
  const offer={source:null,isTrusted:true,data:'max.android.v1',ports:[port]};
  return {browser,port,offer,classes};
}

test('the hosted bridge accepts only an authentic main-frame Android title offer',()=>{
  for(const url of ['https://appassets.androidplatform.net/', 'https://backupstrats.com/plate/',
    'http://backupstrats.com/','https://backupstrats.com:3443/','https://backupstrats.com.example/']){
    const {browser,port,offer}=title(url);
    assert.equal(acceptAndroidPort(browser,offer),false,url);
    assert.equal(browser.maxAndroid,undefined);
    assert.deepEqual(port.sent,[]);
  }
  const {browser,port,offer}=title();
  browser.top={};
  assert.equal(acceptAndroidPort(browser,offer),false);
  browser.top=browser;
  for(const change of [{source:{}},{source:browser},{isTrusted:false},{data:'other'},{ports:[]},{ports:[port,port]}]){
    assert.equal(acceptAndroidPort(browser,{...offer,...change}),false);
    assert.equal(browser.maxAndroid,undefined);
  }
  assert.deepEqual(port.sent,[]);
  assert.equal(acceptAndroidPort(browser,offer),true);
  assert.equal(acceptAndroidPort(browser,offer),false);
  assert.deepEqual(port.sent,['ready']);
});

test('native port isolates live frames, Atlas state, recorder state and commands',async()=>{
  const {browser,port,offer,classes}=title('https://backupstrats.com/index.html');
  assert.equal(acceptAndroidPort(browser,offer),true);
  const android=browser.maxAndroid;
  let observed,updates=0;
  browser.addEventListener('max-android-car',event=>observed=event.detail);
  browser.addEventListener('max-android-state',()=>updates++);
  const receive=data=>port.onmessage({data:JSON.stringify(data)});
  // Neither a title nor an unrelated game route subscribes to private data.
  receive({visit:0,recorder:{active:true}});
  android.send('sessions');
  receive({car:{state:'waiting'}});
  assert.equal(observed.state,'waiting');
  assert.deepEqual(android.state,{});
  assert.equal(updates,0);
  classes.add('playing');
  browser.document.dispatchEvent(new Event('shellstatechange'));
  assert.deepEqual(port.sent,['ready']);
  const leaveRecorder=android.observe('recorder');
  assert.deepEqual(JSON.parse(port.sent[1]),{action:'native.view',args:{panel:'recorder'},visit:1});
  receive({visit:1,atlas:{revision:7}});
  receive({visit:1,recorder:{active:true}});
  assert.deepEqual(android.state,{recorder:{active:true}});
  assert.equal(updates,1);
  android.send('atlas.pick',{index:1});
  assert.equal(port.sent.length,2);
  leaveRecorder();
  const leaveAtlas=android.observe('atlas');
  await Promise.resolve();
  assert.deepEqual(android.state,{});
  assert.deepEqual(JSON.parse(port.sent[2]),{action:'native.view',args:{panel:'atlas'},visit:2});
  receive({visit:1,recorder:{active:true}});
  receive({visit:2,atlas:{revision:9}});
  assert.deepEqual(android.state,{atlas:{revision:9}});
  android.send('erase',{confirm:true});
  android.send('atlas.pick',{index:1});
  assert.deepEqual(JSON.parse(port.sent[3]),{action:'atlas.pick',args:{index:1},visit:2});
  leaveAtlas();
  await Promise.resolve();
  assert.deepEqual(JSON.parse(port.sent[4]),{action:'native.view',args:{panel:''},visit:3});
  receive({visit:2,atlas:{revision:10}});
  assert.deepEqual(android.state,{});
  assert.equal(updates,2);
});

test('pause, visibility loss and a later visit reject stale native replies without polling between redraws',async()=>{
  const {browser,port,offer,classes}=title();
  classes.add('playing');
  acceptAndroidPort(browser,offer);
  const android=browser.maxAndroid;
  const first=android.observe('recorder');
  first();
  const leave=android.observe('recorder');
  await Promise.resolve();
  assert.equal(port.sent.length,2);
  const receive=visit=>port.onmessage({data:JSON.stringify({visit,recorder:{frame:'local'}})});
  receive(1);
  assert.equal(android.state.recorder.frame,'local');
  browser.document.hidden=true;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(android.state,{});
  browser.document.hidden=false;
  browser.document.dispatchEvent(new Event('visibilitychange'));
  receive(1);
  assert.deepEqual(android.state,{});
  receive(3);
  assert.equal(android.state.recorder.frame,'local');
  classes.add('paused');
  browser.document.dispatchEvent(new Event('shellstatechange'));
  assert.deepEqual(android.state,{});
  leave();
  await Promise.resolve();
  classes.delete('paused');
  browser.document.dispatchEvent(new Event('shellstatechange'));
  assert.deepEqual(port.sent.slice(1).map(message=>JSON.parse(message).args.panel),['recorder','','recorder','']);
});

test('a native port arriving after game mount reconnects once with the existing settings',()=>{
  const {browser,port,offer}=title();
  const feed=watchLiveCar(browser,{enabled:false,details:true});
  assert.deepEqual(port.sent,[]);
  assert.equal(acceptAndroidPort(browser,offer),true);
  assert.equal(feed,watchLiveCar(browser));
  assert.deepEqual(port.sent,['ready',JSON.stringify({action:'car.watch',args:{enabled:false,details:true}})]);
  browser.document.dispatchEvent(new CustomEvent('wf-comma-config',{detail:{enabled:true,details:false}}));
  assert.equal(port.sent.length,3);
  assert.deepEqual(JSON.parse(port.sent.at(-1)),{action:'car.watch',args:{enabled:true,details:false}});
});
