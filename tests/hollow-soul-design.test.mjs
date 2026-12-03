import test from 'node:test';
import assert from 'node:assert/strict';
import {hollowSoulLocations} from '../plate/hollow-soul-atlas.js';
import {createDesignMapClient,designMapRoom,projectDesignFloor} from '../plate/hollow-soul-design.js';
import {stepDesignAvatar} from '../plate/hollow-soul-design-layout.js';

const allRooms=hollowSoulLocations.flatMap(site=>site.spaces.map((_,i)=>'design:'+site.id+':'+i));
const moves=[['north',0,1],['south',0,-1],['west',-1,0],['east',1,0]];
const saveKey='max.hollow-soul.design-exploration.v1';
function at(room,x,y){
  const data=new Map([[saveKey,JSON.stringify({room,x,y})]]);
  const storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  return {client:createDesignMapClient({storage}),storage,data};
}

function routesFrom(layout,x,y){
  const points=[{x,y,previous:-1}],visited=new Set([x+','+y]),routes=new Map();
  for(let i=0;i<points.length;i++){
    const p=points[i];
    for(const d of layout.doors){
      if(!d.exit||routes.has(d.destination)||Math.abs(p.x-d.x)+Math.abs(p.y-d.y)>5)continue;
      let j=i;const actions=[];
      while(points[j].previous!==-1){actions.push(points[j].action);j=points[j].previous;}
      routes.set(d.destination,actions.reverse());
    }
    if(routes.size===layout.doors.filter(d=>d.exit).length)return routes;
    for(const [action,dx,dy] of moves){
      const next=stepDesignAvatar(layout,p.x,p.y,dx,dy),key=next.x+','+next.y;
      if(visited.has(key))continue;
      visited.add(key);points.push({...next,previous:i,action});
    }
  }
  return routes;
}

test('every design space and parking area is connected from the cabinet through its physical doors',()=>{
  assert.equal(hollowSoulLocations.filter(s=>s.id.startsWith('PORT_')).length,3);
  assert.equal(hollowSoulLocations.length-3,36);
  assert.equal(allRooms.length-3,108);
  const entrance=createDesignMapClient({storage:null}).open(),queue=[entrance.room],visited=new Set(queue);
  for(let i=0;i<queue.length;i++){
    const room=queue[i],layout=designMapRoom(room),center=layout.span/2;
    const exits=layout.doors.filter(d=>d.exit);
    const paths=routesFrom(layout,center,center);
    assert.equal(paths.size,exits.length,room+' has an unreachable door');
    for(const exit of exits){
      const {client}=at(room,center,center);
      for(const move of paths.get(exit.destination))client.input(move);
      const offer=client.open().offers.find(o=>o.action==='door:'+exit.destination);
      assert.ok(offer,room+' does not offer '+exit.destination);
      const next=client.input(offer.action);
      assert.equal(next.room,exit.destination);
      const reciprocal=next.designGeometry.doors.find(d=>d.destination===room);
      assert.equal(next.avatar.x,reciprocal.x);
      assert.equal(next.avatar.y,reciprocal.y);
      // Every arrival must reach the interior. Reversing its inward path need
      // not use the same lattice because a doorway may center on a half tile.
      const routeOut=routesFrom(next.designGeometry,next.avatar.x,next.avatar.y);
      assert.equal(routeOut.size,next.designGeometry.doors.filter(d=>d.exit).length,next.room+' arrival is trapped');
      if(!visited.has(next.room)){visited.add(next.room);queue.push(next.room);}
    }
  }
  assert.deepEqual([...visited].sort(),[...allRooms].sort());
  const court=designMapRoom('design:E2:2');
  assert.equal(court.doors.find(d=>d.destination==='design:E0:0').exit,true);
  assert.equal(designMapRoom('design:E0:0').doors.find(d=>d.destination===court.id).exit,false);
});

test('supported heights, mesh bounds, solid props and blocked actions agree with the design walk',()=>{
  const heights=new Set(),footprints=new Set();
  for(const id of allRooms){
    const room=designMapRoom(id),center=room.span/2;
    const client=at(id,center,center).client;
    const view=client.open(),mesh=projectDesignFloor(view,8,430);
    assert.equal(mesh.colors.length,mesh.vertices.length*3);
    assert.ok(mesh.colors.every(c=>Number.isFinite(c)&&c>=0&&c<=1));
    assert.ok(mesh.triangles.every(i=>Number.isInteger(i)&&i>=0&&i<mesh.vertices.length));
    assert.equal(mesh.support.length,room.floorBoxes.length);
    assert.equal(projectDesignFloor(client.input('north'),8,430),mesh);
    for(const b of mesh.support){
      const cx=(b.minX+b.maxX)/16,cy=room.span-(b.minZ+b.maxZ)/16;
      assert.equal(430-room.baseAt(cx,cy)*8,b.floor);
      heights.add(b.floor);
    }
    footprints.add(room.floorBoxes.map(b=>b.x0+','+b.y0).sort().join('|'));
    assert.equal(room.canStand(-1,center),false);
    assert.equal(room.canStand(center,room.span+1),false);
    const prop=room.solids.find(s=>{
      const x=Math.round((s.x0+s.x1)/2),y=Math.round((s.y0+s.y1)/2),h=room.baseAt(x,y);
      return h!==undefined&&s.h0<h+4&&s.h1>h;
    });
    assert.ok(prop,id+' missing physical dressing');
    assert.equal(room.canStand(Math.round((prop.x0+prop.x1)/2),Math.round((prop.y0+prop.y1)/2)),false);
    const far=client.input('door:'+room.doors[0].destination);
    assert.equal(far.room,id);
  }
  assert.ok(heights.size>=8);
  assert.ok(footprints.size>=8);
});

test('resume uses a design-only position and ignores invalid or campaign saves',()=>{
  const first=at('design:A0:0',36,36),position=first.client.input('north');
  assert.deepEqual(createDesignMapClient({storage:first.storage}).open().avatar,position.avatar);
  assert.deepEqual([...first.data.keys()],[saveKey]);
  for(const bad of [{room:'starter:K0',x:36,y:36},{room:'design:W1:0',x:-400,y:30},null]){
    first.data.set(saveKey,JSON.stringify(bad));
    assert.equal(createDesignMapClient({storage:first.storage}).open().room,'design:A0:0');
  }
});
