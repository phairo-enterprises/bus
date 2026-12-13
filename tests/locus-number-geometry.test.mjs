import {test} from 'node:test';
import assert from 'node:assert/strict';
import {locusNumberGeometry} from '../plate/locus-number-geometry.js';
import {locusText} from '../plate/locus-canvas.js';

// Capture the archived painter's unit-cell writes without creating a browser
// or a canvas. The fixture asks the production painter for the actual advance.
function reference(value){
  const text=String(value),ink=new Set();
  const doc={createElement:()=>({getContext:()=>({fillRect(x,y,w,h){
    assert.equal(w,1);assert.equal(h,1);ink.add(x+','+(6-y));
  }})})};
  const ctx={canvas:{ownerDocument:doc},font:'9px Locus Bitmap',fillStyle:'#fff',textBaseline:'top',
    drawImage(strip,x,y,w,h){assert.deepEqual([x,y,w,h],[0,0,6*text.length,7]);}};
  locusText.fill(ctx,value,0,0);
  return {width:locusText.width(ctx,value),ink};
}

function clip(poly,axis,t,positive){
  const out=[];
  for(let i=0;i<poly.length;i++){
    const p=poly.at(i-1),q=poly[i];
    const inP=positive?p[axis]>=t:p[axis]<=t,inQ=positive?q[axis]>=t:q[axis]<=t;
    if(inP!==inQ){
      const d=(t-p[axis])/(q[axis]-p[axis]);
      out.push([p[0]+(q[0]-p[0])*d,p[1]+(q[1]-p[1])*d]);
    }
    if(inQ)out.push(q);
  }
  return out;
}
function area(poly){
  return poly.reduce((sum,[x,y],i)=>sum+poly.at(i-1)[0]*y-poly.at(i-1)[1]*x,0)/2;
}
function inCell(tri,x,y){
  let p=clip(tri,0,x,true);
  p=clip(p,0,x+1,false);p=clip(p,1,y,true);
  return area(clip(p,1,y+1,false));
}
function toggle(map,a,b){
  if(map.delete(b+'>'+a))return;
  assert.ok(!map.has(a+'>'+b),'overlapping directed edge');
  map.set(a+'>'+b,[a,b]);
}

test('1–100 preserve Locus digits, cell coverage, advance, cap height and upward winding',()=>{
  let vertices=0,triangles=0,pixels=0,cells=0;
  for(let value=1;value<=100;value++){
    const {positions,indices,advance}=locusNumberGeometry(value);
    const {width,ink}=reference(value);
    assert.equal(advance,width/7);
    assert.equal(positions.length%2,0);assert.equal(indices.length%3,0);
    const pts=[];
    for(let i=0;i<positions.length;i+=2){
      const x=positions[i]*7,y=positions[i+1]*7;
      assert.ok(Number.isInteger(x) && x>=0 && x<width);
      assert.ok(Number.isInteger(y) && y>=0 && y<=7);
      pts.push([x,y]);
    }
    assert.equal(new Set(pts.map(String)).size,pts.length);
    assert.equal(new Set(indices).size,pts.length);
    assert.equal(Math.min(...pts.map(p=>p[1])),0);
    assert.equal(Math.max(...pts.map(p=>p[1])),7);
    const remaining=new Map(),tris=[];
    for(let i=0;i<indices.length;i+=3){
      const tri=indices.slice(i,i+3).map(n=>{
        assert.ok(Number.isInteger(n) && n>=0 && n<pts.length);
        return pts[n];
      });
      assert.ok(area(tri)>0,'counterclockwise signed area');
      const [[x,y],[u,v],[a,b]]=tri;
      assert.ok((y-v)*(a-x)-(u-x)*(y-b)>0,'normal Y under (x,0,-y)');
      for(let j=0;j<3;j++)toggle(remaining,tri.at(j-1),tri[j]);
      tris.push(tri);
    }
    const expected=new Map(),actual=new Map();
    for(let y=0;y<7;y++)for(let x=0;x<width;x++){
      const marked=ink.has(x+','+y),coverage=tris.reduce((s,t)=>s+inCell(t,x,y),0);
      assert.ok(Math.abs(coverage-Number(marked))<1e-10,'label '+value+' cell '+x+','+y+' coverage '+coverage);
      if(marked){
        const corners=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
        for(let i=0;i<4;i++)toggle(expected,corners.at(i-1),corners[i]);
      }
    }
    for(const [[x,y],[u,v]] of remaining.values()){
      assert.ok((x===u)!==(y===v),'diagonal or degenerate boundary');
      const dx=Math.sign(u-x),dy=Math.sign(v-y);
      for(let a=x,b=y;a!==u||b!==v;a+=dx,b+=dy)toggle(actual,[a,b],[a+dx,b+dy]);
    }
    assert.deepEqual(actual,expected,'complete oriented contour of label '+value);
    vertices+=pts.length;triangles+=tris.length;pixels+=ink.size;cells+=width*7;
  }
  assert.deepEqual({vertices,triangles,pixels,cells},{vertices:3294,triangles:2448,pixels:2819,cells:8064});
});

test('independent geometry objects and the allowed integer range',()=>{
  const first=locusNumberGeometry(100),saved=locusNumberGeometry(100);
  first.positions.fill(-1);first.indices.fill(0);
  assert.deepEqual(locusNumberGeometry(100),saved);
  for(const invalid of [0,-1,101,3.5,'07',false,null,undefined,NaN,Infinity])assert.throws(()=>locusNumberGeometry(invalid),RangeError);
});
