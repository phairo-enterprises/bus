import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createCanvasSphereComparison} from '../plate/canvas-sphere-comparison.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');

test('Canvas inward sphere samples the frozen optical pixels across cardinal seams and corners',()=>{
  const sphere=createCanvasSphereComparison(T),width=151,height=117;
  const camera=new T.PerspectiveCamera(63,width/height,.1,1000);
  camera.position.set(39,43,-110);
  const input=new Uint32Array(width*height);
  for(let i=0;i<input.length;i++)input[i]=i+1;
  const source={canvas:{width,height},getImageData(){return {data:new Uint8ClampedArray(input.slice().buffer)};}};
  let output;
  const target={putImageData(image){output=new Uint32Array(image.data.buffer);}};
  for(const [direction,roll,offset] of [
    [[0,0,-1],0,0],[[1,1,1],.46,0],[[-1,-1,-1],-.68,11]
  ]){
    camera.lookAt(camera.position.clone().add(new T.Vector3(...direction)));camera.rotateZ(roll);
    camera.filmOffset=offset;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    assert.ok(sphere.draw(source,target,camera));
    const {faces,ready,faceSize}=sphere.inspect();assert.ok(ready);
    assert.equal(faceSize,Math.ceil(Math.max(width*camera.projectionMatrix.elements[0],height*camera.projectionMatrix.elements[5])));
    for(const [axis,value] of direction.entries())if(value)assert.ok(faces.includes(2*axis+(value<0?1:0)));
    for(let i=0;i<output.length;i++){
      const sourceIndex=output[i]-1;
      assert.ok(sourceIndex>=0 && sourceIndex<input.length);
      assert.ok(Math.abs(Math.floor(sourceIndex/width)-Math.floor(i/width))<=1);
      assert.ok(Math.abs(sourceIndex%width-i%width)<=1);
    }
  }
  const changed=input.map(()=>0xffabc398);input.set(changed);
  assert.ok(sphere.draw(source,target,camera));assert.deepEqual(output,changed);
  assert.equal(sphere.inspect().captures,4);
  source.getImageData=()=>{throw Object.assign(Error(),{name:'SecurityError'});};
  assert.equal(sphere.draw(source,target,camera),false);assert.equal(sphere.inspect().ready,false);
  sphere.clear();assert.deepEqual(sphere.inspect().faces,[]);
});
