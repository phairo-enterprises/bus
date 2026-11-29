'use strict';

const { chromium, firefox, request } = require('playwright-core');
const { setTimeout: delay } = require('node:timers/promises');

const origin = 'https://backupstrats.com';
const name = 'ReleaseCheck';
const timeout = 12000;
const verbs = /^\/(?:api\/)?world\/(join|sync|leave)\/?$/;
const bands = new Set(['front', 'middle', 'back']);
const seatId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const nameLabel = /player name|user\s?name|display name|enter (?:a |your )?name|^name$/i;

function observeFirstParty(context) {
  // Only the public seat ID and input evidence belong in memory. Never log
  // request headers, response bodies, player lists, session or profile tokens.
  const seen = { id: null, peerId: null, frames: [], pack: null, left: false, offsite: false, statuses: {} };
  context.on('response', async response => {
    const url = new URL(response.url());
    const action = verbs.exec(url.pathname)?.[1];
    const req = response.request();
    if (!action || url.origin !== origin || req.method() !== 'POST') return;
    seen.statuses[action] = response.status();
    if (!response.ok() || response.fromServiceWorker()) return;
    if (action === 'leave') {
      // Chrome can withhold the unconsumed body of the game's keepalive
      // request. Its first-party JSON success status and the re-opened entry
      // form establish the normal leave path without waiting on that body.
      seen.left = response.status() === 200 && /^application\/json\b/i.test(response.headers()['content-type'] || '');
      return;
    }
    try {
      const data = await response.json();
      if (action === 'join') {
        if (data.displayName === name && seatId.test(data.id) && data.token && data.frame?.actor) seen.id = data.id;
        return;
      }
      const cmd = req.postDataJSON();
      const { actor, tick, app, packRace: pack } = data.frame;
      if (data.accepted !== cmd.seq || ![cmd.seq, tick, actor.x, actor.z].every(Number.isSafeInteger)) return;
      seen.frames.push({ seq: cmd.seq, dx: cmd.x, dz: cmd.z, tick, x: actor.x, z: actor.z });
      if (seen.frames.length > 128) seen.frames.shift();
      if (!seen.peerId || app?.room !== 'rat' || !bands.has(pack?.band) ||
          !Number.isSafeInteger(pack.tick) || !Array.isArray(pack.racers) || !Array.isArray(pack.strawmen)) return;
      if (seen.pack && seen.pack.tick > pack.tick) return;
      const matches = entries => entries.filter(p => p.id === seen.peerId);
      const racers = matches(pack.racers);
      const strawmen = matches(pack.strawmen);
      const other = racers[0] || strawmen[0];
      const identified = racers.length + strawmen.length === 1 && other?.name === name &&
        bands.has(other.band) && Number.isSafeInteger(other.rank) && other.rank > 0 && pack.population >= 2;
      seen.pack = { tick: pack.tick, band: pack.band, rank: pack.rank,
        peerBand: identified ? other.band : null, peerRank: identified ? other.rank : null,
        racer: identified && racers.length === 1,
        strawman: identified && strawmen.length === 1 && Number.isSafeInteger(other.sampledTick) && other.count >= 1 };
    } catch {
      // Canceled requests, non-JSON fallbacks and incompatible responses supply no evidence.
    }
  });
  return seen;
}

async function evidence(seen, check) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline && !seen.offsite) {
    const value = await check();
    if (value) return value;
    await delay(50);
  }
  throw Error('Missing public evidence');
}

const activate = (session, control) => session.touch ? control.tap() : control.click();
const roleControl = (page, label) => page.getByRole('button', { name: label }).or(page.getByRole('link', { name: label }));
const textField = page => page.getByRole('textbox', { name: nameLabel })
  .or(page.getByPlaceholder(nameLabel)).or(page.locator('#playerName')).filter({ visible: true });

