import assert from 'node:assert/strict';
import test from 'node:test';
import 'fake-indexeddb/auto';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {openQStarGroups} from '../plate/qstar-group-commands.js';
import {openPickupGroup} from '../plate/qstar-group-session.js';
import {createQStarPeer} from '../plate/qstar-peer.js';
import {taskView,taskResults,setTaskQuery} from '../plate/qstar-task-search.js';

test('task filters read the existing order and exact requester, offer and owner IDs',()=>{
  const state={selfId:'local',tasks:['offered','offered','accepted','open','assigned','progress','committing','complete','cancelled']
    .map((status,index)=>({id:'item-'+index,history:[],title:'Pickup',status,
      requester:index===3||index===8?'local':'remote',requesterName:'Sam',
      owner:index===5||index===7?'local':index===4?'remote':null,
      offer:index<3?{to:index===1?'remote':'local'}:null}))};
  state.tasks[7].history.push({name:'Ana',note:'Delivered at west window',op:'complete'});
  const original=structuredClone(state),view=taskView({});
  for(const [filter,expected] of Object.entries({offers:[0,1,2],incoming:[0],requested:[3,8],open:[3],
    assigned:[4,5],driving:[5],complete:[7],cancelled:[8]})){
    view.filter=filter;
    assert.deepEqual(taskResults(state,view).rows.map(row=>row.id),expected.map(i=>'item-'+i));
  }
  view.filter='all';
  for(const text of [' Ana ','WEST window','item-7','Complete']){
    setTaskQuery(view,text);
    assert.deepEqual(taskResults(state,view).rows,[state.tasks[7]]);
  }
  assert.throws(()=>setTaskQuery(view,'x'.repeat(121)),/120/);
  assert.equal(view.query,'Complete');
  assert.deepEqual(state,original);
});

test('later result pages remain anchored to identity when earlier history arrives',()=>{
  const state={tasks:Array.from({length:18},(_,i)=>({id:'id-'+i,title:'Same',history:[]}))};
  const view=taskView({});
  const first=taskResults(state,view);
  assert.equal(first.rows.length,8);
  view.anchor=first.next;
  view.selected='id-10';
  state.tasks.unshift({id:'late',title:'Same',history:[]});
  const result=taskResults(state,view);
  assert.equal(result.rows[0].id,'id-8');
  assert.equal(result.selected.id,'id-10');
  assert.equal(result.next,'id-16');
  assert.equal(result.previous,'id-0');
});

async function keyboard(t,report=assert.fail){
  const old=Object.getOwnPropertyDescriptor(navigator,'locks');
  Object.defineProperty(navigator,'locks',{configurable:true,value:{request:async(name,options,hold)=>hold({name})}});
  t.after(()=>{if(old)Object.defineProperty(navigator,'locks',old);else delete navigator.locks;});
  const jobs=new Map();
  t.mock.method(globalThis,'setInterval',(fn,ms)=>{jobs.set(fn,ms);return fn;});
  t.mock.method(globalThis,'clearInterval',fn=>jobs.delete(fn));
  const doc={createElement:()=>Object.assign(new EventTarget(),{append(){},remove(){},select(){},setAttribute(){}})};
  let page,field,submit;
  const deck={get pageId(){return field?null:page.id;},get editingField(){return field;},
    openPage(next){page?.onClose();page=next;field=null;},
    openField(input,cancel,accept){field=input;submit=accept;}};
  const feature=createFeatureKeyboard({ownerDocument:doc,append(){}},()=>deck,report);
  const group=await openPickupGroup(crypto.randomUUID(),'Depot','Rosa');
  t.after(async()=>{page?.onClose();await group.leave();assert.equal(jobs.size,0);});
  const open=()=>openQStarGroups(feature.begin('Q-Star'),assert.fail);
  open();
  return {group,open,get page(){return page;},get field(){return field;},
    press:id=>page.items.find(item=>item.id===id).run(),accept:value=>{field.value=value;return submit();},
    poll(){for(const [fn,ms] of [...jobs])if(ms===750)fn();}};
}

