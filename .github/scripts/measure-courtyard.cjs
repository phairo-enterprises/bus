'use strict';

const {chromium} = require('playwright-core');
const {performance} = require('node:perf_hooks');
const origin = 'https://backupstrats.com';
const began = performance.now();
let step = 'prepare';
function emit(event, details = {}) {
  console.log(JSON.stringify({ms: Math.round(performance.now() - began), event, ...details}));
}
async function bounded(promise, ms) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('diagnostic deadline')), ms);
    })]);
  } finally { clearTimeout(timer); }
}

function instrument(mode) {
  const contexts = new WeakMap(), gaps = [], reads = {};
  let last = 0;
  const largest = (arr, entry) => {
    arr.push(entry);
    arr.sort((a,b) => b.ms-a.ms);
    arr.length = Math.min(8,arr.length);
  };
  function frame(t) {
    if (last && t-last > 50) largest(gaps,{at:Math.round(last),ms:Math.round(t-last)});
    last=t;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const getContext=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(...args) {
    if(this.id==='scene' && /webgl/.test(args[0])){
      if(mode==='canvas')return null;
      if(mode==='single-sample')args[1]={...args[1],antialias:false};
    }
    const ctx=getContext.apply(this,args);
    if(ctx && !contexts.has(this))contexts.set(this,{ctx,kind:args[0]});
    return ctx;
  };
  function observe(proto,key,kind) {
    if(!proto || !Object.hasOwn(proto,key)) return;
    const original=proto[key];
    proto[key]=function(...args) {
      const start=performance.now();
      try {return original.apply(this,args);}
      finally {
        const ms=performance.now()-start, canvas=this.canvas;
        const bucket=reads[kind]??=( {count:0,totalMs:0,slowest:[]} );
        bucket.count++;
        bucket.totalMs+=ms;
        if(ms>4)largest(bucket.slowest,{at:Math.round(start),ms:Math.round(ms),
          width:canvas.width,height:canvas.height});
      }
    };
  }
  observe(globalThis.CanvasRenderingContext2D?.prototype,'getImageData','canvas2d');
  observe(globalThis.WebGLRenderingContext?.prototype,'readPixels','webgl1');
  observe(globalThis.WebGL2RenderingContext?.prototype,'readPixels','webgl2');
  window.courtyardSnapshot=()=>{
    const scene=document.querySelector('#plate #scene'), entry=contexts.get(scene);
    let gpu;
    if(entry && /webgl/.test(entry.kind)){
      const gl=entry.ctx, ext=gl.getExtension('WEBGL_debug_renderer_info');
      gpu=String(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)).slice(0,180);
    }
    const button=document.querySelector('[data-command="board.apps"]'), r=button?.getBoundingClientRect();
    const hits=r?document.elementsFromPoint(r.x+r.width/2,r.y+r.height/2).slice(0,4)
      .map(el=>[el.tagName,el.dataset.command??el.id??'']):[];
    return {viewport:[innerWidth,innerHeight,devicePixelRatio],renderer:entry?.kind,gpu,
      raster:scene?[scene.width,scene.height]:null,board:document.querySelector('.command-board')?.dataset.view,
      rect:r?[r.x,r.y,r.width,r.height].map(Math.round):null,hits,gaps,
      readbacks:Object.fromEntries(Object.entries(reads).map(([k,v])=>[k,{...v,totalMs:Math.round(v.totalMs)}]))};
  };
}

function cpuSummary(p) {
  const nodes=new Map(p.nodes.map(n=>[n.id,n])), parents=new Map(), time=new Map();
  for(const n of p.nodes) for(const child of n.children??[]) parents.set(child,n.id);
  for(let i=0;i<p.samples.length;i++){
    const id=p.samples[i];time.set(id,(time.get(id)??0)+p.timeDeltas[i]);
  }
  const name=n=>{
    const f=n.callFrame;
    let path='';
    if(f.url?.startsWith(origin+'/')) path=new URL(f.url).pathname;
    return (f.functionName||'anonymous').slice(0,64)+(path?' '+path+':'+(f.lineNumber+1):'');
  };
  return [...time].sort((a,b)=>b[1]-a[1]).slice(0,12).map(([id,us])=>{
    const n=nodes.get(id), stack=[];
    for(let cur=id;cur && stack.length<5;cur=parents.get(cur)) stack.push(name(nodes.get(cur)));
    const lines=[...(n.positionTicks??[])].sort((a,b)=>b.ticks-a.ticks).slice(0,4);
    return {selfMs:Math.round(us/1000),stack,lines};
  });
}

