import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {reviveCommand,watchRevive} from '../spacetimedb/src/revive-room.mjs';
import {createSharedReviveScene} from '../plate/revive-shared.js';
import {projectRevive} from '../plate/revive-scene.js';
import {S} from '../plate/revive/combat.js';

function table(key){
  const rows=new Map();
  return {rows,[key]:{find:id=>rows.get(id),update:row=>rows.set(row[key],row)},insert(row){
    assert.equal(rows.has(row[key]),false);
    rows.set(row[key],row);return row;
  }};
}
function fixture(){
  let now=1_000_000;
  const db={worldAdmission:table('sessionKey'),worldSeat:table('id'),reviveRoom:table('mode'),reviveAdmission:table('key')};
  function seat(name){
    const sender=randomUUID(), session=randomUUID(), visitId=randomUUID();
    const serial=BigInt(db.worldSeat.rows.size+1);
    db.worldAdmission.insert({serial,sessionKey:sender+'/'+session});
    db.worldSeat.insert({id:serial.toString(16).padStart(16,'0'),body:JSON.stringify({displayName:name,lastSeen:now,app:{room:'world'}})});
    function send(packet,identity=sender){
      return reviveCommand({db,timestamp:{microsSinceUnixEpoch:BigInt(now)*1000n},sender:{toHexString:()=>identity}},session,JSON.stringify(packet));
    }
    const call=(action,mode='round',inputs=[],visit=visitId)=>send({mode,action,inputs,visitId:visit});
    return {name,visitId,send,call};
  }
  return {db,seat,advance:ms=>{now+=ms;},watch:mode=>watchRevive(db,now,mode)};
}
const input=(seq,x=1,fire=0)=>({seq,x,y:0,dx:x,dy:0,fire});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('Reverse Tag starts only for three authenticated people, and observers receive a read-only projection',()=>{
  const f=fixture(),a=f.seat('Moon'),b=f.seat('Iron'),c=f.seat('Sun'),d=f.seat('Cinder');
  assert.deepEqual(f.watch('round').names,{});
  assert.equal(f.db.reviveRoom.rows.size,0);
  assert.equal(a.send({mode:'round',visitId:a.visitId,action:'join'},'unrelated').status,401);
  assert.equal(a.call('join').id,'1');
  assert.equal(a.call('join').id,'1');
  assert.equal(a.call('join','combat',[],randomUUID()).status,409);
  let lobby=b.call('join');
  assert.equal(lobby.state.phase,'waiting');
  assert.deepEqual(lobby.names,{'1':'Moon','2':'Iron'});
  const cancelled=randomUUID();
  assert.deepEqual(d.call('leave','round',[],cancelled),{left:true});
  assert.equal(d.call('join','round',[],cancelled).status,410);
  const stored=f.db.reviveRoom.rows.get('round').body;
  const watch=f.watch('round');
  assert.equal(f.db.reviveRoom.rows.get('round').body,stored);
  assert.equal(watch.id,null);
  assert.equal(JSON.stringify(watch).includes(a.visitId),false);
  const watching=projectRevive(watch.state,watch.names,'round',null,true);
  assert.match(watching.status,/Watching Moon.*2 \/ 3 ready.*Moon, Iron/);
  lobby=c.call('join');
  assert.equal(lobby.state.phase,'playing');assert.equal(lobby.state.round.stage,'ufo');
  assert.equal(d.call('join').status,409);
  let view=projectRevive(lobby.state,lobby.names,'round',lobby.id);
  assert.equal(view.plate.actor.name,'Sun');
  assert.deepEqual(view.plate.peers.map(p=>[p.kind,p.name]),[['player','Moon'],['player','Iron']]);
  for(let i=0;i<2;i++){f.advance(410);a.call('sync');}
  const cmd={...input(1),grab:0};
  assert.equal(a.call('sync','round',[cmd]).accepted,1);
  assert.equal(a.call('sync','round',[cmd]).accepted,1);
  f.advance(40);
  const frame=a.call('sync');
  assert.equal(frame.state.round.stage,'loot');
  assert.equal(frame.state.players['1'].x,134*S);
  assert.deepEqual(a.call('leave'),{left:true});
  assert.equal(a.call('join').status,410);
  const interrupted=f.watch('round');
  assert.equal(interrupted.state.phase,'interrupted');
  assert.deepEqual(Object.values(interrupted.names),['Iron','Sun']);
  assert.deepEqual(projectRevive(interrupted.state,interrupted.names,'round',null,true).plate.peers.map(a=>a.name),['Sun']);
  b.call('leave');c.call('leave');
  assert.equal(d.call('join').state.phase,'waiting');
});

