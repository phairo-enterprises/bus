import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {runInNewContext} from 'node:vm';
import 'fake-indexeddb/auto';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {retainDriveObservations} from '../plate/pass-app-observations.js';
import {loadLAGhost} from '../plate/la-ghost.js';
import {appendTrailChunk} from '../plate/comma-trail-store.js';

// Reuse the event DOM without registering the movement suite. Keep the actual
// viewer and range reader. Its draw target is inert in these keyboard tests.
const harness=new URL('./command-board-movement.test.mjs?mounted-drives',import.meta.url);
const renderer=new URL('../plate/saved-trail-renderer.js',import.meta.url);
const hooks=registerHooks({load(url,context,next){
  if(url===harness.href){
    const suite=readFileSync(harness,'utf8');
    const end=suite.indexOf('\ntest(');
    assert.ok(end>suite.indexOf('function fixture(')&&end>0);
    return {format:'module',shortCircuit:true,source:suite.slice(0,end)+'\nexport {fixture,customHud};'};
  }
  if(url===renderer.href)return {format:'module',shortCircuit:true,
    source:'export const createSavedTrailRenderer=surface=>({surface,drawDrivingTrail(){},dispose(){}});'};
  return next(url,context);
}});
let fixture,customHud,openPassAppCommands;
try{
  ({fixture,customHud}=await import(harness.href));
  ({openPassAppCommands}=await import('../plate/pass-app-commands.js'));
}finally{hooks.deregister();}

test('the one-key Comma offer shares the canonical board without changing held actions, layouts or navigation',()=>{
  const memory=customHud(),{win,doc,root,board,panel,cap,keys}=fixture(memory);
  const saved=[...memory.entries()];
  const action=win.MAXCommandBoard.spawnTrimmed(root,'Space');
  assert.equal(action.panel.parentElement,undefined);
  let visits=0;
  const item={id:'app.car.visit',label:'View Car · LA VT',run:()=>visits++};
  action.show(item);
  const [b]=action.panel.querySelectorAll('button');
  assert.equal(action.panel.querySelectorAll('button').length,1);
  assert.equal(b.dataset.code,'Space');assert.equal(b.dataset.command,item.id);
  assert.notEqual(cap('Space'),b);
  action.panel.contains=target=>target===b;
  const press=()=>action.panel.emit('pointerdown',{target:b,pointerId:19});
  const end=target=>{doc.hit=target;win.emit('pointerup',{pointerId:19});};
  press();end(cap('Space'));assert.equal(visits,0);
  press();win.emit('pointercancel',{pointerId:19});end(b);assert.equal(visits,0);
  press();action.show(null);end(b);assert.equal(visits,0);
  assert.equal(action.panel.parentElement,null);
  action.show(item);press();action.show(item);end(b);assert.equal(visits,1);
  action.show(null);action.panel.emit('click',{target:b});assert.equal(visits,1);
  assert.deepEqual([...memory.entries()],saved);
  assert.deepEqual(keys,[]);board.openApps();assert.equal(board.visible,true);
  assert.equal(root.querySelector('.command-board'),panel);
});

