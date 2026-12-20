import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import './store.css';

const id = new URLSearchParams(location.search).get('store') ?? '';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const api = '/api/car-store/' + id;
const pendingKey = 'car-store.web.pending.' + id;

async function request(path, options = {}) {
  const response = await fetch(api + path, {
    credentials: 'omit', redirect: 'error', cache: 'no-store',
    signal: AbortSignal.timeout(25000), ...options
  });
  if (!response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Car Store service is unavailable.');
  }
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Store request failed.'), {status: response.status});
  return data;
}

function readPending() {
  try { return JSON.parse(sessionStorage.getItem(pendingKey)); }
  catch { return null; }
}

function App() {
  const [store, setStore] = useState(null);
  const [pending, setPending] = useState(readPending);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [receipt, setReceipt] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState('');
  const sending = useRef(false);
  const valid = uuid.test(id);
  const item = store?.inventory.find(row => row.id === selected);

  async function load() {
    try { setStore(await request('')); setLoadError(''); }
    catch (error) { setLoadError(error.message); }
  }
  useEffect(() => { if (valid) void load(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (sending.current) return;
    const fields = new FormData(event.currentTarget);
    const data = pending || {
      id: crypto.randomUUID(),
      kind: item ? 'order' : 'pickup',
      ...(item ? {item: item.id, units: Number(fields.get('units'))} : {}),
      contact: String(fields.get('contact') ?? '').trim(),
      detail: String(fields.get('detail') ?? '').trim()
    };
    if (!data.contact || !data.detail) { setError('Enter contact and request details.'); return; }
    sending.current = true;
    setBusy(true);
    setError('');
    setReceipt('');
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify(data));
      setPending(data);
      const result = await request('/requests', {
        method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)
      });
      if (result.received !== data.id) throw new Error('The server did not confirm this request. Retry the same request.');
      sessionStorage.removeItem(pendingKey);
      setPending(null);
      setReceipt(result.received);
      void load();
    } catch (error) {
      if (error.status >= 400 && error.status < 500 && error.status !== 408 && error.status !== 429) {
        sessionStorage.removeItem(pendingKey);
        setPending(null);
        void load();
      }
      setError(error.message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (!valid) return <main><h1>Car Store</h1><p>Open a store’s link or scan its QR code.</p></main>;
  return <main>
    <h1>{store?.name || 'Car Store'}</h1>
    {loadError && <p role="alert">{loadError} <button onClick={load}>Retry loading store</button></p>}
    {!store && !loadError && <p role="status">Loading store…</p>}
    {store && <>
      <img src={api + '/photo'} alt={store.name} />
      <p>{store.description}</p>
      <h2>Available stock</h2>
      {store.inventory.length ? <ul>{store.inventory.map(row => <li key={row.id}>{row.name}: {row.available}</li>)}</ul> : <p>No items listed.</p>}
    </>}
    {(store || pending) && <form onSubmit={submit}>
      <h2>{pending ? 'Pending request' : 'Request an order or pickup'}</h2>
      {pending ? <p>Retry sends the exact same request, not a second order.</p> : <>
        <label>Request<select name="item" value={selected} onChange={event => setSelected(event.target.value)}>
          <option value="">Arrange a pickup</option>
          {store.inventory.map(row => <option key={row.id} value={row.id} disabled={!row.available}>{row.name}</option>)}
        </select></label>
        {item && <label>Quantity<input name="units" type="number" defaultValue="1" min="1" max={item.available} required /></label>}
        <label>Contact for the store owner<input name="contact" maxLength={160} required /></label>
        <label>{item ? 'Order notes' : 'Pickup location and time'}<textarea name="detail" maxLength={500} required /></label>
      </>}
      <button disabled={busy || Boolean(item && !item.available && !pending)}>{busy ? 'Sending…' : pending ? 'Retry same request' : 'Send request'}</button>
    </form>}
    {receipt && <p role="status">Request received. Reference: {receipt}</p>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

createRoot(document.getElementById('store')).render(<App />);
