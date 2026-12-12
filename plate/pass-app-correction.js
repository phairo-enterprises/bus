import {fitReplayPage,prefixReplayPage,extendReplayPage,replayPage,maximumReplayIntervalMs,verifyReplayContinuation} from './character-path-replay.js';
import {observationRevision} from './pass-app-predictions.js';
import {compatibleObservation} from './pass-app-observations.js';
import {replayDigest} from './replay-digest.js';

const complete = p=>['xMm','yMm','zMm','yawMrad'].every(k=>Number.isSafeInteger(p[k]));
const endHash = pages=>pages.at(-1)?.artifact.hash ?? null;

// The displayed sample can combine compatible measurements at exactly one
// timestamp. Conflicting packets stay intact beside the selected reading.
// No missing axis, control or heading is copied from the fit or another time.
const poseFields=['xMm','yMm','zMm','yawMrad'];
const measured=['speedMmps','pitchMrad','standstill','gear','gasPressed','brakePressed',
  'steeringMdeg','commandAccelMmps2','accelMmps2','preview'];
function combine(first,choices) {
  const point={...first.point};
  if (point.telemetry) point.telemetry={...point.telemetry};
  const alternatives=[],supplements=[];
  function conflicts(a,b,keys) {
    return keys.some(k=>a?.[k]!=null && b?.[k]!=null && JSON.stringify(a[k])!==JSON.stringify(b[k]));
  }
  for (const choice of choices) {
    if (choice===first) continue;
    const extra=choice.point;
    if (!compatibleObservation(choice,first) || conflicts(point,extra,poseFields) ||
        conflicts(point.telemetry,extra.telemetry,measured)) {
      alternatives.push(choice);
      continue;
    }
    const fields=[];
    for (const key of poseFields) {
      if (point[key]==null && extra[key]!=null) { point[key]=extra[key]; fields.push(key); }
    }
    for (const key of measured) {
      if (point.telemetry?.[key]==null && extra.telemetry?.[key]!=null) {
        (point.telemetry??={})[key]=extra.telemetry[key];
        fields.push(key);
      }
    }
    if (fields.length) supplements.push({source:choice.source,index:choice.index,fields});
  }
  return {...first,point,alternatives,supplements};
}

// Observation offsets identify evidence slots. Delayed observations can have
// timestamps between two contiguous offsets. Retain the first value at a clock
// conflict, including a first value with a worse fit residual.
function timeline(rows, retained) {
  const clocks = new Map(), gaps = new Map();
  // Chronological order can change when an offset arrives late. Only mark
  // holes in the original, offset-ordered source, never a clock permutation.
  let prior;
  for (const row of rows) {
    if (prior && row.index>prior.index+1) gaps.set(row.point,prior.index);
    prior=row;
    for (const {point,source,metadata,corroborations} of [row,...row.alternatives??[]]) {
      const time=point.tMs;
      if (!clocks.has(time)) clocks.set(time,[]);
      clocks.get(time).push({index:row.index,point,source,metadata,corroborations});
    }
  }
  const selected={},ordered=[];
  let reviewSupplements=false;
  for (const time of [...clocks.keys()].sort((a,b)=>a-b)) {
    const choices=clocks.get(time);
    const first=choices.find(row=>row.index===retained?.[time]) ?? choices[0];
    if (choices.length>1) {
      selected[time]=first.index;
      // Older revisions could fill a missing axis from an incompatible
      // observation. Only those clocks require a check against the original.
      if (!complete(first.point) && choices.some(other=>other!==first &&
          poseFields.some(k=>first.point[k]==null && other.point[k]!=null) &&
          !compatibleObservation(other,first))) reviewSupplements=true;
    }
    const entry={...combine(first,choices),order:ordered.length};
    if (choices.length>1) {
      // A single clock governs fitting. Keep other original offsets at that
      // clock selectable without adding a second input to the simulation.
      const indices=new Set([first.index]);
      for (const choice of choices) {
        if (indices.has(choice.index)) continue;
        indices.add(choice.index);
        (entry.otherOffsets??=[]).push({...choice,order:entry.order});
      }
    }
    if (gaps.has(first.point)) entry.gapAfter=gaps.get(first.point);
    ordered.push(entry);
  }
  return {ordered,selected,reviewSupplements};
}

