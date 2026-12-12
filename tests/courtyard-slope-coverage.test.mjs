import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {createEyeSurfacePass} from '../plate/plate-render.js';
import {createPlateSnapshots} from '../plate/plate-snapshots.js';
import {sharedGameStart} from '../plate/arcade-court.js';
import {buildPaving,worldSpace} from '../plate/world-landmarks.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('the north climb keeps its real incline and the deck joint clears eye depth at three pullbacks',t=>{
  const stage=new T.Group(),scene=new T.Scene();
  const plates=worldSpace.plates.filter(p=>p.id==='north-approach' || p.id==='north-climb');
  buildPaving(T,stage,r=>r,{plates});
  scene.add(stage);scene.updateMatrixWorld();
  const ground=stage.children.filter(m=>m.userData.surveySurface);
  const ramp=ground.find(o=>o.userData.plateId==='north-climb');
  assert.ok(ramp.userData.terrainGrade);
  const {x,y,z}=sharedGameStart,eye=new T.Vector3(x,16-y,z);
  const camera=new T.PerspectiveCamera(46,1280/645,1,500000);
  const renderer={capabilities:{maxCubemapSize:512}};
  const depth=createAvatarDepth(T,renderer,stage);
  const snapshots=createPlateSnapshots(T,renderer,scene,[],()=>{});
  t.after(()=>{depth.dispose();snapshots.dispose();});
  const pass=createEyeSurfacePass(T,stage,depth,eye,()=>{});
  pass(true,()=>{
    const shader={...T.ShaderLib.standard,uniforms:{}};
    ramp.material.onBeforeCompile(shader,renderer);
    assert.match(shader.fragmentShader,/avatarRange\(lower\)/);
    assert.match(shader.fragmentShader,/avatarRange\(upper\)/);
    assert.match(shader.fragmentShader,/avatarDepthEnabled && avatarOccluded\(avatarWorldPoint,eyeFace\)/);
  },camera);
  for(const object of stage.children)if(object.userData.plateId==='north-climb')
    snapshots.add({object,band:'far',shown:true});
  snapshots.finishIndex();
  const bounds=o=>new T.Box3().setFromObject(o);
  const display=new T.Raycaster(),sample=new T.Raycaster();
  const wall=new T.Mesh(new T.BoxGeometry(200,64,10),new T.MeshBasicMaterial());
  wall.position.set(x,16-y,-290);wall.updateMatrixWorld();
  // Replay the cube shader's three rays against the authored plates. At
  // each selected display row the center-only comparison cuts the joint.
  for(const [zoom,row,first,count] of [[.75,380,585,117],[.70,382,586,115],[.61,386,589,109]]){
    camera.position.copy(eye).add(new T.Vector3(0,.44*312*Math.tan(23*Math.PI/180),312).divideScalar(zoom));
    camera.updateMatrixWorld();
    snapshots.update(camera,760,null,{bounds,admits:()=>true},()=>assert.fail('incline sent to card capture'),256);
    assert.equal(snapshots.active.size,0);
    for(let i=first;i<first+count;i++){
      display.setFromCamera(new T.Vector2((i+.5)/640-1,1-(row+.5)/322.5),camera);
      const hit=display.intersectObjects(ground)[0];
      assert.equal(hit.object.userData.plateId,'north-climb');
      const n=hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      const delta=hit.point.clone().sub(eye);
      const face=delta.clone().divideScalar(-delta.z);
      const round=a=>(Math.floor((a+1)*256)+.5)/256-1;
      const center=new T.Vector3(round(face.x),round(face.y),-1);
      assert.ok(face.y>center.y);
      for(const blocked of [false,true]){
        const objects=blocked?[wall,...ground]:ground;
        const trace=dir=>{sample.set(eye,dir.clone().normalize());return sample.intersectObjects(objects)[0];};
        const direct=trace(delta);
        assert.equal(direct.object===wall,blocked);
        const [low,mid,high]=[-1,0,1].map(step=>trace(center.clone().add(new T.Vector3(0,step/256,0))));
        const expected=Math.min(delta.length(),n.dot(delta)/n.dot(center.clone().normalize()));
        assert.ok(expected>mid.distance+Math.max(.035,mid.distance*.00008));
        const clear=hit.point.y>=mid.point.y-.001 && Math.abs(low.point.y-mid.point.y)<.01 &&
          high.point.y>mid.point.y && Math.abs(n.dot(high.point.clone().sub(hit.point)))<.035;
        assert.equal(clear,!blocked);
      }
    }
  }
});
