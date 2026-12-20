import React, {useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {actionsFor, send, transition} from '../../exit-ticket/ticket-api.js';
import './ticket.css';

const numberFromLink = new URLSearchParams(location.search).get('ticket') || '';

function App() {
  const [page, setPage] = useState('open');
  const [number, setNumber] = useState(numberFromLink);
  const [ticket, setTicket] = useState(null);
  const [issued, setIssued] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const currentKey = useRef('');
  const waiting = useRef(false);

  async function run(action) {
    if (waiting.current) return;
    waiting.current = true;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (error) { setError(error.message); }
    finally { waiting.current = false; setBusy(false); }
  }

  function home() {
    currentKey.current = '';
    setTicket(null);
    setIssued(null);
    setError('');
    setPage('open');
  }

  function submit(handler) {
    return event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      void run(() => handler(data));
    };
  }

  async function open(fields) {
    const id = String(fields.get('ticket')).trim();
    const key = String(fields.get('key')).trim();
    const result = await send(id, key);
    currentKey.current = key;
    setNumber(id);
    setTicket(result);
    setPage('ticket');
  }

  async function create(fields) {
    const id = crypto.randomUUID();
    const result = await send(id, String(fields.get('key')).trim(), 'PUT', {
      criterion: fields.get('criterion'),
      unit: fields.get('unit'),
      operator: fields.get('operator'),
      target: Number(fields.get('target'))
    });
    setNumber(id);
    setIssued(result);
    setPage('issued');
  }

  async function act(action, data) {
    const result = await transition(number, currentKey.current, ticket, action, data);
    setTicket(result);
  }

  const actions = ticket ? actionsFor(ticket) : [];

  return <main>
    <h1>Exit Ticket</h1>
    <p>Agree on a measurable repair result. Compare before and after. Record the owner’s decision separately.</p>
    {page === 'open' && <>
      <form onSubmit={submit(open)}>
        <label>Ticket number<input required name="ticket" defaultValue={number} /></label>
        <label>Access key<input required name="key" type="password" autoComplete="off" /></label>
        <button disabled={busy}>Open ticket</button>
      </form>
      <button disabled={busy} onClick={() => {setError(''); setPage('create');}}>Propose a ticket</button>
    </>}
    {page === 'create' && <>
      <p>Enter measurements only. Leave out names, addresses and vehicle identifiers.</p>
      <form onSubmit={submit(create)}>
        <label>Measurement to verify<input required name="criterion" maxLength={80} /></label>
        <label>Unit<input required name="unit" maxLength={80} /></label>
        <label>Required result<select name="operator">
          <option value="at-least">At least</option>
          <option value="at-most">At most</option>
        </select></label>
        <label>Target<input required name="target" type="number" step="any" /></label>
        <label>Shop provisioning key<input required name="key" type="password" autoComplete="off" /></label>
        <button disabled={busy}>Create proposal</button>
      </form>
      <button disabled={busy} onClick={home}>Back</button>
    </>}
    {page === 'issued' && <>
      <h2>Share access privately</h2>
      <p>Ticket: {number}</p>
      <p>Shop key: {issued.shopKey}</p>
      <p>Owner key: {issued.ownerKey}</p>
      <p>Give each party only its own key. Leaving this screen removes the displayed keys.</p>
      <button onClick={home}>Lock and return</button>
    </>}
    {page === 'ticket' && <>
      <h2>{ticket.criterion}</h2>
      <p>Target: {ticket.operator.replace('-', ' ')} {ticket.target} {ticket.unit}</p>
      <p>Status: {ticket.status} · Role: {ticket.role}</p>
      {ticket.evidence && <>
        <p>Before: {ticket.evidence.before} {ticket.unit}</p>
        <p>After: {ticket.evidence.after} {ticket.unit}</p>
        <p>{ticket.evidence.meetsCriterion ? 'Measured target met' : 'Measured target not met'}</p>
      </>}
      {actions.includes('agree') &&
        <button disabled={busy} onClick={() => run(() => act('agree'))}>Agree to criterion</button>}
      {actions.includes('compare') &&
        <form onSubmit={submit(values => act('compare', {before: Number(values.get('before')), after: Number(values.get('after'))}))}>
          <label>Before ({ticket.unit})<input required name="before" type="number" step="any" /></label>
          <label>After ({ticket.unit})<input required name="after" type="number" step="any" /></label>
          <button disabled={busy}>Record paired measurements</button>
        </form>}
      {actions.includes('accept') &&
        <button disabled={busy} onClick={() => run(() => act('accept'))}>Accept repair</button>}
      {actions.includes('dispute') &&
        <button disabled={busy} onClick={() => run(() => act('dispute'))}>Dispute repair</button>}
      <button disabled={busy} onClick={() => run(async () => setTicket(await send(number, currentKey.current)))}>Refresh ticket</button>
      <button disabled={busy} onClick={home}>Lock ticket</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </main>;
}

createRoot(document.getElementById('ticket')).render(<App />);
