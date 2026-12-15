import {createReplaySampler, createForecastSampler, maximumReplayIntervalMs} from './character-path-replay.js';
import {restoreEvent} from './pass-app-predictions.js';
import {selectDriver,pairing} from './pass-app-driver.js';
import {compatibleObservation,sameDeclaration} from './pass-app-observations.js';

const positioned = p => Number.isFinite(p?.xMm) && Number.isFinite(p.yMm);

// The first entry strictly greater than the requested value.
function upperBound(entries, value, key) {
  let low = 0, high = entries.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (key(entries[mid]) <= value) low = mid + 1;
    else high = mid;
  }
  return low;
}

export function recordedControls(telemetry) {
  const fields = [];
  if (!telemetry) return fields;
  if (typeof telemetry.gear === 'string') fields.push('gear ' + telemetry.gear);
  for (const [key, label] of [['gasPressed', 'gas pedal'], ['brakePressed', 'brake pedal']]) {
    if (typeof telemetry[key] === 'boolean') fields.push(label + (telemetry[key] ? ' pressed' : ' released'));
  }
  if (Number.isFinite(telemetry.steeringMdeg)) fields.push('steering angle ' + telemetry.steeringMdeg / 1000 + '°');
  if (Number.isFinite(telemetry.commandAccelMmps2)) fields.push('acceleration request ' + telemetry.commandAccelMmps2 / 1000 + ' m/s²');
  return fields;
}

function previewAt(point) {
  const local = point.telemetry?.preview?.path;
  if (!local?.length || !positioned(point) || !Number.isFinite(point.yawMrad)) return null;
  const yaw = point.yawMrad / 1000, cos = Math.cos(yaw), sin = Math.sin(yaw);
  // Comma stores this polyline at one issue time, without future times for its vertices.
  const path = local.map(([forward, right, up]) => ({
    xMm:point.xMm + forward * cos - right * sin, yMm:point.yMm + forward * sin + right * cos,
    zMm:Number.isFinite(point.zMm) ? point.zMm + up : null
  }));
  return {fromMs:point.tMs, path};
}

function sameBasis(a,b) {
  if (a===b) return true;
  return sameDeclaration(a?.clock,b?.clock) && sameDeclaration(a?.timeBase,b?.timeBase) &&
    sameDeclaration(a?.timeOrigin,b?.timeOrigin) && sameDeclaration(a?.segmentMetadata?.clockOrigin,b?.segmentMetadata?.clockOrigin) &&
    sameDeclaration(a?.units,b?.units) && sameDeclaration(a?.frame,b?.frame) &&
    sameDeclaration(a?.coordinateFrame,b?.coordinateFrame) && sameDeclaration(a?.referenceFrame,b?.referenceFrame) &&
    sameDeclaration(a?.source,b?.source) && sameDeclaration(a?.sources,b?.sources) &&
    sameDeclaration(a?.sourceId,b?.sourceId) && sameDeclaration(a?.sourceLineage,b?.sourceLineage) &&
    sameDeclaration(a?.lineage,b?.lineage);
}

// An envelope gets copied onto every observation in its packet. A break
// starts a new run once, without splitting the rest of the packet.
function samePacketBasis(x,y) {
  return x===y || (sameBasis(x,y) &&
    (!y?.gapReason || sameDeclaration(x?.gapReason,y.gapReason)) &&
    (!y?.breakReason || sameDeclaration(x?.breakReason,y.breakReason)));
}

function continuousRecording(a,b) {
  return a.trip===b.trip && a.segment===b.segment && !b.point.gapReason && !b.point.breakReason &&
    sameBasis(a.point,b.point) && samePacketBasis(a.metadata,b.metadata) &&
    samePacketBasis(a.metadata?.handoff,b.metadata?.handoff) && samePacketBasis(a.metadata?.archive,b.metadata?.archive);
}

