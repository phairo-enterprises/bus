import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {textMeApp} from '../plate/textme-commands.js';
import {reconcileTextMe} from '../plate/textme-reconciliation.js';
import {readTextMePackage,writeTextMePackage} from '../plate/textme-package.js';
import {createInvoice,createReceipt,decodeTextMe,encodeTextMe,receiptLink} from '../plate/textme-records.js';
import {textMeStore} from '../plate/textme-store.js';
import {textmeStandards} from '../plate/textme-standards.js';
import {workDocument} from '../spacetimedb/src/work-documents.mjs';

const previous={window:globalThis.window,document:globalThis.document};
afterEach(()=>Object.assign(globalThis,previous));
const terms={issuer:'Orchard',recipient:'Store',description:'Crate',amount:'0.30',unit:'tokens'};
const invoice=createInvoice({...terms,id:'invoice-1'});
const standard={kind:'software',id:'inventory',version:'1',name:'Inventory',proof:'EoP/inventory'};
function keyboard(indexedDB=new IDBFactory(),world) {
  let page,accept,picker,download;
  const messages=[],document={createElement:tag=>Object.assign(new EventTarget(),{
    append(){},remove(){},setAttribute(){},select(){},click(){
      if(tag==='input')picker=this;
      if(tag==='a')download=new File([this.href],this.download);
    }
  })};
  const browser=Object.assign(new EventTarget(),{indexedDB,document,URL:{createObjectURL:b=>b,revokeObjectURL(){}},setTimeout:f=>f()});
  Object.assign(globalThis,{window:browser,document});
  const deck={
    get pageId(){return page?.id;},
    openPage(next){page?.onClose();page=next;this.editingField=null;},
    openField(field,cancel,submit){this.editingField=field;accept=submit;},
    openApps(){page?.onClose();page=null;}
  };
  const toast=msg=>messages.push(msg);
  const feature=createFeatureKeyboard({ownerDocument:document,append(){}},()=>deck,toast);
  const open=()=>textMeApp({...feature.begin('TextMe'),toast,world}).run();
  const press=id=>{
    const action=page.items.find(item=>item.id===id);
    assert.ok(action,'Missing '+id+' on '+page.id+' · '+messages);
    return action.run();
  };
  function enter(id,value,submit=true){
    press(id);assert.equal(page.id,'feature-text-entry');
    page.field.value=value;page.field.dispatchEvent(new Event('input'));
    if(submit)return accept();
  }
  open();
  return {browser,store:textMeStore(browser),indexedDB,open,press,enter,messages,back:()=>page.back(),
    get page(){return page;},get download(){return download;},
    select(id,file){press(id);picker.files=[file];return picker.onchange();}};
}

