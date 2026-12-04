// All devices produce the same signed drive/steer and unsigned brake in thousandths.
// QWERTY home row: A S D F G | H | J K L ; ' (full left through full right).
// Arrows combine forward/reverse with full steering. Space is an independent brake.
const steering = new Map([
  ['KeyA',-1000],['KeyS',-800],['KeyD',-600],['KeyF',-400],['KeyG',-200],['KeyH',0],
  ['KeyJ',200],['KeyK',400],['KeyL',600],['Semicolon',800],['Quote',1000],
  ['ArrowLeft',-1000],['ArrowRight',1000]
]);
const codes = new Set([...steering.keys(),'ArrowUp','ArrowDown','Space']);
const neutral = Object.freeze({drive:0,brake:0,steer:0});
const uiTarget = 'input,textarea,select,button,a[href],[contenteditable]:not([contenteditable="false"]),[role="textbox"]';

// Standard pad: left stick or D-pad drives/steers. RT gives proportional drive,
// LB + RT gives proportional reverse, and LT brakes independently of either.
export function standardCarControl(pad) {
  const button = i => {
    const b = pad.buttons?.[i];
    const n = Number.isFinite(b?.value) ? b.value : Number(Boolean(b?.pressed));
    return Math.round(1000*Math.max(0,Math.min(1,n)));
  };
  const axis = i => {
    const n = pad.axes?.[i];
    if (!Number.isFinite(n) || Math.abs(n)<=.18) return 0;
    return Math.sign(n)*Math.round(1000*(Math.min(1,Math.abs(n))-.18)/.82);
  };
  const trigger=button(7);
  const drive=trigger ? (button(4) ? -trigger : trigger) : button(12)-button(13) || -axis(1);
  return {drive:drive||0,steer:button(15)-button(14)||axis(0),brake:button(6)};
}

export function createCarControls() {
  const held = new Set(), blocked = new Set();
  let pad = neutral;
  function key(event,down,active) {
    const code=event.code;
    // A release still retires a key when focus moved into a field or menu.
    if (!down) return held.delete(code);
    if (!active || !codes.has(code) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
        event.target?.closest?.(uiTarget)) return false;
    if (!event.repeat) held.add(code);
    return true;
  }
  function gamepad(raw,active) {
    const next={drive:raw?.carDrive||0,brake:raw?.carBrake||0,steer:raw?.carSteer||0};
    for (const axis of Object.keys(next)) {
      if (!next[axis]) blocked.delete(axis);
      else if (!active) blocked.add(axis);
      if (blocked.has(axis)) next[axis]=0;
    }
    pad=active?next:neutral;
  }
  function read() {
    const forward=held.has('ArrowUp'), reverse=held.has('ArrowDown');
    let left=0,right=0;
    for (const code of held) {
      const value=steering.get(code);
      if (value<left) left=value;
      if (value>right) right=value;
    }
    const centered=held.has('KeyH') || Boolean(left && right);
    return {
      drive:forward || reverse ? 1000*(Number(forward)-Number(reverse)) : pad.drive,
      brake:held.has('Space') ? 1000 : pad.brake,
      steer:centered ? 0 : left || right || pad.steer
    };
  }
  function clear() {
    held.clear();
    for (const axis of Object.keys(pad)) if (pad[axis]) blocked.add(axis);
    pad=neutral;
  }
  return {key,gamepad,read,clear};
}