// Refit only a changed suffix of a continuous run. A gap bounds propagation.
// Each following independent run can reuse the original verified pages.
function refit(ordered,pages) {
  const available=new Map(), positions=new Set();
  for (const page of pages) {
    const samples=replayPage(page.artifact);
    available.set(samples[0].tMs,{page,samples});
    for (const point of samples) positions.add(point.tMs);
  }
  const targets=ordered.filter(row=>complete(row.point));
  const targetTimes=new Set(targets.map(row=>row.point.tMs));
  // A retained CMC pose is never used as a stand-in for a missing observation.
  // Keep the original replay separate when an imported fit lacks source data.
  if ([...positions].some(time=>!targetTimes.has(time)))
    return {pages,problems:['Refit requires complete source poses for the original replay.'],changed:[]};

  const runs=[];
  let previous;
  for (const row of targets) {
    const limit=previous?.source==='Comma capture' && row.source==='Comma capture' ? 749 : maximumReplayIntervalMs;
    if (!previous || row.point.tMs-previous.point.tMs>limit) runs.push([]);
    runs.at(-1).push(row.point);
    previous=row;
  }
  const revised=[],changed=[],problems=[];
  let start=0;
  for (const run of runs) {
    let prior=null,offset=0,first=null,extend=0;
    function append(artifact,length) {
      revised.push({start,artifact});
      start+=length;
      offset+=length;
      prior=artifact;
    }
    while (offset<run.length) {
      const point=run[offset], original=available.get(point.tMs);
      // Identity and clock govern reuse. A fitted coordinate mismatch is never
      // grounds for rejecting an observation or choosing an alternative.
      if (original && original.page.artifact.parentHash===(prior?.hash??null)) {
        let keep=0;
        while (keep<original.samples.length && original.samples[keep].tMs===run[offset+keep]?.tMs) keep++;
        if (keep) {
          const old=original.page.artifact;
          append(keep===original.samples.length ? old : prefixReplayPage(old,keep),keep);
          if (keep<original.samples.length) extend=16-keep;
          continue;
        }
      }
      first??=point.tMs;
      // Keep the admitted prefix in the same control window when a late
      // observation splits a page. This preserves the recent-driver history.
      if (extend) {
        const tail=run.slice(offset,offset+extend);
        extend=0;
        try {
          prior=extendReplayPage(prior,tail);
          revised.at(-1).artifact=prior;
          offset+=tail.length;
          start+=tail.length;
          continue;
        } catch { /* The single-step fallback below localizes the break. */ }
      }
      const batch=run.slice(offset,offset+16);
      try {
        append(fitReplayPage(batch,prior),batch.length);
      } catch {
        // Preserve the longest supported interval. Start a fresh measured seed
        // after an unsupported transition, without joining the two traces.
        try { append(fitReplayPage([point],prior),1); }
        catch (error) {
          problems.push(point.tMs+' ms · '+error.message);
          append(fitReplayPage([point]),1);
        }
      }
    }
    if (first!==null) changed.push([first,run.at(-1).tMs]);
  }
  return {pages:revised,changed,problems};
}

export function restorePages(original,correction) {
  if (correction.basis!==endHash(original) || correction.prefix>original.length)
    throw Error('Correction requires the original replay revision.');
  const pages=[...original.slice(0,correction.prefix),...correction.suffix];
  let previous=pages[correction.prefix-1];
  let start=previous ? previous.start+replayPage(previous.artifact).length : 0;
  for (const page of correction.suffix) {
    if (page.start!==start) throw Error('Correction has a missing control interval.');
    verifyReplayContinuation(page.artifact,page.artifact.parentHash===null ? null : previous?.artifact);
    start+=replayPage(page.artifact).length;
    previous=page;
  }
  if (correction.result!==endHash(pages)) throw Error('Correction has a different terminal revision.');
  return pages;
}

export function correctDrive(rows,original,history,priorRows=[]) {
  const source=observationRevision(rows),basis=endHash(original);
  const parent=history?.basis===basis ? history : null;
  const selection=parent?.selection ?? {};
  const retained={...selection};
  for (const row of priorRows) retained[row.point.tMs]??=row.index;
  const {ordered,selected,reviewSupplements}=timeline(rows,retained);
  const pages=parent ? restorePages(original,parent) : original;
  const sameSource=parent?.source===source;
  if (sameSource && !reviewSupplements) return {ordered,pages,correction:parent};
  const next=refit(ordered,reviewSupplements?original:pages);
  if (sameSource && pages.length===next.pages.length &&
      pages.every(({artifact},i)=>artifact.hash===next.pages[i].artifact.hash))
    return {ordered,pages,correction:parent};
  let prefix=0;
  while (prefix<original.length && original[prefix].artifact.hash===next.pages[prefix]?.artifact.hash) prefix++;
  const result=endHash(next.pages);
  const id=replayDigest(JSON.stringify([basis,source,result,parent?.id??null]));
  const correction={id,previous:parent?.id??null,basis,source,result,prefix,
    suffix:next.pages.slice(prefix),selection:selected,changed:next.changed,problems:next.problems};
  return {ordered,pages:next.pages,correction};
}
