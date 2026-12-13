import test from 'node:test';
import assert from 'node:assert/strict';
import {createTraversalScene,sceneAnchor,placeTraversal} from '../plate/traversal-scene.js';
import {readPhoneTraversal} from '../plate/phone-traversal.js';
import {createDistantActorView} from '../plate/distant-actor-view.js';
import {createDrivingAvatars} from '../plate/driving-avatars.js';

const row={id:'phone:'+'c'.repeat(64)};
const segment=readPhoneTraversal({schema:'wf.phone.traversal.v1',segments:[{samples:[
  {x:0,z:0,t:300,mode:'walk'},{x:1000,z:0,t:1300,mode:'walk'},
  {x:7000,z:0,t:2300,mode:'vehicle'},{x:8000,z:0,t:3300,mode:'walk'}
]}]}).segments[0];
const scene=()=>({mapId:'backup-strats',mode:'play',map:{worldLayout:{signature:'plate1'}},arrival:1,
  actor:{x:10,y:430,z:0},tick:50,peers:[]});

test('explicit origin, rotation and isolated fit leave the player and network poses intact',()=>{
  const current=scene(),controller=createTraversalScene(()=>current);
  controller.install(controller.begin(),row,segment,0,sceneAnchor('50 8 100 1'));
  const ghost=controller.sample(current);
  assert.deepEqual(ghost,{id:'local:traversal-replay',ghost:true,x:50,y:422,z:100});
  const view=createDistantActorView();
  assert.deepEqual(view.update([ghost],'hub',50,current.actor,1),[ghost]);
  assert.equal(view.snapshot().tracks.size,0);
  assert.deepEqual(current,scene());
  current.tick+=120;
  const endpoint=controller.sample(current);
  assert.equal(endpoint.x,50);assert.ok(Math.abs(endpoint.z-129)<1);
  current.tick+=60;
  assert.equal(controller.sample(current),null);assert.match(controller.inspect().status,/Gap/);
  current.tick+=120;assert.ok(controller.sample(current));
  current.map.worldLayout.signature='plate2';
  assert.equal(controller.sample(current),null);assert.match(controller.inspect().status,/changed/);
  assert.match(controller.inspect().revision,/plate1/);
  controller.remove();assert.equal(controller.inspect(),null);
});

test('late keyboard response and changed arrivals cannot install an obsolete replay',()=>{
  const current=scene(),controller=createTraversalScene(()=>current);
  let submit,active=true;
  const ctx={traversalScene:controller,currentVisit:()=>()=>active,edit:(label,initial,accept)=>submit=accept,returnTo3D:assert.fail};
  placeTraversal(ctx,row,segment,0,assert.fail,()=>()=>{});
  active=false;submit('0 0 0 0');assert.equal(controller.inspect(),null);
  active=true;current.arrival++;
  assert.throws(()=>submit('0 0 0 0'),/changed/);
  assert.throws(()=>sceneAnchor('1 2 3 4'),/quarter/);
  assert.throws(()=>sceneAnchor('1 -0.5 3 1'),/integer/);
});

test('car observations and lenses preserve the local replay until the resident boards',()=>{
  const state=scene(),driving=createDrivingAvatars(),controller=createTraversalScene(()=>state,driving);
  assert.equal(driving.manual,true);
  const visit=controller.begin();
  controller.install(visit,row,segment,0,sceneAnchor('24 0 48 0'));
  assert.ok(controller.sample(state)?.ghost);
  const sample={tMs:1,xMm:0,yMm:0,zMm:0,yawMrad:0};
  assert.ok(driving.accept({trip:'test',segment:0,sample},state.actor));
  for(const lens of [null,'director','follow']){
    assert.ok(driving.selectCamera(lens));
    assert.equal(driving.manual,true);
    assert.ok(controller.sample(state)?.ghost);
  }
  assert.equal(driving.setMounted(true),true);
  assert.equal(driving.manual,false);
  assert.equal(controller.sample(state),null);
  assert.throws(()=>controller.begin(),/local courtyard/);
  assert.equal(driving.setMounted(false),true);
  assert.equal(driving.manual,true);
  assert.equal(controller.sample(state),null);
  assert.ok(controller.begin());
});
