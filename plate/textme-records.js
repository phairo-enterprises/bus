import {CORPUS_SCHEMA, RECEIPT_SCHEMA, makeReceipt, verifyReceipt, sha256} from './source-receipt.js';

// TextMe/1 is a Markdown .txt interchange format. Indented field values stay
// literal, even when an issuer, description or reference contains Markdown.
export const MAX_TEXTME_BYTES = 64 * 1024;
const encoding = 'TextMe/1';
const encoder = new TextEncoder();
const kinds = ['invoice', 'receipt'];
const fields = {
  id: 'Document ID', issuedAt: 'Issued at', issuer: 'Issuer', recipient: 'Recipient',
  description: 'Description', amount: 'Amount', unit: 'Unit',
  invoiceId: 'Invoice ID', invoiceHash: 'Invoice fingerprint',
};
const proofLabel = 'Encyclopedia of Proofs reference';
const sourceReceiptLabel = 'Encyclopedia of Proofs source receipt';
const proofFields = [
  ['Schema', 'schema'], ['Source ID', 'source', 'id'], ['Source title', 'source', 'title'],
  ['Source kind', 'source', 'kind'], ['Provenance', 'source', 'provenance'], ['Source URL', 'source', 'url'],
  ['Source line count', 'source', 'lineCount'], ['Source SHA-256', 'source', 'sha256'],
  ['Start line', 'range', 'start'], ['End line', 'range', 'end'],
  ['Excerpt SHA-256', 'excerpt', 'sha256'], ['Receipt seal SHA-256', 'sealSha256'], ['Excerpt text', 'excerpt', 'text'],
];
const standardLabel = {software: 'Software reference', protocol: 'Protocol reference'};
const singleFields = new Map(Object.entries(fields).map(([key, label]) => [label, key]));

function requireValue(condition, message) {
  if (!condition) throw new Error(message);
}

function literal(value, label, limit) {
  requireValue(typeof value === 'string' && value.trim() && value.length <= limit,
    label + ' is missing or too long.');
  const normalized = value.replace(/\r\n?/g, '\n');
  requireValue(!/[\u0000-\u0008\u000b-\u001f\u007f]/u.test(normalized), label + ' contains a control character.');
  requireValue(!/[\uD800-\uDFFF]/u.test(normalized), label + ' contains invalid Unicode.');
  return normalized;
}

function identifier(value) {
  requireValue(typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value),
    'Invalid TextMe document ID.');
  return value;
}

function standardPart(value, label) {
  const result = literal(value, label, 160);
  requireValue(!/[\n\t]/u.test(result), label + ' must fit on one line.');
  return result;
}

function standardRef(ref) {
  requireValue(ref?.kind === 'software' || ref?.kind === 'protocol', 'Unknown TextMe standard kind.');
  return {kind: ref.kind, id: standardPart(ref.id, 'Standard ID'), version: standardPart(ref.version, 'Standard version')};
}

// The source receipt stays in Markdown, with the native Field Edition fields
// available independently. TextMe quotes one invoice amount line.
function checkedSourceReceipt(proof) {
  requireValue(proof?.schema === RECEIPT_SCHEMA, 'Unsupported Encyclopedia of Proofs source receipt.');
  const result = {source: {}, range: {}, excerpt: {}};
  for (const [label, section, key] of proofFields) {
    const input = key ? proof[section]?.[key] : proof[section];
    let value = input;
    if (key === 'url' && input === null) value = null;
    else if (key === 'lineCount' || section === 'range') {
      requireValue(Number.isSafeInteger(input) && input > 0 && input <= MAX_TEXTME_BYTES, 'Invalid ' + label + '.');
    } else if (key === 'sha256' || section === 'sealSha256') {
      requireValue(typeof input === 'string' && /^[a-f0-9]{64}$/.test(input), 'Invalid ' + label + '.');
    } else {
      value = literal(input, label, 512);
      requireValue(!value.includes('\n'), label + ' must fit on one line.');
    }
    if (key) result[section][key] = value;
    else result[section] = value;
  }
  requireValue(result.range.start === result.range.end && result.range.end <= result.source.lineCount,
    'A TextMe source receipt quotes the invoice amount line.');
  return result;
}

function sourceReceiptText(proof) {
  return proofFields.map(([label, section, key]) => {
    const value = key ? proof[section][key] : proof[section];
    return label + ': ' + (value ?? '');
  }).join('\n');
}

