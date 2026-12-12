import {canonicalJson} from '../local-world/cards/referee/state/canonical-json.js';
import {replayDigest} from './replay-digest.js';
import {replayForecast,replayPage,verifyReplayContinuation} from './character-path-replay.js';
import {readVehicle, updateVehicle} from './pass-app-vehicle-store.js';

const schema = 'wf.max.consumed-prediction.v1';
const archive = 'wf.max.predictions.v1';
const digest = value=>replayDigest(canonicalJson(value));
const hex = value=>typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const exact = (value,names)=>value && Object.keys(value).length===names.length && names.every(name=>Object.hasOwn(value,name));
const same = (a,b)=>canonicalJson(a)===canonicalJson(b);
function check(condition) {
  if (!condition) throw Error('Invalid retained prediction or source revision.');
}

// No observations or device metadata in a replay package. The digest names
// the exact evidence revision without promoting inferred controls to evidence.
export function observationRevision(rows) {
  if (!rows.length) return null;
  return replayDigest(JSON.stringify(rows));
}

export function consumedEvent({trip,segment},terminal,observations,supersedes=null) {
  const {forecast,modules,page,seed,returned} = terminal;
  const body = {schema,entity:'local-comma-car',trip,segment,modules,page,observations,
    seed,horizonMs:forecast.input[0],returned,forecast,supersedes};
  return {...body,id:digest(body)};
}

export function restoreEvent(key,event) {
  const {id,...body} = event;
  const {modules,page,observations,seed,horizonMs,returned,forecast,supersedes} = body;
  check(body.schema===schema && body.entity==='local-comma-car' && key.trip===body.trip &&
    key.segment===body.segment && digest(body)===id && (!supersedes || hex(supersedes)) &&
    (observations===null || hex(observations)));
  check(exact(body,['schema','entity','trip','segment','modules','page','observations','seed','horizonMs','returned','forecast','supersedes']) &&
    exact(modules,['cmc','driver']));
  const {cmc,driver} = modules;
  for (const module of [cmc,driver]) check(exact(module,['id','revision','parameters','parameterHash']));
  check(/^[a-z0-9.-]{1,128}$/i.test(driver.id) && exact(driver.parameters,['recentWindow']) &&
    Number.isSafeInteger(driver.parameters.recentWindow) && driver.parameters.recentWindow>0 && driver.parameters.recentWindow<=4);
  check(cmc.id===page.component.kind && cmc.revision===1 && same(cmc.parameters,page.component) &&
    cmc.parameterHash===digest(page.component) && typeof driver.id==='string' &&
    Number.isSafeInteger(driver.revision) && driver.revision>0 &&
    driver.parameterHash===digest(driver.parameters) && same(returned,forecast.input));
  const sampler = replayForecast(page,driver.id,horizonMs,forecast.input);
  check(same(sampler.seed,seed) && same(sampler.forecast,forecast));
  return {...sampler,forecast,modules,page};
}

export function currentEvent(row,pages,observations) {
  const active = row.events?.find(event=>event.id===row.active);
  // A changed evidence record need not alter the terminal fit. A replay of
  // unchanged admitted inputs must never invoke a driver merely for a new
  // corroboration, partial field or conflicting alternative.
  const page=pages.at(-1)?.artifact.hash;
  if (!active || active.page.hash!==page || active.modules.driver.id!==row.driverId ||
      observations.some(row=>row.point.tMs>active.forecast.fromMs)) return null;
  return active;
}

export async function retainPrediction(key,event,expected,current,correction) {
  return updateVehicle(key,row=>{
    if (row.revision!==expected.revision || (row.active??null)!==event.supersedes)
      throw Error('Recording changed. Reopen the saved drive.');
    return {...row,correction,driverId:event.modules.driver.id,events:[...(row.events??[]),event],
      active:event.id,activeBasis:correction?.basis??event.page.hash};
  },current);
}

export function retainCorrection(key,correction,expected,current) {
  return updateVehicle(key,row=>{
    if (row.revision!==expected.revision) throw Error('Recording changed. Reopen the saved drive.');
    return {...row,correction};
  },current);
}

