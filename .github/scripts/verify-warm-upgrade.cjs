// Run against built release trees: old, previously blocked (waiting), fixed,
// and optionally a second fixed release to exercise concurrent old versions.
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const http=require('node:http'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require('playwright-core');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webmanifest':'application/manifest+json'};
const modulePath='/plate/plate-ui.js',saveKey='max-level-madness.plate.v1';

async function run(){
  const roots=process.argv.slice(2).map(dir=>path.resolve(dir));
  assert.ok(roots.length===3 || roots.length===4,'Pass old, waiting and fixed release trees, with an optional subsequent release.');
  const releases=await Promise.all(roots.map(async root=>{
    const bytes=await fs.readFile(path.join(root,'map-stream-manifest.json'));
    return {root,version:createHash('sha256').update(bytes).digest('hex'),files:JSON.parse(bytes).files};
  }));
  assert.equal(new Set(releases.map(r=>r.version)).size,releases.length);
  let serving=releases[0],offline=false;
  const server=http.createServer(async(req,res)=>{
    if(offline){res.writeHead(503).end();return;}
    const url=new URL(req.url,'http://fixture'),file=path.join(serving.root,url.pathname.replace(/\/$/,'/index.html'));
    try{const bytes=await fs.readFile(file);res.writeHead(200,{'content-type':types[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});res.end(bytes);}
    catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--disable-webgl']});
    const ctx=await browser.newContext({viewport:{width:720,height:480}}),origin='http://127.0.0.1:'+server.address().port;
    const old=await ctx.newPage(),title=await ctx.newPage();
    async function until(check,label){
      const deadline=Date.now()+90000;
      while(Date.now()<deadline){
        if(await check())return;
        await new Promise(resolve=>setTimeout(resolve,100));
      }
      throw Error('Timed out awaiting '+label);
    }
    const state=(page,release,phase)=>until(()=>page.evaluate(async({version,phase})=>{
      const r=await navigator.serviceWorker.getRegistration('/');
      return r?.[phase] && new URL(r[phase].scriptURL).searchParams.get('release')===version && r[phase].state===(phase==='active'?'activated':'installed');
    },{version:release.version,phase}),phase+' '+release.version);
    async function currentTitle(page,release){
      try{await page.goto(origin,{waitUntil:'domcontentloaded'});}
      catch(error){
        // The booting legacy tab can initiate the same refresh as its controller changes.
        if(!error.message.includes('interrupted by another navigation'))throw error;
      }
      const expected=Buffer.from(release.files[modulePath].integrity.slice(7),'base64').toString('hex');
      await page.waitForFunction(hash=>document.querySelector('script[data-plate-module]')?.dataset.plateModule.endsWith(hash),expected);
    }
    const readModule=(page,release)=>page.evaluate(async name=>{
      const b=await (await fetch(name+'?upgrade-check='+crypto.randomUUID(),{cache:'no-store'})).arrayBuffer();
      return 'sha256-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',b))));
    },modulePath).then(async hash=>{
      if(hash!==release.files[modulePath].integrity){
        const pins=await page.evaluate(async()=>{
          const c=await caches.open('plate-map-documents-v1');
          return {worker:navigator.serviceWorker.controller?.scriptURL,active:(await navigator.serviceWorker.getRegistration('/'))?.active?.scriptURL,
            states:await Promise.all((await c.keys()).map(async k=>[k.url,await(await c.match(k)).json()]))};
        });
        throw Error('Wrong module for '+release.version+': '+hash+'; '+JSON.stringify(pins));
      }
    });
    const docTitle=(page,release)=>page.evaluate(async()=>{
      const b=await(await fetch('/index.html?observed='+crypto.randomUUID())).arrayBuffer();
      return 'sha256-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',b))));
    }).then(hash=>assert.equal(hash,release.files['/index.html'].integrity));
    await old.goto(origin);
    await old.evaluate(()=>window.mapStreamReady);
    await state(old,releases[0],'active');
    await old.getByRole('button',{name:'Play MAX! Level Madness'}).click();
    await old.locator('[data-command="play.jump"]:visible').first().click();
    const saved=await old.evaluate(key=>{
      window.upgradeDocument=crypto.randomUUID();
      const p=JSON.parse(localStorage.getItem(key)||'{}');
      p.records={...p.records,'subgame-0':1357};localStorage.setItem(key,JSON.stringify(p));
      return window.upgradeDocument;
    },saveKey);
    await until(()=>old.evaluate(async()=> (await (await caches.open('plate-map-assets-v1')).keys()).some(k=>k.url.endsWith('?offline'))),'old offline shell');
    await title.goto(origin);
    serving=releases[1];await title.reload();
    await state(old,serving,'waiting');await state(old,releases[0],'active');
    serving=releases[2];await title.reload();
    await state(old,serving,'active');
    await currentTitle(title,serving);
    await readModule(old,releases[0]);await readModule(title,serving);await docTitle(title,serving);
    const devtools=await ctx.newCDPSession(old);
    await devtools.send('ServiceWorker.enable');await devtools.send('ServiceWorker.stopAllWorkers');
    await readModule(old,releases[0]);await readModule(title,serving);
    assert.equal(await old.evaluate(()=>window.upgradeDocument),saved);
    if(releases[3]){
      const newest=await ctx.newPage();serving=releases[3];await newest.goto(origin);
      await state(old,serving,'active');await currentTitle(newest,serving);
      await readModule(old,releases[0]);await readModule(title,releases[2]);await readModule(newest,serving);
      const held=await newest.evaluate(async release=>{
        const response=await(await caches.open('plate-map-documents-v1')).match('/.plate-documents/'+release);
        return Object.values((await response.json()).clients);
      },serving.version);
      assert.equal(held.filter(v=>v===releases[0].version).length,1,'Only the still-open original game keeps its old release');
      assert.ok(held.includes(releases[2].version));
      await newest.close();
    }
    offline=true;await ctx.setOffline(true);
    await title.reload();await docTitle(title,serving);await readModule(title,serving);
    await readModule(old,releases[0]);
    assert.equal(await title.evaluate(key=>JSON.parse(localStorage.getItem(key)).records['subgame-0'],saveKey),1357);
    await title.getByRole('button',{name:'Play MAX! Level Madness'}).click();
    for(const id of ['play.jump','board.apps'])await title.locator('[data-command="'+id+'"]:visible').first().click();
    for(const id of ['app.housing','app.spatial-chat'])await title.locator('[data-command="'+id+'"]:visible').first().waitFor();
    console.log('Warm title migrated with another game open, verified module identities survived worker restart and offline reload, and the saved course record was retained.');
  }finally{await browser?.close();server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