function abortWrite(t,method,store){
  const original=IDBObjectStore.prototype[method];
  return t.mock.method(IDBObjectStore.prototype,method,function(...args){
    const request=original.apply(this,args);
    if(this.name===store)request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
}

// Only the transport and database are simulated. Dispatch the actual keyboard
// and host operations, including the case where the host commits but the reply
// never reaches the requesting device.
function deliveryFixture(){
  const table=new Map(),calls=[],indexedDB=new IDBFactory();
  const actor={name:terms.issuer,key:'issuer-profile'};
  const state={recipient:'store-profile',live:true};
  const tx={db:{worldWorkRecord:{id:{find:key=>table.get(key)},insert:row=>{
    assert.ok(!table.has(row.id));table.set(row.id,row);
  }},worldSeat:{id:{find:id=>id==='seat-8'?{id,profileKey:state.recipient,
    body:JSON.stringify({displayName:terms.recipient,lastSeen:10})}:null}}}};
  const world={live:()=>state.live,plateScope:{},async workRecord(cmd){
    assert.equal(cmd.category,'textme');
    calls.push(structuredClone(cmd));
    if(cmd.op==='contacts')return {name:actor.name,contacts:[{id:'seat-8',name:terms.recipient}]};
    if(cmd.op==='send' && state.fail==='before')throw Error('Interrupted before commit.');
    if(cmd.op==='delivery' && state.legacy)throw Object.assign(Error('Unknown TextMe operation.'),{status:400});
    const result=workDocument(tx,actor,20,cmd);
    if(result.error)throw Object.assign(Error(result.error),{status:result.status});
    if(cmd.op==='send' && state.fail==='after')throw Error('Acknowledgment lost.');
    if(cmd.op==='send' && state.fail==='mismatched')return {...result,markdown:'Wrong document'};
    if(cmd.op==='delivery' && state.delay)await state.delay();
    return result;
  }};
  function reload(){
    const ui=keyboard(indexedDB,world);
    ui.browser.location={origin:'http://127.0.0.1:3181'};
    return ui;
  }
  async function confirm(ui,record=invoice){
    await ui.store.add(record);
    await ui.press('device');await ui.press(record.id);await ui.press('send');
    if(record.kind==='invoice')await ui.press('seat-8');
    assert.equal(ui.page.id,'textme-confirm');
    assert.equal(ui.page.content.textContent,encodeTextMe(record));
  }
  async function reopen(ui,record=invoice){
    await ui.press('deliveries');
    const row=ui.page.items.find(a=>a.label.includes(' · '+record.id+' · '));
    assert.ok(row);await ui.press(row.id);
    assert.equal(ui.page.content.textContent,encodeTextMe(record));
  }
  return {reload,confirm,reopen,world,table,calls,state,actor,sends:()=>calls.filter(c=>c.op==='send')};
}

test('lost invoice acknowledgment resolves on read-only check after offline reload without reissue or retransmission',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  await f.confirm(ui);
  assert.deepEqual(await ui.store.deliveries(),[]);
  f.state.fail='after';await ui.press('send');
  const [request]=await ui.store.deliveries();
  assert.equal(request.state,'uncertain');
  assert.equal(request.markdown,encodeTextMe(invoice));
  assert.equal(request.recipientSeat,'seat-8');
  assert.equal(request.attempts.length,1);
  assert.equal(f.table.size,1);
  assert.match(ui.page.description,/Acknowledgment lost/);
  f.state.live=false;
  const next=f.reload();await f.reopen(next);await next.press('check');
  assert.deepEqual(f.calls.map(c=>c.op),['contacts','delivery','send']);
  assert.match(next.page.description,/Reconnect/);
  f.state.live=true;
  await next.press('check');
  assert.match(next.page.description,/Delivery confirmed/);
  assert.deepEqual(next.page.items.map(i=>i.id),['open']);
  const [saved]=await next.store.deliveries();
  assert.equal(saved.requestId,request.requestId);
  assert.deepEqual(saved.attempts,request.attempts);
  assert.equal(saved.sentAt,20);
  assert.deepEqual((await next.store.read()).records,[invoice]);
  assert.deepEqual(f.calls.map(c=>c.op),['contacts','delivery','send','delivery']);
  await next.press('open');
  assert.equal(next.page.id,'textme-delivered');
  assert.equal(next.page.content.textContent,request.markdown);
  await assert.rejects(ui.store.saveDelivery(request),/Delivery changed/);
  assert.equal(f.sends().length,1);
});

test('an absent delivery requires an explicit retry, repeats the address check and reuses exact bytes and identities',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  f.state.fail='before';await f.confirm(ui);await ui.press('send');
  const [prior]=await ui.store.deliveries();
  const next=f.reload();await f.reopen(next);
  assert.deepEqual(next.page.items.map(i=>i.id),['check']);
  next.browser.location.origin='https://different.invalid';
  await next.press('check');
  assert.equal(f.calls.length,3);
  next.browser.location.origin='http://127.0.0.1:3181';
  await next.press('check');
  assert.ok(next.page.items.some(i=>i.id==='retry'));
  f.state.fail=null;f.state.recipient='different-profile';
  await next.press('retry');
  assert.match(next.page.description,/address unavailable or changed/);
  f.state.recipient='store-profile';f.actor.key='second-issuer';
  await next.press('check');
  assert.match(next.page.description,/address unavailable or changed/);
  f.actor.key='issuer-profile';
  await next.press('check');
  assert.equal(f.sends().length,1);
  assert.equal(f.table.size,0);
  await next.press('retry');
  assert.equal(f.sends().length,2);
  assert.deepEqual(f.sends()[1],f.sends()[0]);
  assert.equal(f.table.size,1);
  const [saved]=await next.store.deliveries();
  assert.equal(saved.state,'confirmed');
  assert.equal(saved.requestId,prior.requestId);
  assert.equal(saved.attempts.length,2);
  assert.deepEqual(saved.attempts[0],prior.attempts[0]);
  assert.notEqual(saved.attempts[0].id,saved.attempts[1].id);
});

