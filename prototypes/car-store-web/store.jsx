import React, {useEffect, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {shopper} from './shopper.mjs';
import './store.css';

const client = shopper(new URLSearchParams(location.search).get('store') ?? '');

function readPending() {
  try { return client?.pending(); }
  catch (error) { return {blocked: error.message}; }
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
  const latest = useRef(0);
  const item = store?.inventory.find(row => row.id === selected);

  async function load() {
    const version = ++latest.current;
    try {
      const catalog = await client.catalog();
      if (version !== latest.current) return;
      setStore(catalog);
      setLoadError('');
    } catch (error) {
      if (version === latest.current) setLoadError(error.message);
    }
  }
  useEffect(() => { if (client) void load(); }, []);

  async function submit(event) {
    event.preventDefault();
    if (sending.current || pending?.blocked || receipt) return;
    sending.current = true;
    setBusy(true);
    setError('');
    try {
      const reference = await client.submit(item, new FormData(event.currentTarget), pending?.id);
      setReceipt(reference);
      setSelected('');
      void load();
    } catch (error) {
      setError(error.message);
      if (error.status === 409) void load();
    } finally {
      setPending(readPending());
      sending.current = false;
      setBusy(false);
    }
  }

  if (!client) return <main><h1>Car Store</h1><p>Open a store’s link or scan its QR code.</p></main>;
  return <main>
    <h1>{store?.name || 'Car Store'}</h1>
    {loadError && <p role="alert">{loadError} <button onClick={load}>Retry loading store</button></p>}
    {!store && !loadError && <p role="status">Loading store…</p>}
    {store && <>
      <img src={client.photo} alt={store.name} />
      <p>{store.description}</p>
      <h2>Available stock</h2>
      {store.inventory.length ? <ul>{store.inventory.map(row => <li key={row.id}>{row.name}: {row.available}</li>)}</ul> : <p>No items listed.</p>}
    </>}
    {pending?.blocked && <p role="alert">{pending.blocked}</p>}
    {!pending?.blocked && !receipt && (store || pending) && <form onSubmit={submit}>
      <h2>{pending ? 'Pending request' : 'Request an order or pickup'}</h2>
      {pending ? <p>Retry same request · {pending.id}</p> : <>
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
    {receipt && <>
      <p role="status">Request received. Reference: {receipt}</p>
      <button onClick={() => setReceipt('')}>New request</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

createRoot(document.getElementById('store')).render(<App />);
