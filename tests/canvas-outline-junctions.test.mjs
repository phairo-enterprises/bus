import test from 'node:test';
import assert from 'node:assert/strict';
import {outlineNeighbors,outlineEdges} from '../plate/canvas-outline.js';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {survey} from '../plate/recovered-blocks.js';

function* permutations(ids){
  if(!ids.length)yield [];
  for(const id of ids)for(const rest of permutations(ids.filter(k=>k!==id)))yield [id,...rest];
}

function fan(order,fold,clipped,seams){
  const points=[{x:-1,y:0,z:clipped?.5:4},{x:1,y:0,z:4}],indices=[];
  for(const i of order){
    const left=seams?points.push({...points[0]})-1:0;
    const right=seams?points.push({...points[1]})-1:1;
    const tip=points.push({x:0,y:!fold && i===0?-1:i+1,z:4+i})-1;
    const triangle=i%2?[right,left,tip]:[left,right,tip];
    // Visit the common segment at all three corner offsets, in both directions.
    for(let j=0;j<3;j++)indices.push(triangle[(j+i)%3]);
  }
  const verts=points.map(({x,y,z})=>Object.assign(screenPoint(x+10*z,y+10*z,z),{wx:x,wy:y,wz:z}));
  const next=outlineNeighbors(points,indices);
  assert.equal(outlineNeighbors(points,indices),next);
  for(let i=0;i<indices.length;i+=3){
    const source=indices.slice(i,i+3).map(k=>verts[k]);
    let common=0,others=0;
    visiblePrimitive(...source,20,20,(p,q,r)=>{
      const mask=outlineEdges(next,indices,verts,i,p,q,r),tri=[p,q,r];
      for(let j=0;j<3;j++)if(mask&(1<<j)){
        const a=tri[j],b=tri[(j+1)%3];
        assert.ok(a.d>1 || b.d>1,'no artificial clip line');
        if(!a.wy && !b.wy)common++;
        else others++;
      }
    });
    assert.equal(common,Number(fold),'only a real silhouette receives ink');
    assert.equal(others,2,'the two outer edges survive clipping');
  }
}

test('three and four incident triangles preserve silhouettes in every assembly order',()=>{
  for(const ids of [[0,1,2],[0,1,2,3]])for(const order of permutations(ids))
    for(const fold of [false,true])for(const clipped of [false,true])
      for(const seams of [false,true])fan(order,fold,clipped,seams);
});

test('a partial projection uses every available opposite corner',()=>{
  const points=[[-1,0],[1,0],[0,1],[0,-1],[0,2],[0,3]].map(([x,y])=>({x,y,z:4}));
  const indices=[0,1,2,0,1,3,0,1,4,0,1,5];
  const next=outlineNeighbors(points,indices),verts=points.map(({x,y,z})=>screenPoint(x,y,z));
  const mask=()=>outlineEdges(next,indices,verts,0,verts[0],verts[1],verts[2]);
  verts[5]=undefined;
  assert.equal(mask(),6);
  verts[3]=undefined;
  assert.equal(mask(),7);
});

test('two measured horizontal causeway caps stay joined above touching side walls',()=>{
  const parts=['s9-causeway-02-006','s9-causeway-02-007'].map(id=>surveyedTerrain().footprints.get(id));
  for(const order of [parts,parts.slice().reverse()]){
    // Default follow lens above the measured upper causeway.
    const points=order.flatMap(part=>survey.faces.flatMap(face=>face.map(index=>{
      const [x,y,z]=part.points[index];
      return {x,y:-y,z,wx:x,wy:-y,wz:z,hx:x+27907,hy:-y-8991.745760164918,d:72589-z};
    })));
    const ids=points.map((_,i)=>i),next=outlineNeighbors(points,ids);
    let tested=0;
    for(let i=0;i<points.length;i+=3){
      const top=points.slice(i,i+3);
      if(!top.every(p=>p.y===8906))continue;
      const mask=outlineEdges(next,ids,points,i,...top);
      for(let j=0;j<3;j++){
        const edge=[top[j],top[(j+1)%3]];
        if(!edge.every(p=>(p.x===-28053&&p.z===72077)||(p.x===-28120&&p.z===72271)))continue;
        tested++;assert.equal(mask&(1<<j),0);
      }
    }
    assert.equal(tested,2);
  }
});
