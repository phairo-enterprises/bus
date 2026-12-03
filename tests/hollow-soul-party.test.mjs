import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createPartyEdition} from '../plate/hollow-soul-party.js';
import {addPartyProps} from '../plate/hollow-soul-assets/tinwater-yard.js';

const square=(u,v)=>[{u:-u,v:-v},{u,v:-v},{u,v},{u:-u,v}];
function opening(edition) {
  const yard=edition==='tinwater',revision=yard?1:821;
  const actorID='unplayed-counterpart',room=yard?'starter:B0':'node:J1';
  return {revision,activeActorID:actorID,views:[{actorID,protagonist:'Soul',active:true,
    room:{id:room,polygon:square(yard?8:12,yard?8:12)},avatar:{position:{u:0,v:yard?0:-6},heading:0},
    mode:yard?'on-foot':'riding',bike:{room:yard?'starter:B2':room,position:yard?null:{u:0,v:-6},heading:1.2},
    resources:{hp:3,maxHP:3,remainingPortions:3},bikeResource:{units:yard?6400:5168},
    combatInput:{bound:false},markers:[],contacts:[],works:{ownIntact:false,ownDamaged:false}}],
    actions:yard?[{choice:9000,yardAction:'meet',label:'Speak to Lio about the folded straps'}]:
      [{choice:1,type:'DISMOUNT'}],story:[]};
}

test('the original party command receipt is reused after an interrupted response',async()=>{
  const raw=opening('tinwater'),calls=[];
  const request=async(path,options={})=>{
    assert.match(path,/^party\/tinwater\/(state|command)$/);
    if(!options.body)return {view:raw};
    calls.push(structuredClone(options.body));
    if(calls.length===1){
      raw.revision++;
      raw.story=[{act:'meet',actor:raw.activeActorID,sequence:2,lines:[{speaker:'LIO',text:'They said you might get it out.'}]}];
      throw Error('Response interrupted');
    }
    return {view:raw,duplicate:true};
  };
  const client=createPartyEdition({edition:'tinwater',request});
  const start=await client.open();
  assert.equal(start.avatar.name,'Soul');
  assert.deepEqual(start.bounds,{minX:-8,maxX:8,minY:-8,maxY:8});
  assert.equal(start.editionActions.some(a=>a.action==='interact'),true);
  await assert.rejects(client.input('interact'),/interrupted/);
  assert.throws(()=>client.input('west'),/unavailable/);
  const saved=await client.retry();
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(calls[0].command,'choose 1 9000');
  assert.equal(calls[0].actorID,'unplayed-counterpart');
  assert.equal(calls[0].expectedRevision,1);
  assert.equal(saved.revision,2);
  assert.equal(saved.conversation.lines[0].speaker,'LIO');
});

test('a separate Mill Verge slot uses its own bike state and only offered crossings',async()=>{
  const raw=opening('mill-verge'),actor=raw.views[0];
  actor.contacts=[{id:'G1R:to',target:'edge:G1R',polygon:square(3,6),offered:true},
    {id:'old-service:entry',target:'old-service:V0',polygon:square(1,1),offered:false}];
  const client=createPartyEdition({edition:'mill-verge',request:async path=>{
    assert.equal(path,'party/mill-verge/state');
    return {view:raw};
  }});
  const saved=await client.open();
  assert.equal(saved.revision,821);
  assert.equal(saved.mode,'riding');
  assert.equal(saved.avatar.facing,actor.avatar.heading);
  assert.deepEqual(saved.bike,{room:'node:J1',facing:actor.bike.heading,x:0,y:-6});
  assert.equal(saved.resourceUnits,5168);
  const ids=saved.editionActions.map(a=>a.action);
  assert.ok(ids.includes('choose 821 1')&&ids.includes('contact G1R:to'));
  assert.ok(!ids.includes('interact')&&!ids.includes('contact old-service:entry'));
  assert.throws(()=>client.input('contact old-service:entry'),/unavailable/);
});

test('the authored yard meshes use the room-local saved positions and shared canvas scale',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const state={phase:'queue',frame:{u:4,v:2},bench:{u:0,v:0},lio:{u:0,v:0},display:{u:0,v:0},
    bay:{u:3,v:-4},gate:{u:-6,v:0},wheels:{u:-3,v:4}};
  const parent=new T.Group(),resources=[];
  const room={floor:430,editionTransform:{minX:-8,maxY:8,scale:8},editionYard:state};
  addPartyProps(T,parent,r=>{resources.push(r);return r;},room);
  parent.updateMatrixWorld(true);
  assert.equal(parent.children.length,1);
  const fork=parent.children[0].children[0].children[1];
  assert.deepEqual(fork.getWorldPosition(new T.Vector3()).toArray(),[96,-430,48]);
  assert.equal(resources.length,1);
  resources[0].dispose();
});

test('the original parked bike stays at the saved Mill Verge point and heading',()=>{
  const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
  const parent=new T.Group(),resources=[];
  const room={floor:430,editionTransform:{minX:-12,maxY:12,scale:8},
    editionParkedBike:{x:0,y:-6,heading:Math.PI/2,id:'counterpart-bike'}};
  addPartyProps(T,parent,r=>{resources.push(r);return r;},room);
  parent.updateMatrixWorld(true);
  const bike=resources[0].group;
  assert.equal(bike.userData.bodyId,'counterpart-bike');
  assert.equal(bike.children.length,8);
  assert.deepEqual(bike.getWorldPosition(new T.Vector3()).toArray(),[96,-430,144]);
  const nose=new T.Vector3(0,0,1).applyMatrix4(bike.matrixWorld);
  assert.deepEqual(nose.toArray().map(Math.round),[104,-430,144]);
  for(const resource of resources)resource.dispose();
  assert.equal(bike.children.length,0);
});
