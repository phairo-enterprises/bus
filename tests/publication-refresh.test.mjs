import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import {setImmediate as turn} from 'node:timers/promises';

const from=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const boot=await from('map-bootstrap.js'),worker=(await from('map-stream-worker.js')).replace(/^import .+$/m,'');
const origin='https://example.test';
const sha=v=>createHash('sha256').update(v).digest('hex');
const tag=v=>'sha256-'+Buffer.from(sha(v),'hex').toString('base64');
function deployed(name){
  const stamp=sha(name).slice(0,12);
  const src={'/index.html':'<body data-title-build="'+stamp+'">'+name+'</body>',
    '/plate/index.html':'<main data-title-build="'+stamp+'">'+name+'</main>',
    '/command-board.js':name+' keys'};
  const files=Object.fromEntries(Object.entries(src).map(([k,b])=>[k,{bytes:b.length,integrity:tag(b)}]));
  const manifest=JSON.stringify({files,startup:Object.keys(files)})+'\n',release=sha(manifest);
  const marker='export const version="'+release+'";\nexport const titleBuild="'+stamp+'";';
  return {release,stamp,src:{...src,'/':src['/index.html'],'/map-stream-worker.js':'const version="'+release+'";',
    '/map-stream-manifest.json':manifest,'/map-stream-version.js':marker},cache:[manifest,...Object.values(src)]};
}
const one=deployed('first'),two=deployed('second');
const address=v=>origin+'/.plate-content/'+encodeURIComponent(tag(v));

function mounted(revision,site,bare=false){
  const events={},ports=[],cache=new Set(revision.cache.map(address));
  const marker=address(revision.cache[0])+'?offline';cache.add(marker);
  const self={location:new URL('/map-stream-worker.js'+(bare?'':'?release='+revision.release),origin),
    addEventListener:(name,fn)=>events[name]=fn};
  const src=worker.replace(/^const version=.+;$/m,'const version="'+revision.release+'";');
  runInNewContext(src,{self,URL,crypto,atob,btoa,fetch:site.fetch,AbortSignal,Response,TextDecoder,TextEncoder,
    caches:{open:async()=>({keys:async()=>[...cache].map(url=>({url})),
      match:async key=>key===marker&&cache.has(key)?new Response('complete'):null})},
    cacheAddress:key=>origin+'/.plate-content/'+encodeURIComponent(key),assetCache:'assets'});
  const source={id:'client',type:'window',frameType:'top-level',url:origin+'/'};
  function send(data,port,from=source){
    return new Promise((resolve,reject)=>{
      let valid=false;
      events.message({data,source:from,ports:[port],waitUntil(p){valid=true;p.then(resolve,reject);}});
      if(!valid)resolve(false);
    });
  }
  return {scriptURL:self.location.href,state:'activated',cache,marker,
    postMessage(data,channels=[]){
      if(data==='map-stream:prepare-offline')return;
      ports.push(send(data,channels[0]));
    },
    async proof(release,from=source){
      let received;
      await send({type:'map-stream:confirm-publication',release},{postMessage:v=>received=v},from);
      return received;
    }};
}

function publish(){
  const requested=[];
  const site={requested,files:{...one.src},fetch:async(url,options)=>{
    url=new URL(url);
    assert.equal(url.origin,origin);assert.equal(options.cache,'no-store');assert.equal(options.redirect,'error');
    if(url.pathname==='/')assert.equal(url.search,'');else assert.ok(url.searchParams.has('release-check'));
    requested.push(url.pathname);
    const data=site.files[url.pathname];
    return new Response(data??'',{status:data===undefined?404:200});
  }};
  return site;
}

test('the public entry, mounted game, manifest and durable startup must all agree',async()=>{
  const site=publish(),active=mounted(two,site),old=mounted(one,site);
  const prove=()=>active.proof(two.release);
  assert.equal(await prove(),false);
  for(const missing of ['/map-stream-manifest.json','/','/plate/index.html']){
    site.files={...two.src,[missing]:one.src[missing]};
    assert.equal(await prove(),false,missing);
  }
  site.files={...two.src,'/map-stream-worker.js':one.src['/map-stream-worker.js']};
  assert.equal(await old.proof(two.release),false);
  site.files={...two.src};
  assert.equal(await old.proof(two.release),two.stamp);
  active.cache.delete(address(two.src['/command-board.js']));
  assert.equal(await prove(),false);
  active.cache.add(address(two.src['/command-board.js']));
  active.cache.delete(active.marker);assert.equal(await prove(),false);
  active.cache.add(active.marker);assert.equal(await prove(),two.stamp);
  const before=site.requested.length;
  for(const url of [origin+'/plate/?view=program','https://other.test/']){
    assert.equal(await active.proof(two.release,{url,type:'window'}),undefined);
  }
  assert.equal(site.requested.length,before);
});

