import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {BLIND_SPOT_DROP,createVisionVolume,visionWallRadius} from '../plate/vision-volume.js';
import {setAvatarClip} from '../plate/plate-camera.js';
import {createVoidSky} from '../plate/world-stars.js';
import {createAvatarClipPass} from '../plate/plate-render.js';
import {screenPoint,visiblePrimitive} from '../plate/canvas-panorama.js';
import {createRenderBorders} from '../plate/render-borders.js';
import {projectHollowSoulFloor} from '../plate/hollow-soul-floor.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const actor={x:0,y:0,z:0,lookX:0,lookZ:1};
test('a cached r128 world program recovers the live floor lengths after an optical or unclipped draw',()=>{
  for(const pass of ['optical','unclipped']){
    const scene=new T.Scene(),mesh=new T.Mesh(),camera=new T.PerspectiveCamera();
    scene.add(mesh);
    const record={},properties=new WeakMap([[mesh.material,record]]);
    const renderer={capabilities:{isWebGL2:true,maxFragmentUniforms:256},properties,clippingPlanes:[],localClippingEnabled:false};
    const planes=n=>Array.from({length:n},()=>new T.Plane());
    const volume={planes:planes(37),floorShadows:[planes(5),planes(6),planes(6)]};
    const draw=createAvatarClipPass(T,renderer,scene,volume);
    const tint={value:0xff9933};
    const compile=()=>{
      const shader={uniforms:{tint},fragmentShader:'#include <clipping_planes_fragment>'};
      mesh.material.onBeforeCompile(shader,renderer);
      // r128 keeps the last compiled uniform dictionary per material.
      record.uniforms=shader.uniforms;
    };
    draw(camera,compile);
    const first=record.uniforms;
    assert.deepEqual(first.avatarFloorLengths.value.toArray(),[5,6,6,0]);
    if(pass==='optical')draw(camera,compile,planes(1));
    else compile();
    assert.notEqual(record.uniforms,first);
    volume.floorShadows=[planes(6)];
    // A program-cache hit skips compilation, even after a material update.
    draw(camera,()=>{
      assert.equal(record.uniforms.avatarWorldCount,first.avatarWorldCount,pass);
      assert.equal(record.uniforms.avatarFloorLengths,first.avatarFloorLengths,pass);
      assert.deepEqual(record.uniforms.avatarFloorLengths.value.toArray(),[6,0,0,0]);
      assert.equal(record.uniforms.tint,tint);
    });
    assert.equal(mesh.material.clippingPlanes,null);
    assert.equal(renderer.localClippingEnabled,false);
    mesh.material.dispose();mesh.geometry.dispose();
  }
});

test('downward clearance reaches the foot inside the player and ends at the player’s sides',()=>{
  const volume=createVisionVolume(T);
  for(const pitch of [0,-Math.PI/6,-Math.PI/2,Math.PI/3]){
    const body={...actor,x:70,y:430,z:113};
    volume.update(body,{width:300},null,pitch);
    volume.setWorldNear(-body.y,true);
    const rear=volume.planes[0],footPlane=volume.environment.near;
    const foot=new T.Vector3(body.x,-body.y,body.z),crown=foot.clone().add(new T.Vector3(0,32,0));
    assert.ok(Math.abs(rear.distanceToPoint(volume.origin))<1e-8);
    assert.equal(volume.environment.containsField(foot),pitch<=0);
    if(pitch<0){
      assert.ok(Math.abs(footPlane.distanceToPoint(foot))<1e-7);
      assert.ok(Math.abs(footPlane.distanceToPoint(crown)-32*Math.sin(pitch))<1e-7);
      const above=foot.clone().addScaledVector(footPlane.normal,-.2);
      assert.equal(volume.containsField(above),true);
      assert.equal(volume.environment.containsField(above),false);
      const side=above.clone();side.x+=16.01;
      assert.equal(volume.environment.containsField(side),true);
      assert.equal(volume.environment.floorShadows.at(-1).every(p=>p.distanceToPoint(side)>0),false);
    }else assert.equal(footPlane,null);
    assert.equal(volume.gpuPlanes([],[],new T.PerspectiveCamera(),null,volume.environment.planes)[0],rear);
    volume.setWorldNear(-body.y,false);
    assert.equal(volume.environment.near,null);
    assert.deepEqual(volume.environment.floorShadows,volume.floorShadows);
  }
});

