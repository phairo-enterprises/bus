const assert = require('node:assert/strict');
const {fork} = require('node:child_process');
const {mkdtemp} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright-core');

const root = path.resolve(process.argv[2]);
const host = 'http://127.0.0.1:3181';

async function within(promise, ms, message) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    })]);
  } finally { clearTimeout(timer); }
}

function start(data) {
  const child = fork(path.join(root,'local-world','server.mjs'), ['--no-browser'], {
    cwd:root, execPath:path.join(root,'local-world','runtime','node.exe'),
    env:{...process.env,MAX_WORLD_DATA:data}, stdio:['ignore','inherit','inherit','ipc']
  });
  const closed = new Promise((resolve,reject) => {
    child.once('error',reject);
    child.once('exit',(code,signal) => resolve({code,signal}));
  });
  const ready = new Promise(resolve => {
    child.on('message',message => { if (message?.ready) resolve(message); });
  });
  return {
    ready:within(Promise.race([ready,closed.then(({code,signal}) => {
      throw new Error('The game exited during launch: '+(signal ?? code));
    })]),120000,'The game did not finish launching SpacetimeDB.'),
    async stop() {
      if (child.connected) child.send('shutdown');
      try {
        const result = await within(closed,45000,'The game did not shut down gracefully.');
        assert.equal(result.code,0,'Game process exit code');
      } finally {
        if (child.exitCode===null && child.signalCode===null) child.kill();
      }
    }
  };
}

