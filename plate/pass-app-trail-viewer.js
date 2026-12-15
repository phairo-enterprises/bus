import {driveAnalysis} from './pass-app-analysis.js';
import {downloadExcerpt} from './pass-app-excerpt.js';
import {driveInspector} from './pass-app-inspect.js';
import {driveMarks} from './pass-app-marks.js';
import {localDrivers} from './pass-app-driver.js';
import {correctDrive,restorePages} from './pass-app-correction.js';
import {importDelayedObservations} from './pass-app-observation-archive.js';
import {listDriveObservations} from './pass-app-observations.js';
import {listDrivingSegments} from './comma-replay-client.js';
import {observationRevision, retainCorrection, currentEvent, consumedEvent, retainPrediction, predictionRequests} from './pass-app-predictions.js';
import {readVehicle} from './pass-app-vehicle-store.js';
import {createTrailPlayback,motionReading} from './comma-trail-view.js';
import {createSavedTrailRecord,recordedControls as measuredControls} from './pass-app-trail-record.js';
import {readSavedDrive} from './pass-app-trail-load.js';
import {createSavedTrailRenderer} from './saved-trail-renderer.js';

const seconds = ms => (ms/1000).toFixed(3) + ' s';
const metres = mm => Number.isFinite(mm) ? (mm/1000).toFixed(3) : 'unknown';
const position = p => [p.xMm,p.yMm,p.zMm].map(metres).join(' / ') + ' m';
const fittedView = () => ({azimuth:Math.PI/4, elevation:Math.PI/6, zoom:1});

