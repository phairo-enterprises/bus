import {parseTrailChunk} from './comma-trail-store.js';
import {scanCaptureFile} from './comma-trail-import.js';
import {fitCarPath} from './car-input-fit.js';
import {estimateCarRoadProfile} from './car-road-profile.js';

const clipMs=60000;
// Keep only the local pose plus measured signals used for inversion. In the
// recorder pitch is nose-up and the signed speed follows the road surface.
export function measuredCarPoint(p) {
  const {tMs,xMm,yMm,zMm,yawMrad}=p;
  const point={tMs,xMm,yMm,zMm,yawMrad};
  if (p.telemetry) {
    const pitch=p.telemetry.pitchMrad/1000;
    point.speedMmps=Math.round(p.telemetry.speedMmps*Math.cos(pitch));
    point.gradePermille=Math.round(1000*Math.tan(pitch));
  }
  return point;
}

export function fitMeasuredClip(points) {
  const first=points[0];
  let road={gradePermille:first?.gradePermille??0,gradeChangePer100m:0};
  let gradeSource=first?.gradePermille===undefined?'flat assumption':'initial measured pitch';
  let result=fitCarPath(points,road);
  const roadMismatch=result.reason==='unsupported-elevation' || result.exceeded?.includes('verticalMm');
  if (!result.ok && (roadMismatch || result.reason==='unsupported-grade')) {
    const fittedRoad=estimateCarRoadProfile(points)??estimateCarRoadProfile(points,{curved:false});
    if (fittedRoad && (fittedRoad.gradePermille!==road.gradePermille || fittedRoad.gradeChangePer100m)) {
      const second=fitCarPath(points,fittedRoad);
      // Both attempts consume actual solver work, including a failed first fit.
      second.stats.attempts+=result.stats.attempts;
      second.stats.simulatedTicks+=result.stats.simulatedTicks;
      result=second;road=fittedRoad;gradeSource='fitted once to clip elevation';
    }
  }
  return {...result,startMs:first?.tMs,endMs:points.at(-1)?.tMs,gradeSource,...road};
}

// The live cursor may repeat an overlap, skip ahead after tab suspension,
// or change origin after signal loss. Never join observations across a break.
export function liveCarWindow() {
  let trip,segment,next,points=[];
  return {
    add(chunk) {
      const end=chunk.start+chunk.samples.length;
      const same=trip===chunk.trip && segment===chunk.segment;
      if (same && end<=next) return;
      if (!same || chunk.start>next) {
        points=[]; next=chunk.start; trip=chunk.trip; segment=chunk.segment;
      }
      for (const sample of chunk.samples.slice(next-chunk.start)) {
        const point=measuredCarPoint(sample);
        if (points.length && point.tMs<=points.at(-1).tMs) points=[];
        points.push(point);
      }
      next=end;
      const cutoff=points.at(-1).tMs-clipMs;
      const first=points.findIndex(p=>p.tMs>=cutoff);
      if (first>0) points=points.slice(first);
    },
    read(){return points.slice();}
  };
}

// Select a bounded interval from the ORIGINAL device capture. A full trip
// may contain separate local origins; only the chosen segment may contribute.
export async function fitCaptureClip(file,segment,offsetMs,durationMs=clipMs) {
  if (!Number.isSafeInteger(segment) || segment<0 || !Number.isSafeInteger(offsetMs) || offsetMs<0 ||
      !Number.isSafeInteger(durationMs) || durationMs<1 || durationMs>clipMs)
    throw Error('Choose a segment, a nonnegative start and a duration of up to 60 seconds.');
  const points=[];
  let trip,next,firstTime,lastTime;
  await scanCaptureFile(file,raw=>{
    const chunk=parseTrailChunk(raw);
    if (chunk.segment!==segment) return;
    if (trip===undefined) {
      trip=chunk.trip;
      next=chunk.start;
      firstTime=chunk.samples[0].tMs;
    }
    if (trip!==chunk.trip || next!==chunk.start) throw Error('Capture has mixed trips or a break in sample offsets.');
    for (const sample of chunk.samples) {
      if (sample.tMs<=lastTime) throw Error('Capture timestamps run backwards.');
      lastTime=sample.tMs;
      const elapsed=sample.tMs-firstTime;
      if (elapsed>=offsetMs && elapsed-offsetMs<=durationMs) points.push(measuredCarPoint(sample));
    }
    next+=chunk.samples.length;
  });
  if (points.length<2) throw Error('The selected interval needs at least two original observations.');
  return fitMeasuredClip(points);
}