async function enterImmersion(session) {
  const { page } = session;
  session.stage = 'finding Initiate Immersion on the homepage';
  const prompt = page.locator('#immersion-prompt').and(page.getByRole('button', { name: /initiate immersion/i }));
  await activate(session, prompt);
  session.stage = 'confirming browser fullscreen';
  await page.waitForFunction(() => (document.fullscreenElement || document.webkitFullscreenElement) === document.documentElement);
  session.fullscreen = true;

  session.stage = 'opening the game from the immersive homepage';
  const iframe = page.locator('iframe#game-frame');
  const logo = page.locator('#open-game');
  if (!await iframe.isVisible()) {
    await logo.filter({ visible: true }).or(iframe.filter({ visible: true })).first().waitFor();
    if (!await iframe.isVisible()) await activate(session, logo);
  }
  await iframe.waitFor();
  session.stage = 'loading the same-origin game frame';
  const handle = await iframe.elementHandle();
  try {
    const frame = await handle.contentFrame();
    if (!frame) throw Error('Missing game frame');
    await frame.waitForURL(url => url.origin === origin, { waitUntil: 'domcontentloaded', timeout });
    session.game = frame;
  } finally { await handle.dispose(); }
}

async function clickEntrance(session) {
  const page = session.game;
  const worldCabinet = /world['\u2019]?s fastest.*cabinet/i;
  const devices = page.getByRole('group', { name: /^devices$/i });
  const selectable = page.getByRole('checkbox', { name: worldCabinet })
    .or(page.getByRole('button', { name: worldCabinet }).and(page.locator('[aria-pressed]')))
    .filter({ visible: true });
  if (await devices.count()) {
    session.stage = "finding the selectable World's Fastest cabinet";
    await selectable.waitFor();
  }
  if (await selectable.count() === 1) {
    session.stage = "selecting World's Fastest cabinet in the game frame";
    const selected = () => selectable.evaluate(el => el.checked === true ||
      el.getAttribute('aria-checked') === 'true' || el.getAttribute('aria-pressed') === 'true');
    if (!await selected()) await activate(session, selectable);
    await evidence(session.seen, selected);
    // The cabinet rail only chooses a device. Start is the separate launch action.
    session.stage = 'activating Start on the selected cabinet';
    const launch = roleControl(page, /^(?:start|play)(?:\s+(?:enter|now|game))?$/i).filter({ visible: true });
    await activate(session, launch);
    return true;
  }
  const choices = [
    roleControl(page, /world['\u2019]?s fastest/i),
    roleControl(page, /^(?:play|start)(?:\s+(?:enter|now|game|world['\u2019]?s fastest))?$/i),
    roleControl(page, /^(?:play|start)\b/i),
    page.locator('[data-cabinet="worlds-fastest"][tabindex], [data-game="worlds-fastest"][tabindex], canvas[role="button"][aria-label*="Fastest" i]')
  ];
  for (const group of choices) {
    const visible = group.filter({ visible: true });
    if (await visible.count() !== 1) continue;
    // Clicking the submit button of an already-visible name form cannot
    // establish the requested Play -> prompt ordering, even if it receives focus.
    const nameAlreadyInForm = await visible.evaluate(el => {
      const form = el.form;
      if (!form || el.type !== 'submit') return false;
      return [...form.elements].some(input => input.matches('input:not([type]),input[type=text],input[type=search]') &&
        input.getClientRects().length > 0);
    });
    await activate(session, visible);
    return !nameAlreadyInForm;
  }
  throw Error('Missing unambiguous game entrance');
}

async function submitName(session) {
  const page = session.game;
  const field = textField(page);
  await field.waitFor();
  await field.fill(name);
  const form = page.locator('form').filter({ has: field });
  const submit = form.locator('button[type=submit], button:not([type]), input[type=submit]').filter({ visible: true });
  if (await submit.count() === 1) return activate(session, submit);
  const button = roleControl(page, /^(?:play|enter|join|start|continue)(?:\s+(?:game|world|now|race))?$/i).filter({ visible: true });
  if (await button.count() === 1) return activate(session, button);
  throw Error('Missing unambiguous name submission');
}

async function holdRight(session) {
  const { page, context, touch } = session;
  if (!touch) {
    await page.keyboard.down('d');
    return () => page.keyboard.up('d');
  }
  const button = session.game.locator('[data-key="KeyD"]').filter({ visible: true });
  await button.waitFor();
  const rect = await button.boundingBox();
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [
      { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    ] });
  } catch (error) {
    await cdp.detach();
    throw error;
  }
  return async () => {
    try { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    finally { await cdp.detach(); }
  };
}

async function prepare(browser, session) {
  session.stage = 'creating isolated browser context';
  const context = session.context = await browser.newContext({
    viewport: session.touch ? { width: 900, height: 412 } : { width: 1280, height: 800 },
    hasTouch: session.touch, isMobile: session.touch, serviceWorkers: 'block'
  });
  context.setDefaultTimeout(timeout);
  const seen = session.seen = observeFirstParty(context);
  // Abort external documents and gameplay transport; never fulfill, rewrite
  // or redirect a request. Every qualifying response must come from the apex.
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url());
    if (url.origin !== origin && (req.resourceType() === 'document' || verbs.test(url.pathname))) {
      seen.offsite = true;
      return route.abort();
    }
    return route.continue();
  });
  const page = session.page = await context.newPage();
  session.stage = 'opening homepage';
  const home = await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
  if (!home?.ok() || new URL(page.url()).origin !== origin) throw Error('Homepage unavailable');
  await enterImmersion(session);
  session.stage = 'finding the cabinet or Play control in the game frame';
  const game = session.game;
  const initialUrl = game.url();
  const initialNames = textField(game);
  const initialName = await initialNames.count() === 1 ? await initialNames.elementHandle() : null;
  const initialNameUsable = initialName && await initialName.evaluate(field => {
    const box = field.getBoundingClientRect();
    return !field.disabled && field === document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
  });
  session.correctOrder = await clickEntrance(session);
  session.stage = 'waiting for the player name after cabinet launch';
  await textField(game).waitFor();
  session.stage = 'submitting name';
  if (initialNameUsable && initialUrl === game.url()) {
    // A decorative click that leaves the original, already-usable prompt in
    // place does not establish Play -> name, even if gameplay later works.
    const reused = await textField(game).evaluate((field, original) => field === original, initialName).catch(() => false);
    if (reused) session.correctOrder = false;
  }
  await initialName?.dispose().catch(() => {});
  await submitName(session);
  session.stage = 'joining World';
  await evidence(seen, () => seen.id);
  session.stage = 'receiving idle server frame';
  const idle = await evidence(seen, () => seen.frames.find(f => !f.dx && !f.dz));
  session.stage = 'checking server-confirmed movement';
  const release = await holdRight(session);
  try {
    await evidence(seen, () => seen.frames.some(f => f.seq > idle.seq && f.tick > idle.tick && f.dx > 0 && f.x > idle.x));
  } finally { await release(); }
  session.moved = true;
  session.stage = 'opening Settings';
  await activate(session, game.getByRole('button', { name: /^settings$/i }));
  await game.locator('#playGear').filter({ visible: true }).waitFor();
  await game.locator('#playGravity').filter({ visible: true }).waitFor();
  session.settings = true;
  session.stage = 'checking Play precedes name';
  if (!session.correctOrder || seen.offsite) throw Error('Unexpected entrance');
}

async function enterRatRace(session) {
  session.stage = 'entering Rat Race';
  const page = session.game;
  await activate(session, page.getByRole('button', { name: /^world$/i }));
  await activate(session, page.getByRole('button', { name: /^(?:open |enter )?rat race$/i }));
  await evidence(session.seen, () => session.seen.pack);
}

async function leave(session) {
  if (!session.seen?.id || !session.page || session.page.isClosed()) return;
  session.stage = 'leaving session';
  const page = session.game;
  const leave = page.locator('#leaveServer');
  if (!await leave.isVisible()) await activate(session, page.getByRole('button', { name: /^settings$/i }));
  await activate(session, leave);
  await evidence(session.seen, () => session.seen.left);
  await textField(page).waitFor();
}

async function attempt(session, operation) {
  try { await operation(session); }
  catch { session.failures.push(session.stage); }
}

async function verifyPeer(session, other) {
  session.stage = 'checking reciprocal Rat Race peer';
  const role = await evidence(session.seen, () => {
    const view = session.seen.pack, peerView = other.seen.pack;
    if (!view || !peerView || view.peerBand !== peerView.band) return false;
    if (view.band === peerView.band) return view.racer && !view.strawman && 'racer';
    return view.strawman && !view.racer && 'strawman';
  });
  session.stage = 'checking visible peer and player standings';
  const summary = session.game.locator('#packRoster');
  if (session.touch) await summary.tap();
  else await summary.press('Enter');
  const rows = session.game.locator('#packOrder li');
  await evidence(session.seen, async () => {
    const view = session.seen.pack;
    if (role === 'strawman' ? !view?.strawman : !view?.racer) return false;
    const peerRole = role === 'strawman' ? view.peerBand + ' strawman' : 'packmate';
    const rowMatches = (rank, text) => rows.filter({
      hasText: new RegExp('^#' + rank + '\\s+' + name + '\\s+\\S+\\s+' + text + '$', 'i'),
      visible: true
    }).count();
    const [self, peer] = await Promise.all([rowMatches(view.rank, 'player'), rowMatches(view.peerRank, peerRole)]);
    return view.rank !== view.peerRank && self === 1 && peer === 1;
  });
  session.peer = role;
}

async function diagnoseRoute() {
  // A read-only independent GET distinguishes a missing route from a broken
  // title flow. This result is never consulted for acceptance.
  const api = await request.newContext();
  try {
    const response = await api.get(origin + '/world', { maxRedirects: 0, timeout });
    console.log('Diagnostic GET /world HTTP ' + response.status());
  } finally { await api.dispose(); }
}

async function run(browser, mode) {
  const paired = mode === 'peers';
  const sessions = (paired ? [false, true] : [false]).map(touch => ({
    touch, label: touch ? 'Landscape touch emulation' : paired ? 'Desktop' : mode, failures: []
  }));
  const [desktop, mobile] = sessions;
  try {
    await Promise.all(sessions.map(s => attempt(s, () => prepare(browser, s))));
    if (paired && sessions.every(s => !s.failures.length)) {
      if (desktop.seen.id === mobile.seen.id) {
        for (const s of sessions) s.failures.push('checking distinct same-name seats');
      } else {
        desktop.seen.peerId = mobile.seen.id;
        mobile.seen.peerId = desktop.seen.id;
        await Promise.all(sessions.map(s => attempt(s, enterRatRace)));
        if (sessions.every(s => !s.failures.length)) {
          await Promise.all([attempt(desktop, s => verifyPeer(s, mobile)), attempt(mobile, s => verifyPeer(s, desktop))]);
        }
      }
    }
  } finally {
    await Promise.all(sessions.map(async s => {
      if (paired) await attempt(s, leave);
      else await leave(s).catch(() => {});
      // Closing the page also invokes its normal pagehide seat cleanup after a failed step.
      await s.page?.close({ runBeforeUnload: true }).catch(() => {});
      await s.context?.close().catch(() => {});
    }));
  }
  for (const s of sessions) {
    const status = Object.entries(s.seen?.statuses || {}).map(([key, n]) => key + '=' + n).join(',');
    const pass = !s.failures.length && Boolean(s.fullscreen && s.game && s.seen?.id && s.moved && s.settings) &&
      (!paired || Boolean(s.peer && s.seen.left)) && !s.seen.offsite;
    console.log(s.label + ' ' + (pass ? 'PASS' : 'FAIL') +
      ' fullscreen=' + Boolean(s.fullscreen) + ' game_frame=' + Boolean(s.game) +
      ' order=' + Boolean(s.correctOrder) + ' join=' + Boolean(s.seen?.id) + ' movement=' + Boolean(s.moved) +
      ' settings=' + Boolean(s.settings) + (paired ? ' peer=' + (s.peer || 'unverified') : '') + ' leave=' + Boolean(s.seen?.left) +
      ' outside_origin=' + Boolean(s.seen?.offsite) + ' HTTP=' + (status || 'none') +
      (s.failures.length ? ' stage=' + s.failures.join(', ') : ''));
    if (!pass) process.exitCode = 1;
  }
  if (sessions.every(s => s.peer === 'racer')) console.log('Cross-band strawmen unexercised: the two seats shared a band.');
  if (sessions.some(s => !s.seen?.id)) await diagnoseRoute().catch(() => console.log('Diagnostic GET /world unavailable'));
}

(async () => {
  const mode = process.argv[2] || 'peers';
  if (!['Chrome', 'Firefox', 'peers'].includes(mode)) throw Error('Unknown acceptance mode');
  const browser = mode === 'Firefox'
    ? await firefox.launch({ headless: true })
    : await chromium.launch({ channel: 'chrome', headless: true });
  try { await run(browser, mode); }
  finally { await browser.close(); }
})().catch(() => {
  console.error('The acceptance browser could not complete its run.');
  process.exitCode = 1;
});
