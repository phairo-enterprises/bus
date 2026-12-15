import {cleanPreview, parseTrailChunk} from './comma-trail-store.js';
import {createCommaReplayCatchup} from './comma-replay-catchup.js';

export const COMMA_DIRECT_ORIGIN = 'http://192.168.66.1:12783';
export const COMMA_LIVE_MS = 1500;
// Both the native reader and direct HTTP client stamp the request start.
// Older replies can omit ageMs. An explicit invalid age is not a fresh fix.
export function commaObservedAt(requested, ageMs = 0, received = Date.now()) {
  if (!Number.isSafeInteger(requested) || !Number.isSafeInteger(ageMs) || ageMs < 0 ||
      !Number.isSafeInteger(received) || requested > received || received - requested + ageMs >= COMMA_LIVE_MS)
    return null;
  return requested - ageMs;
}
const verifiedInputs=new WeakSet();
// Keep the car controller on the newest pose. The LA display can also use
// every verified horizontal point in the same packet, without publishing
// private telemetry or adding the packet to a saved drive.
const motionWindows=new WeakMap();
export function motionSample({samples,start}){
  const sample=samples.at(-1);
  motionWindows.set(sample,samples.map(({xMm,yMm,tMs},i)=>({xMm,yMm,tMs,index:start+i})));
  return sample;
}
export const motionWindow=sample=>motionWindows.get(sample);
export function deliverCommaInput(doc,detail){
  const event=new CustomEvent('wf-comma-input',{detail});
  verifiedInputs.add(event);
  try{doc.dispatchEvent(event);}finally{verifiedInputs.delete(event);}
}
export const verifiedCommaInput=event=>verifiedInputs.has(event);
export function isCommaLocalOrigin(location) {
  return location?.origin === COMMA_DIRECT_ORIGIN;
}

// A live sample is deliberately independent of archive writes and replay. The
// cumulative local pose is sufficient after a suspension, even if points were missed.
export function latestCommaInput(data, cursor) {
  if (data?.schema !== 'wf.comma.live.v1' || !['live','waiting'].includes(data.state))
    throw Error('Unknown comma motion response.');
  if (data.state === 'waiting') return {waiting:true};
  if (!data.chunk) return {};
  if (!Array.isArray(data.chunk.samples) || data.chunk.samples.length > 32) throw Error('Invalid live window.');
  const {trip,segment,start,samples} = parseTrailChunk(data.chunk);
  const next = start + samples.length;
  if (data.next !== next) throw Error('Invalid live cursor.');
  if (cursor?.trip === trip && (segment < cursor.segment || (segment === cursor.segment && next <= cursor.next))) return {};
  const input={trip,segment,sample:motionSample({samples,start}),preview:cleanPreview(data.preview)};
  // A request timestamp without recorder age bounds delivery only.
  if(Number.isSafeInteger(data.ageMs) && data.ageMs>=0)input.recorderAgeMs=data.ageMs;
  return {cursor:{trip,segment,next},input};
}

export function attachCommaInput(browser, initial = {}) {
  if (!isCommaLocalOrigin(browser.location)) return;
  const doc = browser.document, now = () => browser.Date?.now() ?? Date.now();
  const catchup = createCommaReplayCatchup(browser);
  let enabled = initial.enabled !== false, details = Boolean(initial.details);
  let cursor = null, timer, active, stale = true, generation = 0;

  function lostSignal(reason='disconnected') {
    if (!stale) {
      doc.dispatchEvent(new CustomEvent('wf-comma-stale',{detail:{reason}}));
      catchup.settled();
    }
    stale = true;
  }
  function stop() {
    generation++;
    browser.clearTimeout(timer);
    active?.abort();
    active = null;
  }
  async function poll() {
    if (!enabled || doc.hidden || active) return;
    const epoch = generation;
    const query = new URLSearchParams();
    if (cursor) for (const [key,value] of Object.entries(cursor)) query.set(key,String(value));
    if (details) query.set('details','1');
    const controller = new AbortController();
    active = controller;
    const timeout = browser.setTimeout(() => controller.abort(),COMMA_LIVE_MS);
    let delay = 250;
    try {
      const requested = now();
      const response = await browser.fetch('/wf-trails/live' + (query.size ? '?' + query : ''), {
        signal:controller.signal, cache:'no-store', mode:'same-origin', redirect:'error'
      });
      if (!response.ok) throw Error('Comma motion unavailable.');
      const data = await response.json();
      if (epoch !== generation || controller.signal.aborted) return;
      const result = latestCommaInput(data,cursor);
      if (result.waiting) { lostSignal('waiting'); delay = 750; }
      if (result.input) {
        cursor = result.cursor;
        catchup.observe(result.cursor);
        const observedAtMs = commaObservedAt(requested, data.ageMs, now());
        if (observedAtMs === null) lostSignal('stale');
        else {
          stale = false;
          deliverCommaInput(doc,{...result.input,observedAtMs});
        }
      }
    } catch {
      if (epoch === generation) { lostSignal(); delay = 1000; }
    } finally {
      browser.clearTimeout(timeout);
      if (epoch === generation) {
        active = null;
        if (enabled && !doc.hidden) timer = browser.setTimeout(poll,delay);
      }
    }
  }
  function restart() {
    stop();
    if (!enabled || doc.hidden) { catchup.pause(); lostSignal(); return; }
    catchup.resume();
    poll();
  }
  doc.addEventListener('wf-comma-config',event => {
    const config = event.detail || {};
    if (enabled === config.enabled && details === config.details) return;
    enabled = config.enabled !== false;
    details = Boolean(config.details);
    cursor = null;
    restart();
  });
  doc.addEventListener('visibilitychange',restart);
  browser.addEventListener('pagehide',() => { stop(); catchup.pause(); lostSignal(); });
  browser.addEventListener('pageshow',restart);
  poll();
}
