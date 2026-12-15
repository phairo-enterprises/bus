import test from 'node:test';
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {createRequire} from 'node:module';
import {createDrivingAvatars} from '../plate/driving-avatars.js';
import {recentDriver,strawmanDriver} from '../plate/pass-app-driver.js';
import {readVehicle} from '../plate/pass-app-vehicle-store.js';
import {exportDrivingReplay,importDrivingFile,listDrivingSegments} from '../plate/comma-replay-client.js';
import {openPassAppCommands} from '../plate/pass-app-commands.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {appendTrailChunk,appendReplayPage,readReplayPages} from '../plate/comma-trail-store.js';
import {library} from '../plate/pass-app-library.js';
import {readDriveObservations,retainDriveObservations} from '../plate/pass-app-observations.js';

if(!globalThis.indexedDB)await import('fake-indexeddb/auto');
const three=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(t){
  const doc=new EventTarget(),win=new EventTarget(),callbacks=new Map(),resources=new Set(),renderers=[];
  const observers=new Set();
  let now=0,sequence=0,page,picker,submit;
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
    if(tag==='input')Object.assign(element,{click(){picker=element;},select(){},addEventListener(){}});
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
  const deck={openField(field,cancel,accept){submit=value=>{field.value=value;return accept();};},openPage(next){page?.onClose?.();page=next;},get pageId(){return page?.id;}};
  const errors=[];
  const ctx=createFeatureKeyboard(plate,()=>deck,error=>errors.push(error)).begin('PassApp');
  const notices=[];
  openPassAppCommands(Object.assign(ctx,{toast:message=>notices.push(message)}));
  return {notices,
    get page(){return page;},visitAware:Boolean(ctx.currentVisit),renderers,errors,resources,observers,doc,win,callbacks,
    press(id){
      const item=page.items.find(action=>action.id===id);
      assert.ok(item && !item.disabled,'Available keyboard action '+id+' on '+page.id);
      return item.run();
    },
    submit(value){return submit(value);},
    late(file) {
      this.press('late-observations');
      picker.files=[file];
      return picker.onchange();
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

test('saved playback reports measured units and sample age, retaining zeros and missing readings',async t=>{
  const trip='df'.repeat(16),segment=17;
  const samples=[{tMs:8000,xMm:0,yMm:0,zMm:0,yawMrad:-250,
    telemetry:{gear:'park',standstill:true,speedMmps:0,pitchMrad:0,steeringMdeg:0,accelMmps2:0,commandAccelMmps2:1,gasPressed:false}},
    {tMs:8250,xMm:10,yMm:20,zMm:30,yawMrad:0,telemetry:{gear:'drive',standstill:false,speedMmps:1401,pitchMrad:-31}},
    {tMs:8500,xMm:15,yMm:20,zMm:34,yawMrad:0}];
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const before=await readDriveObservations(trip,segment,0,3);
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/'+segment);
  for(const term of ['Sample age 0 ms','Speed 0 m/s','Acceleration 0 m/s²','Pitch 0 mrad','Relative yaw -250 mrad',
      'Standstill yes','gas pedal released','steering angle 0°','acceleration request 0.001 m/s²','brake pedal unavailable'])
    assert.ok(f.reading().includes(term),term);
  f.press('play');f.advance(81);
  assert.match(f.reading(),/Sample age 81 ms/);
  assert.match(f.reading(),/Interpolated position · 0\.003 \/ 0\.006 \/ 0\.010 m/);
  assert.match(f.reading(),/Observed at 8\.000 s · 0\.000 \/ 0\.000 \/ 0\.000 m · offset 0/);
  f.press('play');f.advance(9000);
  assert.match(f.reading(),/Sample age 81 ms/);
  f.press('next');
  assert.doesNotMatch(f.reading(),/Interpolated position/);
  for(const term of ['Sample age 0 ms','Speed 1.401 m/s','Pitch -31 mrad','Standstill no','Acceleration unavailable','steering angle unavailable'])
    assert.ok(f.reading().includes(term),term);
  f.press('next');
  assert.match(f.reading(),/Vehicle data unavailable/);
  assert.doesNotMatch(f.reading(),/Speed 0 m\/s|Speed 1\.401|Standstill yes/);
  f.press('previous');assert.match(f.reading(),/Speed 1\.401 m\/s/);
  await f.page.back();f.assertReleased();
  assert.deepEqual(await readDriveObservations(trip,segment,0,3),before);
});

test('local segment names and notes survive reopening and metadata searches without changing observations',async t=>{
  const trip='c6'.repeat(16),other='c6'.repeat(15)+'aa';
  const samples=[0,100,240].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  for(const id of [trip,other])await appendTrailChunk({schema:'wf.comma.trail.v1',trip:id,segment:2,start:0,samples});
  const before=await readDriveObservations(trip,2,0,3);
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/2');
  f.press('rename');await f.submit('Evening circuit');
  f.press('notes');await f.submit('South entrance');
  assert.match(f.page.title,/Evening circuit/);
  assert.match(f.page.description,/South entrance/);
  await f.page.back();await f.page.back();
  await f.press('drives');
  f.press('search');await f.submit('EVENING south segment:2 source:fitted at:150..300');
  assert.equal(f.page.items.some(k=>k.id===other+'/2'),false);
  assert.match(f.page.items.find(k=>k.id===trip+'/2').label,/Evening circuit/);
  f.press('search');await f.submit('at:301');
  assert.equal(f.page.items.some(k=>k.id===trip+'/2'),false);
  await f.press('clear-search');await f.press(other+'/2');
  assert.doesNotMatch(f.page.title,/Evening circuit/);
  assert.doesNotMatch(f.page.description,/South entrance/);
  assert.deepEqual(await readDriveObservations(trip,2,0,3),before);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('late observations at another offset preserve the selected duplicate and the saved interval across reopen',async t=>{
  const trip='88'.repeat(16),segment=8,schema='wf.comma.trail.v1';
  const sample=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  const samples=[sample(50,0),sample(50,80),sample(250,200)];
  await retainDriveObservations([{trip,segment,start:3,samples}],'Recorder');
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/8');
  f.press('next');f.press('start-interval');f.press('next');await f.press('save-interval');
  const selected=/Observed at 0\.050 s · 0\.080 .+offset 4/;
  assert.match(f.reading(),selected);
  await f.late(new Blob([JSON.stringify({trip,segment,schema,start:6,samples:[sample(150,100)]})]));
  assert.match(f.reading(),selected);
  assert.match(f.reading(),/3 fitted samples/);
  const active=await readVehicle({trip,segment});
  assert.equal(active.events.length,1);
  assert.equal(active.events[0].page.seed.x,0);
  await f.page.back();await f.press(trip+'/8');
  await f.press('next-bookmark');
  assert.match(f.reading(),selected);
  f.press('loop');f.advance(200);assert.match(f.reading(),/offset 5/);
  f.advance(1);assert.match(f.reading(),selected);
  f.press('loop');f.press('previous');assert.match(f.reading(),/offset 3/);
  f.press('next');assert.match(f.reading(),selected);
  assert.deepEqual(await readVehicle({trip,segment}),active);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('partial delayed observations keep incompatible readings separate in the viewer and after reopening',async t=>{
  const trip='87'.repeat(16),segment=7,schema='wf.comma.trail.v1';
  const initial=[0,100,200].map(tMs=>({tMs,xMm:tMs,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema,trip,segment,start:0,samples:initial});
  const f=fixture(t);
  const late=(source,point,units)=>new Blob([JSON.stringify({trip,segment,schema,start:3,source,units,samples:[{tMs:300,...point}]})]);
  await f.press('drives');await f.press(trip+'/7');
  const before=await readVehicle({trip,segment});
  await f.late(late('First',{xMm:300}));
  await f.late(late('Other clock',{yMm:0,zMm:0,yawMrad:0},{time:'seconds'}));
  for(let visit=0;visit<2;visit++){
    if(visit){await f.page.back();await f.press(trip+'/7');}
    assert.match(f.reading(),/3 fitted samples/);
    f.press('older-forecast');f.press('score-forecast');
    assert.match(f.reading(),/\+100 ms · #3 · unscored/);
    f.press('next');
    assert.match(f.reading(),/Alternative · Other clock/);
    assert.doesNotMatch(f.reading(),/Additional measurements · Other clock/);
    assert.deepEqual((await readVehicle({trip,segment})).events,before.events);
  }
  await f.late(late('Matching clock',{yMm:0,zMm:0,yawMrad:0,telemetry:{gear:'drive'}},{time:'ms'}));
  assert.match(f.reading(),/4 fitted samples/);
  assert.match(f.reading(),/Additional measurements · Matching clock/);
  const saved=await readVehicle({trip,segment});
  assert.equal(saved.events.length,2);
  assert.deepEqual(saved.events[0],before.events[0]);
  assert.equal(saved.events[1].supersedes,before.active);
  const [raw]=await readDriveObservations(trip,segment,3,1);
  assert.deepEqual(raw.point,{tMs:300,xMm:300});
  assert.deepEqual(raw.alternatives.map(a=>a.source),['Other clock','Matching clock']);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('bookmarks reopen exact duplicate offsets and loop through gaps with camera, pause and stepping intact',async t=>{
  const trip='cc'.repeat(16),segment=4;
  const point=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  await retainDriveObservations([{trip,segment,start:3,samples:[point(50,0),point(50,80),point(2000,300)]}],'fixture');
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/4');
  await f.press('bookmark');
  f.press('next');f.press('start-interval');f.press('next');await f.press('save-interval');
  await f.page.back();await f.press(trip+'/4');
  await f.press('next-bookmark');
  assert.match(f.reading(),/offset 3/);
  await f.press('next-bookmark');
  assert.match(f.reading(),/offset 4/);
  f.press('orbit-left');
  const renderer=f.renderers.at(-1),camera=renderer.draws.at(-1);
  f.press('loop');f.advance(1000);
  assert.match(f.reading(),/No observation/);
  f.advance(950);
  assert.match(f.reading(),/offset 5/);
  f.advance(1);
  assert.match(f.reading(),/jumps 1/);
  assert.match(f.reading(),/offset 4/);
  f.press('play');f.advance(800);
  assert.match(f.reading(),/Paused · 0.050 s/);
  f.press('previous');assert.match(f.reading(),/offset 5/);
  f.press('next');assert.match(f.reading(),/offset 4/);
  assert.deepEqual(renderer.draws.at(-1),camera);
  f.press('loop');
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('source and residual navigation keep an interior discrepancy when both endpoints align',async t=>{
  const trip='cc'.repeat(15)+'85',segment=1;
  const samples=[0,100,200].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  const raw={trip,segment,start:1,samples:[{...samples[1],xMm:999,yawMrad:80}],metadata:{sourceLineage:'road-sensor'}};
  await retainDriveObservations([raw],'sensor A');
  await retainDriveObservations([raw],'sensor A');
  await retainDriveObservations([raw],'sensor B');
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/1');
  f.press('next-mismatch');
  assert.match(f.reading(),/1 discrepancy \/ 3 paired/);
  assert.match(f.reading(),/▶ #1 · 100 ms · horizontal 899 mm · height 0 mm · heading 80 mrad/);
  assert.match(f.reading(),/#2 · 200 ms · horizontal 0 mm/);
  f.press('inspect-evidence');
  assert.equal(f.reading().match(/Lineage · "road-sensor"/g).length,1);
  assert.match(f.reading(),/Corroboration · sensor B/);
  assert.match(f.reading(),/xMm 999 → 100/);
  f.press('next-boundary');
  assert.match(f.reading(),/Fit end .*Forecast start/);
  f.press('next-boundary');
  assert.match(f.reading(),/Forecast end/);
  f.press('filter-boundaries');f.press('filter-boundaries');
  f.press('previous-boundary');
  assert.match(f.reading(),/Competing observations at offset 1/);
  assert.match(f.reading(),/0.999/);
  f.press('previous-mismatch');
  assert.match(f.reading(),/▶ #1/);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('counterfactual paths survive a provider change and superseded forecasts score only compatible measured horizons',async t=>{
  const trip='9e'.repeat(16),segment=3,schema='wf.comma.trail.v1';
  const samples=[0,100,240,420].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({trip,segment,start:0,schema,samples});
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/3');
  const source=await readVehicle({trip,segment});
  await f.press('compare-drivers');
  const first=f.reading().match(/Counterfactual[\s\S]+?(?=Retained prediction)/)[0];
  assert.match(first,/max.driver.hold-last/);
  assert.match(first,/max.driver.recent-controls/);
  assert.match(first,/2089\/0\/0/);assert.match(first,/2256\/0\/0/);
  assert.deepEqual(await readVehicle({trip,segment}),source);
  f.press('score-forecast');assert.match(f.reading(),/0 observed horizons/);
  await f.press(strawmanDriver.id);await f.page.back();await f.press(trip+'/3');
  await f.press('read-comparison');
  assert.ok(f.reading().includes(first));
  await f.late(new Blob([JSON.stringify({trip,segment,start:4,schema,samples:[
    {tMs:400,xMm:620,yMm:0,zMm:0,yawMrad:0},
    {tMs:500,xMm:810,yMm:0,zMm:0,yawMrad:0,units:{xMm:'m'}}]})]));
  f.press('older-forecast');f.press('older-forecast');f.press('score-forecast');
  assert.match(f.reading(),/1 observed horizon \/ 1000 integer milliseconds · endpoint unscored/);
  assert.match(f.reading(),/\+100 ms · #4 · \d+/);
  assert.match(f.reading(),/\+200 ms · #5 · unscored/);
  assert.deepEqual((await readVehicle({trip,segment})).events[0],source.events[0]);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('large recordings open in bounded original ranges with exact sparse navigation and complete simulation still available',async t=>{
  const trip='ac'.repeat(16),segment=0;
  const chunk=(start,count)=>({trip,segment,start,samples:Array.from({length:count},(_,i)=>({
    tMs:(i+start)*100,xMm:i+start,yMm:0,zMm:0,yawMrad:0
  }))});
  const chunks=[chunk(0,512),chunk(560,512),chunk(1072,512),chunk(1584,512),chunk(2096,10)];
  for(const data of chunks)await retainDriveObservations([data],'range test');
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/0');
  assert.match(f.reading(),/Original offsets 0–511 · 2058 total/);
  await f.press('next-range');
  assert.match(f.reading(),/Original offsets 560–1071/);
  assert.match(f.reading(),/offset 560/);
  await f.press('previous-range');assert.match(f.reading(),/offset 511/);
  f.press('find-offset');await f.submit('2105');
  assert.match(f.reading(),/offset 2105/);
  assert.match(f.reading(),/2.105/);
  assert.equal(f.page.items.find(k=>k.id==='next-range').disabled,true);
  await f.press('full-segment');
  assert.match(f.reading(),/2058 retained observations/);
  assert.ok(f.page.items.some(k=>k.id==='late-observations'));
  await f.press('ranges');await f.press('next-range');
  const before=f.renderers.length;
  const pending=f.press('previous-range');
  await Promise.all([pending,f.page.back()]);
  assert.equal(f.page.id,'passapp-drives');
  assert.equal(f.renderers.length,before);
  f.assertReleased();assert.deepEqual(f.errors,[]);
});

test('fitted-only archives open one bounded verified range without consuming an interior forecast',async t=>{
  const trip='ab'.repeat(16),source='b0'.repeat(16),segment=1;
  for(let start=0;start<2051;start+=512){
    const samples=Array.from({length:Math.min(512,2051-start)},(_,i)=>({
      tMs:(start+i)*100,xMm:start+i,yMm:0,zMm:0,yawMrad:0
    }));
    await appendTrailChunk({schema:'wf.comma.trail.v1',trip:source,segment,start,samples});
    for(const page of await readReplayPages(source,segment,start,samples.length))
      await appendReplayPage({...page,trip});
  }
  const reads=[],getAll=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    const req=getAll.apply(this,args);
    if(this.name==='pages')req.addEventListener('success',()=>reads.push(req.result.length));
    return req;
  });
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/1');
  assert.deepEqual(reads.splice(0),[32]);
  assert.match(f.reading(),/Fitted offsets 0–511 · 2051 total fitted samples/);
  assert.match(f.reading(),/0 retained observations · 512 fitted samples/);
  assert.doesNotMatch(f.reading(),/Predicted|Retained prediction/);
  assert.ok(!f.page.items.some(item=>['forecast','bookmark','export-interval'].includes(item.id)));
  assert.ok(f.page.items.some(item=>item.id==='export'));
  await f.press('next-range');
  assert.deepEqual(reads.splice(0),[33]); // 32 pages + one predecessor for verification.
  assert.match(f.reading(),/CMC fit at 51\.200 s · 0\.512/);
  f.press('find-offset');await f.submit('1501');
  assert.match(f.reading(),/CMC fit at 150\.100 s · 1\.501/);
  assert.match(f.reading(),/fitted offset 1501/);
  await f.press('previous-range');
  assert.match(f.reading(),/CMC fit at 102\.300 s · 1\.023/);
  f.press('find-offset');await f.submit('2050');
  assert.match(f.reading(),/CMC fit at 205\.000 s · 2\.050/);
  assert.match(f.reading(),/3 fitted samples/);
  assert.ok(f.page.items.find(item=>item.id==='next-range').disabled);
  assert.deepEqual(reads.splice(0),[33,33,2]);
  assert.deepEqual(await readVehicle({trip,segment}),{revision:0});
  await f.press('full-segment');
  assert.match(f.reading(),/2051 fitted samples/);
  assert.match(f.reading(),/Retained prediction 1 \/ 1/);
  const retained=await readVehicle({trip,segment});
  await f.press('ranges');
  assert.match(f.reading(),/Fitted offsets 0–511/);
  assert.deepEqual(await readVehicle({trip,segment}),retained);
  const pending=f.press('next-range');
  await Promise.all([pending,f.page.back()]);
  assert.equal(f.page.id,'passapp-drives');
  f.assertReleased();assert.deepEqual(f.errors,[]);
});

test('a sparse range seam retains the interval, exact bookmark and excerpt without loading the entire recording',async t=>{
  const trip='b1'.repeat(16),segment=0;
  for(const start of [0,560,1072,1584,2096]){
    const samples=Array.from({length:512},(_,i)=>({
      tMs:(start+i)*100,xMm:start+i,yMm:0,zMm:0,yawMrad:0
    }));
    await retainDriveObservations([{trip,segment,start,samples}],'range seam');
  }
  const f=fixture(t);
  const el=f.doc.createElement;
  let download;
  t.mock.method(f.doc,'createElement',tag=>tag==='a'?{click(){}}:el(tag));
  t.mock.method(URL,'createObjectURL',blob=>{download=blob;return 'blob:local';});
  const later=setTimeout;
  t.mock.method(globalThis,'setTimeout',(fn,ms,...args)=>ms===60000?undefined:later(fn,ms,...args));
  await f.press('drives');await f.press(trip+'/0');
  await f.press('bookmark');await f.press('next-range');
  await f.press('next-bookmark');assert.match(f.reading(),/Bookmark · #0 at 0 ms/);
  await f.press('next-range');await f.press('previous-range');
  assert.match(f.reading(),/offset 511/);
  f.press('start-interval');await f.press('next-range');await f.press('save-interval');
  assert.match(f.reading(),/Bookmark · #511 at 51100 ms → #560 at 56000 ms/);
  assert.match(f.reading(),/512 retained observations/);
  f.press('loop');f.advance(5000);
  assert.match(f.reading(),/Loop 51100–56000 ms/);
  f.press('loop');f.press('export-interval');
  const excerpt=JSON.parse(await download.text());
  assert.deepEqual(excerpt.selections.map(s=>s.offset),[511,560]);
  assert.equal(excerpt.completeTrip,false);
  assert.equal(excerpt.revisionScope,'loaded range');
  assert.deepEqual(excerpt.omitted.unreadRangesInclusive,[[0,510],[1071,2607]]);
  await f.page.back();await f.press(trip+'/0');
  await f.press('previous-bookmark');
  assert.match(f.reading(),/Bookmark · #511 at 51100 ms → #560 at 56000 ms/);
  await f.press('next-bookmark');
  f.press('start-interval');await f.press('next-range');await f.press('save-interval');
  assert.match(f.reading(),/Open complete segment and simulation to loop/);
  f.press('export-interval');
  assert.match(f.errors.pop(),/complete segment/);
  await f.press('full-segment');f.press('loop');
  assert.match(f.reading(),/Loop 0–56000 ms/);
  f.press('export-interval');
  assert.equal(JSON.parse(await download.text()).selections.length,513);
  await f.page.back();await f.press(trip+'/0');await f.press('next-range');
  await library('marks',[trip,segment],rows=>{
    rows[0].ends[0].digest='stale';
    return rows;
  });
  await f.press('next-bookmark');
  assert.match(f.errors.pop(),/Original selection unavailable/);
  assert.match(f.reading(),/Original offsets 560–1071/);
  await f.press('next-bookmark');
  assert.match(f.reading(),/Bookmark · #511 at 51100 ms → #560 at 56000 ms/);
  await Promise.all([f.press('next-bookmark'),f.press('next-range')]);
  assert.match(f.reading(),/Original offsets 1071–1582/);
  await f.page.back();f.assertReleased();assert.deepEqual(f.errors,[]);
});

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

test('same CMC accepts independent drivers with persistent selection and preserved clock',async t=>{
  const trip='f3'.repeat(16);
  const samples=[0,100,240,420].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment:1,start:0,samples});
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/1');
  f.press('forecast');
  const recent=f.reading();
  assert.match(recent,/max.driver.recent-controls.v1/);
  assert.match(recent,/Paused · 1\.300 s/);
  await f.press('max.driver.hold-last.v1');
  const hold=f.reading();
  assert.match(hold,/max.driver.hold-last.v1/);
  assert.match(hold,/Paused · 1\.300 s/);
  assert.equal(hold.match(/CMC · .+/)[0],recent.match(/CMC · .+/)[0]);
  assert.notEqual(hold.match(/endpoint .+/)[0],recent.match(/endpoint .+/)[0]);
  await f.page.back();
  await f.press(trip+'/1');
  f.press('forecast');
  assert.equal(f.reading(),hold);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('consumed forecasts survive export, import and provider changes without rerunning a driver',async t=>{
  const trip='f4'.repeat(16),segment=1;
  const samples=[0,100,240,420].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/1');
  f.press('forecast');
  const endpoint=f.reading().match(/endpoint .+/)[0];
  await f.press(strawmanDriver.id);
  const switched=f.reading();
  await f.page.back();
  const rows=(await listDrivingSegments()).filter(r=>r.trip===trip);
  const {blob,hash}=await exportDrivingReplay(rows);
  const journal=await readVehicle({trip,segment});
  assert.equal(journal.events.length,2);
  assert.equal(journal.events[1].supersedes,journal.events[0].id);
  assert.deepEqual(journal.events[1].returned,journal.events[1].forecast.input);
  assert.equal(journal.events[1].seed.time,300);
  assert.equal(journal.events[1].horizonMs,1000);
  assert.equal(journal.events[1].observations.length,64);
  const archive=JSON.parse(await blob.text());
  archive.chunks[0].predictions.events[1].returned[1]=17;
  await assert.rejects(importDrivingFile(new Blob([JSON.stringify(archive)])),/Invalid retained prediction/);
  for (const db of ['max.passapp.vehicles','wf-comma-trails','max.passapp.observations']) {
    await new Promise((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(db);
      req.onsuccess=resolve;
      req.onerror=()=>reject(req.error);
    });
  }
  for(const driver of [recentDriver,strawmanDriver]) t.mock.method(driver,'propose',()=>{throw Error('unexpected driver');});
  const padded=new Blob([(await blob.text()).slice(0,-1),' '.repeat(1024*1024),'}']);
  assert.equal((await importDrivingFile(padded)).driveHash,hash);
  assert.equal((await importDrivingFile(blob)).driveHash,hash);
  const restored=await readVehicle({trip,segment});
  assert.deepEqual(restored.events,journal.events);
  await f.page.back();
  await f.press('drives');
  await f.press(trip+'/1');
  f.press('forecast');
  assert.match(f.reading(),/Retained prediction 2 \/ 2/);
  assert.equal(f.reading().match(/endpoint .+/)[0],switched.match(/endpoint .+/)[0]);
  f.press('older-forecast');
  f.press('forecast');
  assert.match(f.reading(),/Superseded prediction 1 \/ 2/);
  assert.equal(f.reading().match(/endpoint .+/)[0],endpoint);
  assert.equal(recentDriver.propose.mock.callCount(),0);
  assert.equal(strawmanDriver.propose.mock.callCount(),0);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('storage refusal distinguishes a consumed prediction from retained history',async t=>{
  const trip='f5'.repeat(16),segment=2;
  const samples=[0,100,240].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/2');
  const before=await readVehicle({trip,segment});
  const put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    if(this.name==='vehicles')throw Error('full disk');
    return put.apply(this,args);
  });
  await f.press(strawmanDriver.id);
  assert.match(f.reading(),/consumed · unsaved/);
  assert.match(f.reading(),/full disk/);
  assert.doesNotMatch(f.reading(),/Retained prediction/);
  assert.deepEqual(await readVehicle({trip,segment}),before);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('delayed driver selection cannot replace a newer selection or a closed visit',async t=>{
  const trip='f6'.repeat(16),segment=2;
  const samples=[0,100,240].map((xMm,i)=>({xMm,tMs:i*100,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/2');
  await Promise.all([f.press(strawmanDriver.id),f.press(recentDriver.id)]);
  assert.match(f.reading(),/max.driver.recent-controls.v1/);
  const before=await readVehicle({trip,segment});
  assert.equal(before.driverId,recentDriver.id);
  await Promise.all([f.press(strawmanDriver.id),f.page.back()]);
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('late imports revise the displayed 3D trace and forecast at the current clock; alternatives retain lineage',async t=>{
  const trip='f7'.repeat(16),segment=1;
  const point=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  const samples=[point(0,0),point(100,100),point(300,420)];
  const schema='wf.comma.trail.v1';
  const chunk={schema,trip,segment,start:0,samples};
  const late=(start,sample,extra={})=>new Blob([JSON.stringify({...chunk,start,samples:[sample],...extra})]);
  await appendTrailChunk(chunk);
  const f=fixture(t);
  await f.press('drives');
  await f.press(trip+'/1');
  f.press('forecast');
  const before=f.reading(),original=await readVehicle({trip,segment});
  assert.match(before,/Paused · 1\.300 s/);
  f.press('previous');await f.press('bookmark');f.press('forecast');
  const missing=late(3,point(200,225));
  await f.late(missing);
  const corrected=f.reading();
  assert.match(corrected,/Paused · 1\.300 s/);
  assert.match(corrected,/refitted 0\.200 s–0\.300 s/);
  assert.match(corrected,/4 fitted samples/);
  assert.notEqual(corrected.match(/endpoint .+/)[0],before.match(/endpoint .+/)[0]);
  assert.match(corrected,/Retained prediction 2 \/ 2/);
  const revised=await readVehicle({trip,segment});
  assert.equal(revised.events[1].supersedes,original.active);
  assert.equal(revised.events[1].page.hash,revised.correction.result);
  assert.deepEqual(revised.events[0],original.events[0]);
  assert.notEqual(revised.events[1].observations,original.events[0].observations);
  await f.late(missing);
  assert.match(f.reading(),/Duplicate observations/);
  assert.deepEqual(await readVehicle({trip,segment}),revised);
  const alternative=late(3,point(200,260),{source:'Independent sensor'});
  await f.late(alternative);
  assert.match(f.reading(),/fit unchanged/);
  assert.match(f.reading(),/Paused · 1\.300 s/);
  assert.match(f.reading(),/Retained prediction 2 \/ 2/);
  f.press('previous');f.press('previous');
  assert.match(f.reading(),/Observed at 0\.200 s · 0\.225/);
  assert.match(f.reading(),/Alternative · Independent sensor · 0\.200 s · 0\.260/);
  await f.late(late(3,{tMs:200,telemetry:{gasPressed:true,steeringMdeg:1250}},{source:'Pedal sensor'}));
  assert.match(f.reading(),/Observed at 0\.200 s · 0\.225/);
  assert.match(f.reading(),/Additional measurements · Pedal sensor/);
  assert.match(f.reading(),/gas pedal pressed · steering angle 1\.25°/);
  assert.match(f.reading(),/Alternative · Independent sensor · 0\.200 s · 0\.260/);
  const slot=(await readDriveObservations(trip,segment,3,1))[0];
  assert.deepEqual(slot.point,point(200,225));
  assert.equal(slot.alternatives[1].point.xMm,undefined);
  assert.equal((await readVehicle({trip,segment})).events.length,2);
  await f.late(late(4,{tMs:150,telemetry:{brakePressed:false}}));
  assert.match(f.reading(),/Paused · 0\.200 s/);
  f.press('previous');
  assert.match(f.reading(),/position unavailable/);
  assert.match(f.reading(),/brake pedal released/);
  assert.match(f.reading(),/5 retained observations · 4 fitted samples/);
  const current=await readVehicle({trip,segment});
  assert.equal(current.events.length,2);
  f.press('older-forecast');f.press('forecast');
  assert.match(f.reading(),/Superseded prediction 1 \/ 2/);
  assert.equal(f.reading().match(/endpoint .+/)[0],before.match(/endpoint .+/)[0]);
  await f.late(late(9,point(145,55),{trip:'0'.repeat(32)}));
  assert.match(f.reading(),/different trip/);
  assert.deepEqual(await readVehicle({trip,segment}),current);
  await f.page.back();
  await f.press(trip+'/1');f.press('forecast');
  assert.match(f.reading(),/Retained prediction 2 \/ 2/);
  assert.equal(f.reading().match(/endpoint .+/)[0],corrected.match(/endpoint .+/)[0]);
  assert.match(f.reading(),/5 retained observations · 4 fitted samples/);
  assert.equal((await readDriveObservations(trip,segment,0,5))[3].alternatives.length,2);
  await f.press('next-bookmark');
  assert.match(f.reading(),/offset 2/);
  assert.match(f.reading(),/0.300 s/);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('delayed files use the latest request and never rewind the active car or reopen a visit',async t=>{
  const trip='f8'.repeat(16),segment=0;
  const point=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  const chunk={schema:'wf.comma.trail.v1',trip,segment,start:0,samples:[point(0,0),point(100,100),point(300,420)]};
  await appendTrailChunk(chunk);
  const live=createDrivingAvatars();
  live.accept({trip,segment,sample:chunk.samples[0]},{x:0,y:0,z:0});
  live.accept({trip,segment,sample:chunk.samples[2]});
  const latest=structuredClone(live.pose);
  assert.equal(live.accept({trip,segment,sample:point(200,225)}),false);
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/0');
  f.press('next');f.press('next');
  function delayed(tMs,xMm) {
    let release;
    const wait=new Promise(resolve=>{release=resolve;});
    const file=new Blob([JSON.stringify({...chunk,start:3,samples:[point(tMs,xMm)]})]);
    const read=file.text.bind(file);
    file.text=async()=>{await wait;return read();};
    return {file,release};
  }
  const old=delayed(150,140),late=delayed(200,225);
  const a=f.late(old.file),b=f.late(late.file);
  late.release();await b;
  old.release();await a;
  assert.match(f.reading(),/Paused · 0\.300 s/);
  assert.match(f.reading(),/refitted 0\.200 s–0\.300 s/);
  assert.deepEqual(live.pose,latest);
  const older=delayed(115,115);
  const pending=f.late(older.file);
  await f.page.back();
  older.release();await pending;
  assert.equal(f.page.id,'passapp-drives');
  f.assertReleased();
  const rows=await readDriveObservations(trip,segment,0,4);
  assert.equal(rows.at(-1).point.tMs,200);
  assert.equal(rows.at(-1).alternatives,undefined);
  assert.deepEqual(f.errors,[]);
});

test('a corrected drive exports original and revised CMC pages with predictions, independent of raw telemetry',async t=>{
  const trip='f9'.repeat(16),segment=0;
  const point=(tMs,xMm)=>({tMs,xMm,yMm:0,zMm:0,yawMrad:0});
  const chunk={schema:'wf.comma.trail.v1',trip,segment,start:0,samples:[point(0,0),point(100,100),point(300,420)]};
  await appendTrailChunk(chunk);
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/0');f.press('forecast');
  const original=f.reading().match(/endpoint .+/)[0];
  const file=new Blob([JSON.stringify({...chunk,start:3,
    samples:[{...point(200,225),telemetry:{gasPressed:true}}]})]);
  await f.late(file);
  const corrected=f.reading().match(/endpoint .+/)[0];
  assert.notEqual(corrected,original);
  await f.page.back();
  const saved=await readVehicle({trip,segment});
  const rows=(await listDrivingSegments()).filter(r=>r.trip===trip);
  const {blob,hash}=await exportDrivingReplay(rows);
  const exported=await blob.text();
  assert.doesNotMatch(exported,/gasPressed|telemetry/);
  const {artifact,predictions}=JSON.parse(exported).chunks[0];
  assert.equal(artifact.hash,saved.correction.basis);
  assert.equal(predictions.correction.result,saved.correction.result);
  for(const db of ['max.passapp.vehicles','wf-comma-trails','max.passapp.observations']){
    await new Promise((resolve,reject)=>{
      const req=indexedDB.deleteDatabase(db);
      req.onsuccess=resolve;req.onerror=()=>reject(req.error);
    });
  }
  t.mock.method(recentDriver,'propose',()=>{throw Error('unexpected driver');});
  assert.equal((await importDrivingFile(blob)).driveHash,hash);
  assert.deepEqual((await readVehicle({trip,segment})).events,saved.events);
  await f.page.back();await f.press('drives');await f.press(trip+'/0');
  f.press('forecast');
  assert.match(f.reading(),/0 retained observations · 4 fitted samples/);
  assert.equal(f.reading().match(/endpoint .+/)[0],corrected);
  f.press('older-forecast');f.press('forecast');
  assert.equal(f.reading().match(/endpoint .+/)[0],original);
  assert.equal(recentDriver.propose.mock.callCount(),0);
  await f.page.back();
  f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('reclaim from the saved drive releases display resources and keeps consumed forecasts and private marks',async t=>{
  const trip='76'.repeat(16),segment=4;
  const samples=[0,100,220].map((xMm,i)=>({tMs:i*100,xMm,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/4');
  await f.press('bookmark');
  await f.press('compare-drivers');
  const prior=await readVehicle({trip,segment}),marks=await library('marks',[trip,segment]);
  assert.ok(prior.events.length && marks.length);
  await f.press('fit-storage');
  f.assertReleased();
  assert.match(f.page.description,/original observations/i);
  assert.match(f.page.description,/consumed predictions/i);
  await f.press('reclaim-fit');
  assert.deepEqual(f.errors,[]);
  assert.match(f.notices.at(-1),/1 local fit page/);
  assert.equal(f.page.id,'passapp-drives');
  assert.ok((await listDrivingSegments()).find(row=>row.trip===trip).reclaimed);
  assert.deepEqual(await readVehicle({trip,segment}),prior);
  assert.deepEqual(await library('marks',[trip,segment]),marks);
  await f.press(trip+'/4');
  assert.equal(f.page.id,'passapp-replay');
  await f.press('read-comparison');
  assert.match(f.reading(),/Counterfactual/);
  assert.deepEqual(await readVehicle({trip,segment}),prior);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});

test('a refused fit rebuild must not synthesize replacement pages or consume a different forecast',async t=>{
  const trip='77'.repeat(16),segment=4;
  const samples=[0,100,220,360].map((xMm,i)=>({tMs:i*100,xMm,yMm:0,zMm:0,yawMrad:0}));
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip,segment,start:0,samples});
  const f=fixture(t);
  await f.press('drives');await f.press(trip+'/4');
  const prior=await readVehicle({trip,segment});
  assert.equal(prior.events.length,1);
  f.press('fit-storage');await f.press('reclaim-fit');
  const read=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    const request=read.apply(this,args);
    if(this.name==='samples')request.addEventListener('success',()=>{
      const row=request.result.find(r=>r.index===1);
      if(row)row.point.xMm+=5;
    });
    return request;
  });
  await f.press(trip+'/4');
  assert.match(f.reading(),/Fit unavailable/);
  assert.match(f.reading(),/4 retained observations · 0 fitted samples/);
  assert.deepEqual(await readVehicle({trip,segment}),prior);
  await f.late(new Blob([JSON.stringify({schema:'wf.comma.trail.v1',trip,segment,start:4,
    samples:[{tMs:400,xMm:490,yMm:0,zMm:0,yawMrad:0}]})]));
  assert.equal((await readDriveObservations(trip,segment,4,1)).length,1);
  assert.deepEqual(await readVehicle({trip,segment}),prior);
  f.press('older-forecast');
  assert.match(f.reading(),/prediction 1 \/ 1/i);
  assert.deepEqual(await readVehicle({trip,segment}),prior);
  await f.page.back();f.assertReleased();
  assert.deepEqual(f.errors,[]);
});
