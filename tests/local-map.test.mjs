import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createDeckShadow,createLocalMap,drawMappedRear} from '../plate/local-map.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {shadowPrimitive,screenPoint} from '../plate/canvas-panorama.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const facing=new T.Plane(new T.Vector3(0,0,-1),0);
const surface=(z,material=new T.MeshBasicMaterial({color:0xe45a14}))=>{
  const m=new T.Mesh(new T.PlaneGeometry(1,1),material);m.position.z=z;return m;
};

test('the deck shadow matches independent ray hits on the rear rectangle across camera angles and body rotations',()=>{
  const volume=createVisionVolume(T),shadow=createDeckShadow(T,volume);
  for(const [yaw,pitch,roll] of [[0,0,0],[1.2,-.3,.5],[-2,.75,-1.25]]){
    const body={x:506,y:-319,z:-6531,lookX:Math.sin(yaw),lookZ:Math.cos(yaw)};
    volume.update(body,{},null,pitch,roll,1000);
    const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(-pitch,yaw,roll,'YXZ')).setPosition(volume.origin);
    const at=(x,y,z)=>new T.Vector3(x,y,z).applyMatrix4(pose);
    assert.equal(shadow(at(0,45,80)),null,'the camera is in front');
    assert.equal(shadow(at(0,-90,-100)),null,'the camera is below the top face');
    for(const camera of [at(0,45,-200),at(90,20,-32),at(-2600,50,-105),at(35,150,-2350)]){
      const edges=shadow(camera),[a,b,c,d]=volume.rearDeck;
      assert.equal(edges.length,4);
      let hits=0,misses=0;
      for(const x of [-100,-19,3,104])for(const y of [-500,-115,-45,12,70])for(const z of [5,47,183]){
        const p=at(x,y,z);
        assert.ok(volume.planes[0].distanceToPoint(p)>0);
        const ray=new T.Ray(camera,p.clone().sub(camera).normalize());
        const hit=ray.intersectTriangle(a,b,c,false,new T.Vector3()) || ray.intersectTriangle(a,c,d,false,new T.Vector3());
        const hidden=hit!==null && hit.distanceTo(camera)<p.distanceTo(camera);
        assert.equal(edges.every(plane=>plane.distanceToPoint(p)>=0),hidden);
        if(hidden)hits++;else misses++;
      }
      assert.ok(misses);
      if(camera.distanceTo(volume.origin)<500)assert.ok(hits);
    }
  }
});

test('an oblique rear deck closes the world before forward map ink, with the focused body drawn last',()=>{
  const scene=new T.Scene(),cut=surface(0),deck=surface(3),eye=new T.Group(),hud=new T.Group();
  scene.add(hud,cut,deck,eye);
  const original=scene.children,steps=[];
  const submit=()=>steps.push(scene.children.slice());
  const ink=()=>{
    assert.equal(scene.children,original);
    steps.push('map');
  };
  drawMappedRear(scene,cut,deck,true,ink,submit);
  assert.deepEqual(steps,[[cut,deck],'map',[hud,eye]]);
  assert.equal(scene.children,original);
  assert.ok(original.every(o=>o.parent===scene));
  steps.length=0;
  drawMappedRear(scene,cut,deck,false,ink,submit);
  assert.deepEqual(steps,[[cut,deck],'map']);
  steps.length=0;
  cut.visible=deck.visible=false;
  drawMappedRear(scene,cut,deck,true,ink,submit);
  assert.deepEqual(steps,['map',[hud,eye]]);
  cut.visible=true;
  for(const failure of [1,2,3]){
    let pass=0;
    function check(){if(++pass===failure)throw new Error('context lost');}
    assert.throws(()=>drawMappedRear(scene,cut,deck,true,check,check),/context lost/);
    assert.equal(scene.children,original);
    assert.deepEqual(original,[hud,cut,deck,eye]);
  }
});

