import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createNativeMapClient} from '../plate/hollow-soul-walk.js';
import {createCriticalWalkExtension} from '../plate/hollow-soul-critical-walk.js';
import {hollowSoulCriticalContacts as contacts,hollowSoulCriticalRooms as rooms} from '../plate/hollow-soul-critical-geometry.js';
import {hollowSoulContacts as nativeContacts,hollowSoulRooms as nativeRooms} from '../plate/hollow-soul-native-geometry.js';

const ext=createCriticalWalkExtension();
const anchors=new Set(['node:J0','edge:G1R','node:J1']);
function point(room,[u,v]) {
  const p=rooms[room].placement;
  if (p.kind==='authored-node') return [200+p.positionMeters.x+u,30+p.positionMeters.z+v];
  return [200+p.path[0].x+u*p.lateralXZ.z+v*p.lateralXZ.x,30+p.path[0].z-u*p.lateralXZ.x+v*p.lateralXZ.z];
}
test('every structural contact admits an integer cursor from its actual patch and returns without displacement',()=>{
  for (const c of contacts.filter(c=>!c.rooms.every(r=>anchors.has(r)))) {
    for (const [side,id] of c.rooms.entries()) {
      const target=c.rooms[1-side],region=c.localRegions[side].map(p=>point(id,p));
      const x=region.reduce((n,p)=>n+p[0],0)/region.length,y=region.reduce((n,p)=>n+p[1],0)/region.length;
      const state={room:id,x:Math.round(x),y:Math.round(y),revision:0};
      assert.ok(ext.view(state)?.offers.some(o=>o.action==='cross:'+c.id),c.id+' '+id);
      const next=ext.step(state,'cross:'+c.id);
      assert.deepEqual(next,{...state,room:target,revision:1},c.id);
      assert.deepEqual(ext.step(next,'cross:'+c.id),{...state,revision:2});
      assert.ok(Math.abs(ext.view(state).avatar.height-ext.view(next).avatar.height)<1e-7,c.id);
    }
  }
});
test('all rotated corridors support ordinary cardinal walking between their source doorways',()=>{
  for (const [room,source] of Object.entries(rooms)) {
    if (source.placement.kind!=='authored-connection' || anchors.has(room)) continue;
    const exits=contacts.filter(c=>c.rooms.includes(room));
    const centroid=c=>{
      const p=c.localRegions[1].map(v=>point(room,v));
      return {x:Math.round(p.reduce((n,v)=>n+v[0],0)/p.length),y:Math.round(p.reduce((n,v)=>n+v[1],0)/p.length)};
    };
    const start={room,...centroid(exits[0]),revision:0},dest=centroid(exits[1]);
    let s=start;
    for (let i=0;i<400 && (s.x!==dest.x || s.y!==dest.y);i++) {
      const dx=dest.x-s.x,dy=dest.y-s.y;
      const options=[[Math.abs(dx),dx>0?'east':'west'],[Math.abs(dy),dy>0?'north':'south']].sort((a,b)=>b[0]-a[0]);
      let n=s;
      for (const [distance,action] of options) {
        if (distance && (n=ext.step(s,action))!==s) break;
      }
      assert.notEqual(n,s,room);s=n;
    }
    assert.equal(s.x,dest.x,room);assert.equal(s.y,dest.y,room);
    const mesh=ext.projectFloor(ext.view(s),8,430);
    assert.ok(mesh.vertices.length>0 && mesh.triangles.every(i=>i>=0 && i<mesh.vertices.length));
  }
});
test('slope height follows the same vertices as the rendered floor',()=>{
  const room='edge:C21',r=rooms[room],p=r.placement.path;
  const x=(p[1].x+p[2].x)/2+200,y=(p[1].z+p[2].z)/2+30;
  const v=ext.view({room,x,y,revision:1}),mesh=ext.projectFloor(v,8,430);
  assert.equal(v.avatar.height,3);
  assert.ok(mesh.vertices.some(([,height])=>height===6*8-430));
  assert.ok(mesh.support.some(s=>Math.abs(s.gradeX)+Math.abs(s.gradeZ)>0));
});
test('public map walk crosses from Waterline into the critical map and reopens the same position',async()=>{
  let saved=JSON.stringify({room:'node:J0',x:200,y:30,revision:3});
  const storage={getItem:()=>saved,setItem:(_key,value)=>{saved=value;}};
  const client=await createNativeMapClient(storage);
  assert.equal(client.open().room,'node:J0');
  assert.ok(client.open().offers.some(o=>o.action==='cross:C10:from'));
  const edge=client.input('cross:C10:from');
  assert.equal(edge.room,'edge:C10');
  assert.equal(typeof edge.exploreFloor,'function');
  assert.equal((await createNativeMapClient(storage)).open().room,edge.room);
  const returned=client.input('cross:C10:from');
  assert.equal(returned.room,'node:J0');
  assert.deepEqual(returned.avatar, {x:200,y:30});
});

