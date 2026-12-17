import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {runInNewContext} from 'node:vm';
import {IDBFactory,IDBObjectStore,IDBDatabase} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {workRecordApps} from '../plate/work-record-commands.js';
import {textMeStore} from '../plate/textme-store.js';
import {createInvoice,createReceipt,encodeTextMe,decodeTextMe} from '../plate/textme-records.js';
import {fingerprint} from '../plate/textme-package.js';
import {textmeStandards} from '../plate/textme-standards.js';

// Reuse the event DOM without registering the movement suite.
const harness=new URL('./command-board-movement.test.mjs?mounted-textme',import.meta.url);
const hooks=registerHooks({load(url,context,next){
  if(url!==harness.href)return next(url,context);
  const suite=readFileSync(harness,'utf8'),end=suite.indexOf('\ntest(');
  assert.ok(end>suite.indexOf('function fixture(')&&end>0);
  return {format:'module',shortCircuit:true,source:suite.slice(0,end)+'\nexport {fixture,customHud};'};
}});
let fixture,customHud;
try{({fixture,customHud}=await import(harness.href));}finally{hooks.deregister();}

const globals={window:globalThis.window,document:globalThis.document};
const terms={issuer:'orchard',recipient:'store',description:'crate',amount:'1.25',unit:'tokens'};
const invoice=createInvoice({...terms,id:'invoice-1',issuedAt:'2026-12-10T12:00:00.000Z'});
const standard={kind:'software',id:'inventory',version:'1',name:'Inventory',proof:'EoP/inventory'};
const ref={kind:standard.kind,id:standard.id,version:standard.version};

