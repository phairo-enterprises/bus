// The caller supplies fresh directional presses only while movement is pending.
// rules(axisBacklog) gives the number of opposite presses needed to replace
// queued travel (1–5). The first opposite press starts a cancellation sequence.
// press(action) accepts a direction and returns true, or ignores other actions.
// takeChord() consumes one step per occupied axis on admission, or returns null.
// pending is a detached count by direction. clear() discards both axes.
export function createMovementQueue(rules) {
  if (typeof rules !== 'function') throw new TypeError('Missing movement cancellation rule');
  const axes = [null, null];

  function press(action) {
    const index = action === 'left' || action === 'right' ? 0 :
      action === 'forward' || action === 'backward' ? 1 : -1;
    if (index < 0) return false;
    const axis = axes[index];
    if (!axis) {
      axes[index] = {action, count:1, remaining:0};
    } else if (axis.action === action) {
      axis.count++;
      axis.remaining = 0;
    } else {
      const required = axis.remaining || rules(axis.count);
      if (!Number.isInteger(required) || required < 1 || required > 5)
        throw new RangeError('Movement cancellation requires 1–5 presses');
      // A partial cancellation removes one step. Admission can also shrink
      // the backlog between presses, so the last step is always replaceable.
      const remaining = Math.min(required, axis.count) - 1;
      if (remaining) {
        axis.count--;
        axis.remaining = remaining;
      } else axes[index] = {action, count:1, remaining:0};
    }
    return true;
  }

  function takeChord() {
    if (!axes[0] && !axes[1]) return null;
    const chord = {};
    for (let i=0; i<axes.length; i++) {
      const axis = axes[i];
      if (!axis) continue;
      chord[axis.action] = true;
      if (--axis.count === 0) axes[i] = null;
    }
    return chord;
  }

  return {
    press, takeChord,
    clear() { axes.fill(null); },
    get pending() {
      const counts = {};
      for (const axis of axes) if (axis) counts[axis.action] = axis.count;
      return Object.freeze(counts);
    }
  };
}
