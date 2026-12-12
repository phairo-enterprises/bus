import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openWaitRoomCommands} from '../plate/wait-room-commands.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {activityMapId,WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {resolveObjectURL} from 'node:buffer';

// Exercise the actual keyboard, command pages and World controls with inert fields.
function keyboard(t,world,browser){
  let page,field,submit;
  const notes=[];
  const deck={
    get pageId(){return field?null:page?.id;},
    get editingField(){return field;},
    openPage(next){page?.onClose?.();page=next;field=submit=null;},
    openField(input,cancel,accept){field=input;submit=accept;},
    openApps(){page?.onClose?.();field=page=submit=null;}
  };
  const doc={createElement:tag=>Object.defineProperty(Object.assign(new EventTarget(),{
    tag,append(){},remove(){},setAttribute(){},select(){}
  }),'value',{
    get(){return this.text;},
    set(value){this.text=tag==='input'?value.replace(/[\n\r]/g,''):value.replace(/\r\n?/g,'\n');}
  })};
  const toast=note=>notes.push(note);
  const board=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,toast);
  const ctx={...board.begin('Wait 4 Me'),world,browser,toast};
  const open=(id=null)=>openWaitRoomCommands(ctx,id);
  const action=id=>{const item=page.items.find(i=>i.id===id);assert.ok(item&&!item.disabled,id);return item.run;};
  const type=value=>{field.value=value;field.dispatchEvent(new Event('input'));};
  t.after(()=>deck.openApps());
  open();
  return {ctx,open,notes,action,type,press:id=>action(id)(),submit:()=>submit(),close:()=>deck.openApps(),
    get page(){return page;},get field(){return field;}};
}

const roomKey='max.wait-rooms.device.v1';
function device(t,data=new Map()){
  const browser=Object.assign(new EventTarget(),{
    localStorage:{getItem:key=>data.get(key)??null,setItem(key,value){
      if(key===roomKey && browser.fail)throw Error('Quota');
      if(key!==roomKey || !browser.ignore)data.set(key,value);
    },removeItem:key=>data.delete(key)},
    fetch(){throw Error('Unexpected network call');},performance:{now:()=>1},document:{cookie:''},
    location:new URL('https://fixture.invalid/'),crypto,setTimeout,clearTimeout
  });
  const game=createPlateGame(null,{maps:WORLD_ACTIVITY_MAPS});game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  t.after(()=>world.disconnect());
  return {game,world,browser,data,rooms:world.waitRooms};
}

test('the directory exchanges an authored layout across two device stores only at the matching place',async t=>{
  const a=device(t),b=device(t),place=activityMapId('house');
  assert.ok(a.game.enterMap(place));
  const first=await a.rooms.command({op:'create',name:'Parent',admission:'approval',capacity:7});
  await a.rooms.command({op:'enter',roomId:first.rooms[0].id});
  await a.rooms.command({op:'create',name:'Child',visibility:'members',speech:'owner'});
  const origin=a.rooms.state().currentId;
  let file;
  a.browser.document.createElement=tag=>{
    assert.equal(tag,'a');
    return {click(){file=resolveObjectURL(this.href);}};
  };
  const source=keyboard(t,a.world,a.browser);
  source.press('export-rooms');
  const layout=JSON.parse(await file.text());
  assert.equal(layout.place,JSON.stringify([place,null]));
  assert.deepEqual(layout,a.rooms.layout());
  assert.deepEqual(Object.keys(layout).sort(),['place','rooms','schema']);
  assert.equal(a.rooms.state().currentId,origin);
  await assert.rejects(b.rooms.command({op:'importLayout',layout}),/current place/);
  assert.ok(b.game.enterMap(place));
  const own=await b.rooms.command({op:'create',name:'Existing'});
  await b.rooms.command({op:'enter',roomId:own.rooms[0].id});
  let picker;
  b.browser.document.createElement=tag=>{
    assert.equal(tag,'input');return picker={click(){},files:[file]};
  };
  const target=keyboard(t,b.world,b.browser);
  target.press('import-rooms');await picker.onchange();
  assert.equal(target.page.id,'wait-layout');
  assert.equal(b.rooms.layout().rooms.length,1);
  await target.press('append');
  assert.equal(b.rooms.state().currentId,own.rooms[0].id);
  const [existing,parent,child]=b.rooms.layout().rooms;
  assert.equal(existing.name,'Existing');
  assert.deepEqual(parent,{...layout.rooms[0],id:'cubby-2'});
  assert.deepEqual(child,{...layout.rooms[1],id:'cubby-3',parentId:parent.id});
  assert.deepEqual([...source.notes,...target.notes],[]);
});

