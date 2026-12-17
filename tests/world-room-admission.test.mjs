import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {openWaitRoomCommands} from '../plate/wait-room-commands.js';
import {createWaitRoomPanel} from '../plate/wait-room-panel.js';
import {joinWorld,syncWorld,leaveWorld} from '../spacetimedb/src/world-service.mjs';
import {roomCommand} from '../spacetimedb/src/wait-rooms.mjs';

function table(key='id'){
  const rows=new Map(),save=row=>(rows.set(row[key],row),row);
  return {insert:save,iter:()=>rows.values(),[key]:{find:id=>rows.get(id),update:save,delete:id=>rows.delete(id)}};
}

function fixture(t){
  let now=1000,serial=0n,next=0;
  const sessions=table('sessionKey'),timers=new Map(),calls=[];
  const db={worldSeat:table(),worldProfile:table('key'),worldCatalog:table(),worldLink:table(),worldWaitRooms:table(),
    worldAdmission:{...sessions,insert:row=>sessions.insert({...row,serial:++serial})},
    globPlayer:table('owner'),currencyReceipt:table()};
  async function advance(ms=0){
    const end=now+ms;
    for(;;){
      const entry=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!entry || entry[1].at>end)break;
      const [key,event]=entry;
      now=event.at;timers.delete(key);event.fn();await settle();
    }
    now=end;
  }
  async function player(name){
    const actor={name,hold:null,notices:[]},profile=name.toLowerCase();
    db.globPlayer.insert({owner:profile,balance:10n});
    const browser=Object.assign(new EventTarget(),{
      location:new URL('http://127.0.0.1:3181/'),document:{cookie:''},performance:{now:()=>now},
      crypto:{randomUUID:()=>'00000000-0000-4000-8000-'+String(++next).padStart(12,'0')},
      setTimeout(fn,ms){timers.set(++next,{at:now+ms,fn});return next;},
      clearTimeout(id){timers.delete(id);},
      async fetch(url,{body}){
        const method=new URL(url).pathname.split('/').pop();
        if(method==='identity')return Response.json({token:'fixture'});
        const args=JSON.parse(body);
        const tx={db,env:{WAIT_ROOM_PLATE_TERMS:'{"units":2,"periodMs":60000}'},sender:{toHexString:()=>profile},
          timestamp:{microsSinceUnixEpoch:BigInt(now)*1000n}};
        const result={
          world_join:()=>joinWorld(db,profile,now,...args),
          world_leave:()=>leaveWorld(db,profile,now,...args),
          world_sync:()=>syncWorld(db,profile,now,...args),
          world_wait_room:()=>roomCommand(tx,...args)
        }[method]();
        const call={name,method,args,result};
        calls.push(call);
        if(actor.hold?.method===method){
          const gate=actor.hold;actor.hold=null;gate.call=call;await gate.promise;
        }
        return Response.json(JSON.stringify(result));
      }
    });
    const game=createPlateGame(null);game.start({mode:'play'});
    const world=createWorldPlay(game,()=>null,message=>actor.notices.push(message),browser),rooms=world.waitRooms;
    t.after(()=>world.disconnect());
    async function connect(){
      await world.join(name);await advance();
      assert.equal(world.status().connection,'connected');assert.ok(rooms.available());
    }
    await connect();
    return Object.assign(actor,{world,game,connect,rooms,
      view:()=>world.view(game.getState()),state:rooms.state,
      command:(op,roomId,fields={})=>rooms.command({op,roomId,...fields}),
      delay(method='world_wait_room'){return actor.hold={method,...Promise.withResolvers()};}});
  }
  const book=()=>JSON.parse(db.worldWaitRooms.id.find(1).book);
  return {db,player,advance,calls,book};
}

