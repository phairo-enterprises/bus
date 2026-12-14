import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {avatarEyeOpacity,avatarDisplayScale,createAvatarEyeMesh} from '../plate/gravy-avatar.js';
import {avatarScreenAnchor,avatarScreenFootprint} from '../plate/plate-camera.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const state={actor:{x:0,y:0,z:0,lookX:0,lookZ:-1,lookRoll:.1}};

test('the local shell keeps one translucent opacity throughout external follow and survey views',()=>{
  const camera=new T.PerspectiveCamera(),eye=new T.Vector3();
  const body=createAvatarEyeMesh(T,resource=>resource);
  assert.equal(body.mesh.children.length,0);
  for(const view of ['follow','close','wide','free','director']){
    let exterior=0;
    for(let z=500;z>=1;z--){
      const zoom=z/100;
      camera.position.set(0,16,376*(5/zoom-1)/4);
      const opacity=avatarEyeOpacity(state,view,camera,eye,zoom);
      if(camera.position.distanceTo(eye)>16){
        assert.ok(opacity>0 && opacity<1);
        if(exterior)assert.equal(opacity,exterior);
        exterior=opacity;
      }else assert.equal(opacity,0);
      body.update(state.actor,eye,opacity);
      assert.equal(body.mesh.material.opacity,opacity);
      assert.equal(body.mesh.material.depthWrite,false);
      assert.equal(body.mesh.material.transparent,true);
      assert.equal(body.mesh.material.alphaTest,0);
    }
    assert.ok(exterior>0);
  }
  assert.equal(body.mesh.rotation.z,state.actor.lookRoll);
  const withCar={...state,drivingBodies:{manual:state.actor,car:{kind:'vehicle'}}};
  assert.equal(avatarEyeOpacity(withCar,'follow',camera,eye,2),avatarEyeOpacity(state,'follow',camera,eye,2));
  for(const [s,v] of [[state,'first'],[withCar,'first'],[{actor:{hollowSoulTraveler:true}},'follow']]){
    assert.equal(avatarEyeOpacity(s,v,camera,eye,2),0);
  }
});

test('the close survey footprint follows the physical silhouette through the near plane and viewport edge',()=>{
  const w=800,h=600,camera=new T.PerspectiveCamera(90,w/h,1,1000);
  camera.updateMatrixWorld();
  const anchor=new T.Vector3(0,0,-40);
  const footprint=()=>avatarScreenFootprint(camera,anchor,w,h);
  const center=footprint(),r=300*16/Math.sqrt(40**2-16**2);
  assert.ok(Math.abs(Math.max(...center.map(p=>p[0]))-(w/2+r))<1e-8);
  assert.ok(Math.abs(Math.min(...center.map(p=>p[1]))-(h/2-r))<1e-8);
  anchor.set(0,-16,-.75);
  assert.equal(avatarScreenAnchor(camera,anchor,w,h,false),null);
  const near=footprint();
  assert.ok(near.length>=3);
  for(const [x,y] of near)assert.ok(x>=-1e-8 && x<=w+1e-8 && y>=h/2-1e-8 && y<=h+1e-8);
  assert.ok(Math.max(...near.map(p=>p[1]))>h-.0001);
  anchor.set(0,0,50);assert.deepEqual(footprint(),[]);
  anchor.set(400,0,-40);assert.deepEqual(footprint(),[]);
});

test('a subpixel shell gains image-plane coverage while retaining its physical optical depth',()=>{
  const camera=new T.PerspectiveCamera(46,16/9,1,1e7),eye=new T.Vector3(15,20,-33);
  camera.position.set(100000,35000,-300000);camera.lookAt(eye);camera.updateMatrixWorld();
  const anchor=avatarScreenAnchor(camera,eye,768,432,false);
  const body=createAvatarEyeMesh(T,resource=>resource);
  for(const ratio of [1,.5]){
    const scale=avatarDisplayScale(anchor,ratio);
    assert.ok(Math.abs(anchor.radius*ratio*scale-1.25)<1e-8);
    body.update(state.actor,eye,.32,scale,camera);body.mesh.updateMatrixWorld();
    const forward=camera.getWorldDirection(new T.Vector3());
    const depthPoint=new T.Vector3(0,0,-16).applyMatrix4(body.mesh.matrixWorld).sub(eye).dot(forward);
    assert.ok(Math.abs(depthPoint-16)<1e-8);
    assert.equal(body.mesh.material.depthTest,true);assert.equal(body.mesh.material.depthWrite,false);
  }
  body.update(state.actor,eye,.32,avatarDisplayScale({radius:26},1),camera);
  assert.deepEqual(body.mesh.scale.toArray(),[1,1,1]);
});