test('wide oblique lenses keep both diagonals of the rectangular rear deck in depth range',()=>{
  const camera=new T.PerspectiveCamera(48,1.7,1,100),volume=createVisionVolume(T);
  volume.update(actor,{});
  for(const side of [-1,1])for(const distance of [4e4,3e8]){
    camera.position.set(distance,80,side*distance);
    camera.lookAt(volume.origin);
    setAvatarClip(camera,volume.origin.x,volume.origin.y,volume.origin.z,visionWallRadius({}),volume.rearDeck);
    for(const vertex of [...volume.vertices,...volume.rearDeck]){
      const depth=-vertex.clone().applyMatrix4(camera.matrixWorldInverse).z;
      assert.ok(depth>=camera.near && depth<=camera.far);
    }
  }
});
const slab={minX:-100,maxX:100,minZ:-100,maxZ:100,floor:0,thickness:12};
const map={space:{plates:[slab]}};

test('stars transmit through courtyard checks while adjacent rock and the foreground floor still occlude',()=>{
  const volume=createVisionVolume(T),court={...slab,id:'backup-strats',maxZ:10};
  const ridge={...slab,id:'ridge',region:'north-ridge',minZ:10,maxZ:200};
  const ground={id:'backup-strats',space:{plates:[court,ridge]}};
  volume.update(actor,ground,court);
  const down=new T.Vector3(0,-1,.25).normalize(),across=new T.Vector3(0,-1,3).normalize();
  assert.equal(volume.floorShadows.length,2);
  assert.equal(volume.starShadows.length,1);
  const star=volume.skyPoint(down);
  assert.ok(star);
  assert.equal(volume.contains(star),false);
  assert.equal(volume.skyPoint(across),null);
  assert.equal(volume.skyPoint(new T.Vector3(0,-1,-1)),null);

  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  const points=createVoidSky(T,r=>r,volume).points,mesh=new T.Mesh();
  scene.add(points,mesh);
  for(const isWebGL2 of [false,true]){
    const renderer={capabilities:{isWebGL2,maxFragmentUniforms:256},clippingPlanes:[],localClippingEnabled:false};
    createAvatarClipPass(T,renderer,scene,volume)(camera,()=>{
      const world=mesh.material.clippingPlanes,stars=points.material.clippingPlanes;
      const next=isWebGL2?8:volume.floorShadowPlanes.length;
      assert.ok(world[0].normal.lengthSq()>0);
      assert.equal(stars[0].normal.lengthSq(),0);
      assert.equal(stars[next],world[next]);
    });
  }
  ground.space.paving=[0x404040];
  volume.update(actor,ground,court);
  assert.equal(volume.skyPoint(down),null);
});

