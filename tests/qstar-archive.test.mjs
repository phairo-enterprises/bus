import test from 'node:test';
import assert from 'node:assert/strict';
import {createQStarPeer} from '../plate/qstar-peer.js';
import {encodeQStarArchive,readQStarArchive} from '../plate/qstar-archive.js';
import {openQStarArchive} from '../plate/qstar-archive-commands.js';

const make=(extra={})=>createQStarPeer({venueId:crypto.randomUUID(),name:'River',...extra});
const file=data=>new Blob([JSON.stringify(data)]);

async function pair(){
  let time=10000;
  const venueId=crypto.randomUUID(),peers=[],pending=[];
  for(const name of ['River','Ari'])peers.push(await make({name,venueId,now:()=>time}));
  const [a,b]=peers.sort((a,b)=>a.id<b.id?-1:1);
  async function drain(){
    while(pending.length){
      const [to,from,packet]=pending.shift();
      await to.receive(from,packet);
    }
  }
  await a.connect(b.id,p=>pending.push([b,a.id,p]));
  await b.connect(a.id,p=>pending.push([a,b.id,p]));
  await drain();
  async function tick(){time++;await a.tick();await drain();await b.tick();await drain();}
  await tick();
  return {a,b,venueId,tick,drain,advance:ms=>{time+=ms;}};
}

test('a signed snapshot restores verified assignments, notes and cancellations without session authority',async()=>{
  const {a,b,venueId,tick,drain,advance}=await pair();
  const id=await a.create('Parcel'),skipped=await a.create('Envelope');
  await drain();await tick();
  await b.accept(id);await b.decline(skipped);await drain();
  await a.confirm(id);await a.cancel(skipped);await drain();await tick();
  await b.progress(id,'At counter');await b.complete(id,'Delivered');await drain();
  const open=await a.create('Fresh offer');
  await drain();await tick();
  const before=a.snapshot(),snapshot=encodeQStarArchive(a);
  const later=await a.create('Next pickup');
  const blob=await snapshot;
  advance(31000);
  assert.equal(a.state().tasks.find(t=>t.id===open).status,'open');
  const live=a.snapshot(),archive=await readQStarArchive(blob);
  assert.deepEqual(archive.events,before);
  assert.deepEqual(a.snapshot(),live);
  assert.equal(archive.venueId,venueId);
  assert.equal(archive.by,a.id);
  assert.deepEqual(Object.keys(archive).sort(),['at','by','events','format','seal','tasks','venueId']);
  const [first,second,third]=archive.tasks;
  assert.equal(first.id,id);assert.equal(first.status,'complete');assert.equal(first.ownerName,b.name);
  assert.deepEqual(first.history.map(e=>e.op),['create','offer','accept','assign','replica','progress','complete']);
  assert.equal(first.history.at(-1).note,'Delivered');
  assert.equal(second.status,'cancelled');
  assert.deepEqual(second.history.map(e=>e.op),['create','offer','decline','cancel']);
  assert.equal(third.status,'offered');assert.equal(third.id,open);
  assert(!archive.tasks.some(t=>t.id===later));
  assert.equal(archive.tasks.length,3);
  // A missing independent replica leaves even a signed progress note ineffective.
  const partial=await make({venueId,journal:before.filter(e=>e.body.op!=='replica')});
  const history=await readQStarArchive(await encodeQStarArchive(partial));
  assert.equal(history.tasks[0].status,'committing');
  assert.equal(history.tasks[0].ownerName,null);
  assert(history.events.some(e=>e.body.op==='complete'));
  await Promise.all([a.close(),b.close(),partial.close()]);
});