async function visit(site=publish(),previous=mounted(one,site),next=mounted(two,site),firstFallback=false){
  const events=new Map(),handlers=()=>({addEventListener:(k,f)=>events.set(k,f)});
  const store=new Map(),player={hidden:true},classes=new Set(),timeouts=new Map(),registered=[];
  let reloads=0,mount=null;
  const service={...handlers(),controller:firstFallback?null:previous,
    getRegistration:async()=>service.controller?{active:service.controller}:undefined,register:async url=>{
      registered.push(url);
      if(!service.controller){
        assert.equal(url,origin+'/map-stream-worker.js');
        service.controller=previous;
        return {active:previous};
      }
      assert.equal(new URL(url).searchParams.get('release'),two.release);
      service.controller=next;
      events.get('controllerchange')();
      return {active:next};
    }};
  const document={...handlers(),hidden:false,readyState:'complete',documentElement:{dataset:{}},
    body:{dataset:{titleBuild:firstFallback?two.stamp:one.stamp},classList:{contains:q=>classes.has(q)}},
    getElementById:id=>id==='game-player'?player:id==='plate'?mount:null};
  const location={origin,href:origin+'/',pathname:'/',protocol:'https:',reload(){reloads++;}};
  const page={...handlers(),document,location,navigator:{serviceWorker:service,onLine:true},
    sessionStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
    localStorage:{getItem:()=>null},fetch:site.fetch,isSecureContext:true,URL,crypto,MessageChannel,AbortController,
    setTimeout(fn,ms){
      if([1500,5000,15000].includes(ms)){timeouts.set(fn,ms);return fn;}
      return setTimeout(fn,ms);
    },clearTimeout(key){if(!timeouts.delete(key))clearTimeout(key);}};
  runInNewContext(boot,page);await page.mapStreamReady;
  const emit=(kind,event={})=>events.get(kind)(event);
  const ding=(extra={})=>emit('message',{origin,isTrusted:true,source:next,data:{type:'map-stream:installed',release:two.release},...extra});
  return {site,player,classes,document,emit,ding,registered,previous,next,service,store,navigator:page.navigator,
    set mount(value){mount=value;},get reloads(){return reloads;},get timers(){return timeouts.size;},
    retry(){const fn=timeouts.keys().next().value;timeouts.delete(fn);fn();}};
}

for(const wake of ['online','visibilitychange']){
  test('a worker installed without a release query follows a verified deployment on '+wake,async t=>{
    const site=publish(),previous=mounted(one,site,true);
    const v=await visit(site,previous);
    assert.equal(v.registered.length,0);
    const atBoot=site.requested.length;
    v.navigator.onLine=false;v.emit(wake);await turn();
    assert.equal(site.requested.length,atBoot);
    v.navigator.onLine=true;v.emit(wake);
    await t.waitFor(()=>assert.equal(site.requested.length,atBoot+1));
    assert.equal(v.timers,0);assert.equal(v.reloads,0);
    v.player.hidden=false;v.classes.add('playing');site.files=two.src;v.emit(wake);
    v.player.hidden=true;v.classes.clear();v.mount={canRefreshGame:()=>false};v.emit('shellstatechange');
    await turn();assert.equal(site.requested.length,atBoot+1);
    v.mount=null;v.emit(wake);v.emit(wake);
    await t.waitFor(()=>assert.equal(v.reloads,1));
    v.ding();v.emit('online');await turn();
    assert.equal(v.reloads,1);assert.equal(v.registered.length,1);
    assert.equal(v.store.get('map-stream:applied'),two.release);
    assert.equal(v.timers,0);
  });
}

// The current root can open before the version marker is available.
// A cached fallback worker may then pin that tab to the previous game.
async function firstInstall(answer){
  const site=publish(),old=mounted(one,site,true),active=mounted(two,site);
  site.files={...two.src,'/map-stream-version.js':''};
  const post=active.postMessage;
  active.postMessage=(data,ports)=>{
    if(data==='map-stream:document-release')return answer(ports[0]);
    post(data,ports);
  };
  const v=await visit(site,old,active,true);
  assert.equal(v.service.controller,old);assert.equal(v.reloads,0);
  site.files=two.src;v.emit('online');
  return v;
}

