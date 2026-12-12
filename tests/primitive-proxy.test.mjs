import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourt} from '../plate/arcade-court.js';
import {bakePrimitiveGeometry} from '../plate/primitive-proxy.js';
import {createEnvironmentProxies} from '../plate/environment-proxy.js';
import {createTurnRendering} from '../plate/turn-rendering.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const origin={x:0,y:0,z:0};

test('an observed turn prepares the actual courtyard arch before the frame budget runs out',t=>{
  const stage=new T.Group(),resources=new Set(),own=r=>(resources.add(r),r);
  buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)));
  const [ring,bezel]=stage.children.filter(o=>o.geometry?.type==='TorusGeometry');
  const original=ring.geometry,paint=ring.material,camera=new T.PerspectiveCamera(45,1,1,10000);
  const budget={spent:2,unclaimed:0},proxies=createEnvironmentProxies(T,budget);
  try{
    stage.updateWorldMatrix(true,true);
    proxies.index(stage,new Set([ring,bezel]),'backup-strats');
    camera.position.copy(ring.position);camera.position.z+=4000;
    camera.lookAt(ring.position);camera.rotateY(.6);camera.updateMatrixWorld(true);
    const aim=camera.quaternion.clone(),turn={...origin,yawDelta:-.6};
    assert.equal(proxies.select(ring,130,28,camera,512),false);
    proxies.warm(origin,origin,camera,512,Infinity);
    assert.equal(budget.unclaimed,0);
    proxies.warm(turn,origin,camera,512,0);
    assert.equal(budget.unclaimed,0);
    // Feed the real display predictor a turn of 0.12 radians in 28 ms.
    // The 140 ms projection should find the ring beyond the current frustum.
    let idle,angle=.72;
    const ownerDocument={hidden:false,createElement:()=>({setAttribute(){}}),
      defaultView:{requestIdleCallback(fn){idle=fn;return 1;}}};
    const renderer={frameSource:()=>({ownerDocument}),viewAngles:()=>['follow',angle,0],
      warmView:(point,actor,deadline)=>proxies.warm(point,actor,camera,512,deadline)};
    const turns=createTurnRendering(renderer),state={map:{},actor:origin},game={};
    t.mock.method(performance,'now',()=>28);
    turns.prepare(state,0,game);
    angle=.6;turns.prepare(state,28,game);
    idle({timeRemaining:()=>2});
    assert.equal(budget.unclaimed,1);
    assert.equal(proxies.warm(turn,origin,camera,512,Infinity),true);
    assert.ok(camera.quaternion.equals(aim));
    assert.equal(ring.geometry,original);
    camera.lookAt(ring.position);camera.updateMatrixWorld(true);
    assert.equal(proxies.select(ring,20,28,camera,512),false);
    assert.equal(proxies.select(ring,130,28,camera,1e6),false);
    assert.equal(proxies.select(ring,130,28,camera,512),true);
    assert.equal(proxies.select(bezel,130,28,camera,512),true);
    assert.equal(bezel.geometry,ring.geometry);
    assert.equal(ring.geometry.index.count/3,192);
    assert.equal(ring.material,paint);
    assert.deepEqual(budget,{spent:2,unclaimed:0});
    let disposed=0;
    ring.geometry.addEventListener('dispose',()=>disposed++);
    proxies.clearStage();
    assert.equal(ring.geometry,original);assert.equal(disposed,1);
  }finally{proxies.dispose();for(const r of resources)r.dispose();}
});

test('edited spheres discard forecasts and leave the ordinary fallback available',()=>{
  const lens=new T.PerspectiveCamera(60,1,1,10000);
  lens.position.z=4000;lens.updateMatrixWorld(true);
  for(const edit of ['before warm','before crossing','after crossing']){
    const budget={spent:2,unclaimed:0},proxies=createEnvironmentProxies(T,budget);
    const original=new T.SphereGeometry(5,16,12),mesh=new T.Mesh(original,new T.MeshBasicMaterial());
    try{
      proxies.indexRoots([mesh],'sphere');
      if(edit==='before warm')original.rotateX(.3);
      proxies.warm(origin,origin,lens,512,Infinity);
      assert.equal(budget.unclaimed,edit==='before warm'?0:1);
      if(edit==='after crossing')assert.equal(proxies.select(mesh,130,28,lens,512),true);
      if(edit!=='before warm')original.rotateX(.3);
      assert.equal(proxies.select(mesh,130,28,lens,512),false);
      assert.equal(mesh.geometry,original);
      assert.equal(budget.unclaimed,0);
      assert.equal(mesh.environmentLod.planar,undefined);
      budget.spent=0;
      assert.equal(proxies.select(mesh,130,28,lens,512),false);
      assert.equal(mesh.environmentLod.planar,null);
    }finally{proxies.dispose();original.dispose();mesh.material.dispose();}
  }
});