test('archive verification rejects changed bodies, venue, clock, signer, order, omitted events and connection material',async()=>{
  const peer=await make();
  await peer.create('Box');await peer.create('Pouch');
  const original=await peer.archive();
  const source=JSON.parse(await (await encodeQStarArchive(peer)).text());
  const changed=async(change,reason)=>{
    const copy=structuredClone(source);
    change(copy);
    await assert.rejects(readQStarArchive(file(copy)),reason);
  };
  await changed(s=>s.events[1].body.title='Edited',/event signature/);
  await changed(s=>s.venueId=crypto.randomUUID(),/snapshot signature/);
  await changed(s=>s.at++,/snapshot signature/);
  const other=await make();
  await changed(s=>s.by=other.id,/snapshot signature/);
  await changed(s=>s.events.reverse(),/snapshot signature/);
  await changed(s=>s.events.pop(),/snapshot signature/);
  await changed(s=>s.events.push(s.events[0]),/snapshot signature/);
  await changed(s=>s.seal=s.events[0].sig,/snapshot signature/);
  await changed(s=>s.identity={privateKey:'secret'},/Invalid/);
  await changed(s=>s.events[0].sdp='m=application',/non-public/);
  await changed(s=>s.events[0].body.invitation='secret',/non-public/);
  await changed(s=>s.events[0].body.title={secret:'link'},/non-public/);
  await changed(s=>s.events[0].body.op='__proto__',/non-public/);
  original.events[0].body.sdp='private';
  await assert.rejects(encodeQStarArchive({archive:()=>original}),/non-public/);
  await assert.rejects(readQStarArchive(new Blob([Uint8Array.of(255)])),/UTF-8/);
  await assert.rejects(readQStarArchive({size:32*1024*1024+1}),/32 MiB/);
  assert.equal(peer.snapshot().length,2);
  await peer.close();await other.close();
});

function keyboard(group){
  let page,picker,blob,download;
  const browser={
    URL:{createObjectURL(file){blob=file;return 'blob:fixture';},revokeObjectURL(){}},
    setTimeout(fn){fn();},
    document:{createElement(tag){return {click(){
      if(tag==='input')picker=this;
      if(tag==='a')download=this.download;
    }};}}
  };
  const ctx={show(next){page?.onClose?.();page=next;},currentVisit(){const current=page;return ()=>current===page;}};
  openQStarArchive(ctx,()=>{page=null;},group,browser);
  return {
    get page(){return page;},get blob(){return blob;},get download(){return download;},
    press:id=>page.items.find(item=>item.id===id).run(),
    back:()=>page.back(),
    select(file){picker.files=[file];return picker.onchange();}
  };
}

test('keyboard export excludes group secrets and a detached file opens as paginated, read-only history',async()=>{
  const peer=await make(),id=peer.state().venueId;
  for(let i=0;i<12;i++)await peer.create('Parcel '+i);
  const group={id,label:'Cafe',peer,lastCode:{code:'session secret'},links:{sdp:'private signal'}};
  const source=keyboard(group);
  await source.press('export');
  assert.equal(source.download,'MAX-QStar-'+id+'.qstar.json');
  assert.doesNotMatch(await source.blob.text(),/identity|privateKey|session secret|private signal|lastCode/);
  const detached=keyboard();
  assert.deepEqual(detached.page.items.map(item=>item.id),['open']);
  detached.press('open');await detached.select(source.blob);
  assert.match(detached.page.description,/12 verified events/);
  detached.press('next');
  assert.match(detached.page.description,/Page 2 of 2/);
  detached.press(detached.page.items[0].id);
  assert.match(detached.page.description,/Requester · River/);
  assert(detached.page.items.every(item=>item.id.startsWith('event-')));
  detached.press(detached.page.items[0].id);
  assert.deepEqual(detached.page.items,[]);
  assert.equal(JSON.parse(detached.page.content.textContent).body.title,'Parcel 9');
  detached.back();detached.back();
  assert.match(detached.page.description,/Page 2 of 2/);
  detached.press('previous');detached.press('journal');
  assert.equal(detached.page.title,'Signed events');
  detached.back();detached.back();
  const invalid=JSON.parse(await source.blob.text());invalid.events.at(-1).body.title='forged';
  detached.press('open');await detached.select(file(invalid));
  assert.equal(detached.page.id,'qstar-archive');
  assert.match(detached.page.description,/event signature/);
  assert.doesNotMatch(detached.page.description,/Parcel|forged/);
  await peer.close();
});

test('late picker, verification and download callbacks cannot replace a departed keyboard visit',async()=>{
  const peer=await make(),ui=keyboard({peer,label:'Cafe',id:peer.state().venueId});
  const empty=await encodeQStarArchive(peer);
  assert.deepEqual((await readQStarArchive(empty)).events,[]);
  const controller=new AbortController();
  const aborted=readQStarArchive(empty,controller.signal);
  controller.abort();
  await assert.rejects(aborted,{name:'AbortError'});
  ui.press('open');ui.back();await ui.select(empty);
  assert.equal(ui.page,null);
  const next=keyboard();
  next.press('open');const read=next.select(empty);
  next.back();next.back();await read;
  assert.equal(next.page,null);
  const send=keyboard({peer,label:'Cafe',id:peer.state().venueId});
  const pending=send.press('export');send.back();send.back();await pending;
  assert.equal(send.page,null);assert.equal(send.download,undefined);
  await peer.close();
});
