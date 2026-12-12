import test from 'node:test';
import assert from 'node:assert/strict';
import {openWaitSpeechCommands} from '../plate/wait-speech-commands.js';

function speech(){
  const storage=new Map(),calls=[],notes=[],scope={};
  const view={currentId:'cubby-1',currentRoom:{name:'First',members:[{id:'A'},{id:'B'}]},canSpeak:true};
  const peer={localSpeech:true,peers:[{id:'B'}],links:[]};
  let page,edit,file,delivery=true;
  const browser={
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    document:{createElement:()=>file={click(){}}}
  };
  const world={live:()=>true,status:()=>({name:'A'}),peerSession:{state:()=>peer},
    waitRooms:{scope:()=>scope,available:()=>true,place:()=>'private-fixture',state:()=>view},
    speak(entry,whisper){calls.push({entry,whisper});return delivery;}};
  const ctx={world,browser,show(next){page=next;},toast(note){notes.push(note);},
    currentVisit(){const active=page;return ()=>page===active;},
    edit(label,initial,submit,cancel,onClose,input){edit={submit,cancel,input};}};
  const open=()=>openWaitSpeechCommands(ctx,()=>{page={id:'rooms'};});
  const item=id=>page.items.find(row=>row.id===id);
  const press=id=>item(id).run();
  function move(){
    view.currentId='cubby-2';view.currentRoom={name:'Second',members:[{id:'A'}]};
    peer.peers=[];
  }
  function audio(){
    const read=Promise.withResolvers();
    press('audio-file');
    file.files=[{name:'Clip.wav',type:'audio/wav',size:3,arrayBuffer:()=>read.promise}];
    const done=file.onchange();
    return ()=>{read.resolve(Uint8Array.of(1,2,3).buffer);return done;};
  }
  open();
  return {view,peer,calls,notes,storage,move,open,press,item,audio,
    get page(){return page;},get edit(){return edit;},sendLater(pending){delivery=pending;}};
}

test('an audio read completing after admission to a different room cannot replace either draft',async()=>{
  const s=speech();
  await s.audio()();
  s.page.back();
  const previous=[...s.storage],finish=s.audio();
  s.move();
  await finish();
  assert.deepEqual([...s.storage],previous);
  assert.match(s.notes.at(-1),/location changed/i);
  assert.equal(s.calls.length,0);
  s.open();
  assert.equal(s.item('review-audio'),undefined);
});

test('a delayed audio read keeps private bytes through a mute and requires a new review on membership change',async()=>{
  const s=speech(),finish=s.audio();
  s.view.canSpeak=false;
  await finish();
  assert.equal(s.item('send').disabled,true);
  assert.equal(s.storage.size,1);
  s.view.canSpeak=true;
  s.open();s.press('review-audio');
  s.view.currentRoom.members.push({id:'C'});
  await assert.rejects(s.press('send'),/Audience changed/);
  assert.deepEqual(s.calls,[]);
  assert.equal(s.storage.size,1);
  s.page.back();s.press('review-audio');
  assert.equal(s.calls.length,0);
  await s.press('send');
  assert.deepEqual(s.calls,[{entry:{kind:'audio',text:'Clip.wav',mime:'audio/wav',data:'AQID'},whisper:false}]);
  assert.equal(s.storage.size,0);
});

test('a stale script review cannot discard the original draft from a different room',()=>{
  const s=speech();
  s.press('script');s.edit.submit('throw Error("inert")');
  const previous=[...s.storage];
  s.move();
  assert.throws(()=>s.press('discard'),/context changed|location changed/i);
  assert.deepEqual([...s.storage],previous);
  assert.equal(s.calls.length,0);
});

test('return from script review after a room move cannot list the previous drafts',()=>{
  const s=speech();
  s.press('script');s.edit.submit('private text');
  s.move();s.page.back();
  assert.equal(s.page.id,'rooms');
  assert.equal(s.storage.size,1);
  assert.equal(s.calls.length,0);
});

