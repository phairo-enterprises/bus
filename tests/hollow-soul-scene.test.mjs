import test from 'node:test';
import assert from 'node:assert/strict';
import {createHollowSoulScene,hollowExplorationPeers} from '../plate/hollow-soul-scene.js';
import {BASIS_SCALE} from '../plate/plate-movement.js';

const board = {action:'READ_KILNREACH_BOARD', label:'Read the local work notice'};
const brin = {action:'ASK_BRIN', label:'Ask Brin about the return line'};
const notice = {id:board.action, revision:1252, lines:[{speaker:'NOTICE', text:'Measure Gate returns district'}]};
const room = {
  revision:1250, room:'starter:K0', roomLabel:'Kilnreach Forecourt',
  avatar:{x:233,y:125}, bounds:{minX:220,maxX:245,minY:110,maxY:145},
  landmarks:[{id:'kilnreach-board',label:'Kilnreach board',x:234,y:128},
    {id:'brin',label:'Brin',x:232,y:126}],
  lowWalks:[{barred:true,bar:{from:{x:235,y:129},to:{x:239,y:129}}}],
  bike:{room:'node:J1',x:105,y:68}, offers:[board]
};

test('preview, play and re-entry follow the heading and riding state accepted by the campaign',async()=>{
  let saved={...room,avatar:{...room.avatar,facing:Math.PI/2},bike:{...room.bike,room:room.room},mode:'on-foot'};
  const scene=createHollowSoulScene({loadClient:async()=>({
    open:async()=>saved,
    input:async()=>{saved={...saved,avatar:{...saved.avatar,facing:0},mode:'riding'};return saved;}
  })});
  const preview=await scene.prepareEntrance();
  assert.deepEqual([preview.plate.actor.lookX,preview.plate.actor.lookZ],[BASIS_SCALE,0]);
  assert.equal(preview.plate.actor.hollowSoulTraveler.seated,false);
  assert.ok(preview.plate.map.room.landmarks.some(mark=>mark.id==='bike'));
  await scene.open(preview);
  await scene.input('left');
  const rider=scene.getState().plate.actor;
  assert.deepEqual([rider.lookX,rider.lookZ],[0,-BASIS_SCALE]);
  assert.deepEqual(rider.hollowSoulTraveler,{heading:Math.PI,seated:true,seatHeading:Math.PI});
  assert.ok(!scene.getState().plate.map.room.landmarks.some(mark=>mark.id==='bike'));
  scene.close();
  await scene.open();
  assert.deepEqual(scene.getState().plate.actor,rider);
});

test('the canonical opening, movement and journal use one MAX room projection across visits',async()=>{
  let saved=room;
  const sent=[];
  const scene=createHollowSoulScene({loadClient:async()=>({
    open:async()=>saved,
    async input(action) {
      sent.push(action);
      if (action==='north') saved={...saved,revision:1251,avatar:{x:233,y:127}};
      if (action===board.action) saved={...saved,revision:1252,records:[notice],offers:[brin]};
      if (action===brin.action) saved={...saved,revision:1253,records:[notice],
        conversation:{label:'Brin',lines:[{speaker:'Brin',text:'A line committed by the campaign'}]}};
      return saved;
    }
  })});
  assert.equal(await scene.open(),true);
  const opening=scene.getState().plate;
  assert.equal(opening.map.id,'hollow-soul:starter:K0');
  assert.equal(opening.map.room.depth,280);
  assert.deepEqual(opening.map.room.floorMesh.vertices[0],[16,-430,232]);
  assert.deepEqual(opening.map.room.landmarks.map(({x,z})=>[x,z]),[[112,136],[96,152]]);
  assert.deepEqual(opening.map.room.landmarks.map(mark=>mark.id),['kilnreach-board','brin']);
  assert.deepEqual(opening.map.room.barriers,[{from:{x:120,z:128},to:{x:152,z:128}}]);
  assert.equal(scene.input(brin.action),false);
  assert.equal(await scene.input('forward'),true);
  assert.equal(scene.getState().plate.actor.z,opening.actor.z-16);
  assert.equal(scene.getState().plate.map.room.signature,opening.map.room.signature);
  assert.equal(await scene.input(board.action),true);
  assert.equal(await scene.input(brin.action),true);
  assert.deepEqual(sent,['north','READ_KILNREACH_BOARD','ASK_BRIN']);
  assert.equal(scene.getState().plate.notice,'Brin');
  scene.close();
  assert.equal(scene.getState().plate,null);
  assert.equal(await scene.open(),true);
  assert.deepEqual(scene.getState().view.records,[notice]);
  assert.equal(scene.getState().view.revision,1253);
});