function mount(t,openLATrail){
  const notices=[],frames=new Set(),pending=[];
  const app={id:'comma',label:'PassApp',run:()=>openPassAppCommands({...feature.begin('PassApp','comma'),openLATrail,toast:m=>notices.push(m)})};
  const f=fixture(customHud(),undefined,[app]),{board,panel,win,doc,root}=f,grid=panel.querySelector('.cb-grid');
  const feature=createFeatureKeyboard(root,()=>board,m=>notices.push(m));
  const previous=globalThis.document;
  globalThis.document=doc;
  t.after(()=>{board.close();if(previous)globalThis.document=previous;else delete globalThis.document;});
  Object.assign(win,{navigator:{},performance:{now:()=>0},requestAnimationFrame:fn=>{frames.add(fn);return fn;},cancelAnimationFrame:fn=>frames.delete(fn)});
  for(const target of [doc,win])target.removeEventListener=(type,fn)=>{
    target.listeners.set(type,(target.listeners.get(type)||[]).filter(handler=>handler!==fn));
  };
  const make=doc.createElement;
  doc.createElement=tag=>{
    const node=make(tag);
    Object.defineProperty(node,'childElementCount',{get:()=>node.children.length});
    if(tag==='input'){
      node.setAttribute('type','text');
      Object.assign(node,{getClientRects:()=>[{}],select(){this.selectionStart=0;this.selectionEnd=this.value.length;}});
    }
    return node;
  };
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:win,AbortController});
  // Observe promises started by the mounted keys. Never invoke a saved action.
  const track=fn=>fn&&((...args)=>{
    const value=fn(...args);
    if(value?.then)pending.push(value);
    return value;
  });
  const show=board.openPage;
  board.openPage=page=>show({...page,back:track(page.back),items:page.items.map(item=>({...item,run:track(item.run)}))});
  function hit(cap){
    const event={code:cap.dataset.code,target:doc.activeElement??f.canvas};
    win.emit('keydown',event);win.emit('keyup',event);
  }
  function releaseCap(cap,pointerId){
    doc.hit=cap;win.emit('pointerup',{pointerId});panel.releasePointerCapture(pointerId);
    win.emit('lostpointercapture',{pointerId});
  }
  function findKey(id){
    // Walk the real compact pages. A hidden control or direct callback does
    // not establish that a player can reach the saved-drive action.
    for(const direction of ['board.prev-page','board.next-page']){
      for(let turn=0;turn<64&&!f.command(id);turn++){
        const step=f.command(direction);
        if(!step)break;
        assert.ok(!step.hidden&&!step.disabled&&!step.hasAttribute('data-concealed'));
        // The visible pager borrows a cap without rebinding its hardware key.
        panel.emit('pointerdown',{target:step,pointerId:31});
        releaseCap(step,31);
      }
    }
    const cap=f.command(id);
    assert.ok(cap&&!cap.disabled&&!cap.hidden&&!cap.hasAttribute('data-concealed'),id+' on '+board.pageId);
    return cap;
  }
  function key(id){
    if(id==='board.back')win.MAXCommandBoard.current(doc).bumperInput(id,'bumper:tap','click');
    else hit(findKey(id));
    return pending.pop();
  }
  function reading(){
    const content=root.querySelector('.plate-feature-content');
    return content?.querySelectorAll('p').map(el=>el.textContent).join('\n')??'';
  }
  root.clientWidth=win.innerWidth;root.clientHeight=win.innerHeight;win.emit('resize');
  board.openMenu();key('app.comma');assert.equal(board.pageId,'passapp');
  assert.equal(f.command('drives').closest('.command-board').dataset.instance,'comma.passapp');
  return {...f,grid,key,findKey,reading,frames,notices,release(id,pointerId){
    releaseCap(f.command(id),pointerId);return pending.pop();
  }};
}

// Hold the completion notification of a real read without changing its data.
function delayRead(t){
  const waiting=new Map(),transaction=IDBDatabase.prototype.transaction;
  t.mock.method(IDBDatabase.prototype,'transaction',function(names,...args){
    const tx=transaction.call(this,names,...args),key=String(names);
    if(tx.mode==='readonly'&&waiting.has(key)){
      const ready=waiting.get(key);waiting.delete(key);
      tx.addEventListener('complete',event=>{
        event.stopImmediatePropagation();ready(()=>tx.oncomplete(event));
      });
    }
    return tx;
  });
  return store=>new Promise(resolve=>waiting.set(store,resolve));
}

const chunk=(trip,start,count=512,segment=0)=>({trip,segment,start,
  samples:Array.from({length:count},(_,i)=>({tMs:(start+i)*50,xMm:start+i,yMm:0,zMm:0,yawMrad:0}))});
async function sparse(trip){
  for(const start of [0,570,1082,1594,2106])await retainDriveObservations([chunk(trip,start,start===2106?3:512)],'keyboard range');
}

test('Replay in LA uses the entire chosen drive from a 512-point view',async t=>{
  const trip='f7'.repeat(16);
  await sparse(trip);
  let ghost;
  const f=mount(t,async (group,active)=>{ghost=await loadLAGhost(group,active);});
  const consolePage=()=>f.root.querySelector('.plate-feature-content').getAttribute('data-feature-id');
  assert.equal(consolePage(),'passapp');
  await f.key('drives');
  assert.equal(consolePage(),'passapp-drives');
  assert.match(f.reading(),/Select a segment → Export original observations for the full trip/);
  await f.key(trip+'/0');
  assert.equal(consolePage(),'passapp-replay');
  assert.match(f.reading(),/Original offsets 0–511/);
  await f.key('replay-la');
  assert.deepEqual(f.notices,[]);
  assert.equal(ghost.path.points.length,2051);
  assert.equal(ghost.path.points.at(-1).tMs,2108*50);
  assert.equal(ghost.path.points[512].move,true);
});

