import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange,IDBObjectStore} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {createLocalAxiom} from '../plate/axiom-local.js';
import {createAxiomCommands} from '../plate/axiom-commands.js';
import {gaugeNotebook} from '../plate/axiom-notebook.js';

function setup(t,indexedDB=new IDBFactory()){
  let page,accept,field,intercept,board,scope={},returns=0;
  const doc={createElement:()=>Object.assign(new EventTarget(),{append(){},remove(){},setAttribute(){},select(){}})};
  const browser={indexedDB,IDBKeyRange,document:doc};
  const api=createLocalAxiom(browser),sent=[],errors=[];
  t.after(()=>api.close());
  const deck={
    get pageId(){return field?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();field=null;page=next;},
    openField(input,cancel,submit){field=input;accept=submit;},
    openApps(){page?.onClose();page=field=null;}
  };
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,msg=>errors.push(msg));
  const gauge=createAxiomCommands({browser,begin:()=>feature.begin('Axiom Gauge'),getScope:()=>scope,
    call:packet=>{sent.push(packet);return intercept?intercept(packet,api):api(packet);},
    setBoard:data=>{board=data;},reviewableGames:()=>[{id:'canyon',title:'Canyon'}],returnToWorld(){returns++;}});
  const press=id=>{
    const item=page?.items.find(row=>row.id===id);
    assert.ok(item,'Missing '+id+' on '+page?.id+' · '+page?.description+' · '+errors);
    return item.run();
  };
  function enter(id,value){
    press(id);assert.ok(field);field.value=value;return accept();
  }
  return {api,browser,sent,errors,gauge,press,enter,back:()=>page.back(),close:deck.openApps,
    intercept:fn=>{intercept=fn;},change(){scope={};gauge.syncScope();},get page(){return page;},get board(){return board;},
    has:id=>page.items.some(item=>item.id===id)};
}
test('catalog, courtyard selection, confirmation, exact device costs, metrics and private receipts',async t=>{
  const f=setup(t);
  await f.gauge.show();
  assert.equal((await f.api({type:'history'})).records.length,0);
  const first=f.board.items[0];
  await f.gauge.show(first.id);
  assert.equal(f.page.title,first.label);
  const view=(await f.api({type:'inspect',targetId:first.target})).visit;
  f.press('metric-views');
  assert.match(f.page.description,/^1/);
  await f.back();
  f.press('subscribe');await f.press('cancel');
  assert.equal((await f.api({type:'history'})).records.length,1);
  f.press('subscribe');await f.press('confirm');
  assert.equal((await f.api({type:'summary'})).viewer.available,65536-view.viewCost);
  await f.press('parts');f.press('part-3');
  assert.match(f.page.description,/Receipt · /);
  await f.back();await f.back();await f.press('catalog');
  await f.press('entry-1');await f.press('catalog');await f.press('entry-0');
  f.enter('super','1.5');assert.match(f.errors.pop(),/positive/);await f.back();
  f.enter('super','6');await f.press('confirm');
  f.enter('allocate','2');await f.press('confirm');
  const balance=await f.api({type:'summary'});
  assert.equal(balance.viewer.available,65536-view.viewCost-8);
  assert.equal(balance.viewer.redirected,2);
  await f.press('catalog');await f.press('history');f.press('receipt-1');
  assert.match(f.page.description,/SHA-256 · [a-f0-9]{64}/);
  assert.doesNotMatch(JSON.stringify(f.board),/SHA-256|viewer|fee|owner/);
});
test('keyboard category, museum reference, cited review, zero and unknown remain distinct without self support',async t=>{
  const f=setup(t);
  await f.gauge.show();f.press('category');
  f.enter('title','Weather');f.enter('description','Visible rain');
  await f.press('publish');assert.equal(f.page.title,'Weather');
  assert.equal(f.has('subscribe'),false);
  f.press('review');f.press('games');f.press('game-0');
  f.enter('title','Wet roads');f.enter('description','Rain under the bridge');
  f.enter('outlet','Journal');f.enter('reference','Issue 1');
  f.press('timely');f.press('score-0');await f.press('publish');
  await f.press('compare');
  assert.match(f.page.description,/Timely · 0 \/ 4/);
  assert.match(f.page.description,/Timeless · Undetermined/);
  f.press('citation-0');assert.match(f.page.description,/Issue 1/);
  const {records}=await f.api({type:'history'});
  assert.deepEqual(records.map(r=>r.payload.event.type),['category','review']);
  assert.equal(records[1].payload.event.subject,'museum:game/canyon');
});
test('a lost contribution response retries with the original UUID and only one settlement',async t=>{
  const f=setup(t);await f.gauge.show();await f.press('entry-0');
  let lost=true;
  f.intercept(async(packet,api)=>{
    const result=await api(packet);
    if(packet.type==='super'&&lost){lost=false;throw Error('Reply lost');}
    return result;
  });
  f.enter('super','20');await f.press('confirm');
  assert.equal(f.page.id,'gauge-error');
  await f.press('retry');
  const actions=f.sent.filter(r=>r.type==='super');
  assert.equal(actions.length,2);assert.equal(actions[0].id,actions[1].id);
  assert.equal((await f.api({type:'summary'})).viewer.donations,20);
});
test('late reads and old-scope contribution actions cannot change the current visit or wallet',async t=>{
  const f=setup(t);await f.gauge.show();await f.press('entry-0');
  f.press('subscribe');f.change();await f.press('confirm');
  assert.equal(f.page.id,'gauge-changed');
  assert.equal(f.sent.some(p=>p.type==='subscribe'),false);
  const wait=Promise.withResolvers();
  f.intercept(async(p,api)=>{await wait.promise;return api(p);});
  const loading=f.gauge.show();f.close();wait.resolve();await loading;
  assert.equal(f.page,null);
});
test('draft recovery preserves evidence, parent and zero without a view, expenditure or submission',async t=>{
  const f=setup(t),db=f.browser.indexedDB;
  const parent=(await f.api({type:'summary'})).categories[0];
  f.gauge.editSubmission({parent,subject:'museum:game/canyon'},f.close);
  f.enter('title','Fog');f.enter('description','Bridge photographs');f.enter('reference','Frame 41');
  f.press('timely');f.press('score-0');
  await f.press('save');assert.match(f.page.description,/Saved on device/);
  f.close();
  const g=setup(t,db);
  await g.gauge.show();await g.press('drafts');await g.press('saved-0');
  assert.match(g.page.description,/Fog[\s\S]+Bridge photographs[\s\S]+Frame 41[\s\S]+Timely · 0[\s\S]+Timeless · Unknown/);
  assert.equal((await g.api({type:'history'})).records.length,0);
  assert.deepEqual([...new Set(f.sent.concat(g.sent).map(x=>x.type))].sort(),['history','summary']);
  g.enter('outlet','Press');
  g.intercept(async(p,api)=>p.type==='summary'?{...await api(p),categories:[]}:api(p));
  await g.press('publish');assert.match(g.page.description,/category unavailable/);
  assert.equal(g.sent.some(p=>p.type==='review'),false);
  g.intercept(null);await g.press('return');await g.press('save');
  await g.press('publish');
  assert.equal(g.page.title,'Fog');
  const {records}=await g.api({type:'history'});
  assert.equal(records.length,1);assert.equal(records[0].payload.event.categoryId,parent.id);
  assert.equal(records[0].payload.event.timely,0);assert.equal(records[0].payload.event.timeless,null);
  await g.press('catalog');await g.press('drafts');
  assert.equal(g.page.items.length,1); // The earlier independent revision remains.
});
test('a failed draft write leaves the last confirmed version and a safe publication retry after reopen',async t=>{
  const f=setup(t);await f.gauge.show();f.press('category');
  f.enter('title','First');f.enter('description','A');await f.press('save');f.enter('title','Second');
  const add=IDBObjectStore.prototype.add;
  const mock=t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const req=add.apply(this,args);
    if(this.name==='entries')req.onsuccess=()=>this.transaction.abort();
    return req;
  });
  await f.press('save');assert.equal(f.page.id,'gauge-error');mock.mock.restore();
  f.close();
  const g=setup(t,f.browser.indexedDB);await g.gauge.show();await g.press('drafts');await g.press('saved-0');
  assert.match(g.page.description,/First/);
  g.intercept(async(p,api)=>{const result=await api(p);if(p.type==='category')throw Error('Reply missing');return result;});
  await g.press('publish');g.close();
  const h=setup(t,f.browser.indexedDB);await h.gauge.show();await h.press('drafts');await h.press('saved-0');
  await h.press('publish');
  assert.equal((await h.api({type:'history'})).records.length,1);
  assert.equal(h.page.title,'First');
});
test('late parent validation after closing an editor cannot publish a draft',async t=>{
  const f=setup(t);const parent=(await f.api({type:'summary'})).categories[0];
  f.gauge.editSubmission({parent,subject:'Case',title:'Test',description:'Evidence'},f.close);
  const wait=Promise.withResolvers();
  f.intercept(async(p,api)=>{await wait.promise;return api(p);});
  const held=f.press('publish');f.close();wait.resolve();await held;
  assert.equal(f.sent.some(p=>p.type==='review'),false);
});

