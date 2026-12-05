import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createSphereComparison} from '../plate/sphere-comparison.js';
const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('Outer Sphere captures visible cardinal faces from the optical eye and reuses their attachments across turns',()=>{
  const original=new T.WebGLRenderTarget(8,8);
  let target=original,draws=0,disposed=0;
  const renderer={capabilities:{maxTextureSize:1024},getRenderTarget:()=>target,
    setRenderTarget:t=>{target=t;},getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    outputEncoding:T.LinearEncoding,autoClear:false,xr:{enabled:false},domElement:new EventTarget()};
  const lens=new T.PerspectiveCamera(50,16/9,2,2000);
  lens.position.set(27,18,-33);lens.lookAt(lens.position.clone().add(new T.Vector3(1,0,1)));lens.updateMatrixWorld();
  const surface=createSphereComparison(T,renderer,(scene,presentation)=>{
    draws++;assert.equal(target,original);assert.equal(scene.children[0].userData.outerComparisonRole,'sphere');
    assert.ok(presentation.quaternion.angleTo(lens.quaternion)<1e-6);
  });
  const stage=new T.Scene(),atlas=new T.Texture();
  const sign=new T.Sprite(new T.SpriteMaterial({map:atlas,rotation:.43,opacity:.75,alphaTest:.18,sizeAttenuation:false}));
  sign.center.set(.32,.68);stage.add(sign);
  const originalMaterial=sign.material;
  originalMaterial.onBeforeCompile=function(shader){assert.equal(this,originalMaterial);shader.uniforms.eyeClip={value:true};};
  const paints=[],targets=new Set();
  function paint(face){
    assert.ok(face.getWorldPosition(new T.Vector3()).distanceTo(lens.position)<1e-8);
    assert.equal(face.fov,90);
    assert.equal(target.viewport.z,Math.min(1024,face.view.width));
    assert.equal(target.viewport.w,Math.min(1024,face.view.height));
    assert.ok(target.width<=1024 && target.height<=1024);
    assert.ok(target.viewport.z<=target.width && target.viewport.w<=target.height);
    if(!targets.has(target)){targets.add(target);target.addEventListener('dispose',()=>disposed++);}
    const along=lens.getWorldDirection(new T.Vector3()),[near,far]=face.userData.opticalClipPlanes;
    assert.ok(Math.abs(near.distanceToPoint(lens.position.clone().addScaledVector(along,lens.near)))<1e-8);
    assert.ok(Math.abs(far.distanceToPoint(lens.position.clone().addScaledVector(along,lens.far)))<1e-8);
    assert.ok(near.distanceToPoint(lens.position)<0 && far.distanceToPoint(lens.position)>0);
    surface.paintSprites(stage,face,()=>{
      const m=sign.material;assert.notEqual(m,originalMaterial);assert.equal(m.map,atlas);
      assert.equal(m.rotation,.43);assert.equal(m.opacity,.75);assert.equal(m.alphaTest,.18);assert.equal(m.sizeAttenuation,false);
      const shader={vertexShader:T.ShaderLib.sprite.vertexShader,uniforms:{}};
      m.onBeforeCompile(shader,renderer);assert.equal(shader.uniforms.eyeClip.value,true);
      for(const [axis,worldAxis] of [['opticalSpriteRight',new T.Vector3(1,0,0)],['opticalSpriteUp',new T.Vector3(0,1,0)]]){
        const actual=shader.uniforms[axis].value.clone().transformDirection(face.matrixWorld);
        assert.ok(actual.distanceTo(worldAxis.applyQuaternion(lens.quaternion))<1e-8);
      }
      assert.deepEqual(sign.center.toArray(),[.32,.68]);assert.match(shader.vertexShader,/rotatedPosition.y/);
    });
    assert.equal(sign.material,originalMaterial);
    paints.push(face.userData.outerComparisonFace);
  }
  const draw=revision=>surface.draw(lens,lens,960,540,paint,revision);
  draw(4);assert.deepEqual(paints,[0,4]);assert.equal(renderer.autoClear,false);
  draw(4);assert.equal(paints.length,2);assert.equal(draws,2);
  draw(5);assert.equal(paints.length,4);
  lens.lookAt(lens.position.clone().add(new T.Vector3(-1,0,0)));lens.updateMatrixWorld();
  draw(5);assert.deepEqual(surface.inspect().faces,[1]);assert.equal(targets.size,2);
  lens.position.x++;lens.updateMatrixWorld();draw(5);assert.equal(paints.length,6);
  renderer.domElement.dispatchEvent(new Event('webglcontextrestored'));assert.equal(surface.inspect().ready,false);
  draw(5);assert.equal(paints.length,7);
  assert.throws(()=>surface.draw(lens,lens,960,540,()=>{throw Error('capture interrupted');}),/interrupted/);
  assert.equal(surface.inspect().ready,false);assert.equal(target,original);assert.equal(renderer.autoClear,false);
  surface.dispose();original.dispose();atlas.dispose();originalMaterial.dispose();assert.ok(disposed>=2);
});