test('the solid rear deck stays below and behind the avatar in flight, pitch and roll',()=>{
  const volume=createVisionVolume(T),camera=new T.Vector3(),target=new T.Vector3();
  for(const [height,heading,pitch,roll] of [[0,0,0,0],[-92,1.3,.8,1.15],[-140,-2.2,2.5,Math.PI]]){
    const body={...actor,y:height,lookX:Math.sin(heading),lookZ:Math.cos(heading),lookPitch:pitch,lookRoll:roll};
    volume.update(body,{});
    const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(-pitch,heading,roll,'YXZ')).setPosition(volume.origin);
    for(const [i,corner] of volume.rearDeck.entries()){
      const local=corner.clone().applyMatrix4(pose.clone().invert());
      assert.ok(Math.abs(local.y+BLIND_SPOT_DROP)<1e-7);
      assert.ok(i<2?Math.abs(local.z)<1e-7:local.z<-9999);
    }
    const lowerPole=new T.Vector3(0,-16,0).applyMatrix4(pose);
    assert.ok(volume.aboveDeck(lowerPole),'the physical sphere must clear the rear surface');
    camera.set(0,45,-200).applyMatrix4(pose);
    assert.ok(volume.aboveDeck(camera));
    target.set(0,-120,120).applyMatrix4(pose);
    assert.equal(volume.visibleFrom(camera,target),false);
    target.set(0,24,120).applyMatrix4(pose);
    assert.equal(volume.visibleFrom(camera,target),true);
    camera.set(0,-45,-200).applyMatrix4(pose);
    assert.equal(volume.aboveDeck(camera),false);
    assert.equal(volume.visibleFrom(camera,target),true);
  }
});

test('the avatar owns the forward field and its opaque floor shadow as the inspection camera passes underneath',()=>{
  const volume=createVisionVolume(T),eye=new T.Vector3(0,50,-100);
  const deep=new T.Vector3(0,-150,10),front=new T.Vector3(0,20,90);
  volume.update(actor,map);
  assert.equal(volume.containsField(deep),true);
  assert.equal(volume.contains(deep),false);
  assert.equal(volume.visibleFrom(eye,deep),false);
  assert.equal(volume.visibleFrom(new T.Vector3(0,50,1),deep),false);
  assert.equal(volume.visibleFrom(eye,front),true);
  const overEdge=new T.Vector3(0,-20,400);
  for(const camera of [eye,new T.Vector3(0,50,1),new T.Vector3(80,-100,90)]){
    assert.equal(volume.visibleFrom(camera,overEdge),true);
    assert.equal(volume.visibleFrom(camera,deep),false);
  }
  assert.equal(volume.skyPoint({x:0,y:-1,z:.1}),null);
  assert.ok(volume.skyPoint({x:0,y:-1,z:.1},false));
  assert.ok(volume.skyPoint({x:0,y:-.01,z:1}));
  assert.equal(volume.contains(new T.Vector3(0,16,-1)),false);
  assert.equal(volume.contains(new T.Vector3(0,16,visionWallRadius(map)+1)),false);
  assert.ok(volume.cutPoints.length>=3);
  for(const v of volume.cutPoints)assert.ok(v.y<=-12+1e-8);
  volume.update({...actor,lookZ:-1},map);
  assert.equal(volume.contains(front),false);
  assert.equal(volume.contains(new T.Vector3(0,16,-1)),true);
  volume.update(actor,{});
  assert.equal(volume.cutPoints.length,0);
});

test('an angled plate uses its actual polygon, grade and underside, then releases sight in a gap or on glass',()=>{
  const volume=createVisionVolume(T);
  const plate={minX:-8,maxX:8,minZ:-8,maxZ:8,floor:-8,gradeX:16,thickness:4,
    corners:[[-8,-2],[-2,8],[8,2],[2,-8]]};
  const ground={space:{plates:[plate]}};
  volume.update(actor,ground);
  const shadow=volume.floorShadowPlanes;
  assert.equal(shadow.length,5);
  for(const [x,z] of plate.corners.filter(p=>p[1]>=0)){
    assert.equal(volume.contains(new T.Vector3(x,-x,z)),true);
    assert.equal(volume.contains(new T.Vector3(x,-x-4,z)),true);
    assert.equal(volume.contains(new T.Vector3(x,-x-5,z)),false);
  }
  assert.equal(volume.contains(new T.Vector3(6,-28,30)),true);
  assert.equal(volume.contains(new T.Vector3(0,-32,1)),false);
  volume.update({...actor,x:15},ground);
  assert.equal(shadow.length,0);
  assert.equal(volume.contains(new T.Vector3(0,-32,1)),true);
  volume.update(actor,ground);
  assert.equal(shadow.length,5);
  volume.update(actor,{space:{plates:[{...plate,region:'spiral-boards'}]}});
  assert.equal(shadow.length,5);
  assert.equal(volume.contains(new T.Vector3(0,-32,1)),false);
  for(const region of ['mountain-rim','undercourt-basin','basin-skin']){
    volume.update(actor,{space:{plates:[{...plate,region}]}});
    assert.equal(shadow.length,0);
    assert.equal(volume.cutPoints.length,0);
    assert.equal(volume.contains(new T.Vector3(0,-32,1)),true);
  }
});