function keyboard(t,actor,roomId){
  let page,visit,observe;
  t.mock.method(globalThis,'setInterval',fn=>{observe=fn;return fn;});
  t.mock.method(globalThis,'clearInterval',fn=>{if(observe===fn)observe=null;});
  const ctx={world:actor.world,
    show(next){page?.onClose?.();page=next;visit={};},
    currentVisit(){const origin=visit;return ()=>origin===visit;},
    isPage:id=>page?.id===id,back(){},returnTo3D(){},toast(){},
    edit(label,initial,submit){ctx.show({id:'feature-text-entry',label,initial,submit});}
  };
  t.after(()=>page?.onClose?.());
  openWaitRoomCommands(ctx,roomId);
  return {ctx,tick:()=>observe?.(),get page(){return page;},action(id){const item=page.items.find(i=>i.id===id);assert.ok(item&&!item.disabled,id);return item.run;}};
}

// Inert controls keep the two public room interfaces on the same service.
function panel(t,actor,roomId){
  class Item {
    constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.value='';}
    setAttribute(k,v){this[k]=v;}
    removeAttribute(k){delete this[k];}
    addEventListener(k,fn){this[k]=fn;}
    add(node){this.append(node);}
    append(...items){for(const n of items){n.parentNode=this;this.children.push(n);}}
    replaceChildren(...items){this.children=[];this.append(...items);}
    get valueAsNumber(){return Number(this.value);}
  }
  const previous={document:globalThis.document,Option:globalThis.Option};
  globalThis.document={createElement:tag=>new Item(tag)};
  globalThis.Option=class extends Item{constructor(label,value){super('option');this.textContent=label;this.value=value;}};
  t.after(()=>{for(const [key,value] of Object.entries(previous))if(value===undefined)delete globalThis[key];else globalThis[key]=value;});
  const instance=createWaitRoomPanel(actor.world,roomId);
  const nodes=n=>[n,...n.children.flatMap(nodes)];
  function action(label){
    const item=nodes(instance.node).find(n=>n.tag==='button'&&n.textContent===label);
    assert.ok(item&&!item.disabled,'Missing '+label);return item.click;
  }
  return {...instance,action,nodes:()=>nodes(instance.node),get feedback(){return instance.node.children.at(-1).textContent;}};
}

for(const via of ['keyboard','panel']){
  test('an outdated '+via+' approval cannot admit a second request by the same guest',async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
    const created=await owner.command('create',null,{name:'Studio',admission:'approval'});
    const id=created.rooms[0].id;await f.advance(600);
    await guest.command('enter',id);await f.advance(600);
    const prior=owner.state(),row=prior.rooms.find(r=>r.id===id);
    const lobby=guest.state().currentId;
    const ui=via==='keyboard'?keyboard(t,owner,id):panel(t,owner,id);
    const button=via==='keyboard'?'admit-'+row.queue[0].id:'Admit Guest';
    const act=ui.action(button);
    await guest.command('cancel',id);await guest.command('enter',id);await f.advance(600);
    assert.equal(guest.state().currentId,lobby);
    const before=f.book().version;
    assert.ok(before>prior.version);
    const sent=f.calls.length;
    const error=await act().then(()=>null,e=>e);
    assert.equal(f.book().version,before);
    assert.equal(f.book().locations[row.queue[0].id],lobby);
    assert.equal(f.calls.length,sent);
    assert.match(error?.message??ui.feedback,/room changed/i);
    if(via==='keyboard')ui.tick();else ui.refresh();
    await ui.action(button)();await f.advance(600);
    assert.equal(guest.state().currentId,id);
    assert.equal(guest.state().waitingFor,null);
    assert.equal(f.book().version,before+1);
  });
}

