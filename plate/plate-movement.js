// Coordinates use sixteenth-pixels. The simulation advances exactly 120 times
// per second. Its only pose-writing primitive accepts absolute integer positions.
export const PLATE_SCALE = 16;
export const PLATE_HZ = 120;
const scale = PLATE_SCALE;
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

// Movement programs consist of data and a small, fixed instruction vocabulary.
// A different game can install a new validated program without modifying the body.
export const MOVEMENT_COMPONENTS = Object.freeze({
  runner: {id:'runner', name:'Plate Runner', script:[
    ['stride', 44], ['leap', 106], ['gravity', 3], ['blink', 96]
  ]},
  gravy: {id:'gravy', name:'Gravy Guy', script:[
    ['stride', 42], ['leap', 108], ['gravity', 3], ['blink', 96]
  ]},
  spring: {id:'spring', name:'Spring Step', script:[
    ['stride', 38], ['leap', 118], ['gravity', 3], ['blink', 80]
  ]},
  teleport: {id:'teleport', name:'Teleport Only', script:[]}
});

const limits = {stride:[1,300], leap:[1,450], gravity:[1,100], blink:[16,160]};
export function compileMovement(component) {
  if (!component || typeof component !== 'object' || Array.isArray(component) ||
      typeof component.name !== 'string' || !component.name.trim()) throw new TypeError('Movement needs a name');
  // Accept files exported by the existing World's Fastest character component panel.
  if (!Object.hasOwn(component,'script') && ['speed','jump','gravity'].some(key=>Object.hasOwn(component,key))) {
    component = {id:'imported',name:component.name,script:[
      ['stride',component.speed??30],['leap',component.jump??78],['gravity',component.gravity??3]
    ]};
  }
  if (typeof component.id !== 'string' || !component.id.trim() ||
      !Array.isArray(component.script) || component.script.length > 8) {
    throw new TypeError('Invalid movement component');
  }
  const plan = {id:component.id.slice(0,64), name:component.name.trim().slice(0,64), stride:0, leap:0, gravity:0, blink:80};
  const used = new Set();
  for (const instruction of component.script) {
    if (!Array.isArray(instruction) || instruction.length !== 2) throw new TypeError('Invalid movement instruction');
    const [op, arg] = instruction;
    if (!Object.hasOwn(limits, op) || used.has(op) || !Number.isInteger(arg) ||
        arg < limits[op][0] || arg > limits[op][1]) throw new RangeError('Invalid movement operand');
    plan[op] = arg;
    used.add(op);
  }
  return Object.freeze(plan);
}

export function teleportBody(body, x, y) {
  if (!Number.isSafeInteger(x) || !Number.isSafeInteger(y)) throw new RangeError('Pose must be integer');
  body.x = x;
  body.y = y;
}

export function spawnPlateBody(x, y, map) {
  const body = {x:0, y:0, vx:0, vy:0, facing:1, grounded:false, coyote:0};
  teleportBody(body, x * scale, y * scale);
  body.grounded = Boolean(map.platforms.find(([left, top, width]) =>
    y === top && x >= left && x <= left + width));
  return body;
}

export function stepPlateBody(body, input, plan, map, maxX, hasDash = false) {
  const previousY = body.y;
  const sign = Number(input.right) - Number(input.left);
  if (sign) body.facing = sign;
  body.vx = sign * plan.stride;
  let x = clamp(body.x + body.vx, 0, maxX);
  if (input.teleport) x = clamp(x + body.facing * plan.blink * scale, 0, maxX);
  // With every movement script removed a warp can still target a platform's
  // top, including one across a gap or on a different level of the plate.
  if (input.teleport && !plan.gravity && !plan.stride && !plan.leap) {
    let nearest=null, distance=Infinity;
    for (const [left,top,width] of map.platforms) {
      const landingX=clamp(x,left*scale,(left+width)*scale);
      if ((landingX-body.x)*body.facing<=0) continue;
      const cost=Math.abs(landingX-x)*4 + Math.abs(top*scale-body.y);
      if (cost<distance) {nearest=[landingX,top*scale]; distance=cost;}
    }
    body.vy=0; body.vx=0;
    if (nearest) { teleportBody(body,...nearest); body.grounded=true; }
    return;
  }
  if (input.dash && hasDash) x = clamp(x + body.facing * 132 * scale, 0, maxX);
  if (body.grounded) body.coyote = 5;
  else if (body.coyote > 0) body.coyote--;
  if (input.jump && body.coyote > 0 && plan.leap) {
    body.vy = -plan.leap;
    body.coyote = 0;
  }
  body.vy = Math.min(210, body.vy + plan.gravity);
  let y = previousY + body.vy;
  let landing = Infinity;
  if (body.vy >= 0) {
    for (const [left, top, width] of map.platforms) {
      const surface = top * scale;
      if (surface >= previousY && surface <= y &&
          x >= left * scale - 4 * scale && x <= (left + width + 4) * scale) {
        landing = Math.min(landing, surface);
      }
    }
  }
  body.grounded = Number.isFinite(landing);
  if (body.grounded) { y = landing; body.vy = 0; }
  teleportBody(body, x, y);
}
