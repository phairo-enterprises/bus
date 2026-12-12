import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateOccupants} from '../plate/plate-occupants.js';
import {createPlateFields} from '../plate/plate-fields.js';
import {sessionActorViews} from '../plate/session-badges.js';
import {peerTint} from '../plate/gravy-avatar.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function plateCapture(){
  const camera=new T.OrthographicCamera(-72,72,72,-72,1,2000);
  camera.position.set(0,30,0);camera.updateMatrixWorld(true);
  const viewProjection=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  return {width:24,height:24,bounds:new T.Box3(new T.Vector3(-64,-12,-1100),new T.Vector3(64,60,-900)),
    viewProjection,inverseViewProjection:viewProjection.clone().invert()};
}
function player(x,z,tint){
  const body=new T.Group();body.add(new T.Sprite(new T.SpriteMaterial()));
  body.position.set(x,0,z);body.userData.plateOccupant={far:true,tint,plateId:'city'};
  return body;
}

test('four moving colors share one draw, retain doorway depth, and immediately restore their source sprites',()=>{
  const active=new Map([['city',plateCapture()]]),camera=new T.PerspectiveCamera(50,1,1,2000);
  const actors=new Map([0xc95959,0x72ba68,0x5c96e5,0x000000].map((color,i)=>[i,player(-45+i*30,-980-i*12,color)]));
  const batch=createPlateOccupants(T);
  try{
    batch.update(actors,active,camera,100);
    const geometry=batch.dots.geometry,position=geometry.getAttribute('position'),colors=geometry.getAttribute('color');
    assert.equal(geometry.drawRange.count,4);
    for(const [i,body] of actors){
      assert.equal(body.children[0].visible,false);
      const sample=new T.Vector3().fromBufferAttribute(position,i),center=body.position.clone();center.y+=16;
      assert.ok(sample.distanceTo(center)<=4.0001);
      assert.ok(Math.abs(sample.z-center.z)<.001);
      assert.equal(new T.Color().fromBufferAttribute(colors,i).getHex(),body.userData.plateOccupant.tint);
    }
    const body=actors.get(0);
    // The building's opaque front lies at -1000. The same live sample
    // crosses behind its depth on entry and in front again on departure.
    assert.ok(position.getZ(0)>-1000);
    body.position.z=-1030;batch.update(actors,active,camera,100);
    assert.ok(position.getZ(0)<-1000);
    body.position.z=-972;batch.update(actors,active,camera,100);
    assert.ok(position.getZ(0)>-1000);
    assert.deepEqual(body.position.toArray(),[-45,0,-972]);
    actors.delete(3);batch.update(actors,active,camera,100);
    assert.equal(geometry.drawRange.count,3);
    active.clear();batch.update(actors,active,camera,100);
    assert.equal(batch.dots.visible,false);
    assert.ok([...actors.values()].every(body=>body.children[0].visible));
  }finally{batch.dispose();}
});

test('promoted, off-plate, ghost, and large projected actors keep their original portraits',()=>{
  const a=player(0,-1000,0xffffff),b=player(0,-1000,0x112233),c=player(0,-1000,0x445566);
  a.userData.plateOccupant.far=false;b.position.y=100;c.userData.plateOccupant.ghost=true;
  const actors=new Map([[0,a],[1,b],[2,c]]),active=new Map([['city',plateCapture()]]);
  const batch=createPlateOccupants(T),camera=new T.PerspectiveCamera(50,1,1,2000);
  try{
    batch.update(actors,active,camera,100);assert.equal(batch.dots.visible,false);
    a.userData.plateOccupant.far=true;
    batch.update(actors,active,camera,1000);assert.equal(batch.dots.visible,false);
    assert.ok([...actors.values()].every(body=>body.children[0].visible));
  }finally{batch.dispose();}
});

test('a subpixel peer keeps two display pixels at live depth while the cache is cold',()=>{
  const camera=new T.PerspectiveCamera(50,1,1,12000),cold=new Map();
  const peer=player(4,-10000,0xdc6234),actors=new Map([['peer',peer]]),batch=createPlateOccupants(T);
  try{
    batch.update(actors,cold,camera,100);
    assert.ok(batch.dots.visible && !peer.children[0].visible);
    assert.equal(batch.dots.geometry.attributes.actorDiameter.getX(0),2);
    assert.equal(batch.dots.geometry.attributes.position.getZ(0),peer.position.z);
    assert.equal(batch.dots.material.depthTest,true);
    batch.update(actors,cold,camera,100,true);
    assert.ok(!batch.dots.visible && peer.children[0].visible);
    peer.userData.plateOccupant.far=false;
    batch.update(actors,cold,camera,100);
    assert.ok(!batch.dots.visible && peer.children[0].visible);
  }finally{batch.dispose();}
});