test('a current first title pinned by the bare fallback switches the game once at a safe exit',async t=>{
  let port;
  const v=await firstInstall(p=>port=p);
  await t.waitFor(()=>assert.ok(port));
  v.player.hidden=false;port.postMessage(one.release);port=null;
  await turn();await turn();assert.equal(v.reloads,0);
  v.player.hidden=true;v.emit('shellstatechange');
  await t.waitFor(()=>assert.ok(port));port.postMessage(one.release);
  await t.waitFor(()=>assert.equal(v.reloads,1));
  v.ding();v.emit('online');await turn();
  assert.equal(v.reloads,1);assert.equal(v.registered.length,2);
  assert.equal(v.store.get('map-stream:applied'),two.release);
});

test('a matching or unconfirmed game behind a current first title cannot trigger a reload',async t=>{
  for(const pin of [two.release,null,'invalid']){
    let replies=0;
    const v=await firstInstall(port=>{replies++;port.postMessage(pin);});
    await t.waitFor(()=>assert.ok(replies));
    await turn();await turn();
    assert.equal(v.reloads,0);assert.equal(v.timers,0);
    assert.equal(v.store.has('map-stream:applied'),false);
  }
});

test('a replacement before the first bare-worker wake never registers the old deployment',async t=>{
  const site=publish(),v=await visit(site,mounted(one,site,true));
  v.service.controller=v.next;v.ding();
  await t.waitFor(()=>assert.equal(v.timers,1));
  assert.equal(v.registered.length,0);assert.equal(v.reloads,0);
  site.files=two.src;v.retry();await t.waitFor(()=>assert.equal(v.reloads,1));
  assert.equal(v.registered.length,0);
});

test('only the same bare controller can answer for its release',async t=>{
  const site=publish(),previous=mounted(one,site,true);
  const v=await visit(site,previous),atBoot=site.requested.length;
  site.files=two.src;
  let reply;
  previous.postMessage=(message,[port])=>{
    assert.equal(message,'map-stream:release');reply=value=>port.postMessage(value);
  };
  v.emit('online');assert.ok(reply);reply('invalid');await turn();await turn();
  assert.equal(site.requested.length,atBoot);assert.equal(v.timers,0);
  reply=null;v.emit('online');await t.waitFor(()=>assert.ok(reply));
  v.service.controller={scriptURL:origin+'/other.js',postMessage:()=>assert.fail('unrelated worker')};
  reply(one.release);await turn();await turn();
  v.emit('online');await turn();
  assert.equal(site.requested.length,atBoot);assert.equal(v.timers,0);
  assert.equal(v.registered.length,0);assert.equal(v.reloads,0);
});

test('an early completion waits for propagation and duplicate or stale events never reload twice',async t=>{
  const v=await visit(),n=v.site.requested.length;
  v.ding();assert.equal(v.site.requested.length,n);
  v.service.controller=v.next;
  v.ding({isTrusted:false});v.ding({origin:'https://other.test'});v.ding({source:v.previous});
  v.ding({data:{type:'map-stream:installed',release:one.release}});
  assert.equal(v.site.requested.length,n);
  v.ding();v.ding();await t.waitFor(()=>assert.equal(v.timers,1));
  assert.equal(v.reloads,0);
  v.site.files={...two.src,'/plate/index.html':one.src['/plate/index.html']};
  v.retry();await t.waitFor(()=>assert.equal(v.timers,1));assert.equal(v.reloads,0);
  v.site.files=two.src;
  v.retry();await t.waitFor(()=>assert.equal(v.reloads,1));
  v.ding();v.emit('controllerchange');v.emit('visibilitychange');await turn();
  assert.equal(v.reloads,1);assert.equal(v.timers,0);
  assert.equal(v.store.get('map-stream:applied'),two.release);
});

test('play, editing, a connected body and a hidden phone defer installation until a safe boundary',async t=>{
  const v=await visit();v.site.files=two.src;
  v.player.hidden=false;v.classes.add('playing');v.emit('online');
  v.player.hidden=true;v.classes.clear();v.classes.add('loading-game');v.emit('shellstatechange');
  v.classes.clear();v.document.activeElement={closest:()=>true};v.emit('shellstatechange');
  v.document.activeElement=null;v.mount={canRefreshGame:()=>false};v.emit('shellstatechange');
  v.mount=null;v.document.hidden=true;v.emit('visibilitychange');
  await turn();assert.equal(v.reloads,0);assert.equal(v.registered.length,0);
  v.document.hidden=false;v.emit('visibilitychange');
  await t.waitFor(()=>assert.equal(v.reloads,1));
  assert.equal(v.registered.length,1);assert.equal(v.timers,0);
});

