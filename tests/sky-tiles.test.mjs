import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {surveyedTerrain} from '../plate/recovered-terrain.js';
import {mountRegisteredSurvey} from '../plate/survey-stage.js';
import {recoveredJungle} from '../plate/recovered-jungle.js';
import {jungleRace} from '../plate/shared-jungle.js';
import {createTileField,createSkyTiles,keepDonutWhole,SKY_DIVISIONS,skyTileGeometry} from '../plate/sky-tiles.js';
import {indexScenery,appendScenery,sceneryDetail,sceneryRangeSq,tileSources} from '../plate/scenery-lod.js';
import {createTerrainMarkBatch} from '../plate/terrain-mark-batch.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const point=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function board(z,x=0,w=2){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,w),new T.MeshBasicMaterial({side:T.DoubleSide,color:0xd57217}));
  mesh.position.set(x,0,z);
  Object.assign(mesh.userData,{staticGround:true,surveySurface:true,spiralBoard:true});
  return mesh;
}
function tree(...objects){
  const stage=new T.Group();stage.add(...objects);stage.updateMatrixWorld(true);
  return stage;
}
function field(stage,capture){
  return createTileField(T,stage,new Set(stage.children),3,casts=>({
    screen:new T.Object3D(),limit:2048,dispose(){},capture:(...args)=>capture(casts,...args)
  }));
}

test('the registered terrain selects individual measured solids, cap pairs and seats, preserving paint and contacts',()=>{
  const stage=new T.Group(),course=recoveredJungle(jungleRace),terrain=surveyedTerrain();
  const initial=terrain.space.roundSolids[0];
  assert.ok(mountRegisteredSurvey(T,stage,x=>x,course,false,true));
  stage.updateMatrixWorld(true);
  const {groups}=indexScenery(T,new Set(stage.children));
  const stone=groups.find(g=>g.kind==='stone'),glass=groups.find(g=>g.kind==='glass'),marks=groups.find(g=>g.kind==='marks');
  assert.equal(stone.parts.length,terrain.parts.length);
  assert.ok(stone.parts.length>4000 && glass.parts.length>100);
  assert.equal(marks.parts.length,course.lineup.seats.length);
  assert.ok(glass.parts.every(p=>p.end-p.first===6));
  const eye=point(506,335,-6531);
  const nearby=stone.parts.filter(p=>sceneryRangeSq(p,eye)<(21.75*29)**2);
  assert.ok(nearby.length>0 && nearby.length<stone.parts.length/10);
  for(const part of [stone.parts[1],stone.parts.at(-1),...nearby]){
    const full=[],skin=[],tiny=[];
    appendScenery(full,part,eye,0);appendScenery(skin,part,eye,1);
    appendScenery(tiny,part,eye,3);
    assert.equal(full.length,36);
    assert.ok(skin.length<full.length);
    assert.ok(tiny.length===0 || tiny.length===6);
    for(const id of skin.concat(tiny)){
      assert.ok(id>=part.first && id<part.end);
      const src=id-part.source.start;
      assert.equal(stone.positions[id*3],part.source.position.getX(src));
      assert.equal(stone.colors[id*3],part.source.color.getX(src));
    }
  }
  assert.equal(surveyedTerrain().space.roundSolids[0],initial);
  assert.equal(course.space.plates,terrain.space.plates);
});

test('distance sets a detail ceiling and a resolvable silhouette gets a finer capture',()=>{
  assert.equal(sceneryDetail(11.999,1,12,22,512),0);
  assert.equal(sceneryDetail(12,1,12,22,512),1);
  assert.equal(sceneryDetail(21.999,1,12,22,512),1);
  assert.equal(sceneryDetail(22,1,12,22,512),2);
  assert.equal(sceneryDetail(87,0.1,12,22,512),2);
  assert.equal(sceneryDetail(88,0.1,12,22,512),3);
  assert.equal(sceneryDetail(88,0.5,12,22,1024),2);
  assert.equal(sceneryDetail(88,5,12,22,1024),1);
});

test('the shell consists of bounded flat triangles with unit rays and no display-camera correction',()=>{
  const g=skyTileGeometry(T),p=g.attributes.position;
  assert.equal(g.index.count,6*SKY_DIVISIONS**2*6);
  const a=point(),b=point();
  for(let i=0;i<g.index.count;i+=3)for(let j=0;j<3;j++){
    a.fromBufferAttribute(p,g.index.getX(i+j));
    b.fromBufferAttribute(p,g.index.getX(i+(j+1)%3));
    assert.ok(Math.abs(a.length()-1)<1e-6);
    assert.ok(a.angleTo(b)<(52/3)*Math.PI/180);
  }
  g.dispose();
});

