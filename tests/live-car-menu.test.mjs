import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {acceptAndroidPort,watchLiveCar} from '../plate/live-car.js';
import {COMMA_DIRECT_ORIGIN} from '../plate/comma-input.js';

test('Car mode keeps Saved driving trails clear of the movable bumper and releases the dialog',()=>{
  const ui=readFileSync(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const controls={isConnected:true,classList:{add(){}},append(){}};
  const window=new EventTarget(),room=new Map();
  let notify,closed=false;
  const bar={left:77,top:401,right:243,bottom:464,height:63};
  const panel=Object.assign(new EventTarget(),{
    open:true,scrollHeight:385,offsetHeight:386,clientHeight:385,
    querySelector:()=>({getBoundingClientRect:()=>bar}),
    getBoundingClientRect:()=>({left:19,right:301}),
    style:{setProperty:(k,v)=>room.set(k,v),removeProperty:k=>room.delete(k)}
  });
  runInNewContext(ui.slice(ui.indexOf('function openCarMode()'),ui.indexOf('function suspendDrivingView()'))+'\nopenCarMode()',{
    panel,window,innerHeight:568,game:{mapId:'world'},hubId:'world',
    list:()=>controls,button:()=>({}),tex:()=>({}),openDrivingTrails(){},openDialog(){},updateDrivingControls(){},
    ResizeObserver:class {constructor(handler){notify=handler;}observe(){}disconnect(){closed=true;}}
  });
  const read=()=>[room.get('--car-above'),room.get('--car-below')];
  notify();assert.deepEqual(read(),['0px','167px']);
  // A queued close from an earlier page must leave the handler active.
  panel.dispatchEvent(new Event('close'));assert.equal(closed,false);
  bar.top=48;bar.bottom=111;window.dispatchEvent(new Event('max:bumper-layout'));
  assert.deepEqual(read(),['111px','0px']);
  bar.top=4;bar.bottom=67;window.dispatchEvent(new Event('resize'));
  assert.deepEqual(read(),['0px','0px']);
  panel.open=false;panel.dispatchEvent(new Event('close'));
  assert.equal(closed,true);assert.equal(room.size,0);
  panel.open=true;window.dispatchEvent(new Event('resize'));assert.equal(room.size,0);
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
  const feed=watchLiveCar(browser),offer=()=>acceptAndroidPort(browser,{
    isTrusted:true,source:null,data:'max.android.v1',ports:[{postMessage:message=>calls.push(message)}]});
  const page=()=>visits.at(-1);
  const ctx={show:next=>{page()?.onClose?.();visits.push(next);}};
  const open=()=>openPassConnection(ctx,()=>{});
  const nearby=()=>page().items.find(item=>item.id==='nearby');
  return {open,offer,feed,nearby,page,navigations,calls,visits};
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

test('an ordinary browser keeps the local entry, and a closed menu stays closed on late handoff',async t=>{
  const h=await mounted(t);
  h.open();h.nearby().run();
  assert.deepEqual(h.navigations,[COMMA_DIRECT_ORIGIN+'/']);
  h.page().onClose?.();
  h.offer();
  assert.equal(h.visits.length,1);
  h.open();assert.equal(h.nearby(),undefined);
});