function parseSourceReceipt(lines) {
  requireValue(lines.length === proofFields.length, 'Incomplete Encyclopedia of Proofs source receipt.');
  const result = {source: {}, range: {}, excerpt: {}};
  for (const [i, [label, section, key]] of proofFields.entries()) {
    const prefix = label + ': ';
    requireValue(lines[i].startsWith(prefix), 'Missing source receipt field: ' + label + '.');
    let value = lines[i].slice(prefix.length);
    if (key === 'lineCount' || section === 'range') {
      requireValue(/^[1-9]\d*$/.test(value), 'Invalid ' + label + '.');
      value = Number(value);
    } else if (key === 'url' && !value) value = null;
    if (key) result[section][key] = value;
    else result[section] = value;
  }
  return checkedSourceReceipt(result);
}

function checked(raw) {
  requireValue(kinds.includes(raw?.kind), 'Unknown TextMe document kind.');
  requireValue(typeof raw.issuedAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw.issuedAt)
    && Number.isFinite(Date.parse(raw.issuedAt)) && new Date(raw.issuedAt).toISOString() === raw.issuedAt,
    'TextMe requires a UTC timestamp including milliseconds.');
  requireValue(typeof raw.amount === 'string' && raw.amount.length <= 80 && /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw.amount),
    'Enter a nonnegative decimal amount.');
  const amount = raw.amount.replace(/^0+(?=\d)/, '').replace(/^\./, '0.');
  requireValue(Array.isArray(raw.proofs) && raw.proofs.length <= 32, 'Too many proof references.');
  requireValue(Array.isArray(raw.standards) && raw.standards.length <= 32, 'Too many standard references.');
  const record = {
    kind: raw.kind, id: identifier(raw.id), issuedAt: raw.issuedAt,
    issuer: literal(raw.issuer, 'Issuer', 320), recipient: literal(raw.recipient, 'Recipient', 320),
    description: literal(raw.description, 'Description', 8192), amount, unit: literal(raw.unit, 'Unit', 64),
    proofs: raw.proofs.map(ref => literal(ref, 'Proof reference', 2048)),
    standards: raw.standards.map(standardRef),
  };
  if (record.kind === 'receipt') {
    record.invoiceId = identifier(raw.invoiceId);
    requireValue(record.invoiceId !== record.id, 'A receipt needs a distinct invoice ID.');
    requireValue(typeof raw.invoiceHash === 'string' && /^sha256:[a-f0-9]{64}$/.test(raw.invoiceHash),
      'Invalid invoice fingerprint.');
    record.invoiceHash = raw.invoiceHash;
    if (raw.sourceReceipt !== undefined) record.sourceReceipt = checkedSourceReceipt(raw.sourceReceipt);
  } else {
    requireValue(raw.invoiceId === undefined && raw.invoiceHash === undefined && raw.sourceReceipt === undefined, 'An invoice cannot link to itself or another invoice.');
  }
  return record;
}

function block(label, value) {
  return '## ' + label + '\n\n' + value.split('\n').map(line => '    ' + line).join('\n');
}

export function encodeTextMe(input) {
  const record = checked(input);
  const sections = ['# TextMe ' + record.kind, encoding];
  for (const [key, label] of Object.entries(fields)) {
    if (record[key] !== undefined) sections.push(block(label, record[key]));
  }
  if (record.sourceReceipt) sections.push(block(sourceReceiptLabel, sourceReceiptText(record.sourceReceipt)));
  for (const ref of record.proofs) sections.push(block(proofLabel, ref));
  for (const ref of record.standards) sections.push(block(standardLabel[ref.kind], ref.id + '\n' + ref.version));
  const text = sections.join('\n\n') + '\n';
  requireValue(encoder.encode(text).length <= MAX_TEXTME_BYTES, 'The TextMe document exceeds 64 KiB.');
  return text;
}

