import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {createPinVisibilitySelector} from '../plate/pin-visibility.js';
import {PIN_REACH_MAX} from '../plate/pin-range.js';
import {cabinetHologram} from '../plate/cabinet-hologram.js';
import {addHollowSoulFloor, projectHollowSoulFloor} from '../plate/hollow-soul-floor.js';

const T = createRequire(import.meta.url)('../vendor/three-r128.min.js');
const paint = new T.MeshBasicMaterial({side: T.DoubleSide});
const eye = {type: 'directional', position: {x: 0, y: 16, z: 0}, yaw: 0};
const remoteLocal = {...eye, position: {x: 30000, y: 16, z: 0}};

test('pin reach limits the broad-phase query and clips the admitted primitive', () => {
  const line = new T.LineSegments(new T.BufferGeometry().setFromPoints([
    new T.Vector3(0, 16, 1), new T.Vector3(0, 16, 9000)
  ]), new T.LineBasicMaterial());
  const {queryGeometry, queries} = source(line);
  const select = createPinVisibilitySelector(T);
  function limit(map, reach, expected) {
    queries.length = 0;
    const parts = select({map, pins:[{...eye, reach}], queryGeometry});
    assert.equal(queries.length, 1);
    assert.equal(queries[0].max.z, expected);
    assert.ok(parts.length);
    const end = Math.max(...parts.flatMap(part => part.points.map(p => p.z)));
    assert.ok(Math.abs(end - expected) < 1e-8);
  }
  limit({}, 90, 90);
  limit({}, 1e9, PIN_REACH_MAX);
  limit({room:{width:20, depth:10}}, 1e9, 9);
});

test('separated point pins exclude the gap even on a shared crossing primitive', () => {
  const root = new T.Group();
  const first = {...eye, type:'point', position:{x:-80, y:16, z:0}, reach:30};
  const last = {...first, position:{x:80, y:16, z:0}};
  const gap = marker(root, 0, 17, 1);
  const line = new T.LineSegments(new T.BufferGeometry().setFromPoints([
    new T.Vector3(-150, 16, 1), new T.Vector3(150, 16, 1)
  ]), new T.LineBasicMaterial());
  root.add(line);
  const {queryGeometry, queries} = source(root);
  const fragments = createPinVisibilitySelector(T)({map:{}, pins:[first, last], queryGeometry});
  assert.ok(queries.every(box=>!box.containsPoint(gap.position)));
  assert.ok(fragments.every(f=>f.mesh === line));
  const left=fragments.filter(f=>f.points.every(p=>p.x < 0));
  const right=fragments.filter(f=>f.points.every(p=>p.x > 0));
  assert.ok(left.length && right.length);
  assert.equal(left.length + right.length, fragments.length);
  for(const fragment of fragments) for(const p of fragment.points){
    assert.ok(Math.min(Math.abs(p.x + 80), Math.abs(p.x - 80)) <= 30);
  }
});

test('persistent pin reuses a stationary bearing and invalidates when an occluder changes', () => {
  const root = new T.Group();
  const target = marker(root, 0, 16, 40);
  const wall = new T.Mesh(new T.PlaneGeometry(20, 20), paint);
  wall.position.set(60, 16, 20);
  root.add(wall);
  const select = createPinVisibilitySelector(T);
  const map = {}, metrics = {};
  let revision = 0;
  let index = source(root);
  const read = local => select({map, local, pins:[eye], metrics,
    queryGeometry:index.queryGeometry, revisionFor:()=>revision
  });
  assert.ok(read(remoteLocal).some(part => part.mesh === target));
  assert.equal(metrics.reusedBearings, 0);
  assert.ok(read({...remoteLocal, position:{x:31000, y:16, z:0}}).some(part => part.mesh === target));
  assert.equal(metrics.reusedBearings, 1);
  wall.position.x = 0;
  index = source(root);
  revision++;
  assert.ok(!read(remoteLocal).some(part => part.mesh === target));
  assert.equal(metrics.reusedBearings, 0);
});