test('a short slice can defer construction without reusing a changed sphere',t=>{
  let clock=0;
  t.mock.method(performance,'now',()=>clock);
  const lens=new T.PerspectiveCamera(60,1,1,10000),material=new T.MeshBasicMaterial();
  lens.position.z=4000;lens.updateMatrixWorld(true);
  for(const edit of [false,true]){
    const budget={spent:2,unclaimed:0},geometry=new T.SphereGeometry(5,16,12),mesh=new T.Mesh(geometry,material);
    let created=0;
    class TimedSphere extends T.SphereGeometry{
      constructor(...args){super(...args);created++;clock+=1.7;}
    }
    const p=createEnvironmentProxies({...T,SphereGeometry:TimedSphere},budget);
    try{
      p.indexRoots([mesh],'split');
      assert.equal(p.warm(origin,origin,lens,512,clock+.6),false);
      assert.equal(created,0);
      assert.equal(p.warm(origin,origin,lens,512,clock+2),false);
      assert.equal(created,1);
      assert.equal(budget.unclaimed,0);
      if(edit)geometry.rotateX(.3);
      p.warm(origin,origin,lens,512,clock+2);
      assert.equal(created,edit?1:2);
      assert.equal(p.select(mesh,130,28,lens,512),!edit);
      assert.equal(budget.unclaimed,0);
    }finally{p.dispose();geometry.dispose();}
  }
  material.dispose();
});

test('a held view finishes uneven offscreen tile scans across idle slices',()=>{
  // Each scan inspects at most 24 candidates. Starting a finished tile over
  // on the next call can leave a stationary recovery waiting for its timeout.
  const lens=new T.PerspectiveCamera(60,1,1,10000),budget={spent:0,unclaimed:0};
  const geometry=new T.SphereGeometry(5,12,8),material=new T.MeshBasicMaterial();
  const proxies=createEnvironmentProxies(T,budget);
  lens.updateMatrixWorld();
  try{
    for(const [i,count] of [49,169,145,97].entries()){
      const objects=Array.from({length:count},()=>{
        const mesh=new T.Mesh(geometry,material);
        mesh.position.z=400;mesh.updateMatrixWorld();return mesh;
      });
      if(!i)proxies.indexRoots(objects,'world');
      else proxies.addTerrain(i,objects,'tile');
    }
    let ready=false;
    for(let call=0;call<24 && !ready;call++)ready=proxies.warm(origin,origin,lens,512,Infinity);
    assert.equal(ready,true,'every offscreen candidate has been scanned');
    assert.equal(budget.unclaimed,0);
    lens.lookAt(0,0,400);lens.updateMatrixWorld();
    for(let call=0;call<24 && !budget.unclaimed;call++)proxies.warm(origin,origin,lens,512,Infinity);
    assert.ok(budget.unclaimed,'a changed view can prepare previously offscreen geometry');
  }finally{proxies.dispose();geometry.dispose();material.dispose();}
});

test('a fixed local recovery scans beyond 24 candidates but never past the idle deadline',t=>{
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const lens=new T.PerspectiveCamera(60,1,1,10000);
  const geometry=new T.SphereGeometry(5,12,8),material=new T.MeshBasicMaterial();
  const proxies=createEnvironmentProxies(T);
  lens.updateMatrixWorld();
  let seen=0;
  const intersects=T.Frustum.prototype.intersectsObject;
  t.mock.method(T.Frustum.prototype,'intersectsObject',function(o){
    seen++;now+=.125;
    return intersects.call(this,o);
  });
  try{
    const meshes=Array.from({length:80},()=>{
      const mesh=new T.Mesh(geometry,material);
      mesh.position.z=400;mesh.updateMatrixWorld();return mesh;
    });
    proxies.indexRoots(meshes.slice(0,57),'world');
    proxies.addTerrain('edge',meshes.slice(57),'tile');
    assert.equal(proxies.warm(origin,origin,lens,512,8),false);
    assert.equal(seen,24);
    assert.equal(proxies.warm(origin,origin,lens,512,4,true),false);
    assert.equal(seen,32);
    assert.equal(proxies.warm(origin,origin,lens,512,11,true),true);
    assert.equal(seen,80);
  }finally{proxies.dispose();geometry.dispose();material.dispose();}
});

