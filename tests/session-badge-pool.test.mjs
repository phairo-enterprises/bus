import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createSessionBadges} from '../plate/session-badges.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function setup(){
  const camera=new T.PerspectiveCamera(60,16/9,1,5000);
  camera.position.set(0,46,0);camera.updateMatrixWorld(true);
  const canvases=[];
  const doc={createElement(tag){
    assert.equal(tag,'canvas');
    const ctx={
      paints:0,measurements:0,
      measureText(t){this.measurements++;return {width:t.length*16.25};},
      clearRect(...bounds){assert.deepEqual(bounds,[0,0,512,64]);this.text='';},
      fillRect(...bounds){this.bounds=bounds;this.glass=this.fillStyle;},
      fillText(t,...args){this.paints++;this.text=t;this.args=args;this.color=this.fillStyle;}
    };
    const canvas={getContext(type){assert.equal(type,'2d');return ctx;},ctx};
    canvases.push(canvas);
    return canvas;
  }};
  const badges=createSessionBadges(T,doc);
  function seat(x,y,z,peer,layer=0){
    const b=new T.Group();
    b.layers.set(layer);b.userData.plateOccupant={};b.position.set(x,y,z);
    badges.update(b,peer);
    return b;
  }
  const inventory=()=>{
    const seen=new Set();
    badges.allocations({texture(t){seen.add(t);}});
    return [...seen];
  };
  const frame=()=>badges.frame(camera);
  return {camera,badges,canvases,seat,inventory,frame};
}

test('the 99 people and 1,000 bots share eight surfaces and retain labels across sort changes',()=>{
  const {badges,canvases,seat,inventory,frame}=setup();
  const bodies=Array.from({length:1099},(_,i)=>seat((i%8-3.5)*155,0,-650-i,
    {name:'seat '+i,kind:i<99?'player':'bot'},i%2?3:0));
  const label=b=>b.children[0],shown=()=>bodies.filter(b=>label(b).visible);
  assert.equal(canvases.length,0);
  assert.ok(bodies.every(b=>label(b).layers.mask===b.layers.mask && label(b).userData.peerLabel));
  frame();
  const initial=shown();
  assert.equal(initial.length,8);
  assert.equal(canvases.length,8);
  assert.equal(inventory().length,8);
  assert.equal(new Set(initial.map(b=>label(b).material.map)).size,8);
  const originals=new Map(initial.map(b=>[b,label(b).material.map]));
  for(const b of initial){
    const s=label(b),{map}=s.material,{ctx}=map.image;
    assert.equal(ctx.text,'seat '+bodies.indexOf(b));
    assert.deepEqual(ctx.args,[256,32,490]);
    assert.equal(ctx.font,'600 27px monospace');
    assert.deepEqual(s.scale.toArray(),[128,16,1]);
    assert.equal(s.position.y,46);
    assert.equal(s.material.transparent,true);assert.equal(s.material.depthWrite,false);
    assert.equal(s.material.alphaTest,.03);
    assert.deepEqual([map.image.width,map.image.height],[512,64]);
    assert.equal(ctx.paints,1);
  }
  const total=()=>canvases.reduce((n,c)=>n+c.ctx.paints,0);
  frame();assert.equal(total(),8);
  initial[0].visible=false;
  bodies[100].position.copy(initial[0].position);
  badges.update(bodies[100],{name:'ghost',kind:'ghost'});
  frame();
  assert.equal(shown().length,8);
  assert.equal(total(),9);
  assert.equal(canvases.length,8);
  assert.equal(label(bodies[100]).material.map,originals.get(initial[0]));
  assert.equal(label(bodies[100]).material.map.image.ctx.text,'ghost');
  for(const b of initial.slice(1))assert.equal(label(b).material.map,originals.get(b));
  const disposed=[];
  for(const m of new Set(bodies.map(b=>label(b).material)))m.addEventListener('dispose',()=>disposed.push(m));
  for(const t of inventory())t.addEventListener('dispose',()=>disposed.push(t));
  badges.clear();badges.clear();
  assert.equal(inventory().length,0);
  assert.equal(disposed.length,17);
  assert.equal(new Set(disposed).size,17);
  assert.ok(bodies.every(b=>b.children.length===0));
  const returned=seat(0,0,-500,{name:'return'});
  frame();
  assert.equal(label(returned).material.map.image.ctx.text,'return');
  badges.remove(returned);
  assert.deepEqual(inventory(),[]);
});

test('far, hidden, offscreen and overlapping seats cannot paint over a displayed name',()=>{
  const {badges,canvases,seat,inventory,frame}=setup();
  const p=seat(0,0,-500,{name:'P',rank:5,kind:'player'});
  const s=seat(0,0,-300,{name:'R',rank:2,band:'North',kind:'strawman'});
  const g=seat(0,0,-700,{name:'G',kind:'ghost'});
  p.userData.plateOccupant.far=true;s.layers.set(2);g.position.z=5;
  frame();assert.equal(canvases.length,0);
  p.userData.plateOccupant.far=false;s.layers.set(3);g.position.z=-700;
  frame();
  const text=b=>b.children[0]?.visible && b.children[0].material.map.image.ctx.text;
  assert.equal(text(g),'G');assert.equal(text(p),false);assert.equal(text(s),false);
  g.position.x=3000;
  frame();
  assert.equal(text(p),'#5 P');
  assert.deepEqual(p.children[0].material.map.image.ctx.bounds,[214.5,9,83,46]);
  badges.update(p,{name:'Q',parkedIn:'other',kind:'player'});frame();
  assert.equal(text(p),'Q · Parked');
  badges.update(p,{name:''});frame();
  assert.equal(text(s),'#2 R · North strawman');
  assert.equal(p.children.length,0);
  assert.equal(inventory().length,1);
  badges.update(s,{name:'Z'.repeat(200),kind:'bot'});frame();
  assert.deepEqual(s.children[0].material.map.image.ctx.bounds,[0,9,512,46]);
  assert.equal(canvases.length,1);
  badges.clear();
});

test('seat labels preserve placement widths and shape unsupported names as a complete line',()=>{
  const {badges,seat,frame}=setup();
  const body=seat(0,0,-650,{name:'First',kind:'player'});
  frame();
  const {ctx}=body.children[0].material.map.image,stamps=[];
  const ink={fillRect(){}};
  ctx.canvas={ownerDocument:{createElement(){return {getContext:()=>ink};}}};
  ctx.drawImage=(canvas,...args)=>stamps.push(args);
  ctx.imageSmoothingEnabled=true;
  badges.update(body,{name:'West',kind:'player'});frame();
  assert.deepEqual(ctx.bounds,[214.5,9,83,46]);
  assert.deepEqual(stamps,[[224,22,65,24]]);
  assert.equal(ctx.imageSmoothingEnabled,true);
  frame();assert.equal(stamps.length,1);
  const complex='زين · 2';
  badges.update(body,{name:complex,kind:'player'});frame();
  assert.equal(ctx.text,complex);assert.equal(stamps.length,1);
  assert.deepEqual(ctx.args,[256,32,490]);
});
