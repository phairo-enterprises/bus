import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createProgramFeed} from '../plate/program-feed.js';

function station(){
  const channels=new Set();
  return ()=>{
    const channel={
      postMessage(data){
        for(const peer of channels)if(peer!==channel)peer.onmessage?.({data:structuredClone(data)});
      },
      close(){channels.delete(channel);}
    };
    channels.add(channel);
    return channel;
  };
}

test('solo play skips world copies, both OBS opening orders work, and the last closed OBS expires',()=>{
  const connect=station(),frames=[];
  let time=0;
  const now=()=>time, producer=createProgramFeed(connect(),{now});
  for(;time<10000;time+=16)assert.equal(producer.frameDue(time),false);
  const viewer=createProgramFeed(connect(),{receive:frame=>frames.push(frame)});
  const frame={map:{id:'courtyard',platforms:[]},actor:{x:11},devices:[]};
  assert.ok(producer.frameDue(time));producer.send(frame);
  assert.deepEqual(frames,[frame]);
  assert.equal(producer.frameDue(time+32),false);
  assert.ok(producer.frameDue(time+64));
  producer.close();
  const next=createProgramFeed(connect(),{now});
  assert.ok(next.frameDue(time));
  // Only the producer runs a clock. A background reader can answer on the channel.
  time+=6000;assert.ok(next.frameDue(time));
  viewer.close();
  time+=6000;assert.equal(next.frameDue(time),false);
  next.close();
});

test('a pre-update passive program window receives the same full frames and expires after it closes',()=>{
  const connect=station(),reader=connect(),frames=[];
  reader.onmessage=({data})=>{if(data?.actor)frames.push(data);};
  let time=0, present=true, checks=0;
  const service=new EventTarget();
  service.controller={postMessage(query){
    assert.equal(query,'plate-program:find-window');
    checks++;
    if(present)service.dispatchEvent(Object.assign(new Event('message'),{
      source:service.controller,data:'plate-program:watching'}));
  }};
  const producer=createProgramFeed(connect(),{service,now:()=>time});
  for(;time<=6000;time+=100)if(producer.frameDue(time))producer.send({actor:{x:time}});
  assert.equal(checks,4);
  assert.equal(frames.length,61);
  present=false;reader.close();
  for(;time<11000;time+=100)producer.frameDue(time);
  for(;time<60000;time+=100)assert.equal(producer.frameDue(time),false);
  assert.equal(checks,5);
  producer.close();
});

test('the release worker locates a background program window without waking unrelated routes',async()=>{
  const worker=await readFile(new URL('../map-stream-worker.js',import.meta.url),'utf8');
  const listeners={},windows=[], replies=[];
  const self={location:new URL('https://example.org/map-stream-worker.js'),
    addEventListener:(name,callback)=>{listeners[name]=callback;},
    clients:{async matchAll(options){
      assert.equal(options.type,'window');
      assert.equal(options.includeUncontrolled,true);
      return windows;
    }}};
  runInNewContext(worker.replace(/^import .*?;\r?\n/,''),{self,URL,btoa});
  async function probe(){
    let pending;
    listeners.message({data:'plate-program:find-window',source:{type:'window',postMessage:value=>replies.push(value)},
      waitUntil:promise=>{pending=promise;}});
    await pending;
  }
  windows.push({url:'https://example.org/plate/'},{url:'https://example.org/elsewhere?view=program'});
  await probe();assert.deepEqual(replies,[]);
  windows.push({url:'https://example.org/plate/?view=program',visibilityState:'hidden'});
  await probe();assert.deepEqual(replies,['plate-program:watching']);
});
