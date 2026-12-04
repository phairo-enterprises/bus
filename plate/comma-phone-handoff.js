// A segment's sample time is unique. It identifies a join without disclosing
// a physical position or equating the vehicle axes with the phone's axes.
export function parkedPhoneLink(input) {
  const {trip, segment, sample} = input ?? {};
  const telemetry = sample?.telemetry;
  if (typeof trip !== 'string' || !/^[a-f0-9]{32}$/.test(trip) ||
      !Number.isInteger(segment) || segment < 0 || segment > 0xffffffff ||
      !Number.isSafeInteger(sample?.tMs) || sample.tMs < 0 || !telemetry) return null;
  if (telemetry.standstill !== true && telemetry.gear !== 'park') return null;
  if (Number.isFinite(telemetry.speedMmps) && Math.abs(telemetry.speedMmps) > 300) return null;
  return 'backupstrats-telemetry://handoff/' + trip + '/' + segment + '/' + sample.tMs;
}

export function createPhoneHandoffLink(doc, now = () => performance.now()) {
  const link = doc.createElement('a');
  link.className = 'panel-option';
  link.textContent = 'Continue on foot with Android recorder';
  link.hidden = true;
  let received = -Infinity;
  function clear() {
    received = -Infinity;
    link.removeAttribute('href');
    link.hidden = true;
  }
  doc.addEventListener('wf-comma-input', event => {
    const url = parkedPhoneLink(event.detail);
    if (!url) { clear(); return; }
    received = now();
    link.href = url;
    link.hidden = false;
  });
  doc.addEventListener('wf-comma-stale', clear);
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) clear(); });
  link.addEventListener('click', event => {
    if (now() - received > 2500) { event.preventDefault(); clear(); }
  });
  return link;
}
