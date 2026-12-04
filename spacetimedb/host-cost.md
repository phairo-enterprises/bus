# World seat allocation costs

When `world_join` creates a seat, the database records one allocation and the UTF-8 byte length of its first stored seat-state JSON. The event and the seat commit in the same transaction. Its ID is `admission/` followed by the seat's 16-digit hexadecimal ID. A retry of that admission reuses the seat. A fresh successful admission creates a second event. The meter retains the byte count without copying the player state into billing records.

## Publisher terms

Publish the self-hosted module with two optional database environment variables. `HOST_COST_READER` is the hex identity of the authorized invoice reader. `HOST_COST_TERMS` contains the payer, the publisher's rates and their start date. The following values are a **test fixture**.

```json
{
  "id": "allocation-fixture-v1",
  "effectiveFrom": "2026-12-01T00:00:00.000Z",
  "issuer": "test-host",
  "payer": "test-sponsor",
  "unit": "test-credits",
  "decimals": 2,
  "seatSubunits": "4",
  "seatByteSubunits": "2",
  "peak": { "startMinuteUTC": 1380, "endMinuteUTC": 60, "seatSubunits": "12" }
}
```

Set `payer` to the party paying this allocation, including the architect or a sponsor when applicable. Rates are integer subunits. Each event costs one seat at the selected fixed rate plus its recorded bytes times the selected byte rate. The optional byte rate defaults to zero. The example peak starts at 23:00 UTC inclusive and ends at 01:00 UTC exclusive. Its byte rate inherits the base value. A seven-byte fixture during that window costs 26 subunits. The host stores the original terms, selected rates and both cost components with the event.

SpacetimeDB 2.14.1 reads its declared environment at publish time. An operator can update terms for later admissions with `spacetime publish --env-only` on the intended database. Replacing a tariff or payer leaves recorded events under the original terms.

## Read and export

Send a POST to the configured database's `/v1/database/<database>/call/world_host_cost_invoice` with the reader's bearer credential. As with other World procedures, the HTTP body is an array containing one JSON-encoded string. The procedure result is also a JSON-encoded string. For example, with the database URL, reader token and account selector available locally:

```js
const query = {
  month: '2026-12', issuer: 'test-host', payer: 'test-sponsor',
  unit: 'test-credits', decimals: 2, limit: 25
};
const response = await fetch(databaseURL + '/call/world_host_cost_invoice', {
  method: 'POST', redirect: 'error',
  headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + readerToken},
  body: JSON.stringify([JSON.stringify(query)])
});
if (!response.ok) throw Error('Host returned HTTP ' + response.status);
const report = JSON.parse(await response.json());
if (!report.ok) throw Error(report.error);
if (report.invoiceText) {
  const {writeFile} = await import('node:fs/promises');
  await writeFile(report.invoiceId + '.txt', report.invoiceText, {encoding: 'utf8', flag: 'wx'});
}
```

Use `nextAfter` as the next query's `after` to audit subsequent events. Query a single allocation with `{"eventId":"admission/0000000000000001"}`. Query events that lack an attributable set of terms with `{"month":"2026-12","unpriced":true}`.

The monthly response groups recorded events by UTC month, issuer, payer, unit and decimal scale. It returns the known subtotal during the month. A closed, fully priced group produces a repeatable TextMe invoice for import into TextMe history. An unattributed event leaves the affected month's invoices incomplete. A missing measurement on a known account leaves that account incomplete when the corresponding rate is positive. The first recorded allocation is identified in each invoice so a mid-month rollout has a visible coverage boundary.

This meter covers initial seat allocations. Transport attempts, CPU time, energy, continuing storage and other host operations have independent costs. Existing network estimates, payment receipts, donations and player balances have their own records. Issuing the invoice moves no funds.
