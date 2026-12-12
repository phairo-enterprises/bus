import test from 'node:test';
import assert from 'node:assert/strict';
import {openWaitSpeechCommands} from '../plate/wait-speech-commands.js';

function fixture(){
  let page,input,edit;
  const data=new Map(),sent=[],scope={};
  const view={canSpeak:true,currentId:'cubby-1',currentRoom:{name:'Library',members:[{id:'A'}]}};
  const participant={name:'Ash'},peer={links:[],peers:[{id:'A'}],localSpeech:true};
  const browser={localStorage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)},
    document:{createElement:()=>input={click(){}}}};
  const world={live:()=>true,status:()=>participant,
    waitRooms:{available:()=>true,scope:()=>scope,place:()=>'https://example.org/v1/database/test',state:()=>view},
    peerSession:{state:()=>peer},speak:async(...args)=>{sent.push(args);return true;}};
  const ctx={world,browser,show(next){page=next;},toast(){},
    edit(label,value,submit,cancel,close,onInput){edit={value,submit,onInput};},
    currentVisit(){const from=page;return ()=>from===page;}};
  const open=()=>openWaitSpeechCommands(ctx,()=>{});
  open();
  return {open,press:id=>page.items.find(i=>i.id===id).run(),get edit(){return edit;},get input(){return input;},
    get page(){return page;},view,peer,participant,data,sent,browser};
}
test('partial text and script drafts remain private until explicit send, with new permission and listener checks',async()=>{
  const b=fixture();
  b.press('text');b.edit.onInput('Partial');
  b.open();b.press('text');assert.equal(b.edit.value,'Partial');
  b.open();b.press('script');b.edit.submit('throw Error("inert")');
  b.open();b.press('review-script');assert.match(b.page.description,/inert/);
  b.participant.name='Lin';b.open();assert.ok(!b.page.items.some(i=>i.id==='review-script'));
  b.participant.name='Ash';b.open();b.press('review-script');
  b.view.canSpeak=false;await assert.rejects(b.press('send'),/permission/);
  b.view.canSpeak=true;b.peer.peers.push({id:'B'});
  await assert.rejects(b.press('send'),/Audience/);
  b.view.currentId='cubby-2';
  await assert.rejects(b.press('send'),/location/);
  assert.equal(b.sent.length,0);
  b.view.currentId='cubby-1';b.open();b.press('review-script');await b.press('send');
  assert.deepEqual(b.sent,[[{kind:'script',text:'throw Error("inert")'},false]]);
  assert.equal(b.data.size,1);
});

test('audio file drafts reopen with exact data and ignore a superseded picker',async()=>{
  const b=fixture();
  function choose(){
    b.press('audio-file');
    b.input.files=[{type:'audio/wav',name:'Test.wav',size:3,arrayBuffer:async()=>new Uint8Array([7,55,25]).buffer}];
    return b.input.onchange();
  }
  const stale=choose();b.open();await stale;assert.equal(b.data.size,0);
  await choose();b.open();b.press('review-audio');
  assert.equal(b.sent.length,0);
  await b.press('send');
  assert.deepEqual(b.sent[0][0],{kind:'audio',mime:'audio/wav',text:'Test.wav',data:'BzcZ'});
  assert.equal(b.data.size,0);
});

test('erasing unfinished speech removes only the current room and format, without sending',()=>{
  const b=fixture();
  b.press('text');b.edit.onInput('Removed text');
  b.open();b.press('script');b.edit.onInput('Kept script');
  b.view.currentId='cubby-2';b.open();b.press('text');b.edit.onInput('Different room');
  b.view.currentId='cubby-1';b.open();b.press('text');b.edit.onInput('');
  b.open();b.press('text');assert.equal(b.edit.value,'');
  b.open();b.press('script');assert.equal(b.edit.value,'Kept script');
  b.edit.onInput('  ');b.open();b.press('script');assert.equal(b.edit.value,'');
  b.view.currentId='cubby-2';b.open();b.press('text');assert.equal(b.edit.value,'Different room');
  assert.equal(b.sent.length,0);
});

test('a stale editor or failed removal cannot erase the latest confirmed speech',()=>{
  const b=fixture();
  b.press('text');b.edit.onInput('First');
  const stale=b.edit;
  b.open();b.press('text');b.edit.onInput('Second');
  stale.onInput('');
  b.open();b.press('text');assert.equal(b.edit.value,'Second');
  b.browser.localStorage.removeItem=()=>{throw Error('Busy');};
  b.edit.onInput('');b.open();b.press('text');assert.equal(b.edit.value,'Second');
  assert.equal(b.sent.length,0);
});

test('failed speech saves leave the last confirmed draft available',()=>{
  const b=fixture();
  b.press('text');b.edit.onInput('Confirmed');
  b.browser.localStorage.setItem=()=>{throw Error('Quota');};
  b.edit.submit('Unsaved');
  assert.match(b.page.description,/Session only/);
  b.open();b.press('text');
  assert.equal(b.edit.value,'Confirmed');
  assert.equal(b.sent.length,0);
});
