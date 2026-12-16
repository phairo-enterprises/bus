import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {workRecordApps} from '../plate/work-record-commands.js';
import {workRecord} from '../spacetimedb/src/work-records.mjs';

const original = {window:globalThis.window,document:globalThis.document};
afterEach(() => Object.assign(globalThis,original));

function storage() {
  const map = new Map();
  return {get length(){ return map.size; },key:i=>[...map.keys()][i], getItem:key=>map.get(key) ?? null,
    setItem(key,value) { if (this.full) throw Error('quota'); map.set(key,value); }};
}

// Device test doubles route the ordinary keyboard to the production host handler.
function host() {
  const rows=new Map(), seats=new Map(), admissions=new Map();
  const db={worldAdmission:{sessionKey:{find:key=>admissions.get(key)}},worldSeat:{id:{find:id=>seats.get(id)},iter:()=>seats.values()},
    worldWorkRecord:{category:{filter:value=>[...rows.values()].filter(r=>r.category===value)},
      id:{find:id=>rows.get(id),update:row=>rows.set(row.id,row)},insert:row=>rows.set(row.id,row)}};
  return name => {
    const serial=BigInt(seats.size+1),id=serial.toString(16).padStart(16,'0'),session=crypto.randomUUID(), packets=[];
    const profileKey=name+'/'+name, tx={db,timestamp:{microsSinceUnixEpoch:1000n},sender:{toHexString:()=>name}};
    admissions.set(name+'/'+session,{profileKey,serial});
    seats.set(id,{id,profileKey,body:JSON.stringify({lastSeen:0,displayName:name,app:{room:'world'},actor:{x:5,y:11,z:20}})});
    return {id,online:true,live(){return this.online;},packets, async workRecord(cmd) {
      packets.push(cmd);
      if (!this.online || this.outage) throw Error('Disconnected');
      const result=workRecord(tx,session,JSON.stringify(cmd));
      if (result.error) throw Object.assign(Error(result.error),{status:result.status});
      return result;
    }};
  };
}

function keyboard(world, {localStorage=storage(),indexedDB=new IDBFactory()}={}) {
  let page, accept, picker, download;
  const messages=[];
  const doc={createElement:tag=>Object.assign(new EventTarget(),{
    append(){},remove(){},setAttribute(){},select(){},
    click(){
      if(tag==='input')picker=this;
      else if(tag==='a')download=new File([this.href],this.download);
    }
  })};
  const browser={indexedDB,localStorage,document:doc,URL:{createObjectURL:blob=>blob,revokeObjectURL(){}},setTimeout:fn=>fn()};
  Object.assign(globalThis,{window:browser,document:doc});
  const deck={
    get pageId(){return page?.id;},
    get editingField(){return page?.field;},
    openPage(next){page?.onClose();page=next;},
    openField(field,cancel,submit){accept=submit;},
    openApps(){page?.onClose();page=null;}
  };
  const toast=msg=>messages.push(msg);
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,toast);
  const start=(id='patrol')=>workRecordApps({...feature.begin(id),toast,world}).find(app=>app.id===id).run();
  const press=id=>{
    const action=page.items.find(item=>item.id.startsWith(id));
    assert.ok(action,'Missing '+id+' on '+page.id+' · '+messages);
    return action.run();
  };
  const enter=(value,submit=true)=>{
    assert.equal(page.id,'feature-text-entry');
    page.field.value=value;
    page.field.dispatchEvent(new Event('input'));
    if (submit) return accept();
  };
  const type=(id,value,submit=true)=>{ press(id);return enter(value,submit); };
  return {start,browser,press,type,enter,messages,close:()=>deck.openApps(),back:()=>page.back(),get page(){return page;},
    get download(){return download;},select(file){press('attach');picker.files=[file];return picker.onchange();}};
}

async function assignment(sender,observer) {
  const id=crypto.randomUUID();
  await sender.workRecord({category:'patrol',op:'create',id,title:'Gate',location:'East station'});
  await observer.workRecord({category:'patrol',op:'accept',id,requestId:crypto.randomUUID(),revision:1});
  return id;
}

