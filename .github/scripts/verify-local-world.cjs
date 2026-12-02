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

async function run() {
  const data = await mkdtemp(path.join(tmpdir(),'backup-strats-verify-'));
  const browser = await chromium.launch({headless:true});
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
    const credential = page => page.evaluate(() => {
      const key=Object.keys(localStorage).find(k=>k.startsWith('max.spacetime.identity.v1:'));
      return key && localStorage.getItem(key);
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
    console.log('Verified independent identities, signed peer poses and both persisted profiles after restart.');
  } finally {
    await browser.close();
    if (game) await game.stop();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