test('room floors end at their rendered ledge, including the projected Hollow Soul entrance',()=>{
  const volume=createVisionVolume(T);
  function checkRoom(room,minX,maxX,minZ,maxZ,thickness){
    const map={room},x=(minX+maxX)/2,z=(minZ+maxZ)/2;
    const body={...actor,x,z,y:room.floor};
    volume.update(body,map,null);
    assert.equal(volume.floorShadowPlanes.length,5);
    assert.equal(volume.contains(new T.Vector3(x,-body.y-thickness,z+2)),true);
    assert.equal(volume.contains(new T.Vector3(x,-body.y-thickness-2,z+2)),false);
    const overEdge=new T.Vector3(x,-body.y-thickness-2,z+5*(maxZ-minZ));
    assert.equal(volume.contains(overEdge),true);
    // The simulation can place an inspector outside the visible mesh while
    // still inside its logical room. The empty space has no opaque floor.
    volume.update({...body,x:minX-1},map,null);
    assert.equal(volume.floorShadowPlanes.length,0);
    assert.equal(volume.cutPoints.length,0);
    assert.equal(volume.contains(new T.Vector3(x,-body.y-100,z+2)),true);
    volume.update({...body,y:room.floor+thickness+1},map,null);
    assert.equal(volume.floorShadowPlanes.length,0);
  }
  checkRoom({width:100,depth:80,floor:20},0,100,0,80,12);
  const floorMesh=projectHollowSoulFloor('starter:K0',{minX:200,maxY:150},2,20);
  checkRoom({width:400,depth:400,floor:20,floorMesh},44,84,28,68,.5);
});

test('the shadow follows a moving support whose height stays the same beneath the avatar',()=>{
  const volume=createVisionVolume(T),floor={...slab},ground={space:{plates:[floor]}};
  const point=new T.Vector3(0,-24,200);
  volume.update(actor,ground);
  assert.equal(volume.contains(point),false);
  floor.maxZ=40;
  volume.update(actor,ground);
  assert.equal(volume.contains(point),true);
});

test('Canvas clips crossing segments at the same avatar plane and interpolates their texture coordinates',()=>{
  const volume=createVisionVolume(T);volume.update(actor,map);
  function point(x,z,u){
    const world=new T.Vector3(x,16,z),p=screenPoint(x+50,40,1);
    return Object.assign(p,{volume,core:volume.insideCore(world),inside:volume.contains(world),wx:x,wy:16,wz:z,u,v:0});
  }
  const emitted=[];
  visiblePrimitive(point(-8,-2,0),point(8,2,1),null,100,100,(a,b)=>emitted.push([a,b]));
  assert.equal(emitted.length,1);
  assert.equal(emitted[0][0].x,50);
  assert.equal(emitted[0][0].u,.5);
  assert.equal(emitted[0][1].x,58);
  visiblePrimitive(point(-8,-2,0),point(8,-3,1),null,100,100,()=>assert.fail('rear segment leaked'));
});

