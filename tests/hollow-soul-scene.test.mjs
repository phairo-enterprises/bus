import test from 'node:test';
import assert from 'node:assert/strict';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';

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
