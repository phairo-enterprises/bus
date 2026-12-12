import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {buildCourt,court,placeDevice} from '../plate/arcade-court.js';
import {cabinetBodies,cabinetScreenFrame} from '../plate/cabinet-shell.js';
import {avatarCrownHeight} from '../plate/plate-camera.js';
import {createCameraAim} from '../plate/camera-aim.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const own=x=>x;
const point=(...values)=>new T.Vector3(...values);

test('the raised court ring cannot shine through the upper edge of the monitor',()=>{
  const device=placeDevice({id:'subgame-0',kind:'cabinet'});
  const stage=new T.Group();
  buildCourt(T,stage,own,new T.BoxGeometry());
  const detail=cabinetBodies(T,own)(device,true,null,true);
  detail.position.set(device.x,-device.y,device.z);
  stage.add(detail);
  stage.updateMatrixWorld(true);
  const ring=stage.children.find(mesh=>mesh.geometry.type==='TorusGeometry');
  const camera=new T.PerspectiveCamera(46,16/9,1,18000);
  camera.position.set(device.x,avatarCrownHeight-court.floor,device.z+52);
  createCameraAim(T,camera)(camera.position.clone().add(point(0,Math.sin(.96),-Math.cos(.96))),0);
  camera.updateMatrixWorld();
  const ray=new T.Raycaster();
  // Two successive pixel centers above the live video at 1280 by 720.
  for(const row of [360,361]){
    ray.setFromCamera({x:2*640.5/1280-1,y:1-2*(row+.5)/720},camera);
    assert.ok(ray.intersectObject(ring).length,'the raised ring is behind this sample');
    const hit=ray.intersectObjects([detail,ring])[0];
    assert.ok(hit.object===detail,'the inner edge must stop the ray before the ring');
    assert.ok(hit.point.z>device.z+12.10 && hit.point.z<device.z+12.26);
  }
});

for(const kind of ['cabinet','handheld'])test(kind+' keeps all four inset edges closed and the whole video clear',()=>{
  const device={kind,x:0,y:0,z:0,normalX:0,normalZ:1,color:0xff8000};
  const detail=cabinetBodies(T,own)(device,true,null,true);
  const {y,width,height,z}=cabinetScreenFrame(device);
  for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const lip=point(dx*(width/2+.2),y+dy*(height/2+.2),12.18);
    const dir=point(dx,dy,-1).normalize();
    const ray=new T.Raycaster(lip.clone().addScaledVector(dir,-7),dir);
    const hit=ray.intersectObject(detail)[0];
    assert.ok(hit && hit.point.distanceTo(lip)<1e-4,'open edge at '+dx+','+dy);
  }
  for(const dx of [-1,0,1])for(const dy of [-1,0,1]){
    const ray=new T.Raycaster(point(dx*width/2,y+dy*height/2,32),point(0,0,-1));
    const hit=ray.intersectObject(detail)[0];
    assert.ok(hit && hit.point.z<z && Math.abs(hit.point.z-12.10)<1e-4,'video retains its backing');
  }
});