test('unreducible visible meshes do not add a frame of local recovery per mesh',t=>{
  t.mock.method(performance,'now',()=>0);
  const lens=new T.PerspectiveCamera(60,1,1,10000),material=new T.MeshBasicMaterial();
  const meshes=Array.from({length:32},()=>{
    const mesh=new T.Mesh(new T.OctahedronGeometry(4),material);
    mesh.position.z=-100;mesh.updateMatrixWorld();return mesh;
  });
  const budget={spent:0,unclaimed:0},proxies=createEnvironmentProxies(T,budget);
  lens.updateMatrixWorld();
  try{
    proxies.indexRoots(meshes,'world');
    assert.equal(proxies.warm(origin,origin,lens,512,4),false);
    assert.equal(proxies.warm(origin,origin,lens,512,4,true),true);
    assert.equal(budget.unclaimed,0);
    assert.ok(meshes.every(mesh=>mesh.geometry===mesh.environmentLod.geometry));
  }finally{proxies.dispose();for(const mesh of meshes)mesh.geometry.dispose();material.dispose();}
});

for(const tiled of [false,true])test('a held local turn revisits skipped meshes after an aim change in '+(tiled?'terrain':'the base stage'),t=>{
  t.mock.method(performance,'now',()=>0);
  const lens=new T.PerspectiveCamera(60,1,1,10000),budget={spent:0,unclaimed:0};
  const geometry=new T.SphereGeometry(5,12,8),material=new T.MeshBasicMaterial();
  const proxies=createEnvironmentProxies(T,budget);
  lens.updateMatrixWorld();
  try{
    const meshes=Array.from({length:25},(_,i)=>{
      const mesh=new T.Mesh(geometry,material);
      mesh.position.set(i?2000:0,0,400);mesh.updateMatrixWorld();return mesh;
    });
    if(tiled)proxies.addTerrain('gate',meshes,'tile');
    else proxies.indexRoots(meshes,'world');
    assert.equal(proxies.warm(origin,origin,lens,512,8),false);
    assert.equal(budget.unclaimed,0);
    const behind={...origin,yawDelta:Math.PI};
    assert.equal(proxies.warm(behind,origin,lens,512,8,true),true);
    assert.equal(budget.unclaimed,1);
    assert.equal(meshes[0].geometry,geometry);
  }finally{proxies.dispose();geometry.dispose();material.dispose();}
});

test('a new aim or terrain set invalidates completed parts of a pending warm scan',()=>{
  const lens=new T.PerspectiveCamera(60,1,1,10000),budget={spent:0,unclaimed:0};
  const geometry=new T.SphereGeometry(5,12,8),material=new T.MeshBasicMaterial();
  const proxies=createEnvironmentProxies(T,budget);
  lens.updateMatrixWorld();
  function mesh(x,z){
    const m=new T.Mesh(geometry,material);
    m.position.set(x,0,z);m.updateMatrixWorld();return m;
  }
  try{
    proxies.indexRoots([mesh(0,400)],'world');
    proxies.addTerrain('east',Array.from({length:73},()=>mesh(2000,0)),'tile');
    assert.equal(proxies.warm(origin,origin,lens,512,Infinity),false);
    assert.equal(budget.unclaimed,0);
    // An expired slice must not hide the newly visible root.
    const behind={...origin,yawDelta:Math.PI};
    assert.equal(proxies.warm(behind,origin,lens,512,0),false);
    for(let i=0;i<8 && !budget.unclaimed;i++)proxies.warm(behind,origin,lens,512,Infinity);
    assert.equal(budget.unclaimed,1);
    proxies.removeTerrain('east');
    proxies.addTerrain('east',[mesh(0,500)],'tile');
    assert.equal(proxies.warm(behind,origin,lens,512,Infinity),true);
    assert.equal(budget.unclaimed,2);
  }finally{proxies.dispose();geometry.dispose();material.dispose();}
});