test('a former Leave control cannot give up a new place in a nested waitlist',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),first=await f.player('Ada'),guest=await f.player('Guest');
  const study=(await owner.command('create',null,{name:'Study',admission:'approval',speech:'owner'})).rooms[0].id;
  await f.advance(600);
  const front=(await first.command('enter',study)).currentId;await f.advance(600);
  await owner.command('configure',front,{admission:'approval'});await f.advance(600);
  const deep=(await guest.command('enter',study)).currentId;await f.advance(600);
  assert.notEqual(deep,front);
  const p=panel(t,guest,study),leave=p.action('Leave '+guest.state().currentRoom.name);
  const guestId=owner.state().rooms.find(r=>r.id===front).queue[0].id;
  await owner.command('admit',front,{guestId});await f.advance(600);
  assert.equal(guest.state().currentId,front);
  await leave();
  assert.equal(guest.state().currentId,front);
  assert.equal(guest.state().waitingFor,study);
  assert.equal(f.book().locations[guestId],front);
  await owner.command('admit',study,{guestId});await f.advance(600);
  assert.equal(guest.state().currentId,study);
  assert.equal(guest.state().canSpeak,false);
  assert.equal(guest.state().waitingFor,null);
  assert.equal(guest.world.speak({kind:'text',text:'Only the owner can speak here.'}),false);
});

test('room membership, rules and direct occupants update on an already displayed interior',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Study'})).rooms[0].id;
  await owner.command('enter',id);await f.advance(600);
  const before=owner.view().map.waitRoom;
  assert.equal(before.occupancy,1);
  await guest.command('enter',id);await f.advance(600);
  const current=owner.state().currentRoom;
  assert.deepEqual(current.members.map(m=>m.name),['Owner','Guest']);
  assert.deepEqual(owner.view().map.waitRoom,current);
  await owner.command('configure',id,{speech:'owner',visibility:'members'});await f.advance(600);
  assert.equal(guest.state().canSpeak,false);
  assert.deepEqual(owner.view().map.waitRoom,owner.state().currentRoom);
  await guest.command('leave',id);await f.advance(600);
  assert.deepEqual(owner.view().map.waitRoom.members.map(m=>m.name),['Owner']);
  const outside=guest.state().rooms.find(room=>room.id===id);
  assert.equal(outside.canView,false);
  assert.equal(outside.members,undefined);
  assert.equal(outside.occupancy,null);
});

test('nearby controls immediately drop the previous room on leave and quick return',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
  await owner.command('enter',id);await f.advance(600);
  await guest.command('enter',id);await f.advance(600);
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Guest']);
  await owner.command('leave',id);
  assert.equal(owner.world.peerCount,0);
  assert.deepEqual(owner.world.visibilityPeers,[]);
  await owner.command('enter',id);
  assert.equal(owner.view().peers.some(p=>p.name==='Guest'),false);
  await f.advance(600);
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Guest']);
});

for(const full of [false,true]){
  test('an older '+(full?'full':'partial')+' movement reply cannot relabel an admitted player',async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
    const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
    if(!full)await f.advance(600);
    const sync=guest.delay('world_sync');await f.advance(600);
    assert.equal(Boolean(sync.call.result.frame.waitRooms),full);
    if(full)await assert.rejects(guest.command('enter',id),/room changed/i);
    const admitted=await guest.command('enter',id);
    assert.equal(admitted.currentId,id);
    sync.resolve();await settle();
    assert.equal(guest.state().currentId,id);
    assert.equal(guest.world.frame.waitRoomId,id);
    assert.equal(guest.world.frame.waitRoomVersion,admitted.version);
    assert.deepEqual(guest.world.frame.waitRooms,admitted);
    assert.equal(guest.world.peerCount,0);
    assert.equal(guest.world.status().connection,'connected');
    await f.advance(600);
    assert.equal(guest.world.frame.waitRoomId,id);
  });
}

test('a delayed room receipt does not replace a newer keyboard draft',async t=>{
  const f=fixture(t),owner=await f.player('Owner');
  const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
  const keys=keyboard(t,owner,id),gate=owner.delay();
  const entering=keys.action('enter')();await settle();
  keys.action('directory')();keys.action('create-open')();
  const draft=keys.page;assert.equal(draft.id,'feature-text-entry');
  gate.resolve();await entering;
  assert.equal(owner.state().currentId,id);
  assert.equal(keys.page,draft);
});