test('4K and portrait captures cover every optical ray across cropped cube seams at the original projection',()=>{
  let target=null;
  const renderer={capabilities:{maxTextureSize:8192},getRenderTarget:()=>target,setRenderTarget:t=>{target=t;},
    getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,autoClear:true,xr:{enabled:false},domElement:new EventTarget()};
  const camera=new T.PerspectiveCamera(54,1,20,3000);
  let faceRects,painted=new Map();
  const surface=createSphereComparison(T,renderer,scene=>{faceRects=scene.children[0].material.uniforms;});
  for(const [w,h,yaw,pitch,roll] of [[3840,2160,0,0,0],[3840,2160,.8,.24,.45],[412,915,-2.6,1.1,-.4]]){
    camera.aspect=w/h;camera.updateProjectionMatrix();
    camera.position.set(72,152,221);camera.rotation.set(pitch,yaw,roll,'YXZ');camera.updateMatrixWorld();
    painted.clear();
    surface.draw(camera,camera,w,h,face=>{
      const i=face.userData.outerComparisonFace;
      painted.set(i,{view:new T.Matrix4().multiplyMatrices(face.projectionMatrix,face.matrixWorldInverse),
        fraction:new T.Vector2(target.viewport.z/target.width,target.viewport.w/target.height)});
    });
    for(let y=.5;y<h;y+=Math.max(1,Math.floor(h/16)))for(let x=.5;x<w;x+=Math.max(1,Math.floor(w/20))){
      const ray=new T.Vector3(x/w*2-1,1-y/h*2,0).unproject(camera).sub(camera.position).normalize();
      const {x:a,y:b,z:c}=ray,A=Math.abs(a),B=Math.abs(b),C=Math.abs(c);
      let face,u,v;
      if(A>=B && A>=C){face=a>=0?0:1;u=(a>=0?-c:c)/A;v=-b/A;}
      else if(B>=C){face=b>=0?2:3;u=a/B;v=(b>=0?c:-c)/B;}
      else{face=c>=0?4:5;u=(c>=0?a:-a)/C;v=-b/C;}
      const capture=painted.get(face);assert.ok(capture,'ray without a captured face');
      const ndc=ray.multiplyScalar(1000).add(camera.position).applyMatrix4(capture.view);
      assert.ok(Math.abs(ndc.x)<=1 && Math.abs(ndc.y)<=1);
      const rect=faceRects['rect'+face].value;
      const s=((u+1)*.5-rect.x)/rect.z,t=((v+1)*.5-rect.y)/rect.w;
      assert.ok(Math.abs(s-(ndc.x+1)*.5*capture.fraction.x)<1e-8);
      assert.ok(Math.abs(t-(ndc.y+1)*.5*capture.fraction.y)<1e-8);
    }
    if(!yaw){
      const [[width,height]]=surface.inspect().facePixels;
      assert.ok(width>=w && width<=w+4);
      assert.ok(height>=h && height<=h+4);
      assert.ok(surface.inspect().faceSize>w);
    }
  }
  surface.dispose();
});
