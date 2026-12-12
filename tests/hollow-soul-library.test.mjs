import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createLocalEditionLibrary} from '../local-world/hollow-soul-library.mjs';
import {createEditionConnection} from '../plate/hollow-soul-local.js';
import {createHollowSoulScene} from '../plate/hollow-soul-scene.js';

test('the public cabinet never requests private discovery or binding',async()=>{
  const connection=createEditionConnection({location:{hostname:'backupstrats.com'},send:assert.fail});
  assert.equal(await connection.status(),null);
  await assert.rejects(connection.bind(),/local Windows title/);
});

test('an original profile proof is scoped to this library and sent only during binding',async()=>{
  const calls=[],stored='b'.repeat(64),libraryId='4'.repeat(24);
  const client=createEditionConnection({location:{hostname:'127.0.0.1'},locks:null,
    readProfile:key=>{assert.equal(key,'hollow-soul.direct-seat.v1.'+libraryId);return stored;},
    send:async (url,options)=>{
      calls.push({url,options});return Response.json(url.endsWith('/library')?{libraryId,hasSeat:false}:{});
    }});
  assert.deepEqual(await client.status(),{returning:true});
  const request=await client.bind();
  await request('quiet-station/east',{method:'POST',headers:{'X-Preserve-Player':'1','X-Revision':'3814'}});
  const binding=calls.at(-2),input=calls.at(-1);
  assert.match(binding.url,/^\/api\/hollow-soul\/profile\/[0-9a-f]{64}\/binding$/);
  assert.equal(binding.options.headers['X-Hollow-Soul-Profile'],stored);
  assert.equal(input.url,binding.url.replace('binding','quiet-station/east'));
  assert.deepEqual(input.options.headers,{'X-Preserve-Player':'1','X-Revision':'3814'});
  assert.equal(input.options.body,undefined);
});

// Set this to an extracted original Windows edition library to exercise its
// real authority. Only the code and authored seeds are used. All writes go to tmp.
const donor=process.env.TEST_HOLLOW_SOUL_LIBRARY;
test('the cabinet plays and reopens five separate original journals after an authority restart',
  {skip:!donor,timeout:600000},async()=>{
    const data=await mkdtemp(path.join(tmpdir(),'hs-edition-bridge-'));
    let service,server,game,cookie;
    const env={MAX_HOLLOW_SOUL_LIBRARY:donor,MAX_HOLLOW_SOUL_DATA:data};
    const durable=path.join(data,'hollow-soul');
    const {createCampaignApi}=await import(pathToFileURL(path.join(donor,'campaign-server','server.mjs')).href);
    async function start(original){
      server=createServer((req,res)=>service.handle(req,res));
      await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
      game='http://127.0.0.1:'+server.address().port;
      service=original?createCampaignApi({dataDir:durable,origin:game}):createLocalEditionLibrary({game,root:donor,data,env});
    }
    async function stop(){
      if(server?.listening)await new Promise(resolve=>server.close(resolve));
      await service?.close();
    }
    async function send(url,options={}){
      const headers={...options.headers,...(options.method==='POST'?{origin:game}:{}),...(cookie?{cookie}:{})};
      const response=await fetch(game+url,{...options,headers});
      if(response.headers.has('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];
      return response;
    }
    function cabinet(){
      return createHollowSoulScene({connection:createEditionConnection({send,readProfile:()=>null,locks:null,
        location:{hostname:'127.0.0.1'}})});
    }
    const slots=[['crosswell',0,/counter/i],['waterline',471,/dismount/i],['tinwater',1,/Lio/i],
      ['mill-verge',821,/dismount/i],['quiet-station',3814,/^east$/i]];
    const saved=new Map();
    try{
      await start(true);
      assert.equal((await send('/api/hollow-soul/binding',{method:'POST',body:'{}',headers:{'content-type':'application/json'}})).status,200);
      assert.ok(cookie);
      await stop();await start(false);
      assert.equal((await send('/api/hollow-soul/library')).status,200);
      assert.equal((await fetch(game+'/api/hollow-soul/library',{headers:{origin:'https://backupstrats.com'}})).status,403);
      // Opening imports read the authenticated replay. Unlisted methods and
      // resources must still stop at the local bridge.
      const replayPath='/api/hollow-soul/v47/waterline/api/replay';
      assert.equal((await send(replayPath,{method:'POST',body:'{}'})).status,404);
      assert.equal((await send(replayPath+'-unknown')).status,404);
      const replay=await send(replayPath);
      assert.equal(replay.status,200);
      assert.equal((await replay.json()).actions.length,471);
      const scene=cabinet();
      for(const [slot,revision,action] of slots){
        const preview=await scene.prepareEntrance(slot);
        assert.equal(await scene.open(preview),true,slot);
        const current=scene.getState();
        assert.equal(current.view.revision,revision);
        assert.ok(current.plate.actor.hollowSoulTraveler,slot);
        const control=current.actions.find(a=>action.test(a.label));
        assert.ok(control,slot+' expected action '+current.actions.map(a=>a.label).join(', '));
        assert.equal(await scene.input(control.action),true,slot);
        const {view}=scene.getState();
        assert.equal(view.revision,revision+1,slot);
        saved.set(slot,{revision:view.revision,avatar:view.avatar,mode:view.mode,records:view.records});
        scene.close();
      }
      await stop();await start(false);
      const resumed=cabinet();
      for(const [slot] of slots){
        assert.equal(await resumed.open(slot),true,slot);
        const {view}=resumed.getState();
        assert.deepEqual({revision:view.revision,avatar:view.avatar,mode:view.mode,records:view.records},saved.get(slot),slot);
        resumed.close();
      }
    }finally{await stop();await rm(data,{recursive:true,force:true});}
  });