test('signed live arrivals preserve editing, search, filter, and selection after a status leaves the filter',async t=>{
  const ui=await keyboard(t),{group}=ui,{peer}=group;
  const remote=await createQStarPeer({venueId:group.id,name:'Ana'});
  const id=await peer.create('Corner cafe');
  await peer.connect(remote.id,()=>{});
  await peer.receive(remote.id,{kind:'presence',name:remote.name,head:0});
  const incoming=async title=>{
    const next=await remote.create(title);
    const entry=remote.snapshot().find(e=>e.body.id===next);
    await peer.receive(remote.id,{kind:'event',entry});
    ui.poll();
  };
  ui.poll();
  ui.press('search');
  const field=ui.field;
  await incoming('North cafe');
  assert.equal(ui.field,field);
  ui.accept('CAFE');
  ui.press('filter');ui.press('filter-open');
  assert.match(ui.page.description,/Open requests · “CAFE” · 1–2 of 2/);
  ui.press('task-'+id);
  await incoming('Corner cafe');
  assert.equal(ui.page.id,'qstar-task');
  assert(ui.page.description.includes(id));
  await ui.press('cancel');
  assert.match(ui.page.description,/cancelled/);
  ui.page.back();
  assert.match(ui.page.description,/Open requests · “CAFE” · 1–2 of 2/);
  ui.press('selected');
  assert(ui.page.description.includes(id));
  ui.page.back();
  ui.open();
  assert.match(ui.page.description,/Open requests · “CAFE”/);
  ui.press('clear');
  assert.match(ui.page.description,/All tasks · 1–3 of 3/);
  assert.deepEqual(peer.snapshot().filter(e=>e.body.actor===peer.id).map(e=>e.body.op),['create','cancel']);
});

