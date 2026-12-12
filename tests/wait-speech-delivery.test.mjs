import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {setImmediate as settle} from 'node:timers/promises';
import {readNetworkReceipts} from '../plate/network-receipts.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {worldToPlate} from '../plate/world-coordinates.js';
import {changeWaitRoom,emptyWaitRooms} from '../plate/wait-rooms.js';
import {openWaitSpeechCommands} from '../plate/wait-speech-commands.js';
import {createWorldSeat} from '../spacetimedb/src/world/authority.mjs';
import {roomCommand,speechSeats,waitFrame} from '../spacetimedb/src/wait-rooms.mjs';
import {peerDiscovery,signalWorldPeer,WHISPER_HEARING_RADIUS_MM as radius} from '../spacetimedb/src/world/peer-rendezvous.mjs';

const [speaker,owner,witness]=[1,2,3].map(n=>String(n).padStart(16,'0'));
const origin={x:0,y:0,z:0},sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
function table(){
  const rows=new Map(),put=row=>rows.set(row.id,row);
  return {iter:()=>rows.values(),insert:put,id:{find:id=>rows.get(id),update:put,delete:id=>rows.delete(id)}};
}

// Real review, World speech bridge, grant and room receipt code. Only memory
// tables, synthetic procedure responses, a manual clock and counting channels.
async function booth(t,{whisper=false,legacy=false,member=true,x=radius,unavailable=false,oldChat=false,alone=false,script='throw Error("inert")'}={}){
  const now=10,visit=randomUUID(),book=emptyWaitRooms(),data=new Map(),packets=[],grants=[],signals=[];
  let session=randomUUID(),input,page,submit,hold,lastGrant,clock=0,serial=0;
  const db={worldPeerLink:table(),worldWaitRooms:table(),worldSeat:table(),
    worldAdmission:{sessionKey:{find:key=>key.endsWith('/'+session)?{serial:BigInt('0x'+key.slice(0,16))}:null}}};
  const change=(id,cmd)=>{
    changeWaitRoom(book,{id,owner:id,name:id,anchor:origin},cmd);
    db.worldWaitRooms.id.update({id:1,book:JSON.stringify(book)});
  };
  change(owner,{op:'create',name:'Booth'});
  const roomId=book.rooms[0].id;
  for(const id of [speaker,owner,witness]){
    const seat=createWorldSeat(id,id,now,origin);
    seat.spatialWhisper=id===witness&&unavailable?0:1;
    seat.chatEntries=id===witness&&oldChat?0:1;
    if(id===owner&&alone)seat.actor.x=radius;
    db.worldSeat.insert({id,profileKey:id,body:JSON.stringify(seat)});
    if(member||id!==witness)change(id,{op:'enter',roomId});
  }
  const move=position=>{
    const row=db.worldSeat.id.find(witness),seat=JSON.parse(row.body);
    seat.actor.x=position;db.worldSeat.id.update({...row,body:JSON.stringify(seat)});
  };
  move(x);
  const host=(id,cmd)=>signalWorldPeer(db,id,now,session,JSON.stringify(cmd));
  if(whisper){
    assert.ok(host(speaker,{op:'invite',kind:'visit',peer:owner,id:visit}).ok);
    assert.ok(host(owner,{op:'accept',id:visit}).ok);
  }
  function frame(){
    const seats=Array.from(db.worldSeat.iter(),row=>JSON.parse(row.body)),players=speechSeats(db,book,seats);
    const nearbyPeers=peerDiscovery(db,players[0],players,now);
    if(legacy)delete nearbyPeers.localEarshot;
    return {tick:1,app:{room:'world'},actor:origin,waitRoomId:roomId,waitRoomVersion:book.version,
      waitRooms:waitFrame(db,book,seats[0],seats),nearbyPeers};
  }
  class Counter{
    iceGatheringState='complete';
    createDataChannel(label){
      return {label,readyState:'open',bufferedAmount:0,close(){},send:body=>packets.push(JSON.parse(body))};
    }
    async createOffer(){return {sdp};}
    async setLocalDescription(value){this.localDescription=value;}
    close(){}
  }
  const timers=new Map(),reply=value=>Response.json(JSON.stringify(value));
  async function advance(ms){
    const end=clock+ms;
    for(;;){
      const row=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!row||row[1].at>end){clock=end;return;}
      const [id,event]=row;timers.delete(id);clock=event.at;event.fn();await settle();
    }
  }
  const browser=Object.assign(new EventTarget(),{
    location:new URL('https://fixture.invalid'),document:{cookie:'',createElement:()=>input={click(){}}},
    performance:{now:()=>clock},crypto:{randomUUID},RTCPeerConnection:Counter,
    localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
    setTimeout(fn,ms){timers.set(++serial,{fn,at:clock+ms});return serial;},
    clearTimeout:id=>timers.delete(id),clearInterval(){},
    async fetch(url,init){
      assert.equal(new URL(url).hostname,'db.invalid');
      const action=new URL(url).pathname.split('/').pop();
      if(action==='identity')return Response.json({token:'fixture'});
      const [token,value]=JSON.parse(init.body);
      if(action==='world_join'){
        session=value;
        return reply({id:speaker,courtyardPose:1,admissionPose:origin,frame:frame(),
          catalog:{version:0,linkPlates:[],support:{halo:0,gears:0}}});
      }
      assert.equal(token,session);
      if(action==='world_leave')return reply({ok:true});
      if(action==='world_sync')return reply({accepted:JSON.parse(value).seq,frame:frame()});
      if(action==='world_wait_room')return reply(roomCommand({db,sender:{toHexString:()=>speaker},
        timestamp:{microsSinceUnixEpoch:BigInt(now)*1000n}},session,value));
      assert.equal(action,'world_peer_signal');
      const cmd=JSON.parse(value);signals.push(cmd.op);
      if(cmd.op==='utter'&&hold?.when==='before')await hold.promise;
      const result=host(speaker,cmd);
      if(cmd.op==='speakHere'&&hold?.when==='opening')await hold.promise;
      if(cmd.op==='offer'){
        const receiver=cmd.id===visit?owner:cmd.id.split('/')[1];
        assert.ok(host(receiver,{op:'answer',id:cmd.id,sdp}).ok);
        assert.ok(host(speaker,{op:'open',id:cmd.id}).ok);
      }
      if(cmd.op==='utter'&&result.ok){
        lastGrant=cmd;grants.push(result);
        if(hold?.when==='after')await hold.promise;
      }
      return reply(result);
    }
  });
  data.set('max.world.shared-host.v1',JSON.stringify({server:'https://db.invalid',database:'test'}));
  const game=createPlateGame(null);game.start({mode:'play'});game.placeActor(worldToPlate(0,0,0));
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  t.after(()=>{world.disconnect();game.destroy();});
  await world.join('Speaker');await advance(1200);
  assert.ok(world.live()&&world.waitRooms.scope());
  const ctx={world,browser,show:p=>page=p,toast(){},edit:(label,initial,accept)=>submit=accept,
    currentVisit(){const shown=page;return ()=>shown===page;}};
  const press=id=>{const button=page.items.find(row=>row.id===id);assert.ok(button&&!button.disabled,id);return button.run();};
  const open=()=>{
    openWaitSpeechCommands(ctx,()=>{page=null;});
    if(whisper){press('visits');press('speak-'+visit);}
  };
  const kind=whisper?'script':'audio',review=()=>{open();press('review-'+kind);};
  const links=()=>Array.from(db.worldPeerLink.iter(),row=>row.id);
  const prior=links(),count=signals.length;
  open();
  if(whisper){press('script');submit(script);}
  else{
    press('audio-file');
    input.files=[{name:'synthetic.wav',type:'audio/wav',size:3,arrayBuffer:async()=>Uint8Array.of(1,2,3).buffer}];
    await input.onchange();
  }
  review();
  assert.equal(signals.length,count);assert.deepEqual(links(),prior);assert.equal(packets.length,0);
  assert.ok(!('localEarshot' in world.peerSession.state()));
  assert.ok(!page.description.includes(witness));
  const key=[...data.keys()].find(k=>k.startsWith('max.wait.speech.')),saved=data.get(key);
  assert.equal(JSON.parse(saved).kind,kind);
  const send=()=>press('send');
  async function paused(when){
    hold={...Promise.withResolvers(),when};
    let error;
    const pending=send().catch(e=>{error=e;});await settle();await advance(1800);
    assert.equal(packets.length,0);assert.equal(grants.length,when==='after'?1:0);
    assert.equal(signals.includes('utter'),when!=='opening');
    return async pattern=>{
      hold.resolve();hold=null;await pending;
      assert.match(error?.message??'',pattern);assert.equal(packets.length,0);
      assert.equal(world.chatLog().length,0);assert.equal(data.get(key),saved);
    };
  }
  async function deliver(expected){
    const pending=send();await settle();await advance(2400);await pending;
    assert.equal(packets.length,expected);assert.equal(world.chatLog().length,1);
    assert.equal(data.has(key),false);
  }
  async function mute(){
    change(owner,{op:'configure',roomId,speech:'owner'});
    await assert.rejects(world.waitRooms.command({op:'leave',roomId}),/room changed/);
    assert.equal(world.waitRooms.state().canSpeak,false);
  }
  return {browser,advance,move,mute,deliver,paused,send,review,world,packets,grants,signals,replay:()=>host(speaker,lastGrant),
    admit:()=>change(witness,{op:'enter',roomId}),cancel:()=>page.back()};
}

