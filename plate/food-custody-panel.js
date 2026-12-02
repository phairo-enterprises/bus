import {openCustody, handoffCustody} from './dire-custody.js';

// A single transaction compares and changes the current record, including
// when two tabs report a pickup or clear a delivery at the same time.
function localRecord(change) {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('max-physical-food-custody', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('delivery');
    opening.onerror = () => reject(new Error('The browser could not open the local delivery log.'));
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction('delivery', change ? 'readwrite' : 'readonly');
      const store = transaction.objectStore('delivery');
      let record, problem;
      transaction.oncomplete = () => { db.close(); resolve(record); };
      transaction.onabort = () => {
        db.close();
        reject(problem ?? new Error('The browser could not save the local delivery log.'));
      };
      const read = store.get('current');
      read.onsuccess = () => {
        record = read.result;
        if (!change) return;
        try {
          record = change(record);
          if (record === undefined) store.delete('current');
          else store.put(record, 'current');
        } catch (error) {
          problem = error;
          transaction.abort();
        }
      };
    };
  });
}

const timeText = time => new Date(time).toLocaleString();

export function createFoodCustodyPanel() {
  const el = (tag, text) => {
    const n = document.createElement(tag);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const panel = el('details'), fields = el('fieldset'), status = el('p');
  panel.append(el('summary', 'Real-world food · Dire Custody'),
    el('p', 'Participant-reported handoffs are saved on this device. Use labels for the parties and the food.'), fields, status);
  status.setAttribute('role', 'status');

  function button(title, run) {
    const b = el('button', title);
    b.type = 'button';
    b.className = 'panel-option';
    b.onclick = run;
    fields.append(b);
    return b;
  }
  function field(title) {
    const label = el('label', title), input = el('input');
    label.className = 'field-label';
    input.setAttribute('aria-label', title);
    input.autocomplete = 'off';
    label.append(input);
    fields.append(label);
    return input;
  }
  function report(text, title, change) {
    const label = el('label'), check = el('input');
    check.type = 'checkbox';
    label.append(check, document.createTextNode(' ' + text));
    fields.append(label);
    const submit = button(title, () => {
      if (check.checked) void update(change);
    });
    submit.disabled = true;
    check.onchange = () => { submit.disabled = !check.checked; };
  }
  function draw(current) {
    fields.replaceChildren();
    if (!current) {
      fields.append(el('legend', 'Report a pickup'));
      const food = field('Food label'), sender = field('Pickup source label'),
        carrier = field('Carrier label'), recipient = field('Recipient label');
      report('Carrier reports receiving this food intact.', 'Record pickup', existing => {
        if (existing) throw new Error('Another delivery is already saved. Reopen this section to view it.');
        const order = openCustody({id: crypto.randomUUID(), kind: 'physical-food', space: 'physical',
          payloadId: food.value.trim(), sender: sender.value.trim(), carrier: carrier.value.trim(), recipient: recipient.value.trim()});
        return handoffCustody(order, {from: order.sender, to: order.carrier, payloadId: order.payloadId,
          intact: true, receivedAt: Date.now()});
      });
      return;
    }
    function match(saved) {
      if (saved?.id !== current.id || saved?.status !== current.status)
        throw new Error('The saved delivery changed. Reopen this section to view it.');
    }
    fields.append(el('legend', 'Local food record'));
    if (current.kind === 'physical-food' && current.space === 'physical' && current.pickupReceipt &&
        ['in-transit', 'delivered'].includes(current.status)) {
      fields.append(el('strong', current.payloadId), el('p', 'Pickup reported · ' + current.sender + ' → ' +
        current.carrier + ' · ' + timeText(current.pickupReceipt.receivedAt)));
      if (current.status === 'delivered') {
        fields.append(el('p', 'Intact receipt reported · ' + current.carrier + ' → ' + current.recipient +
          ' · ' + timeText(current.receipt.receivedAt)));
      } else {
        fields.append(el('p', 'Awaiting receipt by ' + current.recipient + '.'));
        report(current.recipient + ' reports receiving this food intact.', 'Record recipient acknowledgement', saved => {
          match(saved);
          return handoffCustody(saved, {from: saved.carrier, to: saved.recipient, payloadId: saved.payloadId,
            intact: true, receivedAt: Date.now()});
        });
      }
    } else fields.append(el('p', 'The saved delivery could not be read.'));
    button('Clear delivery from this device', () => update(saved => { match(saved); return undefined; }));
  }
  async function update(change) {
    fields.disabled = true;
    status.textContent = '';
    try {
      const saved = await localRecord(change);
      draw(saved);
      if (change) status.textContent = saved ? 'Report saved on this device.' : 'Local delivery cleared.';
    } catch (error) {
      status.textContent = error.message || 'The local delivery log could not be opened.';
    } finally { fields.disabled = false; }
  }
  panel.ontoggle = () => { if (panel.open) void update(); };
  return panel;
}
