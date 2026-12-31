import test from 'node:test';
import assert from 'node:assert/strict';
import {ScrcpyVideoParser,ScopedTouchEncoder,SCRCPY_PACKET_MAX,SCRCPY_SOURCE} from './scrcpy-v52-wire.mjs';

const A='a'.repeat(32), B='b'.repeat(32);
const h=hex=>Buffer.from(hex.replaceAll(/\s/g,''),'hex');
const hex=bytes=>Buffer.from(bytes).toString('hex');
const join=(...chunks)=>Buffer.concat(chunks);
const codecH264=h('68323634'),codecH265=h('68323635'),codecAV1=h('00617631');
const portrait=h('80000000 00000438 00000960'); // 1080 x 2400
const landscape=h('80000000 00000960 00000438');
const resized=h('80000001 000002d0 00000500');
const config1=h('4000000000000000 00000004 00000167');
const config2=h('4000000000000000 00000003 000168');
const key1=h('200000000000002a 00000003 658899');
const delta=h('000000000000002b 00000002 4199');
const key2=h('200000000000002c 00000002 65ff');
const hugePts=h('1fffffffffffffff 00000001 55');
const fixture=join(codecH264,portrait,config1,key1,delta,landscape,key2,config2,key2,resized,hugePts);
const collect=(wire,options={},parts=[wire])=>{
  const p=new ScrcpyVideoParser({sessionId:A,...options}),events=[];
  for(const part of parts)p.feed(part,e=>events.push(e));
  assert.equal(p.finish(),'eos');return events;
};
const compact=events=>events.map(e=>e.type==='packet'?{...e,data:hex(e.data)}:e);
const expected=[
  {type:'codec',sessionId:A,codec:'h264',codecId:0x68323634},
  {type:'session',sessionId:A,revision:1,width:1080,height:2400,clientResized:false},
  {type:'packet',sessionId:A,codec:'h264',config:true,keyFrame:false,ptsUs:null,revision:1,data:'00000167'},
  {type:'packet',sessionId:A,codec:'h264',config:false,keyFrame:true,ptsUs:42n,revision:1,data:'00000167658899'},
  {type:'packet',sessionId:A,codec:'h264',config:false,keyFrame:false,ptsUs:43n,revision:1,data:'4199'},
  {type:'session',sessionId:A,revision:2,width:2400,height:1080,clientResized:false},
  {type:'packet',sessionId:A,codec:'h264',config:false,keyFrame:true,ptsUs:44n,revision:2,data:'0000016765ff'},
  {type:'packet',sessionId:A,codec:'h264',config:true,keyFrame:false,ptsUs:null,revision:2,data:'000168'},
  {type:'packet',sessionId:A,codec:'h264',config:false,keyFrame:true,ptsUs:44n,revision:2,data:'00016865ff'},
  {type:'session',sessionId:A,revision:3,width:720,height:1280,clientResized:true},
  {type:'packet',sessionId:A,codec:'h264',config:false,keyFrame:false,ptsUs:2305843009213693951n,revision:3,data:'55'}
];
const rejects=(fn,code)=>assert.throws(fn,e=>e.name==='ScrcpyWireError'&&e.code===code);
test('source pin and packet cap match upstream v5.2',()=>{
  assert.equal(SCRCPY_SOURCE,'ac19d5fc07d4fa6c14afd90c9f882952f7a5b59b');
  assert.equal(SCRCPY_PACKET_MAX,67108864);
});
test('literal wire fixture: session, rotation geometry, replaced config, keyframe and integer PTS',()=>{
  assert.deepEqual(compact(collect(fixture)),expected);
});
test('every possible two-chunk split, byte-by-byte, and deterministic arbitrary fragments converge',()=>{
  for(let split=0;split<=fixture.length;split++)
    assert.deepEqual(compact(collect(fixture,{},[fixture.subarray(0,split),fixture.subarray(split)])),expected);
  assert.deepEqual(compact(collect(fixture,{},Array.from(fixture,byte=>Uint8Array.of(byte)))),expected);
  for(let seed=1;seed<32;seed++){
    let x=seed,offset=0;const parts=[];
    while(offset<fixture.length){x=(Math.imul(x,1664525)+1013904223)>>>0;const next=Math.min(fixture.length,offset+1+x%17);parts.push(fixture.subarray(offset,next));offset=next;}
    assert.deepEqual(compact(collect(fixture,{},parts)),expected);
  }
});
test('H265 merges latest config; AV1, VP8 and VP9 are not H26x merged',()=>{
  for(const [codec,expectedKey] of [[codecH265,'00000167658899'],[codecAV1,'658899'],[h('00767038'),'658899'],[h('00767039'),'658899']]){
    const events=collect(join(codec,portrait,config1,key1));
    assert.equal(hex(events.at(-1).data),expectedKey);
  }
});
test('two independent parsers do not share config, rotation, timestamps or source identity',()=>{
  const a=new ScrcpyVideoParser({sessionId:A}),b=new ScrcpyVideoParser({sessionId:B}),aa=[],bb=[];
  a.feed(join(codecH264,portrait,config1),e=>aa.push(e));
  b.feed(join(codecH264,landscape,config2),e=>bb.push(e));
  a.feed(key1,e=>aa.push(e));b.feed(key1,e=>bb.push(e));
  assert.equal(hex(aa.at(-1).data),'00000167658899');
  assert.equal(hex(bb.at(-1).data),'000168658899');
  assert.equal(aa.at(-1).sessionId,A);assert.equal(bb.at(-1).sessionId,B);
  a.finish();b.finish();
});
test('emitted config and source buffers have no mutable alias into retained config',()=>{
  const p=new ScrcpyVideoParser({sessionId:A}),wire=join(codecH264,portrait,config1),out=[];
  p.feed(wire,e=>{out.push(e);if(e.config)e.data.fill(0xff);});
  wire.fill(0);p.feed(key1,e=>out.push(e));
  assert.equal(hex(out.at(-1).data),'00000167658899');p.finish();
});
test('explicit disabled sentinel, device error and unknown/audio codec',()=>{
  const p=new ScrcpyVideoParser({sessionId:A}),events=[];
  p.feed(h('00000000'),e=>events.push(e));
  assert.deepEqual(events,[{type:'disabled',sessionId:A}]);assert.equal(p.finish(),'disabled');
  const trailing=new ScrcpyVideoParser({sessionId:A});
  rejects(()=>trailing.feed(h('00000000 ff'),()=>{}),'TRAILING_BYTES');
  rejects(()=>trailing.finish(),'CLOSED');
  for(const [wire,code] of [[h('00000001'),'DEVICE_CONFIGURATION'],[h('ffffffff'),'CODEC'],[h('6f707573'),'CODEC']]){
    const q=new ScrcpyVideoParser({sessionId:A});rejects(()=>q.feed(wire,()=>{}),code);
    rejects(()=>q.feed(codecH264,()=>{}),'CLOSED');
  }
});
test('malformed header/length/flags/dimension rejects before payload allocation and becomes terminal',()=>{
  for(const [wire,code] of [
    [join(codecH264,key1),'INITIAL_SESSION'],
    [join(codecH264,h('80000002 00000438 00000960')),'SESSION_FLAGS'],
    [join(codecH264,h('80000000 00000000 00000960')),'DIMENSIONS'],
    [join(codecH264,h('80000000 00010000 00000001')),'DIMENSIONS'],
    [join(codecH264,portrait,h('0000000000000000 00000000')),'PACKET_LENGTH'],
    [join(codecH264,portrait,h('0000000000000000 04000001')),'PACKET_LENGTH'],
    [join(codecH264,portrait,h('6000000000000000 00000001 ff')),'CONFIG_FLAGS'],
    [join(codecH264,portrait,h('4000000000000001 00000001 ff')),'CONFIG_FLAGS']
  ]){
    const p=new ScrcpyVideoParser({sessionId:A});rejects(()=>p.feed(wire,()=>{}),code);
    rejects(()=>p.feed(fixture,()=>{}),'CLOSED');
  }
});
test('lowered limits reject declared packet and combined config+keyframe envelopes',()=>{
  const p=new ScrcpyVideoParser({sessionId:A,maxPacketBytes:3});
  rejects(()=>p.feed(join(codecH264,portrait,config1),()=>{}),'PACKET_LENGTH');
  const q=new ScrcpyVideoParser({sessionId:A,maxPacketBytes:8,maxMergedBytes:6});
  rejects(()=>q.feed(join(codecH264,portrait,config1,key1),()=>{}),'MERGED_LENGTH');
  rejects(()=>new ScrcpyVideoParser({sessionId:A,maxPacketBytes:SCRCPY_PACKET_MAX+1}),'LIMIT');
});
test('partial codec, initial session, frame header and payload at EOS are rejected',()=>{
  for(const wire of [h('68'),codecH264,join(codecH264,portrait.subarray(0,11)),
      join(codecH264,portrait,key1.subarray(0,11)),join(codecH264,portrait,key1.subarray(0,key1.length-1))]){
    const p=new ScrcpyVideoParser({sessionId:A});p.feed(wire,()=>{});
    rejects(()=>p.finish(),'TRUNCATED');
  }
});
test('reentrant feed rejected rather than consuming bytes out of order',()=>{
  const p=new ScrcpyVideoParser({sessionId:A});
  rejects(()=>p.feed(fixture,()=>p.feed(fixture,()=>{})),'REENTRANT');
  rejects(()=>p.feed(fixture,()=>{}),'CLOSED');
});
const geometry=(sessionId=A,revision=1,width=1080,height=2400)=>({type:'session',sessionId,revision,width,height,clientResized:false});
const touch=(action,more={})=>({sessionId:A,revision:1,action,x:100,y:200,...more});
test('literal v5.2 generic-finger down/move/up byte layouts, pressure Q16, and no buttons',()=>{
  const e=new ScopedTouchEncoder({sessionId:A,controlGranted:true});e.setVideoSession(geometry());
  assert.equal(hex(e.encode(touch('down'))),'0200fffffffffffffffe00000064000000c804380960ffff0000000000000000');
  assert.equal(hex(e.encode(touch('move',{pressure:.5}))),'0202fffffffffffffffe00000064000000c80438096080000000000000000000');
  assert.equal(hex(e.encode(touch('up'))),'0201fffffffffffffffe00000064000000c80438096000000000000000000000');
});
test('a view-only session cannot serialize input, and different phone IDs stay isolated',()=>{
  const view=new ScopedTouchEncoder({sessionId:A});view.setVideoSession(geometry());
  rejects(()=>view.encode(touch('down')),'NO_CONTROL_CONSENT');
  const a=new ScopedTouchEncoder({sessionId:A,controlGranted:true}),b=new ScopedTouchEncoder({sessionId:B,controlGranted:true});
  a.setVideoSession(geometry());b.setVideoSession(geometry(B));
  rejects(()=>a.setVideoSession(geometry(B,2)),'WRONG_SESSION');
  rejects(()=>a.encode(touch('down',{sessionId:B})),'WRONG_SESSION');
  a.encode(touch('down'));b.encode(touch('down',{sessionId:B}));
  a.encode(touch('up'));b.encode(touch('move',{sessionId:B}));b.encode(touch('up',{sessionId:B}));
});
test('touch rejects stale/out-of-bounds geometry, malformed pressure/action and impossible gesture sequence',()=>{
  const e=new ScopedTouchEncoder({sessionId:A,controlGranted:true});
  rejects(()=>e.encode(touch('down')),'STALE_GEOMETRY');
  e.setVideoSession(geometry());
  for(const [event,code] of [
    [touch('down',{revision:0}),'STALE_GEOMETRY'],[touch('down',{x:1080}),'COORDINATES'],
    [touch('down',{y:-1}),'COORDINATES'],[touch('down',{x:.1}),'COORDINATES'],
    [touch('down',{pressure:NaN}),'PRESSURE'],[touch('down',{pressure:1.1}),'PRESSURE'],
    [touch('down',{pressure:'1'}),'PRESSURE'],[touch('clipboard'),'ACTION'],
    [touch('move'),'GESTURE'],[touch('up'),'GESTURE']
  ])rejects(()=>e.encode(event),code);
  e.encode(touch('down'));
  rejects(()=>e.encode(touch('down')),'GESTURE');
  rejects(()=>e.encode(touch('up',{pressure:1})),'PRESSURE');
  e.encode(touch('up'));
  rejects(()=>e.setVideoSession(geometry(A,1)),'STALE_GEOMETRY');
  rejects(()=>e.setVideoSession(geometry(A,2,65536,1)),'TOUCH_DIMENSIONS');
});
test('rotation is a new revision; a held finger across geometry change requires native reconnect',()=>{
  const safe=new ScopedTouchEncoder({sessionId:A,controlGranted:true});safe.setVideoSession(geometry());
  safe.setVideoSession(geometry(A,2,2400,1080));
  rejects(()=>safe.encode(touch('down')),'STALE_GEOMETRY');
  const fresh=safe.encode(touch('down',{revision:2,x:2399,y:1079}));
  assert.equal(hex(fresh.subarray(18,22)),'09600438');
  safe.encode(touch('up',{revision:2,x:2399,y:1079}));
  const held=new ScopedTouchEncoder({sessionId:A,controlGranted:true});held.setVideoSession(geometry());
  held.encode(touch('down'));held.setVideoSession(geometry(A,2,2400,1080));
  rejects(()=>held.encode(touch('up',{revision:2})),'RECONNECT_REQUIRED');
  rejects(()=>held.encode(touch('down',{revision:2})),'RECONNECT_REQUIRED');
  held.revoke();rejects(()=>held.encode(touch('down',{revision:2})),'NO_CONTROL_CONSENT');
});
