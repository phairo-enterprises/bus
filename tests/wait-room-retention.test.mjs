import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeviceWaitRooms} from '../plate/wait-rooms.js';
import {openWaitRoomCommands} from '../plate/wait-room-commands.js';

const anchor={x:60,y:-25,z:500};
function device(){
  const data=new Map();
  const browser={localStorage:{getItem:key=>data.get(key)??null,setItem(key,value){
    if(browser.reject)throw Error('Quota');
    if(!browser.ignore)data.set(key,value);
  }}};
  const open=()=>createDeviceWaitRooms(browser,()=>anchor,()=>browser.place??null);
  return {open,browser,data};
}
function keyboard(rooms,browser){
  let page;
  const ctx={browser,world:{live:()=>false,waitRooms:{...rooms,available:()=>true,nearEntrance:()=>true,
    entranceGuidance:()=>null},status:()=>({}),chatVersion:()=>0,chatLog:()=>[]},
    show(next){page?.onClose?.();page=next;},toast(){},isPage:id=>page?.id===id,
    currentVisit(){const start=page;return ()=>page===start;}};
  openWaitRoomCommands(ctx);
  return {ctx,get page(){return page;},run:id=>page.items.find(item=>item.id===id).run(),close:()=>page.onClose?.()};
}

test('a failed nested room edit survives a skipped write and keyboard retry without replacing the confirmed room book',async()=>{
  const {open,browser}=device(),rooms=open();
  const create=name=>rooms.command({op:'create',name});
  const parent=create('First floor').rooms[0].id;
  rooms.command({op:'enter',roomId:parent});
  browser.reject=true;
  assert.equal(create('Second floor').retention,'session');
  assert.deepEqual(open().state().rooms.map(r=>r.name),['First floor']);
  browser.reject=false;browser.ignore=true;
  const board=keyboard(rooms,browser);
  try{
    await board.run('retry-save');
    assert.match(board.page.description,/Session only/);
    browser.ignore=false;
    await board.run('retry-save');
    assert.match(board.page.description,/Rooms saved/);
    assert.deepEqual(open().state().rooms.map(r=>r.name),['First floor','Second floor']);
    assert.equal(open().state().currentId,parent);
  }finally{board.close();}
});

test('a pending save cannot overwrite a changed book, unreadable storage or a different place',()=>{
  const {open,browser,data}=device(),rooms=open();
  const create=(store,name)=>store.command({op:'create',name});
  browser.reject=true;
  create(rooms,'Draft');
  browser.reject=false;
  create(open(),'Saved');
  browser.place='side';
  assert.equal(rooms.command({op:'retrySave'}).rooms.length,0);
  browser.place=null;
  assert.equal(rooms.command({op:'retrySave'}).retention,'conflict');
  assert.equal(open().state().rooms[0].name,'Saved');
  assert.equal(rooms.state().rooms[0].name,'Draft');
  data.set('max.wait-rooms.device.v1','bad');
  assert.equal(create(open(),'Pending').retention,'conflict');
  assert.equal(data.get('max.wait-rooms.device.v1'),'bad');
  assert.equal(create(createDeviceWaitRooms({},()=>anchor),'Offline').retention,'session');
});

test('layout exchange copies authored rules and entrances, remaps colliding IDs, excludes seats and rejects invalid documents atomically',()=>{
  const source=device(),rooms=source.open(),dest=device(),other=dest.open();
  const id=rooms.command({op:'create',name:'Lobby',capacity:7,admission:'approval',speech:'owner'}).rooms[0].id;
  rooms.command({op:'enter',roomId:id});
  rooms.command({op:'create',name:'Lab',visibility:'members'});
  other.command({op:'create',name:'Existing'});
  const layout=JSON.parse(JSON.stringify(rooms.layout()));
  assert.equal(layout.rooms.length,2);
  for(const r of layout.rooms)assert.deepEqual(Object.keys(r).sort(),['admission','anchor','capacity','id','name','parentId','speech','visibility']);
  const apply=layout=>other.command({op:'importLayout',layout});
  apply(layout);
  assert.equal(other.state().currentId,null);
  assert.equal(rooms.state().currentId,id);
  const [existing,lobby,lab]=dest.open().layout().rooms;
  assert.equal(existing.name,'Existing');
  assert.deepEqual(lobby,{...layout.rooms[0],id:'cubby-2'});
  assert.deepEqual(lab,{...layout.rooms[1],id:'cubby-3',parentId:lobby.id});
  const before=other.layout();
  for(const bad of [{owner:'secret'},{speech:'all'},{anchor:{...anchor,z:1.5}},{parentId:'cubby-2'},{id},{queue:[{}]}]){
    const copy=structuredClone(layout);
    Object.assign(copy.rooms[1],bad);
    assert.throws(()=>apply(copy));
    assert.deepEqual(other.layout(),before);
  }
  dest.browser.place='other';
  assert.throws(()=>apply(layout),/current place/);
  assert.deepEqual(other.layout().rooms,[]);
});

test('the layout picker ignores obsolete visits and waits for explicit append',async()=>{
  const {browser,open}=device(),rooms=open();
  rooms.command({op:'create',name:'Original'});
  const layout=rooms.layout();
  let input;
  browser.document={createElement:()=>input={files:[{text:async()=>JSON.stringify(layout)}],click(){}}};
  const board=keyboard(rooms,browser);
  try{
    board.run('import-rooms');
    const stale=input.onchange();
    board.run('bookmarks');
    await stale;
    assert.equal(board.page.id,'wait-bookmarks');
    board.page.back();board.run('import-rooms');await input.onchange();
    assert.equal(rooms.layout().rooms.length,1);
    await board.run('append');
    assert.equal(rooms.layout().rooms.length,2);
  }finally{board.close();}
});

test('bookmarks retain only scoped IDs, reopen the current allowed view, and never invoke entry or speech',()=>{
  const {browser,open,data}=device(),rooms=open();
  const id=rooms.command({op:'create',name:'Private'}).rooms[0].id;
  let board=keyboard(rooms,browser);
  try{
    board.run(id);board.run('bookmark');board.close();
    assert.equal([...data.entries()].find(([k])=>k.includes('bookmarks'))[1],JSON.stringify([id]));
    browser.place='other';
    board=keyboard(open(),browser);
    board.run('bookmarks');
    assert.equal(board.page.items.length,0);
    board.close();
    browser.place=null;
    const restored=open();
    board=keyboard({...restored,command(){assert.fail('No room operation expected');}},browser);
    board.run('bookmarks');
    restored.state().rooms[0].canView=false;
    board.run('inspect-'+id);
    assert.match(board.page.description,/visible to members/);
    assert.doesNotMatch(board.page.description,/inside/);
    assert.equal(restored.state().currentId,null);
  }finally{board.close();}
});
