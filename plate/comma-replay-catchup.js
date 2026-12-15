// Live packets describe the newest pose. Only full, contiguous archive chunks
// enter the fitter; a live cursor is a target, never a saved replay receipt.
import {appendDrivingChunk, listDrivingSegments} from './comma-replay-client.js';

const segmentKey = (trip, segment) => trip + '/' + segment;
const validCount = n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
const validHash = hash => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash);

export function createCommaReplayCatchup(browser, {
  list = listDrivingSegments, append = appendDrivingChunk, now = Date.now
} = {}) {
  const positions = new Map(), jobs = new Map(), scanTrips = new Set();
  let initialized = false, paused = false, running = false, timer = null, due = Infinity;
  let controller, scan, scanDue = 0, failures = 0, last = null;

  function schedule() {
    if (paused || running) return;
    let next = scan || scanTrips.size ? scanDue : Infinity;
    for (const job of jobs.values()) next = Math.min(next, job.due);
    if (next >= due) return;
    if (timer !== null) browser.clearTimeout(timer);
    due = next;
    timer = browser.setTimeout(step, Math.max(0, next - now()));
  }

  function target(trip, segment, count) {
    const key = segmentKey(trip, segment);
    if ((positions.get(key) ?? 0) >= count) return;
    const job = jobs.get(key);
    if (job) job.count = Math.max(job.count, count);
    else jobs.set(key, {key, trip, segment, count, due:now() + 1200, failures:0});
  }

  function requestIndex(trip) {
    if (!trip) return;
    scanTrips.add(trip);
    if (!scan && scanTrips.size === 1 && !failures) scanDue = now() + 1200;
  }

  async function fetchJson(path, signal) {
    const res = await browser.fetch(path, {signal, cache:'no-store', mode:'same-origin', redirect:'error'});
    if (!res.ok) throw Error('The comma recording is not available yet.');
    return res.json();
  }

  async function readIndex(signal) {
    if (!scan) { scan = {trips:new Set(scanTrips), offset:0}; scanTrips.clear(); }
    const data = await fetchJson('/wf-trails/runs?offset=' + scan.offset, signal);
    if (!Array.isArray(data.runs) || data.runs.length > 50 || typeof data.more !== 'boolean' || (data.more && !data.runs.length))
      throw Error('Invalid comma recording index.');
    for (const run of data.runs) {
      if (!scan.trips.has(run.trip)) continue;
      if (!Array.isArray(run.segments) || run.segments.some(s => !s || !validCount(s.segment) || !validCount(s.count)))
        throw Error('Invalid comma recording segments.');
      for (const s of run.segments) target(run.trip, s.segment, s.count);
      scan.trips.delete(run.trip);
    }
    if (scan.trips.size && data.more) scan.offset += data.runs.length;
    else scan = null;
    failures = 0;
    scanDue = now() + 100;
  }

  async function readChunk(job, signal) {
    const start = positions.get(job.key) ?? 0;
    if (start >= job.count) { jobs.delete(job.key); return; }
    const query = new URLSearchParams({trip:job.trip, segment:String(job.segment), start:String(start)});
    const {chunk} = await fetchJson('/wf-trails/chunk?' + query, signal);
    if (chunk?.trip !== job.trip || chunk.segment !== job.segment || chunk.start !== start ||
        !Array.isArray(chunk.samples) || !chunk.samples.length || chunk.samples.length > 512)
      throw Error('The comma returned a different recording window.');
    if (signal.aborted) return;
    const receipt = await append(chunk);
    const end = start + chunk.samples.length;
    // The worker can also confirm a previously retained suffix. A legacy
    // receipt with no separate fit cursor only confirms the requested range.
    const confirmed = receipt?.replayNext === undefined ? end : receipt.replayNext;
    if (receipt?.trip !== job.trip || receipt.segment !== job.segment || !validHash(receipt.replayHash) ||
        !validCount(receipt.next) || !validCount(confirmed) || confirmed < end || confirmed > receipt.next)
      throw Error('The movement replay did not confirm the requested recording window.');
    positions.set(job.key, confirmed);
    if (confirmed >= job.count) jobs.delete(job.key);
    else { job.failures = 0; job.due = now() + 50; }
    browser.document.dispatchEvent(new CustomEvent('wf-comma-replay-saved', {detail:receipt}));
  }

  async function step() {
    timer = null; due = Infinity;
    if (running || paused) return;
    running = true;
    controller = new AbortController();
    const signal = controller.signal;
    const timeout = browser.setTimeout(() => controller.abort(), 8000);
    let job;
    try {
      if (!initialized) {
        for (const row of await list()) if (validHash(row.replayHash) && validCount(row.replayNext) &&
            validCount(row.next) && row.replayNext <= row.next)
          positions.set(segmentKey(row.trip, row.segment), row.replayNext);
        initialized = true;
      }
      if (paused || signal.aborted) return;
      if ((scan || scanTrips.size) && scanDue <= now()) await readIndex(signal);
      else {
        job = [...jobs.values()].find(item => item.due <= now());
        if (job) await readChunk(job, signal);
      }
    } catch (error) {
      if (!paused) {
        const attempts = job ? ++job.failures : ++failures;
        const retry = now() + Math.min(60000, 1500 * 2 ** Math.min(attempts - 1, 6));
        if (job) job.due = retry;
        else {
          scanDue = retry;
          // Opening the replay store failed; the same dependency blocks all jobs.
          if (!initialized) for (const pending of jobs.values()) pending.due = Math.max(pending.due, retry);
        }
        if (attempts === 1) browser.document.dispatchEvent(new CustomEvent('wf-comma-replay-error',
          {detail:{message:error?.message || 'Drive replay catch-up paused.', trip:job?.trip, segment:job?.segment}}));
      }
    } finally {
      browser.clearTimeout(timeout);
      controller = null;
      running = false;
      schedule();
    }
  }

  return {
    observe(cursor) {
      if (last?.trip !== cursor.trip || last.segment !== cursor.segment) {
        requestIndex(last?.trip); requestIndex(cursor.trip);
      }
      last = cursor;
      target(cursor.trip, cursor.segment, cursor.next);
      schedule();
    },
    settled() { requestIndex(last?.trip); schedule(); },
    pause() {
      paused = true;
      browser.clearTimeout(timer); timer = null; due = Infinity;
      controller?.abort();
    },
    resume() { paused = false; requestIndex(last?.trip); schedule(); }
  };
}