for(const change of ['replacement seat','admission','new selection']){
  test('a prior price cannot block the next panel action after '+change,async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
    const admission=change==='admission'?'approval':'open';
    const id=(await owner.command('create',null,{name:'Studio',admission})).rooms[0].id;
    const other=(await owner.command('create',null,{name:'Studio B'})).rooms[1].id;
    await f.advance(600);
    if(change==='admission'){await guest.command('enter',id);await f.advance(600);}
    const p=panel(t,guest,id),gate=guest.delay();
    const old=p.action('Get 3D plate subscription price')();await settle();
    if(change==='replacement seat'){
      guest.world.disconnect();await guest.connect();
    }else if(change==='admission'){
      const guestId=owner.state().rooms.find(r=>r.id===id).queue[0].id;
      await owner.command('admit',id,{guestId});await f.advance(600);
      assert.equal(guest.state().currentId,id);
    }else{
      const list=p.nodes().find(n=>n['aria-label']==='Choose a room');
      list.value=other;list.change();
    }
    p.refresh();
    const next=guest.delay();
    const fresh=p.action(change==='admission'?'Leave Studio':'Enter room')();await settle();
    gate.resolve();await old;
    assert.equal(p.feedback,'');
    assert.equal(p.node['aria-busy'],'true');
    assert.equal(next.call?.method,'world_wait_room');
    next.resolve();await fresh;
    assert.equal(guest.state().currentId,change==='admission'?null:change==='new selection'?other:id);
    assert.equal(p.node['aria-busy'],undefined);
    assert.equal(f.db.globPlayer.owner.find('guest').balance,10n);
  });
}

test('a delayed price cannot open a payment page in a different room',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Studio',admission:'approval'})).rooms[0].id;
  await f.advance(600);await guest.command('enter',id);await f.advance(600);
  const keys=keyboard(t,guest,id),gate=guest.delay();
  const quote=keys.action('quote')();await settle();
  const guestId=owner.state().rooms.find(r=>r.id===id).queue[0].id;
  await owner.command('admit',id,{guestId});await f.advance(600);
  gate.resolve();const error=await quote.then(()=>null,e=>e);
  assert.equal(guest.state().currentId,id);
  assert.notEqual(keys.page.id,'wait-plate-quote');
  assert.match(error?.message,/room changed/i);
  assert.equal(f.db.globPlayer.owner.find('guest').balance,10n);
});

test('a price already shown in the waiting room is retired on admission',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Studio',admission:'approval'})).rooms[0].id;
  await f.advance(600);await guest.command('enter',id);await f.advance(600);
  const p=panel(t,guest,id);
  await p.action('Get 3D plate subscription price')();
  const pay=p.action('Pay 2 Gravy Globs for 1 minute');
  const guestId=owner.state().rooms.find(r=>r.id===id).queue[0].id;
  await owner.command('admit',id,{guestId});await f.advance(600);
  assert.equal(guest.state().currentId,id);p.refresh();
  assert.equal(p.nodes().some(n=>n.textContent.startsWith('Pay 2 Gravy Globs')),false);
  await pay();
  assert.equal(f.db.globPlayer.owner.find('guest').balance,10n);
  assert.equal([...f.db.currencyReceipt.iter()].length,0);
  await p.action('Get 3D plate subscription price')();
  await p.action('Pay 2 Gravy Globs for 1 minute')();
  assert.equal(f.db.globPlayer.owner.find('guest').balance,8n);
  assert.equal([...f.db.currencyReceipt.iter()].length,1);
  assert.equal(guest.view().map.waitRoom.plateSubscription.active,true);
});

