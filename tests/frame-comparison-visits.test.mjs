import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openFrameComparison} from '../plate/frame-comparison-commands.js';
import {openComparisonSequences} from '../plate/frame-comparison-sequence-commands.js';
import {encodeComparison,comparisonStore} from '../plate/frame-comparison-record.js';
import {decodeSequence,sequenceStore} from '../plate/frame-comparison-sequence.js';

const {IDBFactory}=createRequire(import.meta.url)('fake-indexeddb');
function pair(index=0){
  const tick=41+index;
  const camera={view:'follow',near:.1,far:9000,fov:52,aspect:2,projectionX:1,projectionY:2,offsetX:0,offsetY:0,
    eyeX:tick,eyeY:8,eyeZ:10,rightX:1,rightY:0,rightZ:0,upX:0,upY:1,upZ:0,forwardX:0,forwardY:0,forwardZ:-1};
  const effective={sequenceId:'pair-test',sequenceIndex:index,sequenceTicks:'41,42',sceneSha256:'a'.repeat(64),
    replayFormat:'fixture',replayHz:120,replayRoom:'rat',replaySource:'native',replayMode:'exact',poseSha256:String(index).repeat(64)};
  return {width:2,height:1,fields:Uint8ClampedArray.of(tick,1,2,255,4,5,6,255),
    sphere:Uint8ClampedArray.of(tick+5,1,2,255,4,15,6,255),difference:Uint8ClampedArray.of(5,0,0,255,0,10,0,255),
    metadata:{capturedAt:'2026-12-12T10:00:00.000Z',mapId:'fixture',tick,environmentRevision:'fixture',
      titleBuild:null,plateBuild:null,renderer:null,camera,configured:null,effective}};
}

// The display surface only accepts image bytes. No renderer or live camera.
function keyboard(){
  let page,field;
  const errors=[],downloads=[];
  const browser={indexedDB:new IDBFactory(),setTimeout:fn=>fn(),URL:{createObjectURL:b=>b,revokeObjectURL(){}}};
  const doc=browser.document={createElement(tag){
    const el=Object.assign(new EventTarget(),{style:{},children:[],remove(){},select(){},setAttribute(){},
      append(...items){this.children.push(...items);this.childElementCount=this.children.length;},
      click(){downloads.push(this.href);}});
    if(tag==='canvas')el.getContext=kind=>{
      assert.equal(kind,'2d');
      return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}};
    };
    return el;
  }};
  const deck={get pageId(){return field?null:page?.id;},get editingField(){return field?.el;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(el,cancel,submit){field={el,cancel,submit};},
    openApps(){page?.onClose();page=field=null;}};
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,m=>errors.push(m));
  const ctx={...feature.begin('Comparison'),parkSavedScenePlayback:assert.fail};
  const action=id=>{
    const item=page?.items.find(i=>i.id===id);
    assert.ok(item&&!item.disabled,'Expected '+id+' on '+page?.id+' '+errors.join(' '));
    return item.run;
  };
  return {browser,errors,downloads,ctx,back:deck.openApps,action,press:id=>action(id)(),
    get page(){return page;},get field(){return field;},
    enter(text){field.el.value=text;return field.submit();}};
}
function retained(){
  const f=keyboard(),record=pair();
  openFrameComparison(f.ctx,{browser:f.browser,back:f.back,retained:{record,name:'Pinned'}});
  return {f,record};
}

test('comparison choices and Back expire on same-id viewer replacement',()=>{
  const {f,record}=retained();
  const earlier=f.page,select=f.action('difference'),region=f.action('region');
  f.press('sphere');const current=f.page;
  select();region();earlier.back();
  assert.ok(f.page===current);assert.match(f.page.title,/Outer sphere/);
  assert.deepEqual(record,pair());assert.deepEqual(f.errors,[]);
  f.page.back();assert.equal(f.page,null);
});

test('a cancelled rectangle cannot submit over its replacement or cancel its report',async()=>{
  const {f,record}=retained();
  f.press('region');const old=f.field;
  old.el.value='0 0 1 1 4';old.cancel();
  f.press('region');const fresh=f.field;
  fresh.el.value='1 0 1 1 9';
  await old.submit();
  assert.ok(f.field===fresh);
  await fresh.submit();const report=f.page;
  old.cancel();
  assert.ok(f.page===report);assert.match(report.content.textContent,/Top left 1, 0/);
  assert.match(report.content.textContent,/1 \/ 1 with largest channel change > 9/);
  assert.deepEqual(record,pair());assert.deepEqual(f.errors,[]);
});

