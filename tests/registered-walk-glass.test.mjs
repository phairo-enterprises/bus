import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {survey} from '../plate/recovered-blocks.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {mountSurveyGlass} from '../plate/survey-glass.js';
import {walkingPaneTint} from '../plate/arcade-palette.js';
import {deckGlints} from '../plate/course-slope.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const terrain=surveyedTerrain(),course=recoveredJungle(jungleRace);
const own=item=>item;

test('one translucent sheet follows only the original two top faces of each registered walking support',()=>{
  const stage=new T.Group(),resources=[],lineup=structuredClone(course.lineup);
  const sheet=mountSurveyGlass(T,stage,item=>{resources.push(item);return item;},course,{survey,terrain});
  assert.deepEqual(stage.children,[sheet]);
  assert.deepEqual(resources,[sheet.geometry,sheet.material]);
  assert.deepEqual(course.lineup,lineup);
  assert.ok(sheet.userData.surveyWalkGlass && sheet.userData.walkGlass && sheet.userData.staticGround);
  const {material:m,geometry:g}=sheet;
  assert.ok(m.isMeshBasicMaterial && m.transparent && m.vertexColors && m.depthTest && !m.depthWrite);
  assert.equal(m.side,T.FrontSide);
  assert.equal(m.opacity,.44);
  assert.ok(!m.map && !m.alphaMap && !g.attributes.uv);
  const expected=new Set([
    ...terrain.space.plates.map(p=>p.id),
    ...Object.values(survey.sites).map(([id])=>id),
    ...Object.values(survey.anchors).map(([id])=>id),
    ...course.lineup.seats.map(p=>p.support)
  ]);
  const {position,color}=g.attributes;
  const tops=new Map(),vertical=new Set(),downward=[];
  for(const id of expected){
    const {points,ink}=terrain.footprints.get(id);
    for(const [j,corners] of [[3,7,6],[3,6,2]].entries()){
      const xyz=corners.flatMap(k=>[points[k][0],-points[k][1],points[k][2]]);
      // The survey also registers the vertical tower, shaft and shelf panels.
      // A vertical face has no upward walking area in the world frame.
      const [a,b,c]=[0,3,6].map(k=>new T.Vector3().fromArray(xyz,k));
      const normal=b.sub(a).cross(c.sub(a));
      if(normal.y===0){vertical.add(id);continue;}
      if(normal.y<0){downward.push([id,j,normal.y]);continue;}
      assert.ok(normal.y>0,id);
      const tint=walkingPaneTint(Array.isArray(ink)?ink[j]:ink);
      const rgb=new T.Color(tint).toArray();
      const vertexColors=(j?[0,2,3]:[0,1,2]).flatMap(k=>rgb.map(c=>Math.fround(c*deckGlints[k])));
      tops.set(xyz.join(),{vertexColors,id});
    }
  }
  assert.equal(Object.keys(survey.sites).length,359);
  assert.equal(expected.size,373);
  assert.equal([...expected].filter(id=>id.startsWith('s9-cup-')).length,13);
  for(const [id] of [...Object.values(survey.sites),...Object.values(survey.anchors)])
    assert.ok(terrain.footprints.has(id),id);
  assert.equal(vertical.size,25);
  // The registered crown-shadow panel faces down and has no walking pane.
  assert.equal(survey.sites['crown-shadow'][0],'s9-crown-03-002');
  assert.deepEqual(downward,[['s9-crown-03-002',0,-2056],['s9-crown-03-002',1,-1807]]);
  assert.equal([...expected].filter(id=>id.startsWith('s9-crown-')).length,12);
  assert.equal(survey.sites['rock-4'][0],'s9-arc-01-004');
  assert.ok(expected.has('s9-arc-01-004'));
  for(const id of ['s9-truss-02-009','s9-truss-02-010']){
    assert.ok(!expected.has(id));
    assert.ok(!terrain.footprints.has(id));
  }
  assert.equal(tops.size,694);
  assert.equal(position.count,(expected.size-vertical.size)*6-downward.length*3);
  assert.equal(position.count,color.count);
  for(let i=0;i<position.array.length;i+=9){
    const xyz=position.array.subarray(i,i+9),key=xyz.join();
    const face=tops.get(key);
    assert.ok(face,'unexpected, duplicated or reversed triangle');
    assert.deepEqual(Array.from(color.array.subarray(i,i+9)),face.vertexColors,face.id);
    const [a,b,c]=[0,3,6].map(k=>new T.Vector3().fromArray(xyz,k));
    assert.ok(b.sub(a).cross(c.sub(a)).y>0,face.id);
    tops.delete(key);
  }
  assert.equal(tops.size,0);
  for(const id of ['s9-basin-04-004','s9-basin-04-005','s9-basin-04-006'])assert.ok(expected.has(id));
});

test('registered green ramp retains the measured transition and the tee retains its two finishes',()=>{
  const swatches=id=>[terrain.footprints.get(id).ink].flat().map(v=>new T.Color(walkingPaneTint(v)));
  const [orange,shadow]=swatches('s9-tee-01-005');
  assert.ok(orange.r>orange.g && orange.g>orange.b && orange.r>shadow.r);
  const ramp=[1,3,2].map(i=>swatches('s9-basin-04-00'+i)[0]);
  for(const {r,g,b} of ramp)assert.ok(g>r && g>b);
  assert.equal(new Set(ramp.map(c=>c.getHex())).size,3);
});

test('the live sheet precedes the permanent marks without changing contacts or archived surfaces',()=>{
  const live=new T.Group(),archive=new T.Group(),{plates,roundSolids}=course.space;
  const before=[plates.length,roundSolids.length];
  assert.equal(mountRegisteredSurvey(T,archive,own,course,true),true);
  assert.equal(mountRegisteredSurvey(T,live,own,course,false,true),true);
  assert.equal(live.children.length,archive.children.length+1);
  const sheet=live.children.at(-2),marks=live.children.at(-1);
  assert.ok(sheet.userData.surveyWalkGlass && sheet.id<marks.id);
  assert.deepEqual(sheet.position,marks.position);
  assert.equal(marks.userData.startingEnds.length,100);
  assert.deepEqual(marks.geometry.attributes.position.array,archive.children.at(-1).geometry.attributes.position.array);
  assert.ok(!archive.children.some(m=>m.userData.surveyWalkGlass));
  let count=0;
  for(const [i,m] of archive.children.slice(0,-1).entries()){
    const source=m.geometry.attributes.position;
    assert.deepEqual(source.array,live.children[i].geometry.attributes.position.array);
    count+=source.count/3;
  }
  assert.equal(count,48732);
  assert.equal(course.space.plates,plates);
  assert.equal(course.space.roundSolids,roundSolids);
  assert.deepEqual([plates.length,roundSolids.length],before);
  const blank=new T.Group();
  for(const partial of [{lineup:null},{surveyRevision:7},{space:{plates:[...plates]}}]){
    assert.equal(mountSurveyGlass(T,blank,own,{...course,...partial},{survey,terrain}),undefined);
  }
  assert.equal(blank.children.length,0);
});
