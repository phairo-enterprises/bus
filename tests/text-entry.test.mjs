import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const [title, shell, entryStyles] = await Promise.all(['index.html', 'main.js', 'arcade-entry.css'].map(name =>
  readFile(new URL('../' + name, import.meta.url), 'utf8')));
const bootstrap = title.match(/<script>([\s\S]*?)<\/script>\s*<script src="\/main\.js/)[1];

// Run the public entry script. Substitute the document, the fetched plate,
// and the graphics module so this check needs neither a server nor a browser.
function createTitle(search = '', origin = 'https://backupstrats.com', beforeLauncher, failedLoads=0) {
  const document = new EventTarget();
  document.readyState = 'loading';
  const classes = new Set();
  document.body = {classList: {
    toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    contains: name => classes.has(name), add: name => classes.add(name), remove: name => classes.delete(name)
  }};
  const elements = new Map();
  for (const [, tag, id] of title.matchAll(/<(a|button|div|p)\b[^>]*\bid="([^"]+)"/g)) {
    elements.set(id, Object.assign(new EventTarget(), {tagName: tag.toUpperCase(), dataset: {}, focus() {}}));
  }
  const status=[];
  Object.defineProperty(elements.get('entry-status'),'textContent',{
    get:()=>status.at(-1)??'',
    set:text=>status.push(text)
  });
  document.getElementById = id => elements.get(id);
  const gameThemes = [...title.matchAll(/<link\b[^>]*data-game-theme[^>]*>/g)].map(([link]) => ({
    media: link.match(/\bmedia="([^"]+)"/)?.[1]
  }));
  document.querySelectorAll = selector => {
    assert.equal(selector, 'link[data-game-theme]');
    return gameThemes;
  };
  document.currentScript = {dataset: {plateDocument: '/plate/index.html', plateModule: 'data:text/javascript,export{}'}};
  document.importNode = node => ({...node});
  const player = elements.get('game-player');
  player.replaceChildren = game => elements.set('plate', game);
  let fetches = 0;
  async function fetch(url) {
    assert.equal(url, '/plate/index.html');
    fetches++;
    return {ok: fetches>failedLoads, text: async () => '<div id="plate"></div>'};
  }
  class DOMParser {
    parseFromString() { return {getElementById: id => id === 'plate' ? {} : null}; }
  }
  const intents = [], menus = [];
  document.addEventListener('max-platform-menu',()=>menus.push({game:elements.get('plate'),inert:player.inert}));
  for (const type of ['max-text-world', 'max-plate-entry']) {
    document.addEventListener(type, () => intents.push({type, game: elements.get('plate'), inert: player.inert}));
  }
  const window = Object.assign(new EventTarget(),new Function('document', bootstrap + '\nreturn {rememberTitlePlay, retryTitleLauncher};')(document));
  elements.get('immersion-prompt').click=()=>click('immersion-prompt');
  beforeLauncher?.(click, () => {
    document.createElement = () => ({});
    window.retryTitleLauncher({src: origin + '/main.js', attributes: [], replaceWith() {}});
  });
  new Function('document', 'window', 'location', 'fetch', 'DOMParser', shell)(
    document, window, new URL('/' + search, origin), fetch, DOMParser);
  function click(id, options = {}) {
    const event = Object.assign(new Event('click', {cancelable: true}), {button: 0, ...options});
    elements.get(id).dispatchEvent(event);
    return event;
  }
  return {ready() { document.readyState = 'interactive'; document.dispatchEvent(new Event('DOMContentLoaded')); },
    click, intents, menus, gameThemes, status,
    key(code){return window.dispatchEvent(Object.assign(new Event('keydown',{cancelable:true}),{code}));},
    pause: () => { classes.add('paused'); document.dispatchEvent(new Event('shellstatechange')); },
    exitFullscreen: () => document.dispatchEvent(new Event('fullscreenchange')),
    get game() { return elements.get('plate'); }, get fetches() { return fetches; },
    get playing() { return classes.has('playing'); }};
}

