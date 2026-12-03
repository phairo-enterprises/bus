import {createAvatarSurface} from './avatar-surface.js';
import {createKilnreachLandmark} from './hollow-soul-landmarks.js';
import {kilnreachForecourtSource} from './kilnreach-forecourt-source.js';
import {kilnreachApproachFloor} from './kilnreach-approach-source.js';
import {createNeutralIKRig} from './hollow-soul-assets/neutral-ik-rig.mjs';

// This stage borrows the courtyard's WebGL renderer. The campaign owns all
// coordinates and interactions. Rendering never advances a save or the court.
export function createHollowSoulStage(T, renderer) {
  const scene = new T.Scene();
  const room = new T.Group();
  scene.add(room);
  scene.background = new T.Color(0x233431);
  scene.fog = new T.FogExp2(0x63786e, .005);
  const sky = new T.HemisphereLight(0xffefd1, 0x53796d, 1.17);
  const sun = new T.DirectionalLight(0xffdb9e, 1.05);
  sun.position.set(-30, 66, 25);
  scene.add(sky, sun);
  const camera = new T.OrthographicCamera(-60, 60, 50, -50, .1, 600);
  const box = new T.BoxGeometry(1, 1, 1);
  const colors = new Map();
  function material(color) {
    if (!colors.has(color)) colors.set(color, new T.MeshLambertMaterial({color}));
    return colors.get(color);
  }
  function block(x, y, z, w, h, d, color) {
    const mesh = new T.Mesh(box, material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    room.add(mesh);
  }
  const rig = createNeutralIKRig(T);
  const hero = rig.group;
  hero.scale.setScalar(2);
  scene.add(hero);
  const portrait = createAvatarSurface(T, renderer, hero, {
    bodyHeight:1.83, frameHeight:2.4, lights:[sky,sun]
  });
  scene.add(portrait.object);
  const shadow = new T.Mesh(new T.CircleGeometry(.86, 16),
    new T.MeshBasicMaterial({color:0x3c504b}));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const labelResources = [];
  const labels = [];
  const floors = new Map();
  let roomKey, minX, maxY, unit, spanX, spanZ;
  const worldX = x => (x - minX) * unit - spanX / 2;
  const worldZ = y => (maxY - y) * unit - spanZ / 2;

  function addLabel(mark, x, z) {
    const image = document.createElement('canvas');
    const c = image.getContext('2d');
    if (!c) return;
    const face = '600 28px system-ui, sans-serif';
    c.font = face;
    image.width = Math.ceil(c.measureText(mark.label).width) + 28;
    image.height = 44;
    c.font = face;
    c.fillStyle = '#172922';
    c.fillRect(0, 0, image.width, image.height);
    c.fillStyle = mark.id === 'brin' ? '#93e6ce' : '#e1b676';
    c.fillRect(0, image.height - 3, image.width, 3);
    c.fillStyle = '#fff2db';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(mark.label, image.width / 2, 21);
    const map = new T.CanvasTexture(image);
    map.minFilter = T.LinearFilter;
    map.generateMipmaps = false;
    const ink = new T.SpriteMaterial({map, depthTest:false, depthWrite:false, fog:false});
    labelResources.push(map, ink);
    const sprite = new T.Sprite(ink);
    sprite.renderOrder = 10;
    sprite.position.set(x, 8.5, z);
    room.add(sprite);
    labels.push({mark, sprite, ratio:image.width / image.height});
  }

  function clearRoom() {
    room.clear();
    for (const resource of labelResources) resource.dispose();
    labelResources.length = 0;
    labels.length = 0;
  }
  function build(view) {
    clearRoom();
    const b = view.bounds;
    minX = b.minX;
    maxY = b.maxY;
    unit = 100 / Math.max(b.maxX - b.minX, b.maxY - b.minY, 1);
    spanX = (b.maxX - b.minX) * unit;
    spanZ = (b.maxY - b.minY) * unit;
    block(0,-3.5,0,420,2,330,0x344942);
    const floor = view.room === kilnreachApproachFloor.objectId ?
      kilnreachApproachFloor : kilnreachForecourtSource.historical.floor;
    if (view.room === floor.objectId) {
      if (!floors.has(floor.id)) {
        const mesh = new T.BufferGeometry();
        mesh.setAttribute('position', new T.Float32BufferAttribute(floor.vertices.flat(),3));
        mesh.setIndex(floor.triangles);
        mesh.computeVertexNormals();
        floors.set(floor.id,mesh);
      }
      const tile = new T.Mesh(floors.get(floor.id),material(0x566b6e));
      const [offsetX,offsetY] = floor.transform.offset;
      // floor vertices already have the historical display offset applied;
      // anchors and avatar are source-plane positions. Map both to MAX once.
      tile.position.set(worldX(-offsetX),0,worldZ(-offsetY));
      tile.scale.set(unit,unit,-unit);
      room.add(tile);
    }
    // The stone thresholds and edge courses delineate the authored walkable
    // bounds. The packing sheds and retaining wall sit beyond those bounds.
    const back = -spanZ / 2;
    for (const side of [-1,1]) {
      block(0,.035, side * (spanZ / 2 - .55),spanX,.07,1.1,0xb39b73);
    }
    for (let x = -spanX / 2 + 9; x < spanX / 2; x += 9) {
      block(x,.025,0,.09,.05,spanZ,0x4c594e);
    }
    block(0,2,back-4,spanX+16,6,3,0x536558);
    if (view.room === 'starter:K0') {
      // The cart tracks run past the loading bays without obscuring the
      // work notice, Brin or the campaign's accepted interaction positions.
      for (const x of [26.5,29.5]) {
        block(x,.035,0,.22,.07,spanZ-3,0x534f43);
      }
      for (let z = -spanZ/2+5; z < spanZ/2; z += 5) {
        block(28,.025,z,4.6,.05,.45,0x626758);
      }
      for (const [x,w,h] of [[-29,27,12], [3,22,16], [29,20,10]]) {
        block(x,h/2-2,back-12,w,h,12,0x776d54);
        block(x,h-1.7,back-12,w+2,1.2,14,0x4e5c52);
        block(x,2.4,back-5.95,w*.38,7,.3,0x37493e);
        block(x-w*.32,h*.56,back-5.9,2.2,2,.35,0xd2ac6e);
      }
    }
    for (const mark of view.landmarks || []) {
      if (!Number.isFinite(mark.x) || !Number.isFinite(mark.y)) continue;
      const x = worldX(mark.x), z = worldZ(mark.y);
      const model = createKilnreachLandmark(T, mark, {box, material});
      model.position.set(x, 0, z);
      room.add(model);
      if (mark.label) addLabel(mark, x, z);
    }
  }

  const pin = new T.Vector3();
  function placeLabels(view, height) {
    const available = [];
    for (const label of labels) {
      label.sprite.visible = false;
      const {mark} = label;
      const goal = !view.boardRead ? 'board' : !view.metBrin ? 'brin' : '';
      const priority = mark.id === goal ? -1000 : 0;
      available.push({label, priority:priority + Math.hypot(mark.x-view.avatar.x,mark.y-view.avatar.y)});
    }
    available.sort((a,b) => a.priority - b.priority);
    const placed = [];
    for (const {label} of available) {
      const {sprite,ratio} = label;
      const size = (camera.top-camera.bottom) * Math.min(23,height*.046) / height;
      sprite.scale.set(size*ratio,size,1);
      pin.copy(sprite.position).project(camera);
      if (Math.abs(pin.x) > .94 || Math.abs(pin.y) > .92) continue;
      const halfW = size*ratio/(camera.right-camera.left);
      const halfH = size/(camera.top-camera.bottom);
      if (placed.some(p => Math.abs(pin.x-p.x) < halfW+p.w+.018 && Math.abs(pin.y-p.y) < halfH+p.h+.015)) continue;
      sprite.visible = true;
      placed.push({x:pin.x,y:pin.y,w:halfW,h:halfH});
      if (placed.length === 4) break;
    }
  }
  function draw(view, width, height) {
    const {bounds,avatar} = view;
    if (!bounds || !avatar || !width || !height) return;
    const key = JSON.stringify([view.room,bounds,view.landmarks]);
    if (key !== roomKey) { build(view); roomKey = key; }
    const x = worldX(avatar.x), z = worldZ(avatar.y);
    hero.position.set(x,.08,z);
    // The wire's yaw zero faces +v. World X follows u, and world Z opposes v.
    rig.update({heading:Math.PI - (Number.isFinite(avatar.facing) ? avatar.facing : 0)});
    shadow.position.set(x,.09,z);
    const aspect = width / height;
    const vertical = Math.max(38, Math.min(82, 94 / aspect));
    camera.top = vertical / 2;
    camera.bottom = -camera.top;
    camera.right = camera.top * aspect;
    camera.left = -camera.right;
    const focusX = Math.abs(x) < 1 ? 0 : x * (aspect < 1 ? .87 : .58);
    const focusZ = z * .64 + vertical * .12;
    camera.position.set(focusX,56,focusZ+99);
    camera.lookAt(focusX,0,focusZ);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    portrait.update(camera, hero.rotation.y);
    placeLabels(view, height);
    renderer.render(scene, camera);
  }
  function dispose() {
    clearRoom();
    portrait.dispose();
    rig.dispose();
    shadow.geometry.dispose();
    shadow.material.dispose();
    box.dispose();
    for (const geometry of floors.values()) geometry.dispose();
    for (const value of colors.values()) value.dispose();
  }
  return {draw, dispose};
}
