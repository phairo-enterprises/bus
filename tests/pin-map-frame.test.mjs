import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPinMapFrame} from '../plate/pin-map-frame.js';
import {createRenderBorders} from '../plate/render-borders.js';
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

test('Demo reach changes the live point sample without replacing a directed pin or its sight test',()=>{
  const prepare=createPinMapFrame(T);
  const basis={eye:{x:0,y:16,z:-45},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},forward:{x:0,y:0,z:1},
    projection:{x:1,y:1,offsetX:0,offsetY:0}};
  const here=surface(0,70),edge=surface(40,330),beyond=surface(-60,415),directed=surface(400,40);
  const read=box=>[here,edge,beyond,directed].filter(m=>{
    m.updateMatrixWorld();
    return new T.Box3().setFromObject(m).intersectsBox(box);
  }).map(model=>({model}));
  const pins=[],view=pointScale=>prepare(map,primary,pins,read,{basis,actorColor:0xffffff,pointScale,compact:true});
  const visible=(image,model)=>image.geometry.some(f=>f.mesh===model);
  const regular=view(),near=view(3),far=view(5);
  assert.deepEqual([near.localReach,regular.localReach,far.localReach],[288,384,480]);
  assert.equal(visible(near,here),true);
  assert.equal(visible(near,edge),false);
  assert.equal(visible(regular,edge),true);
  assert.equal(visible(regular,beyond),false);
  assert.equal(visible(far,beyond),true);
  assert.equal(view(99).localReach,480);
  assert.equal(view(0).localReach,288);
  const locked=[Object.freeze({...farPin})];
  const place=pointScale=>prepare(map,primary,locked,read,{basis,actorColor:0xffffff,pointScale,compact:true});
  const before=place(3),after=place(5);
  assert.equal(after.localReach,undefined);
  assert.equal(before.geometry,after.geometry);
  assert.ok(after.geometry.some(f=>f.layer==='pin'&&f.mesh===directed));
  assert.equal(locked[0].reach,90);
});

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
  const distantPeer=new T.Group();distantPeer.userData.plateOccupant={};distantPeer.add(remote);
  remote.visible=false; // main view substitutes a dot at this distance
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
  const previous=sample(pins);
  remote.position.x+=160;peer.x+=160/unitsPerMetre;
  const moved=sample(pins);
  assert.notEqual(moved.revision,previous.revision);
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

test('a moving portrait under a fixed pin reuses its static surfaces and opaque depth',()=>{
  const basis={right:{x:1,y:0,z:0},up:{x:0,y:1,z:0}},display={basis,compact:true};
  const wall=surface(400,20),stones=Array.from({length:18},(_,i)=>surface(360+i*3,45));
  const peer=new T.Sprite(new T.SpriteMaterial());peer.scale.set(4,4,1);
  peer.position.set(391,16,39);
  const solids=[wall,...stones,peer],pins=[farPin],prepare=createPinMapFrame(T);
  const read=box=>solids.filter(root=>box.distanceToPoint(root.position)<6).map(model=>({model}));
  const sample=()=>prepare(map,primary,pins,read,display);
  const first=sample();
  assert.ok(first.geometry.some(f=>f.mesh.portrait && !f.mesh.portrait.character));
  peer.position.x=400;
  const blocked=sample();
  assert.ok(!blocked.geometry.some(f=>f.mesh.portrait && !f.mesh.portrait.character));
  assert.ok(blocked.prepared<=2,`Moving one portrait prepared ${blocked.prepared} source primitives`);
  assert.ok(first.prepared>blocked.prepared+15);
  wall.position.x+=12;
  const open=sample();
  assert.ok(open.geometry.some(f=>f.mesh.portrait && !f.mesh.portrait.character));
  assert.ok(open.prepared>blocked.prepared+15);
});

test('partially illuminated player artwork covers one complete avatar across the two opacity layers',()=>{
  const display={basis:{right:{x:1,y:0,z:0},up:{x:0,y:1,z:0}},compact:true};
  const pin={type:'directional',position:{x:70,y:16,z:-32},yaw:0,reach:96};
  const result=createPinMapFrame(T)(map,primary,[pin,pin],()=>[],display);
  const area={local:0,pin:0};
  for(const f of result.geometry){
    const [a,b,c]=f.points;
    area[f.layer]+=Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))/2;
  }
  assert.ok(area.pin>0 && area.local>0);
  assert.ok(Math.abs(area.pin+area.local-32*32)<1e-6);
});