test('GPU batches keep exactly the clipping constraints that can affect submitted geometry',()=>{
  const volume=createVisionVolume(T),camera=new T.PerspectiveCamera();
  volume.update(actor,map);
  const material=new T.MeshBasicMaterial(),geometry=new T.BoxGeometry(200,300,500);
  const cube=new T.Mesh(geometry,material);
  cube.position.set(20,50,-20);cube.updateMatrixWorld();
  const batch=[{object:cube,material}];
  assert.deepEqual(volume.gpuPlanes(batch,[],camera),[volume.planes[0]]);
  // The moving, rotated box now intersects the convex outer wall as well.
  cube.position.set(6300,1400,6100);cube.scale.set(8,3,7);
  cube.rotation.set(.2,.5,.1);cube.updateMatrixWorld();
  const active=volume.gpuPlanes([],batch,camera);
  assert.ok(active.length>1);
  const pos=geometry.attributes.position,v=new T.Vector3();
  let inside=false,outside=false;
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(cube.matrixWorld);
    const keep=volume.planes.every(p=>p.distanceToPoint(v)>=0);
    assert.equal(active.every(p=>p.distanceToPoint(v)>=0),keep);
    inside||=keep;outside||=!keep;
  }
  assert.ok(inside && outside);
  // Non-attenuated sprite size grows with camera depth, including in free cam.
  const sprite=new T.Sprite(new T.SpriteMaterial({sizeAttenuation:false}));
  sprite.position.set(300,0,300);sprite.scale.set(.5,.5,1);sprite.updateMatrixWorld();
  camera.position.set(0,0,-50000);
  assert.ok(volume.gpuPlanes([{object:sprite,material:sprite.material}],[],camera).length>1);
});

test('wall-projected stars stay within every facet without widening clipping for terrain',()=>{
  const volume=createVisionVolume(T),sky=createVoidSky(T,v=>v,volume),camera=new T.PerspectiveCamera();
  const {points}=sky,batch=[{object:points,material:points.material}],v=new T.Vector3();
  for(const yaw of [0,1.2,3.1]){
    const body={...actor,x:873,y:210,z:-600,lookX:Math.sin(yaw),lookZ:Math.cos(yaw)};
    volume.update(body,map);sky.update(body,11);
    const {position}=points.geometry.attributes,count=points.geometry.drawRange.count;
    assert.ok(count>0);
    for(let i=0;i<count;i++){
      v.fromBufferAttribute(position,points.geometry.index.getX(i));
      assert.ok(volume.planes.every(p=>p.distanceToPoint(v)>=-1e-3));
    }
    assert.equal(volume.gpuPlanes(batch,[],camera,points).length,1);
    assert.ok(volume.gpuPlanes(batch,[],camera).length>1,'sky bounding box has empty exterior corners');
  }
});

test('bounded minimap queries preserve nested mesh records and track moving bodies',()=>{
  const borders=createRenderBorders(T),stage=new T.Group();
  const geometry=new T.BoxGeometry(2,2,2),material=new T.MeshBasicMaterial();
  const parent=new T.Mesh(geometry,material),child=new T.Mesh(geometry,material);
  const moving=new T.Mesh(geometry,material),distant=new T.Mesh(geometry,material);
  parent.add(child);stage.add(parent,moving,distant);distant.position.x=500;
  borders.index(stage,new Set([parent,distant]));
  const records=new Map([[parent,'parent'],[child,'child'],[moving,'moving'],[distant,'distant']]);
  const box=new T.Box3(new T.Vector3(-3,-3,-3),new T.Vector3(3,3,3));
  assert.deepEqual(borders.inBox(box,records).sort(),['moving','parent']);
  assert.deepEqual(borders.inBox(box,records,true).sort(),['child','moving','parent']);
  moving.position.x=60;borders.refresh();
  assert.deepEqual(borders.inBox(box,records,true).sort(),['child','parent']);
});

