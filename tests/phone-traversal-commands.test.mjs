import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolveObjectURL} from 'node:buffer';
import {getEventListeners} from 'node:events';
import 'fake-indexeddb/auto';
import {IDBObjectStore} from 'fake-indexeddb';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {workRecordApps} from '../plate/work-record-commands.js';
import {appendTrailChunk} from '../plate/comma-trail-store.js';
import {maxPhoneFileBytes,readPhoneTraversal} from '../plate/phone-traversal.js';
import {library} from '../plate/pass-app-library.js';
import {decodePhoneSource} from '../plate/phone-traversal-commands.js';

// Synthetic Android export. BOM, CRLF and trailing whitespace distinguish
// the supplied bytes from a UTF-8 re-encoding or a JSON serialization.
const point=(t,x,z,mode,uncertaintyMm)=>({t,x,z,mode,uncertaintyMm});
const android={schema:'wf.phone.traversal.v1',segments:[
  {samples:[point(100,0,0,'still'),point(1100,900,0,'walk',1750),
    point(2100,11000,3200,'vehicle'),point(3100,11900,3200,'walk')]},
  {samples:[point(4200,15000,3200,'walk'),point(5200,17200,3200,'run')]}
],handoff:{trip:'c'.repeat(32),segment:44,sampleMs:1234,phoneT:1100}};
const bytes=Buffer.from('\uFEFF'+JSON.stringify(android,null,2).replaceAll('\n','\r\n')+'\r\n');
const file=new File([bytes],'MAX-PA-04-simulated-Android.json',{type:'application/json'});
const key='phone:'+createHash('sha256').update(bytes).digest('hex');

function keyboard(t){
  let page,field,picker,download,now=0,serial=0,holds=0,marker,search=false;
  const frames=new Map(),errors=[],win=new EventTarget(),doc=new EventTarget();
  Object.assign(win,{performance:{now:()=>now},setTimeout:fn=>fn(),
    requestAnimationFrame(fn){frames.set(++serial,fn);return serial;},
    cancelAnimationFrame(id){frames.delete(id);}});
  Object.assign(doc,{defaultView:win,createElement(tag){
    return Object.assign(new EventTarget(),{style:{},children:[],setAttribute(){},remove(){},select(){},
      append(...nodes){this.children.push(...nodes);},
      click(){
        if(tag==='input')picker=this;
        if(tag==='a')download={name:this.download,blob:resolveObjectURL(this.href)};
      },
      getContext:()=>({fillRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},fill(){},
        drawImage(){marker=null;},arc(x,y){marker=[x,y];}})
    });
  }});
  globalThis.document=doc;
  const deck={
    get pageId(){return field || search?null:page?.id;},get editingField(){return field;},
    openPage(next){page?.onClose();field=null;page=next;},
    openApps(){deck.openPage(null);},
    openField(input){field=input;}
  };
  const toast=message=>errors.push(message);
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,toast);
  t.after(()=>{deck.openApps();delete globalThis.document;});
  function press(id){
    const item=page.items.find(action=>action.id===id);
    assert.ok(item,'Missing '+id+' on '+page.id);
    return item.run();
  }
  return {
    async open(){
      const ctx={...feature.begin('Vector Traversal'),toast,
        parkSavedScenePlayback(){holds++;return ()=>holds--;}};
      await workRecordApps(ctx).find(app=>app.id==='vector-traversal').run();
    },
    press,errors,frames,close:deck.openApps,doc,
    search(active){search=active;},
    get page(){return page;},get marker(){return marker;},get download(){return download;},
    pick(value){
      press('import-phone');picker.files=[value];
      return picker.onchange();
    },
    read(){return page.content.children.map(node=>node.textContent).join('\n');},
    enter(value){field.value=value;field.dispatchEvent(Object.assign(new Event('keydown'),{key:'Enter'}));},
    advance(ms){
      now+=ms;
      for(const [id,fn] of [...frames]){frames.delete(id);fn(now);}
    },
    released(){
      assert.equal(holds,0);assert.equal(frames.size,0);
      assert.equal(getEventListeners(doc,'visibilitychange').length,0);
      assert.equal(getEventListeners(win,'pagehide').length,0);
    }
  };
}

