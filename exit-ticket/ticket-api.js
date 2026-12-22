const ticketId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const accessKey = /^[a-f0-9]{64}$/;

export async function send(id, token, method = 'GET', payload) {
  if (!ticketId.test(id) || !accessKey.test(token)) throw Error('Enter a valid ticket number and access key.');
  const result = await fetch('/api/exit-ticket/' + id, {
    method, cache: 'no-store', redirect: 'error', credentials: 'omit',
    signal: AbortSignal.timeout(25000),
    headers: {'Authorization': 'Bearer ' + token, ...(payload ? {'Content-Type': 'application/json'} : {})},
    body: payload ? JSON.stringify(payload) : undefined
  });
  if (!result.headers.get('Content-Type')?.includes('application/json')) throw Error('Exit Ticket service is unavailable.');
  const data = await result.json();
  if (!result.ok) throw Error(data.error || 'Request failed.');
  return data;
}

// Keep the same resource on retry, even if the first PUT's response was lost.
export function newProposal() {
  const id = crypto.randomUUID();
  return {
    id,
    submit(fields) {
      return send(id, String(fields.get('key')).trim(), 'PUT', {
        criterion: fields.get('criterion'), unit: fields.get('unit'),
        operator: fields.get('operator'), target: Number(fields.get('target'))
      });
    }
  };
}

export function actionsFor(ticket) {
  if (ticket.status === 'proposed' && ticket.role === 'owner') return ['agree'];
  if (ticket.status === 'agreed' && ticket.role === 'shop') return ['compare'];
  if (ticket.status === 'ready' && ticket.role === 'owner') return ['accept', 'dispute'];
  return [];
}

export function transition(id, token, ticket, action, extra = {}) {
  return send(id, token, 'POST', {...extra, action, version: ticket.version});
}
