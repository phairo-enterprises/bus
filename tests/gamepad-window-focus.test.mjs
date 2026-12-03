import assert from 'node:assert/strict';
import test from 'node:test';
import {createFocusedGamepadReader} from '../plate/gamepad-input.js';

function fixture() {
  let focused = true;
  const window = new EventTarget();
  const document = Object.assign(new EventTarget(), {
    defaultView: window,
    hidden: false,
    hasFocus: () => focused,
  });
  const keys = {forward: false, use: false, jump: false, start: false, clutch: false};
  const read = createFocusedGamepadReader(document, () => ({...keys}));
  const pressed = () => Object.entries(read() ?? {}).filter(([, down]) => down).map(([key]) => key);
  return {
    keys, pressed,
    focus(value) {
      focused = value;
      window.dispatchEvent(new Event(value ? 'focus' : 'blur'));
    },
    hide(value) {
      document.hidden = value;
      document.dispatchEvent(new Event('visibilitychange'));
    },
  };
}

test('a visible background game ignores pad input and rearms each action independently on return', () => {
  const {keys, pressed, focus} = fixture();
  keys.forward = true;
  assert.deepEqual(pressed(), ['forward']);
  focus(false);
  keys.use = true;
  assert.deepEqual(pressed(), []);
  focus(true);
  assert.deepEqual(pressed(), [], 'held Forward and Use passed through on return');

  keys.jump = true;
  assert.deepEqual(pressed(), ['jump']);
  keys.forward = false;
  assert.deepEqual(pressed(), ['jump']);
  keys.forward = true;
  assert.deepEqual(pressed(), ['forward', 'jump'], 'Forward must rearm while Use stays held');
  keys.jump = false;
  keys.use = false;
  assert.deepEqual(pressed(), ['forward']);
  keys.use = true;
  assert.deepEqual(pressed(), ['forward', 'use']);
});

test('a hidden tab needs no background frame or blur event to suppress held buttons on return', () => {
  const {keys, pressed, hide} = fixture();
  keys.jump = true;
  assert.deepEqual(pressed(), ['jump']);
  hide(true);
  keys.start = true;
  hide(false);
  assert.deepEqual(pressed(), [], 'held Jump and a new hidden Start reached the game');
  keys.start = false;
  assert.deepEqual(pressed(), []);
  keys.start = true;
  assert.deepEqual(pressed(), ['start']);
});

test('a held clutch stays released on refocus while a fresh jump is accepted', () => {
  const {keys, pressed, focus} = fixture();
  keys.clutch = true;
  assert.deepEqual(pressed(), ['clutch']);
  focus(false);
  focus(true);
  keys.jump = true;
  assert.deepEqual(pressed(), ['jump']);
  keys.clutch = false;
  assert.deepEqual(pressed(), ['jump']);
  keys.clutch = true;
  assert.deepEqual(pressed(), ['jump', 'clutch']);
});