test('static imagery survives a pullback and a small move while a teleport, resolution change and edit cannot reuse it',()=>{
  const near=board(-4),medium=board(-15),far=board(-71),actor=new T.Group();
  const stage=tree(near,medium,far,actor),roots=stage.children.slice(),eye=point(0,1,0);
  let calls=0;
  const cache=field(stage,(casts,capture,side)=>{
    calls++;
    assert.deepEqual(capture,eye);
    assert.ok([512,1024].includes(side));
    const b=casts.find(c=>c.family.kind==='board');
    if(calls===1){
      assert.deepEqual(b.faces.map(f=>f.length),[0,0,0,0,0,6]);
      assert.equal(b.mesh.geometry.index.updateRange.count,6);
    }
  });
  const prepare=(size=512,enabled=true)=>cache.prepare(eye,eye,12,22,size,enabled);
  prepare();
  assert.equal(cache.inspect().local,2);
  assert.equal(cache.inspect().radius,27.5);
  assert.equal(cache.inspect().farTriangles,2);
  const display=cache.drawRoots(roots);
  assert.equal(display[0],actor);assert.equal(display.length,4);
  assert.ok(display.at(-1).userData.cachedSky===undefined);
  assert.deepEqual(stage.children,roots);
  assert.ok(!display.includes(near) && !display.includes(far));
  assert.ok(tileSources.has(far));
  eye.x=.1;
  for(let i=0;i<100;i++)prepare();
  assert.equal(calls,1);assert.deepEqual(cache.inspect().anchor,[0,1,0]);
  assert.deepEqual(cache.inspect().position,[.1,1,0]);
  prepare(1024);assert.equal(calls,2);
  eye.z=-71;prepare(1024);assert.equal(calls,3);
  assert.equal(cache.inspect().local,1);
  prepare(1024,false);assert.equal(cache.drawRoots(roots),roots);
  cache.invalidate();prepare();assert.equal(calls,4);
  far.geometry.attributes.position.needsUpdate=true;prepare();
  assert.equal(cache.drawRoots(roots),roots);
  cache.dispose();assert.ok(!tileSources.has(far));
});

test('main Donut pullback restores native roots even with no crossing survey triangle',()=>{
  const near=board(-4),middle=board(-15),far=board(-71),actor=new T.Group();
  const stage=tree(near,middle,far,actor),roots=stage.children.slice(),eye=point(0,1,0);
  let captures=0;
  const cache=field(stage,()=>{captures++;});
  const draw=(view,zoom,options={},car=false)=>{
    cache.prepare(eye,eye,12,22,512,true,keepDonutWhole(view,zoom,options,car));
    return cache.drawRoots(roots);
  };
  try{
    assert.ok(cache && !draw('follow',1).includes(far));
    for(const view of ['follow','wide','close'])for(const zoom of [.85,.4,.1,.01]){
      assert.equal(draw(view,zoom),roots);
      assert.equal(cache.inspect().active,false);
      for(const mesh of roots)assert.equal(cache.owns(mesh),false);
      assert.equal(cache.joins(),undefined);
      cache.forEachLocal(()=>assert.fail('unexpected replacement mesh'));
      cache.drawSky();
    }
    assert.equal(captures,1);
    assert.ok(!draw('follow',1).includes(far));
    assert.equal(captures,1);
    for(const options of [{program:true},{scoped:true},{compareFrame:()=>{}}])
      assert.equal(keepDonutWhole('follow',.4,options,false),false);
    assert.equal(keepDonutWhole('first',.4,{},false),false);
    assert.equal(keepDonutWhole('follow',.4,{},true),false);
  }finally{cache.dispose();}
});

