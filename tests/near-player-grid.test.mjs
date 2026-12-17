// The main view uses projected Center sampling. Exercise the optional
// marble grid explicitly at its authored Standard settings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {centerRasterPitch,centerPitchAt,centerPixelPitch,playerSampling,worldPixelRatio,setCenterRaster,
  setWorldRaster,centerBufferSize,centerRasterMode,worldRasterMode} from '../plate/plate-display.js';
import {createNearFieldPass,NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const lamp=()=>new T.PerspectiveCamera(46,16/9,1,12000);
const min=348,max=630.75;
const subject=d=>new T.Vector3(0,-24,-d);
const draw=(depth=95+1/3,w=960,h=540,span,camera=lamp())=>playerSampling(w,h,camera,subject(depth),min,16,span);
const eq=(a,b)=>assert(Math.abs(a-b)<1e-10,a+' versus '+b);
function useStandardGrid(t){
  const center=centerRasterMode(),world=worldRasterMode();
  t.after(()=>{setCenterRaster(center,false);setWorldRaster(world,false);});
  setCenterRaster('standard',false);setWorldRaster('standard',false);
}
test('Projection uses the facing 64-cell grid and the real view matrix',t=>{
  useStandardGrid(t);
  const c=lamp(),a=subject(95+1/3);
  const q=draw();
  eq(q.core,4.008908437641264);eq(q.floor,2.5);
  c.position.set(120,22,-654.123);c.rotation.y=1.02;c.updateMatrixWorld();
  const transformed=a.applyMatrix4(c.matrixWorld);
  const p=playerSampling(960,540,c,transformed,min,16);
  eq(p.core,q.core);
  eq(draw(95+1/3,960,540,192).core,3);
  assert.equal(draw(95+1/3,960,540,0).core,q.floor);
});
test('Fresh desktop and explicit Standard use their own backing stores at CSS 1920 by 1080',t=>{
  assert.equal(worldRasterMode(),'display');
  eq(worldPixelRatio(1920,1080,1),1);
  assert.equal(draw(),null);
  const core=centerPixelPitch(1920,1080,lamp().projectionMatrix.elements[5],95+1/3,min);
  eq(core,5);eq(centerPitchAt(core,.75),1.25);eq(centerPitchAt(core,1),1);
  useStandardGrid(t);
  const k=worldPixelRatio(1920,1080,1);eq(k,2/3);
  const p=draw(95+1/3,1920*k,1080*k);
  eq(p.core,5.345211250188336);eq(p.floor,10/3);
  assert.deepEqual(centerBufferSize(1280,720),{width:384,height:216});
});
test('The inner three quarters keep the projected pitch and the boundary is continuous',t=>{
  useStandardGrid(t);
  for(const [a,b] of [[min,max],[91,148],[600,1200]]){
    const p=playerSampling(960,540,lamp(),subject(95+1/3),a,16);
    const pitch=r=>centerPitchAt(p.core,r,p);
    for(const r of [0,.2,.5,.75])eq(pitch(r),p.core);
    for(const r of [1,1+(b/a-1)*.75])eq(pitch(r),1);
    eq(pitch(b/a),1);eq(pitch(b/a+1),1);
    for(const r of [.75,1,1+.75*(b/a-1),b/a]){
      assert(Math.abs(pitch(r+1e-5)-pitch(r-1e-5))<1e-7);
    }
    let last=Infinity,snap=Infinity;
    for(let n=0;n<=10000;n++){
      const r=n*(b/a+.2)/10000,x=pitch(r),y=centerRasterPitch(p.core,r,p);
      assert(x>=1 && x<=last+1e-12 && y>=1 && y<=snap+1e-12);
      last=x;snap=y;
    }
    eq(last,1);eq(snap,1);
  }
});
test('The camera can cross the crown and withdraw without a singular grid',t=>{
  useStandardGrid(t);
  for(let d=-16;d<=330;d+=.25){
    const p=draw(d);assert(p.core>=p.floor&&p.core<=540/64);
  }
  assert.equal(draw(4198),null);
  assert.equal(playerSampling(960,540,lamp(),subject(60),0,16),null);
  eq(draw(0).core,draw(0).floor);
  eq(draw(312).core,2.5);
  eq(centerPixelPitch(960,540,lamp().projectionMatrix.elements[5],312,min),2.5);
});
test('Existing user choices never acquire a second reduction or a write',t=>{
  useStandardGrid(t);
  for(const id of ['coarser','blob','low','coarse','high','native']){
    setCenterRaster(id,false);assert.equal(draw(),null);
  }
  setCenterRaster('standard',false);
  for(const id of ['high','low','display']){
    setWorldRaster(id,false);assert.equal(draw(),null);
  }
  for(const f of [0,.25,.5,1,1.25])eq(centerPitchAt(2.5,f),2.5/(1+1.5*Math.min(1,f)));
});
function scene(){
  const camera=lamp(),world=new T.Scene(),stage=new T.Group();
  world.add(stage);const calls=[],objects=[];
  let target=null;
  const renderer={domElement:{clientWidth:960,clientHeight:540},autoClear:true,capabilities:{isWebGL2:true},
    getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor:c=>c.set(0),setClearColor(){},clear(){},
    getDrawingBufferSize:v=>v.set(960,540),setRenderTarget:t=>{target=t;}};
  const pass=createNearFieldPass(T,renderer,(s,lens)=>{
    if(s!==world){
      const u=s.children[0].material.uniforms;
      calls.push({name:'resolve',rect:u.centerRegion.value.toArray(),disk:u.playerPortrait.value.map(x=>x.toArray())});
      return;
    }
    s.traverseVisible(o=>{
      if(!o.material || !o.layers.test(lens.layers))return;
      calls.push({name:o.name,kind:target?'coarse':lens.layers.mask===64?'rim':'full',color:o.material.colorWrite});
    });
  },stage);
  const field={primary:subject(95+1/3),radius:min,sampling:draw()};
  function add(name,z,parent=stage,alpha=false){
    const m=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial({transparent:alpha,depthWrite:!alpha}));
    m.name=name;m.position.z=-z;parent.add(m);objects.push(m);return m;
  }
  return {add,world,stage,camera,calls,field,pass,render(near=false){
    calls.length=0;pass.draw(world,camera,near,undefined,field,camera,false);
    assert(renderer.autoClear && !target && camera.layers.mask===1);
  }};
}
test('A Donut-only view does not gain a close crop or a second submission',t=>{
  useStandardGrid(t);
  const s=scene();
  s.add('world',545);s.add('far',845);
  s.add('glass',545,s.stage,true);
  s.render(false);
  for(const name of ['world','far','glass']){
    assert.deepEqual(s.calls.filter(x=>x.name===name&&x.color).map(x=>x.kind),['full']);
  }
  assert.equal(s.calls.filter(c=>c.name==='resolve').length,0);
  assert(s.stage.children.every(o=>o.layers.mask===1));
  s.pass.dispose();
});
test('A resident group keeps stock cell addresses without a second color pass and clears on departure',t=>{
  useStandardGrid(t);
  const s=scene();
  s.add('floor',220).layers.set(NEAR_FIELD_LAYER);
  const peers=[];
  for(const x of [-120,-55,0,50,92,125]){
    const sprite=new T.Sprite(new T.SpriteMaterial({transparent:false,depthWrite:true}));
    sprite.material.userData.centerPeerMaterial=()=>assert.fail('standard must never substitute a blob');
    sprite.position.set(x,0,-240);sprite.scale.set(36,36,1);sprite.layers.set(NEAR_FIELD_LAYER);sprite.name='peer';
    s.stage.add(sprite);peers.push(sprite);
  }
  s.render(true);
  const resolves=s.calls.filter(x=>x.name==='resolve');
  assert.equal(resolves.length,1);
  assert.equal(s.calls.filter(x=>x.name==='peer'&&x.kind==='coarse'&&x.color).length,peers.length);
  const focal=270*s.camera.projectionMatrix.elements[5];
  for(const p of peers){
    const x=480+focal*p.position.x/240;
    assert(resolves[0].disk.some(([u,v,r,pitch])=>pitch===2.5 && Math.hypot(u-x,v-270)+18*focal/240<=r));
    s.stage.remove(p);
  }
  s.field.sampling=draw();s.render(true);
  assert(s.calls.find(x=>x.name==='resolve').disk.every(x=>x[3]===0));
  s.pass.dispose();
});