(async()=>{
  let browser,page,cdp,profiling=false;
  let gathering;
  async function report(){
    if(gathering)return gathering;
    const reports=[];
    if(profiling)reports.push(bounded(cdp.send('Profiler.stop'),12000)
      .then(({profile})=>emit('cpu',{top:cpuSummary(profile)})).catch(()=>emit('cpu',{unavailable:true})));
    if(page)reports.push(snapshot('final state'));
    gathering=Promise.allSettled(reports);
    return gathering;
  }
  const deadline=setTimeout(async()=>{
    process.exitCode=2;emit('diagnostic deadline',{step});
    await report();
    if(browser)await bounded(browser.close(),4000).catch(()=>{});
  },135000);
  const hardLimit=setTimeout(()=>{emit('hard deadline',{step});process.exit(2);},155000);
  async function snapshot(tag){
    try {emit(tag,await bounded(page.evaluate(()=>window.courtyardSnapshot?.()??{}),4500));}
    catch {emit(tag,{unavailable:true});}
  }
  try{
    const expected=process.env.ARCADE_EXPECTED_RELEASE || await (async()=>{
      const res=await fetch(origin+'/map-stream-version.js?diagnostic='+Date.now(),{signal:AbortSignal.timeout(10000),redirect:'error'});
      if(!res.ok)throw Error('version probe failed');
      return /export const version="([0-9a-f]{64})"/.exec(await res.text())?.[1];
    })();
    if(!/^[0-9a-f]{64}$/.test(expected??''))throw Error('invalid expected release');
    step='launch';
    browser=await chromium.launch({headless:true});
    const context=await browser.newContext({viewport:{width:1100,height:760}});
    await context.addInitScript(instrument,process.env.ARCADE_RENDER_PROBE);
    page=await context.newPage();
    page.setDefaultTimeout(20000);
    cdp=await context.newCDPSession(page);
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval',{interval:2000});
    step='homepage';
    const response=await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:25000});
    if(!response?.ok())throw Error('homepage unavailable');
    step='play';
    await page.getByRole('button',{name:'Play MAX! Level Madness',exact:true}).click();
    step='mount';
    await page.waitForFunction(()=>document.querySelector('#plate #scene')?.getClientRects().length,null,{timeout:35000});
    step='document release';
    const release=await bounded(page.evaluate(()=>new Promise(resolve=>{
      const sw=navigator.serviceWorker.controller;
      if(!sw)return resolve(null);
      const ch=new MessageChannel(),timer=setTimeout(()=>{ch.port1.close();resolve(null);},3000);
      ch.port1.onmessage=e=>{clearTimeout(timer);ch.port1.close();resolve(e.data);};
      sw.postMessage('map-stream:document-release',[ch.port2]);
    })),6000);
    emit('release',{expected,actual:/^[0-9a-f]{64}$/.test(release??'')?release:null});
    if(release!==expected)throw Error('document release mismatch');
    await cdp.send('Profiler.start');profiling=true;
    const command=id=>page.locator('[data-command="'+id+'"]:visible').first().click();
    step='jump';await command('play.jump');emit('jump');
    step='minimap';await page.locator('#observationMap:visible').waitFor();
    await snapshot('before apps');
    step='apps';await command('board.apps');emit('apps');
    step='housing';await command('app.housing');
    await page.locator('dialog[open]').getByRole('button',{name:'Claim housing plate'}).waitFor();
    emit('housing opened');
  }catch(err){
    process.exitCode=1;
    const message=String(err?.message??'');
    emit('failure',{step,type:err.name,category:/timeout|timed out|deadline/i.test(message)?'timeout':'failed',
      scrollIntoView:/scrolling into view/i.test(message),stable:/is visible, enabled and stable/.test(message),
      pointerIntercept:/intercepts pointer events/.test(message)});
  }finally{
    clearTimeout(deadline);
    await report();
    if(browser)await bounded(browser.close(),4000).catch(()=>{});
    clearTimeout(hardLimit);
  }
})().catch(()=>{emit('unexpected error',{step});process.exitCode=1;});