test('software captures commit all six faces and their matching live selection together',()=>{
  const incoming=board(-22.5),stage=tree(incoming,board(-50)),eye=point();
  let complete=0;
  const cache=field(stage,function*(){
    for(let i=0;i<5;i++)yield;
    complete++;
  });
  const next=()=>cache.prepare(eye,eye,12,22,512);
  for(let i=0;i<6;i++)next();
  assert.equal(complete,1);assert.equal(cache.inspect().local,0);
  eye.z=-2;
  for(let i=0;i<5;i++){
    next();assert.equal(complete,1);
    assert.equal(cache.inspect().pending,true);
    assert.equal(cache.inspect().local,0);
    // The committed image still has the incoming board. Draw the actual
    // geometry for these frames instead of displaying that stale image.
    assert.equal(cache.owns(incoming),false);
    assert.equal(cache.drawRoots(stage.children),stage.children);
    assert.deepEqual(cache.inspect().anchor,[0,0,0]);
  }
  next();assert.equal(complete,2);assert.equal(cache.inspect().local,1);
  assert.equal(cache.inspect().pending,false);assert.deepEqual(cache.inspect().anchor,[0,0,-2]);
  assert.equal(cache.owns(incoming),true);
  cache.dispose();
});

test('a clear walk surface enters live range even with a stationary optical eye',()=>{
  const sheet=board(-22.25),eye=point(),origin=point();
  sheet.material.transparent=true;sheet.material.depthWrite=false;
  sheet.userData.surveyWalkGlass=true;
  const cache=field(tree(sheet,board(-50)),()=>{});
  cache.prepare(origin,eye,12,22,512);
  assert.equal(cache.inspect().local,0);
  origin.z=-.5;
  cache.prepare(origin,eye,12,22,512);
  assert.equal(cache.inspect().local,1);
  assert.equal(cache.inspect().middleTriangles,2);
  cache.dispose();
});

test('a seam belongs to both capture faces, and a failed capture restores every render target and original',()=>{
  const stage=tree(board(-40,40,10)),eye=point(),prior={name:'prior'},color=new T.Color(0x46525e);
  const renderer={capabilities:{maxCubemapSize:512},autoClear:true,xr:{enabled:true},alpha:.43,
    target:prior,face:4,level:1,getRenderTarget(){return this.target;},getActiveCubeFace(){return this.face;},
    getActiveMipmapLevel(){return this.level;},getClearColor(out){out.copy(color);},getClearAlpha(){return this.alpha;},
    setClearColor(c,a){color.set(c);this.alpha=a;},setRenderTarget(t,f=0,l=0){this.target=t;this.face=f;this.level=l;},clear(){}};
  let fail=true;
  const seen=[];
  const cache=createSkyTiles(T,renderer,stage,new Set(stage.children),[],(scene,lens)=>{
    if(fail)throw Error('Test capture failure');
    assert.ok(lens.isPerspectiveCamera);
    for(const m of scene.children)if(m.visible)seen.push(renderer.face);
  },3);
  const prepare=()=>cache.prepare(eye,eye,12,20,1024);
  prepare();
  assert.match(cache.inspect().reason,/Test capture failure/);
  assert.equal(cache.drawRoots(stage.children),stage.children);
  assert.equal(renderer.target,prior);assert.equal(renderer.face,4);assert.equal(renderer.level,1);
  assert.equal(renderer.alpha,.43);assert.equal(color.getHex(),0x46525e);
  assert.ok(renderer.autoClear && renderer.xr.enabled);
  fail=false;cache.invalidate();prepare();
  assert.deepEqual(seen,[0,5]);assert.equal(cache.inspect().side,512);
  const sky=cache.drawRoots(stage.children).at(-1);
  assert.ok(sky.userData.cachedSky && sky.material.side===T.BackSide);
  assert.equal(sky.material.depthWrite,false);
  assert.match(sky.material.fragmentShader,/textureCube\(image,ray\)/);
  assert.doesNotMatch(sky.material.fragmentShader,/cameraPosition/);
  cache.dispose();
});

test('a mark batch cannot reintroduce a board already drawn on the outer shell',()=>{
  const scene=new T.Scene(),a=board(-16),b=board(-18),c=board(-24),stage=tree(a,b,c);
  b.material=c.material=a.material;
  scene.add(stage);scene.updateMatrixWorld();
  const camera=new T.PerspectiveCamera(50,1,1,100);camera.updateMatrixWorld();
  let drawn=0;
  const paint=createTerrainMarkBatch(T,stage,x=>x,()=>{
    const batch=stage.children.at(-1);
    assert.ok(batch.visible);drawn=batch.geometry.drawRange.count;
    assert.ok(c.visible);
  },true,2048);
  const roots=stage.children;
  stage.children=roots.filter(o=>o!==c);
  try{paint(scene,camera);}finally{stage.children=roots;}
  assert.equal(drawn,12);
  assert.ok(a.visible && b.visible && c.visible);
});
