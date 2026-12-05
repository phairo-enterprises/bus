// The display driver grants whole physics ticks. A slow client gets one input
// turn per available slot without accumulating movement during the wait.
export function createPlayTurnClock(hz) {
  const ticksPerTurn = Math.max(1, Math.round(hz / 15));
  const turnMs = ticksPerTurn * 1000 / hz;
  let previousMicros = null;
  let tickRemainder = 0;
  let consecutiveSlowFrames = 0;
  let healthySince = null;
  let turn = null;
  let serial = 0;

  function reset() {
    previousMicros = null;
    tickRemainder = 0;
    consecutiveSlowFrames = 0;
    healthySince = null;
    turn = null;
  }

  function advance(now, link = null, playing = true) {
    const micros = Math.round(now * 1000);
    if (previousMicros === null) {
      previousMicros = micros;
      return 0;
    }
    const elapsed = Math.max(0, micros - previousMicros);
    const frameMs = elapsed / 1000;
    previousMicros = micros;
    consecutiveSlowFrames = frameMs >= 50 ? consecutiveSlowFrames + 1 : 0;
    const slowDisplay = frameMs >= 150 || consecutiveSlowFrames >= 3;
    const pressure = playing && (slowDisplay || Boolean(link));
    if (!playing) turn = null;

    if (pressure) {
      healthySince = null;
      const requestedMs = Math.max(frameMs * 2, link?.interval ?? 0);
      const interval = Math.max(2 * turnMs, Math.min(1000, requestedMs));
      if (!turn) {
        turn = { phase: 'turns', source: '', interval, nextAt: now + interval, serial: null };
        tickRemainder = 0;
      }
      turn.phase = 'turns';
      turn.source = link ? 'network' : 'rendering';
      turn.interval = interval;
      if (link?.waiting) turn.nextAt = Math.max(turn.nextAt, link.retryAt ?? now);
    }

    if (!turn) {
      tickRemainder += Math.min(100000, elapsed) * hz;
      const ticks = Math.floor(tickRemainder / 1000000);
      tickRemainder -= ticks * 1000000;
      return ticks;
    }

    if (!pressure) {
      healthySince ??= now;
      if (now - healthySince >= 750) turn.phase = 'recovering';
    }
    if (now < turn.nextAt || link?.waiting) return 0;

    turn.serial = ++serial;
    if (turn.phase === 'recovering') {
      turn.interval = Math.max(turnMs, turn.interval * 0.75);
      if (turn.interval === turnMs) {
        turn = null;
        return ticksPerTurn;
      }
    }
    turn.nextAt = now + turn.interval;
    return ticksPerTurn;
  }

  return { advance, reset, get state() { return turn; } };
}