test('unknown campaign rooms retain their existing rectangular projection and authority data',async()=>{
  const saved={...room,room:'later:unknown',records:[notice]};
  const scene=createHollowSoulScene({loadClient:async()=>({open:async()=>saved})});
  assert.equal(await scene.open(),true);
  const state=scene.getState(),layout=state.plate.map.room;
  assert.equal(state.view,saved);
  assert.equal(Object.hasOwn(layout,'floorMesh'),false);
  assert.deepEqual(state.plate.map.platforms,[[0,430,200]]);
  assert.deepEqual([layout.width,layout.depth],[200,280]);
  assert.deepEqual([state.plate.actor.x,state.plate.actor.y,state.plate.actor.z],[104,430,160]);
  assert.deepEqual(state.view.records,[notice]);
  assert.ok(state.actions.some(action=>action.action===board.action));
});

test('a late acknowledgment completes before the same campaign reopens',async()=>{
  let saved=room, complete;
  const inputWait=new Promise(resolve=>{complete=resolve;});
  let opened=0, enteredAction;
  const sent=new Promise(resolve=>{enteredAction=resolve;});
  const scene=createHollowSoulScene({loadClient:async()=>({
    open:async()=>{opened++;return saved;},
    input:async()=>{
      enteredAction();
      await inputWait;
      saved={...room,revision:1251,records:[notice]};
      return saved;
    }
  })});
  await scene.open();
  const input=scene.input(board.action);
  await sent;
  scene.close();
  const reopen=scene.open();
  assert.equal(opened,1);
  assert.equal(scene.getState().plate,null);
  complete();
  assert.equal(await input,false);
  assert.equal(await reopen,true);
  assert.equal(opened,2);
  assert.deepEqual(scene.getState().view.records,[notice]);
});

test('an uncertain command can only use the existing campaign retry',async()=>{
  let retried=0;
  const scene=createHollowSoulScene({loadClient:async()=>({
    open:async()=>room,
    input:async()=>{throw Error('Response lost');},
    retry:async()=>{retried++;return {...room,revision:1252,records:[notice]};}
  })});
  await scene.open();
  assert.equal(await scene.input(board.action),false);
  assert.equal(scene.getState().canRetry,true);
  assert.equal(scene.input(board.action),false);
  assert.equal(await scene.retry(),true);
  assert.equal(retried,1);
  assert.deepEqual(scene.getState().view.records,[notice]);
  assert.equal(scene.getState().canRetry,false);
});

test('both map entries play inside the cabinet while a guest journal request is outstanding',async()=>{
  let finishGuest,started;
  const contacted=new Promise(resolve=>{started=resolve;});
  const scene=createHollowSoulScene({loadClient:async()=>({open:()=>{
    started();
    return new Promise(resolve=>{finishGuest=resolve;});
  }})});
  const guest=scene.open();
  await contacted;
  scene.close();
  assert.equal(await scene.open('rooms'),true);
  const opening=scene.getState(),door=opening.actions.find(a=>a.action==='cross:starter:K10:to');
  assert.equal(Object.hasOwn(opening.plate.actor,'hollowSoulTraveler'),false);
  assert.equal(opening.view.room,'starter:K0');
  assert.ok(door);
  assert.deepEqual(hollowExplorationPeers(opening.view,[
    {space:'exploration',residentId:'sandbox-B0005',ordinal:5,walk:{room:'starter:K0',x:232,y:126}},
    {space:'chamber',residentId:'sandbox-B0006'}]),[{id:'sandbox-B0005',name:'B0005',x:80,z:80,
      y:430,grounded:true,kind:'approximation',approximate:true,bot:true,ordinal:5}]);
  assert.equal(await scene.input(door.action),true);
  assert.equal(scene.getState().plate.map.room.floorMesh.id,'floor-starter:K10');
  scene.close();
  assert.equal(await scene.open('design'),true);
  const entry=scene.getState();
  assert.equal(entry.view.room,'design:A0:0');
  assert.ok(entry.plate.map.room.floorMesh.colors.length);
  assert.equal(await scene.input('forward'),true);
  assert.equal(scene.getState().plate.map,entry.plate.map);
  finishGuest(room);
  assert.equal(await guest,false);
  assert.equal(scene.getState().view.room,'design:A0:0');
  scene.close();
  assert.equal(await scene.open('rooms'),true);
  assert.equal(scene.getState().view.room,'starter:K10');
});
