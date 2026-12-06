const field = 0x193734, rail = 0x376047, phosphor = 0x89ff9b, ink = 0xf8c975;
const hillHeight = 88;

function layout({floor, block, point}) {
  floor('west-bank', 0, 0, 280, 860, 0, field);
  floor('north-track', 280, 0, 560, 190, 0, field);
  floor('periscope-ramp', 840, 0, 210, 190, 0, rail, hillHeight);
  floor('sighting-deck', 1050, 0, 240, 590, hillHeight, field);
  floor('south-ramp', 1050, 590, 240, 150, hillHeight, rail, 0, -hillHeight);
  floor('timing-field', 280, 740, 1010, 160, 0, field);
  floor('far-bank', 1290, 740, 260, 160, 0, rail);
  floor('pyramid-island', 394, 292, 404, 340, 0, field);
  block('gate-pylon', 'north-pylon', 1240, 752, 16, 16, 0, 86, phosphor);
  block('gate-pylon', 'south-pylon', 1240, 886, 16, 16, 0, 86, phosphor);
  point('spawn', 130, 0, 640);
  point('westEcho', 130, 0, 404);
  point('northEcho', 604, 0, 102);
  point('scope', 1160, hillHeight, 394);
  point('pyramid', 596, 0, 462);
  point('approach', 1020, 0, 821);
  point('gate', 1240, 0, 821);
  point('cleared', 1294, 0, 821);
  point('portal', 1460, 0, 821);
}

const sweepPeriod = 300;
function sweepOffset(tick) {
  return 150 * Math.sin(2 * Math.PI * tick / sweepPeriod);
}
function near(body, point, radius) {
  return body.grounded && Math.abs(body.y - point.y) < 12 &&
    Math.hypot(body.x - point.x, body.z - point.z) < radius;
}
function createRun(p) {
  const echoes = [p.westEcho, p.northEcho, p.scope];
  let acquired = 0, tick = 0, approached = false;
  function target(stage) {
    if (stage === 0) return echoes[Math.min(2, acquired)];
    if (stage === 1) return approached ? p.gate : p.approach;
    return p.portal;
  }
  function advance(stage, from, to) {
    tick = (tick + 1) % sweepPeriod;
    if (stage === 0) {
      if (!near(to, target(stage), 41)) return;
      acquired++;
      if (acquired === 1) return {checkpoint:p.westEcho, notice:'A second blip blinks beyond the north face of the pyramid.'};
      if (acquired === 2) return {checkpoint:p.northEcho, notice:'Two ends of one tape. Sight along the brass crosshair on the raised east bank.'};
      return {finish:p.scope, notice:'The mountain gets lane 1. Descend the south ramp, roll back to the staging stripe, then cross east with the green sweep.'};
    }
    if (stage !== 1) return;
    if (!approached && near(to, p.approach, 42)) {
      approached = true;
      return {checkpoint:p.approach, notice:'Watch the moving green bar between the pylons. Cross beside the bar to enter the date.'};
    }
    if (!approached || !to.grounded || from.x >= p.gate.x || to.x < p.gate.x) return;
    const fraction = (p.gate.x - from.x) / (to.x - from.x);
    const z = from.z + (to.z - from.z) * fraction - p.gate.z;
    const y = from.y + (to.y - from.y) * fraction;
    if (Math.abs(y - p.gate.y) >= 12 || Math.abs(z) > 57) return;
    if (Math.abs(z - sweepOffset(tick - 1 + fraction)) <= 30)
      return {finish:p.cleared, notice:'The sweep prints 1980 after the crossing. The hole in the tape points toward the next star field.'};
    return {notice:'Blank tape. Roll west of the pylons and cross east again beside the green bar.'};
  }
  function view() {
    return {battlezoneEcho:acquired, battlezoneSweep:sweepOffset(tick)};
  }
  return {advance, target, view};
}

function beam(form, start, end, width, color) {
  const [x,y,z] = start, [dx,dy,dz] = end.map((n,i) => n-start[i]);
  const length = Math.hypot(dx,dy,dz);
  form('box', x+dx/2, y+dy/2, z+dz/2, length, width, width, color,
    0, Math.atan2(-dz,dx), Math.asin(dy/length));
}
function buildScene(model, parent, p) {
  model(parent, 'bz-vector-pyramid', p.pyramid, form => {
    const base = [[-172,4,-130],[172,4,-130],[172,4,130],[-172,4,130]];
    base.forEach((corner, i) => {
      beam(form, corner, base[(i+1)%base.length], 6, phosphor);
      beam(form, corner, [0,218,0], 6, phosphor);
    });
    // These two half-tapes sit at different depths. Their ends project
    // onto the same point when seen westward through the scope.
    beam(form, [110,170,-130], [110,170,-68], 5, ink);
    beam(form, [-86,170,-68], [-86,170,30], 5, ink);
  });
  const blips = [p.westEcho,p.northEcho].map((point,i) =>
    model(parent,'bz-echo-'+i,point,form => {
      form('ring',0,3,0,62,62,12,phosphor,Math.PI/2);
      form('box',0,12,0,10,20,10,ink);
    }));
  for (const blip of blips) blip.userData.bonusMotion = true;
  model(parent, 'bz-periscope', p.scope, form => {
    for (const side of [-1,1]) {
      form('box',-28,48,side*41,6,96,6,phosphor);
      form('box',-28,82,side*28,5,3,27,ink);
    }
    form('box',-28,94,0,6,5,87,phosphor);
    form('box',-28,82,0,5,18,3,ink);
  });
  model(parent, 'bz-staging-stripe', p.approach, form => {
    for (const z of [-30,0,30]) form('box',0,2,z,28,3,12,ink);
  });
  const sweep = model(parent, 'bz-sweep', p.gate, form => {
    form('box',0,4,0,18,7,59,phosphor);
    form('box',0,22,0,6,36,6,phosphor);
  });
  sweep.userData.bonusMotion = true;
  return run => {
    sweep.position.z = p.gate.z + (run.battlezoneSweep ?? 0);
    sweep.visible = run.stage === 1;
    blips.forEach((blip,i) => { blip.visible = (run.battlezoneEcho ?? 0) === i; });
  };
}
export const battlezone = {
  layout, createRun, buildScene, cameras:['scope','gate'],
  props:[
    {key:'vector-pyramid',label:'Wireframe pyramid',point:'pyramid',meshes:['bz-vector-pyramid']},
    {key:'west-echo',label:'West radar blip',point:'westEcho',meshes:['bz-echo-0']},
    {key:'north-echo',label:'North radar blip',point:'northEcho',meshes:['bz-echo-1']},
    {key:'scope',label:'Periscope crosshair',point:'scope',meshes:['bz-periscope']},
    {key:'staging-stripe',label:'Timing approach',point:'approach',meshes:['bz-staging-stripe']},
    {group:'pickups',key:'radar-sweep',label:'Crossing timestamp',point:'gate',meshes:['bz-sweep']}
  ]
};