function longRun(prefix){
  const samples=Array.from({length:1190},(_,i)=>point(300+i*83,i*105+prefix,(i%19)*14,'walk',i%13));
  // The first seam needs the accumulated integer displacement. The second
  // seam resets the origin across a car handoff, then a sub-tick interval.
  samples[1024].mode='vehicle';
  samples[1025].mode='still';
  samples[1026].t=samples[1025].t+1;
  samples[1042].x+=50000;
  const data={schema:android.schema,segments:[{samples},{samples:[point(0,0,0,'still')]},
    {samples:[point(2,-7,0,'walk'),point(500,-611,2,'run')]}],
    handoff:{...android.handoff,phoneT:samples[1024].t}};
  const raw=Buffer.from('\uFEFF'+JSON.stringify(data)+'\r\n');
  return {data,raw,id:'phone:'+createHash('sha256').update(raw).digest('hex'),
    file:new File([raw],'long-walk.json')};
}

test('an interrupted web conversion retains and resumes the bytes hashed before input reuse',async t=>{
  const run=longRun(4),input=await run.file.arrayBuffer(),view=Buffer.from(input);
  const mark=view.indexOf('"uncertaintyMm":10'),position=view.indexOf('"x":1054,');
  assert.ok(mark>=0&&position>=0);
  let current=true,retained;
  const writes=[],put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(row,...keys){
    const request=put.call(this,row,...keys);
    if(this.name==='checkpoints'){
      writes.push(keys[0][2]);
      if(writes.length===1)this.transaction.addEventListener('complete',()=>{current=false;});
    }
    return request;
  });
  const pending=decodePhoneSource(input,run.id,{current:()=>current,
    retain(id,count,bytes){retained=bytes;}});
  // Web Crypto has read the bytes, but the digest has not yet resolved.
  view[mark+'"uncertaintyMm":'.length]=57;
  view[position+'"x":'.length]=57;
  await assert.rejects(pending,error=>error.name==='AbortError');
  assert.deepEqual(writes,[0]);
  current=true;
  const clean=await decodePhoneSource(await run.file.arrayBuffer(),run.id,{current:()=>current});
  assert.deepEqual(writes,[0,1,2]);
  assert.equal(clean.observations[0].samples[10].uncertaintyMm,10);
  assert.equal(clean.fit.segments[0].legs[9].uncertaintyMm,10);
  assert.deepEqual(clean.fit,readPhoneTraversal(run.data));
  assert.deepEqual(Buffer.from(retained),run.raw);
});

test('closing the keyboard after a single committed fit unit leaves the original route reopenable at the next leg',async t=>{
  const first=keyboard(t),source=longRun(1);
  const writes=[],put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(row,...keys){
    const request=put.call(this,row,...keys);
    if(this.name==='checkpoints'){
      writes.push(keys[0][2]);
      if(writes.length===1)this.transaction.addEventListener('complete',()=>first.close());
    }
    return request;
  });
  await first.open();await first.pick(source.file);
  first.released();assert.deepEqual(first.errors,[]);
  assert.deepEqual(writes,[0]);
  const next=keyboard(t);await next.open();
  assert.ok(next.page.items.some(item=>item.id===source.id));
  await next.press(source.id);
  assert.deepEqual(writes,[0,1,2]);
  assert.match(next.read(),/Skipped intervals/);
  next.press('export');
  assert.deepEqual(Buffer.from(await next.download.blob.arrayBuffer()),source.raw);
  next.close();next.released();
  const expected=readPhoneTraversal(source.data);
  // A complete hit should not call the native fitter even for a long segment.
  const calls=t.mock.method(Math,'hypot');
  const reopened=await decodePhoneSource(await source.file.arrayBuffer(),source.id,{current:()=>true});
  assert.equal(calls.mock.callCount(),0);
  assert.deepEqual(reopened.fit,expected);
  assert.deepEqual(writes,[0,1,2]);
});