test('outside cabinets and the space between separated pins never expand model topology',()=>{
  const cabinet=new T.Group(),denied=new T.Box3(new T.Vector3(190,0,-5),new T.Vector3(200,24,5));
  cabinet.userData.prepareHologram=()=>assert.fail('outside cabinet expanded');
  const neighbor=surface(400,24);
  neighbor.updateMatrixWorld();
  const granted=new T.Box3().setFromObject(neighbor),prepare=createPinMapFrame(T),queries=[];
  const read=box=>{queries.push(box.clone());return [{cabinetRoot:cabinet,bounds:denied},{model:neighbor,bounds:granted}];};
  const result=prepare(map,primary,[farPin],read);
  assert.ok(result.geometry.some(f=>f.mesh===neighbor));
  assert.equal(result.candidates,1);
  assert.ok(queries.every(box=>!box.intersectsBox(denied)));
});

test('normal pin faces consume display coverage, faint and transparent faces keep background detail',()=>{
  const ctx={clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
  const snapshot={primary,cameraBasis:{eye:{x:0,y:16,z:0},right:{x:1,y:0,z:0},up:{x:0,y:1,z:0},
    forward:{x:0,y:0,z:1},projection:{x:1,y:1,offsetX:0,offsetY:0}}};
  function drawLayers(opacityScale,transparent=false){
    const geometry=Array.from({length:8},(_,i)=>({mesh:{},opacityScale,material:{opacity:1,transparent},color:'#abcd12',
      points:[{x:-70,y:-48,z:40+i},{x:70,y:-48,z:40+i},{x:70,y:80,z:40+i},{x:-70,y:80,z:40+i}]}));
    geometry.push({mesh:{},opacityScale:1,material:{opacity:1},color:'#ffffff',
      points:[{x:-1,y:15,z:80},{x:1,y:15,z:80},{x:1,y:17,z:80},{x:-1,y:17,z:80}]});
    return ObservationMap.draw({getContext:()=>ctx},snapshot,{viewport:{width:160,height:160},selection:{geometry}});
  }
  assert.ok(drawLayers(1).skippedFaces>0);
  assert.equal(drawLayers(.05).skippedFaces,0);
  assert.equal(drawLayers(1,true).skippedFaces,0);
});

test('a deformed dynamic buffer refreshes a formerly outside border before pin extraction',()=>{
  const stage=new T.Group(),mesh=surface(400,32);
  const positions=mesh.geometry.getAttribute('position');
  positions.setUsage(T.DynamicDrawUsage);
  for(let i=0;i<positions.count;i++)positions.setX(i,positions.getX(i)+240);
  mesh.geometry.computeBoundingBox();
  const group=new T.Group();group.add(mesh);stage.add(group);
  const borders=createRenderBorders(T),lookup=new WeakMap([[group,{model:group}]]);
  borders.index(stage,new Set([group]));borders.refresh();
  const prepare=createPinMapFrame(T),read=(box,metrics)=>borders.inBox(box,lookup,false,metrics);
  assert.equal(prepare(map,primary,[farPin],read).candidates,0);
  for(let i=0;i<positions.count;i++)positions.setX(i,positions.getX(i)-240);
  positions.needsUpdate=true;borders.refresh();
  const joined=prepare(map,primary,[farPin],read);
  assert.equal(joined.candidates,1);
  assert.ok(joined.geometry.some(f=>f.mesh===mesh));
  assert.ok(joined.boundsTested>0);
  for(let i=0;i<positions.count;i++)positions.setX(i,positions.getX(i)+240);
  positions.needsUpdate=true;borders.refresh();
  assert.equal(prepare(map,primary,[farPin],read).candidates,0);
});

test('a sprite nested inside an indexed cabinet uses the same clipped source path once',()=>{
  const group=new T.Group(),image={};
  const sprite=new T.Sprite(new T.SpriteMaterial({map:new T.Texture(image)}));
  sprite.position.set(400,16,34);sprite.scale.set(10,10,1);group.add(sprite);
  const stage=new T.Group();stage.add(group);
  const borders=createRenderBorders(T),record={cabinetRoot:group},lookup=new WeakMap([[group,record]]);
  borders.index(stage,new Set());borders.refresh();
  const read=(box,stats)=>borders.inBox(box,lookup,false,stats);
  const basis={right:{x:1,y:0,z:0},up:{x:0,y:1,z:0}},prepare=createPinMapFrame(T);
  const active=prepare(map,primary,[farPin],read,{basis});
  assert.ok(active.geometry.some(f=>f.mesh.portrait?.image===image));
  sprite.position.x+=240;borders.refresh();
  const shifted=prepare(map,primary,[farPin],read,{basis});
  assert.ok(!shifted.geometry.some(f=>f.mesh.portrait?.image===image));
});