test('a queued room edit cannot follow a map change or replace the saved book in another visit',async t=>{
  const f=device(t);
  await f.rooms.command({op:'create',name:'Retained'});
  const old=f.data.get(roomKey),gate=Promise.withResolvers();
  f.browser.navigator={locks:{request:async(key,run)=>{assert.equal(key,roomKey);await gate.promise;return run();}}};
  const pending=f.rooms.command({op:'create',name:'Only here'});
  assert.ok(f.game.enterMap(activityMapId('house')));
  gate.resolve();await assert.rejects(pending,/current map changed/);
  assert.equal(f.data.get(roomKey),old);
  assert.equal(f.rooms.layout().rooms.length,0);
  assert.ok(f.game.enterMap('backup-strats'));
  assert.deepEqual(f.rooms.layout().rooms.map(r=>r.name),['Retained']);
});

test('the mounted draft listener ignores retired fields, keeps the Android label option and requires explicit review',async t=>{
  const a=device(t),b=device(t,a.data),sent=[];
  a.world.speak=b.world.speak=async(...args)=>{sent.push(args);return true;};
  const ui=keyboard(t,a.world,a.browser);
  ui.press('speak');ui.type('Remember this');
  const retired=ui.field;
  ui.ctx.edit('External label','',()=>{},()=>{},null,false);
  assert.equal(ui.page.description,'');
  retired.value='Retired input';retired.dispatchEvent(new Event('input'));
  const next=keyboard(t,b.world,b.browser);
  next.press('speak');assert.equal(next.field.value,'Remember this');
  next.type('Revised');await next.submit();
  assert.equal(next.page.id,'wait-speech-confirm');assert.deepEqual(sent,[]);
  const deliver=next.action('send');
  assert.ok(b.game.enterMap(activityMapId('house')));
  await deliver();assert.match(next.notes.at(-1),/location/);assert.deepEqual(sent,[]);
  next.open();next.press('speak');assert.equal(next.field.value,'');
  assert.ok(b.game.enterMap('backup-strats'));
  next.open();next.press('chat-options');next.press('review-text');
  assert.deepEqual(sent,[]);await next.press('send');
  assert.deepEqual(sent,[[{kind:'text',text:'Revised'},false]]);
});

test('editing a saved script keeps line comments separate and review preserves original line endings',async t=>{
  const a=device(t),b=device(t,a.data),sent=[];
  a.world.speak=b.world.speak=async entry=>{sent.push(entry);return true;};
  const script='// first line\r\nconst x = 1;\r\n\r\n// last line';
  const key='max.wait.speech.v1/'+JSON.stringify(['device',null,a.world.status().name||''])+'/'+JSON.stringify([null,null,null,'script']);
  a.data.set(key,JSON.stringify({kind:'script',text:script}));
  const ui=keyboard(t,a.world,a.browser);
  ui.press('chat-options');ui.press('script');
  assert.equal(ui.field.value,script.replaceAll('\r\n','\n'));
  await ui.submit();
  assert.equal(ui.page.id,'wait-speech-confirm');
  assert.equal(JSON.parse(a.data.get(key)).text,script);
  ui.open();ui.press('chat-options');ui.press('script');
  const edited='// first\nconst x = 2;\n\n// last';
  ui.type(edited);ui.close();
  const restored=keyboard(t,b.world,b.browser);
  restored.press('chat-options');restored.press('script');
  assert.equal(restored.field.value,edited);
  await restored.submit();
  assert.ok(restored.page.description.endsWith(edited));
  assert.deepEqual(sent,[]);
  await restored.press('send');
  assert.deepEqual(sent,[{kind:'script',text:edited}]);
  assert.equal(a.data.has(key),false);
});

async function replaceScriptReview(t){
  const a=device(t),sent=[],ui=keyboard(t,a.world,a.browser);
  a.world.speak=async entry=>{sent.push(entry);return true;};
  ui.press('chat-options');ui.press('script');ui.type('private script');await ui.submit();
  const send=ui.action('send'),discard=ui.action('discard');
  ui.open();ui.press('chat-options');ui.press('review-script');
  return {ui,send,discard,sent,data:a.data,active:ui.page};
}

test('a retired script confirmation cannot send under a new review of the same draft',async t=>{
  const {send,sent,ui,active}=await replaceScriptReview(t);
  await send();
  assert.deepEqual(sent,[]);
  assert.equal(ui.page,active);
  await ui.press('send');
  assert.deepEqual(sent,[{kind:'script',text:'private script'}]);
});

test('a retired script confirmation cannot discard the current review of the same draft',async t=>{
  const {discard,data,ui,active}=await replaceScriptReview(t);
  const before=[...data];
  await discard();
  assert.deepEqual([...data],before);
  assert.equal(ui.page,active);
});
