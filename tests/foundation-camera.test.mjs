import assert from 'node:assert/strict';
import test from 'node:test';
import {createRequire} from 'node:module';
import {createFoundationScene} from '../foundation/scene.js';
import {createGravyState, stepGravy, PLATE_SCALE} from '../foundation/gravy-core.js';

const THREE = createRequire(import.meta.url)('../vendor/three-r128.min.js');

function checkCircularBillboard(avatar) {
  assert.ok(avatar?.isMesh, 'foundation-avatar must be the submitted mesh');
  const {geometry, material} = avatar;
  const position = geometry.getAttribute('position');
  assert.equal(geometry.index?.count ?? position.count, 6, 'exactly two triangles');
  geometry.computeBoundingBox();
  const size = geometry.boundingBox.getSize(new THREE.Vector3());
  assert.deepEqual(size.toArray(), [32, 32, 0], 'original body diameter on a flat plane');
  assert.ok(geometry.getAttribute('uv'), 'texture coordinates');
  assert.ok(material.transparent || material.alphaTest > 0, 'corner alpha affects rendering');
  const texture = material.map;
  assert.equal(texture?.format, THREE.RGBAFormat);
  const {data, width, height} = texture.image;
  assert.ok(width >= 8 && height >= 8);
  assert.equal(data.length, 4 * width * height);
  const alpha = (u, v) => data[4 * (Math.floor(v * height) * width + Math.floor(u * width)) + 3];
  for (const [u, v] of [[.5,.5],[.5,.2],[.5,.8],[.2,.5],[.8,.5]]) {
    assert.equal(alpha(u, v), 255, 'opaque circular interior');
  }
  for (const [u, v] of [[.01,.01],[.99,.01],[.01,.99],[.99,.99]]) {
    assert.equal(alpha(u, v), 0, 'transparent corner');
  }
}

test('the circular billboard faces the completed lens and keeps the same pose through a Gravy jump', t => {
  // Exercise the real scene, lens, drawing-size path and Three matrices. Only
  // GPU submission is replaced; the capture does not represent a visual test.
  let submission, sizes;
  class CaptureRenderer {
    setPixelRatio() {}
    setSize(width, height) { sizes.push([width, height]); }
    render(scene, camera) {
      const avatar = scene.getObjectByName('foundation-avatar');
      const reference = scene.getObjectByName('ground-reference');
      submission = {avatar, camera, reference};
    }
  }
  const previous = globalThis.THREE;
  globalThis.THREE = {...THREE, WebGLRenderer:CaptureRenderer};
  t.after(() => { if (previous) globalThis.THREE = previous; else delete globalThis.THREE; });

  const configurations = [
    {width:1280, height:650, view:'follow', zoom:1, sightline:'elevated', lift:0, pitch:0, roll:0},
    {width:400, height:730, view:'close', zoom:1.6, sightline:'elevated', lift:-100, pitch:0.72, roll:0.19},
    {width:900, height:550, view:'wide', zoom:0.1, sightline:'level', lift:-50, pitch:2.1, roll:-0.45},
    {width:600, height:800, view:'follow', zoom:0.65, sightline:'shoulder', lift:25, pitch:-0.57, roll:0.32},
    {width:380, height:670, view:'first', zoom:5, sightline:'elevated', lift:0, pitch:1.44, roll:0.25},
    {width:1280, height:650, view:'follow', zoom:5, sightline:'level', lift:0, pitch:0, roll:0}
  ];
  for (const mode of configurations) {
    sizes = [];
    const canvas = {clientWidth:mode.width, clientHeight:mode.height};
    const scene = createFoundationScene(canvas);
    const state = createGravyState();
    scene.lens.select(mode.view);
    scene.lens.setZoom(mode.zoom);
    scene.height.setSightline(mode.sightline);
    scene.height.set(mode.view, mode.zoom, mode.lift);
    Object.assign(scene.eye, {lookX:620, lookZ:-815, lookPitch:mode.pitch, lookRoll:mode.roll});
    scene.draw(state);
    const {avatar, camera, reference} = submission;
    checkCircularBillboard(avatar);
    assert.ok(reference?.isGroup && reference.children.length > 0, 'authored ground reference');
    const referenceY = reference.position.y;
    assert.ok(referenceY >= 0 && referenceY < 1, 'reference sits on the ground');
    const offset = camera.position.clone().sub(avatar.position);
    const rotation = camera.quaternion.toArray();
    const projection = [...camera.projectionMatrix.elements];
    const projected = avatar.position.clone().project(camera);
    const expectedHeight = scene.height.at(mode.zoom);
    let sawAscent = false, sawApex = false, sawDescent = false, sawLanding = false;
    for (let tick = 0; tick < 80; tick++) {
      const events = tick === 0 ? [{action:'forward', down:true}, {action:'jump', down:true}] : [];
      stepGravy(state, {tick, events, basis:{rightX:815, rightZ:620, invertedPitch:Math.cos(mode.pitch) < 0}});
      scene.draw(state);
      assert.deepEqual(avatar.position.toArray(), [0, 16 - state.y / PLATE_SCALE, 0]);
      assert.ok(camera.position.clone().sub(avatar.position).distanceTo(offset) < 1e-8, mode.view + ' offset');
      assert.ok(camera.quaternion.toArray().every((value, i) => Math.abs(value - rotation[i]) < 1e-11));
      assert.deepEqual(camera.projectionMatrix.elements, projection);
      assert.equal(scene.height.at(mode.zoom), expectedHeight);
      assert.equal(avatar.visible, mode.view !== 'first' && mode.zoom < 5);
      if (avatar.visible) {
        assert.ok(Math.abs(avatar.quaternion.dot(camera.quaternion)) > 1 - 1e-12, 'billboard follows final camera roll and pitch');
        assert.ok(avatar.position.clone().project(camera).distanceTo(projected) < 1e-9);
      }
      assert.equal(reference.position.x + state.x / PLATE_SCALE, 0);
      assert.equal(reference.position.z + state.z / PLATE_SCALE, 0);
      assert.equal(reference.position.y, referenceY);
      assert.equal(camera.aspect, mode.width / mode.height);
      assert.equal(camera.fov, mode.width / mode.height < 0.85 ? 58 : 46);
      sawAscent ||= state.vy < 0;
      sawApex ||= state.vy === 0 && !state.grounded;
      sawDescent ||= state.vy > 0;
      sawLanding ||= sawDescent && state.grounded;
    }
    assert.ok(sawAscent && sawApex && sawDescent && sawLanding);
    assert.deepEqual(sizes, [[mode.width, mode.height]]);
    // Cross former grid boundaries in both directions to catch modulo wrapping.
    for (const [x, z] of [[127, -127], [129, -129], [-129, 129]]) {
      scene.draw({...state, x:x * PLATE_SCALE, z:z * PLATE_SCALE});
      assert.deepEqual(reference.position.toArray(), [-x, referenceY, -z]);
    }
    canvas.clientHeight -= 50;
    scene.draw(state);
    assert.equal(camera.aspect, mode.width / (mode.height - 50));
    assert.deepEqual(sizes.at(-1), [mode.width, mode.height - 50]);
  }
});
