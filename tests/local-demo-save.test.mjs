import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDemoSave} from '../plate/local-demo-save.js';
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

test('selecting Local play on the public title saves to the local installation without joining a server or reloading',async()=>{
  const db=service(),browser=device('https://backupstrats.com');
  browser.localStorage.setItem('max.sandbox.v1.seed','224');
  const save=createLocalDemoSave(browser,db.call);
  await save.initialize();
  assert.equal(db.reads,0);
  await save.enterDemo();
  assert.equal(db.reads,1);
  assert.equal(db.current.revision,'1');
  assert.equal(save.enabled,true);
  const offline=createLocalDemoSave(device('https://backupstrats.com'),()=>{throw Error('No launcher');});
  await offline.enterDemo();
  assert.equal(offline.canEnable,true);
  assert.match(offline.status,/in this browser/);
});