function mount(t,indexedDB=new IDBFactory()){
  const notices=[],pending=[],writes=[],calls=[];
  const toast=msg=>notices.push(msg),world={live:()=>false,workRecord:op=>{calls.push(op);assert.fail('Unexpected transport');}};
  const app={id:'textme',label:'TextMe',run:()=>workRecordApps({...feature.begin('TextMe'),toast,world})
    .find(item=>item.id==='textme').run()};
  const f=fixture(customHud(),undefined,[app]),{board,panel,win,doc,root}=f,grid=panel.querySelector('.cb-grid');
  const feature=createFeatureKeyboard(root,()=>board,toast);
  const browser=Object.assign(new EventTarget(),{indexedDB,document:doc,localStorage:win.localStorage});
  Object.assign(globalThis,{window:browser,document:doc});
  t.after(()=>{board.close();Object.assign(globalThis,globals);assert.deepEqual(calls,[]);});
  const store=textMeStore(browser),save=store.saveDraft;
  store.saveDraft=row=>{const job=save(row);writes.push(job);return job;};
  async function settle(){
    let count;
    do{
      await new Promise(setImmediate);
      count=writes.length;await Promise.allSettled(writes);
      await new Promise(setImmediate);
    }while(writes.length!==count);
  }
  // Observe promises started by the mounted keys. Never invoke a saved action.
  const track=fn=>fn&&((...args)=>{
    const value=fn(...args);
    if(value?.then)pending.push(value);
    return value;
  });
  const show=board.openPage;
  board.openPage=page=>show({...page,back:track(page.back),items:page.items.map(item=>({...item,run:track(item.run)}))});
  function key(id){
    if(id==='board.back'){
      win.MAXCommandBoard.current(doc).bumperInput(id,'bumper:tap','click');
      return pending.pop();
    }
    const cap=f.command(id);
    assert.ok(cap&&!cap.disabled&&!cap.hidden&&!cap.hasAttribute('data-concealed'),id+' on '+board.pageId+' '+notices);
    const event={code:cap.dataset.code,target:doc.activeElement??f.canvas};
    win.emit('keydown',event);win.emit('keyup',event);
    return pending.pop();
  }
  function hold(id,pointerId=801){
    const target=f.command(id);
    assert.ok(target&&!target.hidden&&!target.disabled&&!target.hasAttribute('data-concealed'));
    panel.emit('pointerdown',{target,pointerId});
    assert.ok(panel.hasPointerCapture(pointerId));
    return ()=>{
      doc.hit=target;win.emit('pointerup',{pointerId});panel.releasePointerCapture(pointerId);
      win.emit('lostpointercapture',{pointerId});return pending.pop();
    };
  }
  function reading(){
    const content=root.querySelector('.plate-feature-content');
    return content?.querySelectorAll('p').map(el=>el.textContent).join('\n')??'';
  }
  const body=doc.createElement('body');
  let pointer=300;
  let focused=body;
  Object.defineProperty(doc,'activeElement',{get(){return focused?.isConnected===false?body:focused;},set(value){focused=value;}});
  Object.assign(win,{navigator:{},Intl,InputEvent:class {constructor(type,options){Object.assign(this,{type,...options});}}});
  doc.querySelectorAll=selector=>root.querySelectorAll(selector);
  grid.contains=el=>el.closest('.cb-grid')===grid;
  for(const node of [doc,win,grid]){
    const listen=node.addEventListener.bind(node);
    node.addEventListener=(type,fn,options)=>listen(type,options?.signal?(event=>{if(!options.signal.aborted)fn(event);}):fn);
  }
  const create=doc.createElement;
  doc.createElement=tag=>{
    const node=create(tag);
    Object.defineProperty(node,'childElementCount',{get:()=>node.children.length});
    if(tag==='input'){
      Object.defineProperty(node,'type',{set(v){node.setAttribute('type',v);},get:()=>node.getAttribute('type')});
      Object.defineProperty(node,'isConnected',{get:()=>!!node.parentElement});
      Object.assign(node,{maxLength:-1,value:'',getClientRects:()=>node.isConnected?[{}]:[],
        select(){this.setSelectionRange(0,this.value.length);},
        dispatchEvent(e){this.emit(e.type);return true;},
        setSelectionRange(a,b,direction='none'){Object.assign(this,{selectionStart:a,selectionEnd:b,selectionDirection:direction});},
        setRangeText(text,a,b){this.value=this.value.slice(0,a)+text+this.value.slice(b);this.setSelectionRange(a+text.length,a+text.length);},
        focus(){if(doc.activeElement!==node){doc.activeElement=node;doc.emit('focusin',{target:node});}}
      });
    }
    return node;
  };
  const edit=board.openField;
  board.openField=(field,back,accept)=>edit(field,track(back),track(accept));
  runInNewContext(readFileSync(new URL('../plate/plate-touch.js',import.meta.url),'utf8'),{window:win,AbortController});
  const type=(...codes)=>{
    const input=board.editingField;
    assert.ok(input&&input===doc.activeElement&&input.isConnected);
    assert.equal(input.getAttribute('inputmode'),'none');
    for(const code of codes){
      if(/^(Digit[0-9]|Period)$/.test(code)&&f.cap(code).hidden){
        const symbols=grid.querySelector('[data-symbols]');
        assert.ok(symbols&&!symbols.hidden);
        symbols.emit('click');
      }
      const target=f.cap(code);
      assert.ok(target?.dataset.qkey&&!target.hidden&&!target.disabled&&!target.hasAttribute('data-concealed'),code);
      const pointerId=++pointer;
      grid.emit('pointerdown',{target,pointerId});grid.emit('pointerup',{target,pointerId});
      target.releasePointerCapture(pointerId);grid.emit('lostpointercapture',{target,pointerId});
    }
    return pending.pop();
  };
  const field=(str,enter=true)=>type(...[...str].map(c=>/\d/.test(c)?'Digit'+c:c===' '?'Space':c==='.'?'Period':'Key'+c.toUpperCase()),...(enter?['Enter']:[]));
  const before=win.MAXCommandBoard;
  before.changeLoadout('keyboard',{x:-.04,y:1.09,visible:false});
  before.changeLoadout('play.up',{dx:-.17,dy:1.01,w:.068,h:.12,visible:false});
  before.changeLoadout('play.right',{removed:true});
  before.changeLoadout('widget-1',{keys:['play.up','play.down'],x:.15,y:.63});
  const layout=f.memory.get('max.command-board.v1'),origins=grid.querySelectorAll('.cb-key');
  function stable(){
    assert.equal(f.memory.get('max.command-board.v1'),layout);
    assert.equal(root.querySelectorAll('.cb-grid').length,1);assert.equal(root.querySelector('.cb-grid'),grid);
    const keys=grid.querySelectorAll('.cb-key');assert.equal(keys.length,56);keys.forEach((k,i)=>assert.equal(k,origins[i]));
    assert.deepEqual(f.keys,[]);assert.deepEqual(calls,[]);
  }
  function leave(){
    board.close();stable();assert.ok(panel.hidden);assert.ok(f.cap('KeyD').hidden);
    assert.ok(f.cap('KeyW').hasAttribute('data-concealed'));assert.equal(root.querySelectorAll('.cb-widget-face').length,2);
  }
  const record=()=>decodeTextMe(root.querySelector('.plate-feature-content').querySelector('pre').textContent);
  const enter=(id,value,done=true)=>{key(id);return field(value,done);};
  function open(){board.openMenu();key('app.textme');assert.equal(board.pageId,'textme');}
  open();
  return {...f,grid,key,hold,reading,notices,stable,leave,field,type,enter,open,record,store,browser,indexedDB,settle};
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

function pauseHash(t){
  const digest=crypto.subtle.digest,hold=Promise.withResolvers(),started=Promise.withResolvers();
  t.mock.method(crypto.subtle,'digest',async function(...args){
    const result=await digest.apply(this,args);started.resolve();await hold.promise;return result;
  });
  return {started:started.promise,release:hold.resolve};
}

async function draft(f,kind){
  if(kind==='receipt'){
    await f.store.add(invoice);await f.key('device');await f.key(invoice.id);await f.key('receipt');
    f.enter('amount','0.25');
  }else{
    await f.key('draft');for(const [name,value] of Object.entries(terms))f.enter(name,value);
  }
  await f.key('keep');
  assert.match(f.reading(),/Last confirmed draft/);
  const [row]=await f.store.drafts();
  assert.deepEqual(row.form,{...terms,amount:kind==='receipt'?'0.25':terms.amount,proofs:[],standards:[]});
  f.stable();
  return row;
}

for(const kind of ['invoice','receipt']){
  test(kind+' retains an interrupted proof and pinned standard through a fresh mount',async t=>{
    const f=mount(t);
    await textmeStandards(f.browser).nominate(standard);
    const saved=await draft(f,kind);
    f.key('proofs');f.enter('add','case 1');f.key('board.back');
    await f.key('standards');f.key('standard-0');
    f.key('proofs');f.enter('add','case 2',false);
    await f.settle();f.leave();
    const next=mount(t,f.indexedDB);
    await next.key('drafts');await next.key('draft-0');
    assert.match(next.reading(),/Unfinished proof .*case 2/);
    const [row]=await next.store.drafts();
    assert.deepEqual(row.form,{...saved.form,proofs:['case 1'],standards:[ref]});
    assert.equal(row.sourceHash,kind==='invoice'?null:await fingerprint(invoice));
    assert.equal(row.source,kind==='invoice'?null:encodeTextMe(invoice));
    await next.key('save');assert.match(next.notices.at(-1),/incomplete proof/);
    next.key('proofs');next.key('add');
    assert.equal(next.board.editingField.value,'case 2');
    next.type('Enter');next.key('board.back');await next.key('keep');
    assert.deepEqual((await next.store.drafts())[0].form.proofs,['case 1','case 2']);
    assert.deepEqual((await next.store.read()).records,kind==='invoice'?[]:[invoice]);
    assert.deepEqual(await next.store.deliveries(),[]);next.leave();
  });

  test(kind+' refuses a mismatched draft write and reopens the prior revision',async t=>{
    const f=mount(t),saved=await draft(f,kind);
    const put=IDBObjectStore.prototype.put;
    let count=0;
    const inject=t.mock.method(IDBObjectStore.prototype,'put',function(value,...args){
      if(this.name==='drafts'){
        count++;
        const damaged=structuredClone(value);
        if(kind==='invoice')damaged.form.description='wrong';
        else damaged.sourceHash='sha256:'+'0'.repeat(64);
        return put.call(this,damaged,...args);
      }
      return put.call(this,value,...args);
    });
    f.notices.length=0;
    f.enter('amount','0.90');await f.key('keep');inject.mock.restore();
    assert.ok(count>0);
    assert.match(f.reading(),/memory only/);
    assert.doesNotMatch(f.notices.join(' '),/Draft saved on device/);
    assert.deepEqual(await f.store.drafts(),[saved]);
    await f.key('save');assert.match(f.notices.at(-1),/Retry draft storage/);
    f.leave();
    const next=mount(t,f.indexedDB);
    await next.key('drafts');await next.key('draft-0');
    assert.equal(next.board.pageId,'textme-device-draft');
    assert.ok(next.reading().includes(saved.form.amount));
    assert.deepEqual((await next.store.read()).records,kind==='invoice'?[]:[invoice]);
    assert.deepEqual(await next.store.deliveries(),[]);next.leave();
  });

  test(kind+' cannot reopen a discarded row from an already visible list',async t=>{
    const f=mount(t),saved=await draft(f,kind);
    f.leave();f.open();await f.key('drafts');
    const peer=textMeStore({indexedDB:f.indexedDB});
    await peer.discardDraft(saved);
    await f.key('draft-0');
    assert.equal(f.board.pageId,'textme-drafts');
    assert.match(f.reading(),/No saved drafts/);
    assert.deepEqual(await f.store.drafts(),[]);f.leave();
  });
}

test('each conflicting invoice offers only its own verified receipt as a direct shortcut',async t=>{
  const f=mount(t),other={...invoice,description:'zebra'};
  const one=await createReceipt(invoice,{id:'r-one',amount:'0.10'});
  const two=await createReceipt(other,{id:'r-two',amount:'0.15'});
  await f.store.importRecords([other,two,invoice,one,one]);
  await f.key('device');
  for(const i of [0,1]){
    await f.key('variant/'+i);
    const selected=f.record();
    const shortcuts=f.grid.querySelectorAll('.cb-key').map(cap=>cap.dataset.command).filter(id=>id?.startsWith('receipt-'));
    assert.equal(shortcuts.length,1);
    await f.key(shortcuts[0]);
    assert.equal(f.record().invoiceHash,await fingerprint(selected));
    await f.key('invoice');assert.deepEqual(f.record(),selected);
    await f.key('reconcile');assert.match(f.reading(),/r-one/);assert.match(f.reading(),/r-two/);
    await f.key('board.back');await f.key('board.back');
  }
  f.leave();
});

for(const kind of ['invoice','receipt']){
  test(kind+' changed in another tab refreshes the list before the next selection',async t=>{
    const f=mount(t),row=await draft(f,kind);
    f.leave();f.open();await f.key('drafts');
    const peer=textMeStore({indexedDB:f.indexedDB});
    const changed=await peer.saveDraft({...row,form:{...row.form,description:'newer'}});
    await f.key('draft-0');
    assert.equal(f.board.pageId,'textme-drafts');
    assert.match(f.reading(),/newer/);assert.match(f.notices.at(-1),/Draft changed/);
    await f.key('draft-0');assert.match(f.reading(),/Description .*newer/);
    assert.deepEqual(await f.store.drafts(),[changed]);f.leave();
  });

  test(kind+' rollback preserves confirmed proofs on a transaction abort and retry',async t=>{
    const f=mount(t),row=await draft(f,kind);
    const put=IDBObjectStore.prototype.put;
    const fault=t.mock.method(IDBObjectStore.prototype,'put',function(...args){
      const op=put.apply(this,args);
      if(this.name==='drafts')op.addEventListener('success',()=>this.transaction.abort());
      return op;
    });
    f.key('proofs');f.enter('add','evidence 3');f.key('board.back');await f.key('keep');
    assert.match(f.reading(),/memory only/);assert.deepEqual(await f.store.drafts(),[row]);
    fault.mock.restore();
    await f.key('keep');assert.doesNotMatch(f.reading(),/memory only/);
    const [saved]=await f.store.drafts();
    assert.deepEqual(saved.form,{...row.form,proofs:['evidence 3']});assert.equal(saved.sourceHash,row.sourceHash);
    assert.deepEqual(await f.store.deliveries(),[]);f.leave();
  });
}

test('leaving a standards lookup and reentering the same editor drops the expired choice list',async t=>{
  const f=mount(t);
  await textmeStandards(f.browser).nominate(standard);await draft(f,'invoice');
  const wait=delayRead(t)('register'),lookup=f.key('standards'),release=await wait;
  f.key('proofs');f.key('board.back');assert.equal(f.board.pageId,'textme-device-draft');
  release();await lookup;
  assert.equal(f.board.pageId,'textme-device-draft');assert.ok(!f.command('standard-0'));
  assert.deepEqual((await f.store.drafts())[0].form.standards,[]);f.leave();
});

test('held review and discard keys expire across a departure and a fresh visit',async t=>{
  const f=mount(t),row=await draft(f,'invoice');
  f.key('discard');
  const release=f.hold('confirm');
  f.key('board.back');f.key('discard');await release();await f.settle();
  assert.equal(f.board.pageId,'textme-discard');assert.deepEqual(await f.store.drafts(),[row]);
  f.key('board.back');const code=f.command('save').dataset.code;
  f.win.emit('keydown',{code,target:f.canvas,repeat:true});f.win.emit('keyup',{code,target:f.canvas});
  await f.settle();assert.equal(f.board.pageId,'textme-device-draft');
  assert.deepEqual((await f.store.read()).records,[]);f.leave();
});

test('a receipt update finishing during Back appears before the resumed list can reuse old text',async t=>{
  const f=mount(t);await draft(f,'receipt');
  f.leave();f.open();await f.key('drafts');await f.key('draft-0');
  const hash=pauseHash(t);
  f.enter('description','newer');await hash.started;
  const back=f.key('board.back');
  // Let a real readonly transaction drain before releasing verification of the edit.
  await textMeStore({indexedDB:f.indexedDB}).drafts();
  hash.release();await back;await f.settle();
  assert.equal(f.board.pageId,'textme-drafts');
  assert.match(f.reading(),/newer/);
  assert.equal((await f.store.drafts())[0].form.description,'newer');f.leave();
});

for(const kind of ['invoice','receipt']){
  test('unreleased '+kind+' issue cannot consume a draft during Back to the saved list',async t=>{
    const f=mount(t),row=await draft(f,kind);
    f.leave();f.open();await f.key('drafts');await f.key('draft-0');
    const wait=delayRead(t)('drafts'),release=f.hold('save');
    const back=f.key('board.back'),finish=await wait;
    try{await release();}finally{finish();await back;}
    assert.deepEqual(await f.store.drafts(),[row]);
    assert.deepEqual((await f.store.read()).records,kind==='invoice'?[]:[invoice]);
    assert.equal(f.board.pageId,'textme-drafts');f.leave();
  });
}

test('unreleased receipt action during Back cannot reopen the source invoice as a draft',async t=>{
  const f=mount(t);await f.store.add(invoice);
  await f.key('device');await f.key(invoice.id);
  const wait=delayRead(t)('documents,evidence'),release=f.hold('receipt');
  const back=f.key('board.back'),finish=await wait;
  try{await release();}finally{finish();await back;}
  assert.equal(f.board.pageId,'textme-device');
  assert.deepEqual(await f.store.drafts(),[]);f.leave();
});

test('unreleased issue cannot outrun Back to an invoice after a receipt edit',async t=>{
  const f=mount(t),row=await draft(f,'receipt');
  const wait=delayRead(t)('documents,evidence'),release=f.hold('save');
  const back=f.key('board.back'),finish=await wait;
  try{await release();}finally{finish();await back;}
  assert.deepEqual(await f.store.drafts(),[row]);assert.deepEqual((await f.store.read()).records,[invoice]);
  assert.equal(f.board.pageId,'textme-device-record');assert.deepEqual(f.record(),invoice);f.leave();
});

test('unreleased inspection during reconciliation Back cannot open another receipt',async t=>{
  const f=mount(t);await f.store.add(invoice);await f.store.add(await createReceipt(invoice,{id:'r-one'}));
  await f.key('device');await f.key(invoice.id);await f.key('reconcile');
  const wait=delayRead(t)('documents,evidence'),release=f.hold('inspect-1');
  const back=f.key('board.back'),finish=await wait;
  try{await release();}finally{finish();await back;}
  assert.equal(f.board.pageId,'textme-device-record');assert.deepEqual(f.record(),invoice);
  assert.deepEqual(await f.store.drafts(),[]);f.leave();
});

test('lookup for a standard cannot retake focus during Back to saved drafts',async t=>{
  const f=mount(t);
  await textmeStandards(f.browser).nominate(standard);await draft(f,'invoice');
  f.leave();f.open();await f.key('drafts');await f.key('draft-0');
  const delay=delayRead(t),choice=delay('register'),list=delay('drafts');
  const selecting=f.key('standards'),showChoice=await choice;
  const back=f.key('board.back'),showList=await list;
  try{showChoice();await selecting;}finally{showList();await back;}
  assert.equal(f.board.pageId,'textme-drafts');
  assert.deepEqual((await f.store.drafts())[0].form.standards,[]);f.leave();
});

test('lookup for a receipt cannot replace the device list while Back is still reading it',async t=>{
  const f=mount(t);await f.store.add(invoice);
  await f.key('device');await f.key(invoice.id);
  const hash=pauseHash(t);
  const selected=f.key('receipt');await hash.started;
  const wait=delayRead(t)('documents,evidence'),back=f.key('board.back'),finish=await wait;
  try{hash.release();await selected;}finally{finish();await back;}
  assert.equal(f.board.pageId,'textme-device');
  assert.deepEqual(await f.store.drafts(),[]);f.leave();
});

test('lookup for a receipt linked to a conflicting invoice cannot escape Back from the device record',async t=>{
  const f=mount(t),other={...invoice,description:'zebra'};
  await f.store.importRecords([invoice,other,await createReceipt(invoice,{id:'r-one'})]);
  await f.key('device');await f.key('variant/0');
  const delay=delayRead(t),detail=delay('documents,evidence');
  const selected=f.key('receipt-5'),showReceipt=await detail;
  const list=delay('documents,evidence'),back=f.key('board.back'),showList=await list;
  try{showReceipt();await selected;}finally{showList();await back;}
  assert.equal(f.board.pageId,'textme-device');f.leave();
});

test('lookup of a linked package cannot outrun Back after leaving the invoice',async t=>{
  const f=mount(t);await f.store.add(invoice);await f.store.add(await createReceipt(invoice,{id:'r-one'}));
  await f.key('device');await f.key(invoice.id);
  const delay=delayRead(t),detail=delay('documents,evidence');
  const selected=f.key('package'),review=await detail;
  const list=delay('documents,evidence'),back=f.key('board.back'),showList=await list;
  try{review();await selected;}finally{showList();await back;}
  assert.equal(f.board.pageId,'textme-device');f.leave();
});


test('registered reopen during a new receipt proof write waits for its first full draft',async t=>{
  const f=mount(t);await f.store.add(invoice);
  await f.key('device');await f.key(invoice.id);await f.key('receipt');
  const hash=pauseHash(t);
  f.key('proofs');f.enter('add','work 9',false);await hash.started;
  f.leave();f.open();
  const resume=f.key('drafts');
  await textMeStore({indexedDB:f.indexedDB}).drafts();
  hash.release();await resume;await f.settle();
  assert.equal(f.board.pageId,'textme-drafts');
  const [actual]=await f.store.drafts();
  assert.equal(actual.unfinishedProof,'work 9');assert.ok(f.command('draft-0'),f.reading());
  await f.key('draft-0');assert.match(f.reading(),/work 9/);f.leave();
});

test('registered reopen cannot race a queued proof behind a receipt field save',async t=>{
  const f=mount(t);await draft(f,'receipt');
  const hash=pauseHash(t);
  f.enter('description','new description');await hash.started;
  f.key('proofs');f.enter('add','work 3',false);
  f.leave();f.open();const resume=f.key('drafts');
  await textMeStore({indexedDB:f.indexedDB}).drafts();
  hash.release();await resume;await f.settle();
  const [actual]=await f.store.drafts();
  assert.equal(actual.unfinishedProof,'work 3');assert.equal(actual.form.description,'new description');
  assert.match(f.reading(),/new description/);
  await f.key('draft-0');assert.match(f.reading(),/work 3/);f.leave();
});

test('registered resume while receipt Issue is waiting for a save can still back out',async t=>{
  const f=mount(t);await draft(f,'receipt');
  f.leave();f.open();await f.key('drafts');await f.key('draft-0');
  const hash=pauseHash(t);
  f.enter('amount','0.76');await hash.started;
  const submit=f.key('save'),back=f.key('board.back');
  hash.release();await Promise.all([back,submit]);
  assert.equal(f.board.pageId,'textme-drafts');
  assert.deepEqual((await f.store.read()).records,[invoice]);
  assert.equal((await f.store.drafts())[0].form.amount,'0.76');f.leave();
});

test('registered failure of Back reading the saved list leaves the same controls recoverable',async t=>{
  const f=mount(t),saved=await draft(f,'invoice');
  f.leave();f.open();await f.key('drafts');await f.key('draft-0');
  const all=IDBObjectStore.prototype.getAll;
  const fault=t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    const request=all.apply(this,args);
    if(this.name==='drafts')request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await f.key('board.back');fault.mock.restore();
  assert.match(f.notices.at(-1),/could not be read/);assert.equal(f.board.pageId,'textme-device-draft');
  assert.deepEqual(await f.store.drafts(),[saved]);
  f.enter('description','retry');await f.key('board.back');
  assert.equal(f.board.pageId,'textme-drafts');assert.match(f.reading(),/retry/);f.leave();
});

test('registered dropped first write cannot issue before an explicit retry',async t=>{
  const f=mount(t);await f.key('draft');
  const put=IDBObjectStore.prototype.put;
  const fault=t.mock.method(IDBObjectStore.prototype,'put',function(value,...args){
    if(this.name==='drafts')return this.get(value.id);
    return put.call(this,value,...args);
  });
  for(const [name,value] of Object.entries(terms))f.enter(name,value);await f.key('keep');
  assert.match(f.reading(),/No confirmed draft/);assert.match(f.reading(),/memory only/);
  assert.deepEqual(await f.store.drafts(),[]);await f.key('save');
  assert.match(f.notices.at(-1),/Retry draft storage/);
  fault.mock.restore();await f.key('keep');await f.key('save');
  assert.equal(f.record().kind,'invoice');assert.equal(f.record().amount,terms.amount);
  assert.deepEqual(await f.store.drafts(),[]);assert.deepEqual(await f.store.deliveries(),[]);f.leave();
});
