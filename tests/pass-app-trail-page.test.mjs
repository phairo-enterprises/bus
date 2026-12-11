import test from 'node:test';
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {createRequire} from 'node:module';
import {openPassAppCommands} from '../plate/pass-app-commands.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {appendTrailChunk} from '../plate/comma-trail-store.js';
import {readDriveObservations} from '../plate/pass-app-observations.js';

if(!globalThis.indexedDB)await import('fake-indexeddb/auto');
const three=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(t){
  const doc=new EventTarget(),win=new EventTarget(),callbacks=new Map(),resources=new Set(),renderers=[];
  const observers=new Set();
  let now=0,sequence=0,page;
  Object.assign(win,{
    performance:{now:()=>now},
    requestAnimationFrame(fn){callbacks.set(++sequence,fn);return sequence;},
    cancelAnimationFrame(id){callbacks.delete(id);},
    ResizeObserver:class {
      observe(){observers.add(this);}
      disconnect(){observers.delete(this);}
    }
  });
  Object.assign(doc,{defaultView:win,hidden:false,createElement(tag){
    const element={tag,ownerDocument:doc,children:[],style:{},setAttribute(){},
      append(...children){for(const child of children){child.parent=this;this.children.push(child);}},
      get childElementCount(){return this.children.length;},
      remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);}};
    if(tag==='canvas')Object.assign(element,{clientWidth:500,clientHeight:220,
      getContext:()=>({MAX_RENDERBUFFER_SIZE:1,MAX_VIEWPORT_DIMS:2,getParameter:n=>n===1?4096:[4096,4096]})});
    return element;
  }});
  class Renderer {
    constructor(){this.draws=[];renderers.push(this);}
    setDrawingBufferSize(){}
    render(scene,camera){
      this.draws.push(camera.position.toArray());
      scene.traverse(object=>{
        for(const resource of [object.geometry,object.material]){
          if(!resource || resources.has(resource))continue;
          resources.add(resource);
          resource.addEventListener('dispose',()=>resources.delete(resource));
        }
      });
    }
    dispose(){this.disposed=true;}
    forceContextLoss(){this.contextLost=true;}
  }
  globalThis.document=doc;
  globalThis.THREE={...three,WebGLRenderer:Renderer};
  t.after(()=>{delete globalThis.document;delete globalThis.THREE;});
  const plate=doc.createElement('main');
  const deck={openPage(next){page?.onClose?.();page=next;},get pageId(){return page?.id;}};
  const errors=[];
  const ctx=createFeatureKeyboard(plate,()=>deck,error=>errors.push(error)).begin('PassApp');
  openPassAppCommands(ctx);
  return {
    get page(){return page;},visitAware:Boolean(ctx.currentVisit),renderers,errors,resources,observers,doc,win,callbacks,
    press(id){
      const item=page.items.find(action=>action.id===id);
      assert.ok(item && !item.disabled,'Available keyboard action '+id+' on '+page.id);
      return item.run();
    },
    advance(ms){
      now+=ms;
      for(const [id,callback] of [...callbacks]){callbacks.delete(id);callback(now);}
    },
    reading(){return page.content.children.map(child=>child.textContent??'').join('\n');},
    assertReleased(){
      assert.equal(callbacks.size,0);
      assert.equal(observers.size,0);
      assert.equal(getEventListeners(doc,'visibilitychange').length,0);
      assert.equal(getEventListeners(win,'resize').length,0);
      assert.equal(resources.size,0);
      assert.ok(renderers.every(r=>r.disposed && r.contextLost));
    }
  };
}

test('saved-drive keyboard controls preserve the observed mismatch, own the camera, and release the viewer',async t=>{
  const mixed='f1'.repeat(16),raw='f2'.repeat(16);
  const make=(trip,xMm)=>({schema:'wf.comma.trail.v1',trip,segment:0,start:0,samples:[
    {tMs:100,xMm:0,yMm:0,zMm:0,yawMrad:0},{tMs:200,xMm,yMm:0,zMm:0,yawMrad:0}]});
  await assert.rejects(appendTrailChunk(make(raw,1_000_000)));
  await assert.rejects(appendTrailChunk(make(mixed,1_000_000)));
  await appendTrailChunk(make(mixed,700));
  const before=await readDriveObservations(mixed,0,0,2);
  const f=fixture(t);
  await f.press('drives');
  // Leaving during the pending IDB read must never mount the old selection.
  const opening=f.press(mixed+'/0');
  assert.equal(f.page.id,f.visitAware?'passapp-drives':'passapp-replay-loading');
  await Promise.all([opening,f.page.back()]);
  assert.equal(f.page.id,f.visitAware?'passapp':'passapp-drives');
  if(f.visitAware)await f.press('drives');
  assert.equal(f.renderers.length,0);
  f.assertReleased();

  if(f.visitAware){
    const earlier=f.press(raw+'/0'),latest=f.press(mixed+'/0');
    await Promise.all([earlier,latest]);
    assert.equal(f.renderers.length,1);
  }else await f.press(mixed+'/0');
  assert.equal(f.page.id,'passapp-replay');
  f.advance(0);
  assert.equal(f.callbacks.size,0);
  assert.equal(f.observers.size,1);
  assert.equal(getEventListeners(f.doc,'visibilitychange').length,1);
  assert.match(f.reading(),/Paused · 0\.100 s/);
  f.press('play');f.advance(40);
  assert.match(f.reading(),/Playing · 0\.140 s/);
  f.press('play');f.advance(500);
  assert.match(f.reading(),/Paused · 0\.140 s/);
  f.press('next');
  const status=f.reading(),renderer=f.renderers.at(-1);
  assert.match(status,/Paused · 0\.200 s/);
  assert.match(status,/Observed at 0\.200 s · 1000\.000/);
  assert.match(status,/CMC fit at 0\.200 s · 0\./);
  assert.match(status,/Predicted at 0\.200 s/);
  const camera=renderer.draws.at(-1);
  f.press('orbit-right');
  const orbited=renderer.draws.at(-1);
  assert.notDeepEqual(orbited,camera);
  assert.ok(Math.abs(Math.hypot(...orbited)-Math.hypot(...camera))<1e-7);
  f.press('zoom-in');
  assert.ok(Math.hypot(...renderer.draws.at(-1))<Math.hypot(...orbited));
  f.press('fit');
  assert.deepEqual(renderer.draws.at(-1),camera);
  assert.equal(f.reading(),status);
  assert.deepEqual(await readDriveObservations(mixed,0,0,2),before);
  f.press('previous');
  assert.match(f.reading(),/Paused · 0\.100 s/);
  f.press('play');
  assert.ok(f.callbacks.size);
  assert.ok(f.resources.size);
  await f.page.back();
  f.assertReleased();

  delete f.win.ResizeObserver;
  await f.press(raw+'/0');
  assert.equal(f.page.id,'passapp-replay');
  assert.equal(getEventListeners(f.win,'resize').length,1);
  f.press('next');
  assert.match(f.reading(),/Observed at 0\.200 s · 1000\.000/);
  assert.doesNotMatch(f.reading(),/CMC fit at|Derived CMC control|Driver forecast/);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});
