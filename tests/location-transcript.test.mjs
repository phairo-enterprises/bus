import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlateGame} from '../plate/plate-runtime.js';
import {createWorldPlay} from '../plate/world-play.js';
import {createLocationTranscript} from '../plate/location-transcript.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';

function device(){
  const files=new Map();
  return {files,clearTimeout,setTimeout,performance,localStorage:{getItem:key=>files.get(key)??null,setItem:(key,value)=>files.set(key,value)}};
}
function start(browser){
  const game=createPlateGame(null,{maps:PLATE_MAPS});
  game.start({mode:'play'});
  return {game,world:createWorldPlay(game,()=>null,()=>{},browser)};
}
test('courtyard, nested room, other map and community plate retain independent local tables on re-entry and reload',async()=>{
  const browser=device(),{game,world}=start(browser);
  const create=(name,config={})=>world.waitRooms.command({op:'create',name,...config});
  const enter=roomId=>world.waitRooms.command({op:'enter',roomId});
  const room=(await create('Courtyard table')).rooms[0];
  await world.speak('At the entrance');
  await enter(room.id);
  await world.speak('Inside the courtyard table');
  const nested=(await create('Nested booth',{visibility:'members'})).rooms.find(row=>row.parentId===room.id);
  await enter(nested.id);
  await world.speak('Session-only restricted speech');
  assert.equal(world.chatLog().at(-1).entry.text,'Session-only restricted speech');
  assert.equal([...browser.files.values()].some(raw=>raw.includes('Session-only restricted speech')),false);
  assert.ok(game.enterMap('safeside-jungle'));
  assert.equal(world.waitRooms.state().currentId,null);
  assert.deepEqual(world.waitRooms.state().rooms,[]);
  assert.deepEqual(world.chatLog(),[]);
  await world.speak('Jungle entrance');
  const second=(await create('Jungle table')).rooms[0];
  assert.equal(second.id,room.id);
  await enter(second.id);
  assert.equal(world.view(game.getState()).map.name,'Jungle table');
  await world.speak('Jungle interior');
  assert.ok(game.enterMap('backup-strats'));
  assert.equal(world.waitRooms.state().currentRoom.name,'Nested booth');
  await world.waitRooms.command({op:'leave'});
  assert.deepEqual(world.chatLog().map(r=>r.entry.text),['Inside the courtyard table']);
  await world.waitRooms.command({op:'leave'});
  assert.ok(world.enterPlate('halo'));
  assert.deepEqual(world.waitRooms.state().rooms,[]);
  assert.deepEqual(world.chatLog(),[]);
  await create('Halo table');
  assert.ok(world.leavePlate());
  assert.deepEqual(world.chatLog().map(r=>r.entry.text),['At the entrance']);
  const restored=start(browser);
  assert.equal(restored.world.waitRooms.state().rooms[0].name,'Courtyard table');
  assert.deepEqual(restored.world.chatLog().map(r=>r.entry.text),['At the entrance']);
  restored.game.enterMap('safeside-jungle');
  assert.equal(restored.world.waitRooms.state().currentId,second.id);
  assert.deepEqual(restored.world.chatLog().map(r=>r.entry.text),['Jungle interior']);
});

test('live heard speech only survives the current seat, and device history is bounded',async()=>{
  const browser=device(),journal=createLocationTranscript(browser),point={x:1,y:2,z:3};
  for(let i=0;i<54;i++)await journal.append('local/place','Local player',String(i),point,true);
  await journal.append('shared/place','Visitor','Shared whisper',point,true);
  assert.equal(journal.log('local/place').length,50);
  assert.equal(journal.log('shared/place')[0].entry.text,'Shared whisper');
  assert.ok([...browser.files.values()].every(raw=>!raw.includes('Shared whisper')));
  journal.releaseSeat();
  assert.deepEqual(journal.log('shared/place'),[]);
  assert.equal(createLocationTranscript(browser).log('local/place')[0].entry.text,'4');
});
