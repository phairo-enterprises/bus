const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:delay} = require('node:timers/promises');
const {chromium} = require('playwright-core');

const origin=process.env.ARCADE_VERIFY_ORIGIN || 'https://backupstrats.com';
const versionOf=text=>/export const version="([0-9a-f]{64})";/.exec(text)?.[1];

// Sample the composited hologram independently of its placement diagnostics.
// The sphere and rim may be opaque while the terrain lets the scene show through.
function hologramPixels(){
  const canvas=document.getElementById('observationMap'),view=ObservationMap.placement(canvas);
  if(!view || view.frame.length<3)return false;
  const rect=canvas.getBoundingClientRect(),scene=document.getElementById('scene').getBoundingClientRect();
  if(!rect.width || !rect.height)return false;
  const polygon=new Path2D(),probe=document.createElement('canvas').getContext('2d');
  view.frame.forEach(([x,y],i)=>polygon[i?'lineTo':'moveTo'](scene.left+x,scene.top+y));polygon.closePath();
  const {width,height}=canvas,pixels=canvas.getContext('2d').getImageData(0,0,width,height).data;
  const stride=Math.max(1,Math.floor(Math.max(width,height)/180)),colors=new Set();
  let sample=0,translucent=0,opaque=0;
  for(let y=0;y<height;y+=stride)for(let x=0;x<width;x+=stride){
    if(!probe.isPointInPath(polygon,rect.left+(x+.5)*rect.width/width,rect.top+(y+.5)*rect.height/height))continue;
    sample++;
    const i=(y*width+x)*4,alpha=pixels[i+3];
    if(alpha>250)opaque++;
    if(alpha<5 || alpha>245)continue;
    translucent++;colors.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
  }
  return sample>20 && translucent>5 && colors.size>=(view.progress>=.999?2:3) && opaque<sample*.6;
}

// Test screen coordinates against the projected rim silhouette, independently
// of the CSS input region. A floating control can legitimately cover either.
function projectedMapInput(){
  const canvas=document.getElementById('observationMap'),view=ObservationMap.placement(canvas);
  if(!view || view.frame.length<3)return false;
  const scene=document.getElementById('scene'),box=scene.getBoundingClientRect();
  const polygon=new Path2D(),probe=document.createElement('canvas').getContext('2d');
  view.frame.forEach(([x,y],i)=>polygon[i?'lineTo':'moveTo'](x,y));polygon.closePath();
  const xs=view.frame.map(p=>p[0]),ys=view.frame.map(p=>p[1]);
  const left=Math.max(0,Math.min(...xs)-8),right=Math.min(box.width,Math.max(...xs)+8);
  const top=Math.max(0,Math.min(...ys)-8),bottom=Math.min(box.height,Math.max(...ys)+8);
  let inside=0,outside=0;
  for(let row=0;row<=14;row++)for(let col=0;col<=14;col++){
    const x=left+(right-left)*col/14,y=top+(bottom-top)*row/14;
    const expected=probe.isPointInPath(polygon,x,y);
    if([[-2,0],[2,0],[0,-2],[0,2]].some(([dx,dy])=>probe.isPointInPath(polygon,x+dx,y+dy)!==expected))continue;
    const first=document.elementsFromPoint(box.left+x,box.top+y).find(el=>el===scene||el.matches('.map-zoom-input'));
    if(!first)continue;
    if(first.matches('.map-zoom-input')!==expected)return false;
    if(expected)inside++;else outside++;
  }
  return inside>4 && outside>4;
}