async function evidenceFixture(t){
  const f=setup(t),{api}=f;
  const categoryId=(await api({type:'summary'})).categories[0].id,subject='Canyon';
  await api({type:'view',id:crypto.randomUUID(),targetId:categoryId});
  async function add(outlet,reference,timely,timeless){
    const id=crypto.randomUUID();
    await api({type:'review',id,categoryId,subject,title:'Article',description:'Full assessment',
      timely,timeless,source:outlet?{outlet,reference}:null});
    return id;
  }
  const book=gaugeNotebook(f.browser,api,null,()=>true);
  const saved=async()=>Promise.all((await book.list('comparison')).map(meta=>book.read(meta)));
  async function compare(){
    await f.gauge.show();
    await f.press('entry-2');
    await f.press('compare');
  }
  return {f,add,compare,saved};
}

test('saved comparison retains conflicting citations, uncited IDs and exact scores after later catalog entries',async t=>{
  const {f,add,compare,saved}=await evidenceFixture(t);
  const ids=[await add('Journal','Issue 1',0,3),await add('Reprint','Issue 1',4,3),
    await add('Press','Issue 2',null,1),await add(null,null,2,4)];
  await compare();
  const head=(await f.api({type:'history'})).historyHead;
  await f.press('save');
  assert.match(f.page.description,/Saved on device/);
  const [original]=await saved();
  assert.deepEqual(original.body.rows.map(row=>row.id),ids);
  assert.deepEqual(original.body.report.unreferenced,[ids[3]]);
  assert.equal(original.body.report.timely.conflicts,1);
  assert.equal(original.body.report.timeless.mean,2);
  assert.doesNotMatch(JSON.stringify(original.body),/Full assessment|device-viewer|viewer|contributions/);
  assert.equal((await f.api({type:'history'})).historyHead,head);
  f.close();
  await add('Later','Issue 3',3,4);
  const g=setup(t,f.browser.indexedDB);
  await g.gauge.show();await g.press('comparisons');await g.press('saved-0');
  assert.match(g.page.description,/4 of 4 reviews · complete/);
  assert.match(g.page.description,/2 distinct sources · 1 uncited/);
  assert.match(g.page.description,/Timely · Undetermined · 0 known · 1 unknown · 1 conflicts/);
  assert.match(g.page.description,/Timeless · 2 \/ 4 · 2 known/);
  g.press('citation-0');
  assert.match(g.page.description,/Issue 1[\s\S]+Journal · 0 \/ 4 · 3 \/ 4[\s\S]+Reprint · 4 \/ 4 · 3 \/ 4/);
  assert.ok(ids.slice(0,2).every(id=>g.page.description.includes(id)));
  assert.equal(g.has('toggle'),false);
  assert.deepEqual([...new Set(g.sent.map(p=>p.type))].sort(),['history','summary']);
  assert.deepEqual(await saved(),[original]);
  await g.back();await g.back();
  g.intercept(async(p,api)=>p.type==='history'?{...await api(p),owner:'changed-participant'}:api(p));
  await g.press('saved-0');
  assert.match(g.page.description,/participant changed/);
  await g.press('return');
  assert.equal(g.has('saved-0'),false);
});

