import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDemoSave,localPlayerKey} from '../plate/local-demo-save.js';
import {acceptAndroidPort} from '../plate/live-car.js';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createPlateGame} from '../plate/plate-runtime.js';

function device(origin='http://127.0.0.1:3181'){
  const rows=new Map();
  const storage={get length(){return rows.size;},key:i=>[...rows.keys()][i],
    getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
  return {location:{origin,search:''},localStorage:storage};
}
function service(){
  let current={revision:'0',checkpoint:''},reads=0;
  return {async call(revision,checkpoint){
    if(!checkpoint){reads++;return current;}
    if(revision!==current.revision)return {...current,conflict:true};
    current={revision:String(Number(revision)+1),checkpoint};
    return current;
  },get current(){return current;},get reads(){return reads;}};
}

test('a terminal player retry remains bounded by the original writer and saved position',()=>{
  for(const failure of ['once','persistent','other save','yield','online','held','lost readback']){
    const browser=device(),storage=browser.localStorage;
    Object.assign(browser,{setInterval(){return 1;},addEventListener(){},document:{addEventListener(){}}});
    const save=createLocalDemoSave(browser,()=>assert.fail('No database request'));
    const warnings=[];
    let held=false,refresh,checkpoint,tick=1,attempts=0,unreadable=false;
    const sandbox={online:false,housing:{canAdvance:true},onSavePlayer(fn){checkpoint=fn;}};
    save.start(sandbox,prior=>{refresh=save.retainPlayer({tick},prior);},()=>!held,text=>warnings.push(text));
    checkpoint();tick=2;
    const set=storage.setItem,get=storage.getItem;
    storage.getItem=key=>{
      if(unreadable && key===localPlayerKey){unreadable=false;throw Error('Transient read failure');}
      return get(key);
    };
    storage.setItem=(key,text)=>{
      assert.equal(key,localPlayerKey);
      attempts++;
      if(failure==='persistent')throw new DOMException('Full','QuotaExceededError');
      if(attempts>1)return set(key,text);
      if(failure==='lost readback'){set(key,text);unreadable=true;}
      if(failure==='other save')set(key,'{"tick":9}');
      if(failure==='yield')sandbox.housing.canAdvance=false;
      if(failure==='online')sandbox.online=true;
      if(failure==='held')held=true;
    };
    refresh();
    assert.equal(attempts,['once','persistent'].includes(failure)?2:1,failure);
    const expected=failure==='other save'?9:['once','lost readback'].includes(failure)?2:1;
    assert.equal(JSON.parse(storage.getItem(localPlayerKey)).tick,expected,failure);
    if(expected===2)assert.equal(warnings.length,0);
    if(failure==='persistent')assert.equal(warnings.length,1);
  }
});

test('a terminal refresh requires the same saved bytes and the active local writer',()=>{
  const browser=device(),storage=browser.localStorage;
  Object.assign(browser,{setInterval(){return 1;},addEventListener(){},document:{addEventListener(){}}});
  const save=createLocalDemoSave(browser,()=>assert.fail('No database request'));
  let held=false,calls=0,refresh,checkpoint;
  const sandbox={online:false,housing:{canAdvance:true},onSavePlayer(fn){checkpoint=fn;}};
  save.start(sandbox,prior=>{refresh=save.retainPlayer({tick:++calls},prior);},()=>!held);
  checkpoint();
  const initial=refresh;
  held=true;initial();held=false;
  sandbox.online=true;initial();sandbox.online=false;
  sandbox.housing.canAdvance=false;initial();sandbox.housing.canAdvance=true;
  assert.equal(calls,1);
  initial();
  assert.equal(calls,2);
  initial();
  assert.equal(calls,2);
  storage.setItem(localPlayerKey,'{"tick":5}');
  refresh();
  assert.equal(save.retainPlayer({tick:4},'{"tick":2}'),undefined);
  assert.equal(storage.getItem(localPlayerKey),'{"tick":5}');
  storage.removeItem(localPlayerKey);
  refresh();
  assert.equal(storage.getItem(localPlayerKey),null);
  assert.equal(calls,2);
});

test('an edit saved after the desktop restore started survives the pending database reply',async()=>{
  const db=service(),first=device(),other=device(),key='max.tectonic-workshop.v1';
  first.localStorage.setItem(key,JSON.stringify({active:'host'}));
  await createLocalDemoSave(first,db.call).initialize();
  const changed=JSON.stringify({active:'fresh'}),locks=[];
  other.navigator={locks:{request:async(name,run)=>{locks.push(name);return run();}}};
  const reload=createLocalDemoSave(other,async(...args)=>{
    other.localStorage.setItem(key,changed);
    return db.call(...args);
  });
  await reload.initialize();
  assert.equal(other.localStorage.getItem(key),changed);
  assert.equal(reload.conflict,true);
  assert.deepEqual(locks,['max.local-demo.checkpoint',key]);
  assert.equal(db.current.revision,'1');
});

test('the same native installation restores its working demo in a fresh browser before residents spawn',async()=>{
  const db=service(),first=device(),fresh=device(),source=createLocalDemoSave(first,db.call);
  first.localStorage.setItem('max.sandbox.v1.seed','318');
  first.localStorage.setItem('max.spacetime.identity.v1:another-host','private-credential');
  await source.initialize();
  const sandbox=createWorldSandbox(first),game=createPlateGame(null),{map,actor}=game.start({mode:'play'});
  try{
    sandbox.housing.attach(map);sandbox.population.view(map,actor);
    sandbox.population.elapsed(108000);
    await new Promise(done=>setImmediate(done));
    sandbox.step(map,null,256);
    sandbox.population.checkpoint();sandbox.mobile.checkpoint();sandbox.housing.checkpoint();
    await source.flush();
    assert.ok(sandbox.population.market().purchases>0);
    const restored=createLocalDemoSave(fresh,db.call);
    await restored.initialize();
    const reopened=createWorldSandbox(fresh);
    try{
      assert.equal(reopened.population.counts().bots,1000);
      assert.equal(reopened.population.counts().people,100);
      assert.deepEqual(reopened.population.market(),sandbox.population.market());
      assert.equal(reopened.population.counts().clock,sandbox.population.counts().clock);
      assert.equal(fresh.localStorage.getItem('max.sandbox.housing.v1'),first.localStorage.getItem('max.sandbox.housing.v1'));
      assert.equal(fresh.localStorage.getItem('max.spacetime.identity.v1:another-host'),null);
    }finally{reopened.housing.destroy();}
  }finally{sandbox.housing.destroy();game.destroy();}
});

test('local demo reconnect preserves newer browser progress after the database accepted an unacknowledged save',async()=>{
  const db=service(),browser=device(),key='max.sandbox.v1.clock';
  let lose=false;
  const save=createLocalDemoSave(browser,async(revision,value)=>{
    const result=await db.call(revision,value);
    if(lose&&value){lose=false;throw Error('Connection lost');}
    return result;
  });
  browser.localStorage.setItem(key,'4');await save.initialize();
  browser.localStorage.setItem(key,'8');lose=true;await save.flush();
  browser.localStorage.setItem(key,'12');await save.flush();
  assert.equal(save.conflict,false);
  const fresh=device();await createLocalDemoSave(fresh,db.call).initialize();
  assert.equal(fresh.localStorage.getItem(key),'12');
  const competing=device();competing.localStorage.setItem(key,'31');
  const other=createLocalDemoSave(competing,db.call);await other.initialize();
  assert.equal(other.conflict,true);assert.equal(competing.localStorage.getItem(key),'31');
});

test('a saved recording larger than the wire limit reopens exactly and ordinary web play stays offline',async()=>{
  const db=service(),browser=device(),fresh=device(),web=device('https://backupstrats.com');
  const text=JSON.stringify({tape:Array(400000).fill([0,2,0])});
  browser.localStorage.setItem('wf-local-save-v1',text);
  await createLocalDemoSave(browser,db.call).initialize();
  assert.ok(db.current.checkpoint.startsWith('gz1:'));
  await createLocalDemoSave(fresh,db.call).initialize();
  assert.equal(fresh.localStorage.getItem('wf-local-save-v1'),text);
  const reads=db.reads;
  await createLocalDemoSave(web,db.call).initialize();
  assert.equal(db.reads,reads);
});

test('selecting Local play with a granted loopback permission saves without reloading',async()=>{
  const db=service(),browser=device('https://backupstrats.com');
  browser.navigator={permissions:{async query({name}){assert.equal(name,'loopback-network');return {state:'granted'};}}};
  browser.localStorage.setItem('max.sandbox.v1.seed','224');
  const save=createLocalDemoSave(browser,db.call);
  await save.initialize();
  assert.equal(db.reads,0);
  await save.enterDemo();
  assert.equal(db.reads,1);
  assert.equal(db.current.revision,'1');
  assert.equal(save.enabled,true);
  const offlineBrowser=device('https://backupstrats.com');
  offlineBrowser.navigator=browser.navigator;
  const offline=createLocalDemoSave(offlineBrowser,()=>{throw Error('No launcher');});
  await offline.enterDemo();
  assert.equal(offline.canEnable,true);
  assert.match(offline.status,/in this browser/);
});

test('fresh public menus stay local until the player explicitly connects a database',async()=>{
  for(const permission of ['prompt','denied','unsupported','absent']){
    const browser=device('https://backupstrats.com'),db=service();
    if(permission!=='absent')browser.navigator={permissions:{async query(){
      if(permission==='unsupported')throw new TypeError('Unknown permission');
      return {state:permission};
    }}};
    const fresh=createLocalDemoSave(browser,db.call);
    await fresh.initialize();
    await fresh.enterDemo();
    assert.equal(db.reads,0);
    assert.equal(fresh.canEnable,true);
    let reloads=0;browser.location.reload=()=>reloads++;
    fresh.enable();
    assert.equal(reloads,1);
    const connected=createLocalDemoSave(browser,db.call);
    await connected.initialize();await connected.enterDemo();
    assert.equal(db.reads,1);
    assert.equal(connected.enabled,true);
  }
  const launcher=device('https://backupstrats.com'),db=service();
  launcher.location.search='?local-world=1';
  await createLocalDemoSave(launcher,db.call).initialize();
  assert.equal(db.reads,1);
});

test('an existing hosted native checkpoint resumes without opting into the local server',async()=>{
  const key='max.local-demo.player-scene.v1';
  for(const target of ['desktop','phone','fresh','site','frame']){
    const browser=device('https://backupstrats.com'),db=service();
    browser.top=target==='frame'?{}:browser;
    browser.location.pathname='/';
    if(target==='phone')browser.maxAndroid={};
    else if(target!=='site')browser.location.hash='#max-desktop=0';
    if(target!=='fresh')browser.localStorage.setItem(key,JSON.stringify({tick:5}));
    let checkpoint;
    Object.assign(browser,{setInterval(){return 1;},addEventListener(){},document:{addEventListener(){}}});
    const save=createLocalDemoSave(browser,db.call);
    await save.initialize();
    save.start({onSavePlayer(fn){checkpoint=fn;}},()=>save.retainPlayer({tick:6}));
    const continuing=['desktop','phone'].includes(target);
    assert.equal(save.enabled,false);
    assert.equal(save.canCheckpoint,continuing);
    assert.equal(Boolean(checkpoint),continuing);
    assert.equal(browser.localStorage.getItem(key),target==='fresh'?null:'{"tick":5}');
    checkpoint?.();
    await save.flush();
    assert.equal(db.reads,0);
    assert.equal(browser.localStorage.getItem('max.local-demo.enabled.v1'),null);
    if(continuing)assert.equal(browser.localStorage.getItem(key),'{"tick":6}');
  }
});

test('a late Android port restores local progress once, without local-server opt-in or implicit writes',async()=>{
  for(const timing of ['before start','after start','deleted','fresh','disabled storage']){
    let timers=0,subscriptions=0,checkpoint;
    const db=service(),browser=Object.assign(new EventTarget(),device('https://backupstrats.com'),{
      document:new EventTarget(),setInterval(){return ++timers;}
    });
    browser.top=browser;
    browser.location.pathname='/';
    const original='{"tick":5}';
    if(timing!=='fresh')browser.localStorage.setItem(localPlayerKey,original);
    const save=createLocalDemoSave(browser,db.call);
    await save.initialize();
    const start=()=>save.start({onSavePlayer(fn){subscriptions++;checkpoint=fn;}},()=>save.retainPlayer({tick:6}));
    if(timing!=='before start')start();
    if(timing==='deleted')browser.localStorage.removeItem(localPlayerKey);
    const getItem=browser.localStorage.getItem;
    if(timing==='disabled storage')browser.localStorage.getItem=()=>{throw Error('unavailable');};
    const offer={isTrusted:true,source:null,data:'max.android.v1',ports:[{postMessage(){}}]};
    assert.equal(acceptAndroidPort(browser,{...offer,isTrusted:false}),false);
    browser.dispatchEvent(new Event('max-android-ready'));
    assert.equal(save.canCheckpoint,false);
    assert.equal(save.pendingCheckpoint,timing!=='fresh');
    assert.equal(timers,0);
    assert.equal(acceptAndroidPort(browser,offer),true);
    if(timing==='before start')start();
    assert.equal(acceptAndroidPort(browser,offer),false);
    const resumes=timing==='before start' || timing==='after start';
    assert.equal(save.canCheckpoint,resumes,timing);
    assert.equal(save.pendingCheckpoint,false);
    assert.equal(save.enabled,false);
    assert.equal(timers,Number(resumes));
    assert.equal(subscriptions,Number(resumes));
    assert.equal(getItem(localPlayerKey),['fresh','deleted'].includes(timing)?null:original);
    checkpoint?.();
    await save.flush();
    if(resumes)assert.equal(getItem(localPlayerKey),'{"tick":6}');
    assert.equal(getItem('max.local-demo.enabled.v1'),null);
    assert.equal(db.reads,0);
  }
});
