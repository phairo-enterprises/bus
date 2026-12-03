import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {signalWorldPeer,peerDiscovery,WHISPER_HEARING_RADIUS_MM} from '../spacetimedb/src/world/peer-rendezvous.mjs';
import {createWorldSeat} from '../spacetimedb/src/world/authority.mjs';
import {syncWorld} from '../spacetimedb/src/world-service.mjs';

const session=randomUUID(),now=1000;
function table() {
  const rows=new Map();
  return {iter:()=>rows.values(),id:{find:k=>rows.get(k),delete:k=>rows.delete(k),
    update:row=>{assert.ok(rows.has(row.id));rows.set(row.id,row);}},
    insert:row=>{assert.ok(!rows.has(row.id));rows.set(row.id,row);return row;}};
}
function scene() {
  const db={worldPeerLink:table(),worldSeat:table(),worldLink:table(),worldCatalog:table(),
    worldAdmission:{sessionKey:{find:key=>key.endsWith('/'+session)?{serial:BigInt('0x'+key.slice(0,16)),profileKey:key}:null}}};
  let serial=0,clock=now;
  function add(name,x,z=0) {
    const id=(++serial).toString(16).padStart(16,'0');
    const seat=createWorldSeat(id,name,clock,{x,z,y:0});
    seat.spatialWhisper=1;
    db.worldSeat.insert({id,profileKey:id,body:JSON.stringify(seat)});
    return id;
  }
  function read(id) {return JSON.parse(db.worldSeat.id.find(id).body);}
  function change(id,fn) {
    const s=read(id);fn(s);db.worldSeat.id.update({id,profileKey:id,body:JSON.stringify(s)});
  }
  function view(id) {return peerDiscovery(db,read(id),Array.from(db.worldSeat.iter(),r=>JSON.parse(r.body)),clock);}
  function signal(sender,op,id,extra={}) {return signalWorldPeer(db,sender,clock,session,JSON.stringify({op,id,...extra}));}
  function open(id,sender,receiver) {
    const sdp='v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\n';
    assert.deepEqual(signal(sender,'offer',id,{sdp}),{ok:true});
    assert.deepEqual(signal(receiver,'answer',id,{sdp}),{ok:true});
    assert.deepEqual(signal(sender,'open',id),{ok:true});
  }
  return {db,add,read,change,view,signal,open,time:t=>{clock=t;}};
}

test('a visit starts at a distance; speech waits for every eligible bystander in earshot and preserves the speaking body',()=>{
  const s=scene(),speaker=s.add('Speaker',-40000),target=s.add('Target',50000),
    witness=s.add('Witness',50000,WHISPER_HEARING_RADIUS_MM-1),outside=s.add('Boundary',50000,WHISPER_HEARING_RADIUS_MM),
    privateSeat=s.add('Local plate',50000);
  s.change(privateSeat,seat=>{seat.plateRun={id:'halo'};});
  const v=randomUUID(),eventId=randomUUID(),w=v+'/'+witness;
  assert.deepEqual(s.view(speaker).peers.find(p=>p.id===target).kinds,['whisper']);
  assert.equal(s.view(speaker).peers.some(p=>p.id===privateSeat),false);
  assert.deepEqual(s.signal(speaker,'invite',v,{kind:'visit',peer:target}),{ok:true});
  assert.equal(s.view(witness).links.length,0);
  assert.equal(s.signal(witness,'accept',v).status,404);
  assert.deepEqual(s.signal(target,'accept',v),{ok:true});
  assert.deepEqual(s.view(witness).links.map(l=>[l.id,l.kind,l.initiator]),[[w,'hearing',false]]);
  assert.deepEqual(s.view(outside).links,[]);
  s.open(v,speaker,target);
  assert.equal(s.signal(speaker,'utter',v,{eventId}).code,'whisper_connecting');
  s.open(w,speaker,witness);
  assert.equal(s.signal(target,'utter',v,{eventId}).status,403);
  assert.equal(s.signal(speaker,'utter',v,{eventId,text:'never through the server'}).status,400);
  const before=s.read(speaker), actual=s.signal(speaker,'utter',v,{eventId});
  assert.deepEqual(actual,{ok:true,eventId,room:'world',anchor:{x:50000,y:0,z:0},listeners:[v,w],unavailableListeners:0});
  assert.deepEqual(s.read(speaker),before);
  assert.deepEqual(s.signal(speaker,'utter',v,{eventId}),actual);
  assert.equal(s.view(target).whisperGrants[0].linkId,v);
  assert.deepEqual(s.view(witness).links[0].utterances,[eventId]);
  assert.deepEqual(s.view(outside).whisperGrants,[]);
  assert.deepEqual(s.view(privateSeat).whisperGrants,[]);
  const newcomer=s.add('Arrives afterward',50000);
  assert.deepEqual(s.view(newcomer).whisperGrants,[]);
  assert.equal(s.signal(speaker,'utter',v,{eventId:randomUUID()}).status,409);
  s.change(target,seat=>{seat.actor.y++;});
  assert.deepEqual(s.view(witness).links,[]);
  assert.equal(s.view(witness).whisperGrants[0].eventId,eventId);
  assert.equal(s.signal(speaker,'utter',v,{eventId:randomUUID()}).status,404);
  s.time(now+30001);
  assert.deepEqual(s.view(witness).whisperGrants,[]);
});

