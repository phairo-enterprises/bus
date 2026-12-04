import {standardCarControl} from './car-controls.js';

// Standard axes 0/1 move the body. Axes 2/3 turn the view independently.
export function sampleStandardGamepad(navigator, car = false) {
  let pad;
  try {
    pad = navigator.getGamepads && [...navigator.getGamepads()].find(p => p?.mapping === 'standard');
  } catch {
    return null;
  }
  if (!pad) return null;
  const pressed = index => !!pad.buttons[index]?.pressed;
  const deadZone = .18;
  function look(index) {
    const axis = pad.axes[index];
    if (!Number.isFinite(axis) || Math.abs(axis) <= deadZone) return 0;
    return Math.sign(axis) * (Math.min(1, Math.abs(axis)) - deadZone) / (1 - deadZone);
  }
  const vehicle = car ? standardCarControl(pad) : null;
  return {
    ...(vehicle ? {carDrive:vehicle.drive,carBrake:vehicle.brake,carSteer:vehicle.steer} : {}),
    left:pressed(14)||pad.axes[0]<-.45, right:pressed(15)||pad.axes[0]>.45,
    forward:pressed(12)||pad.axes[1]<-.45, backward:pressed(13)||pad.axes[1]>.45,
    lookX:look(2), lookY:look(3),
    jump:pressed(0), teleport:pressed(1), use:pressed(2), dive:pressed(3),
    dash:pressed(5), clutch:pressed(6), shoot:pressed(7), switchMode:pressed(4), start:pressed(9)
  };
}

// A visible game window can keep painting after another window takes focus.
export function createFocusedGamepadReader(doc, sample) {
  const focused = () => !doc.hidden && doc.hasFocus();
  const heldOnReturn = new Set();
  let needsBaseline = !focused();

  function read() {
    if (!focused()) {
      needsBaseline = true;
      return null;
    }
    const keys = sample();
    if (needsBaseline) {
      heldOnReturn.clear();
      for (const [action, down] of Object.entries(keys ?? {})) {
        if (down) heldOnReturn.add(action);
      }
      needsBaseline = false;
    }
    if (!keys) {
      heldOnReturn.clear();
      return null;
    }
    for (const action of heldOnReturn) {
      if (!keys[action]) heldOnReturn.delete(action);
      keys[action] = false;
    }
    return keys;
  }

  const suspend = () => { needsBaseline = true; };
  const resume = () => { if (needsBaseline && focused()) read(); };
  doc.defaultView.addEventListener('blur', suspend);
  doc.defaultView.addEventListener('focus', resume);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) suspend(); else resume(); });
  return read;
}
