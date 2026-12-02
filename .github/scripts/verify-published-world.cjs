const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');
const {chromium} = require('playwright-core');

const origin='https://backupstrats.com';
const versionOf=text=>/export const version="([0-9a-f]{64})";/.exec(text)?.[1];

async function awaitDeployment() {
  const marker=(await readFile(path.join(__dirname,'../../map-stream-version.js'),'utf8')).trim();
  const expected=versionOf(marker);
  assert.ok(expected,'The checkout lacks a map-stream version.');
  const deadline=Date.now()+300000;
  let last='No response';
  while (Date.now()<deadline) {
    try {
      const url=new URL('/map-stream-version.js',origin);
      url.searchParams.set('revision',expected);
      url.searchParams.set('probe',String(Date.now()));
      const response=await fetch(url,{cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(Math.max(1,Math.min(8000,deadline-Date.now())))});
      const text=(await response.text()).trim();
      if(response.ok && text.replaceAll('\r\n','\n')===marker.replaceAll('\r\n','\n')) return expected;
      last='HTTP '+response.status+', version '+(versionOf(text) || 'missing');
    } catch (error) { last=error.cause?.code || error.message; }
    await delay(Math.max(0,Math.min(5000,deadline-Date.now())));
  }
  throw new Error(origin+' did not serve map version '+expected+' within five minutes. Last probe: '+last);
}

async function verify() {
  const version=await awaitDeployment();
  const browser=await chromium.launch({headless:true});
  try {
    const context=await browser.newContext({viewport:{width:1100,height:760}});
    const errors=[],writes=[];
    context.on('weberror',event=>errors.push(event.error().message));
    context.on('request',request=>{
      if(!['GET','HEAD','OPTIONS'].includes(request.method())) writes.push(request.method()+' '+new URL(request.url()).pathname);
    });
    const page=await context.newPage();
    page.setDefaultTimeout(20000);
    const homepage=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000});
    assert.ok(homepage?.ok(),'Published homepage returned HTTP '+homepage?.status());
    assert.equal(new URL(page.url()).origin,origin);
    await page.getByRole('button',{name:'Play MAX! Level Madness',exact:true}).click();
    await page.locator('#plate:visible #scene:visible').waitFor();
    const command=id=>page.locator('[data-command="'+id+'"]:visible').first().click();
    await command('play.jump');
    const map=page.locator('#observationMap:visible');
    await map.waitFor();
    // Reading the transparent overlay isolates the portrait from the main
    // scene. A one-color position marker must not pass as the restored sphere.
    await page.waitForFunction(()=>{
      const canvas=document.getElementById('observationMap');
      if(canvas.hidden || canvas.width<64 || canvas.height<64)return false;
      const rgba=canvas.getContext('2d').getImageData((canvas.width-64)>>1,(canvas.height-64)>>1,64,64).data;
      const shades=new Set();
      let opaque=0;
      for(let i=0;i<rgba.length;i+=4){
        if(rgba[i+3]<245 || rgba[i+1]<=rgba[i])continue;
        opaque++;shades.add(rgba[i]*65536+rgba[i+1]*256+rgba[i+2]);
      }
      return opaque>400 && shades.size>8;
    });
    const lock=page.locator('#map-zoom-controls [data-map-lock]');
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'),'false');
    const width=await map.evaluate(canvas=>canvas.getBoundingClientRect().width);
    await page.locator('#map-zoom-controls [data-map-smaller]').click();
    await page.waitForFunction(before=>document.getElementById('observationMap').getBoundingClientRect().width<before-1,width);
    await page.locator('#map-zoom-controls [data-map-larger]').click();
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'),'true');
    const worldPoint=await page.evaluate(()=>{
      for(let y=55;y<innerHeight/2;y+=32)for(let x=32;x<innerWidth-32;x+=48){
        if(document.elementFromPoint(x,y)?.id==='scene')return {x,y};
      }
      throw Error('The world viewport has no open camera control surface.');
    });
    await page.mouse.move(worldPoint.x,worldPoint.y);
    for(let i=0;i<8;i++)await page.mouse.wheel(0,2200);
    await page.waitForFunction(before=>{
      const canvas=document.getElementById('observationMap'),box=canvas.getBoundingClientRect();
      if(document.getElementById('map-view').getAttribute('aria-pressed')!=='true' ||
        box.width<before-1 || box.width<box.height*1.25 || box.y+box.height/2<innerHeight*.55)return false;
      const {width:w,height:h}=canvas,ctx=canvas.getContext('2d');
      const pixels=ctx.getImageData(0,0,w,h).data;
      // Count drawn terrain, excluding the centered player marker. The frame
      // itself is CSS, so a large empty frame cannot satisfy this check.
      let filled=0;
      for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
        if(Math.abs(x-w/2)<8 && Math.abs(y-h/2)<8)continue;
        if(pixels[(y*w+x)*4+3]>32)filled++;
      }
      return filled>Math.ceil(w/4)*Math.ceil(h/4)*.015;
    },width);
    await page.locator('#map-view').click();
    await page.waitForFunction(()=>document.getElementById('map-view').getAttribute('aria-pressed')==='false');
    await command('board.apps');await command('app.camera');await command('zoom');await command('100');
    for(let i=0;i<4 && !await map.isVisible();i++)await page.keyboard.press('Escape');
    async function settings() { await command('board.apps'); await command('app.settings'); }
    await settings();
    await command('gravy-globs');
    const dialog=page.locator('dialog[open]');
    await dialog.getByRole('heading',{name:'Gravy Globs',exact:true}).waitFor();
    await dialog.getByText('No complete sets recorded on this device yet.',{exact:true}).waitFor();
    await dialog.getByRole('button',{name:'Close dialog'}).click();
    await settings();
    await command('network-receipts');
    await dialog.getByRole('heading',{name:'Network receipts',exact:true}).waitFor();
    await dialog.getByText(/^(?:Network transactions recorded on this device\.|No network transactions recorded on this device yet\.)$/).waitFor();
    assert.deepEqual(errors,[],'JavaScript errors on the published game');
    assert.deepEqual(writes,[],'Unexpected requests during the read-only public check');
    console.log('Public '+origin+'/ verified at '+version+' with Play, Jump, minimap lock, resize and deep overview, Gravy Globs and Network receipts.');
  } finally { await browser.close(); }
}

verify().catch(error=>{console.error(error);process.exitCode=1;});