test('a retired rectangle Cancel leaves a newer draft intact after async measurement',async()=>{
  const {f}=retained();
  f.press('region');const old=f.field;
  const pending=f.enter('0 0 1 1 3');old.cancel();
  f.press('region');const fresh=f.field;fresh.el.value='0 0 2 1 7';
  await pending;assert.ok(f.field===fresh);
  old.cancel();assert.ok(f.field===fresh);
  await fresh.submit();assert.match(f.page.content.textContent,/Top left 0, 0 .*2 × 1/);
  f.page.back();assert.match(f.page.description,/1 \/ 2 pixels above 7/);
  assert.deepEqual(f.errors,[]);
});

test('a replaced report cannot clear, export or reopen its rectangle on a later report',async()=>{
  const {f,record}=retained();
  f.press('region');await f.enter('0 0 1 1 4');
  const previous=f.page,clear=f.action('clear-region'),save=f.action('export-region'),edit=f.action('edit-region');
  f.press('edit-region');await f.enter('1 0 1 1 10');
  const current=f.page;
  save();clear();edit();previous.back();
  assert.deepEqual(f.downloads,[]);assert.ok(f.page===current);
  current.back();assert.match(f.page.description,/0 \/ 1 pixels above 10/);
  f.press('report');f.press('export-region');
  const report=JSON.parse(await f.downloads[0].text());
  assert.equal(report.source.metadata.tick,41);assert.equal(report.threshold,10);
  assert.deepEqual(record,pair());assert.deepEqual(f.errors,[]);
});

test('a stale pixel edit or settings Back cannot leave a reopened rectangle',async()=>{
  const {f}=retained();
  f.press('settings');const previous=f.page;previous.back();
  f.press('pixel');const pixel=f.field;pixel.el.value='0 0';pixel.cancel();
  f.press('region');const current=f.field;
  await pixel.submit();pixel.cancel();previous.back();
  assert.ok(f.field===current);
  await f.enter('0 0 1 1 1');f.page.back();
  assert.match(f.page.description,/Region 1 × 1 at 0, 0/);assert.deepEqual(f.errors,[]);
});

async function savedPairs(){
  const f=keyboard(),store=comparisonStore(f.browser);
  await store.save('First',await encodeComparison(pair()));
  await store.save('Second',await encodeComparison(pair(1)));
  openFrameComparison(f.ctx,{browser:f.browser,back:f.back,request(){}});
  await f.press('saved');
  return {f,store};
}

test('an expired catalog choice does not install a different pair under the new rectangle',async()=>{
  const {f,store}=await savedPairs();
  const old=f.action('record-0');
  await f.press('record-1');f.press('region');const active=f.field;
  active.el.value='0 0 2 1 6';await old();
  assert.ok(f.field===active);await active.submit();
  assert.match(f.page.content.textContent,/tick 41/);
  assert.deepEqual(await store.open('1'),pair());assert.deepEqual(await store.open('2'),pair(1));
  assert.deepEqual(f.errors,[]);
});

test('a retired save field and removal confirmation cannot change the comparison catalog',async()=>{
  const {f,store}=await savedPairs();
  await f.press('record-1');f.press('save');
  const old=f.field;old.el.value='Abandoned';old.cancel();
  f.press('remove');const remove=f.action('confirm');f.press('cancel');
  await f.press('saved');await f.press('record-0');
  const current=f.page,before=await store.list();
  await old.submit();await remove();
  assert.deepEqual(await store.list(),before);assert.ok(f.page===current);
  assert.match(f.page.description,/Tick 42/);assert.deepEqual(f.errors,[]);
});

async function sequence(){
  const f=keyboard(),store=sequenceStore(f.browser);
  const packets=await Promise.all([encodeComparison(pair()),encodeComparison(pair(1))]);
  const sequence=await decodeSequence(packets);
  const row=await store.save('Steps',sequence.packages);
  openComparisonSequences(f.ctx,null,f.back,{browser:f.browser});
  const home=f.page;await f.press('saved');const list=f.page;
  await f.press('sequence-'+row.id);
  return {f,store,home,list,row};
}

test('sequence Back from an earlier list cannot steal the next comparison field',async()=>{
  const {f,home,list}=await sequence();
  const first=f.action('pair-0');
  await f.press('pair-1');f.press('region');const field=f.field;
  await first();list.back();home.back();
  assert.ok(f.field===field);
  await f.enter('0 0 1 1 0');assert.match(f.page.content.textContent,/tick 42/);
  f.page.back();f.page.back();assert.equal(f.page.id,'comparison-sequences');
  assert.deepEqual(f.errors,[]);
});

