import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const [title, shell, gameDocument] = await Promise.all(['index.html', 'main.js', 'foundation/index.html'].map(name =>
  readFile(new URL('../' + name, import.meta.url), 'utf8')));

// Run the public entry script. Substitute the document, the fetched plate,
// and the graphics module so this check needs neither a server nor a browser.
function createTitle(search = '', origin = 'https://backupstrats.com', recovery = '') {
  const document = new EventTarget();
  const classes = new Set();
  document.body = {classList: {
    toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name)
  }};
  const elements = new Map();
  for (const [, tag, id] of title.matchAll(/<(a|button|div|p)\b[^>]*\bid="([^"]+)"/g)) {
    elements.set(id, Object.assign(new EventTarget(), {tagName: tag.toUpperCase(), focus() {}}));
  }
  document.getElementById = id => elements.get(id);
  const gameThemes = [...title.matchAll(/<link\b[^>]*data-game-theme[^>]*>/g)].map(([link]) => ({
    media: link.match(/\bmedia="([^"]+)"/)?.[1]
  }));
  document.querySelectorAll = selector => {
    assert.equal(selector, 'link[data-game-theme]');
    return gameThemes;
  };
  document.currentScript = {dataset: recovery === 'old-attrs' ? {
    plateDocument:'/plate/index.html', plateModule:'/plate/plate-ui.js'
  } : recovery ? {} : {
    plateDocument: title.match(/data-plate-document="([^"]+)"/)[1],
    plateModule: title.match(/data-plate-module="([^"]+)"/)[1]
  }};
  document.createElement = () => ({});
  document.head = {append: element => elements.set(element.id, element)};
  document.importNode = node => ({...node});
  const player = elements.get('game-player');
  player.replaceChildren = game => elements.set('plate', game);
  let fetches = 0;
  async function fetch(url) {
    assert.equal(new URL(url, origin).pathname, '/foundation/index.html');
    fetches++;
    return {ok: true, text: async () => gameDocument};
  }
  class DOMParser {
    parseFromString(html) {
      const imports = html.match(/<script type="importmap" id="release-imports">(.*?)<\/script>/s)[1];
      const map = recovery === 'no-map' ? null : {textContent: imports};
      return {getElementById: id => id === 'plate' ? {} : id === 'release-imports' ? map : null};
    }
  }
  const intents = [], menus = [];
  document.addEventListener('max-platform-menu',()=>menus.push({game:elements.get('plate'),inert:player.inert}));
  for (const type of ['max-text-world', 'max-plate-entry']) {
    document.addEventListener(type, () => intents.push({type, game: elements.get('plate'), inert: player.inert}));
  }
  const modules = [], redirects = [];
  const address = new URL('/' + search, origin);
  address.replace = path => redirects.push(path);
  const loadModule = href => {
    assert.equal(new URL(href).pathname, '/foundation/browser.js');
    modules.push(href);
  };
  new Function('document', 'window', 'location', 'fetch', 'DOMParser', 'loadModule',
    shell.replace('await import(moduleURL.href)', 'await loadModule(moduleURL.href)'))(
    document, {}, address, fetch, DOMParser, loadModule);
  function click(id, options = {}) {
    const event = Object.assign(new Event('click', {cancelable: true}), {button: 0, ...options});
    elements.get(id).dispatchEvent(event);
    return event;
  }
  return {ready: () => document.dispatchEvent(new Event('DOMContentLoaded')), click, intents, menus, player, gameThemes, modules, redirects,
    fullscreenExit(formOpen = false) {
      elements.set('panel', {open: formOpen});
      document.dispatchEvent(new Event('fullscreenchange'));
    },
    get game() { return elements.get('plate'); }, get fetches() { return fetches; },
    get playing() { return classes.has('playing'); }};
}

test('a saved text-mode URL enters the current foundation after mount', async t => {
  const entry = createTitle('?view=text');
  entry.ready();
  await t.waitFor(() => assert.ok(entry.playing));
  assert.equal(entry.fetches, 1);
  assert.deepEqual(entry.intents, [{type: 'max-plate-entry', game: entry.game, inert: false}]);
  assert.deepEqual(entry.menus,[]);
});

