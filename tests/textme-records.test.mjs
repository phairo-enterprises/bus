import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addTextMeRecord, createInvoice, createReceipt, decodeTextMe, encodeTextMe, MAX_TEXTME_BYTES, receiptLink,
} from '../plate/textme-records.js';

const terms = {id: 'source.01', issuedAt: '2026-12-02T10:00:00.000Z',
  issuer: 'Bakery', recipient: 'Guest', description: 'Delivery', amount: '1.23', unit: 'USD'};

test('a Markdown .txt preserves multiline evidence, literal Markdown and standard versions', () => {
  const source = createInvoice({...terms, description: 'Line one\r\n\r\n## Invoice fingerprint\r\n    code\r\n<script></script>\n',
    amount: '000000100000000000000.0500', proofs: ['Archive A, lines 4–6', 'Notebook 01\npage 6'],
    standards: [{kind: 'protocol', id: 'invoicing', version: 'v2'}, {kind: 'software', id: 'Ledger', version: 'v1.2'}]});
  const text = encodeTextMe(source);
  assert.match(text, /^# TextMe invoice\n/);
  assert.match(text, /\n    ## Invoice fingerprint\n/);
  assert.equal(source.amount, '100000000000000.0500');
  assert.deepEqual(decodeTextMe('\ufeff' + text.replaceAll('\n', '\r\n')), source);
  assert.equal(encodeTextMe(decodeTextMe(text)), text);
});

test('independently issued receipts retain their own evidence and can arrive before or after the invoice', async () => {
  const invoice = createInvoice({...terms, proofs: ['Order record']});
  const receipt = await createReceipt(invoice, {amount: '.5', proofs: ['Counter receipt']});
  assert.equal(receipt.amount, '0.5');
  assert.equal(receipt.issuer, invoice.issuer);
  assert.deepEqual(receipt.proofs, ['Counter receipt']);
  const a = addTextMeRecord([], decodeTextMe(encodeTextMe(receipt)));
  assert.equal(await receiptLink(a, receipt), 'awaiting-invoice');
  const b = addTextMeRecord(a, decodeTextMe(encodeTextMe(invoice)));
  assert.equal(await receiptLink(b, receipt), 'linked');
  assert.equal(addTextMeRecord(b, invoice), b);
  assert.equal(await receiptLink(addTextMeRecord([invoice], receipt), receipt), 'linked');
  assert.throws(() => addTextMeRecord(b, {...invoice, description: 'different terms'}), /already uses this ID/);
});

test('altered invoice terms, reversed parties, incompatible units and wrong target types cannot link', async () => {
  const invoice = createInvoice(terms);
  const receipt = await createReceipt(invoice);
  for (const altered of [{...invoice, description: 'another delivery'}, {...invoice, amount: '1.24'},
    {...invoice, proofs: ['added reference']}, {...invoice, kind: 'receipt', invoiceId: 'elsewhere', invoiceHash: receipt.invoiceHash}]) {
    for (const pair of [[receipt, altered], [altered, receipt]]) {
      const stored = pair.reduce(addTextMeRecord, []);
      assert.equal(await receiptLink(stored, receipt), 'conflict');
    }
  }
  for (const altered of [{...receipt, issuer: 'Guest'}, {...receipt, unit: 'tokens'}]) {
    assert.equal(await receiptLink([invoice], altered), 'conflict');
  }
});

test('the interchange rejects ambiguous, oversized, incomplete and unsupported documents', () => {
  const source = createInvoice(terms), text = encodeTextMe(source);
  for (const invalid of [text.replace('TextMe/1', 'TextMe/2'),
    text + '\n## Amount\n\n    1\n', text.replace('    1.23', '    1e2'),
    text.replace('## Issuer', '## Author'), text.replace('2026-12-02', '2026-11-31'),
    text + '## Invoice ID\n\n    orphan\n', text.replace('    Bakery', 'Bakery'),
    text.replace('    Delivery', '    Unbound\u0000'), 'a'.repeat(MAX_TEXTME_BYTES + 1)]) {
    assert.throws(() => decodeTextMe(invalid));
  }
  assert.throws(() => createInvoice({...terms, proofs: Array(32).fill('🌐'.repeat(1024))}), /64 KiB/);
  assert.throws(() => createInvoice({...terms, standards: [{kind: 'protocol', id: 'p\nv', version: '1'}]}), /one line/);
});

test('the actual Field Edition receipt survives .txt interchange and checks the quoted amount against its source', async () => {
  const invoice = createInvoice({...terms, id: 'native-check', description: 'Order #2', amount: '21.50'});
  const receipt = decodeTextMe(encodeTextMe(await createReceipt(invoice, {amount:'5.00'})));
  const proof = receipt.sourceReceipt;
  // Independently verified with the original Field Edition verifier for this exact invoice.
  assert.equal(proof.sealSha256, '6b6582a58d11df22a5d83ef106eaa64dd6acfb6e3966229a3c86fcb530e9a8d2');
  assert.equal(proof.excerpt.text, '    21.50');
  assert.equal(await receiptLink([invoice], receipt), 'linked');
  for (const mutate of [
    p => {p.excerpt.text = '    5.00';}, p => {p.sealSha256 = '0'.repeat(64);},
    p => {p.range.start = p.range.end = 1;}, p => {p.source.provenance = 'unspecified';},
  ]) {
    const changed = structuredClone(receipt);
    mutate(changed.sourceReceipt);
    assert.equal(await receiptLink([invoice], decodeTextMe(encodeTextMe(changed))), 'conflict');
  }
  const {sourceReceipt, ...oldReceipt} = receipt;
  assert.equal(await receiptLink([invoice], decodeTextMe(encodeTextMe(oldReceipt))), 'linked');
  assert.throws(() => createInvoice({...terms, description: '\ud800'}), /Unicode/);
});
