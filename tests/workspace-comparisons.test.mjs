import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBObjectStore} from 'fake-indexeddb';
import {comparisonStore,decodeComparison,encodeComparison} from '../plate/frame-comparison-record.js';
import {sequenceStore,decodeSequence} from '../plate/frame-comparison-sequence.js';
import {comparisonWorkspaceOwners} from '../plate/workspace-comparisons.js';
import {createWorkspace} from '../plate/development-workspace.js';

const pairName='Δ · between  two / views',sequenceName='Ticks 21, 7, 19 · 庭';
function sample(tick=21,index=null,id='sequence-A'){
  const camera={view:'follow',near:.05,far:1500,fov:55,aspect:2,projectionX:1.1,projectionY:1.2,offsetX:0,offsetY:0};
  for(const [i,name] of ['eye','right','up','forward'].entries()){
    for(const [j,axis] of [...'XYZ'].entries())camera[name+axis]=i?Number(i===j+1):tick+j;
  }
  const effective=index===null?{quality:'test'}:{sequenceId:id,sequenceIndex:index,
    sequenceTicks:'21,7,19',sceneSha256:'a'.repeat(64),poseSha256:'b'.repeat(64),replaySource:'native',
    replayMode:'detail',replayRoom:'rat',replayFormat:'wf-plate-scene-1',replayHz:120,replayLayout:'room at tick '+tick};
  return {width:2,height:1,metadata:{capturedAt:'2026-12-12T10:00:00.000Z',tick,mapId:'world-rat',
    environmentRevision:'old revision',titleBuild:'earlier title',plateBuild:'earlier plate',renderer:'fixture',
    camera,configured:{center:15},effective},
    fields:Uint8ClampedArray.of(tick,240,83,255,22,180,54,255),
    sphere:Uint8ClampedArray.of(tick+1,220,90,255,20,198,52,255),
    difference:Uint8ClampedArray.of(1,20,7,255,2,18,2,255)};
}
// A valid proof with whitespace in its manifest cannot be reproduced by
// re-encoding decoded pixels, even if every image and metadata field agrees.
async function original(pair=sample()){
  const encoded=await encodeComparison(pair),old=new DataView(await encoded.slice(0,4).arrayBuffer()).getUint32(0,true);
  const manifest=new TextEncoder().encode(' '+await encoded.slice(36,36+old).text()+'\n');
  const prefix=new DataView(new ArrayBuffer(4));prefix.setUint32(0,manifest.length,true);
  return new Blob([prefix,await crypto.subtle.digest('SHA-256',manifest),manifest,encoded.slice(36+old)],
    {type:'application/x-maxframe'});
}
async function sequence(id){
  return decodeSequence(await Promise.all([21,7,19].map((tick,index)=>original(sample(tick,index,id)))));
}
function device(indexedDB=new IDBFactory()){
  const browser={indexedDB};
  return {browser,pairs:comparisonStore(browser),sequences:sequenceStore(browser)};
}

