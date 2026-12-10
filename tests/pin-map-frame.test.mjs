import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {unitsPerMetre} from '../plate/community-geometry.js';
import {LOCAL_PIN_OPACITY} from '../plate/pin-range.js';
import '../plate/observation-map.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const primary={x:0,y:16/unitsPerMetre,z:0};
const map={};
const farPin={type:'directional',position:{x:400,y:16,z:0},yaw:0,reach:90};

function surface(x,z){
  const mesh=new T.Mesh(new T.PlaneGeometry(6,6),new T.MeshBasicMaterial({side:T.DoubleSide}));
  mesh.position.set(x,16,z);
  return mesh;
}

test('bounded map queries prepare only the faint neighborhood and active pin, and invalidate stationary occlusion',()=>{
  const near=surface(0,12),target=surface(400,40),wall=surface(800,20),distant=surface(3000,3000);
  wall.scale.set(3,3,1);
  const prepare=createPinMapFrame(T),pins=[farPin],bounds=new T.Box3();
  const read=box=>[near,target,wall,distant].filter(mesh=>{
    mesh.updateMatrixWorld();
    return bounds.setFromObject(mesh).intersectsBox(box);
  }).map(model=>({model}));
  const faint=prepare(map,primary,[],read);
  assert.ok(faint.geometry.length);
  assert.ok(faint.geometry.every(f=>f.mesh===near && f.opacityScale===LOCAL_PIN_OPACITY));
  const admitted=prepare(map,primary,pins,read);
  assert.ok(admitted.geometry.some(f=>f.mesh===target && f.layer==='pin'));
  assert.ok(admitted.geometry.every(f=>f.mesh!==distant));
  const reused=prepare(map,primary,pins,read);
  assert.equal(reused.geometry,admitted.geometry);
  assert.equal(reused.prepared,0);
  wall.position.x=400;
  const blocked=prepare(map,primary,pins,read);
  assert.notEqual(blocked.revision,reused.revision);
  assert.ok(blocked.geometry.some(f=>f.mesh===wall));
  assert.ok(!blocked.geometry.some(f=>f.mesh===target));
  wall.material.transparent=true;wall.material.opacity=.25;
  const glass=prepare(map,primary,pins,read);
  assert.ok(glass.geometry.some(f=>f.mesh===target));
  const overlap=prepare(map,primary,[farPin,{...farPin}],read);
  assert.equal(overlap.geometry.length,glass.geometry.length);
});

test('the map projects selected geometry, preserves faint opacity, and clears an edited stationary view immediately',()=>{
  const strokes=[],ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){strokes.push(this.globalAlpha);}};
  const canvas={getContext:()=>ctx,hidden:true};
  const snapshot={primary,cameraBasis:{eye:{x:0,y:16,z:-36},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},
    forward:{x:0,y:0,z:1},projection:{x:1,y:1,offsetX:0,offsetY:0}}};
  const line={points:[{x:0,y:16,z:24},{x:4,y:16,z:24}],color:'#abcdef',material:{opacity:1}};
  const draw=(revision,opacity,time,angle=0)=>ObservationMap.draw(canvas,snapshot,{compact:true,viewport:{width:144,height:72},
    readSolids(){throw Error('unexpected all-map enumeration');},time,angle,
    selection:{revision,geometry:opacity?[{...line,opacityScale:opacity}]:[]}});
  assert.equal(draw(1,LOCAL_PIN_OPACITY,0).drawn,1);
  assert.equal(strokes.at(-1),.78*LOCAL_PIN_OPACITY);
  assert.equal(draw(2,1,1).drawn,1);
  assert.equal(strokes.at(-1),.78);
  assert.equal(draw(2,1,2).drawn,0);
  assert.equal(draw(3,0,3).drawn,0);
  assert.equal(strokes.length,2);
  assert.equal(draw(4,1,4,.1).drawn,1);
  assert.equal(snapshot.cameraBasis.eye.x,0);
});

test('the local marker stays faint and distant portraits are clipped by source, walls, and moving peer pose',()=>{
  const basis={eye:{x:0,y:16,z:-45},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},
    forward:{x:0,y:0,z:1},projection:{x:1,y:1,offsetX:0,offsetY:0}};
  const image={},remote=new T.Sprite(new T.SpriteMaterial({map:new T.Texture(image)}));
  remote.position.set(400,16,40);remote.scale.set(12,12,1);
  const wall=surface(400,20);wall.scale.set(5,5,1);
  const peer={surveyId:'peer:2',round:true,x:400/unitsPerMetre,y:16/unitsPerMetre,z:36/unitsPerMetre,
    w:6/unitsPerMetre,h:6/unitsPerMetre,ghost:true,portrait:{detail:image}};
  const prepare=createPinMapFrame(T),pins=[farPin];
  const read=box=>[{model:wall},{model:remote},peer].filter(s=>{
    const c=s.model?.position??new T.Vector3(s.x,s.y,s.z).multiplyScalar(unitsPerMetre);
    return box.distanceToPoint(c)<30;
  });
  const sample=(pins,compact=false)=>prepare(map,primary,pins,read,{basis,compact,actorColor:0xc0ffee});
  const noPins=sample([]);
  assert.ok(noPins.geometry.length);
  assert.ok(noPins.geometry.every(f=>f.mesh.portrait?.character && f.layer==='local'));
  const blocked=sample(pins);
  assert.ok(!blocked.geometry.some(f=>f.mesh.portrait && !f.mesh.portrait.character));
  wall.position.x-=16; // wall hides only the left edge as seen from the pin eye
  const partial=sample(pins);
  const spriteFragments=partial.geometry.filter(f=>f.mesh.portrait?.image===image && f.material.opacity===1);
  assert.ok(spriteFragments.length);
  assert.ok(Math.min(...spriteFragments.flatMap(f=>f.points.map(p=>p.x)))>394);
  assert.equal(sample(pins).revision,partial.revision);
  const visible=partial.geometry.filter(f=>f.mesh.portrait?.image===image);
  assert.ok(visible.some(f=>f.material.opacity===.45));
  assert.ok(visible.every(f=>f.layer==='pin'));
  const both=sample([farPin,farPin]);
  assert.equal(both.geometry.length,partial.geometry.length);
  remote.position.x+=160;peer.x+=160/unitsPerMetre;
  const moved=sample(pins);
  assert.notEqual(moved.revision,both.revision);
  assert.ok(!moved.geometry.some(f=>f.mesh.portrait?.image));
  const paint=[],ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},save(){},restore(){},clip(){},
    ellipse(){paint.push(['ellipse',this.globalAlpha]);},fill(){},drawImage(img){paint.push([img,this.globalAlpha]);}};
  const canvas={hidden:false,getContext:()=>ctx},viewport={width:128,height:128};
  ObservationMap.draw(canvas,{primary,cameraBasis:basis},{viewport,selection:noPins,compact:true,actorColor:0xc0ffee});
  assert.deepEqual(paint,[['ellipse',.48*LOCAL_PIN_OPACITY]]);
  paint.length=0;
  ObservationMap.draw(canvas,{primary,cameraBasis:{...basis,eye:{x:400,y:16,z:-45}}},{viewport,selection:partial});
  assert.deepEqual(paint,[[image,.72],[image,.72*.45]]);
});