export function decodeTextMe(text) {
  requireValue(typeof text === 'string' && text.length <= MAX_TEXTME_BYTES && encoder.encode(text).length <= MAX_TEXTME_BYTES,
    'The TextMe document exceeds 64 KiB or is unreadable.');
  const lines = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
  const heading = /^# TextMe (invoice|receipt)$/.exec(lines.shift());
  requireValue(heading, 'Unrecognized TextMe document heading.');
  let i = 0;
  const skipBlank = () => { while (i < lines.length && lines[i] === '') i++; };
  skipBlank();
  requireValue(lines[i++] === encoding, 'Unsupported TextMe format.');
  const record = {kind: heading[1], proofs: [], standards: []};
  skipBlank();
  while (i < lines.length) {
    const label = /^## (.+)$/.exec(lines[i++])?.[1];
    requireValue(label, 'A TextMe field heading is missing.');
    skipBlank();
    const body = [];
    while (i < lines.length && lines[i].startsWith('    ')) body.push(lines[i++].slice(4));
    requireValue(body.length > 0, 'Missing value for ' + label + '.');
    const value = body.join('\n');
    if (singleFields.has(label)) {
      const key = singleFields.get(label);
      requireValue(!Object.hasOwn(record, key), 'Duplicate TextMe field: ' + label + '.');
      record[key] = value;
    } else if (label === sourceReceiptLabel) {
      requireValue(!record.sourceReceipt, 'Duplicate Encyclopedia of Proofs source receipt.');
      record.sourceReceipt = parseSourceReceipt(body);
    } else if (label === proofLabel) {
      record.proofs.push(value);
    } else {
      const kind = Object.keys(standardLabel).find(k => standardLabel[k] === label);
      requireValue(kind && body.length === 2, 'Unknown or malformed TextMe field: ' + label + '.');
      record.standards.push({kind, id: body[0], version: body[1]});
    }
    skipBlank();
  }
  return checked(record);
}

function make(kind, input) {
  const record = checked({...input, kind, id: input.id ?? crypto.randomUUID(),
    issuedAt: input.issuedAt ?? new Date().toISOString(), proofs: input.proofs ?? [], standards: input.standards ?? []});
  encodeTextMe(record); // Keep the combined UTF-8 size within the import limit.
  return record;
}

export function createInvoice(input) {
  return make('invoice', input);
}

function invoiceSource(invoice) {
  // Include the terminal LF in the source hash by retaining the final empty line.
  const lines = encodeTextMe(invoice).split('\n');
  const source = {id: invoice.id, title: 'TextMe invoice ' + invoice.id, kind: 'TextMe invoice',
    provenance: 'Canonical TextMe/1 invoice text', lines};
  const amountLine = lines.indexOf('## Amount') + 3; // Field Edition line ranges are 1-based.
  return {corpus: {schema: CORPUS_SCHEMA, sources: [source], cases: []}, amountLine};
}

export async function createReceipt(source, input = {}) {
  const invoice = checked(source);
  requireValue(invoice.kind === 'invoice', 'A TextMe receipt needs an invoice.');
  // The invoice issuer acknowledges an amount received from the invoice recipient.
  // Evidence of receipt belongs to this document and is supplied independently.
  const {corpus, amountLine} = invoiceSource(invoice);
  const sourceReceipt = await makeReceipt(corpus, invoice.id, amountLine, amountLine);
  return make('receipt', {...input, issuer: invoice.issuer, recipient: invoice.recipient,
    description: input.description ?? invoice.description, amount: input.amount ?? invoice.amount,
    unit: invoice.unit, invoiceId: invoice.id, invoiceHash: 'sha256:' + sourceReceipt.source.sha256, sourceReceipt});
}

export function addTextMeRecord(records, input) {
  const record = checked(input);
  const text = encodeTextMe(record);
  const existing = records.find(row => row.id === record.id);
  if (!existing) return [...records, record];
  requireValue(encodeTextMe(existing) === text, 'A different TextMe document already uses this ID.');
  return records;
}

export async function receiptLink(records, receipt) {
  const row = checked(receipt);
  requireValue(row.kind === 'receipt', 'Only a receipt links to an invoice.');
  const invoice = records.find(candidate => candidate.id === row.invoiceId);
  if (!invoice) return 'awaiting-invoice';
  if (invoice.kind !== 'invoice' || invoice.unit !== row.unit || invoice.issuer !== row.issuer
    || invoice.recipient !== row.recipient) return 'conflict';
  if (!row.sourceReceipt) {
    const hash = await sha256(encodeTextMe(invoice));
    return row.invoiceHash === 'sha256:' + hash ? 'linked' : 'conflict';
  }
  const {corpus, amountLine} = invoiceSource(invoice);
  if (row.sourceReceipt.range.start !== amountLine || row.invoiceHash !== 'sha256:' + row.sourceReceipt.source.sha256) return 'conflict';
  const result = await verifyReceipt(corpus, row.sourceReceipt);
  return result.ok ? 'linked' : 'conflict';
}