test('corrupt units and mismatched dependencies refit only invalid work and leave evidence intact',async t=>{
  const source=longRun(2),bytes=await source.file.arrayBuffer();
  const reopen=()=>decodePhoneSource(bytes,source.id,{current:()=>true});
  const expected=readPhoneTraversal(source.data);
  assert.deepEqual((await reopen()).fit,expected);
  const key=i=>['phone-fit',source.id,i];
  const original=await library('checkpoints',key(1));
  await library('checkpoints',key(1),row=>{
    row.results[0].legs[0].dxMm+=400;
    return row;
  });
  const writes=[],put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(row,...keys){
    if(this.name==='checkpoints')writes.push(keys[0][2]);
    return put.call(this,row,...keys);
  });
  assert.deepEqual((await reopen()).fit,expected);
  assert.deepEqual(writes.splice(0),[1]);
  assert.deepEqual(await library('checkpoints',key(1)),original);
  await library('checkpoints',key(2),row=>{
    const last=row.results.at(-1).legs[0];
    assert.equal(last.uncertaintyMm,null);
    last.uncertaintyMm=Infinity;
    return row;
  });
  writes.length=0;
  assert.deepEqual((await reopen()).fit,expected);
  assert.deepEqual(writes.splice(0),[2]);
  await library('checkpoints',key(0),row=>({...row,identity:'superseded movement or environment revision'}));
  writes.length=0;
  assert.deepEqual((await reopen()).fit,expected);
  assert.deepEqual(writes.splice(0),[0]);
  const changed=new File([source.raw,' '],'alternate.json');
  const alternate=await decodePhoneSource(await changed.arrayBuffer(),undefined,{current:()=>true});
  assert.notEqual(alternate.id,source.id);
  assert.deepEqual(writes.splice(0),[0,1,2]);
  assert.deepEqual(alternate.fit,expected);
  const other=await library('checkpoints',['phone-fit',alternate.id,1]);
  await library('checkpoints',key(1),()=>other);
  writes.length=0;
  assert.deepEqual((await reopen()).fit,expected);
  assert.deepEqual(writes,[1]);
  assert.deepEqual(Buffer.from(bytes),source.raw);
});

test('a failed checkpoint write or unavailable checkpoint store cannot invalidate an Android original',async t=>{
  const source=longRun(3),f=keyboard(t);
  const put=IDBObjectStore.prototype.put;
  const quota=t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    const request=put.apply(this,args);
    if(this.name==='checkpoints')request.addEventListener('success',()=>this.transaction.abort());
    return request;
  });
  await f.open();await f.pick(source.file);
  assert.equal(f.page.id,'phone-traversal');
  await f.press('exit');quota.mock.restore();
  assert.equal(await library('checkpoints',['phone-fit',source.id,0]),undefined);
  const get=IDBObjectStore.prototype.get;
  t.mock.method(IDBObjectStore.prototype,'get',function(...args){
    if(this.name==='checkpoints')throw Error('Unavailable device cache');
    return get.apply(this,args);
  });
  await f.press(source.id);
  assert.equal(f.page.id,'phone-traversal');
  f.press('export');
  assert.deepEqual(Buffer.from(await f.download.blob.arrayBuffer()),source.raw);
  f.close();f.released();assert.deepEqual(f.errors,[]);
  const record=await decodePhoneSource(await source.file.arrayBuffer(),source.id,{current:()=>true});
  assert.deepEqual(record.fit,readPhoneTraversal(source.data));
});

