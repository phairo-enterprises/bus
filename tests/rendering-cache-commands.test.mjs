import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openDevelopmentCommands} from '../plate/development-commands.js';
import {createStaticPanoramaArchive} from '../plate/panorama-archive.js';
import {createRenderingResources} from '../plate/rendering-resources.js';

globalThis.indexedDB=new IDBFactory();
globalThis.IDBKeyRange=IDBKeyRange;
const image=value=>({blob:new Blob([value]),stamp:value});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
async function settled(cache){
  for(let i=0;i<40;i++){
    const stats=await cache.storage().inspect();
    if(!stats.pending)return stats;
    await turn();
  }
  throw Error('pending encoder did not settle');
}
function keyboard(layer,overrides={}){
  let page,draws=0,panorama=0,snapshots=0;
  const mounted=new Set();
  const doc={createElement:()=>({childElementCount:0,setAttribute(){},append(){this.childElementCount++;},remove(){mounted.delete(this);}})};
  const root={ownerDocument:doc,append(node){mounted.add(node);}};
  const deck={get pageId(){return page?.id;},
    openPage(next){page?.onClose();page=next;},openApps(){page?.onClose();page=null;}};
  const keyboard=createFeatureKeyboard(root,()=>deck,assert.fail);
  const pool=createRenderingResources();
  const actor={x:9,y:11,z:15,lookX:1,lookZ:0};
  const ctx={...keyboard.begin('Saved work'),pinsAvailable:()=>true,game:{getState:()=>({actor})},
    world:{canCapture:()=>false,capture:assert.fail},renderingAllocations:()=>pool.inspect(),
    renderingCache(){
      const storage=layer.storage();
      return {mapId:'map-under-test',storage,current:storage.current,
        panorama:{faces:2,residentPixels:512,archive:{entries:3,blobBytes:222,unknown:1}},
        snapshots:{views:5,pixels:192},clearPanorama(){panorama++;},clearSnapshots(){snapshots++;},
        repaint(){draws++;}};
    },...overrides};
  openDevelopmentCommands(ctx);
  return {actor,get page(){return page;},state:()=>[draws,panorama,snapshots,mounted.size],
    action(id){const item=page.items.find(item=>item.id===id);assert.ok(item,id);assert.equal(!!item.disabled,false);return item.run;},
    close:()=>deck.openApps()};
}

test('Saved work exposes exact-layout removal, distinct resident actions and a read-only allocation report',async()=>{
  const a=createStaticPanoramaArchive('one'),b=createStaticPanoramaArchive('one');
  a.activate('layout-a');b.activate('layout-b');
  a.put('piece',image('one'));b.put('piece',image('protected'));await settled(a);await settled(b);
  const keys=await indexedDB.databases(),k=keyboard(a),pose=structuredClone(k.actor);
  assert.equal(k.page.id,'dev-saved-work');
  await k.action('rendering-caches')();
  assert.equal(k.page.id,'rendering-caches');assert.match(k.page.description,/1 stored face/);
  const old=k.action('stored');
  k.action('allocations')();assert.equal(k.page.id,'rendering-allocations');
  assert.match(k.page.description,/Device and JS heap usage are unknown/);
  await old();assert.equal(k.page.id,'rendering-allocations');
  await k.page.back();
  k.action('stored')();assert.equal(k.page.id,'confirm-rendering-cache');
  const stale=k.action('confirm-stored');await k.action('cancel')();await stale();
  assert.equal((await settled(a)).faces,1);
  k.action('panorama')();await k.action('confirm-panorama')();assert.deepEqual(k.state(),[1,1,0,1]);
  k.action('snapshots')();await k.action('confirm-snapshots')();assert.deepEqual(k.state(),[2,1,1,1]);
  assert.equal((await settled(a)).faces,1);
  k.action('stored')();await k.action('confirm-stored')();
  assert.match(k.page.description,/Removed 1 stored face/);
  assert.equal((await settled(a)).faces,0);assert.equal((await settled(b)).faces,1);
  assert.deepEqual(await indexedDB.databases(),keys);assert.deepEqual(k.actor,pose);assert.deepEqual(k.state(),[2,1,1,1]);
  k.page.back();assert.equal(k.page.id,'dev-saved-work');k.close();assert.equal(k.state()[3],0);
});

test('a changed map invalidates the selection, and an unavailable store disables only persistent removal',async()=>{
  const layer=createStaticPanoramaArchive('scope');layer.activate('old');
  layer.put('piece',image('preserve'));await settled(layer);
  const k=keyboard(layer);
  await k.action('rendering-caches')();k.action('stored')();
  layer.activate('new');await k.action('confirm-stored')();
  assert.match(k.page.description,/layout changed/);layer.activate('old');
  assert.equal((await settled(layer)).faces,1);k.close();
  const q=keyboard(layer,{renderingCache:()=>({mapId:'private',storage:{format:'offline',inspect:async()=>{throw Error('offline');}},
    current:()=>true,panorama:{faces:0,residentPixels:0,archive:{entries:0,blobBytes:0,unknown:0}}})});
  await q.action('rendering-caches')();assert.match(q.page.description,/usage unknown/);
  assert.ok(q.page.items.some(item=>item.id==='panorama'));
  assert.ok(!q.page.items.some(item=>item.id==='stored'||item.id==='snapshots'));
  q.close();
});

test('an old asynchronous inspection cannot reopen a closed keyboard page',async()=>{
  let finish;
  const k=keyboard(null,{renderingCache:()=>({mapId:'select',storage:{format:'test',inspect:()=>new Promise(resolve=>{finish=resolve;})},
    panorama:{faces:0,residentPixels:0,archive:{entries:0,blobBytes:0,unknown:0}},current:()=>true})});
  const work=k.action('rendering-caches')();
  for(let i=0;i<10 && !finish;i++)await turn();
  assert.ok(finish);k.close();finish({faces:1,pending:0,bytes:100,total:100,limit:1000});
  await work;assert.equal(k.page,null);assert.equal(k.state()[3],0);
});
