// Pass actual release directories: silent bare, a second silent generation,
// blocked waiting worker, then the candidate containing the recovery page.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright-core');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css',
  '.webmanifest':'application/manifest+json','.png':'image/png'};
async function run(){
  const roots=process.argv.slice(2);
  assert.equal(roots.length,4);
  const releases=await Promise.all(roots.map(async root=>{
    const bytes=await fs.readFile(path.join(root,'map-stream-manifest.json'));
    return {root,version:hash(bytes),data:JSON.parse(bytes)};
  }));
  let serving=releases[0],markerAvailable=true;
  const server=http.createServer(async(req,res)=>{
    const target=new URL(req.url,'http://fixture').pathname.replace(/\/$/,'/index.html');
    if(!markerAvailable && target==='/map-stream-version.js'){res.writeHead(503).end();return;}
    try{const bytes=await fs.readFile(path.join(serving.root,target));
      res.writeHead(200,{'content-type':types[path.extname(target)]||'application/octet-stream','cache-control':'no-store'}).end(bytes);
    }catch{res.writeHead(404).end();}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.CHROME_BIN||undefined,args:['--disable-webgl']});
    const context=await browser.newContext(),origin='http://127.0.0.1:'+server.address().port;
    const old=await context.newPage();await old.goto(origin);await old.evaluate(()=>window.mapStreamReady);
    await old.waitForFunction(()=>navigator.serviceWorker.controller);
    await old.waitForFunction(async()=> (await(await caches.open('plate-map-assets-v1')).keys()).some(k=>k.url.endsWith('?offline')));
    console.log('Legacy release installed',releases[0].version.slice(0,12));
    await old.getByRole('button',{name:'Play MAX! Level Madness'}).click();
    await old.locator('[data-command="play.jump"]:visible').first().click();
    await old.evaluate(()=>{window.retainedDocument=crypto.randomUUID();sessionStorage.setItem('upgrade-check',window.retainedDocument);});
    for(const release of releases.slice(1,3)){
      serving=release;
      await old.evaluate(async()=>{const reg=await navigator.serviceWorker.getRegistration('/');await reg.update();});
      const digest='sha256-'+Buffer.from(release.version,'hex').toString('base64');
      await old.waitForFunction(async key=>{
        const reg=await navigator.serviceWorker.getRegistration('/');
        return reg.waiting && await(await caches.open('plate-map-assets-v1')).match('/.plate-content/'+encodeURIComponent(key)+'?offline').then(Boolean);
      },digest,{timeout:90000});
      console.log('Retained waiting release',release.version.slice(0,12));
    }
    const ordinary=await context.newPage();await ordinary.goto(origin+'/?release='+serving.version);
    assert.equal(await ordinary.locator('script[data-plate-module]').count(),0);
    const fixture=await old.evaluate(async release=>{
      const cache=await caches.open('plate-map-assets-v1');
      const address=hash=>'/.plate-content/'+encodeURIComponent(hash);
      const key='sha256-'+btoa(String.fromCharCode(...release.match(/../g).map(pair=>parseInt(pair,16))));
      const manifest=await(await cache.match(address(key))).json();
      // Two byte-distinct historical manifests produce every sampled response.
      // Ambiguous evidence must leave the running game in control.
      const bytes=JSON.stringify({...manifest,startup:manifest.startup.toReversed()})+'\n';
      const hash='sha256-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes)))));
      const url=address(hash);await cache.put(url,new Response(bytes));await cache.put(url+'?offline',new Response('complete'));
      return url;
    },releases[0].version);
    serving=releases[3];
    // A profile with no controller can use the ordinary title immediately.
    const uninstalled=await browser.newContext({serviceWorkers:'block'});
    const bare=await uninstalled.newPage();await bare.goto(origin+'/update/');
    await bare.waitForURL(origin+'/');assert.equal(await bare.locator('script[data-plate-module]').count(),1);
    await uninstalled.close();
    const recovery=await context.newPage();
    markerAvailable=false;await recovery.goto(origin+'/update/');
    await recovery.getByRole('status').filter({hasText:'published game version is unavailable'}).waitFor();
    markerAvailable=true;await recovery.reload();
    await recovery.getByRole('status').filter({hasText:'could not be identified'}).waitFor({timeout:90000});
    console.log('Rejected ambiguous release evidence');
    assert.equal(await old.evaluate(()=>navigator.serviceWorker.controller.scriptURL),origin+'/map-stream-worker.js');
    await old.evaluate(async key=>{const c=await caches.open('plate-map-assets-v1');await c.delete(key);await c.delete(key+'?offline');},fixture);
    await recovery.reload();await recovery.waitForURL(origin+'/',{timeout:90000});
    const title=await context.newPage();await title.goto(origin);
    const module='/plate/plate-ui.js';
    async function verify(page,release){
      const value=await page.evaluate(async url=>{
        const r=await fetch(url+'?late='+crypto.randomUUID());return 'sha256-'+btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer()))));
      },module);
      assert.equal(value,release.data.files[module].integrity);
    }
    await verify(old,releases[0]);await verify(recovery,serving);await verify(title,serving);
    const cdp=await context.newCDPSession(old);
    await cdp.send('ServiceWorker.enable');await cdp.send('ServiceWorker.stopAllWorkers');
    await verify(old,releases[0]);await verify(title,serving);
    assert.ok(await old.evaluate(()=>window.retainedDocument && window.retainedDocument===sessionStorage.getItem('upgrade-check')));
    assert.equal(await title.locator('script[data-plate-module]').count(),1);
    console.log('Ambiguous history deferred. Existing game retained its document and lazy module; recovery and a fresh ordinary title served the new build.',releases.map(r=>r.version.slice(0,12)).join(' -> '));
  }finally{await browser?.close();server.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