test('ordinary speech stays at the speaker and authorizes exactly the listeners in earshot',()=>{
  const s=scene(),speaker=s.add('Speaker',1000),near=s.add('Listener',2000),far=s.add('Outside',17000);
  s.change(speaker,seat=>{seat.chatEntries=1;});
  const id=randomUUID(),eventId=randomUUID(),before=s.read(speaker);
  const started=s.signal(speaker,'speakHere',id);
  assert.deepEqual(started,{ok:true,room:'world',anchor:{x:1000,y:0,z:0}});
  assert.deepEqual(s.view(near).links.map(l=>[l.kind,l.here]),[['hearing',true]]);
  assert.equal(s.view(far).links.length,0);
  assert.equal(s.signal(speaker,'utter',id,{eventId}).code,'whisper_connecting');
  s.open(id+'/'+near,speaker,near);
  const grant=s.signal(speaker,'utter',id,{eventId});
  assert.deepEqual(grant.listeners,[id+'/'+near]);
  assert.deepEqual(s.read(speaker).actor,before.actor);
  assert.equal(s.view(near).whisperGrants[0].eventId,eventId);
  assert.equal(s.view(far).whisperGrants.length,0);
  s.change(speaker,seat=>{seat.actor.x++;});
  assert.equal(s.signal(speaker,'utter',id,{eventId:randomUUID()}).status,404);
});

