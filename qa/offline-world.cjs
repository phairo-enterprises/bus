const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

async function verify(browser, url, touch) {
  const context = await browser.newContext({
    viewport: touch ? { width: 844, height: 390 } : { width: 1240, height: 800 },
    hasTouch: touch,
    isMobile: touch,
    offline: true,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const external = [], failures = [], errors = [];
    page.on('request', request => {
      if (/^https?:/.test(request.url())) external.push(new URL(request.url()).pathname);
    });
    page.on('requestfailed', request => failures.push(request.failure()?.errorText));
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(url);

    const keys = page.locator('#openTouchKeys');
    if (touch) {
      await keys.tap();
      await page.getByRole('button', { name:'Full keyboard', exact:true }).tap();
      await page.locator('.max-qwerty').waitFor();
      await page.locator('.max-qwerty [data-dismiss]').tap();
    }
    await page.locator('#playerName').fill(touch ? 'Touch Guest' : 'Disk Guest');
    await page.locator('#playOnline').click();
    await page.waitForFunction(() => app.started && guestSession?.label === 'Local guest');
    assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true);
    const start = await page.evaluate(() => [session.actor.x, session.actor.z]);
    if (touch) {
      const forward = page.getByRole('button', { name:'Move forward', exact:true });
      await forward.waitFor();
      const box = await forward.boundingBox();
      const input = await context.newCDPSession(page);
      await input.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}] });
      try {
        await waitForMovement(page, start);
      } finally {
        await input.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
      }
      await keys.tap();
      await page.getByRole('button', { name:'Trackpad mouse', exact:true }).tap();
      const cursor = page.locator('#max-mouse .mouse-point');
      const pointerStart = await cursor.boundingBox();
      const pad = await page.locator('#max-mouse .mouse-pad').boundingBox();
      const x = pad.x + pad.width / 3, y = pad.y + pad.height / 2;
      await input.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
      await input.send('Input.dispatchTouchEvent', {type:'touchMove',touchPoints:[{x:x+20,y}]});
      await input.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
      assert.ok((await cursor.boundingBox()).x > pointerStart.x, 'Dragging the trackpad moves its pointer');
      await page.getByRole('button', { name:'Hide trackpad mouse' }).tap();
    } else {
      await page.keyboard.down('w');
      try {
        await waitForMovement(page, start);
      } finally {
        await page.keyboard.up('w');
      }
    }

    await page.locator('[data-panel="session"]').click();
    await page.locator('#cameraMode').waitFor();
    const result = await page.evaluate(() => ({
      position: [session.actor.x,session.actor.z],
      local: document.querySelector('.build').textContent,
      live: !!onlineSession,
      connected: navigator.onLine,
    }));
    assert.equal(result.local, 'LOCAL PLAY');
    assert.equal(result.live, false);
    assert.equal(result.connected, false);
    assert.deepEqual({external,failures,errors},{external:[],failures:[],errors:[]});
    console.log(JSON.stringify({ input:touch?'landscape touch':'keyboard', start, ...result }));
  } finally {
    await context.close();
  }
}

function waitForMovement(page, start) {
  return page.waitForFunction(([x,z]) => session.actor.x !== x || session.actor.z !== z, start);
}

(async () => {
  if (!process.argv[2]) throw new Error('Pass the HTML file produced by scripts/export-world.mjs');
  const url = pathToFileURL(resolve(process.argv[2])).href;
  const browser = await chromium.launch({ channel:'chrome' });
  try {
    await verify(browser, url, false);
    await verify(browser, url, true);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
