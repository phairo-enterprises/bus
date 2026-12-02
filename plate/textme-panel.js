import {createInvoice,createReceipt,encodeTextMe,decodeTextMe,receiptLink,MAX_TEXTME_BYTES} from './textme-records.js';
import {textMeStore} from './textme-store.js';
import {textmeStandardsPanel,listTextmeStandards} from './textme-standards.js';

function el(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function action(label, run) {
  const button = el('button', label);
  button.type = 'button';
  button.onclick = run;
  return button;
}

function field(form, label, control) {
  const wrapper = el('label', label);
  wrapper.className = 'textme-field';
  wrapper.append(control);
  form.append(wrapper);
  return control;
}

function download(browser, record) {
  const blob = new Blob([encodeTextMe(record)], {type:'text/plain;charset=utf-8'});
  const url = browser.URL.createObjectURL(blob);
  const link = el('a');
  link.href = url;
  link.download = 'TextMe-' + record.kind + '-' + record.id + '.txt';
  link.click();
  browser.setTimeout(() => browser.URL.revokeObjectURL(url), 10000);
}

export function textMePanel(browser = window) {
  const root = el('section'), nav = el('nav'), body = el('div'), status = el('p');
  root.className = 'textme-panel';
  nav.setAttribute('aria-label', 'TextMe sections');
  status.setAttribute('role','status');
  root.append(nav, body, status);
  const store = textMeStore(browser);
  let generation = 0;
  const documents = action('Documents', () => showList());
  const standards = action('Standards', () => {
    activate(standards);
    body.append(textmeStandardsPanel(browser));
  });
  nav.append(documents, standards);

  function activate(section) {
    generation++;
    for (const tab of nav.children) tab.setAttribute('aria-pressed', String(tab === section));
    status.textContent = '';
    body.replaceChildren();
    return generation;
  }

  function storageNote(persistent) {
    return persistent ? '' : ' Device storage is unavailable. Download the .txt before closing this tab.';
  }

  async function showList(message = '') {
    const visit = activate(documents);
    const tools = el('div'), input = el('input');
    tools.className = 'textme-actions';
    input.type = 'file';
    input.accept = '.txt,text/plain';
    input.hidden = true;
    tools.append(action('New invoice', () => editForm()), action('Import .txt', () => input.click()), input);
    body.append(tools);
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        if (!/\.txt$/i.test(file.name) || file.size > MAX_TEXTME_BYTES) throw Error('Choose a TextMe .txt document of at most 64 KiB.');
        const record = decodeTextMe(await file.text());
        const {added} = await store.add(record);
        if (generation === visit) await showDetail(record, added ? 'Imported.' : 'This document is already in the history.');
      } catch (error) { if (generation === visit) status.textContent = error.message; }
      input.value = '';
    };
    try {
      const {records,persistent} = await store.read();
      if (generation !== visit) return;
      status.textContent = message + storageNote(persistent);
      if (!records.length) {
        body.append(el('p','No invoices or receipts on this device yet.'));
        return;
      }
      const history = el('ul');
      history.className = 'textme-list';
      for (const record of records.sort((a,b) => b.issuedAt.localeCompare(a.issuedAt) || a.id.localeCompare(b.id))) {
        const item = el('li');
        const button = action('', () => showDetail(record));
        button.append(el('strong', record.kind === 'invoice' ? 'Invoice' : 'Receipt'),
          el('span', record.amount + ' ' + record.unit),
          el('small', record.issuer + ' → ' + record.recipient + ' · ' + record.description));
        item.append(button);
        history.append(item);
      }
      body.append(history);
    } catch (error) { if (generation === visit) status.textContent = error.message; }
  }

  async function showDetail(record, message = '') {
    const visit = activate(documents);
    const isInvoice = record.kind === 'invoice';
    const title = el('h3', (isInvoice ? 'Invoice' : 'Receipt') + ' · ' + record.amount + ' ' + record.unit);
    const reference = el('small', record.id), details = el('dl'), actions = el('div');
    actions.className = 'textme-actions';
    function row(label, value) { details.append(el('dt',label),el('dd',value)); }
    row('Issued by',record.issuer);
    row('Issued to',record.recipient);
    row('Issued', new Date(record.issuedAt).toLocaleString());
    row('Description', record.description);
    for (const proof of record.proofs) row('Encyclopedia of Proofs reference', proof);
    for (const standard of record.standards || []) row(standard.kind === 'protocol' ? 'Protocol' : 'Software', standard.id + ' · ' + standard.version);
    actions.append(action('Download .txt', () => download(browser,record)));
    if (isInvoice) actions.append(action('Record a receipt', () => editForm(record)));
    body.append(title,reference,details,actions);
    try {
      const {records,persistent} = await store.read();
      if (visit !== generation) return;
      status.textContent = message + storageNote(persistent);
      if (isInvoice) {
        const receipts = records.filter(entry => entry.kind === 'receipt' && entry.invoiceId === record.id);
        if (receipts.length) body.append(el('h4','Receipts referencing this invoice'));
        for (const receipt of receipts) body.append(action(receipt.amount + ' ' + receipt.unit + ' · ' + receipt.id, () => showDetail(receipt)));
      } else {
        row('Invoice ID', record.invoiceId);
        const link = await receiptLink(records, record);
        if (visit !== generation) return;
        if (link === 'linked') {
          const invoice = records.find(entry => entry.kind === 'invoice' && entry.id === record.invoiceId);
          if (record.sourceReceipt) {
            const proof = el('details'), source = record.sourceReceipt;
            proof.append(el('summary','Encyclopedia of Proofs · source match'),
              el('p','The invoice matches its source fingerprint. Its original amount line appears below.'),
              el('small','Source line ' + source.range.start), el('pre',source.excerpt.text),
              el('small','Proof seal · ' + source.sealSha256));
            body.append(proof);
          }
          body.append(action('View matching invoice', () => showDetail(invoice)));
        } else {
          body.append(el('p', link === 'conflict' ? 'Invoice conflict. The stored invoice does not match this receipt.' :
            'Awaiting the matching invoice. Import its .txt to check the reference.'));
        }
      }
    } catch (error) { if (generation === visit) status.textContent = error.message; }
  }

  async function editForm(invoice) {
    const visit = activate(documents);
    const form = el('form'), heading = el('h3', invoice ? 'Record a receipt' : 'New invoice');
    body.append(heading,form);
    function input(label, value = '', type = 'text') {
      const control = el(type === 'multiline' ? 'textarea' : 'input');
      control.required = true;
      control.value = value;
      return field(form, label, control);
    }
    let issuer,recipient;
    if (invoice) form.append(el('p','For invoice ' + invoice.id + ' · ' + invoice.issuer + ' → ' + invoice.recipient));
    else {
      issuer = input('Issued by');
      recipient = input('Issued to');
    }
    const description = input('Description',invoice?.description,'multiline');
    const amount = input(invoice ? 'Amount received' : 'Amount due',invoice?.amount);
    amount.inputMode = 'decimal';
    const unit = input('Unit', invoice?.unit);
    unit.readOnly = !!invoice;
    const proofs = field(form,'Encyclopedia of Proofs references (one per line, optional)',el('textarea'));
    const selectors = [];
    const actions = el('div'), save = el('button', invoice ? 'Save receipt' : 'Save invoice');
    save.type = 'submit';
    actions.className = 'textme-actions';
    actions.append(save, action('Cancel', () => invoice ? showDetail(invoice) : showList()));
    form.append(actions);
    let saving = false;
    form.onsubmit = async event => {
      event.preventDefault();
      if (saving) return;
      saving = true;
      save.disabled = true;
      try {
        const shared = {description:description.value, amount:amount.value.trim(), unit:unit.value.trim(),
          proofs:proofs.value.split(/\r?\n/).map(line => line.trim()).filter(Boolean)};
        shared.standards = selectors.map(({control,choices}) => choices.get(control.value)).filter(Boolean)
          .map(({kind,id,version}) => ({kind,id,version}));
        const record = invoice ? await createReceipt(invoice, shared) :
          createInvoice({...shared,issuer:issuer.value.trim(),recipient:recipient.value.trim()});
        await store.add(record);
        if (generation === visit) await showDetail(record, invoice ? 'Receipt saved.' : 'Invoice saved.');
      } catch (error) {
        if (generation === visit) status.textContent = error.message;
      } finally { saving = false; save.disabled = false; }
    };
    try {
      const entries = await listTextmeStandards(browser);
      if (generation !== visit) return;
      for (const kind of ['protocol','software']) {
        const options = entries.filter(entry => entry.kind === kind);
        if (!options.length) continue;
        const control = el('select'), wrapper = el('label', kind === 'protocol' ? 'Protocol' : 'Software');
        const choices = new Map();
        control.add(new Option('Unspecified',''));
        for (const entry of options) {
          const key = String(choices.size);
          choices.set(key,entry);
          control.add(new Option(entry.name + ' · ' + entry.version,key));
        }
        wrapper.className = 'textme-field';
        wrapper.append(control);
        form.insertBefore(wrapper,actions);
        selectors.push({control,choices});
      }
    } catch (error) {
      if (generation === visit) status.textContent = 'Standards could not be loaded. ' + error.message;
    }
  }

  void showList();
  return root;
}