test('an audio send acknowledged after a room move cannot reopen stale speech options',async()=>{
  const s=speech(),ack=Promise.withResolvers();
  s.press('script');s.edit.input('keep this private');s.edit.cancel();
  await s.audio()();
  s.sendLater(ack.promise);
  const pending=s.press('send');
  assert.equal(s.calls.length,1);
  s.move();s.peer.note='Second room update';
  ack.resolve(true);
  await pending;
  assert.equal(s.page.id,'rooms');
  assert.equal(s.notes.includes('Second room update'),false);
  assert.deepEqual([...s.storage.values()].map(JSON.parse),[{kind:'script',text:'keep this private'}]);
});

test('a failed send that finishes in a different room leaves its draft and ignores unrelated status',async()=>{
  const s=speech(),ack=Promise.withResolvers();
  s.press('script');s.edit.submit('private text');
  s.sendLater(ack.promise);
  const pending=s.press('send');
  s.move();s.peer.note='Second room update';
  ack.resolve(false);
  await assert.rejects(pending,/location changed|context changed|could not be sent/i);
  assert.equal(s.storage.size,1);
  assert.equal(s.calls.length,1);
});

function fakeAudio(t){
  const counts={created:0,starts:0};
  const descriptor=Object.getOwnPropertyDescriptor(globalThis,'Audio');
  t.after(()=>{if(descriptor)Object.defineProperty(globalThis,'Audio',descriptor);else delete globalThis.Audio;});
  globalThis.Audio=class{
    constructor(){counts.created++;}
    pause(){}
    async play(){counts.starts++;}
  };
  return counts;
}

test('an old audio review cannot open a private preview in a different room',async t=>{
  const player=fakeAudio(t),s=speech();
  await s.audio()();
  s.move();
  assert.throws(()=>s.press('preview'),/context changed|location changed/i);
  assert.equal(player.created,0);
  assert.equal(s.storage.size,1);
  assert.equal(s.calls.length,0);
});

test('a reviewed whisper script cannot transfer to a replacement visit or a new audience',async()=>{
  const s=speech();
  const link={kind:'visit',id:'visit-one',peer:'B',name:'B',initiator:true,phase:'open'};
  Object.assign(s.peer,{spatial:true,canSpeak:true,links:[link]});
  s.open();s.press('visits');s.press('speak-visit-one');s.press('script');
  s.edit.submit('throw Error("inert")');
  s.peer.canSpeak=false;
  await assert.rejects(s.press('send'),/permission/);
  s.peer.canSpeak=true;
  s.view.currentRoom.members.push({id:'C'});
  await assert.rejects(s.press('send'),/Audience changed/);
  s.page.back();s.press('review-script');
  s.peer.links=[{...link,id:'visit-two'}];
  await assert.rejects(s.press('send'),/visit changed/);
  assert.equal(s.storage.size,1);
  assert.equal(s.calls.length,0);
  s.open();s.press('visits');s.press('speak-visit-two');
  assert.equal(s.item('review-script'),undefined);
});

test('a delayed audio acknowledgement does not remove a newer draft or replace its review',async()=>{
  const s=speech(),ack=Promise.withResolvers();
  await s.audio()();
  s.sendLater(ack.promise);
  const pending=s.press('send');
  const key=[...s.storage.keys()][0],updated=JSON.stringify({...JSON.parse(s.storage.get(key)),data:'BAUG'});
  s.storage.set(key,updated);
  s.open();s.press('review-audio');
  const active=s.page;
  ack.resolve(true);await pending;
  assert.equal(s.storage.get(key),updated);
  assert.equal(s.page,active);
  assert.equal(s.calls.length,1);
});

test('an already open audio preview cannot start playback in a different room',async t=>{
  const player=fakeAudio(t),s=speech();
  await s.audio()();s.press('preview');
  assert.equal(player.created,1);
  s.move();
  await assert.rejects(s.press('play-0'),/context changed|location changed/i);
  assert.equal(player.starts,0);
  assert.equal(s.calls.length,0);
});