// Monotonic request identity also invalidates A → B → A. Scope each gate to
// one viewer visit. A closed visit can never reactivate an older request.
export function predictionRequests() {
  let generation=0, closed=false;
  return {
    begin(source,driver) {
      const request=++generation;
      return (latestSource=source,latestDriver=driver)=>!closed && request===generation &&
        source===latestSource && driver===latestDriver;
    },
    close() { closed=true; generation++; }
  };
}

// The optional attachment on the first page has a separate digest. The v1
// fitted page, replay chain and final drive seal retain their legacy hashes.
export async function exportPredictions(key,terminalHash) {
  const row=await readVehicle(key);
  if (!row.events?.length) return;
  const body = {schema:archive,source:key.artifact.hash,events:row.events,active:row.active??null,activeBasis:row.activeBasis??null};
  // Include only revised virtual pages, source digests and timing ranges.
  // Raw measurement packets and model diagnostics stay in the evidence store.
  if (row.correction?.basis && row.correction.basis===await terminalHash()) {
    const {id,previous,basis,source,result,prefix,suffix,changed,selection}=row.correction;
    body.correction={id,previous,basis,source,result,prefix,changed,selection,
      suffix:suffix.map(({start,artifact})=>({start,artifact}))};
  }
  const attachment = {...body,hash:digest(body)};
  validatePredictions({...key,predictions:attachment});
  return attachment;
}

export function validatePredictions(key) {
  if (!Object.hasOwn(key,'predictions')) return;
  const {hash,...body} = key.predictions;
  check(key.start===0 && body.schema===archive && body.source===key.artifact.hash &&
    digest(body)===hash && Array.isArray(body.events) && body.events.length);
  const seen = new Set();
  for (const event of body.events) {
    restoreEvent(key,event);
    check(!seen.has(event.id) && (event.supersedes===null || seen.has(event.supersedes)));
    seen.add(event.id);
  }
  check(body.active===null || seen.has(body.active));
  check(body.activeBasis==null || hex(body.activeBasis));
  if (body.correction) {
    const {id,previous,basis,source,result,prefix,suffix,changed,selection}=body.correction;
    check(exact(body.correction,['id','previous','basis','source','result','prefix','suffix','changed','selection']));
    check(hex(basis) && hex(source) && hex(result) && (previous===null || hex(previous)) &&
      id===replayDigest(JSON.stringify([basis,source,result,previous])) &&
      Number.isSafeInteger(prefix) && prefix>=0 && Array.isArray(suffix) &&
      Array.isArray(changed) && changed.every(range=>Array.isArray(range) && range.length===2 &&
        range.every(Number.isSafeInteger) && range[0]>=0 && range[0]<=range[1]) &&
      selection && Object.entries(selection).every(([t,n])=>/^\d+$/.test(t) && Number.isSafeInteger(n) && n>=0));
    let prior,end;
    for (const page of suffix) {
      check(exact(page,['start','artifact']) && Number.isSafeInteger(page.start) && page.start>=0);
      if (prior) {
        check(page.start===end);
        verifyReplayContinuation(page.artifact,page.artifact.parentHash===null ? null : prior);
      }
      const count=replayPage(page.artifact).length;
      check(count<=16);
      prior=page.artifact;
      end=page.start+count;
    }
    check((prior?.hash??basis)===result);
  }
}

export async function importPredictions(key) {
  if (!key.predictions) return;
  validatePredictions(key);
  await updateVehicle(key,row=>{
    const existing = new Set(row.events?.map(event=>event.id));
    const added=key.predictions.events.filter(event=>!existing.has(event.id));
    if (!added.length) return;
    const events=[...(row.events??[]),...added];
    // Import beside local history. An older portable selection must never
    // switch an already active local vehicle back to a prior provider.
    if (row.events?.length) return {...row,events};
    const active=key.predictions.active;
    const correction=key.predictions.correction ? {...key.predictions.correction,problems:[]} : undefined;
    return {...row,events,active,correction,activeBasis:key.predictions.activeBasis,driverId:events.find(e=>e.id===active)?.modules.driver.id};
  });
}
