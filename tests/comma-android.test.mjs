import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptAndroidPort,watchLiveCar} from '../plate/live-car.js';

function title(url='https://backupstrats.com/'){
  const browser=new EventTarget();
  Object.assign(browser,{top:browser,location:new URL(url),document:new EventTarget(),clearTimeout});
  const port={sent:[],postMessage(msg){this.sent.push(msg);}};
  const offer={source:null,isTrusted:true,data:'max.android.v1',ports:[port]};
  return {browser,port,offer};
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

test('native port isolates live frames, Atlas state, recorder state and commands',()=>{
  const {browser,port,offer}=title('https://backupstrats.com/index.html');
  assert.equal(acceptAndroidPort(browser,offer),true);
  let observed,updates=0;
  browser.addEventListener('max-android-car',event=>observed=event.detail);
  browser.addEventListener('max-android-state',()=>updates++);
  const receive=data=>port.onmessage({data:JSON.stringify(data)});
  receive({recorder:{active:true}});
  receive({atlas:{revision:9}});
  receive({car:{state:'waiting'}});
  assert.equal(observed.state,'waiting');
  assert.equal(updates,2);
  assert.deepEqual(browser.maxAndroid.state,{recorder:{active:true},atlas:{revision:9}});
  assert.equal(browser.maxAndroid.directCar,true);
  browser.maxAndroid.send('atlas.pick',{index:1});
  assert.deepEqual(JSON.parse(port.sent[1]),{action:'atlas.pick',args:{index:1}});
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
