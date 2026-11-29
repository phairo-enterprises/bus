'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const publicOrigin = 'https://backupstrats.com';
const worldVerb = /^\/(?:api\/)?world\/(join|sync|leave)\/?$/;

async function enterWorld(page, origin) {
  await page.getByRole('button', { name: /initiate immersion/i }).click();
  await page.waitForFunction(() => document.fullscreenElement === document.documentElement);
  await page.locator('#open-game').click();
  const container = page.locator('iframe#game-frame');
  await container.waitFor();
  const element = await container.elementHandle();
  let frame;
  try { frame = await element.contentFrame(); }
  finally { await element.dispose(); }
  assert.ok(frame, 'The MAX logo must open the game in its frame');
  await frame.waitForURL(url => url.origin === origin && url.pathname === '/plate/');
  await frame.getByRole('button', { name:'Menu', exact:true }).click();
  await frame.getByRole('button', { name:'Four-Gate Proof Course', exact:true }).click();
  await frame.getByRole('link', { name:'Enter World server', exact:true }).click();
  await frame.waitForURL(url => url.origin === origin && /^\/world\/(?:classic\.html)?$/.test(url.pathname));
  await frame.locator('#entryForm').waitFor();
  return frame;
}

async function verifyGuest(browser, origin = publicOrigin) {
  const context = await browser.newContext({ viewport:{width:1280, height:800}, serviceWorkers:'block' });
  context.setDefaultTimeout(15000);
  const requests = [], foreign = [], joinResponses = [];
  context.on('request', request => {
    const url = new URL(request.url());
    const match = worldVerb.exec(url.pathname);
    if (url.origin !== origin && (request.isNavigationRequest() || match)) foreign.push(url.origin);
    if (match && request.method() === 'POST') requests.push(match[1]);
  });
  context.on('response', response => {
    const url = new URL(response.url());
    if (url.origin === origin && worldVerb.exec(url.pathname)?.[1] === 'join' && response.request().method() === 'POST') {
      joinResponses.push(response);
    }
  });
  const name = 'GuestCheck' + Date.now().toString(36);
  try {
    const page = await context.newPage();
    const home = await page.goto(origin + '/', { waitUntil:'domcontentloaded' });
    assert.ok(home?.ok() && page.url() === origin + '/', 'The public homepage must load at its published URL');
    const world = await enterWorld(page, origin);
    const field = world.getByRole('textbox', { name:'Player name' });
    await field.fill(name);
    assert.deepEqual(foreign, [], 'The title and game frame must stay on the public origin');
    await world.getByRole('button', { name:'Play', exact:true }).click();
    await world.waitForFunction(displayName => {
      const readout = document.querySelector('#readout')?.innerText || '';
      return document.querySelector('#hero')?.hidden && readout.includes(displayName) && /graylisted guest|\blive\b/i.test(readout);
    }, name);
    const status = await world.locator('#readout').innerText();
    if (!/graylisted guest/i.test(status)) {
      const response = joinResponses.find(r => r.ok());
      assert.ok(response, 'Live play requires a successful World join');
      const joined = await response.json();
      assert.ok(joined.displayName === name && joined.id && joined.token && joined.frame?.actor, 'Expected an authenticated live seat');
      await world.getByRole('button', { name:'Settings', exact:true }).click();
      const left = page.waitForResponse(r => new URL(r.url()).origin === origin && worldVerb.exec(new URL(r.url()).pathname)?.[1] === 'leave' && r.request().method() === 'POST');
      await world.locator('#leaveServer').click();
      assert.ok((await left).ok(), 'The live seat must be released');
      await world.locator('#entryForm').waitFor();
      assert.equal(requests.filter(verb => verb === 'join').length, 1);
      assert.deepEqual(foreign, []);
      return 'INAPPLICABLE: World admitted a live player. The seat was released; graylisted movement was not exercised.';
    }
    assert.ok(joinResponses.every(r => !r.ok()), 'A successful live admission cannot count as a graylisted guest');
    assert.equal(await world.evaluate(() => Boolean(onlineSession)), false, 'A local guest has no live seat');
    assert.deepEqual(requests, ['join'], 'The guest must come from one normal same-origin join attempt');
    await world.locator('#view').click();
    const start = await world.evaluate(() => ({ z:session.actor.z, coordinates:document.querySelector('#coord').innerText }));
    await page.keyboard.down('w');
    try {
      await world.waitForFunction(before => session.actor.z > before.z && document.querySelector('#coord').innerText !== before.coordinates, start);
    } finally { await page.keyboard.up('w'); }
    await world.getByRole('button', { name:'Settings', exact:true }).click();
    await world.getByRole('heading', { name:'Settings', exact:true }).waitFor();
    await world.locator('#playGear').waitFor();
    assert.ok((await world.locator('#onlineDetails').innerText()).includes(name));
    const replaced = world.waitForNavigation({ waitUntil:'domcontentloaded' });
    await world.evaluate(() => { setTimeout(() => location.reload(), 0); });
    await replaced;
    await world.locator('#entryForm').waitFor();
    assert.equal(await field.inputValue(), name, 'The name form remembers the guest after game reload');
    assert.ok(await world.evaluate(n => document.cookie.split('; ').includes('wf-guest-name=' + encodeURIComponent(n)), name),
      'The saved name must be present in its guest cookie');
    assert.deepEqual(requests, ['join'], 'Guest movement, Settings and reload must send no further join, sync or leave');
    assert.deepEqual(foreign, [], 'Navigation and World transport must stay on the public origin');
    assert.equal(page.url(), origin + '/');
    return 'PASS: public title, fullscreen, MAX logo, proof-course entrance, named graylisted guest, W movement, Settings and cookie reload. One join, zero sync or leave.';
  } finally { await context.close(); }
}

module.exports = { verifyGuest };

if (require.main === module) {
  (async () => {
    const browser = await chromium.launch({ channel:'chrome', headless:true });
    try {
      const outcome = await verifyGuest(browser);
      console.log(outcome);
      if (outcome.startsWith('INAPPLICABLE')) console.log('::notice::' + outcome);
    } finally { await browser.close(); }
  })().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
