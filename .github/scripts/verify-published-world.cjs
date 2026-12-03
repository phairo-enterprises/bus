const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');
const {chromium} = require('playwright-core');

const origin=process.env.ARCADE_VERIFY_ORIGIN || 'https://backupstrats.com';
const versionOf=text=>/export const version="([0-9a-f]{64})";/.exec(text)?.[1];

// Runs in the page. Sample the independently composed map pixels in screen
// coordinates so a backing painted over the whole hologram fails the check.
function aperturePixels(requireOverhang){
  const canvas=document.getElementById('observationMap'),view=ObservationMap.placement(canvas);
  if(!view?.aperture)return false;
  const {left,right,top,bottom}=view.aperture,box=canvas.getBoundingClientRect();
  if(right<=left || bottom<=top || ![top,bottom].includes(view.nearRimY))return false;
  const {width,height}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
  let backed=0,above=0,below=0,open=0;
  for(let y=0;y<height;y+=2)for(let x=0;x<width;x+=2){
    const sx=box.left+(x+.5)*box.width/width,sy=box.top+(y+.5)*box.height/height;
    const alpha=pixels[4*(y*width+x)+3];
    if(sx<=left+3 || sx>=right-3)continue;
    if(sy>top+3 && sy<bottom-3){if(alpha!==255)return false;backed++;}
    if(sy<top-3 || sy>bottom+3){
      if(alpha===0)open++;
      else if(alpha>4 && alpha<248){if(sy<top)above++;else below++;}
    }
  }
  return backed>10 && open>10 && (!requireOverhang || (above>0 && below>0));
}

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
    const bootIssues=[];
    page.on('console',event=>{if(event.type()==='error')bootIssues.push(event.text());});
    page.on('requestfailed',request=>bootIssues.push(request.failure()?.errorText+' '+new URL(request.url()).pathname));
    page.setDefaultTimeout(20000);
    const homepage=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:30000});
    assert.ok(homepage?.ok(),'Published homepage returned HTTP '+homepage?.status());
    assert.equal(new URL(page.url()).origin,origin);
    await page.getByRole('button',{name:'Play MAX! Level Madness',exact:true}).click();
    try {
      const mounted=await page.waitForFunction(()=>{
        if(document.querySelector('#plate #scene')?.getClientRects().length)return 'playing';
        const status=document.getElementById('entry-status')?.textContent;
        return status?.includes('could not open')?status:false;
      },null,{timeout:60000});
      assert.equal(await mounted.jsonValue(),'playing','Published homepage mount');
    } catch (error) {
      const state=await page.evaluate(()=>({
        status:document.getElementById('entry-status')?.textContent,
        titleScript:document.querySelector('script[src*="main.js"]')?.src,
        worker:navigator.serviceWorker?.controller?.scriptURL
      }));
      throw new Error('Published title failed to open: '+JSON.stringify({state,issues:bootIssues.slice(-8)}),{cause:error});
    }
    const activeRelease = await page.evaluate(() => new Promise(resolve => {
      const controller = navigator.serviceWorker.controller;
      if (!controller) { resolve(null); return; }
      const channel = new MessageChannel();
      const timer = setTimeout(() => {channel.port1.close();resolve(null);}, 3000);
      channel.port1.onmessage = event => {clearTimeout(timer);channel.port1.close();resolve(event.data);};
      controller.postMessage('map-stream:release',[channel.port2]);
    }));
    assert.equal(activeRelease,version,'The playable title must be controlled by the published release.');

    const command=id=>page.locator('[data-command="'+id+'"]:visible').first().click();
    await command('play.jump');
    const map=page.locator('#observationMap:visible');
    await map.waitFor();
    const dialog=page.locator('dialog[open]');
    await command('board.apps');await command('app.housing');
    await dialog.getByRole('button',{name:'Claim housing plate'}).click();
    await dialog.getByRole('button',{name:'Acquire current license'}).click();
    await dialog.getByRole('button',{name:'Build beside character'}).click();
    await dialog.getByText(/Owner Local player .* Holder Local player/).waitFor();
    await dialog.getByRole('button',{name:'Close dialog'}).click();
    console.log('Public Housing at '+version+' verified through Play, Apps, plate claim, license acquisition and furniture construction.');
    await page.keyboard.press('/');
    const composer=dialog.getByRole('textbox',{name:'Message',exact:true});
    await composer.fill('At the courtyard cabinet.');
    await composer.press('Enter');
    await dialog.getByRole('log').getByText('At the courtyard cabinet.',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await map.waitFor();
    // Reading the transparent overlay isolates the portrait from the main
    // scene. A one-color position marker must not pass as the restored sphere.
    await page.waitForFunction(()=>{
      const canvas=document.getElementById('observationMap');
      const map=ObservationMap.placement(canvas),box=canvas.getBoundingClientRect();
      if(!map || map.ballRadius<3 || !box.width || !box.height)return false;
      const sx=canvas.width/box.width,sy=canvas.height/box.height;
      const x=(map.x-box.left)*sx,y=(map.y-box.top)*sy,r=Math.max(3,Math.floor(map.ballRadius*Math.min(sx,sy)*.72));
      const rgba=canvas.getContext('2d').getImageData(Math.round(x-r),Math.round(y-r),2*r,2*r).data;
      const shades=new Set();let opaque=0;
      for(let i=0;i<rgba.length;i+=4){
        if(rgba[i+3]<245 || rgba[i+1]<=rgba[i])continue;
        opaque++;shades.add(rgba[i]*65536+rgba[i+1]*256+rgba[i+2]);
      }
      return opaque>r*r && shades.size>4 && getComputedStyle(canvas).borderTopWidth==='0px';
    });
    const lock=page.locator('#map-zoom-controls [data-map-lock]');
    await page.waitForFunction(()=>{
      const view=ObservationMap.placement(document.getElementById('observationMap'));
      return view?.physicalScale>0 && Number.isFinite(view.planeY) && Number.isFinite(view.lockPoint.x+view.lockPoint.y);
    });
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'),'false');
    // The docked backing blocks the world only inside its input aperture.
    await page.waitForFunction(aperturePixels,false);
    await page.waitForFunction(()=>{
      const canvas=document.getElementById('observationMap'),box=canvas.getBoundingClientRect();
      const {width,height}=canvas;
      const pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
      const onMap=(x,y)=>document.elementFromPoint(x,y)?.matches('.map-zoom-input');
      let world=false,covered=0;
      for(let row=0;row<=12;row++)for(let col=0;col<=12;col++){
        const x=box.x+1+(box.width-2)*col/12,y=box.y+1+(box.height-2)*row/12;
        const target=document.elementFromPoint(x,y);
        world ||= target?.id==='scene';
        if(!onMap(x-2,y-2)||!onMap(x+2,y-2)||!onMap(x-2,y+2)||!onMap(x+2,y+2))continue;
        const px=Math.floor((x-box.left)*width/box.width),py=Math.floor((y-box.top)*height/box.height);
        if(pixels[(py*width+px)*4+3]<254)return false;
        covered++;
      }
      return world && covered>=6;
    });
    const width=await map.evaluate(canvas=>canvas.getBoundingClientRect().width);
    await page.locator('#map-zoom-controls [data-map-smaller]').click();
    await page.waitForFunction(before=>document.getElementById('observationMap').getBoundingClientRect().width<before-1,width);
    await page.locator('#map-zoom-controls [data-map-larger]').click();
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'),'true');
    const worldPoint=await page.evaluate(()=>{
      for(let y=110;y<innerHeight/2;y+=32)for(let x=32;x<innerWidth-32;x+=48){
        if(document.elementFromPoint(x,y)?.id==='scene')return {x,y};
      }
      throw Error('The world viewport has no open camera control surface.');
    });
    const slope=await map.evaluate(canvas=>ObservationMap.placement(canvas).opticalPitch);
    const drag=Math.round(slope/.006);
    await page.mouse.move(worldPoint.x,worldPoint.y);await page.mouse.down();
    await page.mouse.move(worldPoint.x,worldPoint.y+drag,{steps:6});await page.mouse.up();
    await page.waitForFunction(()=>{
      const view=ObservationMap.placement(document.getElementById('observationMap'));
      return view && Math.abs(view.opticalPitch)<.055 && view.rearFaces>0 && view.ballRadius>2;
    });
    async function tilt(pixels){
      while(pixels){
        const step=Math.sign(pixels)*Math.min(70,Math.abs(pixels));
        await page.mouse.move(worldPoint.x,worldPoint.y);await page.mouse.down();
        await page.mouse.move(worldPoint.x,worldPoint.y+step,{steps:2});await page.mouse.up();pixels-=step;
      }
    }
    await tilt(-145);
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.opticalPitch>.7);
    await page.waitForFunction(aperturePixels,true);
    await tilt(-330);
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.inverted);
    await page.waitForFunction(aperturePixels,false);
    await tilt(475-drag);
    await page.mouse.move(worldPoint.x,worldPoint.y);
    for(let i=0;i<8;i++)await page.mouse.wheel(0,2200);
    const overview=await page.waitForFunction(()=>{
      const canvas=document.getElementById('observationMap'),frame=ObservationMap.placement(canvas);
      if(!frame || frame.progress<.99 || frame.width<innerWidth*.32 || frame.height<innerHeight*.15 ||
          frame.frame.some(([x,y])=>x<0 || y<0 || x>innerWidth || y>innerHeight))return false;
      return {range:frame.range,ratio:frame.progress};
    });
    await page.waitForFunction(aperturePixels,false);
    const beforeFocus=await overview.jsonValue();
    await page.locator('#map-view').click();
    await page.waitForFunction(before=>{
      const view=ObservationMap.placement(document.getElementById('observationMap'));
      return document.getElementById('map-view').getAttribute('aria-pressed')==='true' &&
        view?.opacity===1 && view.range===before.range && view.progress===before.ratio;
    },beforeFocus);
    await page.locator('#map-view').click();
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.opacity<1);
    async function cameraZoom() {
      await command('board.apps');await command('app.camera');await command('zoom');
      return Number.parseFloat(await page.locator('.cb-description:visible').innerText());
    }
    async function returnToPlayKeys() {
      const zoomOut=page.locator('[data-command="play.zoomOut"]:visible');
      for(let i=0;i<5 && !await zoomOut.isVisible();i++)await page.keyboard.press('Escape');
      await zoomOut.waitFor();
    }
    await cameraZoom();await command('100');await returnToPlayKeys();
    await command('play.zoomOut');
    const afterPointer=await cameraZoom();
    assert.ok(afterPointer>0 && afterPointer<100,'The visible Zoom out key must reduce the camera zoom.');
    await returnToPlayKeys();await page.keyboard.press('Equal');
    const afterEqual=await cameraZoom();
    assert.ok(afterEqual>afterPointer,'The physical Zoom in key must increase the camera zoom.');
    // Both keys support hold-to-repeat. Start the independent remapping check at a known zoom.
    await command('100');await returnToPlayKeys();
    await page.keyboard.press('F2');
    await page.locator('.command-board [data-code="KeyP"][data-assignable]').click();
    const finder=page.getByRole('searchbox',{name:'Find a command to bind'});
    await finder.fill('Zoom out');await finder.press('Enter');
    assert.equal(await page.locator('[data-command="play.zoomOut"]:visible').getAttribute('data-code'),'KeyP');
    await page.keyboard.press('p');
    assert.equal(await cameraZoom(),80,'The remapped P key must move the camera from 100% to 80%.');
    for(let i=0;i<5 && !await map.isVisible();i++)await page.keyboard.press('Escape');
    await command('board.apps');await command('app.minimap');await command('minimap-geometry');await command('full');
    assert.equal(await page.evaluate(()=>ObservationMap.detail),'full');
    for(let i=0;i<5 && !await map.isVisible();i++)await page.keyboard.press('Escape');
    async function settings() { await command('board.apps'); await command('app.settings'); }
    await settings();
    await command('gravy-globs');
    await dialog.getByRole('heading',{name:'Gravy Globs',exact:true}).waitFor();
    await dialog.getByText('No complete sets recorded on this device yet.',{exact:true}).waitFor();
    await dialog.getByRole('button',{name:'Close dialog'}).click();
    await settings();
    await command('network-receipts');
    await dialog.getByRole('heading',{name:'Network receipts',exact:true}).waitFor();
    const receiptStatus=dialog.locator('.transaction-panel [role="status"]');
    const loaded=/^(?:Network transactions recorded on this device\.|No network transactions recorded on this device yet\.)(?: Older receipts have expired from local storage\.)?$/;
    try {
      await receiptStatus.filter({hasText:loaded}).waitFor();
    } catch (error) {
      const actual=await receiptStatus.textContent({timeout:2000}).catch(()=>null);
      throw new Error('Network receipts did not display its result. Summary: '+JSON.stringify(actual)+
        '. Rows: '+await dialog.locator('.transaction-panel li').count()+'. Page errors: '+JSON.stringify(errors),{cause:error});
    }
    await dialog.getByRole('button',{name:'Close dialog'}).click();
    await settings();
    await command('textme');
    await dialog.getByRole('heading',{name:'TextMe',exact:true}).waitFor();
    await dialog.getByRole('button',{name:'New invoice',exact:true}).waitFor();
    await dialog.getByRole('button',{name:'Standards',exact:true}).click();
    await dialog.getByRole('heading',{name:'Standards competition',exact:true}).waitFor();
    await dialog.getByRole('button',{name:'Close dialog'}).click();
    await command('board.apps');await command('app.engine-tutorial');await command('play.use');
    const lesson=page.locator('#engine-lesson-panel[open]');
    const trial=lesson.getByRole('spinbutton',{name:'Proposed value'});
    const power=Number(await trial.inputValue());
    await trial.fill(String(power+12));
    await lesson.getByRole('button',{name:'Apply to player'}).click();
    assert.equal(await lesson.locator('[data-lane="previous"]').textContent(),String(power));
    assert.equal(await lesson.locator('[data-lane="current"]').textContent(),String(power+12));
    await lesson.getByText('All lesson rooms',{exact:true}).click();
    await lesson.getByLabel('Lesson room',{exact:true}).selectOption('field-delivery');
    await lesson.getByRole('button',{name:'Enter room',exact:true}).click();
    await lesson.getByRole('button',{name:'Pick up meal'}).click();
    await lesson.getByLabel('Arrival point').selectOption('2');
    await lesson.getByRole('button',{name:'Walk to point'}).click();
    await lesson.getByRole('button',{name:'Confirm intact handoff'}).click();
    await lesson.getByText(/The recipient confirmed the intact fruit bowl/).waitFor();
    await lesson.getByRole('button',{name:'Back to room'}).click();
    console.log('Published engine tutorial verified through Apps, movement Apply, room travel, porch arrival and custody receipt.');
    assert.deepEqual(errors,[],'JavaScript errors on the published game');
    assert.deepEqual(writes,[],'Unexpected requests during the read-only public check');
    console.log('Public '+origin+'/ verified at '+version+' with Play, Jump, minimap, Gravy Globs, Network receipts, TextMe and licensed furniture construction.');
  } finally { await browser.close(); }
}

module.exports={awaitDeployment};
if(require.main===module)verify().catch(error=>{console.error(error);process.exitCode=1;});
