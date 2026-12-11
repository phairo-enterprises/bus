import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory, IDBObjectStore} from 'fake-indexeddb';
import {createCopyEvidenceStore} from '../plate/copy-evidence-store.js';
import {chooseLocalPhoto} from '../plate/local-photo.js';

// The storage tests stub the browser decoder. The picker supplies original
// bytes; fake-indexeddb exercises structured cloning, commits and aborts.
const first = new Blob(['original fixture'], {type: 'image/jpeg'});
const second = new Blob(['replacement fixture'], {type: 'image/png'});
function browserStorage() {
  const browser = {indexedDB: new IDBFactory(), URL, Image: class {
    async decode() {}
  }};
  return {browser, vault: createCopyEvidenceStore(browser)};
}

test('a new client reopens original bytes; an explicit photo export retains game identity', async () => {
  const {browser, vault} = browserStorage();
  const game = 'Original: edition A';
  assert.equal(await vault.reopen(game), null);
  assert.equal(await vault.exportPhoto(game), null);
  assert.equal(await vault.has(game), false);
  await vault.save(game, first);
  const reopened = createCopyEvidenceStore(browser);
  assert.deepEqual(await reopened.listGameIds(), [game]);
  assert.equal(await reopened.has(game), true);
  assert.equal(await reopened.has('Original: edition B'), false);
  assert.equal(await (await reopened.reopen(game)).text(), await first.text());
  const exported = await reopened.exportPhoto(game);
  assert.equal(exported.filename, 'Game copy - Original_ edition A.jpg');
  assert.equal(exported.blob.type, first.type);
  assert.equal(await exported.blob.text(), await first.text());
});

test('cancellation and decoding failure preserve the saved photograph and checkbox', async () => {
  const {browser, vault} = browserStorage();
  const game = 'A';
  await vault.save(game, first);
  assert.equal(await vault.save(game, null), false);
  browser.Image = class { async decode() { throw new Error('Unreadable image'); } };
  await assert.rejects(vault.save(game, new Blob(['bad JPEG'], {type: 'image/jpeg'})), /could not be opened/);
  await assert.rejects(vault.save(game, new Blob(['document'], {type: 'text/plain'})), /Choose a photograph/);
  assert.equal(await vault.has(game), true);
  assert.equal(await (await vault.reopen(game)).text(), await first.text());
});

test('abort after successful put request rolls back a first save and a replacement', async t => {
  const {vault} = browserStorage();
  await vault.save('saved', first);
  const put = IDBObjectStore.prototype.put;
  let successfulRequests = 0;
  t.mock.method(IDBObjectStore.prototype, 'put', function (...args) {
    const request = put.apply(this, args);
    request.addEventListener('success', () => {
      successfulRequests++;
      this.transaction.abort();
    });
    return request;
  });
  await assert.rejects(vault.save('new', second), /interrupted/);
  assert.equal(await vault.has('new'), false);
  await assert.rejects(vault.save('saved', second), /interrupted/);
  assert.equal(successfulRequests, 2);
  assert.equal(await vault.has('saved'), true);
  assert.equal(await (await vault.reopen('saved')).text(), await first.text());
});

test('replacement and explicit removal operate on the exact game key across clients', async () => {
  const {browser, vault} = browserStorage();
  const other = createCopyEvidenceStore(browser);
  await Promise.all([vault.save('A', first), other.save('a', first)]);
  await vault.save('A', second);
  assert.equal(await (await other.reopen('A')).text(), await second.text());
  assert.equal(await (await vault.reopen('a')).text(), await first.text());
  await other.remove('A');
  assert.deepEqual(await vault.listGameIds(), ['a']);
  assert.equal(await vault.has('A'), false);
  assert.equal(await vault.exportPhoto('A'), null);
  assert.equal(await (await vault.exportPhoto('a')).blob.text(), await first.text());
});

test('checkbox and game list read only keys; unavailable storage never earns a checkbox', async t => {
  const {browser, vault} = browserStorage();
  await vault.save('A', first);
  t.mock.method(IDBObjectStore.prototype, 'get', () => assert.fail('Read a photo'));
  t.mock.method(IDBObjectStore.prototype, 'getAll', () => assert.fail('Read all photos'));
  assert.equal(await vault.has('A'), true);
  assert.deepEqual(await vault.listGameIds(), ['A']);
  browser.indexedDB = null;
  await assert.rejects(vault.save('B', second), /unavailable/);
  await assert.rejects(vault.has('A'), /unavailable/);
});

test('native camera and import accept image files; an empty selection delivers no file', () => {
  let selected, input;
  const document = {createElement: () => input = {
    setAttribute(name, value) { this[name] = value; }, click() { this.clicked = true; }
  }};
  for (const camera of ['user', undefined]) {
    selected = undefined;
    chooseLocalPhoto({camera, document, onPhoto: value => { selected = value; }});
    assert.equal(input.type, 'file');
    assert.equal(input.accept, 'image/*');
    assert.equal(input.capture, camera);
    assert.equal(input.clicked, true);
    input.files = [];
    input.onchange();
    assert.equal(selected, undefined);
    input.files = [first];
    input.onchange();
    assert.equal(selected, first);
  }
});