test('a fresh player walks all 106 native and structural spaces, crossing every shared seam in both directions',async()=>{
  // Only native contacts at the three shared locations enter the registry twice.
  const nativeIds=new Set(nativeContacts.map(c=>c.id));
  const duplicates=contacts.filter(c=>nativeIds.has(c.id));
  assert.deepEqual(duplicates.map(c=>c.id).sort(),['G1R:from','G1R:to']);
  assert.deepEqual(Object.keys(rooms).filter(id=>Object.hasOwn(nativeRooms,id)).sort(),[...anchors].sort());
  const graph=new Map();
  for (const c of [...nativeContacts,...contacts.filter(c=>!nativeIds.has(c.id))]) {
    const [a,b]=c.rooms;
    for (const [id,target] of [[a,b],[b,a]]) {
      if (!graph.has(id)) graph.set(id,[]);
      graph.get(id).push({id:c.id,target});
    }
  }
  let saved=null;
  const storage={getItem:()=>saved,setItem:(_key,value)=>{saved=value;}};
  const client=await createNativeMapClient(storage);
  let current=client.open();
  assert.equal(current.room,'starter:K0');
  const walked=new Set(),crossed=new Set();
  function travel(gate) {
    const start=current.room,action='cross:'+gate.id;
    const mark=current.landmarks.find(m=>m.id===gate.id || m.id==='critical-'+gate.id);
    assert.ok(mark,'Missing doorway '+gate.id+' in '+start);
    // Use the closest integer point to the player's visible doorway marker.
    for(let steps=0; !current.offers.some(o=>o.action===action); steps++) {
      assert.ok(steps<500,'Failed to reach '+gate.id+' in '+start);
      const dx=Math.round(mark.x)-current.avatar.x,dy=Math.round(mark.y)-current.avatar.y;
      const options=[[Math.abs(dx),dx>0?'east':'west'],[Math.abs(dy),dy>0?'north':'south']].sort((a,b)=>b[0]-a[0]);
      const revision=current.revision;
      for(const [distance,move] of options) {
        if (!distance)continue;
        current=client.input(move);
        assert.equal(current.room,start,'Doorway approach left the room before selection');
        if(current.revision!==revision)break;
      }
      assert.ok(current.revision>revision,'No walking step toward '+gate.id+' in '+start);
    }
    const {x,y,height=0}=current.avatar;
    current=client.input(action);
    assert.equal(current.room,gate.target,'Wrong destination at '+start+' '+gate.id);
    assert.equal(current.avatar.x,x);
    assert.equal(current.avatar.y,y);
    assert.ok(Math.abs((current.avatar.height??0)-height)<1e-7,'Height changed at '+gate.id);
    crossed.add(start+'/'+gate.id);
  }
  function visit() {
    const start=current.room;walked.add(start);
    for(const gate of graph.get(start)) {
      if(crossed.has(start+'/'+gate.id))continue;
      travel(gate);
      if(!walked.has(current.room))visit();
      travel({id:gate.id,target:start});
    }
  }
  visit();
  assert.equal(current.room,'starter:K0');
  assert.deepEqual(walked,new Set([...Object.keys(nativeRooms),...Object.keys(rooms)]));
  assert.equal(walked.size,106);
  assert.equal(crossed.size,2*(nativeContacts.length+contacts.length-duplicates.length));
  assert.deepEqual((await createNativeMapClient(storage)).open().avatar,current.avatar);
});

test('saved coordinates outside a rotated footprint or outside an authored room restart at the entrance',async()=>{
  const badStates=[
    {room:'edge:A01',x:167,y:-34,revision:4}, // Inside the diagonal corridor's AABB only.
    {room:'node:J0',x:212.01,y:30,revision:4}, // Just beyond an exact shared footprint.
    {room:'starter:K0',x:232,y:137,revision:4},
    {room:'not-a-room',x:232,y:126,revision:4},
    {room:'starter:K0',x:232,y:126,revision:-1}
  ];
  for (const state of badStates) {
    const {open}=await createNativeMapClient({getItem:()=>JSON.stringify(state)});
    const view=open();
    assert.deepEqual([view.room,view.avatar.x,view.avatar.y,view.revision],['starter:K0',232,126,0]);
  }
  const valid={room:'node:J0',x:212,y:30,revision:4};
  const client=await createNativeMapClient({getItem:()=>JSON.stringify(valid)});
  const view=client.open();
  assert.deepEqual([view.room,view.avatar.x,view.avatar.y,view.revision],['node:J0',212,30,4]);
  assert.equal(client.input('cross:G3R:from').revision,view.revision);
});

test('a loaded critical junction shows the original sloping approach and its landing before crossing',()=>{
  const node='node:R2E',p=rooms[node].placement.positionMeters;
  const view=ext.view({room:node,x:p.x+200,y:p.z+30,revision:0});
  const mesh=ext.projectFloor(view,8,430);
  assert.ok(mesh.support.some(s=>Math.abs(s.gradeX)+Math.abs(s.gradeZ)>0));
  assert.ok(mesh.vertices.some(([,,z])=>z<0||z>(view.bounds.maxY-view.bounds.minY)*8)||
    mesh.vertices.some(([x])=>x<0||x>(view.bounds.maxX-view.bounds.minX)*8));
  assert.equal(view.avatar.height,0);
});
