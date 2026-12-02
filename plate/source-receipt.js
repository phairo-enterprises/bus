// Receipt routines from the Encyclopedia of Proofs Field Edition, Tools/engine.js.
// Field Edition source SHA-256: 9e49ffc9f14c2259b9e1fa143efb1d02a609c0fcbe23505680630024f1d35e8a
const CORPUS_SCHEMA = "phinal-source-edition/1";
const RECEIPT_SCHEMA = "phinal-source-receipt/1";
const HASH = /^[0-9a-f]{64}$/;
const required = (value) => typeof value === "string" && value.trim().length > 0;
const object = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

function validateSource(source) {
  if (!object(source)) throw new Error("Expected a source object.");
  for (const key of ["id", "title", "kind"]) {
    if (!required(source[key])) throw new Error("Source needs a nonempty " + key + ".");
  }
  if (!required(source.provenance) &&
      !(object(source.provenance) && Object.keys(source.provenance).length)) {
    throw new Error("Source " + source.id + " needs explicit provenance.");
  }
  if (source.url != null && typeof source.url !== "string") {
    throw new Error("Source URL must be a string or null.");
  }
  if (!Array.isArray(source.lines) || !source.lines.length) {
    throw new Error("Source " + source.id + " needs at least one line.");
  }
  for (const line of source.lines) {
    if (typeof line !== "string" || /[\r\n]/.test(line)) {
      throw new Error("Store each source line as a string without a line terminator.");
    }
    // UTF-8 encoders silently replace unpaired surrogates. Reject them to keep hashes unambiguous.
    if (/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(line)) {
      throw new Error("Source text contains an unpaired Unicode surrogate.");
    }
  }
  return source;
}

function validateCorpus(corpus) {
  if (!object(corpus) || corpus.schema !== CORPUS_SCHEMA ||
      !Array.isArray(corpus.sources) || !Array.isArray(corpus.cases)) {
    throw new Error("Expected a " + CORPUS_SCHEMA + " corpus with sources and cases arrays.");
  }
  const ids = new Set();
  for (const source of corpus.sources) {
    validateSource(source);
    if (ids.has(source.id)) throw new Error("Duplicate source ID " + source.id + ".");
    ids.add(source.id);
  }
  return corpus;
}

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (object(value)) return "{" + Object.keys(value).sort()
    .map((key) => JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  return JSON.stringify(value);
}

async function sha256(text) {
  if (globalThis.crypto && globalThis.crypto.subtle) {
    const bytes = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  throw new Error("SHA-256 requires Web Crypto.");
}

function sourceMeta(source) {
  return { id: source.id, title: source.title, kind: source.kind, provenance: source.provenance,
    url: source.url == null ? null : source.url, lineCount: source.lines.length };
}

function validRange(start, end, size) {
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 1 && end >= start && end <= size;
}

async function makeReceipt(corpus, id, start, end) {
  validateCorpus(corpus);
  const source = corpus.sources.find((s) => s.id === id);
  if (!source) throw new Error("Unknown source ID " + id + ".");
  if (!validRange(start, end, source.lines.length)) {
    throw new Error("Choose a 1-based inclusive range within the source's " + source.lines.length + " lines.");
  }
  const text = source.lines.slice(start - 1, end).join("\n");
  const [sourceHash, excerptHash] = await Promise.all([sha256(source.lines.join("\n")), sha256(text)]);
  // Detach structured attribution so a mutable browser edition cannot change an issued receipt.
  const metadata = JSON.parse(JSON.stringify(sourceMeta(source)));
  const receipt = { schema: RECEIPT_SCHEMA, source: { ...metadata, sha256: sourceHash },
    range: { start, end }, excerpt: { text, sha256: excerptHash } };
  return { ...receipt, sealSha256: await sha256(stable(receipt)) };
}

function findLocations(lines, passage) {
  const needle = passage.split("\n");
  const locations = [];
  let count = 0;
  for (let i = 0; i + needle.length <= lines.length; i++) {
    if (!needle.every((line, j) => line === lines[i + j])) continue;
    count++;
    if (locations.length < 20) locations.push({ start: i + 1, end: i + needle.length });
  }
  return { count, locations };
}

async function verifyReceipt(corpus, receipt) {
  validateCorpus(corpus);
  const checks = { format: false, seal: null, sourceFound: null, metadata: null,
    sourceHash: null, range: null, textAtRange: null, excerptHash: null, rangeHash: null };
  const observed = { sourceSha256: null, receiptTextSha256: null, rangeSha256: null };
  const result = { ok: false, issues: [], checks, observed, locations: [], locationCount: 0 };
  if (!object(receipt) || receipt.schema !== RECEIPT_SCHEMA || !object(receipt.source) ||
      !object(receipt.range) || !object(receipt.excerpt) || !required(receipt.source.id) ||
      typeof receipt.excerpt.text !== "string" ||
      ![receipt.source.sha256, receipt.excerpt.sha256, receipt.sealSha256]
        .every((digest) => typeof digest === "string" && HASH.test(digest))) {
    result.issues.push("Invalid receipt format or missing SHA-256 digest.");
    return result;
  }
  checks.format = true;
  const signed = { ...receipt };
  delete signed.sealSha256;
  checks.seal = (await sha256(stable(signed))) === receipt.sealSha256;
  if (!checks.seal) result.issues.push("Receipt seal mismatch. Receipt fields changed.");
  observed.receiptTextSha256 = await sha256(receipt.excerpt.text);
  checks.excerptHash = observed.receiptTextSha256 === receipt.excerpt.sha256;
  if (!checks.excerptHash) result.issues.push("Excerpt SHA-256 mismatch for the receipt text.");
  const source = corpus.sources.find((s) => s.id === receipt.source.id);
  checks.sourceFound = !!source;
  if (!source) {
    result.issues.push("Source ID is absent from the selected edition.");
    return result;
  }
  const meta = sourceMeta(source);
  checks.metadata = Object.keys(meta).every((key) => own(receipt.source, key) &&
    stable(meta[key]) === stable(receipt.source[key]));
  if (!checks.metadata) result.issues.push("Source metadata or line count differs from the receipt.");
  observed.sourceSha256 = await sha256(source.lines.join("\n"));
  checks.sourceHash = observed.sourceSha256 === receipt.source.sha256;
  if (!checks.sourceHash) result.issues.push("Source SHA-256 mismatch in the selected edition.");
  const { start, end } = receipt.range;
  checks.range = validRange(start, end, source.lines.length);
  if (!checks.range) result.issues.push("Line range falls outside the selected source or is invalid.");
  const selectedText = checks.range ? source.lines.slice(start - 1, end).join("\n") : null;
  checks.textAtRange = checks.range && selectedText === receipt.excerpt.text;
  if (checks.range) {
    observed.rangeSha256 = await sha256(selectedText);
    checks.rangeHash = observed.rangeSha256 === receipt.excerpt.sha256;
    if (!checks.rangeHash) result.issues.push("Selected range SHA-256 mismatch against the recorded excerpt digest.");
  }
  if (!checks.textAtRange) {
    const found = findLocations(source.lines, receipt.excerpt.text);
    result.locations = found.locations;
    result.locationCount = found.count;
    result.issues.push(found.count ? "Line position mismatch. The exact excerpt occurs elsewhere in this source."
      : "Excerpt text mismatch. The exact excerpt is absent from this source.");
  }
  result.ok = !result.issues.length;
  return result;
}

export { CORPUS_SCHEMA, RECEIPT_SCHEMA, makeReceipt, verifyReceipt, sha256 };
