import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {createJungleSchedule,lineupTicks} from '../plate/jungle-schedule.js';
import {parseSceneSnapshot} from '../world/scene-snapshots.js';

async function session(t,name){
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  game.start({mode:'play'});
  const world=createWorldPlay(game,()=>null,()=>{});
  if(name)assert.ok(world.setPlayerName(name));
  const race=world.jungle,bodies=new Set(),step=race.step;
  // Observe the live body, not getState()'s newly allocated display pose.
  race.step=(map,connected,body,tick)=>{
    bodies.add(body);
    return step(map,connected,body,tick);
  };
  await race.prepare();
  return {game,world,race,bodies};
}

async function approach(t,name){
  const ctx=await session(t,name);
  const {game,world,race}=ctx,map=game.courtyardMap;
  const {id,number,owner}=race.request('race');
  assert.equal(owner,'Local player');
  const seat=map.sharedJungle.lineup.seats[number-1];
  const onBlock=()=>occupiesStartingBlock(map.space,seat,game.getState().actor);
  assert.equal(number,1);
  assert.equal(onBlock(),false);
  assert.equal(game.getMovementSource(),'gravy');
  // Stage approach from jungle-world-phase.test.mjs. No body placement.
  for(const [keys,ticks] of [[['left','backward'],283],[['backward'],538],[['right','backward'],122],[[],18]]){
    for(const key of keys)game.press(key);
    game.step(ticks);
    for(const key of keys)game.press(key,false);
    if(game.getState().tick===283)assert.equal(race.lockStart(id),false);
  }
  assert.ok(onBlock());
  assert.equal(race.ticket.remaining,lineupTicks-961);
  assert.equal(ctx.bodies.size,1);
  if(name)assert.equal(world.view(game.getState()).actor.name,name);
  return {...ctx,id,onBlock};
}

test('named local representative stays on the assigned support through the committed signal',async t=>{
  const {race,world,game,id,bodies}=await approach(t,'Alder');
  assert.equal(world.setPlayerName('Birch'),false);
  const before=race.ticket;
  assert.equal(race.lockStart(id+1),false);
  assert.equal(race.lockStart(id),true);
  assert.equal(race.lockStart(id),false);
  assert.deepEqual(race.ticket,{...before,startLock:'held'});
  game.setPaused(true);
  game.step(2);
  assert.deepEqual(race.ticket,{...before,startLock:'held'});
  game.setPaused(false);
  assert.equal(JSON.stringify(race.save()).includes('Alder'),false);
  game.step(before.remaining-1);
  assert.equal(race.ticket.remaining,1);
  assert.equal(race.ticket.startLock,'held');
  game.step();
  assert.deepEqual(race.ticket,{...before,remaining:0,phase:'racing'});
  assert.equal(game.getState().tick,lineupTicks);
  assert.equal(bodies.size,1);
  assert.equal(race.lockStart(id),false);
  assert.equal(race.status.globs,0);
  assert.equal(race.status.claims,0);
});

test('a grounded exit and re-entry cannot repair a locked ticket or change its clock',async t=>{
  const {race,game,id,onBlock,bodies}=await approach(t,'Birch');
  assert.ok(race.lockStart(id));
  for(const key of ['left','right']){
    game.press(key);
    for(let i=0;i<180 && onBlock()===(key==='left');i++)game.step();
    game.press(key,false);
    assert.equal(game.getState().actor.grounded,true);
    t.diagnostic(JSON.stringify({key,tick:game.getState().tick,onBlock:onBlock(),lock:race.ticket.startLock}));
    assert.equal(onBlock(),key==='right');
    assert.equal(race.ticket.startLock,'broken');
    assert.equal(race.lockStart(id),false);
  }
  game.step(race.ticket.remaining-1);
  assert.ok(onBlock());
  assert.equal(race.ticket.phase,'reserved');
  game.step();
  assert.equal(race.ticket.phase,'forfeit');
  assert.equal(game.getState().tick,lineupTicks);
  assert.equal(bodies.size,1);
  assert.equal(race.status.claims,0);
  assert.equal(race.status.globs,0);
  assert.equal(race.status.winner,null);
});

