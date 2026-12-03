import assert from 'node:assert/strict';
import {randomFillSync} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {setTimeout as delay} from 'node:timers/promises';
import test from 'node:test';
import {createWorldSandbox} from '../plate/world-sandbox.js';
import {createPlateGame} from '../plate/plate-runtime.js';
import {loadMapChunk} from '../plate/map-stream.js';
import {TERRAIN_CHUNKS} from '../plate/courtyard-catalog.js';

test('the local HTTP game streams verified courtyard terrain and accepts movement without secure APIs',async t=>{
  const files=new Set(Object.values(TERRAIN_CHUNKS).map(tile=>tile.url));
  const requested=new Set();
  let corrupt=false;
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,'http://device').pathname;
    if(!files.has(path)){res.writeHead(404).end();return;}
    requested.add(path);
    const body=await readFile(new URL('..'+path,import.meta.url));
    res.end(corrupt ? Buffer.concat([body,Buffer.from(' ')]) : body);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>{server.closeAllConnections();return new Promise(resolve=>server.close(resolve));});
  const storage=new Map();
  const device={location:new URL('http://127.0.0.1:'+server.address().port),navigator:{},
    isSecureContext:false,crypto:{getRandomValues:randomFillSync},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},caches:undefined};
  for(const [key,value] of Object.entries({...device,window:device})){
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>descriptor?Object.defineProperty(globalThis,key,descriptor):delete globalThis[key]);
  }
  const sandbox=createWorldSandbox(device);
  const game=createPlateGame(null,{stepSandbox:sandbox.step});
  t.after(()=>{game.destroy();sandbox.housing.destroy();});
  assert.equal(game.start({mode:'demo'}).mapId,'backup-strats');
  game.takeControl();
  game.press('forward');
  const start=game.getState().actor;
  const deadline=Date.now()+5000;
  while(!game.getState().tick && Date.now()<deadline){
    game.step();
    await delay(5);
  }
  assert.ok(game.getState().tick>0,'terrain must admit simulation ticks');
  game.step(12);
  const finish=game.getState();
  assert.equal(finish.mode,'play');
  assert.ok(finish.actor.x!==start.x || finish.actor.z!==start.z);
  assert.ok(requested.size>0 && requested.size<files.size);
  const sample=Object.values(TERRAIN_CHUNKS).find(tile=>requested.has(tile.url));
  corrupt=true;
  await assert.rejects(loadMapChunk(sample,true));
});
