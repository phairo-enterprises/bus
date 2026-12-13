import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mountStartingBlocks} from '../plate/starting-blocks.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {createGeometryOutline} from '../plate/geometry-outline.js';
import {createNearFieldPass} from '../plate/near-field-pass.js';
import {outlineNeighbors,outlineEdges,paintOutline,startingContours} from '../plate/canvas-outline.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const {seats}=recoveredJungle(jungleRace).lineup;
function fixture(t){
  const stage=new T.Group(),mesh=mountStartingBlocks(T,stage,o=>o,seats);
  const renderer={getContext:()=>({}),capabilities:{isWebGL2:false},extensions:{has:()=>true},
    getRenderTarget:()=>null,domElement:{addEventListener(){},removeEventListener(){}}};
  const outline=createGeometryOutline(T,renderer,()=>{});
  t.after(()=>{mesh.material.dispose();mesh.geometry.dispose();outline.dispose();});
  return {mesh,outline,renderer};
}

test('the 100 permanent starts share only true contour edges, never contact diagonals or the bevel join',t=>{
  const {mesh,outline}=fixture(t),g=mesh.geometry,m=mesh.material;
  const {position,color,normal}=g.attributes,index=g.index;
  const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i));
  const sides=outlineNeighbors(points,index.array),ends=mesh.userData.startingEnds;
  outline.startingMarks(mesh,seats);
  assert.equal(mesh.geometry,g);assert.equal(mesh.material,m);assert.equal(g.index,index);
  assert.equal(g.attributes.position,position);assert.equal(g.attributes.color,color);assert.equal(g.attributes.normal,normal);
  assert.ok(m.transparent && !m.depthWrite && m.depthTest);
  const {markX,markY,markLocal}=g.attributes;
  let first=0,rim=0,glyph=0,hidden=0;
  for(const end of ends){
    for(let i=first;i<end*3;i+=3)for(let j=0;j<3;j++){
      const a=index.getX(i+j),b=index.getX(i+(j+1)%3),exposed=sides[i+j]<0;
      if(i<first+48){
        const p=new T.Vector4().fromBufferAttribute(markLocal,a).lerp(new T.Vector4().fromBufferAttribute(markLocal,b),.5);
        const x=p.z-Math.abs(p.x),y=p.w-Math.abs(p.y);
        // Measured world coordinates are rounded to Float32 before projection.
        assert.equal(Math.abs(Math.min(x,y,Math.max(1-x,1-y)))<.001,exposed);
        if(exposed)rim++;
      }else{
        const zero=[markX,markY].some(q=>[0,1,2,3].some(k=>!q.array[4*a+k] && !q.array[4*b+k]));
        assert.equal(zero,exposed);
        if(exposed)glyph++;
      }
      if(!exposed)hidden++;
    }
    first=end*3;
  }
  assert.deepEqual([ends.length,rim,glyph,hidden],[100,800,4000,7344]);
});

test('the mark hook precedes all conditional discards and leaves ordinary glass and depth unchanged',t=>{
  const {mesh,outline,renderer}=fixture(t);
  const near=createNearFieldPass(T,renderer),glass=mesh.material.clone();
  t.after(()=>{glass.dispose();near.dispose();});
  outline.startingMarks(mesh,seats);
  const compile=m=>{
    const {vertexShader,fragmentShader}=T.ShaderLib.basic;
    const shader={vertexShader,fragmentShader,uniforms:{}};
    near.bindRimMaterial(m);m.onBeforeCompile(shader,renderer);return shader;
  };
  const mark=compile(mesh.material),pane=compile(glass),source=mark.fragmentShader;
  assert.equal(mark.uniforms.markCaptured.value,false);
  assert.equal(mark.uniforms.markActive.value,false);
  assert.ok(source.includes('dFdx(markPlane') && source.indexOf('dFdx(markPlane')<source.indexOf('if(centerRimOnly)'));
  assert.match(source,/gl_FragColor\.rgb\*=1\.-\.72\*ink/);
  assert.doesNotMatch(pane.fragmentShader,/markPlane|markCaptured/);
  assert.notEqual(glass.customProgramCacheKey(),mesh.material.customProgramCacheKey());
  assert.equal(mesh.material.depthWrite,false);
});

test('Canvas clips a shared boundary path inside every triangle and omits newly clipped or internal sides',t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'Path2D');
  class Path{edges=[];moveTo(x,y){this.from=[x,y];}lineTo(x,y){this.edges.push([...this.from,x,y]);}}
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:Path});
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'Path2D',prior);else delete globalThis.Path2D;});
  const a={x:0,y:0},b={x:6,y:0},c={x:6,y:6},d={x:0,y:6};
  const verts=[a,b,c,d].map(p=>Object.assign(p,{wx:p.x,wy:p.y,wz:0,hx:p.x,hy:p.y,d:1}));
  const ix=[0,1,2,0,2,3],next=outlineNeighbors(verts,ix),group=startingContours([2]);
  const first={p:a,q:b,r:c,d:2,edges:outlineEdges(next,ix,verts,0,a,b,c,true)};
  const second={p:a,q:c,r:d,d:2,edges:outlineEdges(next,ix,verts,3,a,c,d,true)};
  group(0,first);group(3,second);
  assert.equal(first.markContour,second.markContour);
  assert.equal(first.markContour.path.edges.length,4);
  const cut={wx:4,wy:1,wz:0};
  assert.equal(outlineEdges(next,ix,verts,0,a,cut,c,true),0);
  const ops=[],ctx={save(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},restore(){ops.push('restore');},
    clip(...args){ops.push(args);},stroke(path){ops.push(path);}};
  paintOutline(ctx,{...first,masks:['wall']},1,640,1);
  assert.deepEqual(ops,[[],['wall','evenodd'],first.markContour.path,'restore']);
  assert.equal(ctx.globalCompositeOperation,'source-atop');
});

test('immediate marks clip the filled triangle in place and deferred marks rebuild it under their own masks',()=>{
  const p={x:2,y:3},q={x:10,y:3},r={x:7,y:12},clip={},wall={},stroke={};
  const face={p,q,r,d:300,edges:3,markContour:{path:stroke},clip,masks:[wall]};
  const triangle=[[2,3],[10,3],[7,12],'close'];
  for(const immediate of [true,false]){
    const ops=[];
    let path=immediate?triangle:['unrelated'],begins=0;
    const ctx={save(){ops.push('save');},restore(){ops.push('restore');},
      beginPath(){begins++;path=[];},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
      closePath(){path.push('close');},clip(...args){ops.push(args.length?args:path);},
      stroke(line){assert.equal(line,stroke);ops.push('stroke');}};
    if(immediate){ctx.clip(clip);ctx.clip(wall,'evenodd');}
    paintOutline(ctx,face,1,640,1,immediate);
    assert.equal(begins,immediate?0:1);
    assert.deepEqual(ops,immediate?
      [[clip],[wall,'evenodd'],'save',triangle,'stroke','restore']:
      ['save',[clip],triangle,[wall,'evenodd'],'stroke','restore']);
    assert.equal(ctx.globalCompositeOperation,'source-atop');
  }
});