test('retained pair Back and Exit cannot displace the next sequence tick after a cancelled rectangle',async()=>{
  const {f,store,row}=await sequence();
  await f.press('pair-0');const prior=f.page,exit=f.action('exit');
  f.press('region');f.field.cancel();f.page.back();
  await f.press('pair-1');f.press('region');const field=f.field;
  field.el.value='1 0 1 1 9';prior.back();exit();
  assert.ok(f.field===field);await field.submit();assert.match(f.page.content.textContent,/tick 42/);
  f.page.back();f.press('exit');assert.equal(f.page.id,'comparison-sequences');
  const saved=await store.open(row.id);
  assert.deepEqual(await saved.open(0),pair());assert.deepEqual(await saved.open(1),pair(1));
  assert.deepEqual(f.errors,[]);
});

test('replacement sequence confirmation ignores Back from the previous confirmation',async()=>{
  const {f,store,row}=await sequence();
  f.press('remove');const previous=f.page;
  f.press('keep');f.press('remove');const current=f.page;
  previous.back();assert.ok(f.page===current);
  current.back();assert.equal(f.page.id,'comparison-sequences');
  assert.deepEqual((await store.list()).map(entry=>entry.id),[row.id]);
  assert.deepEqual(f.errors,[]);
});

test('replacement tick retains its own region after an earlier tick submits or cancels',async()=>{
  const {f,store,row}=await sequence();
  await f.press('pair-0');f.press('region');const prior=f.field;
  prior.el.value='0 0 1 1 4';prior.cancel();f.page.back();
  await f.press('pair-1');f.press('region');const live=f.field;
  live.el.value='1 0 1 1 10';await prior.submit();
  assert.ok(f.field===live);
  await live.submit();const report=f.page;
  prior.cancel();assert.ok(f.page===report);
  f.press('export-region');const saved=JSON.parse(await f.downloads[0].text());
  assert.equal(saved.source.metadata.tick,42);assert.equal(saved.threshold,10);
  assert.equal(saved.above,0);assert.equal(saved.rectangle.x,1);
  report.back();f.page.back();assert.equal(f.page.id,'comparison-sequences');
  assert.deepEqual(await (await store.open(row.id)).open(1),pair(1));assert.deepEqual(f.errors,[]);
});

test('replacement comparison confirmation alone may remove the displayed saved pair',async()=>{
  const {f,store}=await savedPairs();
  await f.press('record-1');f.press('remove');
  const old=f.action('confirm'),back=f.page.back;
  f.press('cancel');f.press('remove');const live=f.page;
  await old();assert.deepEqual((await store.list()).map(row=>row.name),['Second','First']);
  back();assert.ok(f.page===live);
  await f.press('confirm');assert.deepEqual((await store.list()).map(row=>row.name),['Second']);
  assert.match(f.page.description,/Tick 41/);assert.deepEqual(await store.open('2'),pair(1));
  assert.deepEqual(f.errors,[]);
});

for(const action of ['open','remove','remove after Save As'])
  test('a re-created device catalog reusing a numeric position cannot redirect a pair '+action,async()=>{
    const {f,store}=await savedPairs();
    const copied=action==='remove after Save As';
    if(action!=='open'){
      await f.press('record-1');
      if(copied){f.press('save');await f.enter('First');}
      f.press('remove');
    }
    // The replacement has the same local row number, name, dimensions and time.
    f.browser.indexedDB=new IDBFactory();
    if(copied)for(let n=0;n<2;n++)await store.save('Other',await encodeComparison(pair()));
    const replacement=await store.save('First',await encodeComparison(pair(1)));
    const before=await store.list();
    await f.press(action==='open'?'record-1':'confirm');
    assert.deepEqual(await store.list(),before);
    assert.deepEqual(await store.open(replacement.id),pair(1));
    assert.match(f.page.description,/changed|reopen/i);
    assert.doesNotMatch(f.page.description,/Tick 42/);
    assert.deepEqual(f.errors,[]);
  });

for(const action of ['open','remove'])
  test('a new catalog cannot replace a reviewed sequence during '+action,async()=>{
    const {f,store,row}=await sequence();
    if(action==='open')await f.press('saved');else f.press('remove');
    const old=await store.open(row.id);
    f.browser.indexedDB=new IDBFactory();
    const replacement=await store.save('Steps',old.packages);
    assert.equal(replacement.id,row.id);
    await f.press(action==='open'?'sequence-'+row.id:'confirm');
    assert.deepEqual(await store.list(),[replacement]);
    assert.match(f.page.description,/changed|reopen/i);
    assert.deepEqual(f.errors,[]);
  });
