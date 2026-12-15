import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {acceptAndroidPort,watchLiveCar} from '../plate/live-car.js';
import {COMMA_DIRECT_ORIGIN} from '../plate/comma-input.js';

test('Car mode uses the command keyboard for viewing, supported seats, local fallback and saved trails',()=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const state={enabled:true,camera:'follow',mounted:false,details:false};
  const calls=[];
  let page;
  const ctx={show:p=>{page=p;}};
  const flags={visible:true,permission:false,visit:true,enterPlay:false,showRide:true,canView:true,label:'Avatar view',nearby:true};
  const env={ctx,flags,game:{mapId:'backup-strats',driving:state},hubId:'backup-strats',laMap:{},pairedCar:null,
    carFeed:{direct:false},location:{assign:url=>calls.push(url)},isCommaLocalOrigin:()=>false,COMMA_DIRECT_ORIGIN,
    closeDialog:()=>calls.push('close'),visitCar:action=>calls.push(action),selectCarCamera:mode=>calls.push(mode),
    carInfo:{},openDrivingTrails:()=>calls.push('saved'),viewCar:()=>calls.push('view')};
  const paint=()=>runInNewContext(ui.slice(ui.indexOf('function showCarPage('),ui.indexOf('function showMapCommands('))+'\nshowCarPage(ctx,flags);',env);
  const run=id=>page.items.find(item=>item.id===id).run();
  paint();assert.equal(page.id,'car');
  run('nearby');run('saved');run('lens');run('ride');run('teleport');run('avatar');
  assert.deepEqual(calls,[COMMA_DIRECT_ORIGIN+'/','saved','close','director','close','ride','close','teleport','close',null]);
  env.carFeed.direct=true;
  run('nearby');assert.equal(calls.at(-1),null);
  flags.nearby=flags.visit=false;state.mounted=true;paint();
  assert.ok(!page.items.some(item=>['teleport','ride','nearby'].includes(item.id)));
  run('dismount');assert.equal(calls.at(-1),'dismount');
  // A recording can be open before a verified local car becomes available.
  env.laVisit={};env.laMap={recorded:true};state.mounted=false;state.camera=null;
  const priorCalls=calls.length;
  flags.canView=false;paint();
  assert.ok(page.items.some(i=>i.id==='avatar'));
  assert.ok(!page.items.some(i=>i.id==='view'));
  flags.canView=true;paint();
  assert.equal(page.items.filter(i=>i.id==='view').length,1);
  assert.ok(page.items.some(i=>i.id==='avatar'));
  assert.equal(calls.length,priorCalls);
  run('view');assert.equal(calls.at(-1),'view');
  state.camera='follow';paint();assert.ok(!page.items.some(i=>i.id==='view'));
  assert.doesNotMatch(ui,/driving-controls|driving-avatar-switch|la-start-map|car-options|driving-vehicle-readout/);
});

async function mounted(t){
  const {openPassConnection}=await import('../plate/pass-app-connection.js?'+encodeURIComponent(t.name));
  const doc=new EventTarget(),browser=new EventTarget(),visits=[],navigations=[],calls=[];
  const address={origin:'https://backupstrats.com',pathname:'/',hash:'',search:'',assign:target=>navigations.push(target)};
  doc.createElement=()=>Object.assign(new EventTarget(),{removeAttribute(name){delete this[name];}});
  Object.assign(browser,{top:browser,parent:browser,opener:null,location:address,document:doc,
    setTimeout:()=>0,clearTimeout:()=>{}});
  for(const [key,value] of Object.entries({document:doc,window:browser,location:address})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key];});
  }
  const feed=watchLiveCar(browser),port={postMessage:message=>calls.push(message)};
  const offer=()=>acceptAndroidPort(browser,{isTrusted:true,source:null,data:'max.android.v1',ports:[port]});
  const send=state=>port.onmessage({data:JSON.stringify({car:{state}})});
  const page=()=>visits.at(-1);
  const ctx={show:next=>{page()?.onClose?.();visits.push(next);}};
  const open=()=>openPassConnection(ctx,()=>{});
  const nearby=()=>page().items.find(item=>item.id==='nearby');
  return {open,offer,send,feed,nearby,page,navigations,calls,visits};
}

test('a delayed Android offer retires the browser-only action from the open Comma connection page',async t=>{
  const h=await mounted(t);
  h.open();
  const prior=h.nearby();
  assert.equal(prior.label,'Open nearby Comma');
  assert.equal(h.offer(),true);assert.equal(h.feed.direct,true);
  assert.equal(h.nearby(),undefined);
  assert.match(h.page().description,/Join trail Wi-Fi/);
  prior.run();
  assert.deepEqual(h.navigations,[]);
  assert.ok(h.calls.some(message=>message.includes('car.watch')));
});

test('the open native connection follows confirmation, disconnection and renewal without a second setup',async t=>{
  const h=await mounted(t);
  h.offer();h.open();
  assert.match(h.page().description,/Join trail Wi-Fi/);
  const requests=h.calls.length;
  h.send('waiting');
  assert.match(h.page().description,/Connected/);
  const connected=h.page();
  h.send('waiting');
  assert.equal(h.page(),connected);
  h.send('disconnected');
  assert.match(h.page().description,/join the network/i);
  assert.doesNotMatch(h.page().description,/scan|QR|Join trail Wi-Fi|pair again/i);
  assert.equal(h.feed.canView,false);
  h.send('waiting');
  assert.match(h.page().description,/Connected/);
  h.send('permission');
  assert.match(h.page().description,/permission/i);
  h.page().onClose();
  const count=h.visits.length;
  h.send('waiting');h.send('disconnected');
  assert.equal(h.visits.length,count);
  assert.equal(h.calls.length,requests);
});

test('an ordinary browser keeps the local entry, and a closed menu stays closed on late handoff',async t=>{
  const h=await mounted(t);
  h.open();h.nearby().run();
  assert.deepEqual(h.navigations,[COMMA_DIRECT_ORIGIN+'/']);
  h.page().onClose?.();
  h.offer();
  assert.equal(h.visits.length,1);
  h.open();assert.equal(h.nearby(),undefined);
});