for(const op of ['remove','configure']){
  test('an old owner '+op+' cannot change the same room in a replacement session',async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
    const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
    await f.advance(600);
    const p=panel(t,owner,id);
    const form=p.nodes().find(n=>n.tag==='form' && n.children.some(child=>child.textContent==='Save room settings'));
    const remove=p.action('Remove empty room');
    p.nodes().find(n=>n['aria-label']==='Capacity (0 = unlimited)').value='9';
    const before=f.book();
    owner.world.disconnect();await owner.connect();p.refresh();
    assert.deepEqual(f.book(),before);
    if(op==='remove')await remove();else await form.onsubmit({preventDefault(){}});
    assert.deepEqual(f.book(),before);
  });
}
test('a settings form held across fresh owner rule updates does not undo them',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
  await f.advance(600);
  const p=panel(t,owner,id);
  const form=p.nodes().find(n=>n.tag==='form' && n.children.some(child=>child.textContent==='Save room settings'));
  const capacity=p.nodes().find(n=>n['aria-label']==='Capacity (0 = unlimited)');capacity.value='7';
  await owner.command('configure',id,{speech:'owner',visibility:'members'});p.refresh();
  const before=f.book();
  await form.onsubmit({preventDefault(){}});
  assert.deepEqual(f.book(),before);
});

test('a capacity draft cannot overwrite a newer owner decision about capacity',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
  const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
  await f.advance(600);
  const keys=keyboard(t,owner,id);
  keys.action('settings')();keys.action('capacity')();
  await owner.command('configure',id,{capacity:1});await f.advance(600);
  const before=f.book();
  const error=await keys.page.submit('7').then(()=>null,e=>e);
  assert.deepEqual(f.book(),before);
  assert.match(error?.message,/room changed/i);
  assert.equal(guest.state().rooms[0].capacity,1);
});

for(const op of ['create','capacity']){
  test('the '+op+' draft survives routine changes to the waiting list',async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest');
    const id=(await owner.command('create',null,{name:'Studio',admission:'approval'})).rooms[0].id;
    await f.advance(600);
    const keys=keyboard(t,owner,op==='create'?null:id);
    if(op==='create')keys.action('create-open')();
    else{keys.action('settings')();keys.action('capacity')();}
    assert.equal(keys.page.id,'feature-text-entry');
    await guest.command('enter',id);await f.advance(600);
    await keys.page.submit(op==='create'?'Studio B':'7');
    assert.equal(keys.page.id,'wait-room');
    assert.equal(owner.state().rooms.find(r=>r.id===id).queue.length,1);
    if(op==='create')assert.ok(owner.state().rooms.some(r=>r.name==='Studio B'));
    else assert.equal(owner.state().rooms.find(r=>r.id===id).capacity,7);
  });
}

for(const move of ['leave','private child entry','disconnect']){
  test('same-room peer list drops just the departed seat on '+move,async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest'),third=await f.player('Third');
    const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
    await owner.command('enter',id);await f.advance(600);
    await guest.command('enter',id);await f.advance(600);
    await third.command('enter',id);await f.advance(600);
    const child=(await guest.command('create',null,{name:'Private',visibility:'members'})).rooms.find(r=>r.name==='Private').id;
    await f.advance(600);
    assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name).sort(),['Guest','Third']);
    if(move==='leave')await guest.command('leave',id);
    else if(move==='disconnect'){guest.world.disconnect();await settle();}
    else await guest.command('enter',child);
    await assert.rejects(owner.command('configure',id,{capacity:9}),/room changed/i);
    assert.deepEqual(owner.state().currentRoom.members.map(r=>r.name).sort(),['Owner','Third']);
    assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
    assert.equal(owner.world.frame.peers.some(p=>p.name==='Guest'),false);
    assert.equal(owner.world.peerCount,1);
    assert.equal(owner.view().peers.some(p=>p.name==='Guest'),false);
    await f.advance(600);
    assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
  });
}

