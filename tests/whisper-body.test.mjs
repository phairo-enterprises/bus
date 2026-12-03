import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {chatEntry,entryPackets,receiveEntry} from '../plate/chat-entry.js';
import {createNearbyPeers} from '../plate/nearby-peers.js';
import {WORLD_ACTIVITY_MAPS,activityCoordinates,activityPose} from '../plate/activities-world.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {plateToWorld,worldToPlate} from '../plate/world-coordinates.js';

test('a whisper visits the exact wire coordinate and restores a moving sphere even when delivery fails',()=>{
  const game=createPlateGame(null);
  game.start({mode:'play'});
  game.press('left');game.step(9);
  const before=game.getState();
  const anchor={x:5711,y:1512,z:-983};
  const destination=worldToPlate(anchor.x/1000,anchor.y/1000,anchor.z/1000);
  const speak=()=>{
    const {x,y,z}=game.getState().actor, metres=plateToWorld(x,y,z);
    for(const axis of ['x','y','z'])assert.equal(Math.round(metres[axis]*1000),anchor[axis]);
  };
  assert.equal(game.visitForUtterance(destination,speak),true);
  assert.deepEqual(game.getState().actor,before.actor);
  assert.throws(()=>game.visitForUtterance(destination,()=>{speak();throw Error('channel closed');}),/channel closed/);
  assert.deepEqual(game.getState().actor,before.actor);
  assert.equal(game.getState().tick,before.tick);
});

test('multi-part script entries arrive intact, in order and as inert data',()=>{
  const text='<script>console.log("literal")</script>\n'.repeat(240),eventId=randomUUID();
  const entry=chatEntry({kind:'script',text}),parts=entryPackets(entry,eventId,true);
  assert.equal(parts.length,2);
  assert.throws(()=>entryPackets(entry,eventId,false),/updated chat client/);
  assert.throws(()=>receiveEntry({},parts[1]),/Incomplete/);
  const link={};
  assert.equal(receiveEntry(link,parts[0]),undefined);
  assert.deepEqual(receiveEntry(link,parts[1]),entry);
  assert.equal(link.parts,undefined);
  assert.equal(chatEntry({kind:'execute',text:'invalid'}),null);
});

test('regular Rat Race visits and returns with the same movement state',()=>{
  const game=createPlateGame(null,{maps:WORLD_ACTIVITY_MAPS});
  game.start({mode:'play',mapId:'world-rat'});
  game.press('right');game.step(8);
  const before=game.getState().actor,anchor={x:-111,y:314,z:888};
  assert.ok(game.visitForUtterance(activityPose('rat',anchor),()=>{
    assert.deepEqual(activityCoordinates(game.getState().actor),anchor);
  }));
  assert.deepEqual(game.getState().actor,before);
});

test('a listener matches a direct payload to its event-time audience grant and displays each event once',()=>{
  const heard=[],receipt=randomUUID(),id=randomUUID(),peer='0000000000000001';
  const anchor={x:1000,y:0,z:2000};
  let pc;
  const browser={RTCPeerConnection:class {constructor(){pc=this;} close(){}},crypto:{randomUUID},
    clearInterval,clearTimeout,setTimeout};
  const nearby=createNearbyPeers(browser,async()=>({ok:true}),()=>anchor,null,{hear:e=>heard.push(e)});
  const hearing={kind:'hearing',id:id+'/0000000000000003',visitId:id,peer,name:'Lynx',
    phase:'accepted',initiator:false,anchor,room:'rat'};
  const discovery={peers:[],links:[hearing],spatialWhisper:1};
  nearby.observe(discovery);
  const channel={label:'world-hearing',readyState:'open',close(){}};
  pc.ondatachannel({channel});channel.onopen();
  const data=JSON.stringify({t:'utterance',text:'Meet at the gate',eventId:receipt});
  channel.onmessage({data});channel.onmessage({data});
  assert.equal(heard.length,0);
  const grant={eventId:receipt,linkId:hearing.id,visitId:id,anchor,speaker:peer,room:'rat'};
  nearby.observe({...discovery,whisperGrants:[{...grant,speaker:'a different speaker'}]});
  assert.equal(heard.length,0);
  nearby.observe({...discovery,whisperGrants:[grant]});
  channel.onmessage({data});
  nearby.observe({...discovery,whisperGrants:[grant]});
  assert.deepEqual(heard,[{speaker:peer,name:'Lynx',anchor,room:'rat',text:'Meet at the gate'}]);
  assert.equal(nearby.state().messageCount,1);
  nearby.reset();
  nearby.observe({peers:[{id:peer,name:'Old host',kinds:['whisper']}],links:[]});
  assert.deepEqual(nearby.state().peers,[]);
});