test('Combat admits eight distinct World owners, enforces input order and advances the original projectile and damage rules',()=>{
  const f=fixture();
  const people=Array.from({length:9},(_,i)=>f.seat('Player '+(i+1)));
  people.slice(0,8).forEach((p,i)=>assert.equal(p.call('join','combat').id,String(i+1)));
  assert.equal(people[8].call('join','combat').status,409);
  const a=people[0],b=people[1];
  assert.equal(a.call('sync','combat',[input(2)]).accepted,0);
  assert.equal(a.call('sync','combat',[{...input(1),grab:1}]).status,400);
  assert.equal(a.call('sync','combat',[input(1,1,1)]).accepted,1);
  assert.equal(a.call('sync','combat',[input(1,1,1)]).accepted,1);
  for(let i=0;i<4;i++){f.advance(420);a.call('sync','combat');}
  const frame=b.call('sync','combat');
  assert.equal(frame.state.players['2'].hp,75);
  assert.equal(frame.state.players['1'].x,133*S);
  assert.equal(frame.state.players['1'].last,1);
  const view=projectRevive(frame.state,frame.names,'combat',frame.id);
  assert.match(view.status,/75 HP/);
  a.call('leave','combat');
  const nextVisit=randomUUID();
  assert.equal(a.call('join','combat',[],nextVisit).id,'1');
  assert.deepEqual(a.call('leave','combat'),{left:true});
  assert.equal(a.call('sync','combat',[],nextVisit).id,'1');
  f.advance(30_001);
  assert.deepEqual(f.watch('combat').names,{});
  assert.equal(a.call('sync','combat',[],nextVisit).status,401);
});

test('The cabinet driver retries the same visit, moves on host receipts, and a watcher releases no seat',async()=>{
  const f=fixture(),p=f.seat('Cabinet'),seen=[];
  let lost=true;
  const scene=createSharedReviveScene('combat',async packet=>{
    seen.push(packet);const receipt=p.send(packet);
    if(lost){lost=false;throw Error('connection lost after admission');}
    return receipt;
  });
  await assert.rejects(scene.open(),/after admission/);
  const ready=await scene.open();
  assert.equal(ready.plate.actor.name,'Cabinet');
  assert.equal(seen[0].visitId,seen[1].visitId);
  scene.advance(0);await settle();
  scene.pulse('fire');scene.advance(150,{x:1,dx:1});await settle();
  f.advance(200);scene.advance(350);await settle();
  assert.ok(scene.getState().plate.actor.x>130);
  const watchCalls=[];
  const viewer=createSharedReviveScene('combat',async packet=>{watchCalls.push(packet);return f.watch('combat');},true);
  assert.match((await viewer.open()).status,/Watching Cabinet/);
  assert.equal(viewer.pulse('fire'),false);
  viewer.advance(0,{x:1});await settle();
  assert.ok(watchCalls.every(p=>!p.inputs.length));
  await viewer.stop();assert.equal(watchCalls.length,2);
  assert.deepEqual(f.watch('combat').names,{'1':'Cabinet'});
  await scene.stop();assert.deepEqual(f.watch('combat').names,{});
});
