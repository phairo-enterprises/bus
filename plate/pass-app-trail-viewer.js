import {createTrailPlayback} from './comma-trail-view.js';
import {createSavedTrailRecord} from './pass-app-trail-record.js';
import {readSavedDrive} from './pass-app-trail-load.js';
import {createSavedTrailRenderer} from './saved-trail-renderer.js';

const seconds = ms => (ms/1000).toFixed(3) + ' s';
const metres = mm => Number.isFinite(mm) ? (mm/1000).toFixed(3) : 'unknown';
const position = p => [p.xMm,p.yMm,p.zMm].map(metres).join(' / ') + ' m';
const fittedView = () => ({azimuth:Math.PI/4, elevation:Math.PI/6, zoom:1});

function reading(frame) {
  const {observed,fitted,predicted,observation,forecast,preview,recordedControls,derivedInput} = frame.state;
  const lines = [(frame.playing ? 'Playing' : 'Paused') + ' · ' + seconds(Math.floor(frame.time))];
  if (observed) lines.push('Observed at ' + seconds(observed.tMs) + ' · ' + position(observed) + ' · offset ' + observation.index);
  else if (observation) lines.push('Observed at ' + seconds(observation.point.tMs) + ' · position unavailable');
  else lines.push('No observation at this clock position.');
  if (fitted) lines.push('CMC fit at ' + seconds(fitted.tMs) + ' · ' + position(fitted));
  if (observed && fitted && observed.tMs === fitted.tMs) {
    const dx = observed.xMm-fitted.xMm, dy = observed.yMm-fitted.yMm;
    lines.push('Observed–fit horizontal separation · ' + Math.hypot(dx,dy).toFixed(1) + ' mm');
  }
  if (recordedControls.length) lines.push('Recorded at ' + seconds(observation.point.tMs) + ' · ' + recordedControls.join(' · '));
  if (derivedInput) {
    const [,gear,throttle,steer,trim,grade] = derivedInput.input;
    lines.push('Derived CMC control · ' + seconds(derivedInput.fromMs) + ' to ' + seconds(derivedInput.toMs) +
      ' · gear ' + gear + ' · throttle ' + throttle + '/1024 · steering ' + steer +
      ' mrad/s · trim ' + trim + ' mrad · grade ' + grade + '‰');
  }
  if (preview) lines.push('Recorded model path at ' + seconds(preview.fromMs) + ' · vertex times unavailable');
  if (forecast) {
    lines.push('Driver forecast · ' + forecast.provider + ' · ' + seconds(forecast.fromMs) + ' to ' + seconds(forecast.predicted.tMs));
    if (predicted) lines.push('Predicted at ' + seconds(predicted.tMs) + ' · ' + position(predicted));
  }
  return lines.join('\n');
}

export async function openSavedDriveViewer(group, signal, visit) {
  const {observationRows,replayPages,replayError} = await readSavedDrive(group,signal,visit);
  signal?.throwIfAborted();
  const record = createSavedTrailRecord(observationRows,replayPages);
  const element = document.createElement('div');
  element.style.width = 'min(35rem, calc(100vw - 4.5rem))';
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','3D telemetry in segment-local forward, right and up coordinates');
  Object.assign(canvas.style,{display:'block',width:'100%',height:'clamp(8rem, 23vh, 16rem)'});
  const legend = document.createElement('p'), status = document.createElement('p'), notes = document.createElement('p');
  const labels = [['#66e3ac','Observed'],['#f1bd59','CMC fit'],['#a6a3ff','Prediction']];
  for (const [color,label] of labels) {
    const name = document.createElement('span');
    name.textContent = label;
    Object.assign(name.style,{color,marginRight:'1em'});
    legend.append(name);
  }
  const notesText = [observationRows.length + ' retained observations · ' + record.fitSampleCount + ' fitted samples',
    'Coordinates in metres · forward / right / local up. Absolute altitude and road surface unknown.'];
  if (record.usesPlane) notesText.push('Missing local height uses the segment plane for display only.');
  if (record.conflicts) notesText.push(record.conflicts + ' sample offsets contain conflicting observations. The observed trail follows the first retained value.');
  if (replayError || record.fitError) notesText.push('Fit unavailable · ' + (replayError || record.fitError));
  if (record.forecastError) notesText.push('Forecast unavailable · ' + record.forecastError);
  notes.textContent = notesText.join('\n');
  element.append(legend,canvas,status,notes);

  const playback = createTrailPlayback();
  playback.receive({record});
  const win = document.defaultView;
  let view = fittedView(), frame = playback.frame(win.performance.now()), renderer, observer, raf = null, disposed = false;
  function redraw() {
    if (disposed || !frame) return;
    renderer.drawDrivingTrail({...frame,view});
  }
  function stopFrame() {
    if (raf !== null) win.cancelAnimationFrame(raf);
    raf = null;
  }
  function paint(now) {
    if (disposed) return;
    frame = playback.frame(now);
    if (!frame) return;
    status.textContent = reading(frame);
    redraw();
    if (frame.playing && !document.hidden && raf === null) raf = win.requestAnimationFrame(tick);
  }
  function tick(now) {
    raf = null;
    paint(now);
  }
  function visibility() {
    stopFrame();
    playback.suspend();
    if (!document.hidden) paint(win.performance.now());
  }
  function step(direction) {
    if (disposed) return;
    stopFrame();
    playback.step(direction);
    paint(win.performance.now());
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    stopFrame();
    observer?.disconnect();
    win.removeEventListener('resize',redraw);
    document.removeEventListener('visibilitychange',visibility);
    renderer?.dispose();
  }
  if (frame) {
    try {
      renderer = createSavedTrailRenderer(canvas);
      if (win.ResizeObserver) {
        observer = new win.ResizeObserver(redraw);
        observer.observe(renderer.surface);
      } else win.addEventListener('resize',redraw);
      document.addEventListener('visibilitychange',visibility);
      paint(win.performance.now());
      // The keyboard mounts page.content after the asynchronous read completes.
      raf = win.requestAnimationFrame(tick);
    } catch (error) {
      dispose();
      throw error;
    }
  } else {
    canvas.hidden = true;
    canvas.style.display = 'none';
    status.textContent = 'No timestamped samples available.';
  }
  return {element,canStep:record.sampleTimes.length > 1,dispose,
    toggle() {
      if (disposed) return;
      stopFrame();
      playback.toggle();
      paint(win.performance.now());
    },
    previous:()=>step(-1), next:()=>step(1),
    orbit(azimuth,elevation) {
      view.azimuth = (view.azimuth + azimuth) % (2*Math.PI);
      view.elevation = Math.max(-1.5, Math.min(1.5,view.elevation + elevation));
      redraw();
    },
    zoom(factor) {
      view.zoom = Math.max(0.125, Math.min(64,view.zoom * factor));
      redraw();
    },
    fit() { view = fittedView(); redraw(); }
  };
}