test('Android original survives a new keyboard, duplicate import and detached playback with a missing drive',async t=>{
  const first=keyboard(t);
  await first.open();
  await first.pick(file);
  assert.equal(first.page.id,'phone-traversal');
  await first.press('exit');
  await first.pick(new File([bytes],'duplicate.json'));
  first.close();first.released();

  const f=keyboard(t);
  await f.open();
  const copies=f.page.items.filter(item=>item.id===key);
  assert.equal(copies.length,1);
  assert.match(copies[0].label,/simulated-Android/);
  await f.press(key);
  await f.press('check-drive');
  assert.match(f.read(),/Drive unavailable/);
  assert.match(f.read(),/Coordinate alignment unknown/);
  assert.match(f.read(),/Historical input fit · isolated level ground/);
  f.press('play');f.advance(550);
  assert.match(f.read(),/Playing · Segment 1\/2 · 650 ms/);
  assert.ok(f.marker);
  f.press('pause');assert.equal(f.frames.size,0);
  f.press('seek');f.enter('99');
  assert.match(f.errors.pop(),/100 to 3100/);
  f.enter('1100');
  assert.match(f.read(),/1100 ms · walk.*uncertainty 1\.75 m.*endpoint error/);
  f.press('next-point');
  assert.match(f.read(),/2100 ms · vehicle.*Gap/);assert.equal(f.marker,null);
  f.press('prev-point');assert.match(f.read(),/1100 ms · walk/);
  f.press('segment');f.enter('2');
  assert.match(f.read(),/Segment 2\/2 · 4200 ms/);
  f.press('handoff');assert.match(f.read(),/Segment 1\/2 · 1100 ms/);
  f.press('source');
  assert.match(f.page.description,new RegExp(key.slice(6)));
  assert.equal(f.page.content.textContent,bytes.toString().slice(1));
  f.page.back();
  assert.match(f.read(),/1100 ms · walk/);
  f.press('export');
  assert.equal(f.download.name,file.name);
  assert.deepEqual(Buffer.from(await f.download.blob.arrayBuffer()),bytes);

  const sample={tMs:1234,xMm:120,yMm:-300,zMm:5,yawMrad:0};
  await appendTrailChunk({schema:'wf.comma.trail.v1',trip:android.handoff.trip,segment:44,start:0,samples:[sample]});
  await f.press('check-drive');
  assert.match(f.read(),/Drive reference matched.*forward 0\.12 m.*right -0\.3 m/);
  assert.match(f.read(),/Coordinate alignment unknown/);
  f.press('play');f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(f.frames.size,0);
  f.doc.hidden=false;f.press('play');await f.press('exit');
  f.released();assert.deepEqual(f.errors,[]);
});

test('first and single samples, sub-tick gaps and over-speed breaks keep distinct meanings',async t=>{
  const f=keyboard(t);
  await f.open();
  const samples=[point(10,0,0,'walk',235),point(11,1,0,'walk'),point(1011,900000,0,'run')];
  const data={schema:android.schema,segments:[{samples},{samples:[point(4700,10,10,'still',0)]}]};
  await f.pick(new File([JSON.stringify(data)],'limits.json'));
  assert.match(f.read(),/10 ms · walk.*uncertainty 0\.235 m/);
  f.press('next-point');assert.match(f.read(),/Gap · Below one engine tick/);
  f.press('next-point');assert.match(f.read(),/endpoint error.*Speed limit exceeded/);
  f.press('next-segment');
  assert.match(f.read(),/4700 ms · still.*uncertainty 0 m.*Single observation/);
  assert.ok(!f.page.items.some(item=>item.id==='play'));
  f.press('prev-segment');f.press('play');f.press('seek');
  f.close();f.released();
});