test('local map submits only forward local scenery and uses the authored shape at the rim',()=>{
  const stage=new T.Group(),eye=new T.Vector3();
  const renderer={capabilities:{maxCubemapSize:128},autoClear:true};
  const depth=createAvatarDepth(T,renderer,stage);
  const camera=new T.PerspectiveCamera(60,1,.1,100);
  camera.position.z=12;camera.updateMatrixWorld();
  const inside=surface(-5),rim=surface(-11),outside=surface(-24),rear=surface(4);
  inside.layers.set(NEAR_FIELD_LAYER);
  rim.userData.mapGeometry=new T.BoxGeometry(1,1,1);
  const player=new T.Group(),cache=surface(-4),icon=surface(-3);
  player.userData.plateOccupant={};player.add(surface(-7));
  cache.userData.cachedSky=true;icon.material.transparent=true;
  const screen=surface(-6),pane=surface(-8);
  screen.userData.liveScreen=true;pane.userData.cabinetPane={width:1,height:1};
  stage.add(inside,rim,outside,rear,player,cache,icon,screen,pane);stage.updateMatrixWorld();
  const volume={planes:[facing],origin:eye,environment:{floorShadows:[[new T.Plane(new T.Vector3(0,1,0),4)]]}};
  const list=stage.children.slice(),before=inside.material;
  let count=0,drawn;
  const pass=createLocalMap(T,renderer,stage,volume,depth,(scene,lens)=>{
    drawn=scene;count++;
    assert.equal(renderer.autoClear,false);assert.equal(lens,camera);
    assert.deepEqual(scene.children.map(o=>o.geometry),[inside.geometry,rim.userData.mapGeometry]);
    const p=scene.children[0],m=p.material;
    assert.ok(m.transparent && m.depthTest && !m.depthWrite);
    assert.equal(m.stencilRef,8);assert.equal(m.stencilZPass,T.IncrementStencilOp);
    p.onBeforeRender();assert.equal(m.uniforms.tint.value.getHex(),0xe45a14);
    assert.equal(m.uniforms.radiusSq.value,441);
    assert.equal(m.uniforms.strength.value,.74);
    assert.deepEqual(m.uniforms.lengths.value.toArray(),[1,0,0,0]);
    assert.deepEqual(m.uniforms.shadow.value[0].toArray(),[0,1,0,4]);
    assert.equal(m.uniforms.forward.value,facing.normal);
    const shader={uniforms:{...m.uniforms},fragmentShader:m.fragmentShader};
    m.onBeforeCompile(shader,renderer);
    assert.match(shader.fragmentShader,/avatarOccluded\(point,face\)/);
    assert.match(shader.fragmentShader,/if\(!avatarRejected\)discard/);
    assert.match(shader.fragmentShader,/gl_FragDepth=covered\?0\.:gl_FragCoord.z/);
    assert.deepEqual(m.uniforms.deckEdges.value[0].toArray(),[0,0,0,-1]);
    assert.match(shader.fragmentShader,/\.42\*strength/);
    assert.match(shader.fragmentShader,/dot\(delta,forward\)<0\./);
    if(count===2)throw new Error('Lost display');
  });
  pass.draw(camera,21,0);assert.equal(count,0);
  pass.draw(camera,21,.74);assert.equal(count,1);
  assert.throws(()=>pass.draw(camera,21,.74),/Lost display/);
  assert.equal(renderer.autoClear,true);assert.equal(drawn.children.length,0);
  assert.deepEqual(stage.children,list);assert.equal(inside.material,before);
  assert.equal(inside.layers.mask,1<<NEAR_FIELD_LAYER);
  pass.dispose();depth.dispose();
});

function projected(x,y,z=-5,shadows=[],blockers=[]){
  const p=screenPoint(x*10,y*10,10,1);
  Object.assign(p,{wx:x,wy:y,wz:z,volume:{planes:[facing],floorShadows:shadows},eyeOcclusion:{blockers:()=>blockers}});
  return p;
}
function areaOfInk({shadows=[],blockers=[],z=-5,rejected=false}={}){
  const vertices=[[1,1],[9,1],[1,9]].map(([x,y])=>projected(x,y,z,shadows,blockers));
  let area=0;
  shadowPrimitive(...vertices,10,10,{planes:[facing,new T.Plane(new T.Vector3(0,0,1),10)]},rejected,(a,b,c)=>{
    area+=Math.abs((b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x))/2;
  });
  return area;
}

test('software map fills only the intersection of a real blocker and forward local geometry',()=>{
  const rightHalf=[new T.Plane(new T.Vector3(1,0,0),-5)];
  assert.equal(areaOfInk(),0);
  assert.equal(areaOfInk({z:2,rejected:true}),0);
  assert.equal(areaOfInk({z:-12,rejected:true}),0);
  assert.equal(areaOfInk({blockers:null}),32);
  assert.equal(areaOfInk({rejected:true}),32);
  assert.equal(areaOfInk({blockers:[rightHalf]}),8);
  assert.equal(areaOfInk({shadows:[rightHalf]}),8);
  assert.equal(areaOfInk({shadows:[rightHalf],blockers:[rightHalf]}),8);
});
