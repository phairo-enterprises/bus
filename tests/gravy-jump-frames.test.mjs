import test from 'node:test';
import assert from 'node:assert/strict';
import {PLATE_HZ} from '../plate/plate-movement.js';
import {createPlateGame} from '../plate/plate-runtime.js';

// Frame zero is the ground press. A second press on frame one acts on the
// velocity left by the first simulation step, independently of render rate.
function courtyardJump({secondPress, hold = false} = {}) {
  const game = createPlateGame(null);
  try {
    const start = game.start({mode:'play'});
    assert.equal(start.movement, 'gravy');
    assert.equal(start.actor.grounded, true);
    const frames = [];
    for (let frame = 0; frame < 4 * PLATE_HZ; frame++) {
      if (frame === 0 || hold || frame === secondPress) game.press('jump');
      game.step();
      if (!hold) game.press('jump', false);
      const {y, vy, grounded} = game.getState().actor;
      frames.push({height:start.actor.y - y, vy});
      if (grounded) {
        assert.ok(frame > 0, 'ground press must launch Gravy');
        assert.equal(y, start.actor.y, 'land on the original courtyard floor');
        return frames;
      }
    }
    assert.fail('Gravy did not return to the courtyard floor');
  } finally {
    game.destroy();
  }
}

const peak = frames => Math.max(...frames.map(frame => frame.height));

test('every successive rising frame selects a lower jump above the ordinary courtyard jump', () => {
  const ordinary = courtyardJump();
  const ordinaryPeak = peak(ordinary);
  let previousPeak = Infinity;
  let risingFrames = 0;
  for (let frame = 1; frame < ordinary.length && ordinary[frame - 1].vy < 0; frame++) {
    const boosted = courtyardJump({secondPress:frame});
    assert.deepEqual(boosted.slice(0, frame), ordinary.slice(0, frame));
    assert.ok(boosted[frame].vy < ordinary[frame].vy, `upward boost on frame ${frame}`);
    const height = peak(boosted);
    assert.ok(height > ordinaryPeak && height < previousPeak, `apex from frame ${frame}`);
    previousPeak = height;
    risingFrames++;
  }
  assert.ok(risingFrames > 1);
});

test('holding jump, repressing at the apex and repressing during descent preserve the ordinary arc', () => {
  const ordinary = courtyardJump();
  const apex = ordinary.findIndex(frame => frame.vy === 0);
  const descending = ordinary.findIndex(frame => frame.vy > 0);
  assert.ok(apex > 0 && descending > apex);
  assert.deepEqual(courtyardJump({hold:true}), ordinary, 'held button including repeated keydown');
  assert.deepEqual(courtyardJump({secondPress:apex + 1}), ordinary, 'press at zero vertical speed');
  assert.deepEqual(courtyardJump({secondPress:descending + 1}), ordinary, 'press during descent');
});
