import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {indexSurveyGroups,selectSurveyGroups} from '../plate/canvas-survey-groups.js';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {outlineEdges,outlineNeighbors} from '../plate/canvas-outline.js';
import {mountStartingBlocks} from '../plate/starting-blocks.js';
import {mountSurveyGlass} from '../plate/survey-glass.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {survey} from '../plate/recovered-blocks.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const course=recoveredJungle(jungleRace),terrain=surveyedTerrain();
function index(object){
  const {position}=object.geometry.attributes;
  const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
  const indices=object.geometry.index?.array??points.map((_,i)=>i);
  const item={object,points,indices,jungleLayer:'ground'};
  item.surveyGroups=indexSurveyGroups(T,item);
  assert.ok(item.surveyGroups);
  return item;
}

// Exercise the original near-plane clipping, mask and silhouette functions.
// Compare the exact surviving source offsets and clipped vertex coordinates.
function compare(item,m,w,h,occlusion){
  const {points,indices,object}=item;
  const g=selectSurveyGroups(item,points,indices,m,w,h,1);
  const marks=object.userData.startingEnds,volume={planes:[],floorShadows:[]};
  const next=marks && outlineNeighbors(points,indices);
  function draw(ranges){
    const verts=[],result=[];
    function project(i){
      const {x,y,z}=points[i],d=m[3]*x+m[7]*y+m[11]*z+m[15];
      return Object.assign(screenPoint((d+m[0]*x+m[4]*y+m[8]*z+m[12])*w/2,
        (d-m[1]*x-m[5]*y-m[9]*z-m[13])*h/2,d,1),
        {wx:x,wy:y,wz:z,inside:true,core:true,volume,eyeOcclusion:occlusion});
    }
    for(let j=0;j<ranges.length;j+=2){
      for(let i=ranges[j];i<ranges[j+1];i++)verts[indices[i]]??=project(indices[i]);
    }
    for(let j=0;j<ranges.length;j+=2)for(let i=ranges[j];i<ranges[j+1];i+=3){
      const emit=(p,q,r,masks)=>result.push([i,marks?outlineEdges(next,indices,verts,i,p,q,r,true):0,
        ...[p,q,r].map(v=>[v.x,v.y,v.d,v.wx,v.wy,v.wz]),masks?.map(path=>path.ops)]);
      visiblePrimitive(verts[indices[i]],verts[indices[i+1]],verts[indices[i+2]],w,h,emit,true);
    }
    return result;
  }
  const full=draw([0,indices.length]),partial=g?draw(g.ranges.subarray(0,g.count)):full;
  assert.deepEqual(partial,full);
  return {g,full};
}

test('registered blocks and sloped glass retain original clipped silhouettes across landscape and portrait turns',()=>{
  const stage=new T.Group(),own=x=>x;
  const marks=index(mountStartingBlocks(T,stage,own,course.lineup.seats));
  const glass=index(mountSurveyGlass(T,stage,own,course,{survey,terrain}));
  assert.ok(glass.points.some((p,i)=>p.y!==glass.points[i-i%3].y));
  for(const [w,h] of [[1280,720],[411,849]]){
    const camera=new T.PerspectiveCamera(w>h?46:58,w/h,1,393394);
    camera.position.set(131.87582514401663,112.98539137917568,-5232.48194238379);
    for(const yaw of [0,.45,Math.PI,-.3,0]){
      camera.rotation.y=yaw;camera.updateMatrixWorld();
      const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).elements;
      for(const item of [marks,glass]){
        const {g,full}=compare(item,m,w,h);
        if(!yaw)assert.ok(g?.count && full.length,'partially visible registered surface');
      }
    }
  }
});

test('near crossings, exact viewport ties and mask paths survive compacted shared vertices',t=>{
  const old=globalThis.Path2D;
  globalThis.Path2D=class{
    ops=[];rect(...a){this.ops.push(a);}moveTo(...a){this.ops.push(a);}
    lineTo(...a){this.ops.push(a);}closePath(){this.ops.push('close');}
  };
  t.after(()=>{if(old)globalThis.Path2D=old;else delete globalThis.Path2D;});
  const positions=[];
  for(const x of [-9,-2,0,1,8])positions.push(x,-1,-1,x+1,-1,-1,x+1,1,-1,x,1,-1);
  const mesh=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(positions,3)),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false}));
  mesh.geometry.setIndex(Array.from({length:5},(_,i)=>[0,1,2,0,2,3].map(n=>4*i+n)).flat());
  Object.assign(mesh.userData,{staticGround:true,surveyWalkGlass:true});
  const item=index(mesh),m=new T.Matrix4().makePerspective(-1,1,1,-1,1,100).elements;
  const occlusion={blockers:()=>[[{normal:{x:1,y:0,z:0},constant:-.5}]]};
  const {g,full}=compare(item,m,200,200,occlusion);
  assert.deepEqual([...g.ranges.slice(0,g.count)],[6,24]);
  assert.ok(full.some(row=>row.at(-1)?.length));
  for(const offset of [-1,0,Number.EPSILON,3,-1,0]){
    m[15]=offset;
    const {g}=compare(item,m,200,200,occlusion);
    if(offset<0)assert.equal(g.count,0);
  }
});

test('old registrations, dynamic objects and replaced topology use the original full projection',()=>{
  const item=index(mountStartingBlocks(T,new T.Group(),x=>x,course.lineup.seats));
  const {object,points,indices}=item;
  assert.equal(indexSurveyGroups(T,{...item,worldPose:new T.Matrix4()}),undefined);
  assert.equal(indexSurveyGroups(T,{...item,jungleLayer:'exterior'}),undefined);
  for(const startingEnds of [undefined,[],[2,1],[1],[indices.length/3+1]]){
    const old={...object,userData:{staticGround:true,startingEnds}};
    assert.equal(indexSurveyGroups(T,{...item,object:old}),undefined);
  }
  const select=(p=points,i=indices)=>selectSurveyGroups(item,p,i,new T.Matrix4().elements,200,200,1);
  assert.equal(select(),item.surveyGroups);
  assert.equal(select([...points]),undefined);
  assert.equal(select(points,indices.slice()),undefined);
  object.material.depthWrite=true;assert.equal(select(),undefined);object.material.depthWrite=false;
  object.previewRange=()=>[3,9];assert.equal(select(),undefined);delete object.previewRange;
  object.geometry.attributes.position.needsUpdate=true;assert.equal(select(),undefined);
  item.surveyGroups=indexSurveyGroups(T,item);assert.equal(select(),item.surveyGroups);
  object.geometry.index.needsUpdate=true;assert.equal(select(),undefined);
});