// The first task on page two stays selected while another request arrives
// before page one. Both writes use the same live venue and real append queue.
async function queuedApproval(t,abort,reenter=false){
  t.mock.method(Date,'now',()=>50000);
  const errors=[],ui=await keyboard(t,error=>errors.push(error)),{group}=ui,{peer}=group;
  const driver=await createQStarPeer({venueId:group.id,name:'Driver'});
  const other=await createQStarPeer({venueId:group.id,name:'Other requester'});
  t.after(async()=>{await driver.close();await other.close();});
  await peer.tick();
  const ids=[];
  for(let i=1;i<=9;i++)ids.push(await peer.create('Parcel '+i));
  const target=ids.at(-1),wire=[],published=[];
  const drain=async()=>{
    while(wire.length){
      const [to,from,packet]=wire.shift();
      if(packet.kind==='batch')published.push(...packet.entries.map(e=>e.body));
      await to.receive(from,packet);
    }
  };
  await peer.connect(driver.id,packet=>wire.push([driver,peer.id,packet]));
  await driver.connect(peer.id,packet=>wire.push([peer,driver.id,packet]));
  await drain();await peer.tick();await drain();
  await driver.accept(target);await drain();
  const inserted=await other.create('Parcel from another owner');
  const replies=[];
  await peer.connect(other.id,packet=>replies.push(packet));
  await peer.receive(other.id,{kind:'presence',journal:1,name:other.name,head:1});
  await peer.receive(other.id,{kind:'inventory',start:0,head:1,ids:[inserted]});
  assert.deepEqual(replies.at(-1),{kind:'missing',start:0,ids:[inserted]});
  ui.poll();ui.press('search');ui.accept('Parcel');ui.press('next-tasks');
  ui.press('task-'+target);
  const before=ui.page,add=IDBObjectStore.prototype.add;
  let attempts=0;
  const appending=t.mock.method(IDBObjectStore.prototype,'add',function(row,...args){
    const request=add.call(this,row,...args);
    if(this.name==='events' && row.entry.body.op==='assign'){
      attempts++;
      if(abort)request.addEventListener('success',()=>this.transaction.abort());
    }
    return request;
  });
  const incoming=peer.receive(other.id,{kind:'batch',start:0,entries:other.snapshot()});
  const acting=ui.press('confirm');
  await incoming;ui.poll();
  assert.notEqual(ui.page,before);
  assert.ok(ui.page.description.includes(target));
  const second=ui.press('confirm');
  if(reenter){ui.page.back();ui.press('task-'+target);}
  const selectedPage=ui.page;
  await Promise.all([acting,second]);
  if(reenter)assert.equal(ui.page,selectedPage);
  appending.mock.restore();
  await drain();
  assert.equal(attempts,1);
  assert.equal(published.filter(e=>e.op==='assign').length,abort?0:1);
  assert.deepEqual(replies.at(-1),{kind:'missing',start:0,ids:[]});
  const actionVisible=ui.page.items.some(item=>item.id==='confirm');
  ui.page.back();
  assert.match(ui.page.description,/“Parcel” · 10–10 of 10/);
  assert.ok(ui.page.items.some(item=>item.id==='task-'+target && item.label.startsWith('Selected')));
  const saved=peer.snapshot();
  assert.equal(saved.filter(e=>e.body.id===inserted).length,1);
  await group.leave();
  const reopened=await openPickupGroup(group.id,'Depot','Rosa');
  try{
    assert.deepEqual(reopened.peer.snapshot(),saved);
    const selected=reopened.peer.state().tasks.find(task=>task.id===target);
    assert.equal(selected.status,abort?'accepted':'committing');
    assert.equal(selected.requester,peer.id);
    if(abort){
      assert.equal(selected.offer.to,driver.id);
      await reopened.peer.confirm(target,selected.offer.token);
      assert.equal(reopened.peer.snapshot().filter(e=>e.body.op==='assign').length,1);
    }
  }finally{await reopened.leave();}
  return {actionVisible,errors};
}

test('a journal refusal reaches the selected task after a signed insertion redraws the page',async t=>{
  const {actionVisible,errors}=await queuedApproval(t,true);
  assert.equal(actionVisible,true);
  assert.equal(errors.length,1);
  assert.match(errors[0],/transaction failed/);
});

test('a committed approval retires the confirmation action after a signed insertion redraws the page',async t=>{
  const {actionVisible,errors}=await queuedApproval(t,false);
  assert.deepEqual(errors,[]);
  assert.equal(actionVisible,false);
});

test('leaving and reselecting the same task retires the pending confirmation error',async t=>{
  const {errors}=await queuedApproval(t,true,true);
  assert.deepEqual(errors,[]);
});

test('offer expiry removes accept actions on a quiet task without writing or extending a lease',async t=>{
  let clock=50000;
  t.mock.method(Date,'now',()=>clock);
  const ui=await keyboard(t),{group}=ui,{peer}=group;
  const remote=await createQStarPeer({venueId:group.id,name:'Ana'});
  const id=await remote.create('Depot');
  await remote.connect(peer.id,()=>{});
  await remote.receive(peer.id,{kind:'presence',name:peer.name,head:0});
  await remote.tick();
  await peer.connect(remote.id,()=>{});
  for(const entry of remote.snapshot())await peer.receive(remote.id,{kind:'event',entry});
  ui.poll();
  ui.press('filter');ui.press('filter-incoming');ui.press('task-'+id);
  assert(ui.page.items.some(row=>row.id==='accept'));
  const before=peer.snapshot();
  clock=peer.state().tasks[0].offer.expiresAt;
  ui.poll();
  assert(!ui.page.items.some(row=>row.id==='accept'));
  ui.page.back();
  assert.match(ui.page.description,/Offers to accept · No matches/);
  assert.deepEqual(peer.snapshot(),before);
});
