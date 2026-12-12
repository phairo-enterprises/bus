import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {acceptAndroidPort,watchLiveCar,mountCarEntry,carSignalText} from '../plate/live-car.js';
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
  function el(){return {children:[],append(...children){this.children.push(...children);},setAttribute(){}};}
  Object.assign(doc,{hidden:false,body:el(),createElement:el});
  Object.assign(browser,{top:browser,parent:browser,location:new URL(site),document:doc,
    Date:{now:()=>time},
    setTimeout:(cb,ms)=>{pending.set(++serial,{cb,deadline:time+ms});return serial;},
    clearTimeout:id=>pending.delete(id)});
  if(android){
    const port={postMessage(data){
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
  const send=detail=>browser.dispatchEvent(new CustomEvent('max-android-car',{detail}));
  const frame=(data,age=0)=>send({state:'frame',frame:data,observedAtMs:time-age});
  const receive=(site,source,data)=>browser.dispatchEvent(Object.assign(new Event('message'),{origin:site,source,data}));
  return {browser,doc,calls,advance,frame,send,receive,pending};
}
test('fresh native motion reaches the title before mount, one View Car press opens the existing game',()=>{
  const {browser,doc,calls,frame,advance,send}=setup();
  let taps=0;
  mountCarEntry(browser,()=>taps++);
  const feed=watchLiveCar(browser),[entry]=doc.body.children,[button,text]=entry.children;
  assert.deepEqual(calls,[['car.watch',{enabled:true,details:false}]]);
  assert.ok(entry.hidden);
  frame(packet(2),300);
  assert.equal(entry.hidden,false);
  assert.equal(button.textContent,'View Car');
  assert.match(text.textContent,/Live.*Local origin/);
  button.onclick();assert.equal(taps,1);
  assert.deepEqual(feed.current.sample,packet(2).chunk.samples[0]);
  advance(1100);frame(packet(2));advance(100);
  assert.equal(feed.current,null);assert.equal(button.hidden,true);
  assert.match(text.textContent,/Stale/);button.onclick();assert.equal(taps,1);
  send({state:'disconnected'});assert.match(text.textContent,/disconnected/);
  frame(packet(3));assert.equal(button.hidden,false);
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
test('public pages and frames cannot activate the Android network reader',()=>{
  for(const site of [publicHost,publicHost+'/plate/','http://192.168.66.1:12783']){
    const {browser,doc,frame,calls}=setup(site,false);
    if(site.endsWith('/plate/'))browser.top={};
    const feed=watchLiveCar(browser);
    frame(packet(1));
    doc.dispatchEvent(new CustomEvent('wf-comma-input',{detail:{trip,segment:0,sample:packet(1).chunk.samples[0]}}));
    assert.equal(feed.current,null);assert.deepEqual(calls,[]);
  }
});
test('the private paired opener can advertise a live hint without transferring data',()=>{
  const {browser,receive}=setup(publicHost+'/?open=comma#source='+encodeURIComponent(origin)+'&pair='+pair,false);
  const sent=[],opener=browser.opener={postMessage:(...args)=>sent.push(args)};
  let actions=0;
  discoverPairedCar(browser,()=>actions++);
  const caps={type:'wf.comma.capabilities',pair,capabilities:{schema:'wf.comma.capabilities.v1',transport:'bridge',
    chunk:{schema:'wf.comma.trail.v1',ack:true,maxSamples:512,liveHintMs:1500}}};
  receive(origin,{},caps);receive('https://example.org',opener,caps);
  receive(origin,opener,{...caps,pair:'0'.repeat(32)});
  receive(origin,opener,{...caps,capabilities:{...caps.capabilities,transport:'paired'}});
  assert.equal(actions,0);
  receive(origin,opener,caps);receive(origin,opener,caps);assert.equal(actions,1);
  assert.deepEqual(sent,[[{type:'wf.comma.discover',pair},origin]]);
});
