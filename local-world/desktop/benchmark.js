// The development build alone can inject this script.
if (window === window.top && location.origin === 'https://backupstrats.com' && location.pathname === '/') {
  window.addEventListener('DOMContentLoaded', async () => {
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const frames = [];
    let collecting = false, lastFrame, canvas;
    const send = result => window.chrome.webview.postMessage({type:'world-benchmark', ...result});
    const key = type => canvas.dispatchEvent(new KeyboardEvent(type, {
      key:'w', code:'KeyW', bubbles:true, cancelable:true
    }));
    async function until(read, seconds, label) {
      const deadline = performance.now() + 1000 * seconds;
      while (performance.now() < deadline) {
        const value = read();
        if (value) return value;
        await sleep(100);
      }
      throw Error('Timed out waiting for '+label+'. '+(document.querySelector('#entry-status')?.textContent || ''));
    }
    window.maxDesktopBenchmarkFrame = frame => {
      lastFrame = frame;
      if (collecting && frame.mode === 'play') frames.push(frame);
    };
    try {
      const title = document.body.dataset.titleBuild;
      document.querySelector('#immersion-prompt').click();
      await until(() => document.body.classList.contains('playing'), 80, 'world entry');
      if (document.body.classList.contains('game-keyboard-visible')) {
        for (const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{
          key:'Escape',code:'Escape',bubbles:true,cancelable:true
        }));
      }
      // Current Start opens the touch Demo. Leave through the same visible
      // key as a player before measuring the established World controls.
      let demoEntry;
      if (document.querySelector('#plate[data-demo]')) {
        const first = await until(() => lastFrame?.mode === 'demo' && lastFrame.activity, 30, 'Demo entrance');
        const next = await until(() => lastFrame?.activity?.id === first.id &&
          lastFrame.activity.tick > first.tick && lastFrame.activity, 10, 'Demo clock');
        const exit = document.querySelector('.command-board[data-tour] [data-command="demo.exit"]');
        if (!exit || exit.disabled || !exit.getClientRects().length) throw Error('Exit Demo is unavailable.');
        demoEntry = {actor:first.id, from:first.tick, to:next.tick};
        exit.click();
      } else {
        document.querySelector('#start').click();
      }
      canvas = document.querySelector('#scene');
      canvas.focus();
      await until(() => lastFrame?.mode === 'play', 30, 'courtyard play');
      await sleep(4000);
      window.chrome.webview.postMessage('start-profile');
      collecting = true;
      const start = performance.now();
      key('keydown');
      try { await sleep(7000); } finally { key('keyup'); }
      const release = performance.now(), heldFrames = frames.length;
      await sleep(5000);
      const duration = performance.now() - start;
      collecting = false;
      if (frames.length < 2) throw Error('Fewer than two courtyard paints were recorded.');
      const first = frames[0], last = frames.at(-1);
      const distance = Math.hypot(last.x-first.x,last.z-first.z);
      // Include the first and last wait. A rendering hold at release used to
      // look like a successful run with just a handful of recorded frames.
      const gaps = frames.slice(1).map((frame,i) => frame.time-frames[i].time);
      gaps.push(Math.max(0,first.time-start), Math.max(0,start+duration-last.time));
      gaps.sort((a,b)=>a-b);
      const movingGaps = [];
      for (let i=1;i<frames.length;i++) {
        const a=frames[i-1],b=frames[i];
        if (a.x!==b.x || a.z!==b.z) movingGaps.push(b.time-a.time);
      }
      movingGaps.sort((a,b)=>a-b);
      const costs = frames.map(f=>f.cost).sort((a,b)=>a-b);
      const percentile = (ordered,p) => +ordered[Math.max(0,Math.ceil(ordered.length*p)-1)].toFixed(2);
      const minimap = document.querySelector('#observationMap');
      const mapBounds = minimap?.getBoundingClientRect();
      let minimapPixels=0;
      if (mapBounds?.width && mapBounds.height && !minimap.hidden) {
        const pixels=minimap.getContext('2d').getImageData(0,0,minimap.width,minimap.height).data;
        for (let i=0;i<pixels.length;i+=4) {
          if (pixels[i+3]*Math.max(pixels[i],pixels[i+1],pixels[i+2])>255*32) minimapPixels++;
        }
      }
      const startScreen = document.querySelector('#plate')?.dataset.titleBuild;
      send({success:distance>0 && heldFrames>0 && frames.length>heldFrames && minimapPixels>0 && Boolean(title) && title===startScreen,
        title, startScreen, demoEntry, minimapPixels,
        map:last.mapId, adapter:last.adapter, viewport:[innerWidth,innerHeight], pixelRatio:devicePixelRatio,
        sceneBuffer:[canvas.width,canvas.height], minimapCss:mapBounds && [mapBounds.width,mapBounds.height],
        route:'Courtyard spawn, W for seven seconds, coast for five seconds after four seconds of warmup',
        durationMs:+duration.toFixed(2), paintedFrames:frames.length,
        paintsPerSecond:+(1000*frames.length/duration).toFixed(2),
        forwardHeldPaintsPerSecond:+(1000*heldFrames/(release-start)).toFixed(2),
        coastPaintsPerSecond:+(1000*(frames.length-heldFrames)/(duration-(release-start))).toFixed(2),
        movingPaints:movingGaps.length, movingMedianMs:movingGaps.length?percentile(movingGaps,.5):null,
        movingP95Ms:movingGaps.length?percentile(movingGaps,.95):null,
        medianIntervalMs:percentile(gaps,.5), p95IntervalMs:percentile(gaps,.95), maxIntervalMs:percentile(gaps,1),
        medianCpuPaintMs:percentile(costs,.5), p95CpuPaintMs:percentile(costs,.95),
        movementUnits:+distance.toFixed(4), lastDraw:last.draw, actorLight:last.actorLight, runtime:navigator.userAgent});
    } catch (error) { send({success:false,error:String(error),body:document.body.className}); }
  }, {once:true});
}
