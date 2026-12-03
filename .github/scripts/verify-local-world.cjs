const assert = require('node:assert/strict');
const {createHash}=require('node:crypto');
const {fork} = require('node:child_process');
const {mkdtemp} = require('node:fs/promises');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {chromium} = require('playwright-core');

const root = path.resolve(__dirname,'../..');
const host = 'http://127.0.0.1:3181';
const publicHome='https://backupstrats.com/?local-world=1';
const database='http://127.0.0.1:3180/v1/database/backup-strats-world';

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
    cwd:root, execPath:process.execPath,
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
  // Bind the seat to the verified document that will retain its game state.
  await page.waitForFunction(() => globalThis.mapStreamReady?.then(() => true));
  await page.evaluate(async () => {
    const {createSpacetimeWorld} = await import('/plate/spacetime-world.js');
    window.connection = createSpacetimeWorld(window);
  });
  return page;
}

async function verifyMapAssets() {
  const manifestResponse=await fetch(host+'/map-stream-manifest.json');
  assert.equal(manifestResponse.status,200);
  assert.match(manifestResponse.headers.get('content-type'),/application\/json/);
  const {files}=await manifestResponse.json();
  const chunk=Object.keys(files).find(url=>files[url].chunk);
  assert.ok(chunk,'The served manifest includes streamed terrain');
  for (const url of ['/map-stream-worker.js','/map-stream-version.js','/map-bootstrap.js',chunk]) {
    const resource=await fetch(host+url);
    assert.equal(resource.status,200,url);
    assert.match(resource.headers.get('content-type'),url===chunk ? /application\/json/ : /javascript/);
    if (url===chunk) {
      const bytes=new Uint8Array(await resource.arrayBuffer());
      assert.equal('sha256-'+createHash('sha256').update(bytes).digest('base64'),files[url].integrity);
    } else await resource.arrayBuffer();
  }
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
const library=(page,request)=>page.evaluate(packet=>window.connection.editorLibrary(window.seat.token,packet),request);
async function verifyEditorSubscriptions(owner,reader){
  const pose={x:0,y:0,z:0,turn:0},plateId='switchback',itemId='ramp';
  const document={schema:1,id:plateId,name:'Switchback',items:[
    {id:itemId,name:'Incline',parts:[{asset:'shape/ramp',...pose,size:[80,12,24],rise:[12,0]}]},
    {id:'pier',name:'Pier',parts:[{asset:'shape/box',...pose,size:[16,36,24]}]}],
    placements:[{id:'lower',item:itemId,...pose},{id:'upper',item:'pier',...pose,x:80}]};
  assert.equal((await library(owner,{op:'publish',expectedRevision:0,document})).revision,1);
  const read=async()=> (await library(reader,{op:'read',cursor:0})).plates.find(p=>p.id===plateId);
  assert.equal((await read()).document,undefined);
  const subscribe=(id,enabled)=>library(reader,{op:'subscribe',plateId,itemId:id,enabled});
  await subscribe(itemId,true);
  assert.deepEqual((await read()).document.placements.map(p=>p.item),[itemId]);
  await subscribe('',true);
  assert.deepEqual((await read()).document,document);
  await subscribe('',false);
  assert.deepEqual((await read()).document.items.map(i=>i.id),[itemId]);
  console.log('Verified individual and whole-plate subscriptions across two SpacetimeDB identities.');
}

const command = (page,id) => page.locator('[data-command="'+id+'"]:visible').first().click();
async function app(page,id) {
  const app=page.locator('[data-command="app.'+id+'"]:visible').first();
  const opener=page.locator('[data-command="board.apps"]:visible').first();
  await opener.or(app).first().waitFor({state:'visible'});
  if (!await app.isVisible()) await opener.click();
  await command(page,'app.'+id);
}

async function uiPlayer(browser,name,homepage=host+'/',published=false) {
  const publicLaunch=homepage===publicHome;
  const context=await browser.newContext({viewport:{width:1100,height:760},serviceWorkers:publicLaunch&&!published?'block':'allow'});
  if(publicLaunch) {
    const origin=new URL(homepage).origin;
    await context.grantPermissions(['local-network-access'],{origin});
    // Serve this checkout at the website's HTTPS origin. All loopback database
    // traffic, browser CORS checks and login credentials use the native server.
    if(!published)await context.route(origin+'/**',async route=>{
      const url=new URL(route.request().url());
      const response=await context.request.get(host+url.pathname+url.search);
      try { await route.fulfill({response}); } finally { await response.dispose(); }
    });
  }
  const page=await context.newPage();
  const issues=[];
  const issue=value=>{issues.push(value);if(issues.length>18)issues.shift();};
  page.on('pageerror',error=>issue(error.stack||error.message));
  page.on('console',event=>{if(event.type()==='error')issue(event.text());});
  page.on('requestfailed',req=>issue(req.failure()?.errorText+' '+new URL(req.url()).pathname));
  page.on('response',res=>{if(res.status()>=400)issue(res.status()+' '+new URL(res.url()).pathname);});
  try {
  await page.goto(homepage,{waitUntil:'domcontentloaded'});
  await page.locator('#immersion-prompt').click();
  const mounted=await page.waitForFunction(()=>{
    if(document.body.classList.contains('playing'))return 'playing';
    const status=document.getElementById('entry-status')?.textContent;
    return status?.includes('could not open')?status:false;
  },null,{timeout:60000});
  assert.equal(await mounted.jsonValue(),'playing','Homepage mount');
  await app(page,'online');
  await page.locator('dialog[open] input[name=name]').fill(name);
  const [joined]=await Promise.all([
    page.waitForResponse(async res=>res.url()===database+'/call/world_join' && res.ok() &&
      Boolean(JSON.parse(await res.json()).id)),
    page.getByRole('button',{name:'Play',exact:true}).click()
  ]);
  await page.waitForFunction(name=>{
    const status=document.querySelector('#world-session')?.textContent;
    return status?.startsWith(name) && /\bOnline\b/.test(status);
  },name,{timeout:20000});
  return {page,context,id:JSON.parse(await joined.json()).id,name};
  } catch(error) {
    const shell=await page.evaluate(async()=>{
      const worker=await navigator.serviceWorker?.getRegistration().catch(()=>null);
      return {url:location.href,body:document.body.className,status:document.getElementById('entry-status')?.textContent,
        worker:worker?.active?.state??worker?.installing?.state,controlled:!!navigator.serviceWorker?.controller,
        fullscreen:!!document.fullscreenElement,visibility:document.visibilityState,
        commands:[...document.querySelectorAll('[data-command]')].filter(b=>b.getClientRects().length).map(b=>b.dataset.command),
        dialog:document.querySelector('dialog[open] h2')?.textContent};
    }).catch(()=>({url:page.url()}));
    console.error('Homepage admission failed',name,JSON.stringify({shell,issues}));
    await context.close();
    throw error;
  }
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
async function verifyHaloJump(player,witness,ground) {
  const own=[],peer=[],attempts=[];
  function listen(page,subject,rows,jumper) {
    async function receive(response) {
      if(!response.ok()||response.url()!==database+'/call/world_sync')return;
      try {
        const result=JSON.parse(await response.json()),f=result.frame;
        if(f?.plateId!=='halo'||!Number.isSafeInteger(result.accepted))return;
        const p=f.peers.find(p=>p.id===subject.id&&p.name===subject.name&&p.plateId==='halo');
        if(!Number.isFinite(p?.sampledAt))return;
        const input=JSON.parse(response.request().postDataJSON()[1]);
        if(input.seq===result.accepted)rows.push({at:p.sampledAt,y:jumper?f.actor.y:p.y,
          seq:result.accepted,jump:input.jump});
      }catch{/* Closing pages and non-confirming receipts cannot prove motion. */}
    }
    page.on('response',receive);
    return ()=>page.off('response',receive);
  }
  const detach=[listen(player.page,witness,own,true),listen(witness.page,player,peer,false)];
  const deadline=Date.now()+20000;
  const sleep=()=>new Promise(resolve=>setTimeout(resolve,50));
  try {
    for(let n=0;n<3 && Date.now()<deadline;n++){
      const startOwn=own.length,startPeer=peer.length;
      await player.page.locator('[data-command="play.jump"]:visible').first().click({timeout:Math.max(1,deadline-Date.now())});
      let edge;
      while(Date.now()<deadline){
        edge??=own.slice(startOwn).find(s=>s.jump);
        if(edge){
          const a=own.slice(startOwn).filter(s=>s.at>edge.at);
          const b=peer.slice(startPeer).filter(s=>s.at>edge.at);
          if(a.some(s=>s.y>ground)&&b.some(s=>s.y>ground))return;
          // A normal Halo jump lasts under 600 ms. Only a released input and
          // later ground samples on BOTH seats open a new observation window.
          if(a.some(s=>s.at>=edge.at+750&&s.y===ground&&!s.jump)&&
             b.some(s=>s.at>=edge.at+750&&s.y===ground))break;
        }
        await sleep();
      }
      const summarize=rows=>{
        const r=rows.filter(s=>!edge||s.at>=edge.at).sort((a,b)=>a.at-b.at);
        const first=edge&&r.find(s=>s.at>edge.at);
        return {samples:r.length,peakY:r.length?Math.max(...r.map(s=>s.y)):null,
          firstAfterInputMs:first?first.at-edge.at:null,
          maxGapMs:r.length>1?Math.max(...r.slice(1).map((s,i)=>s.at-r[i].at)):null};
      };
      attempts.push({seq:edge?.seq??null,own:summarize(own.slice(startOwn)),peer:summarize(peer.slice(startPeer))});
      if(!edge)break;
    }
    throw Error('Both Halo seats did not observe the same jump by '+player.name+'. '+JSON.stringify(attempts));
  }finally{for(const stop of detach)stop();}
}
async function verifyPlateMotion(players) {
  const plateId='halo';
  async function waitForSeat(page,accept) {
    const response=await page.waitForResponse(async r=>{
      if(!r.ok() || r.url()!==database+'/call/world_sync')return false;
      const data=JSON.parse(await r.json());
      return Number.isSafeInteger(data.accepted) && data.frame?.plateId===plateId && accept(data.frame);
    },{timeout:20000});
    return JSON.parse(await response.json()).frame;
  }
  await Promise.all(players.map(async({page})=>{
    const chooser=await openPlates(page);
    await chooser.selectOption(plateId);
    await Promise.all([waitForSeat(page,()=>true),
      page.getByRole('button',{name:'Play on shared plate',exact:true}).click()]);
  }));
  for(const [index,{page,id,name}] of players.entries()){
    const other=players[1-index].page;
    const isPeer=p=>p.id===id && p.name===name && p.plateId===plateId;
    const before=await waitForSeat(other,f=>f.peers.some(isPeer));
    const ground=before.peers.find(isPeer).y;
    await verifyHaloJump(players[index],players[1-index],ground);
  }
  for(const [index,{page}] of players.entries()){
    await openPlates(page);
    const name=players[1-index].name;
    assert.equal(await page.getByRole('button',{name:new RegExp('^'+name+'.*Visible on this plate$')}).isDisabled(),true);
    await closePlates(page);
  }
  console.log('Two independent browser players entered Halo and each saw the other player jump.');
}
async function editTogether(browser) {
  const published=process.env.GITHUB_EVENT_NAME==='push' && process.env.GITHUB_REF==='refs/heads/gh-pages';
  if(published)await require('./verify-published-world.cjs').awaitDeployment();
  const [a,b]=await Promise.all(['Rowan','Jules'].map(name=>uiPlayer(browser,name,published?publicHome:host+'/',published)));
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
    await verifyPlateMotion([a,b]);
    await Promise.all([leaveUi(a),leaveUi(b)]);
    return id;
  } finally { await Promise.all([a.context.close(),b.context.close()]); }
}

async function run() {
  const data = await mkdtemp(path.join(tmpdir(),'backup-strats-verify-'));
  // Both verification peers share a loopback host. Hosted Windows runners
  // have no multicast DNS discovery between these isolated Chrome profiles.
  // The runner shares its CPU with the durable database. Use the shipped
  // Canvas renderer for both seats here; the public visual check runs with
  // Chromium's default renderer in a separate browser.
  const browser = await chromium.launch({headless:true,args:['--disable-webgl','--allow-loopback-in-peer-connection',
    '--disable-features=WebRtcHideLocalIpsWithMdns','--force-webrtc-ip-handling-policy=default_public_and_private_interfaces','--disable-background-timer-throttling',
    '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
  let game;
  try {
    game=start(data);
    await game.ready;
    await verifyMapAssets();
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
    await verifyEditorSubscriptions(a,b);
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
    const restoredLibrary=await library(nextB,{op:'read',cursor:0});
    assert.deepEqual(restoredLibrary.plates.find(p=>p.id==='switchback').document.placements.map(p=>p.item),['ramp']);
    await Promise.all([leave(nextA),leave(nextB)]);
    const visitor=await uiPlayer(browser,'Casey',publicHome);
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
    await require('./verify-nearby-peers.cjs')(browser,host);
    await require('./verify-glob-authority.cjs')(browser,host);
  } finally {
    await browser.close();
    if (game) await game.stop();
  }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
