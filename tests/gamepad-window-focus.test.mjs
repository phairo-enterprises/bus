import assert from 'node:assert/strict';
import test from 'node:test';
import {createFocusedGamepadReader,sampleStandardGamepad} from '../plate/gamepad-input.js';

test('standard gamepad look is independent of walking and clutch and filters stick drift', () => {
  const pad = {mapping:'standard', axes:[0,0,.14,-.06], buttons:[]};
  const read = () => sampleStandardGamepad({getGamepads:()=>[null,pad]});
  assert.deepEqual([read().lookX,read().lookY], [0,0]);
  pad.axes = [-1,1,.6,-1];
  pad.buttons[6] = {pressed:true};
  const state = read();
  assert.ok(state.lookX>0 && state.lookX<1);
  assert.equal(state.lookY,-1);
  assert.ok(state.left && state.backward && state.clutch);
  assert.ok(!state.forward && !state.right && !state.dash);
  pad.axes = [0,0];
  assert.deepEqual([read().lookX,read().lookY], [0,0]);
});

test('L3 holds Crawl independently of steering, dash, menu and clutch',()=>{
  const pad={mapping:'standard',axes:[0,-1,0,0],buttons:[]};
  const read=()=>sampleStandardGamepad({getGamepads:()=>[pad]});
  pad.buttons[10]={pressed:true};
  const state=read();
  assert.ok(state.crawl && state.forward);
  assert.ok(!state.clutch && !state.dash && !state.start);
  pad.buttons[10].pressed=false;
  pad.buttons[6]={pressed:true};
  assert.ok(!read().crawl && read().clutch);
});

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

test('a held Crawl needs a fresh press after focus loss',()=>{
  const {keys,pressed,focus}=fixture();
  keys.crawl=true;
  assert.deepEqual(pressed(),['crawl']);
  focus(false);focus(true);
  assert.deepEqual(pressed(),[]);
  keys.crawl=false;pressed();
  keys.crawl=true;
  assert.deepEqual(pressed(),['crawl']);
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