test('a reviewed multipart script encodes once per part and meters every approved listener separately',async t=>{
  const s=await booth(t,{whisper:true,x:0,script:'Δ'.repeat(9000)});
  const encoded=[],encode=TextEncoder.prototype.encode;
  t.mock.method(TextEncoder.prototype,'encode',function(value){
    const data=encode.call(this,value);
    if(typeof value==='string' && value.startsWith('{"t":"entry-part",'))encoded.push(data.byteLength);
    return data;
  });
  await s.deliver(4);
  assert.equal(s.grants[0].listeners.length,2);
  assert.deepEqual(s.packets.map(p=>p.index),[0,1,0,1]);
  assert.deepEqual(s.packets.slice(0,2),s.packets.slice(2));
  const lengths=s.packets.map(p=>Buffer.byteLength(JSON.stringify(p)));
  assert.deepEqual(encoded,lengths.slice(0,2));
  const {rows}=await readNetworkReceipts(s.browser,{limit:200});
  const sent=rows.filter(row=>row.transport==='p2p' && row.operation==='entry-part');
  assert.equal(sent.length,4);
  assert.ok(sent.every(row=>row.outcome==='sent' && row.responseBytes===0));
  assert.deepEqual(sent.map(row=>row.requestBytes).sort((a,b)=>a-b),lengths.sort((a,b)=>a-b));
});