function workspace(d,owners=comparisonWorkspaceOwners({browser:d.browser})){
  return createWorkspace({owners,factory:d.browser.indexedDB,storage:null});
}
const keys=async w=>(await w.list()).map(r=>r.key);
const getBytes=async blob=>Buffer.from(await blob.arrayBuffer());
const pairKind='comparison',seqKind='comparison-sequence';
async function selected(kinds=[pairKind,seqKind]){
  const d=device(),w=workspace(d);
  if(kinds.includes(pairKind))await d.pairs.save(pairName,await original());
  if(kinds.includes(seqKind))await d.sequences.save(sequenceName,(await sequence()).packages);
  return w.exportText(await keys(w));
}
function edited(text,change){
  const packet=JSON.parse(text);change(packet.rows);
  return JSON.stringify(packet);
}
async function clean(d){
  assert.deepEqual(await d.pairs.list(),[]);
  assert.deepEqual(await d.sequences.list(),[]);
  assert.equal(await workspace(d).pending(),null);
}
async function archive(d,kind,action){
  const request=d.browser.indexedDB.open(kind===pairKind?'max.frame-comparisons':'max.frame-comparison-sequences',1);
  const db=await new Promise((resolve,reject)=>{
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(['catalog','packages'],'readwrite');
      const result=action(tx.objectStore('catalog'),tx.objectStore('packages'));
      tx.oncomplete=()=>resolve(result?.result);tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close();}
}
function interrupt(t,done){
  const put=IDBObjectStore.prototype.put;
  let armed=true;
  t.mock.method(IDBObjectStore.prototype,'put',function(value,key){
    const request=put.call(this,value,key);
    if(armed && this.name==='restore' && key==='status' && value.done===done){
      armed=false;request.addEventListener('success',()=>this.transaction.abort());
    }
    return request;
  });
}

test('listing reads small catalog rows only, export reads only the exact selected pair and complete sequence',async t=>{
  const d=device(),w=workspace(d),blob=await original(),history=await sequence();
  const p=await d.pairs.save(pairName,blob),s=await d.sequences.save(sequenceName,history.packages);
  await d.pairs.save('Unselected pair',await original(sample(17)));
  await d.sequences.save('Unselected sequence',(await sequence('other')).packages);
  const reads=[];
  for(const method of ['get','getAll','openCursor']){
    const base=IDBObjectStore.prototype[method];
    t.mock.method(IDBObjectStore.prototype,method,function(...args){
      if(this.name==='packages')reads.push([this.transaction.db.name,method,args[0]]);
      return base.apply(this,args);
    });
  }
  const rows=await w.list();
  assert.equal(rows.length,4);
  assert.deepEqual(reads,[]);
  const selectedRows=rows.filter(r=>r.label.endsWith(pairName)||r.label.endsWith(sequenceName));
  assert.equal(selectedRows.length,2);
  const file=JSON.parse(await w.exportText(selectedRows.map(r=>r.key)));
  assert.deepEqual(reads,[['max.frame-comparisons','get',Number(p.id)],['max.frame-comparison-sequences','get',Number(s.id)]]);
  assert.equal(file.partial,true);
  assert.deepEqual(file.rows.map(r=>r.payload.name),[pairName,sequenceName]);
  const all=[blob,...history.packages],frames=file.rows.flatMap(r=>r.payload.frames);
  assert.equal(frames.length,all.length);
  for(const [i,frame] of frames.entries()){
    assert.equal(frame.type,all[i].type);
    assert.deepEqual(Buffer.from(frame.data,'base64'),await getBytes(all[i]));
  }
  assert.ok(!JSON.stringify(file).includes('Unselected'));
});

test('normal pair and sequence readers reopen original proof bytes, title and metadata, then exact restore skips both',async()=>{
  const text=await selected(),d=device(),w=workspace(d);
  const outside=await d.pairs.save('Earlier revision',await original(sample(11)));
  const review=await w.preview(text);
  assert.deepEqual(review.rows.map(r=>r.status),['add','add']);
  assert.deepEqual(await d.pairs.list(),[outside]);
  assert.deepEqual(await d.sequences.list(),[]);
  const result=await w.restore(review);
  assert.equal(result.partial,true);assert.equal(result.done,2);assert.equal(result.skipped,0);
  const fresh=device(d.browser.indexedDB),again=workspace(fresh);
  const [p,prior]=await fresh.pairs.list(),[s]=await fresh.sequences.list();
  assert.equal(p.name,pairName);assert.equal(s.name,sequenceName);
  assert.deepEqual(prior,outside);assert.deepEqual(await fresh.pairs.open(prior.id),sample(11));
  assert.deepEqual(await fresh.pairs.open(p.id),sample());
  const kept=await archive(fresh,pairKind,(_,packages)=>packages.get(Number(p.id)));
  assert.deepEqual(await getBytes(kept),await getBytes(await original()));
  const saved=await fresh.sequences.open(s.id),expected=await sequence();
  assert.deepEqual(saved.ticks,[21,7,19]);assert.equal(saved.sha256,expected.sha256);
  for(const [i,source] of expected.packages.entries()){
    assert.deepEqual(await getBytes(saved.packages[i]),await getBytes(source));
    assert.deepEqual(await saved.open(i),await expected.open(i));
  }
  const second=await again.preview(text);
  assert.deepEqual(second.rows.map(r=>r.status),['same','same']);
  assert.equal((await again.restore(second)).skipped,2);
  assert.equal(await again.exportText(second.rows.map(r=>r.key)),text);
  assert.equal((await fresh.pairs.list()).length,2);assert.equal((await fresh.sequences.list()).length,1);
  assert.equal(await again.pending(),null);
});

test('legacy numeric keys need no migration and cannot displace an occupied local row',async()=>{
  const d=device(),p=await d.pairs.save('Historical',await original()),w=workspace(d);
  const row={...p,id:Number(p.id)};
  await archive(d,pairKind,catalog=>catalog.put(row));
  const [entry]=await w.list();
  assert.equal(entry.id,'local-'+p.id);
  const text=await w.exportText([entry.key]),target=device(),ws=workspace(target);
  const untouched=await target.pairs.save('Other device',await original(sample(8)));
  assert.equal(untouched.id,p.id);
  await ws.restore(await ws.preview(text));
  assert.equal(await workspace(target).exportText([entry.key]),text);
  assert.deepEqual(await target.pairs.open(untouched.id),sample(8));
  assert.deepEqual(await archive(d,pairKind,catalog=>catalog.get(Number(p.id))),row);
});

test('conflict choices precede every write, keep preserves a same-ID older sequence and still adds the selected pair',async()=>{
  const text=await selected(),d=device(),w=workspace(d);
  const prior=edited(text,rows=>{rows.shift();rows[0].payload.name='Prior sequence';});
  await w.restore(await w.preview(prior));
  const review=await w.preview(text),[add,conflict]=review.rows;
  assert.equal(add.status,'add');assert.equal(conflict.status,'conflict');
  assert.deepEqual(conflict.choices,['keep','copy']);
  for(const choice of [undefined,'replace']){
    await assert.rejects(w.restore(review,{[conflict.key]:choice}),/conflict resolution/);
    assert.equal(await w.pending(),null);assert.deepEqual(await d.pairs.list(),[]);
  }
  const outcome=await w.restore(review,{[conflict.key]:'keep'});
  assert.equal(outcome.done,1);assert.equal(outcome.skipped,1);
  const [s]=await d.sequences.list();
  assert.equal(s.name,'Prior sequence');assert.equal((await d.sequences.list()).length,1);
  assert.deepEqual((await d.sequences.open(s.id)).ticks,[21,7,19]);
  assert.equal((await d.pairs.list())[0].name,pairName);
});

test('conflict copy keeps same-title history and resumes the exact committed target after an interrupted checkpoint',async t=>{
  const text=await selected([pairKind]),d=device(),w=workspace(d),bytes=await getBytes(await original(sample(8)));
  const prior=edited(text,rows=>rows[0].payload.frames[0].data=bytes.toString('base64'));
  await w.restore(await w.preview(prior));
  const review=await w.preview(text),[row]=review.rows;
  assert.equal(row.status,'conflict');
  interrupt(t,1);
  await assert.rejects(w.restore(review,{[row.key]:'copy'}),/abort|interrupt/i);
  const committed=await d.pairs.list();
  assert.equal(committed.length,2);assert.ok(committed.every(r=>r.name===pairName));
  assert.equal((await w.pending()).done,0);
  const fresh=workspace(device(d.browser.indexedDB));
  await fresh.resume();
  assert.equal(await fresh.pending(),null);
  assert.deepEqual(await d.pairs.list(),committed);
  assert.deepEqual(await d.pairs.open(committed[0].id),sample());
  assert.deepEqual(await d.pairs.open(committed[1].id),sample(8));
  assert.equal(await fresh.exportText([row.key]),prior);
  assert.equal(new Set(await keys(fresh)).size,2);
});

for(const done of [1,2]){
  test('checkpoint interruption after '+(done===1?'pair':'sequence')+' commit reconciles by identity on fresh open',async t=>{
    const text=await selected(),d=device(),w=workspace(d);
    const add=IDBObjectStore.prototype.add,writes=[];
    t.mock.method(IDBObjectStore.prototype,'add',function(...args){
      if(this.name==='packages')writes.push(this.transaction.db.name);
      return add.apply(this,args);
    });
    const review=await w.preview(text);
    interrupt(t,done);
    await assert.rejects(w.restore(review),/abort|interrupt/i);
    const pending=await w.pending();
    assert.equal(pending.done,done-1);assert.equal(pending.total,2);assert.equal(pending.partial,true);
    assert.equal(writes.length,done);
    assert.equal((await d.pairs.list()).length,1);
    assert.equal((await d.sequences.list()).length,done-1);
    const fresh=workspace(device(d.browser.indexedDB));
    assert.equal((await fresh.resume()).done,2);
    assert.deepEqual(writes,['max.frame-comparisons','max.frame-comparison-sequences']);
    assert.equal(await fresh.pending(),null);
    assert.equal(await fresh.exportText(await keys(fresh)),text);
    assert.deepEqual(await d.pairs.open((await d.pairs.list())[0].id),sample());
    assert.deepEqual((await d.sequences.open((await d.sequences.list())[0].id)).ticks,[21,7,19]);
  });
}

function abortPackage(t,database){
  const add=IDBObjectStore.prototype.add;
  let armed=true;
  t.mock.method(IDBObjectStore.prototype,'add',function(...args){
    const request=add.apply(this,args);
    if(armed && this.name==='packages' && this.transaction.db.name===database){
      armed=false;request.addEventListener('success',()=>this.transaction.abort());
    }
    return request;
  });
}
test('sequence package abort rolls back the entire sequence with its index and leaves the prior pair available',async t=>{
  const text=await selected(),d=device(),w=workspace(d);
  abortPackage(t,'max.frame-comparison-sequences');
  await assert.rejects(w.restore(await w.preview(text)),/abort|interrupt/i);
  assert.equal((await w.pending()).done,1);
  assert.deepEqual(await d.pairs.open((await d.pairs.list())[0].id),sample());
  assert.deepEqual(await d.sequences.list(),[]);
  assert.equal(await archive(d,seqKind,(_,packages)=>packages.count()),0);
  const fresh=workspace(d);
  await fresh.resume();
  assert.equal(await fresh.exportText(await keys(fresh)),text);
});

test('competing add after preview requires a fresh review and cannot overwrite the other retained title',async()=>{
  const text=await selected([pairKind]),d=device(),w=workspace(d),review=await w.preview(text);
  const concurrent=workspace(device(d.browser.indexedDB));
  const other=edited(text,rows=>rows[0].payload.name='Another tab');
  await concurrent.restore(await concurrent.preview(other));
  await assert.rejects(w.restore(review),/changed/);
  assert.equal(await w.pending(),null);
  assert.equal((await d.pairs.list())[0].name,'Another tab');
  assert.equal((await w.preview(text)).rows[0].status,'conflict');
});

test('competing add between the final read and archive write cannot overwrite or duplicate an identity',async()=>{
  const text=await selected([pairKind]),d=device();
  const [owner]=comparisonWorkspaceOwners({browser:d.browser});
  const [competitor]=comparisonWorkspaceOwners({factory:d.browser.indexedDB});
  const w=workspace(d,[{...owner,async put(id,payload,expected,source){
    await competitor.put(id,{...payload,name:'Won the race'},null,source);
    return owner.put(id,payload,expected,source);
  }}]);
  await assert.rejects(w.restore(await w.preview(text)),/changed/);
  const retained=await d.pairs.list();
  assert.equal(retained.length,1);assert.equal(retained[0].name,'Won the race');
  assert.equal((await w.pending()).done,0);
  await assert.rejects(workspace(d).resume(),/changed/);
  await w.discard();
  assert.equal(await w.pending(),null);assert.deepEqual(await d.pairs.list(),retained);
});

test('competing sequence edit blocks the earlier uncommitted pair during recovery preflight',async t=>{
  const text=await selected(),d=device(),w=workspace(d);
  abortPackage(t,'max.frame-comparisons');
  await assert.rejects(w.restore(await w.preview(text)),/abort|interrupt/i);
  assert.equal((await w.pending()).done,0);
  const [,other]=comparisonWorkspaceOwners({browser:d.browser});
  const [,seq]=JSON.parse(text).rows;
  await other.put(seq.id,{...seq.payload,name:'Changed in another tab'},null,seq.id);
  await assert.rejects(workspace(d).resume(),/changed/);
  assert.equal((await w.pending()).done,0);
  assert.deepEqual(await d.pairs.list(),[]);
  assert.equal((await d.sequences.list())[0].name,'Changed in another tab');
});

test('validation rejects partial, mixed, reordered and corrupted sequences before another selection writes',async()=>{
  const text=await selected(),other=await sequence('different');
  const mixed=(await getBytes(other.packages[1])).toString('base64');
  const d=device(),w=workspace(d);
  for(const damage of [
    frames=>frames.pop(),frames=>frames.reverse(),frames=>frames.push(frames[0]),
    frames=>frames[1].data=mixed,frames=>frames[2].data=frames[2].data.slice(4),
    frames=>frames[1].data=frames[1].data.slice(0,64)+'!'+frames[1].data.slice(65),
    frames=>frames[0].data=' '+frames[0].data.slice(1),
    frames=>frames[0].data=frames[0].data.slice(0,-2)
  ]){
    await assert.rejects(w.preview(edited(text,rows=>damage(rows[1].payload.frames))));
    await clean(d);
  }
});

test('validation rejects a changed image with a valid checksum when the difference pixels disagree',async()=>{
  const text=await selected([pairKind]),d=device(),blob=await original(),bytes=await getBytes(blob);
  const end=36+bytes.readUInt32LE(),manifest=JSON.parse(bytes.subarray(36,end)),pixels=bytes.subarray(end);
  pixels[16]^=1;
  manifest.hashes[2]=Buffer.from(await crypto.subtle.digest('SHA-256',pixels.subarray(16))).toString('hex');
  const header=Buffer.from(JSON.stringify(manifest)),size=Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  const forged=Buffer.concat([size,Buffer.from(await crypto.subtle.digest('SHA-256',header)),header,pixels]);
  const file=edited(text,rows=>rows[0].payload.frames[0].data=forged.toString('base64'));
  await assert.rejects(workspace(d).preview(file),/Difference pixels/);
  await clean(d);
});

test('validation rejects unknown fields, invalid titles, malformed identities and cross-kind substitution',async()=>{
  const text=await selected(),d=device(),w=workspace(d);
  for(const damage of [
    r=>r[0].payload.name=' '+pairName,r=>r[0].payload.name='x'.repeat(101),r=>r[0].payload.name='bad\nname',
    r=>r[1].payload.frames[0].sidecar=true,r=>r[0].payload.extra={},r=>r[0].payload.frames[0].type='Bad\ntype',
    r=>r[1].id='local-0',r=>r[0].id='local-9999999999999999',r=>r[1].id='../bad',
    r=>r[0].payload.frames=r[1].payload.frames,r=>r[1].payload.frames=r[0].payload.frames,
    r=>r[0].payload.frames=[]
  ])await assert.rejects(w.preview(edited(text,damage)));
  await clean(d);
});

test('damaged local index or missing selected member cannot export, while another valid row remains usable',async()=>{
  const d=device(),w=workspace(d),p=await d.pairs.save(pairName,await original());
  const s=await d.sequences.save(sequenceName,(await sequence()).packages);
  const [pair,seq]=await w.list();
  await archive(d,seqKind,(_,packages)=>packages.delete(Number(s.id)));
  await assert.rejects(w.exportText([seq.key]),/complete|missing/i);
  assert.equal(JSON.parse(await w.exportText([pair.key])).rows[0].payload.name,pairName);
  const old=await archive(d,pairKind,catalog=>catalog.get(Number(p.id)));
  await archive(d,pairKind,catalog=>catalog.put({...old,width:3}));
  await assert.rejects(w.exportText([pair.key]),/catalog/i);
  assert.deepEqual(await d.pairs.open(p.id),sample());
  assert.equal(await w.pending(),null);
});

test('size guard checks combined base64 expansion before reading even the first selected sequence frame',async t=>{
  const d=device(),w=workspace(d);
  await d.sequences.save(sequenceName,(await sequence()).packages);
  const [key]=await keys(w),size=Object.getOwnPropertyDescriptor(Blob.prototype,'size').get;
  let reads=0;
  t.mock.getter(Blob.prototype,'size',function(){
    return this.type==='application/x-maxframe'?24000001:size.call(this);
  });
  const read=Blob.prototype.arrayBuffer;
  t.mock.method(Blob.prototype,'arrayBuffer',function(){reads++;return read.call(this);});
  await assert.rejects(w.exportText([key]),/96 MB/);
  assert.equal(reads,0);
});

test('size guard counts the title and proof envelope when base64 alone fills the 96 MB maximum',async t=>{
  const d=device(),w=workspace(d),value=await original();
  await d.pairs.save(pairName,new Blob([value]));
  const [key]=await keys(w);
  t.mock.getter(Blob.prototype,'size',()=>72000000);
  let reads=0;
  t.mock.method(Blob.prototype,'arrayBuffer',async()=>{reads++;throw Error('Buffer read before size check.');});
  await assert.rejects(w.exportText([key]),/96 MB/);
  assert.equal(reads,0);
});

test('export validates the selected immutable pair once, and separately validates changed input',async t=>{
  const d=device(),w=workspace(d);
  await d.pairs.save(pairName,await original());
  const digest=crypto.subtle.digest;
  let checks=0;
  t.mock.method(crypto.subtle,'digest',function(...args){checks++;return digest.apply(this,args);});
  const text=await w.exportText(await keys(w));
  assert.equal(checks,4,'Expected one header and three plane checks.');
  const invalid=edited(text,rows=>{
    const frame=rows[0].payload.frames[0],bytes=Buffer.from(frame.data,'base64');
    bytes[bytes.length-2]^=1;
    frame.data=bytes.toString('base64');
  });
  await assert.rejects(w.preview(invalid),/checksum/);
});

test('archive extension rejects an invalid identity and unverified raw sequence before storage',async()=>{
  const d=device(),history=await sequence();
  await assert.rejects(d.sequences.addRetained(crypto.randomUUID(),sequenceName,[...history.packages]),/verified sequence/);
  await assert.rejects(d.pairs.addRetained('invalid',pairName,await original()),/identity/i);
  await clean(d);
});

test('portable base64 path preserves a proof across multiple chunks without typed-array base64 helpers',async t=>{
  const pair=sample();
  pair.width=1030;
  for(const key of ['fields','sphere','difference']){
    const pixels=new Uint8ClampedArray(pair.width*4);
    for(let i=0;i<pixels.length;i+=8)pixels.set(pair[key],i);
    pair[key]=pixels;
  }
  const source=device(),dest=device(),blob=await original(pair);
  await source.pairs.save(pairName,blob);
  assert.ok(blob.size>12288);
  for(const [target,key] of [[Uint8Array,'fromBase64'],[Uint8Array.prototype,'toBase64']]){
    if(!Object.hasOwn(target,key))continue;
    const descriptor=Object.getOwnPropertyDescriptor(target,key);
    Object.defineProperty(target,key,{...descriptor,value:undefined});
    t.after(()=>Object.defineProperty(target,key,descriptor));
  }
  const from=workspace(source),to=workspace(dest),text=await from.exportText(await keys(from));
  await to.restore(await to.preview(text));
  const kept=await archive(dest,pairKind,(_,packages)=>packages.get(1));
  assert.deepEqual(await getBytes(kept),await getBytes(blob));
  assert.deepEqual(await dest.pairs.open('1'),pair);
});

test('an aborted recovery-plan transaction cannot leave an owner write or a partial journal',async t=>{
  const text=await selected(),d=device(),w=workspace(d);
  const review=await w.preview(text);
  interrupt(t,0);
  await assert.rejects(w.restore(review),/interrupt|abort/i);
  await clean(d);
  assert.equal((await w.restore(review)).done,2);
  assert.equal(await w.pending(),null);
});

test('two concurrent add transactions for one reviewed ID produce exactly one immutable comparison',async()=>{
  const text=await selected([pairKind]),d=device(),[row]=JSON.parse(text).rows;
  const add=name=>comparisonWorkspaceOwners({browser:d.browser})[0].put(row.id,{...row.payload,name},null,row.id);
  const names=['Tab A','Tab B'];
  const outcomes=await Promise.allSettled(names.map(add));
  const good=outcomes.findIndex(r=>r.status==='fulfilled'),bad=outcomes.find(r=>r.status==='rejected');
  assert.ok(good>=0&&bad);assert.match(bad.reason.message,/changed/);
  const records=await d.pairs.list();
  assert.equal(records.length,1);assert.equal(records[0].name,names[good]);
  assert.equal(await archive(d,pairKind,(_,packages)=>packages.count()),1);
  assert.deepEqual(await d.pairs.open(records[0].id),sample());
});

test('a stale sequence catalog cannot silently substitute different retained ticks',async()=>{
  const d=device(),w=workspace(d),stored=await d.sequences.save(sequenceName,(await sequence()).packages);
  const [key]=await keys(w);
  const index=await archive(d,seqKind,catalog=>catalog.get(Number(stored.id)));
  await archive(d,seqKind,catalog=>catalog.put({...index,ticks:[7,19,21]}));
  await assert.rejects(w.exportText([key]),/catalog/);
  assert.deepEqual((await d.sequences.open(stored.id)).ticks,[21,7,19]);
});

test('a removed selection does not fall through to a later record with the same title and capture metadata',async()=>{
  const d=device(),w=workspace(d),p=await d.pairs.save(pairName,await original());
  const [key]=await keys(w);
  await d.pairs.remove(p.id);
  const replacement=await d.pairs.save(pairName,await original(sample(19)));
  await assert.rejects(w.exportText([key]),/selection changed|no longer available/i);
  assert.deepEqual(await d.pairs.open(replacement.id),sample(19));
});

test('owner registration does not touch comparison storage until listing or selection',async()=>{
  const factory=new IDBFactory();
  let accesses=0;
  const browser={get indexedDB(){accesses++;return factory;}};
  const owners=comparisonWorkspaceOwners({browser});
  assert.equal(accesses,0);
  assert.deepEqual(await workspace(device(factory),owners).list(),[]);
  assert.ok(accesses>0);
});

test('unavailable comparison storage preserves unrelated selections and refuses a comparison restore',async()=>{
  const d=device(),owners=comparisonWorkspaceOwners({factory:null});
  const other={kind:'notes',list:()=>[{id:'1',label:'Selected note'}],read:()=>({text:'unchanged'}),validate(){}};
  const w=workspace(d,[...owners,other]);
  const text=await w.exportText(['notes/1']);
  assert.deepEqual(JSON.parse(text).rows.map(row=>row.kind),['notes']);
  await assert.rejects(w.preview(await selected([pairKind])),/storage is unavailable/);
  await clean(d);
});
test('listing and previewing a partial selection leave an empty comparison device uninitialized',async()=>{
  const text=await selected(),target=device(),app=workspace(target);
  assert.deepEqual(await app.list(),[]);
  assert.deepEqual(await target.browser.indexedDB.databases(),[]);
  const review=await app.preview(text);
  assert.deepEqual(review.rows.map(row=>row.status),['add','add']);
  assert.deepEqual(await target.browser.indexedDB.databases(),[]);
});