test('versioned sync enrolls and withdraws spatial hearing; private or legacy channels cannot bypass the public audience',()=>{
  const s=scene(),speaker=s.add('Alpha',0),target=s.add('Beta',10),old=s.add('Earlier browser',15);
  const cmd=JSON.stringify({seq:1,x:0,z:0,jump:false,action:'',pose:{x:15,y:0,z:0}});
  const views=props=>JSON.stringify({catalogVersion:0,observe:true,...props});
  const sync=props=>syncWorld(s.db,old,now,session,cmd,views(props),'');
  assert.equal(sync({}).frame.nearbyPeers.spatialWhisper,1);
  assert.equal(s.read(old).spatialWhisper,undefined);
  const v=randomUUID();
  assert.equal(s.signal(speaker,'invite',v,{kind:'whisper',peer:target}).status,409);
  assert.deepEqual(s.signal(speaker,'invite',v,{kind:'visit',peer:target}),{ok:true});
  assert.deepEqual(s.signal(target,'accept',v),{ok:true});
  s.open(v,speaker,target);
  const partial=s.signal(speaker,'utter',v,{eventId:randomUUID()});
  assert.equal(partial.ok,true);
  assert.equal(partial.unavailableListeners,1);
  assert.deepEqual(partial.listeners,[v]);
  assert.deepEqual(s.view(old).links,[]);
  const enrolled=sync({spatialWhisper:1});
  assert.equal(s.read(old).spatialWhisper,1);
  assert.deepEqual(enrolled.frame.nearbyPeers.links.map(l=>l.kind),['hearing']);
  s.open(v+'/'+old,speaker,old);
  const complete=s.signal(speaker,'utter',v,{eventId:randomUUID()});
  assert.equal(complete.ok,true);
  assert.equal(complete.unavailableListeners,0);
  assert.ok(complete.listeners.includes(v+'/'+old));
  assert.deepEqual(s.signal(old,'close',v+'/'+old),{ok:true});
  assert.deepEqual(s.view(old).links,[]);
  assert.equal(s.signal(speaker,'utter',v,{eventId:randomUUID()}).unavailableListeners,1);
  s.change(old,seat=>{seat.actor.z=WHISPER_HEARING_RADIUS_MM;});
  assert.equal(s.view(old).links.length,0);
  assert.deepEqual(s.signal(speaker,'utter',v,{eventId:randomUUID()}).listeners,[v]);
  s.change(target,seat=>{seat.app.room='house';});
  assert.deepEqual(s.view(speaker).links,[]);
});

test('a race invitation still uses two nearby public racers and never admits audience channels',()=>{
  const s=scene(),a=s.add('Racer A',0),b=s.add('Racer B',10);
  for (const id of [a,b]) s.change(id,seat=>{seat.app.room='rat'; delete seat.spatialWhisper;});
  assert.deepEqual(s.view(a).peers,[{id:b,name:'Racer B',kinds:['race']}]);
  const id=randomUUID();
  assert.deepEqual(s.signal(a,'invite',id,{kind:'race',peer:b}),{ok:true});
  assert.deepEqual(s.signal(b,'accept',id),{ok:true});
  assert.equal(s.view(a).links[0].anchor.length,2);
  s.open(id,a,b);
  assert.equal(s.signal(a,'utter',id,{eventId:randomUUID()}).status,403);
  s.change(b,seat=>{seat.actor.x=16000;});
  assert.deepEqual(s.view(a).links,[]);
});

test('regular Rat Race admits same-room visits while private races and the courtyard stay outside its audience',()=>{
  const s=scene(),a=s.add('Sender',-30000),b=s.add('Recipient',19000),c=s.add('Witness',19100),
    challenger=s.add('Challenge',19000),courtyard=s.add('Waiting in courtyard',19000);
  for (const id of [a,b,c,challenger]) s.change(id,seat=>{seat.app.room='rat'; delete seat.admissionPose;});
  s.change(challenger,seat=>{seat.app.matchKind='challenge';});
  const v=randomUUID();
  assert.deepEqual(s.view(a).peers.find(p=>p.id===b).kinds,['whisper']);
  assert.deepEqual(s.signal(a,'invite',v,{kind:'visit',peer:b}),{ok:true});
  assert.deepEqual(s.signal(b,'accept',v),{ok:true});
  s.open(v,a,b);
  s.open(v+'/'+c,a,c);
  const result=s.signal(a,'utter',v,{eventId:randomUUID()});
  assert.equal(result.room,'rat');
  assert.deepEqual(result.listeners,[v,v+'/'+c]);
  assert.equal(s.view(c).whisperGrants[0].room,'rat');
  assert.deepEqual(s.view(challenger).whisperGrants,[]);
  assert.deepEqual(s.view(courtyard).whisperGrants,[]);
  for (const id of [a,b]) s.change(id,seat=>{seat.app.room='world';seat.admissionPose={x:0,y:0,z:0};});
  assert.deepEqual(s.view(a).links,[]);
});
