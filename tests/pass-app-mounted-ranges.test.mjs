import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {runInNewContext} from 'node:vm';
import 'fake-indexeddb/auto';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {retainDriveObservations} from '../plate/pass-app-observations.js';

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

function mount(t){
  const notices=[],frames=new Set(),pending=[];
  const app={id:'comma',label:'PassApp',run:()=>openPassAppCommands({...feature.begin('PassApp'),toast:m=>notices.push(m)})};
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
  function key(id){
    const cap=f.command(id);
    assert.ok(cap&&!cap.disabled&&!cap.hidden&&!cap.hasAttribute('data-concealed'),id+' on '+board.pageId);
    const event={code:cap.dataset.code,target:doc.activeElement??f.canvas};
    win.emit('keydown',event);win.emit('keyup',event);
    return pending.pop();
  }
  function reading(){
    const content=root.querySelector('.plate-feature-content');
    return content?.querySelectorAll('p').map(el=>el.textContent).join('\n')??'';
  }
  board.openMenu();key('app.comma');assert.equal(board.pageId,'passapp');
  return {...f,grid,key,reading,frames,notices,release(id,pointerId){
    doc.hit=f.command(id);win.emit('pointerup',{pointerId});panel.releasePointerCapture(pointerId);
    win.emit('lostpointercapture',{pointerId});return pending.pop();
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
      f.panel.emit('pointerdown',{target:f.command(request),pointerId:11});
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