function collectObservations(rows, times) {
  const paths = [], entries = [];
  let previous, conflicts = 0;
  for (const row of rows) {
    const point = row.point;
    const time = point?.tMs;
    if (!Number.isFinite(time)) { previous = null; continue; }
    times.add(time);
    // Direct Comma capture splits at device-event gaps above 500 ms. The last
    // unexported event may be 249 ms after the previous archived sample.
    const direct = row.source === 'Comma capture' && previous?.row.source === 'Comma capture';
    const maximumInterval = direct ? 500 + 249 : maximumReplayIntervalMs;
    const sameRun = previous && row.gapAfter==null && (row.order ?? row.index) === (previous.row.order ?? previous.row.index) + 1 && time > previous.time &&
      time - previous.time <= maximumInterval && continuousRecording(previous.row,row);
    // Units, axes and clock declarations remain identical throughout a run.
    const validBasis = sameRun ? previous.validBasis : compatibleObservation(row,row);
    const continued = sameRun && validBasis;
    if (continued) previous.until = time;
    const connected=continued && previous.row.source===row.source && positioned(previous.row.point);
    if (positioned(point)) {
      if (!connected) paths.push([]);
      else previous.nextPosition=point;
      paths.at(-1).push(point);
    }
    if (row.alternatives?.length) conflicts++;
    previous = {row, time, validBasis, until:time, controls:recordedControls(point.telemetry), preview:previewAt(point)};
    // The archived model may publish only once per second. Keep the plan at its
    // own recorded pose and never carry a plan across a break in the evidence.
    const prior = entries.at(-1);
    if (connected && positioned(point) && !previous.preview && prior?.preview && time - prior.preview.fromMs <= 1000)
      previous.preview = prior.preview;
    entries.push(previous);
  }
  entries.sort((a, b) => a.time - b.time);
  return {paths, entries, conflicts};
}

function collectFits(pages, times) {
  const paths = [], spans = [];
  let previous, count = 0;
  for (const {artifact, start} of pages) {
    const sampler = createReplaySampler(artifact), samples = sampler.samples;
    count += samples.length;
    const connected = previous && artifact.parentHash === previous.artifact.hash &&
      start === previous.start + previous.sampler.samples.length && artifact.seed.time === previous.end;
    if (!connected) paths.push([]);
    const path = paths.at(-1);
    for (const sample of samples) {
      times.add(sample.tMs);
      // Resolve curves with the native CMC clock, including bends inside a single input.
      if (path.length && sample.yawMrad !== path.at(-1).yawMrad) {
        for (let t = path.at(-1).tMs + 100; t < sample.tMs; t += 100) path.push(sampler.at(t));
      }
      path.push(sample);
    }
    previous = {artifact, start, sampler, first:connected ? artifact.seed.time : samples[0].tMs, end:samples.at(-1).tMs};
    spans.push(previous);
  }
  return {paths, spans, count};
}

function fitAt(spans, time) {
  // At a page seam prefer the interval that produced the sample, including its input.
  const span = spans[upperBound(spans, time - 1, candidate => candidate.end)];
  if (!span || time < span.first || time > span.end) return {fitted:null, derivedInput:null};
  const {artifact, sampler} = span;
  const sampleIndex = upperBound(sampler.samples, time - 1, p => p.tMs);
  const input = artifact.inputs[sampleIndex - (artifact.parentHash === null ? 1 : 0)];
  const toMs = sampler.samples[sampleIndex]?.tMs;
  return {fitted:sampler.at(time), derivedInput:input && time > artifact.seed.time ?
    {fromMs:toMs - input[0], toMs, input} : null};
}

function terminalForecast(spans, lastTime, lastRawIndex, {driverId,event,vehicle}) {
  if (event) return predictionPath(restoreEvent(vehicle,event));
  const span = spans.at(-1);
  if (!span || span.end !== lastTime || span.start + span.sampler.samples.length - 1 < lastRawIndex) return null;
  const modules = pairing(span.artifact.component,driverId);
  const sampler = createForecastSampler(span.artifact, selectDriver(driverId), 1000);
  if (!sampler) return null;
  return predictionPath({...sampler,modules,page:span.artifact});
}

function predictionPath(sampler) {
  const forecast = sampler.forecast;
  const path = [sampler.at(forecast.fromMs)];
  if (forecast.input[3]) {
    for (let ms = 100; ms < forecast.input[0]; ms += 100)
      path.push(sampler.at(forecast.fromMs + ms));
  }
  path.push(forecast.predicted);
  return {...sampler, path};
}