test('an untagged rider leaves and rejoins the moving upper deck without selecting a lower plate',()=>{
  const lower=plateCapture(),upper=plateCapture();
  lower.bounds.max.y=0;
  upper.bounds.min.y=34;upper.bounds.max.y=40;
  const active=new Map([['lower',lower],['upper',upper]]),camera=new T.PerspectiveCamera(50,1,1,2000);
  const rider=player(2,-990,0x123456),actors=new Map([['rider',rider]]),batch=createPlateOccupants(T);
  rider.userData.plateOccupant.plateId='community';rider.position.y=40;
  try{
    batch.update(actors,active,camera,100);
    assert.equal(rider.userData.plateOccupant.lastSnapshotId,'upper');
    assert.equal(batch.dots.visible,true);
    const drift=new T.Vector3(200,0,0),translate=new T.Matrix4().makeTranslation(-200,0,0);
    upper.bounds.translate(drift);upper.viewProjection.multiply(translate);
    upper.inverseViewProjection.copy(upper.viewProjection).invert();
    batch.update(actors,active,camera,100);
    assert.ok(rider.children[0].visible);
    rider.position.add(drift);batch.update(actors,active,camera,100);
    assert.equal(rider.children[0].visible,false);
    assert.ok(Math.abs(batch.dots.geometry.getAttribute('position').getX(0)-202)<=4);
  }finally{batch.dispose();}
});

test('point uploads compare represented float32 values and retain pending edits across a skipped paint',()=>{
  const batch=createPlateOccupants(T),camera=new T.PerspectiveCamera(50,1,1,30000),snapshots=new Map();
  const roster=new Map(Array.from({length:6},(_,i)=>[i,player(i+.1,-16000,0x2483ed+i)]));
  const update=(source=false)=>batch.update(roster,snapshots,camera,100,source);
  try{
    update();
    const {position,color,actorDiameter}=batch.dots.geometry.attributes;
    const attrs=[position,color,actorDiameter];
    const versions=()=>attrs.map(attr=>attr.version);
    const before=versions();
    for(const attr of attrs)attr.onUploadCallback();
    roster.get(3).position.x+=1e-10;
    update();
    assert.deepEqual(versions(),before);
    roster.get(4).position.x+=1;
    update();
    assert.deepEqual(position.updateRange,{offset:12,count:3});
    assert.deepEqual(versions(),[before[0]+1,before[1],before[2]]);
    // No draw between the high-slot edit and the lower edit. A shorter
    // active range must not erase the first change when the slot returns.
    const held=roster.get(4);
    roster.delete(4);roster.delete(5);update(true);
    roster.get(1).position.x-=1;
    roster.get(2).userData.plateOccupant.tint=0;
    update();
    assert.deepEqual(position.updateRange,{offset:3,count:12});
    assert.deepEqual(color.updateRange,{offset:6,count:3});
    assert.equal(actorDiameter.updateRange.count,-1);
    for(const attr of attrs)attr.updateRange.count=-1;
    const applied=versions();
    roster.set(4,held);update();
    assert.deepEqual(versions(),applied);
    assert.equal(position.getX(4),Math.fround(held.position.x));
    for(let i=5;i<12;i++)roster.set(i,player(i,-16000,0x113548));
    update();
    assert.notEqual(batch.dots.geometry.attributes.position,position);
    assert.equal(batch.dots.geometry.attributes.position.getX(11),11);
  }finally{batch.dispose();}
});

test('a focal length change only uploads diameters of dots larger than two pixels',()=>{
  const batch=createPlateOccupants(T),camera=new T.PerspectiveCamera(50,1,1,30000);
  const captures=new Map([['city',plateCapture()]]);
  const roster=new Map([[0,player(0,-16000,1)],[1,player(1,-1000,2)],[2,player(2,-16000,3)]]);
  try{
    batch.update(roster,captures,camera,100);
    const {position,color,actorDiameter}=batch.dots.geometry.attributes;
    for(const attr of [position,color,actorDiameter])attr.onUploadCallback();
    batch.update(roster,captures,camera,110);
    assert.equal(position.updateRange.count,-1);
    assert.equal(color.updateRange.count,-1);
    assert.deepEqual(actorDiameter.updateRange,{offset:1,count:1});
    assert.equal(actorDiameter.getX(1),Math.fround(32*110/1000));
  }finally{batch.dispose();}
});