for(const whisper of [true,false]){
  const kind=whisper?'whisper script':'local audio';
  test(kind+' refuses a new member before the first packet and accepts deliberate review',async t=>{
    const s=await booth(t,{whisper,member:false,x:0});
    const finish=await s.paused('before');
    s.admit();await s.advance(1400);await finish(/Audience changed/);
    s.review();await s.deliver(2);
  });
  test(kind+' refuses a room mute even before the next peer update',async t=>{
    const s=await booth(t,{whisper}),finish=await s.paused('after');
    await s.mute();
    assert.ok(s.world.peerSession.state()[whisper?'canSpeak':'localSpeech']);
    await finish(/permission/);
  });
  test(kind+' notices entry into earshot while the visible list stays the same',async t=>{
    const s=await booth(t,{whisper}),finish=await s.paused('before');
    const prior=s.world.peerSession.state().peers;
    s.move(radius-1);await s.advance(1400);
    assert.deepEqual(s.world.peerSession.state().peers,prior);
    await finish(/Audience changed/);
  });
  test(kind+' checks the actual grant when a departure has yet to reach discovery',async t=>{
    const s=await booth(t,{whisper,x:radius-1}),finish=await s.paused('before');
    s.move(radius);
    await finish(/Audience changed/);
    assert.equal(s.grants.at(-1).listeners.length,1);
  });
}
test('a whisper review detects a closer listener before requesting a grant',async t=>{
  const s=await booth(t,{whisper:true});
  s.move(radius-1);await s.advance(1400);
  await assert.rejects(s.send(),/Audience changed/);
  assert.ok(!s.signals.includes('utter'));
  assert.equal(s.packets.length,0);
});
test('a retired review cannot release already granted audio',async t=>{
  const s=await booth(t),finish=await s.paused('after');
  s.cancel();await finish(/review ended/);
});
test('a first local review is read-only and permits unchanged listeners including an unavailable legacy seat',async t=>{
  const s=await booth(t,{x:0,unavailable:true});
  assert.equal(s.signals.length,0);
  await s.deliver(1);
  assert.equal(s.grants[0].unavailableListeners,1);
  assert.equal(s.signals.filter(op=>op==='speakHere').length,1);
});
test('a host without the optional local revision still supports a valid first send',async t=>{
  const s=await booth(t,{legacy:true});
  await s.deliver(1);
});