test('the title and Start button stay available before first bumper contact', () => {
  assert.doesNotMatch(entryStyles, /\.bumper-(?:shell-ready|awake)\b[^{}]*(?:#nexus-canvas|#immersion-prompt)[^{}]*\{[^}]*(?:opacity:\s*0|pointer-events:\s*none|display:\s*none)/);
});

test('one Start press survives a slow launcher download and a launcher retry', async t => {
  for (const phase of ['first download', 'before retry', 'during retry']) {
    const entry = createTitle('', undefined, (click, retry) => {
      if (phase === 'during retry') retry();
      click('immersion-prompt');
      if (phase === 'before retry') retry();
    });
    assert.equal(entry.fetches, 0);
    entry.ready();
    await t.waitFor(() => assert.ok(entry.playing, phase));
    assert.equal(entry.fetches, 1);
    assert.deepEqual(entry.status.filter(Boolean),[],phase);
    assert.deepEqual(entry.menus, [{game:entry.game,inert:false}]);
  }
});

test('the public text URL opens the text view only after the courtyard has mounted', async t => {
  const href = title.match(/<a\b[^>]*\bid="enter-text-world"[^>]*\bhref="([^"]+)"/)?.[1];
  assert.equal(href, '?view=text');
  const entry = createTitle(href);
  entry.ready();
  await t.waitFor(() => assert.ok(entry.playing));
  assert.equal(entry.fetches, 1);
  assert.deepEqual(entry.status.filter(Boolean),[]);
  assert.deepEqual(entry.intents, [{type: 'max-text-world', game: entry.game, inert: false}]);
  assert.deepEqual(entry.menus,[]);
});

test('the normal title mounts one World before input and admits into that same instance',async t=>{
  const entry=createTitle();
  entry.ready();
  await t.waitFor(()=>assert.ok(entry.game));
  const world=entry.game;
  assert.equal(entry.fetches,1);
  assert.equal(world.hidden,true);
  assert.equal(world.publicEntry,true);
  assert.equal(entry.playing,false);
  assert.deepEqual(entry.intents,[]);
  assert.deepEqual(entry.menus,[]);
  assert.deepEqual(entry.status.filter(Boolean),[]);
  entry.click('immersion-prompt');
  await t.waitFor(()=>assert.ok(entry.playing));
  assert.equal(entry.game,world);
  assert.equal(world.hidden,false);
  assert.equal(entry.fetches,1);
  assert.deepEqual(entry.menus,[{game:world,inert:false}]);
});

test('retired Demo addresses keep the ordinary title, destination choice and the same World',async t=>{
  const source=await readFile(new URL('../plate/plate-ui.js',import.meta.url),'utf8');
  const rule=source.slice(source.indexOf('const stageEntry='),source.indexOf('if(stageEntry)renderer.prelinkOpening'));
  const chooser=new Function('params','integrated','game','root','publicEntry','invitedWorldHost','isCommaLocalOrigin','location',
    'let choosingEntry;'+rule+';return choosingEntry;');
  const offered=q=>chooser(new URLSearchParams(q),true,{courtyardMap:{worldFoundation:true}},
    {dataset:{}},true,()=>false,()=>false,new URL('https://backupstrats.com/'+q));
  for(const query of ['?open=demo','?play=demo','?view=demo','?preview=demo','?open=%64emo',
     '?open=demo&open=demo','?open=demo&view=demo','?preview=demo&other=1']){
    const page=createTitle(query);page.ready();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(page.fetches,1,query);assert.equal(page.playing,false,query);assert.equal(offered(query),true,query);
    const world=page.game;
    assert.ok(world);assert.equal(world.hidden,true);
    page.click('immersion-prompt');await t.waitFor(()=>assert.ok(page.playing));
    assert.equal(page.game,world);assert.equal(page.fetches,1);
    assert.deepEqual(page.intents,[]);assert.deepEqual(page.menus,[{game:world,inert:false}]);
  }
  for(const q of ['?open=demo&play=online','?preview=demo&open=car','?store=demo','?play=online&play=demo']){
    assert.equal(offered(q),false,q);
    const page=createTitle(q);page.ready();
    await t.waitFor(()=>assert.ok(page.playing));
    assert.equal(page.intents.length,1,q);assert.equal(page.menus.length,0,q);
  }
  for(const q of ['?open=Demo','?play=unknown','?play=demo&play=online','?open=demo&open=car']){
    const page=createTitle(q);page.ready();
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(page.fetches,0,q);assert.equal(offered(q),false,q);
  }
});

test('a failed title mount leaves the first deliberate key able to retry',async t=>{
  const entry=createTitle('',undefined,undefined,1);
  entry.ready();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(entry.fetches,1);
  assert.equal(entry.game,undefined);
  assert.deepEqual(entry.status.filter(Boolean),[]);
  assert.equal(entry.key('Enter'),false);
  await t.waitFor(()=>assert.ok(entry.playing));
  assert.equal(entry.fetches,2);
  assert.equal(entry.menus.length,1);
});

test('rapid activation while opening starts exactly one mount and one entry',async t=>{
  const entry=createTitle();
  entry.ready();
  entry.click('immersion-prompt');
  entry.click('immersion-prompt');
  entry.key('Enter');
  entry.key('Space');
  await t.waitFor(()=>assert.ok(entry.playing));
  assert.equal(entry.fetches,1);
  assert.equal(entry.menus.length,1);
  assert.equal(entry.game.publicEntry,true);
  assert.equal(Object.hasOwn(entry.game,'demoSlot'),false);
});

test('the title consumes Space and Enter once and releases both at the mounted scene',async t=>{
  for(const code of ['Space','Enter']){
    const entry=createTitle();
    entry.ready();
    assert.equal(entry.key(code),false);
    await t.waitFor(()=>assert.ok(entry.playing));
    assert.equal(entry.key(code),true);
    assert.equal(entry.fetches,1);
    assert.deepEqual(entry.menus,[{game:entry.game,inert:false}]);
  }
});

test('the cave keeps the original lone prompt, with game lettering and styles only during play', async t => {
  const overlay=title.match(/<div id="shell-overlay">([\s\S]+?)<\/div>/)[1];
  assert.deepEqual(overlay.match(/<button\b.*?<\/button>/gs),
    ['<button id="immersion-prompt" type="button">// INITIATE IMMERSION //</button>']);
  assert.doesNotMatch(overlay,/new-demo|entry-resume|entry-initial|Resume|Demo/);
  assert.doesNotMatch(shell,/entry-resume|new-demo|labelEntry/);
  const rule=entryStyles.match(/\.single-shell:not\(\.playing\) #immersion-prompt,[^{]+\{([^}]+)/)[1];
  assert.match(rule,/top: 68%;/);
  assert.match(rule,/font-size: clamp\(16px, 5\.3vw, 24px\);/);
  assert.doesNotMatch(rule,/font-family|font-weight|letter-spacing|padding|border/);
  assert.match(title, /<p id="entry-signal" role="status" hidden>II, captain<\/p>/);
  assert.doesNotMatch(title, /id="open-game"|class="locus-entry"|src="\/plate\/plate-logo\.png"/);
  const themeLinks = [...title.matchAll(/<link\b[^>]*href="([^"]*locus[^"]*)"[^>]*>/g)];
  assert.equal(themeLinks.length, 3);
  assert.ok(themeLinks.every(([link]) => link.includes('data-game-theme media="not all"')));

  const entry = createTitle();
  const checkMedia = media => assert.deepEqual(entry.gameThemes.map(theme => theme.media), [media,media,media]);
  entry.ready();
  checkMedia('not all');
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.ok(entry.playing));
  checkMedia('all');
  assert.deepEqual(entry.menus,[{game:entry.game,inert:false}]);
  entry.exitFullscreen();
  checkMedia('all');
  entry.pause();
  checkMedia('not all');
  entry.click('immersion-prompt');
  checkMedia('all');
  assert.equal(entry.menus.length,2);
  entry.click('close-game');
  checkMedia('not all');
});

test('normal entry, launcher retries and installed launches leave fullscreen optional', async () => {
  const manifest = JSON.parse(await readFile(new URL('../arcade.webmanifest', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  for (const source of [shell, title]) {
    assert.equal(/\b(?:webkitRequestFullscreen|requestFullscreen)\b/i.test(source), false);
  }
});

test('returning to the title and selecting Text world reuses the mounted game', async t => {
  const entry = createTitle();
  entry.ready();
  assert.equal(entry.fetches, 0);
  entry.click('immersion-prompt');
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, []);
  const game = entry.game;
  entry.click('close-game');
  assert.equal(entry.playing, false);
  assert.equal(entry.click('enter-text-world', {ctrlKey: true}).defaultPrevented, false);
  assert.equal(entry.click('enter-text-world').defaultPrevented, true);
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, [{type: 'max-text-world', game, inert: false}]);
  assert.equal(entry.game, game);
  assert.equal(entry.fetches, 1);
});

test('the existing online deep link retains its own entry action', async t => {
  const entry = createTitle('?play=online');
  entry.ready();
  await t.waitFor(() => assert.ok(entry.playing));
  assert.deepEqual(entry.intents, [{type: 'max-plate-entry', game: entry.game, inert: false}]);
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

test('a legacy Revive link stays on MAX and Start opens the ordinary picker',async t=>{
  const page=await readFile(new URL('../revive/index.html',import.meta.url),'utf8');
  assert.match(page,/href="\/"/);assert.doesNotMatch(page,/open=revive/i);
  const entry=createTitle('?open=revive');
  entry.ready();await new Promise(resolve=>setImmediate(resolve));
  assert.equal(entry.fetches,0);assert.equal(entry.playing,false);
  entry.click('immersion-prompt');
  await t.waitFor(()=>assert.ok(entry.playing));
  assert.deepEqual(entry.intents,[]);
  assert.deepEqual(entry.menus,[{game:entry.game,inert:false}]);
});
