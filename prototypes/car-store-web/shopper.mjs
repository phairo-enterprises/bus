const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function shopper(id) {
  if (!uuid.test(id)) return null;
  const api = '/api/car-store/' + id;
  const key = 'car-store.web.pending.' + id;

  async function request(path, options = {}) {
    const response = await fetch(api + path, {
      mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store',
      signal: AbortSignal.timeout(25000), ...options
    });
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('Car Store service is unavailable.');
    }
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error || 'Store request failed.'), {status: response.status});
    return data;
  }

  function pending() {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw === null) return null;
      const saved = JSON.parse(raw);
      if (uuid.test(saved?.id) && ['order', 'pickup'].includes(saved.kind)) return saved;
    } catch { /* Never replace an unreadable pending request with a fresh ID. */ }
    throw new Error('Cannot read the pending request. Check this tab’s storage before sending.');
  }

  async function submit(item, fields, retryId) {
    let data = pending();
    if (data?.id !== retryId) throw new Error('Pending request changed. Reload before sending.');
    if (!data) {
      data = {
        id: crypto.randomUUID(),
        kind: item ? 'order' : 'pickup',
        ...(item ? {item: item.id, units: Number(fields.get('units'))} : {}),
        contact: String(fields.get('contact') ?? '').trim(),
        detail: String(fields.get('detail') ?? '').trim()
      };
      if (!data.contact || !data.detail) throw new Error('Enter contact and request details.');
      sessionStorage.setItem(key, JSON.stringify(data));
    }
    let result;
    try {
      result = await request('/requests', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
      });
    } catch (error) {
      // The Worker rejects invalid input and stock conflicts before inserting.
      // An ambiguous transport failure must keep the original ID and payload.
      if ([400, 409].includes(error.status) && pending()?.id === data.id) sessionStorage.removeItem(key);
      throw error;
    }
    if (result.received !== data.id) throw new Error('Unconfirmed receipt. Retry the same request.');
    if (pending()?.id === data.id) sessionStorage.removeItem(key);
    return result.received;
  }

  return {photo: api + '/photo', catalog: () => request(''), pending, submit};
}