for(const full of [false,true]){
  test('a held '+(full?'full':'partial')+' same-room poll cannot erase a remaining peer',async t=>{
    const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest'),third=await f.player('Third');
    const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
    await owner.command('enter',id);await f.advance(600);
    await guest.command('enter',id);await f.advance(600);
    await third.command('enter',id);await f.advance(600);
    if(full)await guest.command('create',null,{name:'Child'});
    const gate=owner.delay('world_sync');await f.advance(600);
    assert.equal(Boolean(gate.call.result.frame.waitRooms),full);
    await guest.command('leave',id);
    await assert.rejects(owner.command('configure',id,{capacity:9}),/room changed/i);
    assert.deepEqual(owner.state().currentRoom.members.map(r=>r.name).sort(),['Owner','Third']);
    gate.resolve();await settle();
    assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
    assert.equal(owner.world.peerCount,1);
    assert.equal(owner.view().peers.some(p=>p.name==='Guest'),false);
    await f.advance(600);
    assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
  });
}

test('returning to an interior does not bring back a pose from before departure',async t=>{
  const f=fixture(t),owner=await f.player('Owner'),guest=await f.player('Guest'),third=await f.player('Third');
  const id=(await owner.command('create',null,{name:'Studio'})).rooms[0].id;
  await owner.command('enter',id);await f.advance(600);
  await guest.command('enter',id);await f.advance(600);
  await third.command('enter',id);await f.advance(600);
  const gate=owner.delay('world_sync');await f.advance(600);
  assert.equal(gate.call.result.frame.waitRoomId,id);
  await guest.command('leave',id);
  await assert.rejects(owner.command('configure',id,{capacity:9}),/room changed/i);
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
  await guest.command('enter',id);
  await assert.rejects(owner.command('configure',id,{capacity:9}),/room changed/i);
  assert.deepEqual(owner.state().currentRoom.members.map(p=>p.name),['Owner','Guest','Third']);
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
  gate.resolve();await settle();
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name),['Third']);
  await f.advance(600);
  assert.deepEqual(owner.world.visibilityPeers.map(p=>p.name).sort(),['Guest','Third']);
});
test('ordinary name-only admission tells the player when their native World seat is live',async t=>{
  const f=fixture(t),player=await f.player('Visitor');
  assert.equal(player.notices[0],'Joining the game server…');
  assert.equal(player.notices.includes('Waiting for the first server acknowledgement…'),true);
  assert.equal(player.notices.filter(s=>s==='Visitor · Online').length,1);
  const before=player.notices.length;
  await f.advance(2000);
  assert.equal(player.notices.slice(before).includes('Visitor · Online'),false);
});

test('World admission and movement show only the acknowledged neighbor',async t=>{
  const f=fixture(t),visitor=await f.player('Visitor');
  assert.deepEqual(visitor.view().peers??[],[]);
  const neighbor=await f.player('Neighbor');
  await f.advance(600);
  const joins=f.calls.filter(c=>c.method==='world_join').map(c=>c.result);
  const [first,second]=joins;
  for(const {frame,admissionPose} of joins){
    const {x,y,z}=frame.actor;
    assert.deepEqual({x,y,z},admissionPose);
  }
  assert.deepEqual(neighbor.view().peers.map(p=>p.id),[first.id]);
  const before=visitor.view().peers;
  assert.deepEqual(before.map(p=>p.id),[second.id]);
  neighbor.game.press('right');neighbor.game.step(18);neighbor.game.press('right',false);neighbor.game.step(5);
  await f.advance(600);
  const after=visitor.view().peers;
  assert.deepEqual(after.map(p=>p.id),[second.id]);
  assert.ok(after[0].x>before[0].x);
  for(const {method,result} of f.calls)if(method==='world_join'||method==='world_sync')
    assert.equal(Object.hasOwn(result.frame,'bot'),false);
});
