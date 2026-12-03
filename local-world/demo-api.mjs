const requestLimit = 2 * 1024 * 1024;
const identityFile = 'demo-identity.json';
const missing = Symbol('missing record');

class DemoError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, value) {
  res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
  res.end(JSON.stringify(value));
}

async function readArguments(req) {
  if (Number(req.headers['content-length']) > requestLimit) {
    req.resume();
    throw new DemoError(413, 'The checkpoint request is too large.');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({destroyOnReturn: false})) {
    size += chunk.length;
    if (size > requestLimit) {
      req.resume();
      throw new DemoError(413, 'The checkpoint request is too large.');
    }
    chunks.push(chunk);
  }
  let args;
  try {
    const text = new TextDecoder('utf-8', {fatal: true}).decode(Buffer.concat(chunks));
    args = JSON.parse(text);
  } catch {
    throw new DemoError(400, 'The checkpoint request must contain JSON.');
  }
  if (!Array.isArray(args) || args.length !== 2 || !args.every(arg => typeof arg === 'string')) {
    throw new DemoError(400, 'Supply the expected revision and checkpoint as two strings.');
  }
  return args;
}

function identityCredentials(record) {
  if (typeof record?.identity === 'string' && /^[a-f\d]{64}$/i.test(record.identity) &&
      typeof record.token === 'string' && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(record.token)) {
    try {
      const claims = JSON.parse(Buffer.from(record.token.split('.')[1], 'base64url').toString());
      if (claims.hex_identity === record.identity) return {identity: record.identity, token: record.token};
    } catch { /* An unreadable or mismatched identity cannot own this checkpoint. */ }
  }
  throw new DemoError(503, 'The local demo identity could not be verified.');
}

export function createLocalDemoHandler({game, server, base, readRecord, writeRecord, fetchLocal}) {
  let identityPromise;
  async function loadIdentity() {
    const stored = await readRecord(identityFile, missing);
    if (stored !== missing) return identityCredentials(stored);
    const response = await fetchLocal(server + '/v1/identity', {method: 'POST'});
    if (!response.ok) throw new DemoError(503, 'The local engine could not create a demo identity.');
    const identity = identityCredentials(await response.json());
    await writeRecord(identityFile, identity);
    return identity;
  }

  return async function handleLocalDemo(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers, Access-Control-Request-Private-Network');
    try {
      if (req.url !== '/api/local-demo') throw new DemoError(404, 'Unknown local demo endpoint.');
      const origin = req.headers.origin;
      if (origin !== game && origin !== 'https://backupstrats.com') {
        throw new DemoError(403, 'This origin cannot access the local demo.');
      }
      res.setHeader('Access-Control-Allow-Origin', origin);
      if (req.method === 'OPTIONS') {
        const method = req.headers['access-control-request-method'];
        const headers = (req.headers['access-control-request-headers'] || '').toLowerCase().split(',');
        if ((method && method !== 'POST') || headers.some(name => name.trim() && name.trim() !== 'content-type')) {
          throw new DemoError(403, 'This preflight does not match the local demo request.');
        }
        res.setHeader('Access-Control-Allow-Methods', 'POST');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.headers['access-control-request-private-network'] === 'true') {
          res.setHeader('Access-Control-Allow-Private-Network', 'true');
        }
        res.writeHead(204).end();
        return;
      }
      if (req.method !== 'POST') {
        res.setHeader('Allow', 'POST, OPTIONS');
        throw new DemoError(405, 'Use POST to access the local demo.');
      }
      if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        throw new DemoError(415, 'The local demo accepts application/json.');
      }
      const args = await readArguments(req);
      identityPromise ??= loadIdentity().catch(error => {
        identityPromise = undefined;
        throw error;
      });
      const identity = await identityPromise;
      const response = await fetchLocal(base + '/call/world_local_demo', {
        method: 'POST',
        headers: {Authorization: 'Bearer ' + identity.token, 'Content-Type': 'application/json'},
        body: JSON.stringify(args),
      });
      if (!response.ok) {
        const status = response.status;
        const message = status === 401 || status === 403
          ? 'The local engine declined the saved demo identity.'
          : 'The local engine could not process the checkpoint request.';
        throw new DemoError(status, message);
      }
      const encoded = await response.json();
      const result = typeof encoded === 'string' ? JSON.parse(encoded) : encoded;
      if (typeof result?.error === 'string' && Number.isInteger(result.status) && result.status >= 400 && result.status < 600) {
        // Diagnostics from the engine must never reveal an identity or bearer.
        const privateValue = /\b(?:bearer\s+|[a-f\d]{64}\b|eyJ[\w-]*\.[\w-]+\.[\w-]+)/i;
        const message = privateValue.test(result.error) || result.error.includes(identity.token)
          ? 'The local engine declined the checkpoint request.' : result.error;
        throw new DemoError(result.status, message);
      }
      if (typeof result?.revision !== 'string' || typeof result.checkpoint !== 'string') {
        throw new DemoError(502, 'The local engine returned an invalid checkpoint receipt.');
      }
      const receipt = {revision: result.revision, checkpoint: result.checkpoint};
      if (result.conflict === true) receipt.conflict = true;
      send(res, 200, receipt);
    } catch (error) {
      const status = error instanceof DemoError ? error.status : 503;
      const message = error instanceof DemoError ? error.message : 'The local demo engine is unavailable.';
      send(res, status, {status, error: message});
    }
  };
}