test('the original prompt opens the foundation with its active stylesheet', async t => {
  assert.match(title, /<div id="shell-overlay">\s*<button id="immersion-prompt" type="button">\/\/ INITIATE IMMERSION \/\/<\/button>/);
  assert.doesNotMatch(title, /id="open-game"|class="locus-entry"|src="\/plate\/plate-logo\.png"/);
  const themeLinks = [...title.matchAll(/<link\b[^>]*href="(\/foundation\/foundation\.css[^"]*)"[^>]*>/g)];
  assert.equal(themeLinks.length, 1);
  assert.ok(themeLinks.every(([link]) => link.includes('data-game-theme media="not all"')));

  const entry = createTitle();
  const checkMedia = media => assert.deepEqual(entry.gameThemes.map(theme => theme.media), [media]);
  function checkMountedState({hidden, inert, media}) {
    assert.equal(entry.player.hidden, hidden);
    assert.equal(entry.game.hidden, hidden);
    assert.equal(entry.player.inert, inert);
    checkMedia(media);
  }
  entry.ready();
  checkMedia('not all');
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.ok(entry.playing));
  checkMountedState({hidden: false, inert: false, media: 'all'});
  assert.deepEqual(entry.menus,[{game:entry.game,inert:false}]);
  entry.fullscreenExit(true);
  checkMountedState({hidden: false, inert: false, media: 'all'});
  entry.fullscreenExit();
  checkMountedState({hidden: false, inert: true, media: 'all'});
  entry.click('immersion-prompt');
  checkMountedState({hidden: false, inert: false, media: 'all'});
  assert.equal(entry.menus.length,2);
  entry.click('close-game');
  checkMountedState({hidden: true, inert: true, media: 'not all'});
});

test('returning to the title and re-entering reuses the mounted game', async t => {
  const entry = createTitle();
  entry.ready();
  assert.equal(entry.fetches, 0);
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, []);
  const game = entry.game;
  entry.click('close-game');
  assert.equal(entry.playing, false);
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, []);
  assert.equal(entry.game, game);
  assert.equal(entry.fetches, 1);
});

test('cached launch attributes can recover from the mounted map or the foundation module path', async t => {
  for (const mode of ['missing-attrs', 'no-map']) {
    const entry = createTitle('', 'https://backupstrats.com', mode);
    entry.click('immersion-prompt');
    await t.waitFor(() => assert.ok(entry.playing));
    assert.equal(entry.modules.length, 1);
    assert.equal(new URL(entry.modules[0]).searchParams.has('asset'), mode === 'missing-attrs');
  }
});

test('the existing online deep link retains its own entry action', async t => {
  const entry = createTitle('?play=online');
  entry.ready();
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, [{type: 'max-plate-entry', game: entry.game, inert: false}]);
});

test('a mixed-version title uses the update route before fetching the archived runtime', async t => {
  const entry = createTitle('', 'https://backupstrats.com', 'old-attrs');
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.deepEqual(entry.redirects, ['/update/']));
  assert.equal(entry.fetches, 0);
  assert.deepEqual(entry.modules, []);
});

test('the comma phone handoff enters the mounted engine without an extra tap', async t => {
  const entry = createTitle('?open=comma#source=http%3A%2F%2F192.168.1.2&pair=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
  entry.ready();
  await t.waitFor(() => assert.ok(entry.playing));
  assert.equal(entry.fetches, 1);
  assert.deepEqual(entry.intents, [{type: 'max-plate-entry', game: entry.game, inert: false}]);
});

test('direct car Wi-Fi root and the public car settings link both mount the normal game', async t => {
  for(const entry of [createTitle('', 'http://192.168.66.1:12783'), createTitle('?open=car')]) {
    entry.ready();
    await t.waitFor(() => assert.ok(entry.playing));
    assert.equal(entry.fetches, 1);
    assert.deepEqual(entry.intents, [{type:'max-plate-entry',game:entry.game,inert:false}]);
  }
  const publicRoot=createTitle();
  publicRoot.ready();assert.equal(publicRoot.fetches,0);
});
