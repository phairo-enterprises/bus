import {actionsFor, send, transition} from './ticket-api.js';

function el(tag, text) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  return element;
}
function field(form, label, name, type = 'text') {
  const row = el('label', label + ' ');
  const input = el(type === 'select' ? 'select' : 'input');
  input.name = name;
  input.required = true;
  if (type !== 'select') input.type = type;
  if (type === 'number') input.step = 'any';
  if (type === 'password') input.autocomplete = 'off';
  row.append(input);
  form.append(row);
  return input;
}

export function mountExitTicket(target, {allowCreate = false, initialId = ''} = {}) {
  let busy = false, id = '', token = '';
  const body = el('section');
  const feedback = el('p');
  feedback.setAttribute('role', 'status');
  target.replaceChildren(body, feedback);
  function button(label, handler, type = 'button') {
    const element = el('button', label);
    element.type = type;
    if (handler) element.addEventListener('click', () => run(handler));
    return element;
  }
  async function run(action) {
    if (busy) return;
    busy = true;
    feedback.textContent = '';
    try { await action(); }
    catch (error) { feedback.textContent = error.message; }
    finally { busy = false; }
  }
  function form(label, handler) {
    const element = el('form');
    element.addEventListener('submit', event => {
      event.preventDefault();
      void run(() => handler(new FormData(element)));
    });
    const submit = button(label, null, 'submit');
    return {element, submit};
  }
  function home() {
    if (id) initialId = id;
    id = '';
    token = '';
    const open = form('Open ticket', async values => {
      const nextId = String(values.get('number')).trim();
      const nextKey = String(values.get('key')).trim();
      const ticket = await send(nextId, nextKey);
      id = nextId;
      token = nextKey;
      show(ticket);
    });
    field(open.element, 'Ticket number', 'number').value = initialId;
    field(open.element, 'Access key', 'key', 'password');
    open.element.append(open.submit);
    body.replaceChildren(open.element);
    if (allowCreate) body.append(button('Propose a ticket', create));
  }
  function create() {
    const nextId = crypto.randomUUID();
    const add = form('Create proposal', async values => {
      const created = await send(nextId, String(values.get('key')).trim(), 'PUT', {
        criterion: values.get('criterion'), unit: values.get('unit'),
        operator: values.get('operator'), target: Number(values.get('target'))
      });
      id = nextId;
      body.replaceChildren(el('h2', 'Share the access privately'),
        el('p', 'Ticket: ' + nextId),
        el('p', 'Shop key: ' + created.shopKey),
        el('p', 'Owner key: ' + created.ownerKey),
        el('p', 'Give each party only its own key. Leaving this screen removes the displayed keys.'),
        button('Lock and return', home));
    });
    const criterion = field(add.element, 'Measurement to verify', 'criterion');
    criterion.maxLength = 80;
    field(add.element, 'Unit', 'unit').maxLength = 80;
    const operator = field(add.element, 'Required result', 'operator', 'select');
    for (const [value, text] of [['at-least', 'At least'], ['at-most', 'At most']]) {
      const option = el('option', text);
      option.value = value;
      operator.append(option);
    }
    field(add.element, 'Target', 'target', 'number');
    field(add.element, 'Shop provisioning key', 'key', 'password');
    add.element.append(add.submit);
    body.replaceChildren(el('p', 'Use measurements only. Leave out names, addresses, and vehicle identifiers.'),
      add.element, button('Back', home));
  }

  function show(ticket) {
    const act = (action, extra = {}) =>
      transition(id, token, ticket, action, extra).then(show);
    body.replaceChildren(el('h2', ticket.criterion),
      el('p', 'Target: ' + ticket.operator.replace('-', ' ') + ' ' + ticket.target + ' ' + ticket.unit),
      el('p', 'Status: ' + ticket.status + ' · Role: ' + ticket.role));
    if (ticket.evidence) {
      body.append(el('p', 'Before: ' + ticket.evidence.before + ' ' + ticket.unit),
        el('p', 'After: ' + ticket.evidence.after + ' ' + ticket.unit),
        el('p', ticket.evidence.meetsCriterion ? 'Measured target met' : 'Measured target not met'));
    }
    const actions = actionsFor(ticket);
    if (actions.includes('agree')) {
      body.append(button('Agree to criterion', () => act('agree')));
    }
    if (actions.includes('compare')) {
      const compare = form('Record paired measurements', values =>
        act('compare', {before: Number(values.get('before')), after: Number(values.get('after'))}));
      field(compare.element, 'Before (' + ticket.unit + ')', 'before', 'number');
      field(compare.element, 'After (' + ticket.unit + ')', 'after', 'number');
      compare.element.append(compare.submit);
      body.append(compare.element);
    }
    if (actions.includes('accept') && actions.includes('dispute')) {
      body.append(button('Accept repair', () => act('accept')), button('Dispute repair', () => act('dispute')));
    }
    body.append(button('Refresh ticket', () => send(id, token).then(show)), button('Lock ticket', home));
  }
  home();
}