test('an opaque material group blocks its own target while the adjacent transparent group transmits', () => {
  const positions = [];
  for (const x of [-5, 5]) {
    positions.push(x-4,12,15, x+4,12,15, x+4,20,15, x-4,12,15, x+4,20,15, x-4,20,15);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.addGroup(0,6,0);
  geometry.addGroup(6,6,1);
  const glass = new T.MeshBasicMaterial({side:T.DoubleSide,transparent:true,opacity:.35});
  const wall = new T.Mesh(geometry,[paint,glass]);
  const scene = new T.Group();
  scene.add(wall);
  const behindWall = marker(scene,-10,16,30), behindGlass = marker(scene,10,16,30);
  const select = createPinVisibilitySelector(T);
  const queryGeometry = () => scene.children.flatMap(mesh=>cabinetHologram(mesh,1,Infinity,T,true).parts);
  function read() {return select({map:{},pins:[eye],queryGeometry});}
  const fragments = read();
  assert.ok(!fragments.some(f=>f.mesh === behindWall));
  assert.ok(fragments.some(f=>f.mesh === behindGlass));
  assert.ok(fragments.some(f=>f.mesh === wall && f.material === glass && f.primitive >= 2));
  geometry.setDrawRange(6,6);
  const partial = read();
  assert.ok(partial.some(f=>f.mesh === behindWall));
  assert.ok(!partial.some(f=>f.mesh === wall && f.material === paint));
});

// The host indexes source parts once and supplies candidates in plate world units.
function source(root) {
  const {parts} = cabinetHologram(root, 1, Infinity, T);
  const entries = parts.map(part => ({part, bounds: new T.Box3().setFromPoints(part.vertices)}));
  const queries = [];
  function queryGeometry(box) {
    queries.push(box.clone());
    return entries.filter(entry => box.intersectsBox(entry.bounds)).map(entry => entry.part);
  }
  return {queryGeometry, queries};
}

function marker(root, x, y, z) {
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), paint);
  mesh.position.set(x, y, z);
  root.add(mesh);
  return mesh;
}

test('an empty or disabled pin list queries only the faint immediate-local footprint', () => {
  const root = new T.Group();
  const near = marker(root, 0, 16, 3);
  const distant = marker(root, 100, 16, 200);
  const geometry = new T.BufferGeometry().setFromPoints([
    new T.Vector3(2, 16, 1), new T.Vector3(2, 16, 900)
  ]);
  const line = new T.LineSegments(geometry, new T.LineBasicMaterial());
  root.add(line);
  const {queryGeometry, queries} = source(root);
  const select = createPinVisibilitySelector(T);
  for (const pins of [[], [{...eye, enabled: false}]]) {
    queries.length = 0;
    const fragments = select({map: {}, local: eye, localExtent: 8, pins, queryGeometry});
    assert.ok(queries.length > 0);
    assert.ok(queries.every(box => box.max.z <= 8 && box.min.z >= -8));
    assert.deepEqual(new Set(fragments.map(f => f.mesh)), new Set([near, line]));
    assert.ok(fragments.every(f => f.layer === 'local' && f.opacityScale === .05));
    assert.ok(fragments.every(f => f.points.every(p => p.z <= 8 + 1e-8)));
    assert.ok(queries.every(box => !box.containsPoint(distant.position)));
  }
  const bright = select({map: {}, local: eye, localExtent: 8, pins: [{...eye, reach:256}], queryGeometry});
  assert.deepEqual(new Set(bright.map(f => f.mesh)), new Set([near, line, distant]));
  assert.ok(bright.every(f => f.layer === 'pin' && f.opacityScale === 1));
});