test('the world draw skips fully rear and underfloor meshes and restores them for the map after a render failure',()=>{
  const volume=createVisionVolume(T),borders=createRenderBorders(T),stage=new T.Group();
  const camera=new T.PerspectiveCamera(65,1,.1,2000);
  camera.position.set(0,40,500);camera.lookAt(0,-30,0);camera.updateMatrixWorld();
  const cube=new T.BoxGeometry(10,10,10),paint=new T.MeshBasicMaterial();
  function box(y,z){
    const mesh=new T.Mesh(cube,paint);
    mesh.position.set(0,y,z);stage.add(mesh);
    return mesh;
  }
  const rear=box(20,-60),deep=box(-150,25),front=box(20,60);
  const crossingRear=box(20,0),crossingFloor=box(-12,25);
  borders.index(stage,new Set([front,rear,crossingFloor]));
  borders.view(camera,480,480);
  for(const mesh of stage.children)assert.equal(borders.admits(mesh),true);
  volume.update(actor,map);
  borders.view(camera,480,480,true,volume);
  const interruption=new Error('interrupted render');
  assert.throws(()=>borders.draw(()=>{
    assert.equal(rear.visible,false);
    assert.equal(deep.visible,false);
    for(const mesh of [front,crossingRear,crossingFloor])assert.equal(mesh.visible,true);
    throw interruption;
  }),error=>error===interruption);
  for(const mesh of stage.children)assert.equal(mesh.visible,true);
  volume.update({...actor,lookZ:-1},map);
  borders.view(camera,480,480,true,volume);
  borders.draw(()=>{
    assert.equal(rear.visible,true);
    assert.equal(front.visible,false);
    assert.equal(crossingRear.visible,true);
  });
  for(const mesh of stage.children)assert.equal(mesh.visible,true);
});

test('fixed WebGL2 clip slots track each active prefix and leave compact clipping available',()=>{
  const scene=new T.Scene(),mesh=new T.Mesh(),camera=new T.PerspectiveCamera();
  scene.add(mesh);
  const renderer={capabilities:{isWebGL2:true,maxFragmentUniforms:256},
    properties:new WeakMap(),clippingPlanes:[],localClippingEnabled:false};
  const planes=n=>Array.from({length:n},(_,i)=>new T.Plane(new T.Vector3(1,0,0),i+1));
  const volume={planes:planes(37),floorShadows:[planes(8),planes(4),[],planes(6)]};
  const draw=createAvatarClipPass(T,renderer,scene,volume);
  const source=()=>{
    const shader={uniforms:{},fragmentShader:'#include <clipping_planes_fragment>'};
    mesh.material.onBeforeCompile(shader,renderer);
    return shader;
  };
  draw(camera,()=>{
    const {uniforms,fragmentShader}=source();
    assert.match(fragmentShader,/i<avatarWorldCount/);
    assert.match(fragmentShader,/avatarFloorLengths\[group\]/);
    assert.deepEqual(uniforms.avatarFloorLengths.value.toArray(),[8,4,0,6]);
    const floor=mesh.material.clippingPlanes;
    assert.equal(floor.length,32);
    for(const [index,group] of volume.floorShadows.entries()){
      for(const [side,p] of group.entries())assert.ok(floor[index*8+side].equals(p.clone().negate()));
    }
    for(const n of [37,1,4,8,16,37,38,1]){
      const active=planes(n),slots=draw.selectPlanes(active);
      assert.equal(slots.length,37);
      assert.equal(uniforms.avatarWorldCount.value,Math.min(n,37));
      for(let i=0;i<slots.length;i++)assert.equal(slots[i],active[i]??active[0]);
    }
  });
  volume.floorShadows=[planes(9),planes(3)];
  draw(camera,()=>{
    const {fragmentShader,uniforms}=source();
    assert.equal(uniforms.avatarFloorLengths,undefined);
    assert.doesNotMatch(fragmentShader,/avatarWorldCount/);
    assert.equal(mesh.material.clippingPlanes.length,12);
  });
  assert.equal(renderer.localClippingEnabled,false);
  assert.equal(mesh.material.clippingPlanes,null);
  mesh.material.dispose();mesh.geometry.dispose();
});