test('bounded warm scans skip oversized meshes, share four slots across tiles and resume after eviction',()=>{
  const budget={spent:2,unclaimed:0},proxies=createEnvironmentProxies(T,budget);
  const lens=new T.PerspectiveCamera(60,1,1,10000),material=new T.MeshBasicMaterial();
  lens.position.z=4000;lens.updateMatrixWorld(true);
  const large=new T.Mesh(new T.SphereGeometry(5,64,48),material);
  large.geometry.computeBoundingSphere=()=>assert.fail('oversized bounds requested');
  const cells=Array.from({length:5},()=>new T.Mesh(new T.SphereGeometry(5,12,8),material));
  const sources=cells.map(m=>m.geometry);
  try{
    proxies.indexRoots([large],'oversized');
    const tiles=cells.map((m,i)=>proxies.addTerrain(i,[m],'tile'));
    for(let i=0;i<10;i++)proxies.warm(origin,origin,lens,512,Infinity);
    assert.equal(budget.unclaimed,4);
    proxies.removeTerrain(0);
    assert.equal(budget.unclaimed,3);
    assert.equal(proxies.warm(origin,origin,lens,512,Infinity),true);
    assert.equal(budget.unclaimed,4);
    for(let i=1;i<tiles.length;i++)assert.equal(tiles[i].select(cells[i],130,28,lens,512),true);
    assert.equal(budget.unclaimed,0);
  }finally{proxies.dispose();large.geometry.dispose();material.dispose();for(const g of sources)g.dispose();}
});

test('the real courtyard arch uses a lower-triangle ring at distance and preserves material and aperture',()=>{
  const stage=new T.Group(),resources=new Set(),own=r=>(resources.add(r),r);
  buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)));
  const ring=stage.children.find(o=>o.geometry?.type==='TorusGeometry');
  const original=ring.geometry,paint=ring.material;
  const camera=new T.PerspectiveCamera(60,1,1,10000),proxies=createEnvironmentProxies(T);
  try{
    stage.updateWorldMatrix(true,true);
    proxies.index(stage,new Set([ring]),'backup-strats');
    camera.position.copy(ring.position);camera.position.z+=4000;
    camera.lookAt(ring.position);camera.updateMatrixWorld(true);
    proxies.prepare([camera.position],camera,512,()=>28);
    assert.equal(proxies.select(ring,130,28,camera,512),true);
    assert.equal(original.index.count/3,768);
    assert.equal(ring.geometry.index.count/3,192);
    assert.equal(ring.material,paint);
    const ray=new T.Raycaster(camera.position,new T.Vector3(0,0,-1));
    assert.equal(ray.intersectObject(ring).length,0);
    camera.position.x+=ring.scale.x;
    ray.set(camera.position,new T.Vector3(0,0,-1));
    assert.ok(ray.intersectObject(ring).length>0);
    assert.equal(proxies.select(ring,20,28,camera,512),false);
    assert.equal(ring.geometry,original);
  }finally{proxies.dispose();for(const r of resources)r.dispose();}
});

test('sphere LOD copies authored UVs and normals, rejects edited primitives and reports the actual midpoint displacement',()=>{
  const g=new T.SphereGeometry(5,16,12);
  const bake=bakePrimitiveGeometry(T,g);
  try{
    assert.ok(bake.error>0 && bake.error<1);
    const hi=g.attributes,lo=bake.geometry.attributes;
    for(let y=0;y<=6;y++)for(let x=0;x<=8;x++){
      const a=y*9+x,b=2*y*17+2*x;
      for(const key of ['uv','normal','position']){
        assert.equal(lo[key].getX(a),hi[key].getX(b));
        assert.equal(lo[key].getY(a),hi[key].getY(b));
      }
    }
    const p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3(),src=hi.position;
    let measured=0;
    for(let y=0;y<12;y+=2)for(let x=0;x<16;x+=2){
      const start=y*17+x;
      for(const [a,b] of [[start,start+2],[start,start+34],[start,start+36],
        [start+2,start+36],[start+34,start+36]]){
        p.fromBufferAttribute(src,a);q.fromBufferAttribute(src,b);
        r.fromBufferAttribute(src,(a+b)/2);
        measured=Math.max(measured,r.distanceTo(p.lerp(q,.5)));
      }
    }
    assert.ok(Math.abs(measured-bake.error)<1e-9);
    g.rotateX(.3);assert.equal(bakePrimitiveGeometry(T,g),null);
  }finally{bake.geometry.dispose();g.dispose();}
});
