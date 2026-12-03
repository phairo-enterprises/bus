import test from 'node:test';
import assert from 'node:assert/strict';
import {createPreserveEdition} from '../plate/hollow-soul-preserve.js';

function regulator() {
  const room='campaign:regulator';
  return {room,actorID:'avatar',revision:3814,position:{u:326,v:240},receiver:{u:330,v:220},
    exitOpen:false,circuit:'verified',creditCount:0,release:null,lines:[],
    scene:{room:{id:room,label:'Last Spill regulator floor',polygon:[
      {u:-12,v:-10},{u:12,v:-10},{u:12,v:10},{u:-12,v:10}]},
    avatar:{position:{u:-4,v:0},heading:Math.PI/2},bike:{visible:false,heading:0},
    markers:[{id:'release',label:'Circuit release',position:{u:4,v:0}}],
    contacts:[{id:'campaign:dry-exit',polygon:[{u:-3,v:-8},{u:3,v:-8},{u:3,v:4},{u:-3,v:4}]}],
    shutter:{open:false,edge:[{u:-3,v:-8},{u:3,v:-8}]}}};
}

test('Preserve waits for native replay and retries the exact empty-body command after a lost reply',async()=>{
  const start=regulator();
  const next=structuredClone(start);
  next.revision++;
  next.position.u+=0.5;
  next.scene.avatar.position.u+=0.5;
  let reads=0,attempts=0;
  const client=createPreserveEdition({request:async(path,options)=>{
    if (path==='quiet-station/state') {
      assert.equal(options,undefined);
      return reads++?start:{phase:'loading',accepted:1400,total:3814};
    }
    assert.equal(path,'quiet-station/east');
    assert.deepEqual(options,{method:'POST',headers:{'X-Preserve-Player':'1','X-Revision':'3814'}});
    if (!attempts++) throw Error('Lost reply');
    return {...next,duplicate:true};
  }});
  const progress=[];
  const view=await client.open((accepted,total)=>progress.push([accepted,total]));
  assert.deepEqual(progress,[[1400,3814]]);
  assert.deepEqual(view.editionActions,[{action:'east',label:'East'}]);
  assert.deepEqual(view.bounds,{minX:-12,maxX:12,minY:-10,maxY:10});
  assert.deepEqual(view.avatar,{x:-4,y:0,facing:Math.PI/2,name:'avatar'});
  assert.deepEqual(view.landmarks[0],{id:'release',label:'Circuit release',x:4,y:0});
  assert.equal(view.lowWalks[0].barred,true);
  assert.throws(()=>client.input('release'),{status:409});
  await assert.rejects(client.input('east'),/Lost reply/);
  const recovered=await client.retry();
  assert.equal(recovered.revision,3815);
  assert.equal(recovered.avatar.x,-3.5);
  assert.equal(recovered.avatar.y,0);
  assert.equal(attempts,2);
});

test('Preserve keeps address and ordinary dialogue choices distinct, and projects native return receipts',async()=>{
  const state=regulator();
  state.canTakeAddress=true;
  state.route={exchange:true,ready:true,label:'Nell',direction:'west'};
  state.room=state.scene.room.id='campaign:highfold';
  state.scene.room.label='Highfold salvage terrace';
  state.inspection={actor:'avatar',revision:3900,text:'Receiver empty.'};
  state.returnReceipt={actionID:'returned',revision:4100,complete:true};
  state.lines=[{speaker:'NELL',text:'Say the first bit again.'}];
  state.revision=4100;
  const client=createPreserveEdition({request:async()=>state});
  const view=await client.open();
  assert.deepEqual(view.editionActions.map(choice=>choice.action),['take-address','talk']);
  assert.throws(()=>client.input('interact'),{status:409});
  assert.deepEqual(view.conversation.lines,state.lines);
  assert.deepEqual(view.records.map(entry=>entry.revision),[3900,4100]);
});

test('Waterline return keeps the mounted pose in the native room plane and uses the offered command',async()=>{
  const state=regulator();
  state.mode='riding';
  state.scene.avatar.seated=true;
  state.scene.bike={id:'bike',room:state.room,visible:true,heading:2,position:{u:1,v:2}};
  state.route={waterline:true,ready:true,command:'dismount',verb:'Dismount at the rail',objective:'Dismount at the rail.'};
  let command;
  const client=createPreserveEdition({request:async(path)=>{
    if (path!=='quiet-station/state') command=path;
    return state;
  }});
  const view=await client.open();
  assert.deepEqual(view.bike,{id:'bike',room:state.room,x:1,y:2,facing:2});
  assert.equal(view.editionActions.find(entry=>entry.action==='dismount').label,state.route.verb);
  await client.input('interact');
  assert.equal(command,'quiet-station/dismount');
});