function projection(){
  const v=ObservationMap.placement(document.getElementById('observationMap'));
  if(!v)return null;
  return {worldScale:v.worldScale,progress:v.progress,range:v.range,y:v.y,
    span:Math.max(...v.frame.map(p=>p[0]))-Math.min(...v.frame.map(p=>p[0])),
    front:v.frontFaces,rear:v.rearFaces};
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
    const documentRelease = await page.evaluate(() => new Promise(resolve => {
      const controller = navigator.serviceWorker.controller;
      if (!controller) { resolve(null); return; }
      const channel = new MessageChannel();
      const timer = setTimeout(() => {channel.port1.close();resolve(null);}, 3000);
      channel.port1.onmessage = event => {clearTimeout(timer);channel.port1.close();resolve(event.data);};
      controller.postMessage('map-stream:document-release',[channel.port2]);
    }));
    assert.equal(documentRelease,version,'The playing tab must be pinned to the published release.');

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
      return view?.physicalScale>0 && Number.isFinite(view.lockPoint?.x+view.lockPoint?.y);
    });
    await lock.click();
    assert.equal(await lock.getAttribute('aria-pressed'),'false');
    await page.waitForFunction(hologramPixels);
    await page.waitForFunction(projectedMapInput);
    const defaultMap=await page.evaluate(projection);
    await page.locator('#map-zoom-controls [data-map-smaller]').click();
    await page.waitForFunction(before=>{
      const view=ObservationMap.placement(document.getElementById('observationMap'));
      return view && view.worldScale>before;
    },defaultMap.worldScale);
    await page.locator('#map-zoom-controls [data-map-larger]').click();
    await page.waitForFunction(before=>{
      const v=ObservationMap.placement(document.querySelector('#observationMap'));
      return v && Math.abs(v.worldScale-before)<1e-6;
    },defaultMap.worldScale);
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
      return !view || Math.abs(view.opticalPitch)<.055;
    });
    async function tilt(pixels){
      while(pixels){
        const step=Math.sign(pixels)*Math.min(70,Math.abs(pixels));
        await page.mouse.move(worldPoint.x,worldPoint.y);await page.mouse.down();
        await page.mouse.move(worldPoint.x,worldPoint.y+step,{steps:2});await page.mouse.up();pixels-=step;
      }
    }
    // Orbit can carry the map out of the lens. Check that it returns when the
    // camera comes back to the reference pose.
    await tilt(-145);
    await page.waitForFunction(()=>{
      const v=ObservationMap.placement(document.getElementById('observationMap'));
      return !v || v.opticalPitch>.7;
    });
    await tilt(-330);
    await page.waitForFunction(()=>{
      const v=ObservationMap.placement(document.getElementById('observationMap'));
      return !v || v.inverted;
    });
    await tilt(475-drag);
    await page.waitForFunction(hologramPixels);
    await page.mouse.move(worldPoint.x,worldPoint.y);
    const samples=[await page.evaluate(projection)];
    for(let i=0;i<100 && samples.at(-1).progress<.999;i++){
      const scale=samples.at(-1).worldScale;
      await page.mouse.wheel(0,scale>=.55 && scale<1?65:220);
      await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
      const next=await page.evaluate(projection);
      assert.ok(next,'The map went out of view while zooming out at the reference pitch.');
      samples.push(next);
    }
    assert.ok(samples[0].worldScale<1 && samples[0].progress===0 && samples[0].rear>0,
      'The close rear map must be smaller than the forward world.');
    const handoff=samples.findIndex(v=>v.worldScale>=1-1e-6);
    assert.ok(handoff>0 && samples[handoff-1].worldScale>.8,'Wheel input should approach equal scale continuously.');
    const before=samples[handoff-1],after=samples[handoff];
    assert.ok(Math.abs(after.y-before.y)<.05*page.viewportSize().height &&
      Math.abs(after.span/before.span-1)<.25,'The projected frame and sphere must stay continuous at equal scale.');
    for(const [i,v] of samples.entries()){
      assert.ok(v.worldScale>0 && v.worldScale<=1+1e-6 && v.progress>=0 && v.progress<=1);
      if(i<handoff)assert.equal(v.progress,0,'The front half must stay folded before equal scale.');
      if(i>=handoff)assert.ok(Math.abs(v.worldScale-1)<=1e-6,'The rear map must stay at world scale.');
      if(i>0)assert.ok(v.progress>=samples[i-1].progress,'Zooming out must keep revealing the front half.');
    }
    assert.ok(samples.some(v=>v.progress>0 && v.progress<1),'The map must unfold over an interval.');
    const overview=samples.at(-1);
    assert.ok(overview.progress>=.999 && overview.rear>0 && overview.front>0,'The overview must draw both halves.');
    assert.ok(overview.y>samples[handoff].y+1,'The overview sphere must descend after the scale handoff.');
    await page.waitForFunction(hologramPixels);
    await page.locator('#map-view').click();
    await page.waitForFunction(before=>{
      const view=ObservationMap.placement(document.getElementById('observationMap'));
      return document.getElementById('map-view').getAttribute('aria-pressed')==='true' &&
        view && view.range===before.range && view.progress===before.progress;
    },overview);
    await page.locator('#map-view').click();
    await page.waitForFunction(()=>document.getElementById('map-view').getAttribute('aria-pressed')==='false' &&
      ObservationMap.placement(document.getElementById('observationMap'))?.opacity<1);
    async function cameraZoom() {
      await command('board.apps');await command('app.camera');await command('zoom');
      return Number.parseFloat(await page.locator('.cb-description:visible').innerText());
    }
    async function returnToPlayKeys() {
      const zoomOut=page.locator('[data-command="play.zoomOut"]:visible');
      for(let i=0;i<5 && !await zoomOut.isVisible();i++)await page.keyboard.press('Escape');
      await zoomOut.waitFor();
    }
    // Preserve access to the camera's extreme zoom through the normal controls.
    await page.mouse.move(worldPoint.x,worldPoint.y);
    for(let i=0;i<8;i++)await page.mouse.wheel(0,2200);
    await page.waitForFunction(()=>ObservationMap.placement(document.querySelector('#observationMap'))?.visionOpacity===0);
    const mapOnly=await map.evaluate(canvas=>{
      const {coverage,opticalPitch}=ObservationMap.placement(canvas);
      return {coverage,opticalPitch};
    });
    for(const step of [70,-70]){
      await tilt(step);
      await page.waitForFunction(({start,returning})=>{
        const v=ObservationMap.placement(document.getElementById('observationMap'));
        return v && (returning?Math.abs(v.opticalPitch-start)<.02:Math.abs(v.opticalPitch-start)>.2);
      },{start:mapOnly.opticalPitch,returning:step<0});
      const layers=await map.evaluate(canvas=>{
        const {coverage,visionOpacity}=ObservationMap.placement(canvas);
        return {coverage,visionOpacity};
      });
      assert.deepEqual(layers,{coverage:mapOnly.coverage,visionOpacity:0},
        'Orbiting or returning at fixed zoom must preserve map-only coverage.');
    }
    const cycle=page.locator('[data-map-vision]:visible');
    await cycle.click();
    await page.waitForFunction(()=>{
      const map=ObservationMap.placement(document.querySelector('#observationMap'));
      return map?.visionPlacement==='aligned' && map.visionOpacity===1;
    });
    const aligned=await page.evaluate(projection);
    await cycle.click();
    await page.waitForFunction(before=>{
      const map=ObservationMap.placement(document.querySelector('#observationMap'));
      return map?.visionPlacement==='beside' && map.range===before.range && Math.abs(map.y-before.y)>1;
    },aligned);
    await cycle.click();
    await page.waitForFunction(()=>ObservationMap.placement(document.querySelector('#observationMap'))?.visionOpacity===0);
    // The real courtyard becomes subpixel at maximum pullback. Require its
    // geographic label to have ink away from the opaque Gravy portrait.
    await page.waitForFunction(()=>{
      const canvas=document.getElementById('observationMap'),box=canvas.getBoundingClientRect();
      const scene=document.getElementById('scene').getBoundingClientRect();
      const view=ObservationMap.placement(canvas),label=view?.placeSymbol;
      if(label?.name!=='Backup Strats' || !box.width || !box.height)return false;
      const sx=canvas.width/box.width,sy=canvas.height/box.height;
      const x=Math.floor((label.x+scene.left-box.left)*sx),y=Math.floor((label.y-7+scene.top-box.top)*sy);
      const pixels=canvas.getContext('2d').getImageData(x,y,Math.ceil(label.width*sx),Math.ceil(14*sy)).data;
      let ink=0;
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>230 && pixels[i+1]>130)ink++;
      return ink>label.width*sx;
    });
    const deepZoom=await cameraZoom();
    assert.ok(deepZoom>0 && deepZoom<.01,'The camera control must retain and display deep zoom.');
    await command('500');await returnToPlayKeys();
    await page.waitForFunction(()=>document.querySelector('#observationMap').hidden);
    await command('play.zoomOut');await map.waitFor();
    const firstStep=await page.evaluate(projection);
    assert.ok(firstStep.span>0 && firstStep.span<defaultMap.span,'The first step out of first person reveals a smaller map.');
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
    // Save through the camera menu, then return as a player with that preference.
    // Start must still take control before the free-camera movement keys appear.
    await returnToPlayKeys();
    await command('board.apps');await command('app.camera');await command('camera-view');await command('free');
    await returnToPlayKeys();
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.progress===1);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:'Play MAX! Level Madness',exact:true}).click();
    await command('play.launch');
    await map.waitFor();
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.progress===1);
    // Back in the title demo, Jump must take control once. Its pointerup can
    // arrive after the board swaps the title keys for the observer's keys.
    await command('board.apps');await command('app.demo');
    await page.locator('[data-command="play.launch"]:visible').waitFor();
    await command('play.jump');
    await map.waitFor();
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.progress===1);
    const stationary=await page.evaluate(async()=>{
      const canvas=document.getElementById('observationMap'),start=ObservationMap.placement(canvas);
      const until=performance.now()+200;
      for(let frames=0;frames<4 || performance.now()<until;frames++){
        await new Promise(requestAnimationFrame);
        const view=ObservationMap.placement(canvas);
        if(!view || Math.hypot(view.x-start.x,view.y-start.y)>1)return false;
      }
      return true;
    });
    assert.ok(stationary,'Releasing the title Jump key must leave the free observer stationary.');
    await page.getByRole('button',{name:'Local play',exact:true}).click();
    await page.getByRole('button',{name:/Four-Gate Proof Course/}).click();
    await page.getByRole('heading',{name:'Four-Gate Proof Course',exact:true}).waitFor();
    const objective=page.locator('#mapobjective');
    await objective.filter({hasText:/^Gate 0 \/ 4\b/}).waitFor();
    const courseScene=page.locator('#scene');
    await courseScene.waitFor();
    await courseScene.focus();
    await page.waitForFunction(()=>document.activeElement===document.getElementById('scene'));
    const route=[
      ['Right','Right','Right'],
      ['Up','Right','Right','Right'],
      ['Down','Down','Right','Right','Right'],
      ['Up','Right','Right','Right']
    ];
    for(const [index,steps] of route.entries()){
      for(const direction of steps)await page.keyboard.press('Arrow'+direction);
      await objective.filter({hasText:'Gate '+(index+1)+' / 4'}).waitFor();
    }
    assert.match(await objective.innerText(),/Finished/);
    await command('board.apps');await command('app.plate');
    await page.getByRole('button',{name:'Local play',exact:true}).waitFor();
    await page.waitForFunction(()=>ObservationMap.placement(document.getElementById('observationMap'))?.progress===1);
    await command('board.apps');await command('app.camera');await command('camera-view');await command('follow');
    await returnToPlayKeys();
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
    await command('board.apps');await command('app.camera');await command('graphics');
    await command('graphics-tier');await command('display-4k');
    // Chromium rejects native window resizing while the public game is fullscreen.
    const display=await context.newCDPSession(page);
    const resize=(width,height)=>display.send('Emulation.setDeviceMetricsOverride',{
      width,height,screenWidth:width,screenHeight:height,deviceScaleFactor:1,mobile:false
    });
    await resize(3840,2160);
    await page.waitForFunction(()=>document.getElementById('graphics-raster-size')?.textContent==='Scene buffer 3840 × 2160 px');
    for(const mode of ['low','high']){
      await command('cabinet-detail');await command(mode);
      await page.waitForFunction(value=>localStorage.getItem('max.world.cabinet-detail.v1')===value,mode);
    }
    console.log('4K scene buffer and both live cabinet choices verified at '+version);
    await resize(1100,760);
    await page.waitForFunction(()=>document.getElementById('graphics-raster-size')?.textContent==='Scene buffer 1100 × 760 px');
    await returnToPlayKeys();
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