test('request survives interrupted typing, quota failure, host outage and reconnect without implicit submission',async()=>{
  const sender=host()('Sender');
  sender.online=false;
  let ui=keyboard(sender);
  await ui.start();
  ui.press('new');
  ui.type('title','Open hours');
  ui.type('location','East station',false);
  ui.close();
  assert.deepEqual(sender.packets,[]);
  const device=ui.browser;
  sender.online=sender.outage=true;
  ui=keyboard(sender,device);
  await ui.start();
  assert.match(ui.page.description,/Disconnected/);
  ui.press('drafts'); ui.press('draft-');
  assert.match(ui.page.description,/Open hours\nEast station/);
  device.localStorage.full=true;
  ui.type('location','West station');
  assert.match(ui.page.description,/Unsaved changes/);
  assert.match(ui.page.description,/West station/);
  ui.close();
  sender.outage=device.localStorage.full=false;
  ui=keyboard(sender,device);
  await ui.start();
  ui.press('drafts'); ui.press('draft-');
  assert.match(ui.page.description,/East station/);
  assert.equal(sender.packets.filter(p=>p.op==='create').length,0);
  await ui.press('submit');
  assert.match(ui.page.description,/Server confirmed · open · r1/);
  assert.equal(sender.packets.at(-1).location,'East station');
  assert.ok(!ui.page.items.some(item=>item.id==='submit'));
});

