// Native campaign positions belong to the caller. Every model is centered on
// its landmark, with the floor at local y=0 and a standing adult about 3 high.
export function createKilnreachLandmark(THREE, landmark, resources) {
  const root = new THREE.Group();
  root.name = landmark.label || landmark.id;
  root.userData.landmarkId = landmark.id;
  const model = new THREE.Group();
  root.add(model);

  const iron = 0x353e3c, dark = 0x222d2e, steel = 0x89948a;
  const oak = 0x875a3c, wood = 0xb78050, walnut = 0x594432;
  const rust = 0xac5f42, brick = 0xc9865c, mortar = 0x73695b;
  const brass = 0xd5a45c, paper = 0xeee0b5, ink = 0x74634d;
  const up = new THREE.Vector3(0, 1, 0);

  function block(color, x, y, z, width, height, depth) {
    const mesh = new THREE.Mesh(resources.box, resources.material(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    model.add(mesh);
    return mesh;
  }

  function bar(color, a, b, width, depth = width) {
    const direction = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const length = direction.length();
    const mesh = block(color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2, width, length, depth);
    mesh.quaternion.setFromUnitVectors(up, direction.normalize());
    return mesh;
  }

  function wheel(x, z, radius, thickness) {
    // Eight flat rim facets keep both the opening and the spoke pattern
    // readable. All facets reuse the renderer's unit box and material cache.
    const y = radius * (Math.cos(Math.PI / 8) + .115);
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      const b = a + Math.PI / 4;
      bar(dark, [x + Math.sin(a) * radius, y + Math.cos(a) * radius, z],
        [x + Math.sin(b) * radius, y + Math.cos(b) * radius, z], radius * .23, thickness);
    }
    for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
      const dx = Math.cos(angle) * radius * .84, dy = Math.sin(angle) * radius * .84;
      bar(steel, [x - dx, y - dy, z], [x + dx, y + dy, z], radius * .11, thickness * .72);
    }
    block(brass, x, y, z, radius * .26, radius * .26, thickness * 1.18);
  }

  function notice() {
    for (const x of [-1.5, 1.5]) {
      block(mortar, x, .16, 0, .72, .32, .78);
      block(walnut, x, 1.97, 0, .27, 3.45, .35);
    }
    block(walnut, 0, 2.47, 0, 3.55, 1.92, .26);
    for (let i = 0; i < 4; i++) block(i % 2 ? oak : wood, 0, 1.81 + i * .44, .15, 3.38, .40, .1);
    block(iron, 0, 3.55, 0, 3.98, .17, .82);
    block(rust, 0, 3.66, .03, 3.77, .1, .73);
    const sheet = block(paper, -.43, 2.52, .25, 1.25, 1.38, .07);
    sheet.rotation.z = -.025;
    block(ink, -.45, 2.78, .30, .82, .11, .045);
    block(ink, -.51, 2.44, .30, .71, .065, .045);
    block(ink, -.61, 2.24, .30, .50, .065, .045);
    block(brass, -.44, 3.08, .31, .16, .14, .07);
    const docket = block(0xd4bd8f, .75, 2.32, .25, .62, .79, .07);
    docket.rotation.z = -.16;
    block(rust, .73, 2.53, .31, .24, .17, .04);
    bar(iron, [-1.53, 1.64, -.19], [1.53, 3.31, -.19], .16, .12);
  }

  function brin() {
    const trousers = 0x454d49, coat = 0x9a643e, cuff = 0xbf8651, skin = 0xc99770;
    for (const [x, z] of [[-.33, .12], [.33, -.16]]) {
      block(dark, x, .17, z + .12, .51, .34, .83);
      block(trousers, x, .76, z, .43, 1.04, .47);
    }
    block(coat, 0, 1.65, -.02, 1.18, .98, .67);
    block(walnut, 0, 1.27, -.01, 1.13, .16, .70);
    block(0x55716a, -.06, 1.84, .34, .43, .56, .09);
    bar(coat, [-.59, 1.99, 0], [-.74, 1.48, .12], .36, .43);
    bar(cuff, [.55, 2.01, .02], [.71, 1.66, .26], .35, .42);
    bar(skin, [.71, 1.67, .24], [.48, 1.76, .54], .24, .23);
    block(skin, -.74, 1.36, .12, .25, .27, .28);
    block(skin, 0, 2.43, .035, .68, .69, .61);
    block(0x625647, 0, 2.26, .335, .55, .18, .08);
    block(iron, 0, 2.81, -.035, .79, .24, .72);
    block(0x5c6961, .04, 2.75, .28, .88, .11, .45);
    const manifest = block(paper, .45, 1.77, .57, .48, .30, .055);
    manifest.rotation.z = -.17;
    model.rotation.y = -.24;
  }

  function bike() {
    wheel(-1.48, 0, .76, .40);
    wheel(1.53, 0, .76, .40);
    bar(iron, [-1.47, .79, 0], [.1, .72, 0], .16, .31);
    bar(rust, [-1.46, .80, 0], [-.61, 1.63, 0], .18, .31);
    bar(iron, [-.64, 1.56, 0], [.17, .72, 0], .19, .34);
    bar(rust, [.15, .75, 0], [.88, 1.72, 0], .2, .32);
    bar(iron, [-.65, 1.56, 0], [.93, 1.67, 0], .24, .38);
    for (const z of [-.23, .23]) bar(steel, [1.51, .79, z], [.91, 1.84, z], .12, .12);
    block(walnut, -.58, 1.72, 0, .92, .23, .63);
    block(0xaf7146, .31, 1.61, 0, .93, .36, .59);
    block(iron, .01, 1.12, 0, .69, .43, .59);
    block(brass, 1.13, 1.83, .015, .31, .29, .33);
    bar(steel, [.88, 1.77, 0], [.61, 2.13, 0], .13);
    block(dark, .64, 2.13, 0, .18, .16, 1.08);
    bar(steel, [-.07, .80, .25], [-.26, .07, .62], .09);
    model.rotation.y = -.36;
  }

  function cupboard() {
    block(iron, 0, .15, 0, 2.02, .30, 1.32);
    block(oak, 0, 1.17, 0, 1.93, 1.82, 1.14);
    block(walnut, 0, 2.15, 0, 2.17, .18, 1.34);
    block(wood, -.30, 1.17, .60, 1.09, 1.54, .12);
    block(wood, .57, 1.17, .60, .54, 1.54, .12);
    for (const y of [.60, 1.64]) block(iron, -.74, y, .69, .34, .11, .08);
    block(iron, .21, 1.30, .73, .55, .16, .13);
    block(brass, .36, 1.28, .81, .16, .26, .10);
    bar(0xc7b385, [.08, 1.22, .74], [.20, .87, .76], .065);
  }

  function cart() {
    for (const z of [-.83, .83]) wheel(-.27, z, .56, .17);
    block(walnut, -.11, .76, 0, 2.53, .20, 1.56);
    for (const z of [-.72, .72]) {
      block(wood, -.10, 1.03, z, 2.55, .41, .13);
      bar(oak, [.88, .84, z], [2.12, 1.34, z], .14);
    }
    for (const x of [-1.31, 1.10]) block(oak, x, 1.04, 0, .13, .43, 1.48);
    block(iron, .91, .40, 0, .18, .79, .19);
    block(0xa0937b, -.46, .98, 0, 1.34, .18, .98);
    for (const x of [-.83, -.35]) for (const z of [-.24, .24]) block(0xcda784, x, 1.13, z, .36, .17, .31);
    const ticket = block(paper, .55, 1.30, .72, .55, .36, .07);
    ticket.rotation.z = -.10;
    model.rotation.y = .24;
  }

  function crossing() {
    for (const x of [-2.42, 2.42]) {
      block(mortar, x, .23, 0, 1.05, .46, 1.23);
      block(brick, x, 1.97, 0, .69, 3.02, .83);
      for (const y of [1.01, 2.79]) block(rust, x, y, 0, .77, .17, .92);
      block(mortar, x, 3.59, 0, .96, .30, 1.06);
    }
    block(iron, 0, 3.91, 0, 5.65, .35, .78);
    block(rust, 0, 4.16, 0, 5.91, .15, .93);
    for (const x of [-2.02, 2.02]) block(brass, x, 3.90, .42, .26, .22, .08);
    block(0x9d9480, 0, .045, 0, 4.12, .09, .74);
  }

  function blueDoor() {
    block(mortar, 0, .12, 0, 2.85, .24, 1.16);
    block(walnut, 0, 1.91, -.03, 2.54, 3.50, .45);
    for (let i=0; i<4; i++) block(i%2 ? 0x496e82 : 0x547f92, -.76+i*.51, 1.79, .22, .48, 3.10, .15);
    block(iron, 0, 3.54, .03, 2.79, .20, .64);
    block(brass, .76, 1.69, .34, .19, .24, .12);
  }

  switch (landmark.id) {
    case 'board': case 'archive-notice': notice(); break;
    case 'brin': brin(); break;
    case 'recovery-own-bike': bike(); break;
    case 'kiln-latch': cupboard(); break;
    case 'kiln-ticket': cart(); break;
    case 'highfold-blue-door': blueDoor(); break;
    default:
      if (landmark.id.includes(':')) crossing();
      else {
        // Unillustrated native fixtures retain a modest survey post at their
        // true location; the renderer supplies their actual projection label.
        block(mortar, 0, .15, 0, 1.10, .30, .88);
        block(iron, 0, .91, 0, .43, 1.24, .43);
        block(brass, 0, 1.59, 0, .74, .16, .66);
      }
  }
  return root;
}
