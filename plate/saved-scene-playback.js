import {createSavedSceneRecording} from './saved-scene-recording.js';
import {createSavedScenePresentation} from './saved-scene-presentation.js';

export function openRecording(ctx, scene, back, onDismiss) {
  const recording = createSavedSceneRecording(scene);
  const {firstTick, lastTick, startTick = firstTick, hz, nativeStarts} = recording;
  const doc = document, win = doc.defaultView;
  const content = doc.createElement('div'), viewport = doc.createElement('div');
  const canvas = doc.createElement('canvas'), gap = doc.createElement('span');
  const reading = doc.createElement('p'), environment = doc.createElement('p');
  content.className = 'scene-replay-reading';
  canvas.setAttribute('aria-label', 'Saved-scene recording');
  viewport.style.cssText = 'display:grid;place-items:center;width:min(34rem,76vw);max-width:100%;height:min(26vh,18rem);background:#101714';
  canvas.style.cssText = 'width:100%;height:100%;min-width:0;min-height:0';
  viewport.append(canvas, gap);
  content.append(viewport, reading, environment);

  let tick = startTick, playing = false, animation = null;
  let presentation, disposed = false, pageVersion = 0, showWitness = false;
  let dependency = '', evidence = '', limited = false, nativeExact = false;
  function describe(place) {
    environment.textContent = [place, dependency].filter(Boolean).join(' · ');
  }
  function stop() {
    playing = false;
    limited = false;
    if (animation !== null) win.cancelAnimationFrame(animation);
    animation = null;
  }
  function readTick() {
    const state = playing ? (limited ? 'Playing (display-limited)' : 'Playing') : 'Paused';
    reading.textContent = state + ' · Tick ' + tick + ' / ' + lastTick + ' · ' + evidence;
  }
  function pause() { stop(); readTick(); }
  function paint() {
    const frame = recording.inspect(tick);
    nativeExact = frame.source === 'native' && frame.mode === 'exact';
    const witness = showWitness && frame.witness;
    const pose = witness || frame.actor;
    dependency = frame.dependency;
    evidence = witness ? 'Compatible classic reconstruction · inferred inputs' : frame.label;
    if (frame.coordinates && (frame.mode !== 'reconstructed' || witness)) evidence += ' · ' + frame.coordinates;
    readTick();
    gap.textContent = pose ? '' : frame.room ? 'No recorded body at this tick' : 'Original room unavailable';
    gap.hidden = Boolean(pose);
    const place = presentation.draw(witness ? {...frame, actor:witness} : frame);
    describe(place);
  }
  function play() {
    if (disposed || playing) return;
    if (tick === lastTick && tick !== startTick) { tick = startTick; paint(); }
    let previous = win.performance.now(), remainder = 0;
    playing = tick < lastTick;
    function advance(now) {
      animation = null;
      if (!playing) return;
      if (!ctx.isPage('dev-scene-replay')) { pause(); return; }
      // Source time stays at 120 ticks/sec. On a slow display, stretch playback
      // instead of dropping an entire short action while drawing the courtyard.
      const elapsed = Math.max(0, now - previous);
      previous = now;
      const maxFrameMs = 1000 / 15;
      limited = elapsed > maxFrameMs + 1;
      remainder += Math.min(elapsed, maxFrameMs) * hz / 1000;
      const steps = Math.floor(remainder);
      remainder -= steps;
      if (steps) {
        const next = Math.min(lastTick, tick + steps);
        try {
          // A single unsupported contact can sit between two display frames.
          // Stop on the boundary before showing a newly seeded interval.
          while (nativeExact && tick < next) {
            const sample = recording.inspect(++tick);
            if (sample.source !== 'native' || sample.mode !== 'exact') { playing = false; break; }
          }
          if (!nativeExact) tick = next;
          playing = playing && tick < lastTick;
          paint();
        }
        catch (error) { pause(); ctx.toast(error.message); return; }
      }
      if (playing) animation = win.requestAnimationFrame(advance);
    }
    readTick();
    if (playing) animation = win.requestAnimationFrame(advance);
  }
  function seek(value) {
    stop();
    tick = Math.max(firstTick, Math.min(lastTick, value));
    paint();
  }
  function onVisibility() {
    if (doc.hidden && playing) pause();
  }
  function onPageHide(event) {
    if (event.persisted) pause();
    else close();
  }

  const release = ctx.parkSavedScenePlayback();
  function close() {
    if (disposed) return;
    disposed = true;
    stop();
    doc.removeEventListener('visibilitychange', onVisibility);
    win.removeEventListener('pagehide', onPageHide);
    try { presentation?.destroy(); }
    finally {
      try { release(); }
      finally { onDismiss?.(); }
    }
  }
  // Replay and the keyboard tick editor share one parked session and one canvas.
  // Any other page replacement or dismissal releases both immediately.
  function visit() {
    const owner = ++pageVersion;
    const guard = run => (...args) => {
      if (!disposed && owner === pageVersion) return run(...args);
    };
    return {guard, onClose:guard(close)};
  }
  function editTick() {
    stop();
    const {guard, onClose} = visit();
    ctx.edit('Recorded tick', String(tick), guard(value => {
      const next = Number(value);
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(next) || next < firstTick || next > lastTick) {
        throw Error('Choose a tick from ' + firstTick + ' to ' + lastTick + '.');
      }
      tick = next;
      show();
    }), guard(show), onClose);
  }
  function show() {
    if (disposed) return;
    const {guard, onClose} = visit();
    ctx.show({id:'dev-scene-replay', title:'Scene replay', content, back:guard(back), onClose, items:[
      {id:'play', label:'Play recording', run:play},
      {id:'pause', label:'Pause recording', run:pause},
      {id:'seek', label:'Inspect tick', run:editTick},
      ...(nativeStarts.length ? [{id:'native-interval', label:nativeStarts.length===1?'Native inputs · tick '+nativeStarts[0]:'Next native interval',
        run:() => seek(nativeStarts.find(at=>at>tick)??nativeStarts[0])}] : []),
      {id:'previous-tick', label:'Previous tick', run:() => seek(tick - 1)},
      {id:'next-tick', label:'Next tick', run:() => seek(tick + 1)},
      ...(scene.format === 'wf-local-scene-1' ? [
        {id:'classic-witness', label:'Toggle inferred classic path', run:() => { showWitness = !showWitness; paint(); }}
      ] : []),
      {id:'exit', label:'Exit playback', run:back}
    ].map(item => ({...item, run:guard(item.run)}))});
    if (!disposed) {
      presentation ??= createSavedScenePresentation(scene, canvas, describe);
      paint();
    }
  }
  doc.addEventListener('visibilitychange', onVisibility);
  win.addEventListener('pagehide', onPageHide);
  try { show(); }
  catch (error) { close(); back(); throw error; }
}