test('a receipt retry uses the original issuer and linked invoice, without synthesizing a seat or a replacement receipt',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  await f.confirm(ui);await ui.press('send');
  assert.equal(ui.page.id,'textme-delivered');
  assert.ok(ui.page.items.some(i=>i.id==='receipt'));
  const receipt=await createReceipt(invoice,{id:'receipt-1',amount:'0.1'});
  f.state.fail='before';ui.open();await f.confirm(ui,receipt);await ui.press('send');
  const next=f.reload();await f.reopen(next,receipt);
  assert.ok(next.page.description.includes(receipt.invoiceHash));
  f.state.fail=null;await next.press('check');await next.press('retry');
  const [original,attempt,retry]=f.sends();
  assert.equal(original.id,invoice.id);
  assert.equal(attempt.id,receipt.id);
  assert.equal(attempt.recipientSeat,undefined);
  assert.deepEqual(retry,attempt);
  assert.equal(f.table.size,2);
  assert.equal((await next.store.read()).records.length,2);
});

test('aborted storage and leaving the keyboard during the delivery check prevent transmission',async t=>{
  const f=deliveryFixture(),ui=f.reload();
  await f.confirm(ui);
  const failure=abortWrite(t,'put','deliveries');
  await ui.press('send');
  assert.deepEqual(await ui.store.deliveries(),[]);
  assert.deepEqual(f.calls.map(c=>c.op),['contacts']);
  failure.mock.restore();
  const checking=Promise.withResolvers(),release=Promise.withResolvers();
  f.state.delay=()=>{checking.resolve();return release.promise;};
  const sending=ui.press('send');await checking.promise;
  ui.open();release.resolve();await sending;
  assert.equal(ui.page.id,'textme');
  assert.equal(f.sends().length,0);
  const [request]=await ui.store.deliveries();
  assert.equal(request.state,'queued');
  assert.deepEqual(request.attempts,[]);
  const next=f.reload();await f.reopen(next);
  await next.press('check');
  const refused=abortWrite(t,'put','deliveries');
  await next.press('retry');
  assert.equal(f.sends().length,0);
  assert.equal((await next.store.deliveries())[0].attempts.length,0);
  refused.mock.restore();
});

test('an earlier host permits an explicit first send but never an unverified retry',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  f.state.legacy=true;f.state.fail='before';
  await f.confirm(ui);await ui.press('send');
  const next=f.reload();await f.reopen(next);await next.press('check');
  assert.deepEqual(next.page.items.map(i=>i.id),['check']);
  f.state.legacy=false;
  await next.press('check');
  assert.match(next.page.description,/Retry unavailable/);
  assert.deepEqual(next.page.items.map(i=>i.id),['check']);
  assert.equal(f.sends().length,1);
});

test('concurrent tabs checking an absent delivery can commit at most one transmission for a checked revision',async()=>{
  const f=deliveryFixture(),first=f.reload();
  f.state.fail='before';await f.confirm(first);await first.press('send');
  await first.press('check');
  const second=f.reload();await f.reopen(second);await second.press('check');
  f.state.fail=null;
  let count=0;
  const barrier=Promise.withResolvers();
  f.state.delay=()=>{
    if(++count===2)barrier.resolve();
    return barrier.promise;
  };
  await Promise.all([first.press('retry'),second.press('retry')]);
  assert.equal(f.sends().length,2);
  assert.equal(f.table.size,1);
  const [saved]=await first.store.deliveries();
  assert.equal(saved.state,'confirmed');
  assert.equal(saved.attempts.length,2);
  const descriptions=[first.page.description,second.page.description].join('\n');
  assert.match(descriptions,/Delivery confirmed/);
  assert.match(descriptions,/Delivery changed/);
});

