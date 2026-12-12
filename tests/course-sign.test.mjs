import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {courseSignMaterial,checkpointFaces} from '../plate/course-sign.js';
import {buildCourseTerrain} from '../plate/course-terrain.js';
import {PLATE_MAPS} from '../plate/plate-maps.js';
import {locusText} from '../plate/locus-canvas.js';

const T=createRequire(import.meta.url)('../vendor/three-r128.min.js');
const course=PLATE_MAPS.find(map=>map.id==='rat-001');
const keep=resource=>resource;
function documentStub(){
  return {createElement(){
    const pixels=[],canvas={ownerDocument:this,pixels};
    const ctx={canvas,imageSmoothingEnabled:true,
      fillRect(...rect){pixels.push(rect);},
      fillText(){assert.fail('A checkpoint must use the Locus bitmap painter');},
      drawImage(bitmap,...rect){
        assert.equal(this.imageSmoothingEnabled,false);
        canvas.bitmap=bitmap;canvas.rect=rect;
      }};
    canvas.getContext=()=>ctx;
    return canvas;
  }};
}

test('checkpoint ink uses the original Locus masks and minification with one coverage factor',()=>{
  const doc=documentStub();
  for(const {label} of course.checkpoints){
    const ordinary=courseSignMaterial(T,doc,keep,label);
    const gate=courseSignMaterial(T,doc,keep,label,true);
    const source=gate.map.image;
    assert.ok(locusText.isLabelCanvas(source));
    assert.equal(source.bitmap,ordinary.map.image.bitmap);
    assert.deepEqual(source.rect,[48,19,288,28]);
    assert.deepEqual([source.width,source.height],[384,64]);
    assert.equal(source.getContext().fillStyle,ordinary.map.image.getContext().fillStyle);
    assert.equal(gate.map.minFilter,T.LinearMipmapLinearFilter);
    assert.equal(gate.map.magFilter,T.NearestFilter);
    assert.ok(gate.map.generateMipmaps && gate.map.premultiplyAlpha);
    assert.equal(gate.premultipliedAlpha,false);
    assert.equal(gate.blending,T.CustomBlending);
    assert.equal(gate.blendSrc,T.OneFactor);
    assert.equal(gate.blendDst,T.OneMinusSrcAlphaFactor);
    assert.ok(gate.transparent && gate.depthTest && !gate.depthWrite);
    assert.equal(gate.alphaTest,1/255);
    assert.equal(ordinary.map.premultiplyAlpha,false);
    assert.equal(ordinary.blending,T.NormalBlending);
    for(const material of [gate,ordinary]){material.map.dispose();material.dispose();}
  }
});

test('Canvas artwork follows only registered checkpoint beams and shares one UV panel',()=>{
  const doc=documentStub(),stage=new T.Group(),resources=new Set(),own=o=>{resources.add(o);return o;};
  const box=own(new T.BoxGeometry()),material=color=>own(new T.MeshBasicMaterial({color}));
  function block(parent,x,y,z,w,h,d,color){
    const mesh=new T.Mesh(box,material(color));
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);
    return mesh;
  }
  const attachments=[],attach=checkpointFaces(T,doc,own);
  buildCourseTerrain(T,stage,own,course,block,material,(beam,label)=>{
    attach(beam,label);
    const face=beam.children.at(-1);
    assert.ok(face.userData.checkpointLabel && face.geometry.getAttribute('uv'));
    assert.equal(face.parent,beam);
    attachments.push({beam,face,label});
  });
  assert.deepEqual(attachments.map(a=>a.label),course.checkpoints.map(p=>p.label));
  assert.equal(attachments.length,3);
  assert.equal(new Set(attachments.map(a=>a.face.geometry)).size,1);
  for(const {beam,face} of attachments){
    assert.ok(resources.has(face.geometry) && resources.has(face.material) && resources.has(face.material.map));
    assert.equal(face.geometry.index.count,6);
    assert.ok(locusText.isLabelCanvas(face.material.map.image));
    const local=face.position.clone();
    assert.ok(local.z>.5 && local.z<.52);
    beam.position.z+=91;beam.rotation.y=.39;
    stage.updateMatrixWorld(true);
    const expected=local.applyMatrix4(beam.matrixWorld);
    assert.ok(face.getWorldPosition(new T.Vector3()).distanceTo(expected)<1e-9);
    assert.ok(!face.material.depthWrite && face.material.side===T.FrontSide);
  }
  for(const resource of resources)resource.dispose();
});
