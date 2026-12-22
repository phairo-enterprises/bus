import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker, {ExitTicket} from '../edge/exit-ticket.mjs';
import {actionsFor, newProposal, send, transition} from '../exit-ticket/ticket-api.js';

test('one fictional proposal, separate roles and independent owner decisions', async t => {
  const proposal = newProposal();
  const {id} = proposal;
  const provisioner = crypto.randomUUID().replaceAll('-', '') + crypto.randomUUID().replaceAll('-', '');
  let records = new Map();
  let creations = 0;

  // Sequential fixture only. Substitute the object namespace and volatile storage,
  // leaving routing, validation, role checks and transitions to the actual Worker.
  const storage = {
    async transaction(run) {
      const draft = structuredClone(records);
      const response = await run({
        get: key => draft.get(key),
        put: (key, value) => draft.set(key, value)
      });
      records = draft;
      return response;
    }
  };
  const env = {
    EXIT_TICKET_PROVISIONER: provisioner,
    EXIT_TICKETS: {
      idFromName: name => name,
      get(name) {
        assert.equal(name, id);
        return new ExitTicket({storage}, env);
      }
    }
  };
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async (path, options) => {
    assert.equal(path, '/api/exit-ticket/' + id);
    const request = new Request(new URL(path, 'https://backupstrats.com'), options);
    const response = await worker.fetch(request, env);
    if (response.status === 201) creations++;
    return response;
  };

  const fields = new FormData();
  fields.set('criterion', 'Fictional gauge reading');
  fields.set('unit', 'mm');
  fields.set('operator', 'at-most');
  fields.set('target', '5');
  fields.set('key', provisioner);
  const {shopKey, ownerKey} = await proposal.submit(fields);
  assert.ok(shopKey && ownerKey && shopKey !== ownerKey);
  await assert.rejects(proposal.submit(fields), /already in use/);
  fields.delete('key');
  assert.equal(creations, 1);
  assert.equal(records.size, 1);
  await assert.rejects(send(id, provisioner), /Unknown ticket or access key/);

  const shop = await send(id, shopKey);
  const owner = await send(id, ownerKey);
  assert.equal(shop.role, 'shop');
  assert.equal(owner.role, 'owner');
  assert.deepEqual(owner, {
    role: 'owner', criterion: 'Fictional gauge reading', unit: 'mm',
    operator: 'at-most', target: 5, status: 'proposed', version: 1, evidence: null
  });
  assert.deepEqual(shop, {...owner, role: 'shop'});
  assert.deepEqual(actionsFor(shop), []);
  assert.deepEqual(actionsFor(owner), ['agree']);
  const forbidden = /role cannot take this action/;
  await assert.rejects(transition(id, shopKey, shop, 'agree'), forbidden);
  const agreed = await transition(id, ownerKey, owner, 'agree');
  const readings = {before: 8, after: 4};
  await assert.rejects(transition(id, ownerKey, agreed, 'compare', readings), forbidden);
  await assert.rejects(transition(id, shopKey, shop, 'compare', readings), /Ticket changed/);
  const refreshed = await send(id, shopKey);
  assert.deepEqual(actionsFor(refreshed), ['compare']);
  const measured = await transition(id, shopKey, refreshed, 'compare', readings);
  assert.equal(measured.status, 'ready');
  assert.deepEqual(measured.evidence, {...readings, meetsCriterion: true});
  assert.deepEqual(actionsFor(measured), []);
  const ready = await send(id, ownerKey);
  assert.deepEqual(actionsFor(ready), ['accept', 'dispute']);

  // Branch the same pre-decision snapshot. Never apply two decisions to a live ticket.
  const snapshot = structuredClone(records);
  for (const [action, status] of [['accept', 'accepted'], ['dispute', 'disputed']]) {
    records = structuredClone(snapshot);
    await assert.rejects(transition(id, shopKey, measured, action), forbidden);
    const final = await transition(id, ownerKey, ready, action);
    assert.equal(final.status, status);
    assert.equal(final.version, 4);
    assert.deepEqual(final.evidence, measured.evidence);
    assert.deepEqual(actionsFor(final), []);
    await assert.rejects(transition(id, ownerKey, final, 'accept'), forbidden);
    assert.deepEqual(await send(id, shopKey), {...final, role: 'shop'});
    t.diagnostic('8 → 4 mm, target ≤ 5 mm met, owner ' + status + ', shop reopened v4');
  }
  assert.equal(creations, 1);
});
