import test from 'node:test';
import assert from 'node:assert/strict';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';

function record(t){
  const old=globalThis.Path2D;
  globalThis.Path2D=class{
    path=[];
    rect(...args){this.path.push(['rect',...args]);}
    moveTo(x,y){this.path.push(['move',x,y]);}
    lineTo(x,y){this.path.push(['line',x,y]);}
    closePath(){this.path.push(['close']);}
  };
  t.after(()=>{if(old)globalThis.Path2D=old;else delete globalThis.Path2D;});
}
const volume={floorShadows:[],planes:[]};
function vertex(x,y,z,u,v){
  return Object.assign(screenPoint(100*z+10*x,100*z-10*y,z),
    {wx:x,wy:y,wz:z,u,v,volume,inside:true,core:true});
}
const plane=(x,y,z,constant=0)=>({normal:{x,y,z},constant});
function draw(a,b,c,faces){
  a.eyeOcclusion={blockers:()=>faces};
  const out=[];
  visiblePrimitive(a,b,c,200,200,(p,q,r,masks)=>out.push({points:[p,q,r],masks}),true);
  return out;
}

test('overlapping partial shadows keep independent paths and original textured vertices',t=>{
  record(t);
  const a=vertex(-2,-1,2,0,0),b=vertex(2,-1,4,1,0),c=vertex(2,1,2,1,1);
  const result=draw(a,b,c,[[plane(1,0,0)],[plane(0,1,0)]]);
  assert.equal(result.length,1);
  const {points,masks}=result[0];
  for(const [i,p] of [a,b,c].entries())assert.strictEqual(points[i],p);
  assert.deepEqual(masks.map(m=>m.path),[
    [['rect',-1,-1,202,202],['move',100,310/3],['line',105,102.5],['line',110,95],['line',100,100],['close']],
    [['rect',-1,-1,202,202],['move',320/3,100],['line',110,95],['line',100,100],['close']]
  ]);
});

test('a six-corner cut keeps edge order and an adjacent mask preserves the original projected vertex',t=>{
  record(t);
  const a=vertex(-2,-2,2,0,0),b=vertex(2,-2,2,1,0),c=vertex(0,2,2,.5,1);
  b.x=110.25;b.y=109.75;
  const bounds=[plane(1,0,0,1),plane(-1,0,0,1),plane(0,1,0,1),plane(0,-1,0,1)];
  const [{masks}]=draw(a,b,c,[bounds,[plane(1,0,0)]]);
  assert.deepEqual(masks.map(m=>m.path),[
    [['rect',-1,-1,202,202],['move',105,105],['line',105,100],['line',102.5,95],
      ['line',97.5,95],['line',95,100],['line',95,105],['close']],
    [['rect',-1,-1,202,202],['move',100,110],['line',110.25,109.75],['line',100,90],['close']]
  ]);
});

test('optical near clipping preserves the shared UV seam and projected mask edge across both triangles',t=>{
  record(t);
  const a=vertex(-2,-1,-1,0,0),b=vertex(2,-1,3,1,0),c=vertex(2,1,3,1,1);
  const pieces=draw(a,b,c,[[plane(1,0,0,-1)]]);
  assert.deepEqual(pieces.map(f=>f.points.map(p=>[p.u,p.v])),[
    [[.5,0],[1,0],[1,1]],[[.5,0],[1,1],[.5,.5]]
  ]);
  assert.strictEqual(pieces[0].points[0],pieces[1].points[0]);
  assert.strictEqual(pieces[0].points[2],pieces[1].points[1]);
  const [first,second]=pieces.map(f=>f.masks[0].path);
  assert.notStrictEqual(first,second);
  assert.deepEqual(first.at(-2).slice(1),[105,100]);
  assert.deepEqual(second[1].slice(1),[105,100]);
});

test('a grazing plane leaves the whole triangle while a fully covering shadow cancels earlier partial masks',t=>{
  record(t);
  const a=vertex(-2,-1,2,0,0),b=vertex(2,-1,2,1,0),c=vertex(2,1,2,1,1);
  const tangent=draw(a,b,c,[[plane(0,0,1,-2)]]);
  assert.equal(tangent.length,1);
  assert.equal(tangent[0].masks,null);
  assert.deepEqual(draw(a,b,c,[[plane(1,0,0)],[plane(0,0,1,-1)]]),[]);
});