test('point-backed groups can skip rendering without moving children, badges, riders or custom hooks',()=>{
  const batch=createPlateOccupants(T),stage=new T.Group(),scene=new T.Scene();
  const camera=new T.PerspectiveCamera(50,1,1,30000),snapshots=new Map();
  const bodies=Array.from({length:11},(_,i)=>player(i,-16000,0x2185ff));
  const [plain,named,rider,labelled,nested,renderHook,matrixHook,custom,near,ghost,outside]=bodies;
  const roster=new Map(bodies.slice(0,-1).map((body,i)=>[i,body]));
  const label=body=>{
    const sprite=new T.Sprite();
    sprite.userData.peerLabel=true;
    body.add(sprite);
    return sprite;
  };
  label(named).visible=false;
  rider.add(new T.Group());label(rider).visible=false;
  label(labelled);
  nested.children[0].add(new T.Group());
  renderHook.children[0].onBeforeRender=()=>{};
  matrixHook.updateMatrix=()=>{};
  custom.add(new T.Sprite());custom.children[1].visible=false;
  near.userData.plateOccupant.far=false;
  ghost.userData.plateOccupant.ghost=true;
  outside.children[0].visible=false;
  const before=new T.Group(),between=new T.Group(),after=new T.Group();
  scene.add(stage);
  stage.add(before,plain,between,...bodies.slice(1),batch.dots,after);
  const roots=stage.children,order=roots.slice(),parts=bodies.map(body=>body.children);
  try{
    batch.update(roster,snapshots,camera,100);
    const live=batch.drawRoots(stage);
    assert.deepEqual(live.map(o=>o.id),order.filter(o=>o!==plain && o!==named).map(o=>o.id));
    assert.equal(stage.children,roots);
    assert.deepEqual(stage.children.map(o=>o.id),order.map(o=>o.id));
    for(const [i,body] of bodies.entries()){
      assert.equal(body.parent,stage);assert.equal(body.children,parts[i]);
      for(const part of body.children)assert.equal(part.parent,body);
    }
    scene.onBeforeRender=()=>{};
    assert.equal(batch.drawRoots(stage),null);
    delete scene.onBeforeRender;
    batch.update(roster,snapshots,camera,100,true);
    assert.equal(batch.drawRoots(stage),null);
    assert.ok([...roster.values()].every(body=>body.children[0].visible));
  }finally{batch.dispose();}
});

test('point submissions follow roster departures, later arrivals and promotions in either order',()=>{
  const batch=createPlateOccupants(T),stage=new T.Group(),camera=new T.PerspectiveCamera(50,1,1,30000);
  const a=player(10,-16000,0),b=player(20,-16000,1),c=player(30,-16000,2);
  const roster=new Map(),snapshots=new Map();
  const live=()=>{
    batch.update(roster,snapshots,camera,100);
    return batch.drawRoots(stage)?.map(o=>o.id)??null;
  };
  try{
    stage.add(batch.dots);
    assert.equal(live(),null);
    roster.set(0,a);stage.add(a);
    assert.equal(live(),null);
    roster.set(1,b);stage.add(b);
    assert.deepEqual(live(),[batch.dots.id]);
    roster.delete(0);stage.remove(a);
    assert.equal(live(),null);
    roster.set(2,c);roster.set(0,a);stage.add(c,a);
    c.position.z=-120;
    assert.deepEqual(live(),[batch.dots.id,c.id]);
    stage.remove(b);stage.add(b);
    assert.deepEqual(live(),[batch.dots.id,c.id,a.id]);
    roster.clear();assert.equal(live(),null);
  }finally{batch.dispose();}
});

test('the far field never bakes a live body into its panorama as the body moves into scope',()=>{
  const stage=new T.Group(),scene=new T.Scene();scene.add(stage);
  const camera=new T.PerspectiveCamera(70,1,1,3000);camera.updateMatrixWorld(true);
  const renderer={capabilities:{maxTextureSize:1024},xr:{enabled:false},
    domElement:{clientWidth:48,clientHeight:48,addEventListener(){},removeEventListener(){}},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor(){},setRenderTarget(){},setClearColor(){},render(){}};
  const fields=createPlateFields(T,renderer,scene,stage,[]),actor={x:0,y:29,z:0,facing:1,lookX:0,lookZ:-1};
  const body=player(0,-1000,0xff0000);body.children[0].scale.set(36,36,1);
  stage.add(body);
  try{
    fields.indexStage();fields.setRadii(12,21.75);
    fields.update(actor,0,camera);
    assert.equal(body.userData.plateOccupant.far,true);assert.equal(body.children[0].layers.mask,1);
    const pose={...actor,z:-980};
    body.position.z=-982;fields.update(actor,1,camera,pose);
    assert.equal(body.userData.plateOccupant.far,false);
    assert.equal(body.position.z,-982);
  }finally{fields.dispose();}
});

test('the world roster passes authored cast and explicit actor colors through coordinate conversion',()=>{
  const frame={app:{room:'world'}},roster=[{id:'a',color:'#345678'},{id:'b',color:0},{id:'c',character:'dicey'}];
  const peers=sessionActorViews(frame,roster,()=>({x:0,y:0,z:0}));
  assert.deepEqual(peers.map(peerTint),[0x345678,0,0x82bde6]);
});
