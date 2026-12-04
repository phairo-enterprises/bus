import assert from 'node:assert/strict';
import test from 'node:test';
import {parkedPhoneLink, createPhoneHandoffLink} from '../plate/comma-phone-handoff.js';

const trip = 'a'.repeat(32);
const sample = {tMs:710, xMm:890, telemetry:{standstill:true, speedMmps:0}};

test('parked marker carries identity and time without leaking pose or telemetry', () => {
  assert.equal(parkedPhoneLink({trip,segment:2,sample}), 'backupstrats-telemetry://handoff/'+trip+'/2/710');
  for (const invalid of [
    {trip:trip+'/x',segment:0,sample}, {trip,segment:-1,sample}, {trip,segment:0,sample:{tMs:1}},
    {trip,segment:0,sample:{...sample,telemetry:{standstill:false,gear:'drive',speedMmps:0}}},
    {trip,segment:0,sample:{...sample,telemetry:{standstill:true,gear:'park',speedMmps:8000}}}
  ]) assert.equal(parkedPhoneLink(invalid), null);
});

test('only a fresh local observation can launch a handoff', () => {
  const doc = new EventTarget(), link = new EventTarget();
  doc.createElement = () => link;
  link.removeAttribute = () => { delete link.href; };
  let time = 0;
  createPhoneHandoffLink(doc, () => time);
  const emit = () => doc.dispatchEvent(Object.assign(new Event('wf-comma-input'), {detail:{trip,segment:0,sample}}));
  emit();
  assert.equal(link.hidden, false);
  assert.equal(link.dispatchEvent(new Event('click', {cancelable:true})), true);
  time += 2501;
  assert.equal(link.dispatchEvent(new Event('click', {cancelable:true})), false);
  assert.equal(link.href, undefined);
  emit();
  doc.dispatchEvent(new Event('wf-comma-stale'));
  assert.equal(link.hidden, true);
  emit();
  doc.hidden = true;
  doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(link.hidden, true);
});