test('a malformed acknowledgment cannot confirm a document, and an existing request never recreates a send',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  f.state.fail='mismatched';await f.confirm(ui);await ui.press('send');
  assert.equal((await ui.store.deliveries())[0].state,'uncertain');
  const next=f.reload();await f.confirm(next);await next.press('send');
  assert.equal(next.page.id,'textme-delivery');
  assert.equal(f.sends().length,1);
  await next.press('check');
  assert.match(next.page.description,/Delivery confirmed/);
  const saved=f.table.get('textme/'+invoice.id);
  saved.data=JSON.stringify({...JSON.parse(saved.data),sentAt:42});
  await next.press('open');
  assert.equal(next.page.id,'textme-delivery');
  assert.match(next.messages.at(-1),/differs from the retained delivery/);
  assert.equal(f.sends().length,1);
});

test('the explicit retry rechecks a host commit that arrived after the previous absence check',async()=>{
  const f=deliveryFixture(),ui=f.reload();
  f.state.fail='before';await f.confirm(ui);await ui.press('send');await ui.press('check');
  assert.ok(ui.page.items.some(i=>i.id==='retry'));
  f.state.fail=null;
  // The earlier request reaches the host late, before the retry is pressed.
  await f.world.workRecord(f.sends()[0]);
  const calls=f.calls.length;
  await ui.press('retry');
  assert.deepEqual(f.calls.slice(calls).map(c=>c.op),['delivery']);
  assert.match(ui.page.description,/Delivery confirmed/);
  assert.equal((await ui.store.deliveries())[0].attempts.length,1);
});

test('unissued invoice restores fields, pinned standards, partial text and proof references via the work keyboard',async()=>{
  const ui=keyboard();
  await textmeStandards(ui.browser).nominate(standard);
  ui.press('draft');
  for(const [key,value] of Object.entries(terms))ui.enter(key,value);
  ui.press('proofs');ui.enter('add','Branch 4');ui.back();
  await ui.press('standards');ui.press('standard-0');
  await ui.press('keep');
  assert.match(ui.page.content.textContent,/Last confirmed/);
  assert.deepEqual((await ui.store.read()).records,[]);
  const saved=(await ui.store.drafts())[0];
  assert.deepEqual(saved.form,{...terms,proofs:['Branch 4'],standards:[{kind:'software',id:'inventory',version:'1'}]});
  ui.enter('amount','0.',false);
  await new Promise(resolve=>setImmediate(resolve));
  const next=keyboard(ui.indexedDB);
  await next.press('drafts');await next.press('draft-0');
  assert.match(next.page.description,/Amount due · 0\.\n/);
  next.enter('amount','0.35');await next.press('save');
  const issued=decodeTextMe(next.page.content.textContent);
  assert.deepEqual(issued.standards,saved.form.standards);
  assert.equal(issued.amount,'0.35');
  assert.deepEqual(await next.store.drafts(),[]);
  await assert.rejects(ui.store.issue(saved),/Draft changed/);
  assert.deepEqual((await next.store.read()).records,[issued]);
});