test('aborting after successful source placement rolls the catalog back and preserves earlier files',async t=>{
  const f=keyboard(t);
  await f.open();await f.pick(file);await f.press('exit');
  const before=f.page.items.map(row=>row.id);
  await f.pick({size:maxPhoneFileBytes+1,arrayBuffer:assert.fail});
  assert.match(f.errors.pop(),/32 MiB/);
  await f.pick(new File(['{}'],'unsupported.json'));
  assert.match(f.errors.pop(),/derived Android/);
  const put=IDBObjectStore.prototype.put;
  let aborts=0;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    const request=put.apply(this,args);
    if(this.name==='sources')request.addEventListener('success',()=>{
      assert.equal(f.page.id,'vector-traversal');
      aborts++;this.transaction.abort();
    });
    return request;
  });
  await f.pick(new File([bytes,' '],'interrupted.json'));
  assert.equal(aborts,1);assert.match(f.errors.pop(),/storage failed/);
  assert.equal(f.page.id,'vector-traversal');
  await f.open();
  assert.deepEqual(f.page.items.map(row=>row.id),before);
  await f.press(key);f.press('export');
  assert.deepEqual(Buffer.from(await f.download.blob.arrayBuffer()),bytes);
  f.close();f.released();
});

test('same-ID page reentry retires pending imports, playback opens and picker callbacks',async t=>{
  const f=keyboard(t);
  await f.open();await f.pick(file);await f.press('exit');
  const late=Promise.withResolvers();
  const pending=f.pick({size:bytes.length,name:'late.json',arrayBuffer:()=>late.promise});
  f.close();await f.open();
  late.resolve(await file.arrayBuffer());await pending;
  assert.equal(f.page.id,'vector-traversal');
  const opening=f.press(key);
  f.close();await f.open();await opening;
  assert.equal(f.page.id,'vector-traversal');
  const first=Promise.withResolvers();
  const delayed=f.pick({size:bytes.length,name:'older.json',arrayBuffer:()=>first.promise});
  await f.pick(new File(['{}'],'bad.json'));
  first.resolve(await file.arrayBuffer());await delayed;
  assert.match(f.errors.pop(),/derived Android/);
  assert.equal(f.page.id,'vector-traversal');
  f.released();assert.deepEqual(f.errors,[]);
});

test('Search covering a catalog read preserves focus and leaves a retry after Back',async t=>{
  const f=keyboard(t);
  const opening=f.open();
  f.search(true);await opening;
  assert.equal(f.page.id,'traversal-opening');
  f.search(false);await f.press('retry');
  assert.equal(f.page.id,'vector-traversal');
  await f.pick(file);f.press('play');
  const leaving=f.press('exit');
  f.released();await leaving;
  assert.equal(f.page.id,'vector-traversal');
});

test('a failed drive read and an ambiguous handoff leave the original inspectable and playable',async t=>{
  const f=keyboard(t);
  await f.open();
  const getAll=IDBObjectStore.prototype.getAll;
  t.mock.method(IDBObjectStore.prototype,'getAll',function(...args){
    if(this.name==='segments')throw Error('Offline drive fixture');
    return getAll.apply(this,args);
  });
  const data={...android,segments:[...android.segments,{samples:[point(1100,4,9,'still')]}]};
  const text=JSON.stringify(data)+' '.repeat(4200)+'\n';
  const source=new File([text],'ambiguous.json');
  await f.pick(source);
  await f.press('exit');
  const id=f.page.items.find(action=>action.label.includes(source.name)).id;
  await f.press(id);await f.press('check-drive');
  assert.match(f.read(),/No unique phone observation at 1100 ms/);
  assert.match(f.read(),/Drive unavailable.*Offline drive fixture/);
  assert.ok(!f.page.items.some(item=>item.id==='handoff'));
  f.press('play');f.advance(400);assert.match(f.read(),/Playing.*500 ms/);
  f.press('source');
  const start=f.page.content.textContent;
  f.press('page');f.enter('2');
  assert.equal(start+f.page.content.textContent,text);
  f.press('export');assert.equal(await f.download.blob.text(),text);
  await assert.rejects(decodePhoneSource(await file.arrayBuffer(),id),/SHA-256/);
  f.close();f.released();assert.deepEqual(f.errors,[]);
});
