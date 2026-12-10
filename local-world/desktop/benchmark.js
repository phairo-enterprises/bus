// Executed only by the Windows benchmark in the top-level local application.
if (window === window.top && location.origin === 'http://127.0.0.1:3181') {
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
      const title = document.querySelector('.title-build')?.textContent;
      document.querySelector('#immersion-prompt').click();
      await until(() => document.body.classList.contains('playing'), 80, 'world entry');
      if (document.body.classList.contains('game-keyboard-visible')) {
        for (const type of ['keydown','keyup']) window.dispatchEvent(new KeyboardEvent(type,{
          key:'Escape',code:'Escape',bubbles:true,cancelable:true
        }));
      }
      document.querySelector('#start').click();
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
      const gaps = frames.slice(1).map((frame,i) => frame.time-frames[i].time).sort((a,b)=>a-b);
      const costs = frames.map(f=>f.cost).sort((a,b)=>a-b);
      const percentile = (ordered,p) => +ordered[Math.max(0,Math.ceil(ordered.length*p)-1)].toFixed(2);
      const mapBounds = document.querySelector('#observationMap')?.getBoundingClientRect();
      send({success:distance>0 && title===document.querySelector('#plate .title-build')?.textContent,
        title, startScreen:document.querySelector('#plate .title-build')?.textContent,
        map:last.mapId, adapter:last.adapter, viewport:[innerWidth,innerHeight], pixelRatio:devicePixelRatio,
        sceneBuffer:[canvas.width,canvas.height], minimapCss:mapBounds && [mapBounds.width,mapBounds.height],
        route:'Courtyard spawn, W for seven seconds, coast for five seconds after four seconds of warmup',
        durationMs:+duration.toFixed(2), paintedFrames:frames.length,
        paintsPerSecond:+(1000*frames.length/duration).toFixed(2),
        forwardHeldPaintsPerSecond:+(1000*heldFrames/(release-start)).toFixed(2),
        coastPaintsPerSecond:+(1000*(frames.length-heldFrames)/(duration-(release-start))).toFixed(2),
        medianIntervalMs:percentile(gaps,.5), p95IntervalMs:percentile(gaps,.95), maxIntervalMs:percentile(gaps,1),
        medianCpuPaintMs:percentile(costs,.5), p95CpuPaintMs:percentile(costs,.95),
        movementUnits:+distance.toFixed(4), lastDraw:last.draw, actorLight:last.actorLight, runtime:navigator.userAgent});
    } catch (error) { send({success:false,error:String(error),body:document.body.className}); }
  }, {once:true});
}
