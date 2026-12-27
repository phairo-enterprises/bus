import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createJungleSchedule,lineupTicks} from '../plate/jungle-schedule.js';
import {prepareJungleRivals,jungleRivals} from '../plate/jungle-rivals.js';

function booked(t,away=false){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const map=game.courtyardMap,profile=prepareJungleRivals(map);
  const schedule=createJungleSchedule(map.sharedJungle);
  if(away)schedule.updateHouse({houseOwner:'jungle-7',housing:{residents:['jungle-7'],away:true}});
  const booking=schedule.request('race'),seat=profile.seats[booking.number-1];
  // Supply the existing supported mark to the schedule fixture. Browser
  // acceptance separately steers the mounted player there through the World.
  for(let i=0;i<lineupTicks;i++)schedule.advance(map.space,{...seat,grounded:true});
  const ticket=schedule.ticket;
  assert.equal(ticket.phase,'racing');
  return {profile,ticket,schedule};
}
const pose=b=>({x:b.x,y:b.y,z:b.z,vx:b.vx,vy:b.vy,vz:b.vz,lookX:b.lookX,lookZ:b.lookZ,
  grounded:b.grounded,activeCode:b.motion?.activeCode??null,steering:b.motion?.steering??null,
  activeStick:b.motion?.activeStick?{...b.motion.activeStick}:null});
function checkFrozen(x){
  if(!x || typeof x!=='object')return;
  assert.ok(Object.isFrozen(x));
  for(const v of Object.values(x))checkFrozen(v);
}
function compare(a,b){
  assert.deepEqual(a.view(),b.view());
  assert.deepEqual(a.balances(),b.balances());
  assert.deepEqual(a.pickups(),b.pickups());
  assert.deepEqual(a.order(Number.MAX_SAFE_INTEGER),b.order(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(a.racers,b.racers);
}

test('089 · A native stick precedes effective steering. Two drivers keep independent values',t=>{
  const {profile,ticket,schedule}=booked(t);
  const baseline=schedule.snapshot(),calls=new Map(),ids=['jungle-2','jungle-3'];
  const plain=jungleRivals(profile,ticket,null,schedule.rivalBalances());
  // A private wrapper around the one real move. Never replace the shared profile.
  const movement={...profile.movement,move(r,input,T,...args){
    const key=r.driver;
    assert.ok(!calls.has(key),'only one native move per rival and field tick');
    const before=pose(r.body),command=structuredClone(input);
    const result=profile.movement.move(r,input,T,...args);
    calls.set(key,{command,before,after:pose(r.body)});
    if(ids.includes(key)&&T<=4){
      assert.equal(r.body.logicTick,T);
      assert.equal(r.body.motion.samples.length,T%4);
      if(T===4)assert.equal(r.body.motion.activeStick,input.stick,'actual latest stick object');
    }
    return result;
  }};
  const live=jungleRivals({...profile,movement},ticket,null,schedule.rivalBalances());
  let first,previous;
  assert.equal(live.rivalInput(ids[0],lineupTicks),null);
  for(let T=1;T<=4;T++){
    calls.clear();
    const clock=lineupTicks+T;
    live.step(clock);plain.step();
    assert.equal(calls.size,99);
    assert.equal(plain.rivalInput(ids[0],clock),null);
    assert.equal(live.rivalInput(ids[0],clock-1),null);
    assert.equal(live.rivalInput('jungle-1',clock),null);
    for(const [id,{command,before,after}] of calls){
      const row=live.rivalInput(id,clock);
      assert.deepEqual(row.command,command);
      assert.deepEqual(row.before,before);
      assert.deepEqual(row.after,after);
      assert.deepEqual([row.driver,row.owner,row.seat],[id,id,Number(id.slice(7))]);
      assert.deepEqual([row.fieldTick,row.frame,row.worldTick,row.sceneTick],[T,T-1,T,clock]);
      assert.deepEqual(row.basis,{rightX:1024,rightZ:0,invertedPitch:false});
      checkFrozen(row);
    }
    const pair=ids.map(id=>live.rivalInput(id,clock));
    assert.notDeepEqual(pair[0].command,pair[1].command);
    for(const [i,row] of pair.entries()){
      assert.ok(row.command.stick && row.before.grounded && row.after.grounded);
      assert.equal(row.after.activeCode,T<4?0:10);
      assert.deepEqual(row.after.activeStick,T<4?null:row.command.stick);
      if(previous)assert.deepEqual(previous[i].after,row.before);
    }
    assert.throws(()=>{pair[0].command.stick.x=0;},TypeError);
    assert.throws(()=>{pair[1].after.x=0;},TypeError);
    assert.deepEqual(live.rivalInput(ids[0],clock),pair[0]);
    if(T===1)first=pair;
    previous=pair;
    compare(live,plain);
  }
  assert.ok(first.every(row=>row.fieldTick===1 && !row.after.activeStick));
  assert.deepEqual(schedule.snapshot(),baseline);
  t.diagnostic(JSON.stringify({first,fourth:previous}));
});

test('089 · An absent seat owner differs from the driver. Catch-up publishes nothing',t=>{
  const {profile,ticket,schedule}=booked(t,true);
  const before=structuredClone(ticket),bank=schedule.rivalBalances();
  const field=jungleRivals(profile,ticket,null,bank);
  const id='stand-in-1',clock=8100;
  let jump;
  for(let T=1;T<=48;T++){
    field.step(clock+T);
    if(!jump)for(const r of field.racers){
      const row=field.rivalInput(r.driver,clock+T);
      if(row?.command.jump){jump=row;break;}
    }
  }
  const row=field.rivalInput(id,clock+48);
  assert.deepEqual([row.ticket.id,row.ticket.source,row.ticket.number,row.ticket.owner],
    [ticket.id,ticket.source,2,'Local player']);
  assert.deepEqual([row.seat,row.owner,row.driver],[1,'jungle-7',id]);
  assert.equal(field.rivalInput('jungle-7',clock+48),null);
  const restored=jungleRivals(profile,ticket,{elapsedTicks:48,pickups:field.pickups()},bank);
  compare(field,restored);
  for(const r of restored.racers){
    assert.equal(restored.rivalInput(r.driver),null);
    assert.equal(restored.rivalInput(r.driver,clock+48),null);
  }
  const other=structuredClone(row);
  field.step(clock+49);restored.step(10);
  assert.deepEqual(row,other);
  assert.equal(field.rivalInput(id,clock+48),null);
  const fresh=restored.rivalInput(id,10);
  assert.deepEqual(fresh.before,row.after);
  assert.deepEqual({...fresh,sceneTick:clock+49},field.rivalInput(id,clock+49));
  assert.deepEqual([fresh.fieldTick,fresh.frame,fresh.worldTick],[49,48,49]);
  compare(field,restored);
  assert.deepEqual(ticket,before);
  assert.deepEqual(bank,schedule.rivalBalances());
  assert.deepEqual(schedule.ticket,before);
  t.diagnostic(JSON.stringify({row,fresh,jump:jump&&[jump.driver,jump.fieldTick]}));
});