function extents(paths, entries) {
  let bounds = null, usesPlane = false;
  function include(point) {
    const z = Number.isFinite(point.zMm) ? point.zMm : 0;
    if (!Number.isFinite(point.zMm)) usesPlane = true;
    const values = [point.xMm, point.yMm, z];
    if (!bounds) bounds = {min:values.slice(), max:values.slice()};
    for (let axis = 0; axis < 3; axis++) {
      bounds.min[axis] = Math.min(bounds.min[axis], values[axis]);
      bounds.max[axis] = Math.max(bounds.max[axis], values[axis]);
    }
  }
  for (const runs of Object.values(paths)) for (const run of runs) for (const point of run) include(point);
  for (const entry of entries) if (entry.preview?.fromMs === entry.time) entry.preview.path.forEach(include);
  return {bounds, usesPlane};
}

// Observation offsets and replay pages are already ordered by their storage keys.
// Keep original samples intact, even when a later fit accepted competing observations.
export function createSavedTrailRecord(observations, pages, options={}) {
  const retainedTimes = new Set();
  const raw = collectObservations(observations, retainedTimes);
  let fits, fitError, terminal, forecastError;
  try {
    const fitTimes = new Set();
    fits = collectFits(pages, fitTimes);
    for (const t of fitTimes) retainedTimes.add(t);
  } catch (error) {
    if (!raw.entries.length) throw error;
    fits = {paths:[], spans:[], count:0};
    fitError = error.message;
  }
  const sampleTimes = [], selectedEntries = [];
  let rawIndex = 0;
  for (const time of [...retainedTimes].sort((a, b) => a - b)) {
    // Two retained offsets can share a clock after an interrupted import. Each
    // original remains separately selectable. A synced fit shares the clock.
    do {
      sampleTimes.push(time);
      const entry=raw.entries[rawIndex]?.time === time ? raw.entries[rawIndex++] : null;
      selectedEntries.push(entry);
      for (const row of entry?.row.otherOffsets??[]) {
        sampleTimes.push(time);
        selectedEntries.push({row,time,until:time,controls:recordedControls(row.point.telemetry),preview:previewAt(row.point)});
      }
    } while (raw.entries[rawIndex]?.time === time);
  }
  try {
    if(!options.rangeOnly)
      terminal = terminalForecast(fits.spans, sampleTimes.at(-1), observations.at(-1)?.order!=null ? -1 : observations.at(-1)?.index ?? -1, options);
  } catch (error) {
    // A valid fitted endpoint near a coordinate limit can have no admissible future.
    forecastError = error.message;
  }
  const paths = {observed:raw.paths, fitted:fits.paths, predicted:terminal ? [terminal.path] : []};
  return {sampleRow:index=>selectedEntries[index]?.row,
    fitIntervals:fits.spans.map(({first,end,artifact})=>({first,end,hash:artifact.hash})),
    paths, terminal, pairing:terminal?.modules, forecast:terminal?.forecast, sampleTimes, times:sampleTimes, endTime:Math.max(terminal?.forecast.predicted.tMs ?? 0,sampleTimes.at(-1)),
    fitSampleCount:fits.count, fitError, forecastError, conflicts:raw.conflicts, ...extents(paths, raw.entries),
    at(clock, sampleIndex) {
      const time = Math.floor(clock);
      const selected = selectedEntries[sampleIndex];
      const entry = selected?.time === time ? selected : raw.entries[upperBound(raw.entries, time, row => row.time) - 1];
      const current = entry && time <= entry.until ? entry : null;
      const observation = current?.row ?? null;
      const preview = current?.preview && time - current.preview.fromMs <= 1000 ? current.preview : null;
      const f = terminal?.forecast;
      const forecast = f && time >= f.fromMs && time <= f.predicted.tMs ? f : null;
      return {observation, observed:positioned(observation?.point) ? observation.point : null,
        nextPosition:current?.nextPosition ?? null,
        recordedControls:current?.controls ?? [], preview, forecast, predicted:forecast ? terminal.at(time) : null,
        ...fitAt(fits.spans, time)};
    }
  };
}