test('offline report edits preserve origin, assignment and revision. Only the assigned participant can complete',async()=>{
  const join=host(),sender=join('Sender'),observer=join('Observer');
  const id=await assignment(sender,observer);
  let ui=keyboard(observer);
  await ui.start();
  await ui.press('record-'+id); ui.press('complete');
  ui.type('note','Checked gate');
  ui.close();
  observer.online=false;
  ui=keyboard(observer,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');
  assert.match(ui.page.description,/5, 11, 20 mm/);
  assert.match(ui.page.description,/r2/);
  assert.match(ui.page.description,/Checked gate/);
  ui.type('note','Gate locked');
  assert.ok(!ui.page.items.some(item=>item.id==='submit'));
  ui=keyboard(sender,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');
  await ui.press('submit');
  assert.match(ui.page.description,/Assignment or revision changed/);
  assert.equal(sender.packets.at(-1).op,'open');
  observer.online=true;
  ui=keyboard(observer,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');
  await ui.press('submit');
  assert.equal(observer.packets.at(-2).op,'open');
  assert.equal(observer.packets.at(-1).op,'complete');
  assert.match(ui.page.description,/Server confirmed · complete · r3/);
});

test('newer report revision and closing during assignment lookup prevent a stale write',async()=>{
  const join=host(),sender=join('Sender'),observer=join('Observer');
  const id=await assignment(sender,observer);
  const ui=keyboard(observer);
  await ui.start();await ui.press('record-');ui.press('progress');ui.type('note','Waiting');
  const pending=ui.press('submit');
  ui.back();
  await pending;
  assert.equal(observer.packets.at(-1).op,'open');
  assert.equal(ui.page.id,'patrol-drafts');
  await observer.workRecord({op:'progress',category:'patrol',id,note:'New information',revision:2,requestId:crypto.randomUUID()});
  ui.press('draft-');
  await ui.press('submit');
  assert.match(ui.page.description,/Assignment or revision changed/);
  assert.equal(observer.packets.at(-1).op,'open');
  assert.match(ui.page.description,/Waiting/);
});

test('attached Android and binary originals reopen byte-identically and stay outside report packets',async()=>{
  const join=host(),observer=join('Observer');
  await assignment(join('Sender'),observer);
  let ui=keyboard(observer);
  await ui.start();await ui.press('record-');ui.press('complete');ui.type('note','Seal inspected');
  await ui.press('evidence');
  const source=new File(['\ufeff'+JSON.stringify({schema:'wf.patrol.position.v1',sessionId:'walk-A',observedElapsedMs:0,
    xMetres:0,zMetres:4.5})+'\r\n'],'walk.json');
  await ui.select(source);
  assert.match(ui.page.description,/0 ms elapsed · UTC unknown/);
  assert.match(ui.page.description,/xMetres = 0 · zMetres = 4.5/);
  await ui.press('save');
  const binary=new File([new Uint8Array([7,0,255,34,15])],'walk.json',{lastModified:12});
  await ui.select(binary);
  assert.match(ui.page.description,/Capture time · unknown/);
  assert.match(ui.page.description,/Capture location · unknown/);
  ui.type('location','North entry');
  await ui.press('save');
  assert.equal(ui.page.items.length,3);
  ui.back();
  await ui.press('submit');
  const packet=observer.packets.at(-1);
  assert.deepEqual(Object.keys(packet).sort(),['category','id','note','op','requestId','revision']);
  assert.equal(packet.note,'Seal inspected');
  observer.online=false;
  ui=keyboard(observer,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');await ui.press('evidence');
  const files=ui.page.items;
  assert.equal(files.length,2);
  for(const file of files) {
    await ui.press(file.id);
    assert.match(ui.page.description,/SHA-256 · [a-f0-9]{64}/);
    const original=ui.page.description.includes('North entry') ? binary : source;
    ui.press('export');
    assert.equal(ui.download.name,original.name);
    assert.deepEqual(await ui.download.arrayBuffer(),await original.arrayBuffer());
    await ui.back();
  }
  assert.equal(observer.packets.at(-1),packet);
});

test('late file selections and failed storage never acquire a saved attachment',async t=>{
  const join=host(),observer=join('Observer');
  await assignment(join('Sender'),observer);
  const ui=keyboard(observer);
  await ui.start();await ui.press('record-');ui.press('progress');await ui.press('evidence');
  const pending=ui.select(new File(['late'],'late.txt'));
  ui.back();await pending;
  assert.equal(ui.page.id,'patrol-draft');
  await ui.press('evidence');
  assert.equal(ui.page.items.length,1);
  await ui.select(new File(['bytes'],'record.txt'));
  const {IDBObjectStore}=await import('fake-indexeddb');
  const add=IDBObjectStore.prototype.add;
  t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const request=add.apply(this,args);
    request.addEventListener('success',()=>{if(this.name==='entries')this.transaction.abort();});
    return request;
  });
  await ui.press('save');
  assert.match(ui.messages.at(-1),/interrupted/);
  assert.equal(ui.page.id,'patrol-evidence-stage');
  await ui.back();
  assert.equal(ui.page.items.length,1);
});

async function delivery(join) {
  const sender=join('Sender'),carrier=join('Carrier'),recipient=join('Recipient'),id=crypto.randomUUID();
  const act=(person,op,revision,note='')=>person.workRecord({category:'custody',id,op,revision,note,requestId:crypto.randomUUID()});
  await sender.workRecord({category:'custody',op:'create',id,title:'Package',location:'Front desk',recipientSeat:recipient.id});
  await act(carrier,'accept',1);
  return {sender,carrier,recipient,id,act};
}
test('custody archive retains separate in-transit and delivered observations offline with no handoff action',async()=>{
  const {carrier,recipient,id,act}=await delivery(host());
  await act(carrier,'pickup',2,'Seal intact');
  let ui=keyboard(carrier);
  await ui.start('custody');
  await ui.press('record-'+id);
  await ui.press('retain');
  assert.match(ui.page.description,/r3 · in transit/);
  assert.match(ui.page.description,/Obligation · Carrier/);
  assert.match(ui.page.description,/Recipient · Recipient/);
  assert.match(ui.page.description,/Carrier confirmed pickup · Carrier · Seal intact/);
  assert.match(ui.page.description,/Recipient confirmation absent/);
  await act(recipient,'receive',3,'Seal verified');
  await ui.start('custody');await ui.press('record-');await ui.press('retain');
  assert.match(ui.page.description,/r4 · delivered/);
  assert.match(ui.page.description,/Recipient confirmed delivery · Recipient · Seal verified/);
  carrier.online=false;
  const count=carrier.packets.length;
  ui=keyboard(carrier,ui.browser);
  await ui.start('custody');await ui.press('archive');
  const rows=ui.page.items;
  assert.equal(rows.length,2);
  await ui.press(rows.find(row=>row.label.includes('r3')).id);
  assert.match(ui.page.description,/r3 · in transit/);
  assert.match(ui.page.description,/later changes unknown/);
  assert.doesNotMatch(ui.page.description,/Seal verified/);
  assert.ok(!ui.page.items.some(row=>['pickup','receive','accept'].includes(row.id)));
  ui.press('remove');await ui.press('confirm');
  assert.equal(ui.page.items.length,1);
  await ui.press('snapshot-');
  assert.match(ui.page.description,/r4 · delivered/);
  assert.equal(carrier.packets.length,count);
});

test('custody observation stores the returned public projection without participant keys, tokens or internal custody state',async()=>{
  const {sender,act}=await delivery(host());
  const {record}=await act(sender,'open');
  const {observedCustody}=await import('../plate/custody-archive.js');
  const projected=observedCustody({...record,ownerKey:'PRIVATE',custody:{recipient:'PRIVATE'},recipientSeat:'PRIVATE',
    recipientKey:'PRIVATE',credential:'PRIVATE',origin:{...record.origin,profileKey:'PRIVATE'},
    history:record.history.map(e=>({...e,requestId:'PRIVATE'}))},'https://example.test/v1/database/test',100);
  assert.equal(projected.revision,2);
  assert.deepEqual(projected.roles,['creator']);
  assert.equal(projected.host,'https://example.test/v1/database/test');
  assert.doesNotMatch(JSON.stringify(projected),/PRIVATE/);
});

test('a delayed online list cannot close offline work controls after opening the archive',async()=>{
  const {carrier}=await delivery(host());
  let resolve;
  carrier.workRecord=()=>new Promise(ok=>{resolve=ok;});
  const ui=keyboard(carrier);
  const loading=ui.start('custody');
  await ui.press('archive');
  resolve({records:[]});await loading;
  assert.equal(ui.page.id,'custody-archive');
});

test('linked phone evidence reopens at the observed custody revision without any additional World action',async t=>{
  const {carrier}=await delivery(host());
  const {storeTraversal}=await import('../plate/traversal-catalog.js');
  const {hashReplay}=await import('../axiom-gauge/custody.mjs');
  const factory=globalThis.indexedDB ??= new IDBFactory();
  const source=new TextEncoder().encode(JSON.stringify({schema:'wf.phone.traversal.v1',segments:[
    {samples:[{t:50,x:0,z:1,mode:'walk'},{t:150,x:30,z:9,mode:'walk',uncertaintyMm:0}]},
    {samples:[{t:1200,x:500,z:180,mode:'still',uncertaintyMm:117}]}
  ]})).buffer;
  const id='phone:'+await hashReplay(source);
  await storeTraversal({kind:'phone',id,filename:'handheld.json',points:3,source});
  let ui=keyboard(carrier);
  await ui.start('custody');await ui.press('record-');await ui.press('retain');
  const count=carrier.packets.length;
  await ui.press('routes');await ui.press('route-'+id);
  assert.match(ui.page.description,/50 ms → 150 ms/);
  assert.match(ui.page.description,/Uncertainty · unknown/);
  ui.press('next-point');
  assert.match(ui.page.description,/Uncertainty · 0 mm/);
  ui.press('next-segment');
  assert.match(ui.page.description,/1200 ms/);
  assert.match(ui.page.description,/117 mm/);
  await ui.press('link');
  assert.equal(ui.page.id,'custody-snapshot');
  assert.match(ui.page.description,/r2 · accepted/);
  assert.match(ui.page.description,/Carrier pickup absent/);
  carrier.online=false;
  ui=keyboard(carrier,ui.browser);
  await ui.start('custody');await ui.press('archive');
  assert.equal(ui.page.items.length,2);
  const linked=ui.page.items.find(entry=>entry.label.includes('handheld')).id;
  await ui.press(linked);
  assert.ok(ui.page.description.includes(id));
  ui.type('point','2');
  assert.match(ui.page.description,/Uncertainty · 0 mm/);
  await ui.back();
  const db=await new Promise((ok,fail)=>{
    const req=factory.open('max-vector-traversal');
    req.onsuccess=()=>ok(req.result);req.onerror=()=>fail(req.error);
  });
  await new Promise((ok,fail)=>{
    const tx=db.transaction('sources','readwrite');
    tx.objectStore('sources').delete(id);
    tx.oncomplete=ok;tx.onabort=fail;
  });
  db.close();
  await ui.press(linked);
  assert.match(ui.page.description,/Route unavailable/);
  assert.match(ui.page.description,/r2 · accepted/);
  assert.equal(carrier.packets.length,count);
});

test('GPX references use byte digests and separate legacy text revisions; no silent source replacement',async t=>{
  const {resolveCustodyRoute}=await import('../plate/custody-routes.js');
  const {storeTraversal}=await import('../plate/traversal-catalog.js');
  const {hashReplay}=await import('../axiom-gauge/custody.mjs');
  const {sha256}=await import('../plate/source-receipt.js');
  globalThis.indexedDB ??= new IDBFactory();
  const node=(localName,children=[],textContent='',attrs={},namespaceURI=null)=>
    ({localName,children,textContent,namespaceURI,getAttribute:key=>attrs[key]});
  const point=node('trkpt',[node('time',[],'2026-01-12T12:00:00'),
    node('extensions',[node('accuracyMetres',[],'4',{},'https://backupstrats.com/')])],'',{lat:'1',lon:'2'});
  const root=node('gpx',[node('trk',[node('trkseg',[point])])]);
  const parser=globalThis.DOMParser;
  globalThis.DOMParser=class{parseFromString(){return {documentElement:root};}};
  t.after(()=>{globalThis.DOMParser=parser;});
  const source='<gpx/>',bytes=new TextEncoder().encode('\ufeff'+source).buffer,digest=await hashReplay(bytes);
  const labels={mover:'Courier',mode:'Foot',filename:'courier.gpx'};
  const id='gpx:'+await sha256(JSON.stringify([digest,labels.mover,labels.mode]));
  await storeTraversal({...labels,id,source,bytes,digest});
  const route=await resolveCustodyRoute(id);
  assert.equal(route.reference.revision,digest);
  assert.equal(route.segments[0].points[0].sourceTime,'2026-01-12T12:00:00');
  assert.equal(route.segments[0].points[0].time,undefined);
  assert.equal(route.segments[0].points[0].accuracyMetres,4);
  await assert.rejects(resolveCustodyRoute(id,'f'.repeat(64)),/revision changed/);
  await storeTraversal({...labels,id,source,digest,bytes:new TextEncoder().encode(source).buffer});
  await assert.rejects(resolveCustodyRoute(id),/no longer match/);
  const prior=await sha256(JSON.stringify([source,labels.mover,labels.mode]));
  await storeTraversal({...labels,id:prior,source});
  assert.match((await resolveCustodyRoute(prior)).reference.basis,/legacy text only/);
});

test('a discarded device write stays unsaved and can be retried before reload',async()=>{
  const sender=host()('Sender');
  sender.online=false;
  const device=storage(),write=device.setItem;
  let ui=keyboard(sender,{localStorage:device});
  await ui.start();ui.press('new');ui.type('title','Inspect door');
  device.setItem=()=>{};
  ui.type('location','Side entrance');
  assert.match(ui.page.description,/Unsaved changes/);
  device.setItem=write;
  ui.press('save');
  assert.match(ui.page.description,/Saved on this device/);
  ui=keyboard(sender,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');
  assert.match(ui.page.description,/Inspect door\nSide entrance/);
  assert.deepEqual(sender.packets,[]);
});

test('reopening a pending submission cannot dispatch the same report twice',async()=>{
  const join=host(),observer=join('Observer');
  const id=await assignment(join('Sender'),observer);
  const ui=keyboard(observer),send=observer.workRecord.bind(observer);
  await ui.start();await ui.press('record-'+id);ui.press('complete');ui.type('note','Gate shut');
  let release,started;
  const held=new Promise(ok=>{release=ok;}),sent=new Promise(ok=>{started=ok;});
  observer.workRecord=async packet=>{
    if(packet.op==='complete'){started();await held;}
    return send(packet);
  };
  const first=ui.press('submit');
  await sent;
  ui.close();await ui.start();ui.press('drafts');ui.press('draft-');
  const again=ui.page.items.find(item=>item.id==='submit')?.run();
  release();
  await Promise.all([first,again]);
  assert.equal(observer.packets.filter(p=>p.op==='complete').length,1);
  const {record}=await send({category:'patrol',op:'open',id});
  assert.equal(record.revision,3);
  assert.equal(record.history.filter(event=>event.op==='complete').length,1);
  const offline=keyboard(observer,ui.browser);
  observer.online=false;
  await offline.start();offline.press('drafts');offline.press('draft-');
  assert.match(offline.page.description,/Server confirmed · complete · r3/);
});

test('a prior seat cannot accept custody on behalf of its replacement or retry that obligation',async t=>{
  const join=host(),sender=join('Sender'),recipient=join('Recipient'),carrier=join('Carrier'),replacement=join('Other');
  const id=crypto.randomUUID();
  await sender.workRecord({category:'custody',op:'create',id,title:'Parcel',location:'Desk',recipientSeat:recipient.id});
  const world={plateScope:carrier,live(){return this.plateScope.live();},workRecord(cmd){return this.plateScope.workRecord(cmd);}};
  const ui=keyboard(world);
  t.after(ui.close);
  await ui.start('custody');await ui.press('record-'+id);
  world.plateScope=replacement;
  await ui.press('accept');
  assert.ok(!replacement.packets.some(p=>p.op==='accept'));
  world.plateScope=carrier;
  await ui.start('custody');await ui.press('record-'+id);
  carrier.outage=true;
  await ui.press('accept');
  assert.equal(ui.page.id,'custody-retry');
  world.plateScope=replacement;
  await ui.press('retry');
  assert.ok(!replacement.packets.some(p=>p.op==='accept'));
  const {record}=await sender.workRecord({op:'open',category:'custody',id});
  assert.equal(record.status,'open');
  assert.equal(record.revision,1);
  assert.deepEqual(record.history,[]);
});

test('closing the destination field discards its late contacts without replacing another page',async()=>{
  const join=host(),sender=join('Sender');
  join('Recipient');
  const ui=keyboard(sender);
  await ui.start('custody');
  ui.type('new','Parcel');
  const pending=ui.enter('Desk');
  ui.back();
  assert.equal(ui.page.title,'Person or payload for delivery');
  await pending;
  assert.equal(ui.page.title,'Person or payload for delivery');
  assert.deepEqual(sender.packets.map(p=>p.op),['list','contacts']);
});

test('a saved recipient choice cannot be used by a different World seat',async t=>{
  const join=host(),sender=join('Sender'),recipient=join('Recipient'),other=join('Other');
  const world={plateScope:sender,live:()=>true,workRecord(cmd){return this.plateScope.workRecord(cmd);}};
  const ui=keyboard(world);
  t.after(ui.close);
  await ui.start('custody');
  ui.type('new','Parcel');
  await ui.enter('Desk');
  assert.equal(ui.page.id,'custody-recipients');
  world.plateScope=other;
  await ui.press(recipient.id);
  assert.ok(!other.packets.some(p=>p.op==='create'));
  assert.deepEqual((await sender.workRecord({category:'custody',op:'list'})).records,[]);
});

test('a temporary readback failure preserves the edit through retry and reload',async()=>{
  const sender=host()('Sender'),device=storage();
  sender.online=false;
  let ui=keyboard(sender,{localStorage:device});
  await ui.start();ui.press('new');ui.type('title','Watch gate');
  const read=device.getItem,write=device.setItem;
  let unreadable=false;
  device.setItem=function(...args){write.apply(this,args);unreadable=true;};
  device.getItem=key=>{if(unreadable)throw Error('Unavailable');return read(key);};
  ui.type('location','West entrance');
  assert.match(ui.page.description,/Unsaved changes/);
  device.getItem=read;device.setItem=write;
  ui.type('location','North entrance');
  assert.match(ui.page.description,/Saved on this device/);
  ui=keyboard(sender,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');
  assert.match(ui.page.description,/Watch gate\nNorth entrance/);
  assert.deepEqual(sender.packets,[]);
});

test('a retry of a disconnected custody pickup stays bound to the original session',async t=>{
  const {carrier,id}=await delivery(host());
  carrier.plateScope={};
  const ui=keyboard(carrier);
  t.after(ui.close);
  await ui.start('custody');await ui.press('record-'+id);
  carrier.outage=true;
  await ui.type('pickup','Parcel intact');
  assert.equal(ui.page.id,'custody-retry');
  carrier.outage=false;
  carrier.plateScope={};
  await ui.press('retry');
  assert.equal(carrier.packets.filter(p=>p.op==='pickup').length,1);
  const {record}=await carrier.workRecord({op:'open',category:'custody',id});
  assert.equal(record.status,'accepted');
  assert.equal(record.revision,2);
});

test('a late confirmation never replaces newer unsaved report text',async()=>{
  const join=host(),observer=join('Observer');
  await assignment(join('Sender'),observer);
  const ui=keyboard(observer),send=observer.workRecord.bind(observer);
  await ui.start();await ui.press('record-');ui.press('progress');ui.type('note','Gate open');
  let release,started;
  const held=new Promise(ok=>{release=ok;}),sent=new Promise(ok=>{started=ok;});
  observer.workRecord=async packet=>{
    const result=await send(packet);
    if(packet.op==='progress'){started();await held;}
    return result;
  };
  const first=ui.press('submit');
  await sent;
  ui.browser.localStorage.full=true;
  ui.type('note','Gate now shut');
  assert.match(ui.page.description,/Unsaved changes/);
  ui.browser.localStorage.full=false;
  release();await first;
  observer.online=false;
  ui.close();await ui.start();ui.press('drafts');ui.press('draft-');
  assert.match(ui.page.description,/Gate now shut/);
  assert.doesNotMatch(ui.page.description,/Server confirmed/);
  ui.press('save');
  const reopened=keyboard(observer,ui.browser);
  await reopened.start();reopened.press('drafts');reopened.press('draft-');
  assert.match(reopened.page.description,/Gate now shut/);
  assert.equal(observer.packets.filter(p=>p.op==='progress').length,1);
});

test('a lost reply cannot manufacture a confirmation or submit another completion after reload',async()=>{
  const join=host(),observer=join('Observer');
  const id=await assignment(join('Sender'),observer),send=observer.workRecord.bind(observer);
  let ui=keyboard(observer);
  await ui.start();await ui.press('record-'+id);ui.press('complete');ui.type('note','Checked');
  observer.workRecord=async packet=>{
    const result=await send(packet);
    if(packet.op==='complete')throw Error('Reply lost');
    return result;
  };
  await ui.press('submit');
  assert.match(ui.page.description,/Reply lost/);
  assert.doesNotMatch(ui.page.description,/Server confirmed/);
  observer.workRecord=send;
  ui=keyboard(observer,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');await ui.press('submit');
  assert.match(ui.page.description,/Assignment or revision changed/);
  assert.match(ui.page.description,/Checked/);
  assert.doesNotMatch(ui.page.description,/Server confirmed/);
  assert.equal(observer.packets.filter(p=>p.op==='complete').length,1);
  assert.equal((await send({op:'open',category:'patrol',id})).record.status,'complete');
});

test('an attachment with changed bytes cannot be inspected or exported after reload',async()=>{
  const join=host(),observer=join('Observer');
  await assignment(join('Sender'),observer);
  let ui=keyboard(observer);
  await ui.start();await ui.press('record-');ui.press('progress');await ui.press('evidence');
  await ui.select(new File(['abc'],'proof.bin'));
  await ui.press('save');
  const key=ui.page.items.find(item=>item.id.startsWith('file-')).id.slice(5);
  await replaceOriginal(ui.browser.indexedDB,'max.private-work.v1','originals',new TextEncoder().encode('xyz').buffer,key);
  const count=observer.packets.length;
  observer.online=false;
  ui=keyboard(observer,ui.browser);
  await ui.start();ui.press('drafts');ui.press('draft-');await ui.press('evidence');await ui.press('file-');
  assert.match(ui.messages.at(-1),/SHA-256 mismatch/);
  assert.equal(ui.page.id,'patrol-evidence');
  assert.ok(!ui.page.items.some(item=>item.id==='export'));
  assert.equal(ui.download,undefined);
  assert.equal(observer.packets.length,count);
});

async function replaceOriginal(factory,dbName,store,value,key) {
  const db=await new Promise((ok,fail)=>{
    const request=factory.open(dbName);
    request.onsuccess=()=>ok(request.result);request.onerror=()=>fail(request.error);
  });
  try {
    await new Promise((ok,fail)=>{
      const tx=db.transaction(store,'readwrite');
      tx.oncomplete=ok;tx.onabort=()=>fail(tx.error);
      tx.objectStore(store).put(value,key);
    });
  } finally {db.close();}
}

test('an interrupted archive write leaves no entry and preserves the earlier observation offline',async t=>{
  const {carrier,id,act}=await delivery(host());
  let ui=keyboard(carrier);
  t.after(()=>ui.close());
  await ui.start('custody');await ui.press('record-'+id);await ui.press('retain');
  await act(carrier,'pickup',2,'Package sealed');
  await ui.start('custody');await ui.press('record-'+id);
  const {IDBObjectStore}=await import('fake-indexeddb'),add=IDBObjectStore.prototype.add;
  t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const request=add.apply(this,args);
    request.addEventListener('success',()=>{if(this.name==='entries')this.transaction.abort();});
    return request;
  });
  const count=carrier.packets.length;
  await ui.press('retain');
  assert.match(ui.messages.at(-1),/interrupted/);
  ui.close();
  carrier.online=false;
  ui=keyboard(carrier,ui.browser);
  await ui.start('custody');await ui.press('archive');
  assert.equal(ui.page.items.length,1);
  await ui.press('snapshot-');
  assert.match(ui.page.description,/r2 · accepted/);
  assert.match(ui.page.description,/Carrier pickup absent/);
  assert.match(ui.page.description,/Recipient confirmation absent/);
  assert.doesNotMatch(ui.page.description,/Package sealed/);
  assert.equal(carrier.packets.length,count);
});

test('changing phone bytes after preview prevents a link and leaves custody untouched',async()=>{
  const {carrier,id}=await delivery(host());
  const {storeTraversal}=await import('../plate/traversal-catalog.js');
  const {hashReplay}=await import('../axiom-gauge/custody.mjs');
  const factory=globalThis.indexedDB ??= new IDBFactory();
  const source=new TextEncoder().encode(JSON.stringify({schema:'wf.phone.traversal.v1',segments:[
    {samples:[{t:0,x:0,z:0,mode:'walk'},{t:180,x:20,z:10,mode:'walk',uncertaintyMm:90}]}
  ]})).buffer;
  const route='phone:'+await hashReplay(source);
  await storeTraversal({kind:'phone',id:route,filename:'original.json',points:2,source});
  let ui=keyboard(carrier);
  await ui.start('custody');await ui.press('record-'+id);await ui.press('retain');
  const count=carrier.packets.length;
  await ui.press('routes');await ui.press('route-'+route);
  assert.match(ui.page.description,/0 ms → 180 ms/);
  const changed=new Uint8Array(source.slice(0));
  changed[0]^=1;
  await replaceOriginal(factory,'max-vector-traversal','sources',{id:route,source:changed.buffer});
  await ui.press('link');
  assert.match(ui.messages.at(-1),/SHA-256/);
  assert.equal(ui.page.id,'custody-route-preview');
  carrier.online=false;
  ui=keyboard(carrier,ui.browser);
  await ui.start('custody');await ui.press('archive');
  assert.equal(ui.page.items.length,1);
  await ui.press('snapshot-');
  assert.match(ui.page.description,/r2 · accepted/);
  assert.doesNotMatch(ui.page.description,/original.json/);
  assert.equal(carrier.packets.length,count);
  carrier.online=true;
  const {record}=await carrier.workRecord({op:'open',category:'custody',id});
  assert.equal(record.revision,2);
  assert.deepEqual(record.history.map(event=>event.op),['accept']);
});

test('a host change or a seat switch during lookup leaves the report editable without sending it',async()=>{
  const join=host(),observer=join('Observer');
  const id=await assignment(join('Sender'),observer);
  const ui=keyboard(observer);
  ui.browser.location={origin:'https://example.test',search:''};
  const choose=database=>ui.browser.localStorage.setItem('max.world.shared-host.v1',
    JSON.stringify({server:'https://example.test',database}));
  choose('first');
  observer.plateScope={};
  await ui.start();await ui.press('record-'+id);ui.press('complete');ui.type('note','Site closed');
  const count=observer.packets.length;
  choose('second');
  await ui.press('submit');
  assert.match(ui.page.description,/Restore the original host/);
  assert.equal(observer.packets.length,count);
  choose('first');
  const lookup=ui.press('submit');
  observer.plateScope={};
  await lookup;
  assert.deepEqual(observer.packets.slice(count).map(p=>p.op),['open']);
  ui.type('note','Site closed at dusk');
  assert.match(ui.page.description,/Site closed at dusk/);
  assert.doesNotMatch(ui.page.description,/Server confirmed/);
});

test('same-session pickup retry reuses the request and only the recipient confirms delivery',async t=>{
  const join=host(),sender=join('Sender'),carrier=join('Carrier'),recipient=join('Recipient');
  sender.plateScope={};carrier.plateScope={};recipient.plateScope={};
  const issue=keyboard(sender);
  t.after(issue.close);
  await issue.start('custody');issue.type('new','Bundle');await issue.enter('Depot');
  await issue.press(recipient.id);
  const id=sender.packets.find(p=>p.op==='create').id;
  issue.close();
  const carry=keyboard(carrier);
  t.after(carry.close);
  await carry.start('custody');await carry.press('record-'+id);await carry.press('accept');
  const send=carrier.workRecord.bind(carrier);
  carrier.workRecord=async packet=>{
    const result=await send(packet);
    if(packet.op==='pickup'){carrier.workRecord=send;throw Error('Reply lost');}
    return result;
  };
  await carry.type('pickup','Seal intact');
  assert.equal(carry.page.id,'custody-retry');
  await carry.press('retry');
  assert.match(carry.page.description,/Status · in transit/);
  assert.ok(!carry.page.items.some(item=>item.id==='receive'));
  const attempts=carrier.packets.filter(p=>p.op==='pickup');
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts[0],attempts[1]);
  carry.close();
  const receive=keyboard(recipient);
  t.after(receive.close);
  await receive.start('custody');await receive.press('record-'+id);
  await receive.type('receive','Received intact');
  await receive.press('retain');
  assert.match(receive.page.description,/r4 · delivered/);
  const {record}=await sender.workRecord({op:'open',category:'custody',id});
  assert.deepEqual(record.history.map(e=>[e.op,e.name]),[['accept','Carrier'],['pickup','Carrier'],['receive','Recipient']]);
});
