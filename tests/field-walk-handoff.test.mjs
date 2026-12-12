import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPlateFields,PLATE_UNITS_PER_METRE as unit} from '../plate/plate-fields.js';
import {NEAR_FIELD_LAYER} from '../plate/near-field-pass.js';
import {setLodDistance,lodDistance} from '../plate/object-lod.js';
import {createVisionVolume} from '../plate/vision-volume.js';
import {atAvatarEye} from '../plate/plate-camera.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
function testRenderer(){
  return {capabilities:{maxTextureSize:256},xr:{enabled:false},
    domElement:{clientWidth:360,clientHeight:360,addEventListener(){},removeEventListener(){}},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    getClearAlpha:()=>1,getClearColor(){},setRenderTarget(){},setClearColor(){},render(){}};
}

test('a workshop replacement can cross over in each field, independently of either field radius',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  const base=new T.BoxGeometry(2,2,2),detail=new T.BoxGeometry(2,2,2,2,2,2);
  const mesh=new T.Mesh(base,new T.MeshBasicMaterial()),key='workshop/test/bridge';
  mesh.workshopLod={base,detail,key,label:'Bridge',defaultMetres:19};
  scene.add(stage);stage.add(mesh);
  const camera=new T.PerspectiveCamera(60,1,1,5000);
  camera.lookAt(0,0,1);camera.updateMatrixWorld(true);
  const actor={x:0,y:unit,z:0,lookX:0,lookZ:1,facing:1};
  const fields=createPlateFields(T,testRenderer(),scene,stage,[]);
  try{
    fields.indexStage();fields.setRadii(12,22);
    assert.deepEqual(fields.objectLods(),[{key,label:'Bridge',defaultMetres:19}]);
    for(const threshold of [5,19,32]){
      assert.equal(setLodDistance(key,threshold),true);
      for(const metres of [4,8,15,20,24,35,24,20,15,8,4]){
        mesh.position.z=metres*unit+1;
        fields.update(actor,0,camera);
        assert.equal(mesh.geometry,metres>=threshold?detail:base);
        assert.equal(fields.inspect()[metres<12?'near':metres<22?'middle':'far'],1);
      }
    }
    assert.equal(setLodDistance(key,0),true);assert.equal(lodDistance(key,19),0);
    for(const value of [-1,NaN,Infinity])assert.equal(setLodDistance(key,value),false);
  }finally{
    setLodDistance(key,null);fields.dispose();base.dispose();detail.dispose();mesh.material.dispose();
  }
});

test('a moving visible body remains in the map and the world on both legs across a cold outer face',()=>{
  const scene=new T.Scene(),stage=new T.Group();
  const body=new T.Mesh(new T.SphereGeometry(1),new T.MeshBasicMaterial());
  scene.add(stage);stage.add(body);
  const camera=new T.PerspectiveCamera(60,1,1,10000);
  const actor={x:0,y:unit,z:0,facing:1,lookX:0,lookZ:1};
  camera.lookAt(0,0,10*unit);camera.updateMatrixWorld(true);
  // The texture limit leaves the far face unresolved for this viewport.
  const renderer=testRenderer();
  const fields=createPlateFields(T,renderer,scene,stage,[]);
  fields.setFarResolution(1024);
  try{
    fields.indexStage();
    for(const radii of [[12,21.75],[16,29]]){
      fields.setRadii(...radii);
      const [inner,outer]=radii;
      const path=[inner-1,inner+.2,outer-.2,outer+.2,outer+1,outer+.2,outer-.2,inner+.2,inner-1];
      for(const [tick,metres] of path.entries()){
        body.position.set(0,0,metres*unit);
        // The normal view resets its clipping range as the lens moves. A
        // cold far face still draws the body itself, even past this plane.
        camera.far=inner*unit;
        camera.updateProjectionMatrix();
        fields.update(actor,tick/60,camera);
        const band=metres<inner?'near':metres<outer?'middle':'far';
        assert.equal(fields.inspect()[band],1);
        if(band==='far')assert.equal(body.layers.mask,1<<1);
        fields.drawVisible(()=>{
          assert.equal(body.layers.mask,band==='near'?1<<NEAR_FIELD_LAYER:1);
          assert.ok(body.position.clone().project(camera).z<1,`clipped ${band} body at ${metres} m`);
        });
        const solids=fields.mapSnapshot().solids;
        assert.equal(solids.length,1);
        assert.ok(Math.abs(solids[0].z-metres)<1e-5);
      }
      body.visible=false;
      fields.update(actor,1,camera);
      assert.equal(fields.mapSnapshot().solids.length,0);
      body.visible=true;
    }
  }finally{fields.dispose();body.geometry.dispose();body.material.dispose();}
});