test('the raw download contains the full selected trip, including other segments and gaps',async t=>{
  const trip='f9'.repeat(16);
  await sparse(trip);
  await retainDriveObservations([chunk(trip,0,3,1),chunk('fa'.repeat(16),0,4)],'keyboard range');
  const f=mount(t,async()=>{});
  await f.key('drives');await f.key(trip+'/0');
  assert.match(f.reading(),/Original offsets 0–511/);
  let filename,raw;
  t.mock.method(URL,'createObjectURL',blob=>{raw=blob;return 'blob:local';});
  const create=f.doc.createElement;
  f.doc.createElement=tag=>{
    const node=create(tag);
    if(tag==='a')node.click=()=>{filename=node.download;};
    return node;
  };
  const timer=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>ms===60000?undefined:timer(fn,ms,...args));
  await f.key('export-observations');
  assert.equal(filename,'max-observations-'+trip+'.json');
  assert.match(f.notices.at(-1),/Download requested/);
  const archive=JSON.parse(await raw.text());
  assert.equal(archive.schema,'wf.max.passapp.observations.v1');
  const segments=archive.chunks.filter(entry=>entry.kind==='segment');
  assert.deepEqual(segments.map(r=>[r.meta.trip,r.meta.segment]),[[trip,0],[trip,1]]);
  const samples=archive.chunks.flatMap(entry=>entry.rows??[]);
  assert.equal(samples[512].index,570);
  assert.equal(samples[2050].index,2108);
  assert.equal(samples[2051].index,0);
  assert.deepEqual(archive.chunks.at(-1),{kind:'end',segments:2,observations:2054});
});

test('original export checks and shares the exact selected trip file without a second delivery',async t=>{
  const trip='ec'.repeat(16);
  await retainDriveObservations([chunk(trip,0,2),chunk(trip,4,1),chunk(trip,0,3,1)],'original export');
  const f=mount(t);
  await f.key('drives');await f.key(trip+'/1');
  const {exportDriveObservations}=await import('../plate/pass-app-observation-archive.js');
  const raw=async()=>(await exportDriveObservations(trip)).blob.text(),before=await raw();
  const create=t.mock.method(URL,'createObjectURL',()=>{throw Error('unexpected download');});
  let checked,shared;
  Object.assign(f.win.navigator,{
    canShare:data=>{checked=data;return true;},
    share:async data=>{shared=data;}
  });
  await f.key('export-observations');
  assert.ok(shared);assert.equal(checked,shared);
  assert.deepEqual(Object.keys(shared),['files']);
  const [file]=shared.files;
  assert.equal(shared.files.length,1);assert.ok(file instanceof File);
  assert.equal(file.name,'max-observations-'+trip+'.json');assert.equal(file.type,'application/json');
  assert.equal(await file.text(),before);assert.equal(await raw(),before);
  assert.deepEqual(JSON.parse(before).chunks.at(-1),{kind:'end',segments:2,observations:6});
  assert.equal(create.mock.callCount(),0);
  assert.match(f.notices.at(-1),/Share requested/);
  assert.match(f.reading(),/Save unconfirmed/);
  assert.equal(f.board.pageId,'passapp-replay');
});

