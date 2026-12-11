import assert from 'node:assert/strict';
import {resolveObjectURL} from 'node:buffer';
import test from 'node:test';
import {IDBFactory} from 'fake-indexeddb';
import {openCopyEvidenceCommands} from '../plate/copy-evidence-commands.js';
import {createCopyEvidenceStore} from '../plate/copy-evidence-store.js';
import {createFeatureKeyboard} from '../plate/feature-keyboard.js';
import {createPlateGame} from '../plate/plate-runtime.js';

function keyboard(store) {
  let page, picker, nextPage;
  const messages = [];
  const document = {createElement(tag) {
    return {tag, children: [], setAttribute(key, value) { this[key] = value; },
      append(...children) { this.children.push(...children); }, remove() {},
      click() { if (this.type === 'file') picker = this; },
      get childElementCount() { return this.children.length; }};
  }};
  const deck = {
    get pageId() { return page?.id; },
    openPage(next) { page?.onClose(); page = next; nextPage?.resolve(); nextPage = undefined; },
    openApps() { page?.onClose(); page = undefined; }
  };
  const report = message => messages.push(message);
  const feature = createFeatureKeyboard({ownerDocument: document, append() {}}, () => deck, report);
  function open(gameId, retryEntry) {
    const ctx = {...feature.begin('Game copy evidence'), toast: report, returnTo3D: deck.openApps};
    return openCopyEvidenceCommands(ctx, {gameId, retryEntry, browser: {document, URL}, store});
  }
  return {open, messages, close: deck.openApps,
    nextPage() { nextPage = Promise.withResolvers(); return nextPage.promise; },
    press(id) { return page.items.find(item => item.id === id).run(); },
    select(file) { picker.files = file ? [file] : []; picker.onchange(); },
    get page() { return page; },
    checkbox() { return page.content.children.find(element => element.tag === 'label')?.children[0]; },
    preview() { return page.content.children.find(element => element.tag === 'img'); }
  };
}

const tick = () => new Promise(resolve => setImmediate(resolve));
const photo = new Blob(['fixture'], {type: 'image/jpeg'});

test('the keyboard shows a checked status only after commit; failed replacement retains the preview', async () => {
  let saved;
  const commit = Promise.withResolvers();
  const store = {has: async () => Boolean(saved), reopen: async () => saved,
    async save(id, file) { await commit.promise; saved = file; }};
  const ui = keyboard(store);
  try {
    await ui.open('Game A');
    ui.press('import');
    ui.select(photo);
    await tick();
    assert.equal(ui.checkbox(), undefined);
    commit.resolve();
    await tick();
    assert.equal(ui.checkbox().checked, true);
    assert.equal(ui.checkbox().disabled, true);
    await ui.press('reopen');
    const url = ui.preview().src;
    store.save = async () => { throw new Error('Replacement write aborted'); };
    ui.press('capture');
    ui.select(null);
    assert.deepEqual(ui.messages, []);
    assert.equal(ui.preview().src, url);
    ui.press('import');
    ui.select(new Blob(['replacement fixture'], {type: 'image/png'}));
    await tick();
    assert.deepEqual(ui.messages, ['Replacement write aborted']);
    assert.equal(ui.preview().src, url);
    assert.equal(ui.checkbox().checked, true);
    assert.equal(await resolveObjectURL(url).text(), await photo.text());
    ui.close();
    assert.equal(resolveObjectURL(url), undefined);
  } finally { ui.close(); }
});

test('late picker callbacks after leaving a game cannot save into either game', async () => {
  const writes = [];
  const ui = keyboard({has: async () => false, save: async id => writes.push(id)});
  await ui.open('Game A');
  ui.press('capture');
  await ui.open('Game B');
  ui.select(photo);
  await tick();
  assert.equal(ui.page.title, 'Game B');
  ui.press('import');
  ui.close();
  ui.select(photo);
  await tick();
  assert.equal(ui.page, undefined);
  assert.deepEqual(writes, []);
});

test('switching games or closing the keyboard suppresses late photo and status reads', async () => {
  const preview = Promise.withResolvers();
  const status = Promise.withResolvers();
  const ui = keyboard({has: async id => id === 'Game C' ? status.promise : true,
    reopen: async () => preview.promise});
  await ui.open('Game A');
  const opening = ui.press('reopen');
  await ui.open('Game B');
  preview.resolve(photo);
  await opening;
  assert.equal(ui.page.title, 'Game B');
  assert.equal(ui.preview(), undefined);
  const checking = ui.open('Game C');
  ui.close();
  status.resolve(true);
  await checking;
  assert.equal(ui.page, undefined);
});

test('the denied entry opens the matching keyboard; save, retry and removal use the same private record', async () => {
  const browser = {indexedDB: new IDBFactory(), URL, Image: class { async decode() {} }};
  const store = createCopyEvidenceStore(browser);
  const ui = keyboard(store);
  const fixture = new Blob([Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRa8AAAAASUVORK5CYII=',
    'base64')], {type: 'image/png'});
  const course = {id: 'bridge-test', name: 'Bridge fixture', campaign: 'Compilation',
    platforms: [[0,420,240]], spawn: [40,420], sourceScenario: {
      relationship: 'identical-original', sourceGameId: 'Source A', sourceScenarioId: 'bridge'}};
  const arrival = Promise.withResolvers();
  let denial = Promise.withResolvers();
  const game = createPlateGame(null, {maps: [course], copyEvidenceStore: createCopyEvidenceStore(browser),
    onCopyEvidenceRequired(id, message, retry) { denial.resolve(ui.open(id, retry)); },
    onChange(state) { if (state.mapId === course.id) arrival.resolve(); }});
  try {
    await store.save('Source B', fixture);
    game.start({mode: 'play'});
    game.enterMap(course.id);
    await denial.promise;
    assert.equal(game.mapId, 'backup-strats');
    assert.equal(ui.page.title, 'Source A');
    assert.equal(ui.checkbox(), undefined);
    const committedPage = ui.nextPage();
    ui.press('import');
    ui.select(fixture);
    await committedPage;
    assert.equal(ui.checkbox().checked, true);
    ui.press('retry-entry');
    await arrival.promise;
    assert.equal(game.mapId, course.id);
    assert.equal(ui.page, undefined);
    game.enterMap('backup-strats');
    await ui.open('Source A');
    await ui.press('remove');
    assert.equal(ui.checkbox(), undefined);
    denial = Promise.withResolvers();
    game.enterMap(course.id);
    await denial.promise;
    assert.equal(game.mapId, 'backup-strats');
    assert.deepEqual(await store.listGameIds(), ['Source B']);
    assert.deepEqual(await (await store.reopen('Source B')).arrayBuffer(), await fixture.arrayBuffer());
  } finally { ui.close(); game.destroy(); }
});
