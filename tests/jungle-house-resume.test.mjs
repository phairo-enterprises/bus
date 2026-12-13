import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createWorldPlay} from '../plate/world-play.js';
import {WORLD_ACTIVITY_MAPS} from '../plate/activities-world.js';
import {jungleKey} from '../plate/jungle-device.js';
import {junglePlayer as player} from '../plate/jungle-schedule.js';
const holder='jungle-2';

// Synthetic finished records only. No finish, payout or claim operation.
function saved(two){
  const n=two?2:1;
  const schedule={version:1,globs:1,banked:0,claims:two?1:0,issued:n,holder,
    winner:two?player:holder,residents:two?[holder,player]:[holder],away:two,
    ticket:{kind:'race',source:'rat-001/super-s9-r8-1',destination:'rat-001',owner:player,
      phase:'finished',remaining:0,full:true,id:n,number:n,defender:two?holder:null,
      absent:two,place:two?1:2,ticks:two?18045:18100,coins:75,extra:two?0:50}};
  const data=new Map([[jungleKey,JSON.stringify({version:1,schedule})]]);
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),
    read:()=>JSON.parse(data.get(jungleKey)).schedule};
}
const house=s=>[s.holder,s.away,s.residents,s.winner];

async function fixture(t,two){
  const device=saved(two),notes=[];
  let game,world;
  t.after(()=>game?.destroy());
  async function boot(){
    game?.destroy();
    game=createPlateGame(null,{maps:WORLD_ACTIVITY_MAPS,sharedJungleGround:sharedJungleWorld});
    world=createWorldPlay(game,()=>null,m=>notes.push(m),{performance,clearTimeout,crypto:{getRandomValues:a=>a.fill(7)}});
    await game.prepareCourt();
    await world.jungle.prepare();
    game.start({mode:'play'});
    world.openJungleDevice(device);
    assert.ok(game.setRatRaceActive(true));
    assert.ok(world.jungle.active() && !world.jungle.blocked && !world.live());
    assert.deepEqual(world.jungle.status,device.read());
    assert.equal(world.frame,null);
    return world.jungle;
  }
  function act(cmd){
    assert.ok(world.actions.some(([,key])=>key===cmd),'Available action '+cmd);
    assert.ok(world.action(cmd));
  }
  function visit(stay=false){
    act('enterHouse');
    assert.equal(game.mapId,'world-house');
    const a=world.frame.app;
    assert.equal(a.room,'house');
    assert.deepEqual([a.houseOwner,a.housing.away,a.housing.residents],house(device.read()).slice(0,3));
    assert.ok(!world.actions.some(([,cmd])=>cmd==='trade'));
    act('mission');
    if(two){
      act('trade');
      assert.deepEqual(a.housing.offer,{from:holder,to:player});
      act('trade');
      assert.equal(a.housing.offer,null);
      assert.equal(notes.at(-1),'Title transferred');
    }
    const wanted=two?[player,false,[player,holder],player]:[holder,true,[holder],holder];
    assert.deepEqual(house(world.jungle.status),wanted);
    assert.deepEqual([a.houseOwner,a.housing.away,a.housing.residents],wanted.slice(0,3));
    if(stay)return wanted;
    act('leaveRoom');
    assert.equal(game.mapId,game.courtyardMap.id);
    assert.equal(world.frame,null);
    const scene=world.capture({portable:false});
    assert.deepEqual([scene.app.room,scene.app.outer,scene.app.visits],['world',null,1]);
    assert.deepEqual([scene.app.houseOwner,scene.app.housing.away,scene.app.housing.residents],wanted.slice(0,3));
    return wanted;
  }
  return {device,boot,visit,wait:ticks=>game.step(ticks),scene:()=>world.capture({portable:false})};
}

for(const two of [false,true])test(two?'Completed title trade survives restart and reserves chair 1':
  'Owner away survives restart and reserves chair 2',async t=>{
  const {device,boot,visit}=await fixture(t,two);
  const before=device.read();
  await boot();
  const wanted=visit();
  const [owner,away,residents]=wanted;
  assert.deepEqual(device.read(),{...before,holder:owner,away,residents});
  const j=await boot();
  assert.deepEqual(house(j.status),wanted);
  const ticket=j.request('race');
  assert.deepEqual([ticket.number,ticket.defender,ticket.absent],[two?1:2,owner,away]);
  const reopened=await boot();
  assert.ok(reopened.pendingResume && reopened.resume());
  assert.deepEqual(reopened.ticket,ticket);
  assert.deepEqual(house(reopened.status),wanted);
});

