import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createCourtyardMap} from '../plate/plate-runtime.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {createRaceDemo} from '../plate/rat-race-demo.js';
import {feet} from '../plate/runner-forecast.js';
import {occupiesStartingBlock} from '../plate/jungle-lineup.js';
import {crossSection,standingOn} from '../plate/survey-support.js';
import {plateFloorAt,solidsInBounds} from '../plate/tectonic-plates.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {raceCue} from '../plate/rat-race-opening.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const base=sharedJungleWorld(createCourtyardMap(null,true));
const source=base.sharedJungle;
const world=([x,y,z])=>new T.Vector3(x,-y,z);

test('50 staggered pairs share actual support with the rendered numbers while World stays parked',()=>{
  const prior=structuredClone(source.lineup);
  const heat=createRaceDemo(base);
  const map=heat.frame({map:base}).map;
  assert.notEqual(map,base);
  assert.notEqual(map.space,base.space);
  assert.equal(map.space.terrainRevision,'rat-001/safe-side-1');
  assert.equal(map.sharedJungle.raceRecordId,map.space.terrainRevision);
  const course=map.sharedJungle,{seats}=course.lineup;
  assert.equal(course.lineup.start,source.lineup.start);
  for(const key of ['space','coins','checkpoints','exit'])assert.notEqual(course[key],source[key]);
  assert.deepEqual(course.checkpoints.map(g=>g.reverse),[false,true,false]);
  assert.deepEqual(course.checkpoints.map(g=>g.y),[170,-310,-1000]);
  assert.deepEqual(course.exit,[-12086,-1170,33592]);
  assert.deepEqual([seats[0].x,seats[0].y,seats[0].z],course.lineup.start);
  assert.deepEqual(course.coins.map(c=>c.value),source.coins.map(c=>c.value));
  assert.deepEqual([1,2,3].map(n=>course.coins.filter(c=>c.area===n).reduce((s,c)=>s+c.value,0)),[250,350,400]);
  assert.equal(seats.length,100);
  assert.equal(heat.players.length,100);
  assert.equal(new Set(seats.map(s=>s.x+','+s.z)).size,100);
  for(let i=0;i<100;i++){
    const s=seats[i];
    assert.equal(s.number,i+1);
    assert.equal(heat.players[i].seat,s);
    assert.deepEqual(standingOn(map.space,s.x,s.z,s.support),[s.x,s.y,s.z]);
    if(i>=50&&i<74){
      assert.equal(s.support,'s9-tee-02-001');
      const overhead=crossSection(map.space,s.x,s.z,0);
      assert.ok(overhead.some(p=>p.id==='s9-tee-01-002'&&p.bottom<s.y-32));
    }
    if(i>=74&&i<80)assert.equal(s.support,'s9-tee-02-001');
    if(i>=80&&i<92)assert.match(s.support,/^s9-gallery-00[1-4]$/);
    if(i>=92){
      assert.equal(s.support,'s9-plank-01-001');
      assert.equal(s,source.lineup.seats[i]);
    }
    if(i%2)continue;
    const delta=world(s.surface).sub(world(seats[i+1].surface));
    const up=world(s.normal).normalize(),across=world(s.forward).cross(up).normalize();
    const forward=up.clone().cross(across);
    assert.ok(Math.abs(delta.dot(across))>40,'lateral spacing of '+s.number);
    assert.ok(Math.abs(delta.dot(forward))>6,'stagger of '+s.number);
  }
  assert.deepEqual(source.lineup,prior);
});

test('each numbered mark retains the exact R11 contact face used by the native painter',()=>{
  const {space,sharedJungle}=createRaceDemo(base).frame({}).map;
  for(const s of sharedJungle.lineup.seats){
    const point=new T.Vector3(...s.surface),normal=new T.Vector3(...s.normal);
    const plate=space.plates.find(p=>p.id===s.support);
    if(plate){
      assert.deepEqual(s.surface,[s.x,plateFloorAt(plate,s.x,s.z),s.z]);
      assert.ok(Math.abs(normal.dot(new T.Vector3(...s.forward)))<1e-8);
      assert.ok(normal.y<0);
      continue;
    }
    const found=solidsInBounds({space},s.x,s.x,s.z,s.z,space.roundSolids).some(face=>{
      if(face.owner!==s.support||face.shape!=='triangle')return false;
      const triangle=new T.Triangle(...face.vertices.map(p=>new T.Vector3(...p)));
      const plane=triangle.getPlane(new T.Plane());
      return Math.abs(plane.distanceToPoint(point))<1e-8 && triangle.containsPoint(point) &&
        normal.clone().add(plane.normal).lengthSq()<1e-16;
    });
    assert.ok(found,'survey face of block '+s.number);
  }
});

