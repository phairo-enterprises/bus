import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {axiomCommand} from '../spacetimedb/src/axiom-service.mjs';

function table(field='id'){
  const rows=new Map();
  return {insert:row=>{assert(!rows.has(row[field]));rows.set(row[field],structuredClone(row));},
    [field]:{find:key=>structuredClone(rows.get(key)),update:row=>{assert(rows.has(row[field]));rows.set(row[field],structuredClone(row));},
      delete:key=>rows.delete(key)}};
}
function authority(){
  const db={worldAdmission:table('sessionKey'),worldSeat:table(),cityAttention:table(),citySubscriber:table(),
    axiomRequest:table(),communityPlate:table(),editorPlate:table(),axiomEntry:table(),axiomEvidenceGroup:table(),
    axiomRank:{group:{filter:()=>[{supporters:2,entries:1}]}}};
  let serial=0n;
  function admit(owner){
    const session=randomUUID(),id=(++serial).toString(16).padStart(16,'0');
    db.worldAdmission.insert({sessionKey:owner+'/'+session,serial});
    db.worldSeat.insert({id,body:JSON.stringify({lastSeen:0})});
    const tx={db,sender:{toHexString:()=>owner},timestamp:{microsSinceUnixEpoch:5000n}};
    return (p,s=session)=>axiomCommand(tx,s,JSON.stringify(p),()=>{throw Error('Unexpected Gauge commerce');});
  }
  return {db,admit};
}
const read=(call,...ids)=>call({type:'cityAttention',compilationIds:ids});
const sub=(target,enabled=true)=>({type:'citySubscribe',id:randomUUID(),compilationId:target,enabled});
const visit=(target,destination)=>({type:'cityVisit',id:randomUUID(),compilationId:target,destination});

test('host participants subscribe independently to an outside work without creating a playable excerpt',()=>{
  const {admit,db}=authority(),a=admit('a'),b=admit('b');
  assert.equal(a(sub('one-piece')).rows[0].subscribers,1);
  assert.equal(a(sub('one-piece')).rows[0].subscribers,1);
  assert.equal(b(sub('one-piece')).rows[0].subscribers,2);
  assert.equal(a(visit('one-piece','museum-halo')).status,404);
  assert.equal(a(visit('one-piece','one-piece')).status,404);
  db.editorPlate.insert({id:'one-piece'});db.communityPlate.insert({id:'one-piece',counts:'[["square",1]]'});
  assert.equal(a(visit('one-piece','community/one-piece')).status,404);
  assert.deepEqual(read(b,'one-piece').rows[0],{id:'one-piece',subscribed:true,subscribers:2,usage:0});
});

test('active identity, unique subscriptions, unrelated receipts and replay-safe plays use distinct counters',()=>{
  const {admit}=authority(),a=admit('aa'),b=admit('bb');
  assert.equal(a(sub('halo'),randomUUID()).status,401);
  assert.deepEqual(read(a,'halo','unregistered').rows,[{id:'halo',subscribers:0,usage:0,subscribed:false}]);
  const s=sub('halo'),reply=a(s);assert.equal(reply.rows[0].subscribers,1);
  assert.equal(a(sub('halo')).rows[0].subscribers,1);
  assert.equal(b(s).code,'request_conflict');assert.equal(a({...s,enabled:false}).code,'request_conflict');
  assert.equal(b(sub('halo')).rows[0].subscribers,2);
  assert.equal(a(sub('halo',false)).rows[0].subscribers,1);assert.deepEqual(a(s),reply);
  const p=visit('halo','museum-halo'),first=a(p);
  assert.deepEqual(first.rows,[{id:'halo',subscribers:1,usage:1,subscribed:false}]);assert.deepEqual(a(p),first);
  assert.equal(b(p).code,'request_conflict');
  assert.equal(a(visit('halo','museum-dark-souls')).status,404);
  assert.equal(a(visit('fake','museum-halo')).status,404);
  assert.deepEqual(read(b,'halo').rows,[{id:'halo',subscribers:1,usage:1,subscribed:true}]);
  assert.equal(read(b,...Array(33).fill('halo')).status,400);
});

test('genre and community visits require real definitions and matching published excerpt data',()=>{
  const {db,admit}=authority(),call=admit('owner');
  const definition=(id,supporters)=>db.axiomEntry.insert({id,body:JSON.stringify({id,type:'category',subject:'Routes',supporters})});
  definition('routes',2);definition('also-ran',1);
  db.axiomEvidenceGroup.insert({id:JSON.stringify(['routes','museum:game/halo']),count:1});
  assert.equal(call(sub('gauge-also-ran')).status,404);
  assert.equal(call(visit('gauge-routes','museum-halo')).rows[0].usage,1);
  assert.equal(call(visit('gauge-routes','native-dock-tinwater')).status,404);
  db.editorPlate.insert({id:'game-a'});db.communityPlate.insert({id:'game-a',counts:'[["ramp",1]]'});
  assert.equal(call(visit('game-a','community/game-a')).rows[0].usage,1);
  assert.equal(call(visit('gauge-routes','community/game-a')).status,404);
  db.axiomEvidenceGroup.insert({id:JSON.stringify(['routes','museum:game/game-a']),count:1});
  assert.equal(call(visit('gauge-routes','community/game-a')).rows[0].usage,2);
  db.communityPlate.id.update({id:'game-a',counts:'[]'});
  assert.equal(call(visit('game-a','community/game-a')).status,404);
  assert.equal(read(call,'game-a').rows[0].usage,1);
});