test('unsupported or unavailable file sharing retains the original download and separate recovery guidance',async t=>{
  const trip='ed'.repeat(16);
  await retainDriveObservations([chunk(trip,0,3)],'fallback');
  const f=mount(t);
  await f.key('drives');await f.key(trip+'/0');
  const nav=f.win.navigator,create=f.doc.createElement;
  let shares=0,downloads=0,blocked=false;
  nav.share=async()=>{shares++;};
  f.doc.createElement=tag=>{
    const e=create(tag);
    if(tag==='a')e.click=()=>{downloads++;if(blocked)throw Error('ignored by host');};
    return e;
  };
  const urls=[],clean=[],timer=globalThis.setTimeout;
  t.mock.method(URL,'createObjectURL',blob=>{assert.equal(blob.type,'application/json');return 'blob:'+urls.push(blob);});
  t.mock.method(URL,'revokeObjectURL',url=>clean.push(url));
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>ms===60000?fn():timer(fn,ms,...args));
  for(const probe of [undefined,()=>false,()=>{throw Error('file check denied');},()=>true]){
    nav.canShare=probe;
    nav.userActivation={isActive:downloads!==3};
    await f.key('export-observations');
    assert.match(f.reading(),/Download requested.*Save unconfirmed/);
    assert.match(f.reading(),/Comma Trails → Recorded drive → Download seed/);
    assert.match(f.reading(),/Separate log\. No MAX-only data/);
  }
  blocked=true;
  await f.key('export-observations');
  assert.match(f.reading(),/Download unavailable/);
  assert.match(f.reading(),/Download seed/);
  assert.equal(shares,0);assert.equal(downloads,5);
  assert.deepEqual(clean,['blob:1','blob:2','blob:3','blob:4','blob:5']);
});

test('cancel, refusal and a late file share leave the original page and stored observations intact',async t=>{
  const trip='ee'.repeat(16);
  await retainDriveObservations([chunk(trip,0,3)],'share cancellation');
  const f=mount(t);
  await f.key('drives');await f.key(trip+'/0');
  const nav=f.win.navigator;
  nav.canShare=()=>true;
  const create=t.mock.method(URL,'createObjectURL',()=>{throw Error('unexpected download');});
  for(const kind of ['AbortError','NotAllowedError']){
    nav.share=async()=>{throw new DOMException('private host detail',kind);};
    await f.key('export-observations');
    assert.match(f.reading(),kind==='AbortError'?/Share canceled or unavailable/:/Share failed/);
    assert.match(f.reading(),/Download seed/);
    assert.doesNotMatch(f.reading(),/private host detail/);
  }
  const ready=Promise.withResolvers(),done=Promise.withResolvers();
  nav.share=()=>{ready.resolve();return done.promise;};
  const count=f.notices.length;
  const request=f.key('export-observations');await ready.promise;
  await f.key('board.back');await f.key(trip+'/0');
  done.resolve();await request;
  assert.equal(create.mock.callCount(),0);
  assert.equal(f.notices.length,count);assert.doesNotMatch(f.reading(),/Share requested|Download seed/);
  assert.equal(f.board.pageId,'passapp-replay');
});

test('an interrupted original read sends no file and retains recovery instructions on the same page',async t=>{
  const trip='ef'.repeat(16);
  await retainDriveObservations([chunk(trip,0,4)],'interruption');
  const f=mount(t);
  await f.key('drives');await f.key(trip+'/0');
  const nav=f.win.navigator;
  let shares=0;
  Object.assign(nav,{canShare:()=>true,share:async()=>{shares++;}});
  const create=t.mock.method(URL,'createObjectURL',()=>{throw Error('unexpected download');});
  const delay=delayRead(t),ready=delay('segments,samples'),request=f.key('export-observations'),finish=await ready;
  f.doc.hidden=true;finish();await request;f.doc.hidden=false;
  assert.match(f.reading(),/Export interrupted.*No file requested/);
  const tx=IDBDatabase.prototype.transaction;
  const failure=t.mock.method(IDBDatabase.prototype,'transaction',function(names,...options){
    if(String(names)==='segments,samples')throw Error('storage refused');
    return tx.call(this,names,...options);
  });
  await f.key('export-observations');
  assert.match(f.reading(),/Archive preparation failed.*No file requested/);
  assert.match(f.reading(),/Download seed/);
  assert.equal(create.mock.callCount(),0);assert.equal(shares,0);
  failure.mock.restore();
  await f.key('export-observations');
  assert.equal(shares,1);assert.match(f.reading(),/Share requested/);
  assert.doesNotMatch(f.reading(),/Archive preparation failed/);
  await f.key('board.back');
  const failPreview=t.mock.method(IDBDatabase.prototype,'transaction',function(names,...options){
    if(String(names)==='samples')throw Error('Preview refused');
    return tx.call(this,names,...options);
  });
  await f.key(trip+'/0');failPreview.mock.restore();
  assert.equal(f.board.pageId,'passapp-replay-error');
  await f.key('export-observations');
  assert.equal(shares,2);assert.match(f.reading(),/Share requested/);
  assert.match(f.reading(),/Download seed/);
});