function reading(frame,rangeInfo) {
  const {observed,fitted,predicted,observation,forecast,preview,recordedControls,derivedInput} = frame.state;
  const lines = [(frame.playing ? 'Playing' : 'Paused') + ' · ' + seconds(Math.floor(frame.time))];
  if (frame.loop) lines.push('Loop '+frame.loop.start+'–'+frame.loop.end+' ms · jumps '+frame.loop.jumps+' · end → start');
  if (observed) lines.push('Observed at ' + seconds(observed.tMs) + ' · ' + position(observed) + ' · offset ' + observation.index);
  else if (observation) lines.push('Observed at ' + seconds(observation.point.tMs) + ' · position unavailable');
  else lines.push('No observation at this clock position.');
  if(observation)lines.push('Sample age '+(Math.floor(frame.time)-observation.point.tMs)+' ms · '+motionReading(observation.point,true));
  if(frame.interpolated)lines.push('Interpolated position · '+position(frame.car));
  for (const supplement of observation?.supplements??[])
    lines.push('Additional measurements · '+(supplement.source??'unknown source')+' · '+supplement.fields.join(', '));
  for (const alt of observation?.alternatives??[]) {
    lines.push(['Alternative',alt.source??'unknown source',seconds(alt.point.tMs),position(alt.point),
      ...measuredControls(alt.point.telemetry)].join(' · '));
  }
  if (fitted) lines.push('CMC fit at ' + seconds(fitted.tMs) + ' · ' + position(fitted)+
    (rangeInfo?.fitted && Number.isInteger(frame.selectedIndex)?' · fitted offset '+(rangeInfo.start+frame.selectedIndex):''));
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

export async function openSavedDriveViewer(group, signal, visit, range, navigation) {
  let {observationRows,replayPages,replayError,window:rangeInfo} = await readSavedDrive(group,signal,visit,range);
  let rawEvidence = observationRows;
  let originals = replayPages, correction, notice='';
  signal?.throwIfAborted();
  const vehicle = group.observed ?? group.replay;
  let stored = {}, warning = '';
  try { if (!rangeInfo) stored = await readVehicle(vehicle); }
  catch (error) { warning = 'Driver selection unavailable · '+error.message; }
  signal?.throwIfAborted();
  if (visit && !visit()) throw new DOMException('Viewer closed.','AbortError');
  const requests = predictionRequests();
  function guard(driverId) {
    const identity=()=>{
      const driver=localDrivers.find(candidate=>candidate.id===driverId);
      return JSON.stringify([driverId,driver?.revision,driver?.parameters]);
    };
    const request=requests.begin(revision,identity());
    return ()=>request(revision,identity());
  }
  let revision = observationRevision(observationRows);
  const active=stored.events?.find(event=>event.id===stored.active);
  if (!observationRows.length && stored.correction && stored.correction.basis===originals.at(-1)?.artifact.hash) {
    correction=stored.correction;
    replayPages=restorePages(originals,correction);
  } else if (!replayError && !rangeInfo && observationRows.length && (stored.correction || active && active.observations!==revision ||
      observationRows.some((row,i)=>i && row.point.tMs<observationRows[i-1].point.tMs))) {
    const restored=correctDrive(observationRows,originals,stored.correction);
    correction=restored.correction;
    observationRows=restored.ordered;
    replayPages=restored.pages;
  }
  let selected = currentEvent(stored,replayPages,observationRows);
  let record = createSavedTrailRecord(observationRows,replayPages,{driverId:stored.driverId,event:selected,vehicle,rangeOnly:!!rangeInfo});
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
  function describe() {
    const notesText = [observationRows.length + ' retained observations · ' + record.fitSampleCount + ' fitted samples',
      'Coordinates in metres · forward / right / local up. Absolute altitude and road surface unknown.'];
    if (rangeInfo) notesText.unshift((rangeInfo.fitted?'Fitted offsets ':'Original offsets ')+rangeInfo.start+'–'+rangeInfo.end+' · '+rangeInfo.total+
      (rangeInfo.fitted?' total fitted samples':' total observations')+' · range only. Open complete segment for fitting, corrections and forecasts.');
    if (record.usesPlane) notesText.push('Missing local height uses the segment plane for display only.');
    if (record.conflicts) notesText.push(record.conflicts + ' conflicting timestamps · first observation retained.');
    if (replayError || record.fitError) notesText.push('Fit unavailable · ' + (replayError || record.fitError));
    if (record.forecastError) notesText.push('Forecast unavailable · ' + record.forecastError);
    if (record.pairing) {
      const {cmc,driver} = record.pairing, {fromMs,predicted} = record.forecast;
      notesText.unshift('Predicted · '+driver.id+' r'+driver.revision+' · '+driver.parameterHash.slice(0,8)+
        ' · '+seconds(fromMs)+' to '+seconds(predicted.tMs)+' · endpoint '+position(predicted),
        'CMC · '+cmc.id+' r'+cmc.revision+' · '+cmc.parameterHash.slice(0,8));
    }
    if (selected) {
      const index = stored.events.findIndex(e=>e.id===selected.id);
      const superseded = selected.id!==stored.active || correction && correction.result!==selected.page.hash;
      notesText.unshift((superseded?'Superseded':'Retained')+' prediction '+(index+1)+' / '+stored.events.length+
        ' · source '+selected.page.hash.slice(0,8)+' · '+selected.id.slice(0,8)+
        (selected.supersedes?' · supersedes '+selected.supersedes.slice(0,8):''));
    } else if (record.terminal) notesText.unshift('Prediction consumed · unsaved');
    if (correction) {
      const ranges=correction.changed.map(([a,b])=>seconds(a)+'–'+seconds(b));
      notesText.push('Evidence '+correction.source.slice(0,8)+' · revision '+correction.id.slice(0,8)+
        (correction.previous?' · revises '+correction.previous.slice(0,8):'')+
        (ranges.length?' · refitted '+ranges.join(', '):' · fit unchanged'));
      notesText.push(...correction.problems.slice(0,3));
    }
    if (notice) notesText.unshift(notice);
    if (warning) notesText.unshift(warning);
    notes.textContent = notesText.join('\n');
  }
  describe();
  element.append(legend,canvas,status,notes);

  const playback = createTrailPlayback();
  playback.receive({record});
  if (rangeInfo?.fitted) {
    playback.select(rangeInfo.offset-rangeInfo.start);
  } else if (rangeInfo) {
    const offset=range.reverse?rangeInfo.end:rangeInfo.start;
    const index=record.sampleTimes.findIndex((_,i)=>record.sampleRow(i)?.index===offset);
    if (index>=0) playback.select(index);
  }
  const win = document.defaultView;
  let view = fittedView(), frame = playback.frame(win.performance.now()), renderer, observer, raf = null, disposed = false;
  const snapshot=()=>({record,raw:rawEvidence,pages:replayPages,rangeInfo,revision,frame,problems:correction?.problems,
    observations:observationRows,events:stored.events,selected});
  const analysis=driveAnalysis(vehicle,snapshot,announce,()=>!disposed);
  const inspector=driveInspector(snapshot,playback,announce);
  function announce(message){
    notice=message;
    stopFrame();
    describe();
    paint(win.performance.now());
  }
  const marks=driveMarks(vehicle,snapshot,playback,announce,()=>!disposed && !navigation?.loading(),navigation);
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
    status.textContent = reading(frame,rangeInfo);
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
  function display(next,event) {
    selected=event;
    record=next;
    playback.revise(record);
    describe();
    paint(win.performance.now());
  }
  let queue=Promise.resolve();
  function save(next,current) {
    // Serialize commits while allowing a newer selection to cancel a queued request.
    return queue=queue.then(async()=>{
      if (!current()) return;
      const event = next.terminal && !selected ? consumedEvent(vehicle,next.terminal,revision,stored.active??null) : null;
      try {
        const saved = event ? await retainPrediction(vehicle,event,stored,current,correction) :
          await retainCorrection(vehicle,correction,stored,current);
        if (!saved) return;
        stored=saved;
        if (!current()) return;
        if (event) selected=stored.events.at(-1);
        warning='';
      } catch (error) {
        if (!current()) return;
        warning=(event?'Prediction':'Revision')+' save failed · '+error.message;
      }
      describe();
    });
  }
  async function choose(driverId) {
    if (disposed) return;
    const current=guard(driverId);
    const next=createSavedTrailRecord(observationRows,replayPages,{driverId});
    if (!next.pairing) throw Error(next.forecastError || 'Forecast unavailable.');
    display(next,null);
    await save(next,current);
  }
  async function correct(file,current) {
    if (!current()) return;
    await importDelayedObservations(file,vehicle,current);
    if (!current()) return;
    const matches=row=>row.trip===vehicle.trip && row.segment===vehicle.segment;
    const [raw,fitted]=await Promise.all([listDriveObservations(),listDrivingSegments()]);
    if (!current()) return;
    const group={observed:raw.find(matches),replay:fitted.find(matches)};
    const data=await readSavedDrive(group,signal,current);
    await queue;
    if (!current()) return;
    const nextRevision=observationRevision(data.observationRows);
    if (nextRevision===revision && data.replayPages.at(-1)?.artifact.hash===originals.at(-1)?.artifact.hash) {
      notice='Duplicate observations · evidence unchanged';
      describe();
      return;
    }
    // A rejected original fit is not an empty fit. Keep new observations
    // available without making a replacement prediction from the wrong basis.
    const result=data.replayError ? {ordered:data.observationRows,pages:[]} :
      correctDrive(data.observationRows,data.replayPages,correction,observationRows);
    const historical=currentEvent(stored,result.pages,result.ordered);
    const next=createSavedTrailRecord(result.ordered,result.pages,{driverId:stored.driverId,event:historical,vehicle});
    if (!current()) return;
    rawEvidence=data.observationRows;
    originals=data.replayPages;
    replayError=data.replayError;
    observationRows=result.ordered;
    replayPages=result.pages;
    correction=result.correction;
    revision=nextRevision;
    notice='Delayed observations retained · '+observationRows.length+' timestamps';
    display(next,historical);
    if (!data.replayError) await save(next,guard(next.pairing?.driver.id));
  }
  function importLate() {
    if (disposed) return;
    const input=document.createElement('input');
    input.type='file';
    input.accept='.json,application/json';
    const current=guard(stored.driverId);
    input.onchange=async()=>{
      const file=input.files[0];
      if (!file || !current()) return;
      try { await correct(file,current); }
      catch (error) {
        if (!current()) return;
        notice='Delayed observation import · '+error.message;
        describe();
      }
    };
    input.click();
  }
  function history(direction) {
    if (disposed) return;
    const events=stored.events;
    if (!events?.length) throw Error('No retained predictions.');
    requests.begin();
    const start=selected ? events.findIndex(e=>e.id===selected.id) : (direction<0 ? events.length : -1);
    const event=events[(start+direction+events.length)%events.length];
    const next=createSavedTrailRecord(observationRows,replayPages,{vehicle,event});
    if (!next.terminal) throw Error(next.forecastError);
    playback.seek(event.forecast.fromMs);
    display(next,event);
  }
  function dispose() {
    requests.close();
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
      if(range?.mark)marks.restore(range.mark);
      else paint(win.performance.now());
      // The keyboard mounts page.content after the asynchronous read completes.
      raf = win.requestAnimationFrame(tick);
      if (record.terminal && !selected || correction && correction.id!==stored.correction?.id) {
        const current = guard(record.pairing?.driver.id);
        await save(record,()=>current() && !signal?.aborted && (!visit || visit()));
      }
    } catch (error) {
      dispose();
      throw error;
    }
  } else {
    canvas.hidden = true;
    canvas.style.display = 'none';
    status.textContent = 'No timestamped samples available.';
  }
  return {element,choose,history,importLate,marks,inspector,analysis,rangeInfo,
    excerpt(){
      if (disposed) return;
      const count=downloadExcerpt(vehicle,marks.interval(),snapshot());
      announce('Partial excerpt · '+count+' original offsets · download requested');
    },
    showForecast() {
      if (disposed) return;
      if (!record.forecast) throw Error('Forecast unavailable for the selected interval.');
      playback.repeat(null);
      playback.seek(record.forecast.predicted.tMs);
      paint(win.performance.now());
    },
    dispose,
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
