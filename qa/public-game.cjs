'use strict';

const { chromium } = require('playwright-core');
const { setTimeout: delay } = require('node:timers/promises');

const origin = 'https://backupstrats.com';
const name = 'ReleaseCheck';
const timeout = 12000;
const isWorldRoute = pathname => /^\/world\/(join|sync|leave)\/?$/.test(pathname);

// Keep diagnostics safe to publish. A join response also contains private credentials.
function observeFirstParty(context, page) {
  const seen = { joined: false, left: false, frames: [], statuses: {}, offsite: false };
  context.on('response', async response => {
    const url = new URL(response.url());
    if (url.origin !== origin || !isWorldRoute(url.pathname)) return;
    const req = response.request();
    if (req.method() !== 'POST') return;
    const action = url.pathname.split('/').filter(Boolean).at(-1);
    seen.statuses[action] = response.status();
    if (!response.ok() || response.fromServiceWorker()) return;
    try {
      const data = await response.json();
      if (action === 'join') {
        seen.joined = data.displayName === name && Boolean(data.id && data.token && data.frame?.actor);
      } else if (action === 'leave') {
        seen.left = data.ok === true;
      } else {
        const cmd = req.postDataJSON();
        const { actor, tick } = data.frame;
        if (data.accepted !== cmd.seq || !Number.isSafeInteger(tick) ||
            !Number.isSafeInteger(actor.x) || !Number.isSafeInteger(actor.z)) return;
        seen.frames.push({ seq: cmd.seq, dx: cmd.x, dz: cmd.z, tick, x: actor.x, z: actor.z });
      }
    } catch {
      // Non-JSON, canceled requests, and HTML fallbacks provide no gameplay evidence.
    }
  });
  page.on('framenavigated', frame => {
    if (frame === page.mainFrame() && frame.url() !== 'about:blank' &&
        new URL(frame.url()).origin !== origin) seen.offsite = true;
  });
  return seen;
}

async function waitForEvidence(seen, check) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline && !seen.offsite) {
    const value = check();
    if (value) return value;
    await delay(50);
  }
  throw Error('Missing first-party gameplay evidence');
}

async function clickEntrance(page, touch) {
  const cabinet = /world[’']?s fastest/i;
  const play = /^play(?:\b.*)?$/i;
  const choices = [
    page.getByRole('button', { name: cabinet }).or(page.getByRole('link', { name: cabinet })),
    page.getByRole('button', { name: play }).or(page.getByRole('link', { name: play })),
    page.locator('canvas[aria-label*="Fastest" i]')
  ];
  for (const group of choices) {
    const visible = group.filter({ visible: true });
    if (await visible.count() === 1) {
      if (touch) await visible.tap();
      else await visible.click();
      return;
    }
  }
  throw Error('Missing unambiguous game entrance');
}

async function holdRight(context, page, touch) {
  if (!touch) {
    await page.keyboard.down('d');
    return () => page.keyboard.up('d');
  }
  const button = page.locator('[data-key="KeyD"]').filter({ visible: true });
  await button.waitFor();
  const rect = await button.boundingBox();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }]
  });
  return async () => {
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally {
      await cdp.detach();
    }
  };
}

async function run(browser, touch) {
  const label = touch ? 'Landscape touch emulation' : 'Desktop';
  const context = await browser.newContext({
    viewport: touch ? { width: 900, height: 412 } : { width: 1280, height: 800 },
    hasTouch: touch, isMobile: touch, serviceWorkers: 'block'
  });
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  const seen = observeFirstParty(context, page);
  let stage = 'opening the public homepage';
  try {
    // No response is substituted. A personal machine or private game host must
    // never satisfy this check, even if someone runs the probe on the Alienware.
    await context.route('**/*', async route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== origin && (req.resourceType() === 'document' || isWorldRoute(url.pathname))) {
        seen.offsite = true;
        return route.abort();
      }
      return route.continue();
    });
    const home = await page.goto(origin + '/', { waitUntil: 'domcontentloaded' });
    if (!home?.ok() || new URL(page.url()).origin !== origin) throw Error('Homepage unavailable');
    stage = 'opening the game from the homepage';
    const field = page.getByRole('textbox', { name: /player name|username|display name/i });
    const initialField = await field.isVisible();
    const initialUrl = page.url();
    await clickEntrance(page, touch);
    stage = 'entering the player name';
    await field.waitFor();
    // Visiting a title with a mandatory name already shown can still diagnose
    // routing. Report its entry order separately once the downstream path works.
    const clickedEmptyForm = initialField && page.url() === initialUrl &&
      await field.evaluate(el => el.validity?.valueMissing && el === document.activeElement);
    await field.fill(name);
    await field.press('Enter');
    stage = 'joining the authoritative World';
    await waitForEvidence(seen, () => seen.joined);
    stage = 'receiving an idle server frame';
    const idle = await waitForEvidence(seen, () => seen.frames.find(f => !f.dx && !f.dz));
    stage = 'moving the actor using ' + (touch ? 'the touch control' : 'the keyboard');
    const release = await holdRight(context, page, touch);
    try {
      await waitForEvidence(seen, () => seen.frames.some(f =>
        f.seq > idle.seq && f.tick > idle.tick && f.dx > 0 && f.x > idle.x));
    } finally {
      await release();
    }
    stage = 'opening Settings';
    const settings = page.getByRole('button', { name: /^settings$/i });
    if (touch) await settings.tap();
    else await settings.click();
    await page.locator('#playGear').filter({ visible: true }).waitFor();
    await page.locator('#playGravity').filter({ visible: true }).waitFor();
    stage = 'leaving the session';
    const leave = page.locator('#leaveServer');
    if (touch) await leave.tap();
    else await leave.click();
    await waitForEvidence(seen, () => seen.left);
    stage = 'checking Play precedes name entry';
    if (clickedEmptyForm || seen.offsite) throw Error('Unexpected entrance flow');
    console.log(label + ' passed: public Play, username, server-confirmed movement, Settings, leave.');
    return true;
  } catch {
    const status = Object.entries(seen.statuses).map(([key, n]) => key + '=' + n).join(', ');
    console.error(label + ' failed while ' + stage + '.' +
      (seen.offsite ? ' The game attempted to leave the public origin.' : '') +
      (status ? ' HTTP ' + status + '.' : ' No first-party World response was observed.'));
    return false;
  } finally {
    // The ordinary pagehide handler releases a seat if a later assertion fails.
    await page.close({ runBeforeUnload: true }).catch(() => {});
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const desktop = await run(browser, false);
    const touch = await run(browser, true);
    if (!desktop || !touch) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(() => {
  console.error('The acceptance browser could not complete its run.');
  process.exitCode = 1;
});
