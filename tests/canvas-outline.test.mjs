import test from 'node:test';
import assert from 'node:assert/strict';
import {outlineEdges,outlineNeighbors,paintOutline} from '../plate/canvas-outline.js';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {setOutline,outlineMode} from '../plate/plate-display.js';

const project=({x,y,z})=>Object.assign(screenPoint(x+10*z,y+10*z,z),{wx:x,wy:y,wz:z});

test('Canvas joins indexed and duplicated quad corners without drawing a diagonal',()=>{
  for(const indexed of [true,false]){
    const points=[{x:-3,y:-2,z:4},{x:3,y:-2,z:4},{x:3,y:2,z:4},{x:-3,y:2,z:4}];
    const indices=[0,1,2,0,2,3];
    if(!indexed){points.push({...points[0]},{...points[2]});indices[3]=4;indices[4]=5;}
    const next=outlineNeighbors(points,indices),verts=points.map(project);
    assert.equal(next,outlineNeighbors(points,indices));
    const mask=i=>outlineEdges(next,indices,verts,i,...indices.slice(i,i+3).map(j=>verts[j]));
    assert.equal(mask(0),3);assert.equal(mask(3),6);
    // The same edge becomes a silhouette when the lens crosses the fold.
    verts[3]=project({x:2,y:-1,z:4});assert.equal(mask(0),7);
  }
});

test('neither the clip plane nor an internal fan edge receives ink',()=>{
  const points=[{x:0,y:0,z:.5},{x:4,y:0,z:2},{x:0,y:4,z:2}],indices=[0,1,2];
  const next=outlineNeighbors(points,indices),verts=points.map(project),segments=[];
  visiblePrimitive(...verts,20,20,(p,q,r)=>{
    const mask=outlineEdges(next,indices,verts,0,p,q,r),tri=[p,q,r];
    for(let i=0;i<3;i++)if(mask&(1<<i))segments.push([tri[i],tri[(i+1)%3]]);
  });
  assert.equal(segments.length,3);
  assert.ok(segments.every(([p,q])=>p.d>1 || q.d>1));
});

test('strokes use destination units, fractional coverage and the existing eye masks',t=>{
  const original=outlineMode();t.after(()=>setOutline(original,false));setOutline('pencil',false);
  const calls=[],strokes=[];
  const ctx={save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(){},arc(){},
    clip(...args){if(args.length)calls.push(args);},stroke(){
      strokes.push([this.lineWidth,this.globalAlpha,this.globalCompositeOperation]);
    }};
  const f={p:{x:0,y:0},q:{x:5,y:0},r:{x:5,y:5},edges:3,d:2560,masks:['mask']};
  paintOutline(ctx,f,1,640,2);
  f.d=160;paintOutline(ctx,f,5,640,2);
  setOutline('pixel',false);paintOutline(ctx,f,5,640,2);
  assert.deepEqual(strokes,[[1,.72*.1875,'source-atop'],[2,.72,'source-atop'],[5,.72,'source-atop']]);
  assert.deepEqual(calls,Array(3).fill(['mask','evenodd']));
});