test('a departed hearing link in an in-flight reply still asks for review',async t=>{
  const s=await booth(t,{whisper:true,x:radius-1}),finish=await s.paused('after');
  s.move(radius);await s.advance(1400);
  await finish(/Audience changed/);
});
test('an unexpected older listener requires review before any audio encoding error',async t=>{
  const s=await booth(t,{oldChat:true}),finish=await s.paused('before');
  s.move(radius-1);await s.advance(1400);
  await finish(/Audience changed/);
});
test('cancel during local setup prevents a later utterance request',async t=>{
  const s=await booth(t),finish=await s.paused('opening');
  s.cancel();await finish(/review ended/);
  assert.ok(!s.signals.includes('utter'));
});
test('a declined grant keeps the audio draft without transmission or a local echo',async t=>{
  const s=await booth(t),finish=await s.paused('before');
  await s.mute();await finish(/invitation ended|permission/);
  assert.equal(s.grants.length,0);
});
test('the original local receipt replays unchanged after a listener leaves',async t=>{
  const s=await booth(t,{x:radius-1});
  await s.deliver(2);s.move(radius);
  assert.deepEqual(s.replay(),s.grants[0]);
  assert.equal(s.packets.length,2);
});
test('zero listeners still allow the explicit local echo',async t=>{
  const s=await booth(t,{alone:true});
  await s.deliver(0);
});
test('legacy local discovery still requires a fresh review for changed room membership',async t=>{
  const s=await booth(t,{legacy:true,member:false,x:0}),finish=await s.paused('before');
  s.admit();await s.advance(1400);await finish(/Audience changed/);
});

test('a first local review rejects a changed earshot without opening a speech session',async t=>{
  const s=await booth(t);
  s.move(radius-1);await s.advance(1400);
  // Drain a mistaken grant attempt too, so a regression fails instead of
  // leaving the simulated connection stalled on its own clock.
  const rejected=assert.rejects(s.send(),/Audience changed/);
  await settle();await s.advance(1800);await rejected;
  assert.equal(s.signals.length,0);
  s.review();await s.deliver(2);
  assert.deepEqual(JSON.parse(s.packets[0].data),{kind:'audio',text:'synthetic.wav',mime:'audio/wav',data:'AQID'});
});
test('cancel while the first audience connects stops authorization retries',async t=>{
  const s=await booth(t);
  const result=assert.rejects(s.send(),/review ended/);
  await settle();s.cancel();await s.advance(1800);await result;
  assert.equal(s.signals.filter(op=>op==='utter').length,1);
  assert.equal(s.packets.length,0);assert.equal(s.grants.length,0);
});
test('ordinary World speech keeps its original route outside a Wait 4 Me review',async t=>{
  const s=await booth(t);
  const pending=s.world.speak('ordinary text');
  await settle();await s.advance(1800);assert.equal(await pending,true);
  assert.equal(s.packets.length,1);assert.equal(s.packets[0].text,'ordinary text');
  assert.equal(s.packets[0].t,'utterance');assert.equal(s.world.chatLog().length,1);
});

test('local discovery binds exact listeners without creating a link, pairing or grant',()=>{
  const [self,a,b]=[speaker,owner,witness].map(id=>{
    const seat=createWorldSeat(id,id,10,origin);
    seat.spatialWhisper=seat.chatEntries=1;
    seat.waitAccess={id:'booth',canSpeak:id===speaker};
    return seat;
  });
  const db={worldPeerLink:{iter:()=>[][Symbol.iterator]()}};
  const read=(...others)=>peerDiscovery(db,self,[self,...others],10).localEarshot;
  const both=read(a,b);
  assert.match(both,/^[a-f0-9]{64}$/);
  assert.equal(read(b,a),both);
  b.actor.x=radius;
  const first=read(a,b);
  assert.notEqual(first,both);
  b.actor.x=radius-1;a.actor.x=radius;
  assert.notEqual(read(a,b),first);
  b.waitAccess.id='elsewhere';
  assert.equal(read(a,b),read());
  self.waitAccess.canSpeak=false;
  assert.equal(read(a,b),undefined);
});