test('vertical transitions and both map observers share the physical eye height',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(60,1,1,4000);
  scene.add(stage);
  const point=new T.Mesh(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial());
  stage.add(point);
  const fields=createPlateFields(T,{capabilities:{maxTextureSize:256}},scene,stage,[]);
  const volume=createVisionVolume(T);
  const actor={x:0,y:-90,z:0,facing:1,lookX:0,lookZ:1};
  const scope={...actor,x:4000,y:85};
  try{
    fields.indexStage();fields.setRadii(12,21.75);
    for(const [owner,body] of [['primary',actor],['secondary',scope]]){
      volume.update(body,{});
      camera.position.copy(volume.origin);camera.lookAt(volume.origin.clone().add(new T.Vector3(0,1,.001)));
      camera.updateMatrixWorld(true);
      for(const [height,expected] of [[11.95,'near'],[12.05,'middle'],[21.80,'far'],[21.70,'middle'],[11.95,'near']]){
        point.position.copy(volume.origin);point.position.y+=height*unit;
        fields.update(actor,0,camera,scope,volume.radiusMetres(),volume);
        assert.equal(fields.inspect()[expected],1,`${owner} at ${height} m`);
        assert.ok(fields.centerProjection()[owner].distanceTo(volume.origin)<1e-8);
        assert.ok(Math.abs(fields.mapFrame()[owner].y*unit-volume.origin.y)<1e-8);
      }
    }
  }finally{fields.dispose();point.geometry.dispose();point.material.dispose();}
});

test('first person and the follow endpoint use the final lens while the portrait and blind spot stay on the ball',()=>{
  const scene=new T.Scene(),stage=new T.Group(),camera=new T.PerspectiveCamera(46,16/9,1,10000);
  const actor={x:390,y:430,z:116,lookX:0,lookZ:-1,facing:1};
  const floor={minX:-24,maxX:806,minZ:-234,maxZ:256,floor:430,thickness:12};
  const map={space:{plates:[floor]}};
  const volume=createVisionVolume(T);
  scene.add(stage);
  const fields=createPlateFields(T,testRenderer(),scene,stage,[],undefined,undefined,volume);
  try{
    fields.indexStage();
    volume.update(actor,map);
    const deck=volume.rearDeck.map(v=>v.clone());
    const body=volume.origin.clone();
    for(const [view,zoom,atEye] of [['first',5,true],['follow',5,true],['close',5,true],['wide',5,true],
      ['follow',4.95,false],['free',5,false],['director',5,false]]){
      camera.position.set(390.25,32-430.5,116.75);camera.updateMatrixWorld();
      const selected=atAvatarEye(view,zoom)?camera.position:null;
      volume.update(actor,map,floor,0,0,undefined,16,selected);
      const eye=atEye?camera.position:body;
      assert.deepEqual(volume.origin.toArray(),eye.toArray());
      for(const p of volume.floorShadowPlanes.slice(1))assert.ok(Math.abs(p.distanceToPoint(eye))<1e-8);
      assert.deepEqual(volume.rearDeck,deck);
      fields.update(actor,0,camera,null,volume.radiusMetres());
      assert.ok(fields.centerProjection().primary.distanceTo(eye)<1e-8);
      const portrait=fields.mapFrame().primary;
      assert.ok(new T.Vector3().copy(portrait).multiplyScalar(unit).distanceTo(body)<1e-8);
    }
  }finally{fields.dispose();volume.geometry.dispose();volume.cutGeometry.dispose();}
});