test('an install completed during play waits for the clean title, even after returning from background',async t=>{
  const v=await visit(),before=v.site.requested.length;
  v.player.hidden=false;v.classes.add('playing');
  v.site.files=two.src;v.service.controller=v.next;v.ding();v.emit('controllerchange');
  v.emit('visibilitychange');v.emit('pageshow',{persisted:true});await turn();
  assert.equal(v.site.requested.length,before);assert.equal(v.reloads,0);
  v.classes.clear();v.player.hidden=true;v.mount={canRefreshGame:()=>false};
  v.emit('shellstatechange');await turn();assert.equal(v.reloads,0);
  v.mount={canRefreshGame:()=>true};v.emit('shellstatechange');
  await t.waitFor(()=>assert.equal(v.reloads,1));assert.equal(v.registered.length,0);
});

test('a deployment that stays incomplete stops after one bounded propagation window',async t=>{
  const v=await visit();
  v.site.files={...two.src,'/':one.src['/']};
  v.emit('online');
  for(let i=0;i<3;i++){
    await t.waitFor(()=>assert.equal(v.timers,1));
    v.retry();
  }
  await t.waitFor(()=>assert.equal(v.site.requested.filter(url=>url==='/').length,4));
  await turn();await turn();
  assert.equal(v.registered.length,0);assert.equal(v.reloads,0);assert.equal(v.timers,0);
  v.site.files=two.src;v.emit('pageshow',{persisted:true});
  await t.waitFor(()=>assert.equal(v.reloads,1));assert.equal(v.registered.length,1);
});

test('a second completion for an already applied build never reloads the same tab',async t=>{
  const v=await visit();
  v.store.set('map-stream:applied',two.release);
  v.site.files=two.src;v.service.controller=v.next;v.ding();
  await t.waitFor(()=>assert.ok(v.site.requested.includes('/')));
  await turn();await turn();assert.equal(v.reloads,0);assert.equal(v.timers,0);
});

test('two open titles share a completed worker, then refresh independently at their own safe exits',async t=>{
  const site=publish(),old=mounted(one,site),installed=mounted(two,site);
  const idle=await visit(site,old,installed),race=await visit(site,old,installed);
  race.player.hidden=false;race.classes.add('playing');
  for(const page of [idle,race]){
    page.service.controller=installed;page.ding();
  }
  await t.waitFor(()=>assert.equal(idle.timers,1));
  assert.equal(race.timers,0);
  site.files=two.src;
  idle.retry();await t.waitFor(()=>assert.equal(idle.reloads,1));
  assert.equal(race.reloads,0);
  idle.ding();race.ding();race.emit('controllerchange');
  assert.equal(race.reloads,0);
  race.player.hidden=true;race.classes.clear();
  race.navigator.onLine=false;race.emit('shellstatechange');await turn();
  assert.equal(race.reloads,0);
  race.navigator.onLine=true;race.emit('online');
  await t.waitFor(()=>assert.equal(race.reloads,1));
  for(const page of [idle,race]){
    page.ding();page.ding({source:old});page.emit('visibilitychange');
    assert.equal(page.reloads,1);assert.equal(page.registered.length,0);
    assert.equal(page.store.get('map-stream:applied'),two.release);
  }
});

test('the mounted exit distinguishes the parked origin from a live seat, edits and unsaved movement',async()=>{
  const ui=await from('plate/plate-ui.js');
  const state={mapId:'backup-strats',map:{}};
  const context={root:{hidden:true},entryVisit:null,panel:{open:false},commandBoard:{},lessonOpen:false,
    savedSceneHolds:new Set(),ratLens:{},reviveActive:()=>false,transfer:null,raceSpectator:false,
    courtyardTour:null,cardTable:null,laVisit:null,laRequest:null,demoSave:{},rememberLocalPlayer:false,
    world:{live:()=>false,playerName:'Ria',recorder:{},jungle:{},status:()=>({mode:'local'}),canCapture:()=>true},
    game:{getState:()=>state,playerSavePositionKey:()=>'parked'},entrancePosition:'parked',
    hubId:state.mapId,choosingEntry:false};
  const check=runInNewContext('('+ui.slice(ui.indexOf('function canRefreshGame(){'),
    ui.indexOf('if(publicEntry)root.canRefreshGame='))+')',context);
  assert.equal(check(),false);
  context.ratLens=null;assert.equal(check(),true);
  context.world.jungle.reservedOrRacing=true;assert.equal(check(),false);context.world.jungle.reservedOrRacing=false;
  context.commandBoard.editing=true;assert.equal(check(),false);context.commandBoard.editing=false;
  context.world.live=()=>true;assert.equal(check(),false);context.world.live=()=>false;
  context.entrancePosition='elsewhere';assert.equal(check(),false);
  context.choosingEntry=true;context.world.playerName=null;assert.equal(check(),true);
  context.savedSceneHolds.add('write');assert.equal(check(),false);
});
