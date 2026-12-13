import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createAvatarDepth} from '../plate/avatar-depth.js';
import {createEyeSurfacePass} from '../plate/plate-render.js';
import {buildCourt,placeDevice} from '../plate/arcade-court.js';
import {cabinetBodies} from '../plate/cabinet-shell.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

function fixture(t,shareGround=false){
  const stage=new T.Group(),eye=new T.Vector3(390,-414,-40),camera=new T.PerspectiveCamera();
  camera.position.set(490,-342,50);camera.updateMatrixWorld();
  const renderer={capabilities:{maxCubemapSize:512}};
  const depth=createAvatarDepth(T,renderer,stage),resources=new Set();
  function own(resource){resources.add(resource);return resource;}
  t.after(()=>{depth.dispose();for(const resource of resources)resource.dispose();});
  const surfaces=createEyeSurfacePass(T,stage,depth,eye,()=>{},shareGround);
  function shader(m){
    const source={...T.ShaderLib[m.isSpriteMaterial?'sprite':m.isMeshStandardMaterial?'standard':'basic'],uniforms:{}};
    m.onBeforeCompile(source,renderer);return source;
  }
  return {stage,eye,camera,surfaces,own,shader,depth};
}

test('a rejected cabinet face masks a farther surface on the oblique display ray only',t=>{
  const {stage,eye,camera,surfaces,own,shader}=fixture(t);
  buildCourt(T,stage,own,own(new T.BoxGeometry(1,1,1)));
  const device=placeDevice({id:'subgame-0',kind:'upright'}),cabinet=cabinetBodies(T,own)(device,true);
  cabinet.position.set(device.x,-device.y,device.z);cabinet.rotation.y=device.yaw;
  stage.add(cabinet);stage.updateMatrixWorld(true);
  const solid=stage.children.filter(o=>o.isMesh && o.material.depthWrite && !o.material.transparent);
  const ray=new T.Raycaster(),toward=(origin,p)=>{
    ray.set(origin,p.clone().sub(origin).normalize());return ray.intersectObjects(solid);
  };
  // This ray strikes the cabinet first. The avatar eye sees a different
  // part of the shell, but also sees the farther gallery past its side.
  const hits=toward(camera.position,new T.Vector3(368.04,-375.54,-109));
  const face=hits[0],behind=hits.find(h=>h.object!==cabinet);
  assert.equal(face.object,cabinet);
  assert.ok(face.distance<348 && behind.distance>face.distance);
  assert.ok(toward(eye,face.point)[0].distance<eye.distanceTo(face.point)-.035);
  assert.ok(toward(eye,behind.point)[0].point.distanceTo(behind.point)<.001);
  let source;
  surfaces(true,()=>{
    source=shader(cabinet.material);
    const text=source.fragmentShader;
    assert.match(text,/!avatarRejected && avatarDepthEnabled && avatarOccluded\(avatarWorldPoint,eyeFace\)/);
    assert.equal(text.match(/cross\(dFdx/g).length,1);
    assert.ok(text.indexOf('avatarOccluded(avatarWorldPoint,eyeFace)')>text.indexOf('#include <clipping_planes_fragment>'));
    assert.ok(text.indexOf('if(avatarRejected)')>text.indexOf('#include <clipping_planes_fragment>'));
    assert.match(text,/dot\(avatarWorldPoint,avatarWorldPoint\)>=abs\(avatarBarrier\)/);
    assert.deepEqual(source.uniforms.avatarDepthEye.value.toArray(),[-100,-72,-90]);
    assert.equal(source.uniforms.avatarBarrier.value,348*348);
  },camera,348);
  surfaces(true,()=>assert.equal(source.uniforms.avatarBarrier.value,-348*348),camera,348,true);
  surfaces(false,()=>assert.equal(source.uniforms.avatarBarrier.value,0),camera,348);
  assert.equal(source.uniforms.avatarSurfaceTest.value,false);
});

test('surface rays retain sub-unit precision at the outer Spiral and leave capture coordinates absolute',t=>{
  const {stage,eye,camera,surfaces,own,shader,depth}=fixture(t,true);
  const material=own(new T.MeshBasicMaterial({vertexColors:true}));
  const floor=new T.Mesh(own(new T.PlaneGeometry(16,16)),material);
  floor.userData={surveySurface:true,staticGround:true};
  stage.add(floor);
  const snapshot={fragmentShader:T.ShaderLib.basic.fragmentShader,uniforms:{}};
  depth.patchShader(snapshot,'captureWorldPosition',true);
  const absolute=snapshot.uniforms.avatarDepthEye;
  let active;
  const origin=new T.Vector3(32751,-430,6694),shift=new T.Vector3(0,0,0);
  for(const lens of [camera,camera.clone(),camera]){
    shift.add(origin);
    lens.position.copy(shift).add(new T.Vector3(21,74.25,312));
    lens.lookAt(shift);lens.updateMatrixWorld();
    eye.copy(shift).add(new T.Vector3(0,16.125,-.03125));
    absolute.value.copy(eye);
    surfaces(true,()=>{
      active??=shader(material);
      assert.match(active.vertexShader,/mat3\(avatarDrawToWorld\)\*mvPosition\.xyz/);
      assert.match(active.fragmentShader,/dot\(eyeFace,avatarDepthEye-avatarWorldPoint\)/);
      const {avatarDepthEye:offset,avatarDrawToWorld:basis}=active.uniforms;
      assert.notEqual(offset,absolute);
      assert.equal(basis.value,lens.matrixWorld);
      assert.deepEqual(offset.value.toArray(),[-21,-58.125,-312.03125]);
      const point=shift.clone().add(new T.Vector3(-.00390625,0,1.125));
      const delta=point.clone().applyMatrix4(lens.matrixWorldInverse)
        .applyMatrix3(new T.Matrix3().setFromMatrix4(basis.value)).sub(offset.value);
      assert.ok(delta.distanceTo(point.sub(eye))<1e-8);
    },lens,348);
    assert.deepEqual(absolute.value.toArray(),eye.toArray());
    assert.equal(active.uniforms.avatarSurfaceTest.value,false);
  }
});

test('solid ground and walls share one program per front-facing family with exact deck rays',t=>{
  const separate=fixture(t),shared=fixture(t,true);
  function pair(f,Material,options){
    const geometry=f.own(new T.BoxGeometry()),members=[];
    for(const ground of [false,true]){
      const m=f.own(new Material(options)),o=new T.Mesh(geometry,m);
      if(ground)o.userData={staticGround:true,surveySurface:true};
      f.stage.add(o);members.push(m);
    }
    f.surfaces(true,()=>{},f.camera,348);
    return members.map(m=>({...f.shader(m),key:m.customProgramCacheKey()}));
  }
  for(const [Material,options] of [[T.MeshBasicMaterial,{vertexColors:true}],
    [T.MeshStandardMaterial,{flatShading:true}],[T.MeshStandardMaterial,{flatShading:true,vertexColors:true}]]){
    const old=pair(separate,Material,options),next=pair(shared,Material,options);
    assert.notEqual(old[0].key,old[1].key);
    assert.equal(next[0].key,next[1].key);
    assert.equal(next[0].fragmentShader,next[1].fragmentShader);
    assert.deepEqual(next.map(s=>s.uniforms.avatarGround.value),[false,true]);
    for(const [i,s] of next.entries()){
      const specialized=s.fragmentShader.replace('\nuniform bool avatarGround;','')
        .replace(/\n  if\(avatarGround\)\{([\s\S]*?)\n  \}(?=\n#else)/,(_,joint)=>s.uniforms.avatarGround.value?joint:'');
      assert.equal(specialized,old[i].fragmentShader);
      assert.equal(s.vertexShader,old[i].vertexShader);
    }
  }
  for(const [Material,options] of [[T.MeshBasicMaterial,{}],[T.MeshStandardMaterial,{}],
    [T.MeshStandardMaterial,{flatShading:true,side:T.DoubleSide}],
    [T.MeshStandardMaterial,{flatShading:true,displacementMap:shared.own(new T.Texture())}]]){
    const old=pair(separate,Material,options),next=pair(shared,Material,options);
    for(const [i,s] of next.entries()){
      assert.equal(s.key,old[i].key);assert.equal(s.fragmentShader,old[i].fragmentShader);
      assert.equal(s.uniforms.avatarGround,undefined);
    }
  }
});

test('glazing, cutouts, decals, custom shaders and sprites retain ordinary rejection',t=>{
  const {stage,camera,surfaces,own,shader}=fixture(t),geometry=own(new T.PlaneGeometry());
  for(const options of [{transparent:true},{opacity:.85},{depthWrite:false},{depthTest:false},
    {colorWrite:false},{wireframe:true},{alphaTest:.2},{alphaMap:own(new T.Texture())},
    {map:own(new T.Texture())},{polygonOffset:true}]){
    stage.add(new T.Mesh(geometry,own(new T.MeshBasicMaterial(options))));
  }
  const custom=own(new T.MeshBasicMaterial());
  custom.onBeforeCompile=function(source){source.uniforms.special={value:true};};
  stage.add(new T.Mesh(geometry,custom),new T.Sprite(own(new T.SpriteMaterial())));
  surfaces(true,()=>{
    for(const part of stage.children){
      const source=shader(part.material);
      assert.ok(!source.uniforms.avatarBarrier);
      assert.doesNotMatch(source.fragmentShader,/avatarRejected|avatarBarrier/);
      assert.match(source.fragmentShader,/avatarOccluded\(avatarWorldPoint\)\)discard;/);
    }
  },camera,348,true);
});

test('flat opaque lighting keeps ordinary derivatives and repairs only a collapsed cross product after clipping',t=>{
  const {stage,camera,own,shader,surfaces}=fixture(t,true);
  const materials=[
    new T.MeshStandardMaterial({flatShading:true,vertexColors:true}),
    new T.MeshStandardMaterial({flatShading:false}),
    new T.MeshStandardMaterial({flatShading:true,transparent:true}),
    new T.MeshStandardMaterial({flatShading:true,map:own(new T.Texture())}),
    new T.MeshBasicMaterial({vertexColors:true})
  ];
  for(const item of materials){
    const part=new T.Mesh(own(new T.PlaneGeometry()),own(item));
    part.userData={staticGround:true,surveySurface:true};
    stage.add(part);
  }
  surfaces(true,()=>{
    const [lit,...rest]=materials.map(m=>shader(m).fragmentShader);
    const before=lit.indexOf('vec3 eyeFace=cross('),clip=lit.indexOf('if(avatarRejected){');
    const recover=lit.indexOf('vec3 lightingFace=cross(fdx,fdy);');
    assert.ok(before>=0 && clip>before && recover>clip);
    assert.ok(lit.includes('if(dot(lightingFace,lightingFace)==0. && dot(eyeFace,eyeFace)>0.)'));
    assert.ok(lit.includes('lightingFace=mat3(viewMatrix)*eyeFace;'));
    assert.ok(lit.indexOf('vec3 normal=normalize(lightingFace);')>recover);
    assert.ok(lit.indexOf('vec3 geometryNormal = normal;')>recover);
    for(const other of rest)assert.ok(!other.includes('lightingFace'));
  },camera,348);
});
