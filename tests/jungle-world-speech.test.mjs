import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {joinWorld,syncWorld,leaveWorld} from '../spacetimedb/src/world-service.mjs';
import {signalWorldPeer} from '../spacetimedb/src/world/peer-rendezvous.mjs';

function table(key='id'){
  const rows=new Map(),save=row=>(rows.set(row[key],row),row);
  return {insert:save,iter:()=>rows.values(),[key]:{find:id=>rows.get(id),update:save,delete:id=>rows.delete(id)}};
}
function session(t){
  let now=1000,serial=0n,next=0,channelOwner,departed;
  const timers=new Map(),calls=[],keys=table('sessionKey');
  const db={worldSeat:table(),worldProfile:table('key'),worldCatalog:table(),worldLink:table(),
    worldPeerLink:table(),worldWaitRooms:table(),globPlayer:table('owner'),currencyReceipt:table(),
    worldAdmission:{...keys,insert:row=>keys.insert({...row,serial:++serial})}};
  const browser=Object.assign(new EventTarget(),{
    location:new URL('http://127.0.0.1:3181/'),document:{cookie:''},performance:{now:()=>now},
    RTCPeerConnection:class{constructor(){channelOwner=this;}close(){}},clearInterval(){},
    requestAnimationFrame(){},
    crypto:{randomUUID:()=>'00000000-0000-4000-8000-'+String(++next).padStart(12,'0')},
    setTimeout(fn,ms){timers.set(++next,{at:now+ms,fn});return next;},clearTimeout(id){timers.delete(id);},
    async fetch(url,{body}){
      const name=new URL(url).pathname.split('/').pop();
      if(name==='identity')return Response.json({token:'fixture'});
      const methods={world_join:joinWorld,world_sync:syncWorld,world_leave:leaveWorld,world_peer_signal:signalWorldPeer};
      const args=JSON.parse(body),result=methods[name](db,'local',now,...args);
      if(departed && name==='world_sync')result.frame.peers.push(departed);
      calls.push({name,op:name==='world_peer_signal'?JSON.parse(args[1]).op:null,result});
      return Response.json(JSON.stringify(result));
    }
  });
  async function advance(ms=0){
    const end=now+ms;
    for(;;){
      const item=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!item || item[1].at>end)break;
      const [key,event]=item;
      now=event.at;timers.delete(key);event.fn();await settle();
    }
    now=end;
  }
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{},browser);
  t.after(async()=>{await world.disconnect();game.destroy();});
  async function join(){
    await world.join('Player');await advance();
    assert.equal(world.status().connection,'connected');
  }
  async function change(command,room){
    assert.ok(world.action(command));await advance(260);
    assert.equal(world.frame.app.room,room);
  }
  function visit(){
    const id=browser.crypto.randomUUID(),eventId=browser.crypto.randomUUID(),peer='00000000000000ff';
    const anchor={x:1000,y:0,z:2000},room=world.frame.app.room;
    const link={kind:'visit',id,visitId:id,peer,name:'Visitor',phase:'accepted',initiator:false,anchor,room};
    const grant={eventId,linkId:id,visitId:id,anchor,speaker:peer,room};
    world.peerSession.observe({peers:[],links:[link],spatialWhisper:1,whisperGrants:[grant]});
    const channel={label:'world-visit',readyState:'open',close(){}};
    channelOwner.ondatachannel({channel});channel.onopen();
    channel.onmessage({data:JSON.stringify({t:'utterance',text:'Meet at the gate',eventId})});
    return async()=>{
      departed={id:peer,name:'Visitor',room:'world',parkedIn:'rat',...anchor};
      // Empty World seats use the idle sync interval before the first visitor.
      await advance(600);
      assert.ok(world.frame.peers.some(item=>item.id===peer && item.parkedIn==='rat'));
    };
  }
  const visitors=()=>world.view(game.getState()).peers?.filter(p=>p.name==='Visitor')??[];
  return {game,world,join,change,calls,visit,visitors,log:()=>world.chatLog().map(entry=>entry.entry.text)};
}

test('session speech stays with the active phase on the shared map and survives exterior changes',async t=>{
  const {game,world,join,change,calls,log}=session(t);
  await join();
  const before=game.getState();
  assert.equal(await world.speak('free'),true);
  await change('enterRace','rat');
  assert.equal(game.getState().ratRaceActive,true);
  assert.equal(world.peerSession.state().localSpeech,true);
  assert.equal(await world.speak('race'),true);
  assert.deepEqual(log(),['race']);
  const {x,y,z}=before.actor;
  assert.deepEqual(world.chatLog()[0].point,{x,y,z});
  assert.ok(game.setRaceExteriorVisible(false));
  assert.equal(await world.speak('still racing'),true);
  assert.deepEqual(log(),['race','still racing']);
  assert.equal(calls.filter(c=>c.op==='speakHere').length,2);
  await change('leaveRoom','world');
  assert.equal(game.getState().ratRaceActive,false);
  assert.deepEqual(log(),['free']);
  assert.equal(await world.speak('back'),true);
  assert.equal(calls.filter(c=>c.op==='speakHere').length,3);
  assert.deepEqual(log(),['free','back']);
  assert.deepEqual(game.getState().actor,before.actor);
  assert.equal(game.getState().map,before.map);
});

test('returning immediately from a silent race renews the World speaking position',async t=>{
  const {world,join,change,calls}=session(t);
  await join();
  assert.equal(await world.speak('before'),true);
  await change('enterRace','rat');
  await change('leaveRoom','world');
  assert.equal(await world.speak('after'),true);
  assert.equal(calls.filter(c=>c.op==='speakHere').length,2);
  assert.ok(calls.filter(c=>c.op).every(c=>c.result.ok));
});

test('admission to the World ends a hidden local race without moving the player',async t=>{
  const {game,world,join,log}=session(t);
  assert.equal(world.speak('free'),true);
  assert.ok(world.action('enterRace'));
  assert.ok(game.setRaceExteriorVisible(false));
  assert.equal(world.speak('race'),true);
  const before=game.getState();
  await join();
  assert.equal(world.frame.app.room,'world');
  assert.equal(game.getState().ratRaceActive,false);
  assert.equal(game.getState().raceExteriorVisible,true);
  assert.equal(game.getState().race,null);
  assert.deepEqual(game.getState().actor,before.actor);
  assert.equal(await world.speak('joined'),true);
  assert.deepEqual(log(),['joined']);
  world.disconnect();
  assert.deepEqual(log(),['free']);
});

test('a speaker entering the race retires a pending World visit and leaves the delivered line intact',async t=>{
  const {join,visit,visitors,log}=session(t);
  await join();
  const depart=visit();
  assert.equal(visitors().length,1);
  await depart();
  assert.deepEqual(visitors(),[]);
  assert.deepEqual(log(),['Meet at the gate']);
});

test('a listener crossing phases drops the old visit and can hear the race on the same ground',async t=>{
  const {game,world,join,change,visit,visitors,log}=session(t);
  await join();
  visit();
  assert.equal(world.peerSession.state().lastWhisper,'Meet at the gate');
  await change('enterRace','rat');
  assert.equal(world.peerSession.state().lastWhisper,'');
  assert.deepEqual(log(),[]);
  assert.deepEqual(visitors(),[]);
  const {x,y,z}=game.getState().actor;
  visit();
  assert.deepEqual(log(),['Meet at the gate']);
  assert.deepEqual(world.chatLog()[0].point,{x:x+29,y,z:z+58});
  const [peer]=visitors();
  assert.deepEqual([peer.x,peer.y,peer.z],[x+29,y,z+58]);
});