test('receipt draft pins the source invoice, recovers the confirmed version on abort and consumes only after issue commits',async t=>{
  const ui=keyboard();
  await ui.store.add(invoice);
  await ui.press('device');await ui.press(invoice.id);await ui.press('receipt');
  ui.enter('amount','0.10');await ui.press('keep');
  const [saved]=await ui.store.drafts();
  assert.match(saved.sourceHash,/^sha256:[a-f0-9]{64}$/);
  assert.equal(saved.source,encodeTextMe(invoice));
  await assert.rejects(ui.store.saveDraft({...saved,source:saved.source.replace('Crate','Box')}),/fingerprint/);
  const write=abortWrite(t,'put','drafts');
  ui.enter('amount','0.40');await ui.press('keep');
  assert.match(ui.page.content.textContent,/memory only/);
  assert.deepEqual(await ui.store.drafts(),[saved]);
  write.mock.restore();
  const next=keyboard(ui.indexedDB);
  await next.press('drafts');await next.press('draft-0');
  assert.match(next.page.description,/0\.10/);
  const failed=abortWrite(t,'add','documents');
  await next.press('save');
  assert.deepEqual((await ui.store.read()).records,[invoice]);
  assert.deepEqual(await ui.store.drafts(),[saved]);
  failed.mock.restore();
  await next.press('save');
  const receipt=decodeTextMe(next.page.content.textContent);
  assert.equal(receipt.invoiceHash,saved.sourceHash);
  assert.equal(await receiptLink([invoice],receipt),'linked');
  assert.deepEqual(await ui.store.drafts(),[]);
});

test('opening a shared draft offline neither creates nor transmits a document',async()=>{
  const calls=[],world={live:()=>true,workRecord:msg=>{
    calls.push(msg.op);return {name:terms.issuer,contacts:[{id:'seat-8',name:terms.recipient}]};
  }};
  const ui=keyboard(undefined,world);
  await ui.press('compose');await ui.press('seat-8');
  for(const key of ['description','amount','unit'])ui.enter(key,terms[key]);
  await ui.press('keep');
  const next=keyboard(ui.indexedDB);
  await next.press('drafts');await next.press('draft-0');
  assert.deepEqual((await next.store.read()).records,[]);
  await next.press('save');
  assert.equal(next.page.id,'textme-confirm');
  assert.equal((await next.store.read()).records.length,1);
  assert.deepEqual(calls,['contacts']);
});

test('selected package carries exact verified links, standards and proof without drafts or unrelated documents',async()=>{
  const source=createInvoice({...invoice,standards:[{kind:standard.kind,id:standard.id,version:standard.version}]});
  const first=await createReceipt(source,{id:'a',amount:'0.1',proofs:['A']});
  const second=await createReceipt(source,{id:'b',amount:'0.2'});
  const wrong=await createReceipt(invoice,{id:'wrong',proofs:['Unrelated reference']});
  const ui=keyboard();
  await ui.store.importRecords([first,second,wrong,source,createInvoice({...terms,id:'private'})]);
  ui.press('draft');ui.enter('description','Unissued memo');await ui.press('keep');ui.back();
  await ui.press('device');await ui.press(source.id);await ui.press('package');
  assert.match(ui.page.description,/receipt · a/);
  await ui.press('export');
  const bytes=await ui.download.text();
  assert.doesNotMatch(bytes,/Unissued memo|private|Unrelated reference/);
  assert.deepEqual(await readTextMePackage(bytes),[first,second,source]);
  const next=keyboard();
  await next.select('import-package',ui.download);
  assert.match(next.page.description,/New IDs · 3/);
  await next.press(first.id);assert.match(next.page.description,/source verified/);
  await next.press('invoice');
  assert.deepEqual(decodeTextMe(next.page.content.textContent),source);
  const fresh=keyboard(next.indexedDB);
  const reversed=JSON.parse(bytes);reversed.documents.reverse();
  await fresh.select('import-package',new File([JSON.stringify(reversed)],'reverse.json'));
  assert.match(fresh.page.description,/Exact duplicates · 3/);
  assert.deepEqual((await fresh.store.history()).rows.map(r=>r.copies),[2,2,2]);
});