test('directional and point pins preserve the authored Hollow Soul entrance ledge and its shadow', () => {
  // The projected starter:K0 floor and dimensions also drive the PR 70 room-ledge regression.
  const floorMesh = projectHollowSoulFloor('starter:K0', {minX: 200, maxY: 150}, 2, 20);
  const room = {width: 600, depth: 400, floor: 20, floorMesh};
  const root = new T.Group();
  addHollowSoulFloor(T, root, resource => resource, room, () => paint);
  const floor = root.children[0];
  const front = marker(root, 64, -15, 60);
  const rear = marker(root, 64, -15, 36);
  const buried = marker(root, 64, -40, 52);
  const beyondLedge = marker(root, 64, -30, 248);
  const pin = {...eye, position: {x: 64, y: -4, z: 48}, reach:256};
  const {queryGeometry} = source(root);
  const select = createPinVisibilitySelector(T);
  function visible(view) {
    const fragments = select({map: {room}, local: remoteLocal, pins: [view], queryGeometry});
    assert.ok(fragments.every(f => f.layer === 'pin' && f.opacityScale === 1));
    return new Set(fragments.map(f => f.mesh));
  }
  assert.deepEqual(visible(pin), new Set([floor, front, beyondLedge]));
  assert.deepEqual(visible({...pin, yaw: Math.PI}), new Set([floor, rear]));
  const around = visible({...pin, type: 'point'});
  assert.deepEqual(around, new Set([floor, front, rear, beyondLedge]));
  assert.ok(!around.has(buried));
});

test('overlapping bearings clip the threshold once and preserve UVs at each cut', () => {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute([-8, 15, -8, 8, 15, -8, 0, 15, 8], 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, .5, 1], 2));
  const threshold = new T.Mesh(geometry, paint);
  const {queryGeometry} = source(threshold);
  const select = createPinVisibilitySelector(T);
  function area(pins) {
    const fragments = select({map: {}, local: remoteLocal, pins, queryGeometry});
    let total = 0;
    for (const {mesh, primitive, layer, points} of fragments) {
      assert.equal(mesh, threshold);
      assert.equal(primitive, 0);
      assert.equal(layer, 'pin');
      assert.ok(points.length >= 3);
      let twiceArea = 0;
      for (const [i, a] of points.entries()) {
        const b = points[(i + 1) % points.length];
        twiceArea += a.x * b.z - a.z * b.x;
        assert.ok(Math.abs(a.u - (a.x + 8) / 16) < 1e-7);
        assert.ok(Math.abs(a.v - (a.z + 8) / 16) < 1e-7);
      }
      total += Math.abs(twiceArea) / 2;
    }
    return total;
  }
  const east = {...eye, yaw: Math.PI / 2};
  const rear = {...eye, yaw: Math.PI};
  for (const [pins, expected] of [[[eye], 32], [[eye, eye], 32], [[eye, east], 80],
    [[east, eye], 80], [[eye, rear], 128], [[{...eye, type: 'point'}], 128]]) {
    assert.ok(Math.abs(area(pins) - expected) < 1e-7);
  }
});

test('an opaque doorway clips the visible cross-section from the pin position', () => {
  const root = new T.Group();
  for (const x of [-13.5, 13.5]) {
    const wall = new T.Mesh(new T.PlaneGeometry(23, 56), paint);
    wall.position.set(x, 16, 20);
    root.add(wall);
  }
  const geometry = new T.BufferGeometry().setFromPoints([
    new T.Vector3(-14, 16, 40), new T.Vector3(14, 16, 40)
  ]);
  const crossSection = new T.LineSegments(geometry, new T.LineBasicMaterial());
  root.add(crossSection);
  const {queryGeometry} = source(root);
  const select = createPinVisibilitySelector(T);
  function spans(pin) {
    const rows = select({map: {}, local: remoteLocal, pins: [pin], queryGeometry});
    return rows.filter(f => f.mesh === crossSection).map(f => f.points.map(p => p.x));
  }
  for (const [pin, extent] of [[eye, 4], [{...eye, type: 'point'}, 4],
    [{...eye, position: {x: 0, y: 16, z: 24}}, 14]]) {
    const segments = spans(pin);
    assert.ok(segments.length > 0);
    assert.ok(Math.abs(Math.min(...segments.flat()) + extent) < 1e-6);
    assert.ok(Math.abs(Math.max(...segments.flat()) - extent) < 1e-6);
    const length = segments.reduce((sum, [a, b]) => sum + Math.abs(a - b), 0);
    assert.ok(Math.abs(length - 2 * extent) < 1e-6);
  }
});