async function openGame(context) {
  const page = await context.newPage();
  const response = await page.goto(host+'/',{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  assert.match(await page.title(),/World.s Fastest|Backup Strats/i);
  await page.evaluate(async () => {
    const {createSpacetimeWorld} = await import('/plate/spacetime-world.js');
    window.connection = createSpacetimeWorld(window);
  });
  return page;
}

async function join(page,name,pose) {
  return await page.evaluate(async ({name,pose}) => {
    window.seat = await window.connection.join(name,pose);
    return {id:window.seat.id,displayName:window.seat.displayName,actor:window.seat.frame.actor,
      profileStatus:window.seat.profileStatus};
  },{name,pose});
}

async function move(page,pose) {
  return await page.evaluate(async pose => {
    const seat=window.seat, seq=(seat.accepted ?? 0)+1;
    const result=await window.connection.sync(seat.token,{seq,x:0,z:0,jump:false,action:'',pose},'','');
    if (result.accepted!==seq) throw new Error('Unacknowledged movement sequence');
    return result.frame;
  },pose);
}

function checkPose(actor,pose) {
  assert.deepEqual({x:actor?.x,y:actor?.y,z:actor?.z},pose);
}
const leave = page => page.evaluate(() => window.connection.leave(window.seat.token));

const command = (page,id) => page.locator('[data-command="'+id+'"]:visible').first().click();
async function app(page,id) {
  if (!await page.locator('[data-command="app.'+id+'"]:visible').count()) await command(page,'board.apps');
  await command(page,'app.'+id);
}

async function uiPlayer(browser,name) {
  const context=await browser.newContext({viewport:{width:1100,height:760}});
  const page=await context.newPage();
  await page.goto(host+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#immersion-prompt').click();
  await app(page,'online');
  await page.locator('dialog[open] input[name=name]').fill(name);
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.waitForFunction(name=>{
    const status=document.querySelector('#world-session')?.textContent;
    return status?.startsWith(name) && /\bOnline\b/.test(status);
  },name,{timeout:20000});
  return {page,context};
}

async function inspectPeers(page) {
  // The session menu snapshots the current roster when opened.
  const deadline=Date.now()+15000;
  for (;;) {
    await app(page,'online');
    const summary=await page.locator('.cb-description:visible').innerText();
    await page.keyboard.press('Escape');
    if (/\b1 nearby players?\b/.test(summary)) return;
    if (Date.now()>deadline) throw new Error('The session menu did not show the other player: '+summary);
    await new Promise(resolve=>setTimeout(resolve,250));
  }
}

async function openPlates(page) {
  await app(page,'world');
  await command(page,'community-plates');
  return page.getByLabel('Community plate',{exact:true});
}

async function closePlates(page) {
  await page.locator('dialog[open] #close-panel').click();
}

async function leaveUi(player) {
  await app(player.page,'online');
  await Promise.all([
    player.page.waitForResponse(res=>new URL(res.url()).pathname.endsWith('/call/world_leave') && res.ok()),
    command(player.page,'leave-online-session')
  ]);
  await player.context.close();
}

const cityName='West Observatory',cityUrl='https://backupstrats.com/world/';
async function editTogether(browser) {
  const [a,b]=await Promise.all([uiPlayer(browser,'Rowan'),uiPlayer(browser,'Jules')]);
  try {
    await Promise.all([inspectPeers(a.page),inspectPeers(b.page)]);
    const [chooserA,chooserB]=await Promise.all([openPlates(a.page),openPlates(b.page)]);
    await b.page.getByLabel('Place name').fill('Unsubmitted name');
    await a.page.getByLabel('Place name').fill(cityName);
    await a.page.getByLabel('Web address').fill(cityUrl);
    await a.page.getByRole('button',{name:'Create link plate',exact:true}).click();
    const newOption=chooserA.locator('option',{hasText:cityName});
    await newOption.waitFor({state:'attached'});
    const id=await newOption.getAttribute('value');
    assert.match(id,/^link-[1-9]\d*$/);
    await chooserA.locator('option:checked',{hasText:cityName}).waitFor({state:'attached'});
    await chooserB.selectOption(id,{timeout:15000});
    assert.equal(await b.page.getByLabel('Place name').inputValue(),'Unsubmitted name');
    await b.page.getByRole('button',{name:'Add shared support',exact:true}).click();
    await Promise.all([a,b].map(({page})=>page.locator('dialog[open]').getByText(/Shared support 2\b/).waitFor()));
    await Promise.all([closePlates(a.page),closePlates(b.page)]);
    await Promise.all([leaveUi(a),leaveUi(b)]);
    return id;
  } finally { await Promise.all([a.context.close(),b.context.close()]); }
}

async function run() {
  const data = await mkdtemp(path.join(tmpdir(),'backup-strats-verify-'));
  const browser = await chromium.launch({headless:true,args:['--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  let game;
  try {
    game=start(data);
    await game.ready;
    const [first,second]=await Promise.all([browser.newContext(),browser.newContext()]);
    const [a,b]=await Promise.all([openGame(first),openGame(second)]);
    const initial={x:1100,y:0,z:-2000}, below={x:1500,y:-3100,z:-1850}, neighbor={x:2400,y:0,z:-2075};
    const [alice,bob]=await Promise.all([join(a,'Vega',initial),join(b,'Mira',neighbor)]);
    assert.ok(alice.id && bob.id && alice.id!==bob.id,'Two distinct admitted seats');
    assert.equal(alice.profileStatus,'device');
    assert.equal(bob.profileStatus,'device');
    const credential = page => page.evaluate(async () => {
      const key=Object.keys(localStorage).find(k=>k.startsWith('max.spacetime.identity.v1:'));
      const token=key && localStorage.getItem(key);
      if (!token) return null;
      const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
      return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
    });
    const [one,two]=await Promise.all([credential(a),credential(b)]);
    assert.ok(one && two && one!==two,'Two independently issued browser identities');
    const ownFrame=await move(a,below);
    checkPose(ownFrame.actor,below);
    checkPose(ownFrame.peers.find(p=>p.id===bob.id),neighbor);
    const peerFrame=await move(b,neighbor);
    checkPose(peerFrame.peers.find(p=>p.id===alice.id),below);
    await Promise.all([leave(a),leave(b)]);
    await Promise.all([a.close(),b.close()]);
    const cityId=await editTogether(browser);
    await game.stop();
    game=null;
    game=start(data);
    await game.ready;
    const [nextA,nextB]=await Promise.all([openGame(first),openGame(second)]);
    const [resumedA,resumedB]=await Promise.all([join(nextA,'Vega',null),join(nextB,'Mira',null)]);
    assert.equal(resumedA.displayName,'Vega');
    assert.equal(resumedB.displayName,'Mira');
    checkPose(resumedA.actor,below);
    checkPose(resumedB.actor,neighbor);
    assert.equal(await credential(nextA),one);
    assert.equal(await credential(nextB),two);
    await Promise.all([leave(nextA),leave(nextB)]);
    const visitor=await uiPlayer(browser,'Casey');
    try {
      const chooser=await openPlates(visitor.page);
      await chooser.selectOption(cityId);
      assert.equal(await chooser.locator('option:checked').innerText(),cityName);
      const detail=visitor.page.locator('dialog[open]').getByText(/Shared support 2\b/);
      assert.ok((await detail.innerText()).includes(cityUrl));
      await closePlates(visitor.page);
      await leaveUi(visitor);
    } finally { await visitor.context.close(); }
    console.log('Verified signed peer poses, profile restoration, browser menu admission and peers, and shared plate creation and voting across restart.');
  } finally {
    await browser.close();
    if (game) await game.stop();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