test('receipt-first import preserves a missing source and conflicting alternatives independent of import order',async()=>{
  const receipt=await createReceipt(invoice,{id:'orphan'});
  const changed={...invoice,description:'Different crate'};
  const ui=keyboard();
  await ui.store.importRecords([receipt]);
  await ui.press('device');await ui.press('orphan');
  assert.match(ui.page.description,/unavailable/);
  await ui.press('package');await ui.press('export');
  assert.deepEqual(await readTextMePackage(await ui.download.text()),[receipt]);
  await ui.store.importRecords([changed]);
  ui.open();await ui.press('device');await ui.press('orphan');
  assert.match(ui.page.description,/conflict/);
  assert.deepEqual(await ui.store.importRecords([invoice,invoice]),{added:0,duplicates:1,conflicts:1});
  ui.open();await ui.press('device');await ui.press('orphan');await ui.press('invoice');
  assert.match(ui.page.description,/Conflicting ID/);
  assert.deepEqual(decodeTextMe(ui.page.content.textContent),invoice);
  const next=keyboard();
  await next.store.importRecords([invoice,receipt,invoice,changed]);
  assert.deepEqual((await ui.store.history()).rows,(await next.store.history()).rows);
});

test('malformed package, stale file picker and transaction abort retain the prior history',async t=>{
  const receipt=await createReceipt(invoice);
  const ui=keyboard(),text=await writeTextMePackage([invoice,receipt]);
  await ui.store.add(invoice);
  const prior=await ui.store.history();
  for(const change of [r=>r.markdown+='\n',r=>r.source.id='invented',r=>r.fingerprint='bad']){
    const data=JSON.parse(text);
    change(data.documents.find(row=>row.source));
    await assert.rejects(readTextMePackage(JSON.stringify(data)),/mismatch/);
  }
  const pending=Promise.withResolvers();
  const late=ui.select('import-package',{size:text.length,text:()=>pending.promise});
  ui.press('draft');ui.back();pending.resolve(text);await late;
  assert.deepEqual(await ui.store.history(),prior);
  abortWrite(t,'put','evidence');
  await assert.rejects(ui.store.importRecords([invoice,receipt]),/rolled back|abort/);
  assert.deepEqual(await ui.store.history(),prior);
});

test('reconciliation totals independent verified receipts exactly, counting copies once and excluding incompatible records',async()=>{
  const a=await createReceipt(invoice,{id:'a',amount:'0.10'}),b=await createReceipt(invoice,{id:'b',amount:'0.2'});
  const c=await createReceipt(invoice,{id:'c',amount:'999.99'});
  const ui=keyboard();
  await ui.store.importRecords([invoice,a,a,b,c,{...c,amount:'0.01'},{...b,id:'d',unit:'points'}]);
  await ui.press('device');await ui.press('a');await ui.press('reconcile');
  assert.match(ui.page.description,/0\.30 tokens · 2 distinct receipts/);
  assert.match(ui.page.description,/2 exact copies · one document/);
  assert.match(ui.page.description,/Source conflict · excluded/);
  assert.match(ui.page.description,/Conflicting ID/);
  assert.match(ui.page.description,/Verified source · excluded/);
  assert.match(ui.page.description,/Payment and settlement remain undetermined/);
  await ui.press('inspect-0');
  assert.deepEqual(decodeTextMe(ui.page.content.textContent),invoice);
});

test('reconciliation separates invoice fingerprints even with matching IDs and never rounds a large amount',async()=>{
  const altered={...invoice,description:'Altered invoice'};
  const large=await createReceipt(invoice,{id:'large',amount:'900719925474099300000000.999999999999999999'});
  const tiny=await createReceipt(invoice,{id:'tiny',amount:'.000000000000000001'});
  const changed=await createReceipt(altered,{id:'different',amount:'1.2'});
  const store=keyboard().store;
  await store.importRecords([changed]);
  const missing=await reconcileTextMe(changed,(await store.history()).rows);
  assert.equal(missing.receipts[0].status,'Missing source');
  await store.importRecords([altered,invoice,tiny,large]);
  const report=await reconcileTextMe(invoice,(await store.history()).rows);
  assert.deepEqual(report.sources.map(s=>s.total).sort(),['1.2','900719925474099300000001.000000000000000000']);
  assert.equal(report.receipts.filter(r=>r.counted).length,3);
});
