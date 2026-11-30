'use strict';

const assert = require('node:assert/strict');
const { chromium, firefox } = require('playwright-core');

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
  const devices = frame.getByRole('group', { name:'Devices', exact:true });
  const cabinet = devices.getByRole('button', { name:/World['’]s Fastest.*cabinet/i });
  await cabinet.click();
  assert.equal(await cabinet.getAttribute('aria-pressed'), 'true', 'The World cabinet must be selected');
  await frame.getByRole('button', { name:/^start(?:\s+enter)?$/i }).click();
  await frame.waitForURL(url => url.origin === origin && /^\/world\/(?:classic\.html)?$/.test(url.pathname));
  await frame.locator('#entryForm').waitFor();
  console.log('Reached the player-name form from the selected World cabinet.');
  return frame;
}

async function verifyRecentMovementDemo(page, world, name) {
  const toggle = world.locator('#demoToggle');
  const parked = await world.evaluate(() => ({x:session.actor.x, z:session.actor.z}));
  assert.equal(await toggle.getAttribute('aria-pressed'), 'false');
  assert.match(await toggle.innerText(), /demo mode/i);
  await toggle.click();
  await world.waitForFunction(() =>
    document.querySelector('#demoToggle')?.getAttribute('aria-pressed') === 'true' &&
    document.querySelector('#readout')?.innerText.includes('Recent movement'));
  assert.match(await toggle.innerText(), /take control/i);

  const first = await world.evaluate(() => {
    const {x, z} = currentDemoView().pose;
    return {x, z};
  });
  assert.ok(Number.isFinite(first.x) && Number.isFinite(first.z), 'The demo must present a finite playback pose');
  await world.waitForFunction(({first, parked}) => {
    if (session.actor.x !== parked.x || session.actor.z !== parked.z) throw Error('Playback moved the guest body');
    const pose = currentDemoView()?.pose;
    return Number.isFinite(pose?.x) && Number.isFinite(pose?.z) && (pose.x !== first.x || pose.z !== first.z);
  }, {first, parked});

  await toggle.click();
  await world.waitForFunction(displayName => {
    const status = document.querySelector('#readout')?.innerText || '';
    return document.querySelector('#demoToggle')?.getAttribute('aria-pressed') === 'false' &&
      status.includes(displayName) && /graylisted guest/i.test(status);
  }, name);
  assert.deepEqual(await world.evaluate(() => ({x:session.actor.x, z:session.actor.z})), parked,
    'Take control must resume the guest body at the position where it was parked');

  await world.locator('#view').focus();
  await page.keyboard.down('w');
  try {
    await world.waitForFunction(before => session.actor.z > before.z, parked);
  } finally { await page.keyboard.up('w'); }
  console.log('Recent movement played through different poses. The guest body stayed parked and moved again after Take control.');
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
    assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true,
      'Submitting a name must preserve the original fullscreen host');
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
    const start = await world.evaluate(() => ({ z:session.actor.z, steps:session.actor.steps, coordinates:document.querySelector('#coord').innerText }));
    await page.keyboard.down('w');
    try {
      await world.waitForFunction(before => session.actor.z > before.z && session.actor.steps >= before.steps + 18 &&
        document.querySelector('#coord').innerText !== before.coordinates, start);
    } finally { await page.keyboard.up('w'); }
    await verifyRecentMovementDemo(page, world, name);
    await world.getByRole('button', { name:'Settings', exact:true }).click();
    await world.getByRole('heading', { name:'Settings', exact:true }).waitFor();
    await world.locator('#playGear').waitFor();
    assert.ok((await world.locator('#onlineDetails').innerText()).includes(name));
    console.log('Named guest moved with W and opened Settings.');
    const replaced = world.waitForNavigation({ waitUntil:'domcontentloaded' });
    await world.evaluate(() => { setTimeout(() => location.reload(), 0); });
    await replaced;
    await world.locator('#entryForm').waitFor();
    assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true,
      'The original title must still own fullscreen after reloading the game frame');
    assert.equal(await field.inputValue(), name, 'The name form remembers the guest after game reload');
    assert.ok(await world.evaluate(n => document.cookie.split('; ').includes('wf-guest-name=' + encodeURIComponent(n)), name),
      'The saved name must be present in its guest cookie');
    assert.deepEqual(requests, ['join'], 'Guest movement, demo playback, Settings and reload must send no further join, sync or leave');
    assert.deepEqual(foreign, [], 'Navigation and World transport must stay on the public origin');
    assert.equal(page.url(), origin + '/');
    return 'PASS: public title, fullscreen, MAX logo, selected World cabinet, named graylisted guest, recent movement demo, Take control, Settings and cookie reload. One join, zero sync or leave.';
  } finally { await context.close(); }
}

module.exports = { verifyGuest };

if (require.main === module) {
  (async () => {
    const mode = process.argv[2] || 'Chrome';
    assert.ok(['Chrome', 'Firefox'].includes(mode));
    const browser = mode === 'Firefox' ? await firefox.launch({ headless:true }) : await chromium.launch({ channel:'chrome', headless:true });
    try {
      const outcome = await verifyGuest(browser);
      console.log(outcome);
      if (outcome.startsWith('INAPPLICABLE')) console.log('::notice::' + outcome);
    } finally { await browser.close(); }
  })().catch(error => {
    console.error(error.stack);
    process.exitCode = 1;
  });
}