test('a partial selection survives an aborted save and excludes later appends from the next page',async t=>{
  const {f,add,compare,saved}=await evidenceFixture(t);
  const ids=[];
  for(let i=0;i<25;i++)ids.push(await add('Press','Issue '+i,0,1));
  await compare();
  assert.match(f.page.description,/24 of 25 reviews · partial/);
  f.press('citation-1');f.press('toggle');
  await f.press('save');
  const [first]=await saved();
  assert.deepEqual(first.body.rows.map(row=>row.id),ids.slice(0,24).filter(id=>id!==ids[1]));
  assert.equal(first.body.loaded,24);
  assert.equal(first.body.report.complete,false);
  await f.back();await add('Late','Issue 26',4,4);
  await f.press('next');
  assert.equal(f.sent.findLast(p=>p.type==='evidence').limitTotal,25);
  assert.match(f.page.description,/24 of 25 reviews · partial · 25 loaded/);
  await f.back(); // Return to the review, then start a fresh comparison.
  await f.press('compare');await f.press('next');
  assert.match(f.page.description,/26 of 26 reviews · complete/);
  const write=IDBObjectStore.prototype.add;
  const failure=t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const request=write.apply(this,args);
    if(this.name==='entries')request.onsuccess=()=>this.transaction.abort();
    return request;
  });
  await f.press('save');failure.mock.restore();
  assert.equal(f.page.id,'gauge-error');
  assert.deepEqual(await saved(),[first]);
  await f.press('retry');
  assert.equal((await saved()).length,2);
  f.close();
  const g=setup(t,f.browser.indexedDB);
  await g.gauge.show();await g.press('comparisons');
  await g.press(g.page.items.find(row=>row.label.includes('23/25')).id);
  assert.match(g.page.description,/23 of 25 reviews · partial · 24 loaded/);
  assert.match(g.page.description,/Timely · Undetermined/);
  g.press('citation-1');
  assert.ok(g.page.description.includes(ids[2]));
});

test('a changed evidence group cannot replace the comparison or commit a stale save',async t=>{
  const {f,add,compare,saved}=await evidenceFixture(t);
  for(let i=0;i<25;i++)await add('Press','Issue '+i,0,1);
  await compare();
  f.intercept(async(p,api)=>p.type==='evidence'?{...await api(p),scope:'shared'}:api(p));
  await f.press('next');
  assert.match(f.page.description,/differs from the selected/);
  await f.press('return');
  assert.match(f.page.description,/24 of 25 reviews · partial/);
  await f.back();await f.press('compare');
  assert.match(f.page.description,/differs from the selected/);
  f.intercept(null);await f.press('return');await f.press('compare');
  assert.match(f.page.description,/24 of 25 reviews · partial/);
  const wait=Promise.withResolvers();
  f.intercept(async(p,api)=>{await wait.promise;return api(p);});
  const pending=f.press('save');f.close();wait.resolve();await pending;
  assert.deepEqual(await saved(),[]);
});
