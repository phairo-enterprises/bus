import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {indexStartingFaces,orderStartingFaces} from '../plate/canvas-starting-order.js';
import {mountStartingBlocks} from '../plate/starting-blocks.js';
import {mountSurvey,surveyedTerrain} from '../plate/recovered-terrain.js';
import {survey} from '../plate/recovered-blocks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const order=queue=>orderStartingFaces(queue,1280,720);
const triangle=(startingFace,x=0,y=0,size=20)=>({startingFace,p:{x,y},q:{x:x+size,y},r:{x,y:y+size}});

test('ordinary surfaces, disjoint projections and unrelated floors retain the original queue',()=>{
  const mark=triangle(1,2,2,4),floor=triangle(-1);
  for(const queue of [
    [],[triangle(),triangle()],[triangle(),floor],[floor,mark],[mark,triangle(-2)],
    [triangle(1,15,15),floor],[mark,triangle(),floor],[mark,triangle(2),floor]
  ])assert.equal(order(queue),queue);
  const wall=triangle(undefined,80,80),masks=[{}];
  mark.masks=masks;
  const queue=[mark,wall,floor],paint=order(queue);
  assert.deepEqual(paint,[wall,floor,mark]);
  assert.deepEqual(queue,[mark,wall,floor]);
  assert.equal(paint[2].masks,masks);
});

function indexed(object){
  const {geometry}=object,pos=geometry.getAttribute('position');
  const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i));
  return {object,points,indices:geometry.index?.array??points.map((_,i)=>i)};
}

function registered(){
  const {lineup}=survey,course={lineup,space:surveyedTerrain().space};
  const root=new T.Group(),own=x=>x;
  mountSurvey(T,root,own,false);
  const basin=indexed(root.children.find(o=>o.name==='Super S9 / basin'));
  const marks=indexed(mountStartingBlocks(T,root,own,lineup.seats));
  indexStartingFaces(T,[marks,basin],course);
  return {marks,basin,course};
}

test('a coincident foreign plane cannot acquire the contact order',()=>{
  const {marks,basin,course}=registered();
  const i=basin.startingFaces.findIndex(key=>key<0);
  assert.ok(i>=0);
  const duplicate={object:{userData:{surveySurface:true}},
    points:basin.points.slice(3*i,3*i+3).map(p=>p.clone()),indices:[0,1,2]};
  indexStartingFaces(T,[marks,basin,duplicate],course);
  assert.ok(!basin.startingFaces[i] && !duplicate.startingFaces?.[0]);
  const queue=[triangle(1),triangle(duplicate.startingFaces?.[0]),triangle(basin.startingFaces[i])];
  assert.equal(order(queue),queue);
});

// Registered lineup start looking along the basin. Preserve the observed
// follow lens so the support's mean depth falls in front of the glyphs.
function projection(){
  const cam=new T.PerspectiveCamera(52,1280/720,1,393721);
  cam.position.set(323.4501292948304,-197.25423983508182,-4377.054063536014);
  cam.lookAt(cam.position.clone().add(new T.Vector3(-140,0,-1014)));
  cam.updateMatrixWorld();
  const screen=v=>{
    const p=v.clone().applyMatrix4(cam.matrixWorldInverse),d=-p.z;
    p.applyMatrix4(cam.projectionMatrix);
    return {x:640*(1+p.x),y:360*(1-p.y),d};
  };
  function face(item,i){
    const [p,q,r]=[0,1,2].map(j=>screen(item.points[item.indices[i*3+j]]));
    return {p,q,r,d:(p.d+q.d+r.d)/3,startingFace:item.startingFaces[i]};
  }
  function racer(number){
    const {x,y,z}=survey.lineup.seats[number-1];
    const point=screen(new T.Vector3(x,16-Math.floor(y),z));
    const r=16*360*cam.projectionMatrix.elements[5]/point.d;
    return {point,r,d:point.d,item:{ball:true,peer:true}};
  }
  return {face,racer};
}

test('support order restores place 10 and preserves overlapping racers near the basin edge',()=>{
  const {marks,basin}=registered(),{face,racer}=projection();
  const glyph=number=>{
    const ends=marks.object.userData.startingEnds,start=ends[number-2]+16;
    return Array.from({length:ends[number-1]-start},(_,i)=>face(marks,start+i));
  };
  const ten=glyph(10),floor=face(basin,basin.startingFaces.indexOf(-ten[0].startingFace));
  assert.equal(ten.length,28);
  assert.ok(ten.every(mark=>mark.d>floor.d));
  const queue=[...ten,floor].sort((a,b)=>b.d-a.d),before=queue.slice();
  assert.equal(order(queue)[0],floor);
  assert.deepEqual(queue,before);
  const a=racer(80),b=racer(82);
  assert.ok(Math.hypot(a.point.x-b.point.x,a.point.y-b.point.y)<a.r+b.r);
  const edge=glyph(78);
  assert.ok(edge.some(f=>Math.hypot(f.p.x-a.point.x,f.p.y-a.point.y)<a.r));
  assert.ok(edge.every(f=>f.d>a.d) && a.d>b.d && b.d>floor.d);
  assert.equal(order([...edge,floor])[0],floor);
  const crowded=[...edge,a,b,floor].sort((p,q)=>q.d-p.d);
  assert.equal(order(crowded),crowded);
});

test('a registered walk sheet follows the basin and precedes place 10 without admitting coincident surfaces',()=>{
  const {marks,basin,course}=registered(),{face}=projection();
  const ends=marks.object.userData.startingEnds,start=ends[8]+16;
  const key=-marks.startingFaces[start],i=basin.startingFaces.indexOf(key);
  assert.ok(i>=0);
  const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.44,depthWrite:false});
  const sheet=()=>({
    object:{userData:{surveySurface:true,staticGround:true,walkGlass:true},material},
    points:basin.points.slice(3*i,3*i+3).map(p=>p.clone()),indices:[0,1,2]
  });
  const cover=sheet();
  indexStartingFaces(T,[basin,cover,marks],course);
  assert.equal(basin.startingFaces[i],key);
  assert.equal(cover.startingFaces?.[0],key);
  const base=face(basin,i),glass=face(cover,0);
  const digits=Array.from({length:ends[9]-start},(_,k)=>face(marks,start+k)).sort((a,b)=>b.d-a.d);
  assert.ok(digits.every(f=>f.d>base.d));
  assert.equal(base.d,glass.d);
  const queue=[...digits,base,glass],paint=order(queue);
  assert.equal(paint.length,queue.length);
  assert.equal(paint[0],base);
  assert.equal(paint[1],glass);
  assert.deepEqual(paint.slice(2),digits);
  assert.equal(queue[0],digits[0]);
  const wall=triangle(undefined,0,0,4096),blocked=[...digits,wall,base,glass];
  assert.equal(order(blocked),blocked);
  const absent=[...digits];
  assert.equal(order(absent),absent);

  const foreign=sheet();delete foreign.object.userData.walkGlass;
  for(const extra of [foreign,sheet()]){
    indexStartingFaces(T,[basin,cover,extra,marks],course);
    assert.ok(!basin.startingFaces[i] && !cover.startingFaces?.[0] && !extra.startingFaces?.[0]);
  }
  const reversed=sheet();reversed.indices.reverse();
  indexStartingFaces(T,[basin,reversed,marks],course);
  assert.equal(basin.startingFaces[i],key);
  assert.ok(!reversed.startingFaces?.[0]);
  indexStartingFaces(T,[cover,marks],course);
  assert.ok(!cover.startingFaces?.[0]);
});