test('A confirmed title trade while a reservation awaits resume survives rejoin',async t=>{
  const {device,boot,visit,scene}=await fixture(t,true);
  const ticket=(await boot()).request('race');
  assert.equal(ticket.number,2);
  const j=await boot();
  assert.ok(j.pendingResume);
  const before=JSON.parse(device.getItem(jungleKey)).scene;
  const confirmed=visit();
  assert.ok(j.persist());
  const stored=house(device.read());
  assert.ok(j.resume());
  assert.deepEqual(j.ticket,ticket);
  const resumed=house(j.status);

  assert.deepEqual(resumed,confirmed,'Resume discarded the confirmed house transfer');
  assert.deepEqual(stored,confirmed);
  const after=JSON.parse(device.getItem(jungleKey)).scene;
  assert.deepEqual(after.session,before.session);
  assert.deepEqual(after.sharedPlate.registeredRace,before.sharedPlate.registeredRace);
  assert.deepEqual(after.sharedPlate.jungleSchedule.ticket,ticket);
  assert.equal(scene().app.houseOwner,player);
  assert.deepEqual(scene().app.housing.residents,[player,holder]);
  const reopened=await boot();
  assert.ok(reopened.resume());
  assert.deepEqual(house(reopened.status),confirmed);
  assert.equal(scene().app.houseOwner,player);
});

test('closing in the house preserves the departure and the latest owner on one reservation',async t=>{
  const {device,boot,visit,wait,scene}=await fixture(t,true);
  const j=await boot();
  const ticket=j.request('race');
  wait(237);
  const departure=scene();
  const confirmed=visit(true);
  wait(44);
  assert.ok(j.persist());
  const save=JSON.parse(device.getItem(jungleKey));
  assert.deepEqual(save.scene.session,departure.session);
  assert.deepEqual(save.scene.sharedPlate.registeredRace,departure.sharedPlate.registeredRace);
  assert.deepEqual(house(save.schedule),confirmed);
  const reopened=await boot();
  assert.ok(reopened.resume());
  assert.deepEqual(reopened.ticket,{...ticket,remaining:ticket.remaining-237});
  assert.equal(reopened.status.globs,0);
  assert.deepEqual(house(reopened.status),confirmed);
  assert.equal(scene().app.houseOwner,player);
});

test('leaving during a spectator countdown cannot rewind the reservation or consume a pass',async t=>{
  const {device,boot,visit,wait,scene}=await fixture(t,true);
  const j=await boot();
  const ticket=j.request('spectator');
  wait(311);
  const departure=scene();
  visit(true);
  wait(61);
  const snapshot=JSON.parse(device.getItem(jungleKey));
  assert.deepEqual(snapshot.scene.session,departure.session);
  assert.equal(snapshot.schedule.claims,1);
  assert.equal(snapshot.schedule.globs,1);
  const reopened=await boot();
  assert.ok(reopened.resume());
  assert.deepEqual(reopened.ticket,{...ticket,remaining:ticket.remaining-311});
  assert.equal(reopened.status.claims,1);
  assert.equal(reopened.status.globs,1);
});

test('a denied device getter blocks spending and preserves the previous file',async t=>{
  const device=saved(false),before=device.getItem(jungleKey),messages=[];
  const game=createPlateGame(null,{sharedJungleGround:sharedJungleWorld});
  t.after(()=>game.destroy());
  const world=createWorldPlay(game,()=>null,message=>messages.push(message),{performance,clearTimeout});
  game.start({mode:'play'});
  let accesses=0;
  const browser={get localStorage(){
    if(!accesses++)throw new DOMException('Denied','SecurityError');
    return device;
  }};
  world.openJungleDevice(()=>browser.localStorage);
  assert.equal(world.jungle.blocked,true);
  assert.equal(world.jungle.request('race'),false);
  assert.equal(world.jungle.request('spectator'),false);
  assert.equal(world.jungle.persist(),false);
  assert.ok(messages.length);
  assert.equal(browser.localStorage.getItem(jungleKey),before);
});