test('the actual driver walk, countdown and GO keep every rider and pylon apart',t=>{
  const heat=createRaceDemo(base);
  const {space,sharedJungle:course}=heat.frame({map:base}).map;
  const group=new T.Group(),resources=new Set();
  const own=o=>{resources.add(o);return o;};
  t.after(()=>{for(const o of resources)o.dispose();});
  assert.ok(mountRegisteredSurvey(T,group,own,course));
  const marks=group.children.filter(m=>m.userData.startingEnds);
  assert.equal(marks.length,1);
  assert.equal(marks[0].userData.startingEnds.length,100);
  const posts=[];
  for(const mesh of group.children.filter(m=>m.name==='Starting posts')){
    const attr=mesh.geometry.attributes.position;
    for(const [j,n] of mesh.userData.startingPosts.entries()){
      const p=i=>new T.Vector3().fromBufferAttribute(attr,136*j+i);
      const b=new T.Box3();
      for(let k=0;k<136;k++)b.expandByPoint(p(k));
      for(const other of posts)assert.ok(!b.intersectsBox(other));
      for(let k=132;k<136;k++){
        const v=p(k),seat=course.lineup.seats[n-1];
        const foot=crossSection(space,v.x,v.z,0).find(q=>q.id===seat.support);
        assert.ok(foot&&Math.abs(foot.top+v.y)<1,'post foot '+n);
      }
      assert.equal(n,posts.push(b));
    }
  }
  assert.equal(posts.length,100);
  const body=new T.Box3(),center=new T.Vector3();
  const cues=[];
  for(let tick=0;tick<=551;tick++){
    const frame=heat.frame({map:base}),cue=raceCue(frame.raceDisplay);
    if(cues.at(-1)?.[1]!==cue)cues.push([tick,cue]);
    assert.equal(frame.map.sharedJungle,course);
    const actors=[frame.actor,...frame.peers].sort((a,b)=>a.ordinal-b.ordinal);
    assert.equal(actors.length,100);
    for(const [i,a] of actors.entries()){
      assert.equal(a.ordinal,i+1);
      if(tick===0||tick===191||tick===551){
        const actual=feet(heat.players[i].body);
        assert.deepEqual([a.x,a.y,a.z],[actual.x,actual.y,actual.z]);
        assert.equal(occupiesStartingBlock(space,course.lineup.seats[i],actual),tick>0||i!==6);
      }
      for(let j=0;j<i;j++){
        const b=actors[j],dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y),dz=Math.abs(a.z-b.z);
        if(Math.max(dx,dy,dz)<=32||dx*dx+dz*dz<=40*40)
          assert.fail('crowded seats '+(i+1)+' and '+(j+1)+' at '+tick);
      }
      center.set(a.x,-a.y+16,a.z);
      body.set(center,center).expandByScalar(16);
      for(let n=0;n<100;n++)if(body.intersectsBox(posts[n]))
        assert.fail('post '+(n+1)+' meets racer '+(i+1)+' at '+tick);
    }
    if(tick<551)heat.tick(1);
  }
  assert.deepEqual(cues,[[0,'Speed Lobby'],[191,'3'],[311,'2'],[431,'1'],[551,'GO']]);
  assert.equal(heat.place,0);
});

test('revised formation resumes its own countdown and rejects stale seat-relative positions',()=>{
  const stale=new Proxy([],{get(){assert.fail('used a recording relative to old seats');}});
  const heat=createRaceDemo(base,null,{field:stale});
  heat.tick(311);
  const checkpoint=heat.snapshot();
  const restored=createRaceDemo(base,structuredClone(checkpoint));
  assert.deepEqual(restored.snapshot(),checkpoint);
  assert.equal(createRaceDemo(base,{...checkpoint,version:1}).clock,0);
  assert.equal(createRaceDemo(base,{...checkpoint,formation:'older'}).clock,0);
  heat.tick(241);restored.tick(241);
  assert.equal(heat.snapshot().clips,false);
  assert.deepEqual(restored.snapshot(),heat.snapshot());
  assert.ok(heat.players.every(p=>p.place==null));
});