test('a browser accepting a fitted download request supplies no file delivery receipt',async t=>{
  const trip='f1'.repeat(16);
  await appendTrailChunk({schema:'wf.comma.trail.v1',...chunk(trip,0,3)});
  const f=mount(t,async()=>{});
  await f.key('drives');await f.key(trip+'/0');
  let requested;
  const create=f.doc.createElement;
  f.doc.createElement=tag=>{
    const node=create(tag);
    if(tag==='a')node.click=()=>{requested=node.download;};
    return node;
  };
  const timer=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>ms===60000?undefined:timer(fn,ms,...args));
  t.mock.method(URL,'createObjectURL',()=> 'blob:request');
  await f.key('export');
  assert.match(requested,/^max-replay-[0-9a-f]{12}\.json$/);
  assert.match(f.notices.at(-1),/^Download requested · Fitted drive · SHA-256 [0-9a-f]{64}$/);
});

test('leaving the viewer before its full-trip read completes cancels the download',async t=>{
  const trip='fb'.repeat(16);
  await sparse(trip);
  const f=mount(t,async()=>{}),delay=delayRead(t);
  await f.key('drives');await f.key(trip+'/0');
  const create=t.mock.method(URL,'createObjectURL',()=>{throw Error('discarded export');});
  const pending=delay('segments,samples'),request=f.key('export-observations'),resume=await pending;
  const listing=delay('labels'),back=f.key('board.back'),release=await listing;
  resume();await request;
  assert.equal(create.mock.callCount(),0);
  release();await back;
  assert.equal(f.board.pageId,'passapp-drives');
  assert.deepEqual(f.notices,[]);
});

test('Back cancels the pending LA visit before a delayed drive list appears',async t=>{
  const trip='f8'.repeat(16);
  await sparse(trip);
  let arrived=false;
  const f=mount(t,async (group,active)=>{
    try{if(await loadLAGhost(group,active))arrived=true;}
    catch(error){if(error.name!=='AbortError')throw error;}
  }),delay=delayRead(t);
  await f.key('drives');await f.key(trip+'/0');
  const pending=delay('samples'),opening=f.key('replay-la'),resume=await pending;
  const listing=delay('labels'),back=f.key('board.back'),release=await listing;
  resume();await opening;
  assert.equal(arrived,false);
  release();await back;
  assert.equal(f.board.pageId,'passapp-drives');
  assert.deepEqual(f.notices,[]);
});

for(const [id,request] of [['d3','range read'],['d4','bookmark read'],['d5','next-range'],['d6','find-offset']]){
  test('Back to Saved drives supersedes a pending '+request+' on the mounted keyboard',async t=>{
    const trip=id.repeat(16);
    await sparse(trip);
    const f=mount(t),delay=delayRead(t);
    await f.key('drives');await f.key(trip+'/0');
    assert.match(f.reading(),/Original offsets 0–511/);
    const bookmark=request==='bookmark read';
    if(bookmark){
      await f.key('bookmark');await f.key('next-range');
      assert.match(f.reading(),/Original offsets 570–1081/);
    }
    let finish;
    if(request.endsWith('read')){
      const started=delay(bookmark?'marks':'samples');
      const action=f.key(bookmark?'next-bookmark':'next-range'),release=await started;
      finish=()=>{release();return action;};
    }else{
      f.panel.emit('pointerdown',{target:f.findKey(request),pointerId:11});
      assert.ok(f.panel.hasPointerCapture(11));
      finish=()=>f.release(request,11);
    }
    const prior=f.reading(),listing=delay('labels'),back=f.key('board.back'),releaseList=await listing;
    await finish();
    const beforeList=f.reading(),field=f.board.editingField;
    releaseList();await back;
    assert.equal(f.board.pageId,'passapp-drives');
    assert.equal(beforeList,prior);assert.equal(field,null);
    assert.equal(f.frames.size,0);assert.deepEqual(f.notices,[]);
    assert.equal(f.root.querySelector('.cb-grid'),f.grid);assert.deepEqual(f.keys,[]);
  });
}
