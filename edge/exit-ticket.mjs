const root = '/api/exit-ticket/';
const idPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const keyPattern = /^[a-f0-9]{64}$/;
const origin = 'https://backupstrats.com';
const reply = (data, status = 200) => Response.json(data, {
  status, headers: {'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}
});
const fail = (error, status) => reply({error}, status);
const key = request => request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
async function fingerprint(value) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}
const newKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const measure = value => typeof value === 'number' && Number.isFinite(value);
const label = value => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80;

async function body(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder('utf-8', {fatal: true});
  let result = '', total = 0;
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 2048) { await reader.cancel(); return null; }
      result += decoder.decode(value, {stream: true});
    }
    result += decoder.decode();
    const data = JSON.parse(result);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.origin !== origin || !url.pathname.startsWith(root)) return fail('Unknown route.', 404);
    if ((request.headers.has('Origin') && request.headers.get('Origin') !== origin) ||
        request.headers.get('Sec-Fetch-Site') === 'cross-site') return fail('Wrong origin.', 403);
    const id = url.pathname.slice(root.length);
    if (!idPattern.test(id)) return fail('Unknown ticket.', 404);
    return env.EXIT_TICKETS.get(env.EXIT_TICKETS.idFromName(id)).fetch(request);
  }
};

export class ExitTicket {
  constructor(state, env) {
    this.storage = state.storage;
    this.provisioner = env.EXIT_TICKET_PROVISIONER;
  }

  async fetch(request) {
    const token = key(request);
    if (!token) return fail('Ticket access key required.', 401);
    const method = request.method;
    if (method !== 'GET' && method !== 'PUT' && method !== 'POST') return fail('Method not allowed.', 405);
    if (method === 'PUT' && (!keyPattern.test(this.provisioner ?? '') || token !== this.provisioner)) {
      return fail('Shop provisioning required.', 403);
    }
    const data = method === 'GET' ? null : await body(request);
    if (method !== 'GET' && !data) return fail('Invalid ticket request.', 400);
    if (method === 'PUT') return this.create(data);
    const access = await fingerprint(token);
    return this.storage.transaction(async txn => {
      const record = await txn.get('ticket');
      const role = access === record?.shopHash ? 'shop' : access === record?.ownerHash ? 'owner' : null;
      if (!role) return fail('Unknown ticket or access key.', 404);
      const {shopHash, ownerHash, ...ticket} = record;
      if (method === 'GET') return reply({role, ...ticket});
      const {action, version} = data;
      if (version !== ticket.version) return fail('Ticket changed. Reload before acting.', 409);
      if (role === 'owner' && action === 'agree' && ticket.status === 'proposed') {
        ticket.status = 'agreed';
      } else if (role === 'shop' && action === 'compare' && ticket.status === 'agreed') {
        if (!measure(data.before) || !measure(data.after)) return fail('Enter both finite measurements.', 400);
        const meetsCriterion = ticket.operator === 'at-least' ? data.after >= ticket.target : data.after <= ticket.target;
        ticket.evidence = {before: data.before, after: data.after, meetsCriterion};
        ticket.status = 'ready';
      } else if (role === 'owner' && ticket.status === 'ready' && ['accept', 'dispute'].includes(action)) {
        ticket.status = action === 'accept' ? 'accepted' : 'disputed';
      } else {
        return fail('That role cannot take this action at the current stage.', 409);
      }
      ticket.version++;
      await txn.put('ticket', {...ticket, shopHash, ownerHash});
      return reply({role, ...ticket});
    });
  }

  async create(data) {
    if (!label(data.criterion) || !label(data.unit) || !measure(data.target) ||
        !['at-least', 'at-most'].includes(data.operator)) return fail('Enter a criterion, unit, direction and finite target.', 400);
    const shopKey = newKey(), ownerKey = newKey();
    const [shopHash, ownerHash] = await Promise.all([fingerprint(shopKey), fingerprint(ownerKey)]);
    return this.storage.transaction(async txn => {
      if (await txn.get('ticket')) return fail('Ticket identifier is already in use.', 409);
      await txn.put('ticket', {
        criterion: data.criterion.trim(), unit: data.unit.trim(), operator: data.operator, target: data.target,
        status: 'proposed', evidence: null, version: 1, shopHash, ownerHash
      });
      return reply({shopKey, ownerKey}, 201);
    });
  }
}