test('the lock and an airborne breach each survive a native World save',async t=>{
  const a=await approach(t,'Cedar');
  assert.ok(a.race.lockStart(a.id));
  const snapshot=c=>parseSceneSnapshot(c.world.capture({asText:true}));
  const b=await session(t,'Cedar');
  assert.ok(b.world.restore(snapshot(a)));
  assert.equal(b.race.ticket.startLock,'held');
  b.game.press('jump');b.game.step();b.game.press('jump',false);
  assert.equal(b.game.getState().actor.grounded,false);
  assert.equal(b.race.ticket.startLock,'broken');
  b.game.step(70);
  assert.equal(b.game.getState().actor.grounded,true);
  const c=await session(t,'Cedar');
  assert.ok(c.world.restore(snapshot(b)));
  assert.equal(c.race.ticket.startLock,'broken');
  c.game.step(c.race.ticket.remaining);
  assert.equal(c.race.ticket.phase,'forfeit');
  const file=a.race.save();
  file.ticket.startLock='unknown';
  assert.throws(()=>createJungleSchedule(a.game.courtyardMap.sharedJungle,file),/Invalid/);
});

test('no implicit lock or change to the original signal-only admission',async t=>{
  const {game,race,id,onBlock}=await approach(t);
  assert.equal(race.lockStart(id),false);
  game.press('jump');game.step();game.press('jump',false);
  assert.ok(!onBlock());
  assert.equal(race.ticket.startLock,undefined);
  game.step(race.ticket.remaining);
  assert.ok(onBlock());
  assert.equal(race.ticket.phase,'racing');
});

test('a restored reservation binds only to the current World and survives its replacement courtyard',async t=>{
  const snap=c=>parseSceneSnapshot(c.world.capture({asText:true}));
  const a=await approach(t,'Alder');
  const restore=async prior=>{
    const b=await session(t,'Alder'),old=b.game.courtyardMap;
    const scene=snap(prior);
    assert.ok(b.world.restore(scene));
    const current=b.game.courtyardMap;
    assert.notEqual(old,current);
    assert.equal(current.sharedJungle,old.sharedJungle);
    assert.equal(b.game.getState().map,current);
    assert.equal(b.race.active(),true);
    assert.equal(snap(b).session.tick,scene.session.tick);
    assert.deepEqual(b.race.ticket,prior.race.ticket);
    assert.equal(b.race.lockStart(a.id),false);
    b.game.step();
    const {actor}=b.game.getState();
    assert.ok(occupiesStartingBlock(current.space,current.sharedJungle.lineup.seats[0],actor));
    assert.equal(snap(b).session.tick,scene.session.tick+1);
    t.diagnostic(JSON.stringify({sameCourt:old===current,sameCourse:old.sharedJungle===current.sharedJungle,
      current:b.game.getState().map===current,sceneTick:scene.session.tick,localTick:b.game.getState().tick,
      remaining:b.race.ticket.remaining,lock:b.race.ticket.startLock}));
    return b;
  };
  const b=await restore(a);
  assert.equal(b.race.lockStart(a.id),true);
  const c=await restore(b);
  assert.equal(c.race.ticket.startLock,'held');
  const last=c.game.courtyardMap;
  c.game.refreshWorldLayout();
  assert.notEqual(c.game.courtyardMap,last);
  assert.equal(c.game.courtyardMap.sharedJungle,last.sharedJungle);
  c.game.step(c.race.ticket.remaining);
  assert.equal(c.bodies.size,1);
  assert.equal(c.race.ticket.phase,'racing');
  assert.equal(c.game.getState().race.ranked,false);
  assert.equal(c.game.getState().race.elapsedTicks,0);
  assert.equal(c.race.status.globs,0);
  assert.equal(snap(c).session.tick,lineupTicks);
});
