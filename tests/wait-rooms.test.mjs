import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {emptyWaitRooms,changeWaitRoom,waitRoomView,pruneWaitRooms,createDeviceWaitRooms} from '../plate/wait-rooms.js';
import {roomCommand,readWaitBook,speechSeats} from '../spacetimedb/src/wait-rooms.mjs';
import {peerDiscovery,signalWorldPeer} from '../spacetimedb/src/world/peer-rendezvous.mjs';
import {createWorldSeat} from '../spacetimedb/src/world/authority.mjs';

const anchor={x:1200,y:0,z:100};
const actor=id=>({id,owner:id,name:'Player '+id,anchor});
test('approval, conditional entry, co-located speech, and an independent waitlist inside the waitlist',()=>{
  const b=emptyWaitRooms(),host=actor('host'),a=actor('a'),d=actor('d'),e=actor('e');
  const act=(who,op,fields={})=>changeWaitRoom(b,who,{op,...fields});
  act(host,'create',{name:'Archive',capacity:1,admission:'approval',visibility:'members',speech:'owner'});
  const room=b.rooms[0].id;
  assert.throws(()=>act({...a,anchor:{...anchor,x:4200}},'enter',{roomId:room}),/three metres/);
  assert.equal(waitRoomView(b,a).rooms[0].canView,false);
  act(a,'enter',{roomId:room});const lobby=b.locations.a;
  assert.equal(waitRoomView(b,a).waitingFor,room);
  act(host,'configure',{roomId:lobby,capacity:1});
  act(d,'enter',{roomId:room});const deeper=b.locations.d;
  assert.notEqual(lobby,deeper);
  assert.equal(waitRoomView(b,d).waitingFor,lobby);
  act(e,'enter',{roomId:room});
  assert.throws(()=>act(d,'admit',{roomId:room,guestId:e.id}),/owner/);
  act(host,'prioritize',{roomId:room,guestId:e.id});
  act(host,'admit',{roomId:room,guestId:a.id});
  assert.equal(b.locations.a,room);
  assert.equal(waitRoomView(b,a).canSpeak,false);
  assert.equal(b.locations.d,lobby);
  assert.deepEqual(b.rooms[0].queue.map(g=>g.id),['e','d']);
  act(host,'configure',{roomId:room,admission:'open'});
  pruneWaitRooms(b,new Set(['host','d','e']));
  assert.equal(b.locations.e,room);
  assert.equal(waitRoomView(b,e).waitingFor,null);
});

test('the solo room, its child, rules and position survive a fresh browser session',async()=>{
  const store=new Map(),browser={localStorage:{getItem:key=>store.get(key),setItem:(key,value)=>store.set(key,value)}};
  const solo=createDeviceWaitRooms(browser,()=>anchor);
  let view=await solo.command({op:'create',name:'Booth',visibility:'members'});
  const parent=view.rooms[0].id;
  await solo.command({op:'enter',roomId:parent});
  view=await solo.command({op:'create',name:'Desk'});
  const child=view.rooms.find(r=>r.parentId===parent);
  await solo.command({op:'enter',roomId:child.id});
  const next=createDeviceWaitRooms(browser,()=>anchor);
  assert.equal(next.state().currentId,child.id);
  assert.equal((await next.command({op:'leave',roomId:child.id})).currentId,parent);
  assert.equal(next.state().currentRoom.visibility,'members');
});

function table(){
  const store=new Map();
  return {iter:()=>store.values(),id:{find:k=>store.get(k),update:r=>store.set(r.id,r),delete:k=>store.delete(k)},insert:r=>store.set(r.id,r)};
}
test('authenticated host projects room speech and active membership, revokes cross-room grants and rejects stale admission',()=>{
  const session=randomUUID(),now=1000,ids=[1,2,3].map(i=>i.toString(16).padStart(16,'0'));
  const db={worldWaitRooms:table(),worldPeerLink:table(),worldSeat:table(),worldAdmission:{sessionKey:{find:k=>{
    const [id,nonce]=k.split('/');
    return ids.includes(id)&&nonce===session?{serial:BigInt('0x'+id)}:null;
  }}}};
  for(const id of ids){
    const seat=createWorldSeat(id,id,now,anchor);seat.spatialWhisper=seat.chatEntries=1;
    db.worldSeat.insert({id,profileKey:'profile-'+id,body:JSON.stringify(seat)});
  }
  const tx=(id,t=now)=>({db,timestamp:{microsSinceUnixEpoch:BigInt(t)*1000n},sender:{toHexString:()=>id}});
  const command=(who,p,t=now)=>roomCommand(tx(who,t),session,JSON.stringify({version:db.worldWaitRooms.id.find(1)?JSON.parse(db.worldWaitRooms.id.find(1).book).version:0,...p}));
  const [host,guest,outside]=ids;
  const room=command(host,{op:'create',name:'Green Room',speech:'owner'}).view.rooms[0].id;
  command(host,{op:'enter',roomId:room});command(guest,{op:'enter',roomId:room});
  const publicView=command(outside,{op:'enter',roomId:room,version:0}).view;
  assert.equal(publicView.currentId,null);
  assert.deepEqual(publicView.rooms[0].members.map(member=>member.id),[host,guest]);
  command(host,{op:'configure',roomId:room,visibility:'members'});
  const restricted=command(outside,{op:'enter',roomId:room,version:0}).view.rooms[0];
  assert.equal(restricted.canView,false);assert.equal(restricted.members,undefined);
  assert.equal(command(outside,{op:'enter',roomId:room,version:0}).stale,true);
  const view=who=>{
    const seats=Array.from(db.worldSeat.iter(),r=>JSON.parse(r.body));
    const speakers=speechSeats(db,readWaitBook(db,seats),seats);
    return peerDiscovery(db,speakers.find(s=>s.id===who),speakers,now);
  };
  const speak=(who,op,id,rest={})=>signalWorldPeer(db,who,now,session,JSON.stringify({op,id,...rest}));
  assert.equal(view(guest).localSpeech,false);assert.equal(view(outside).peers.length,0);
  assert.equal(speak(guest,'speakHere',randomUUID()).status,409);
  assert.equal(speak(host,'invite',randomUUID(),{kind:'visit',peer:outside}).status,409);
  const invite=randomUUID(),eventId=randomUUID();
  assert.equal(speak(host,'invite',invite,{kind:'visit',peer:guest}).ok,true);
  assert.equal(speak(guest,'accept',invite).ok,true);
  const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
  speak(host,'offer',invite,{sdp});speak(guest,'answer',invite,{sdp});speak(host,'open',invite);
  assert.deepEqual(speak(host,'utter',invite,{eventId}).listeners,[invite]);
  assert.equal(view(guest).whisperGrants.length,1);
  command(guest,{op:'leave',roomId:room});
  assert.equal(view(guest).whisperGrants.length,0);assert.equal(view(guest).links.length,0);
  assert.equal(command(guest,{op:'enter',roomId:room},now+30001).status,401);
});
