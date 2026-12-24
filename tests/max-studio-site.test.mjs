import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import edge from '../edge/first-party.mjs';
import {studioServer} from '../local-world/level-one.mjs';
import {openLevelRevisions} from '../local-world/level-revisions.mjs';
import {joinLevelOne} from '../plate/live-level.js';
import {createPlateGame,PLATE_DEVICES} from '../plate/plate-runtime.js';
import {createPieceLibrary} from '../plate/plate-workshop.js';
import {sharedJungleWorld} from '../plate/shared-jungle-world.js';
import {arrivalBank} from '../plate/arrival-cabinets.js';

test('MAX Studio website seats, Atlas draft, manual collision, staged Undo and journal',async t=>{
  const state=mkdtempSync(join(tmpdir(),'max-studio-'));
  const key=()=>randomBytes(32).toString('hex');
  const env={STUDIO_EDITOR:key(),STUDIO_PLAYER:key(),STUDIO_KEY:key(),STUDIO_ORIGIN:'https://upstream.invalid'};
  const server=studioServer(state,env.STUDIO_KEY);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='https://backupstrats.com',path='/api/world/level-one/';
  const real=globalThis.fetch,clients=[],notices=[];
  t.after(async()=>{
    for(const c of clients){c.live.leave();c.game.destroy();}
    await wait(80);
    globalThis.fetch=real;
    delete globalThis.addEventListener;
    server.close();
    rmSync(state,{recursive:true,force:true});
  });
  const post=(op,cookie='',body='',type='application/json')=>edge.fetch(new Request(origin+path+op,{
    method:'POST',headers:{cookie,origin,'content-type':type,'content-length':String(Buffer.byteLength(body))},body}),env);
  async function enroll(code,role){
    const r=await post('visit','','code='+code,'application/x-www-form-urlencoded');
    assert.equal(r.status,303);
    assert.equal(r.headers.get('location'),'/');
    const cookie=r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
    assert.equal((await (await post('session',cookie)).json()).role,role);
    return cookie;
  }
  assert.equal((await post('session','__Host-max-level=1')).status,403);
  const cookies={editor:await enroll(env.STUDIO_EDITOR,'editor'),player:await enroll(env.STUDIO_PLAYER,'player')};
  globalThis.fetch=async(input,init)=>{
    if(input instanceof Request){
      assert.equal(input.url,env.STUDIO_ORIGIN+'/sync');
      assert.equal(input.headers.has('cookie'),false);
      return real('http://127.0.0.1:'+server.address().port+'/sync',{method:'POST',headers:input.headers,body:await input.text()});
    }
    assert.equal(input,path+'sync');
    return post('sync',cookies[JSON.parse(init.body).role],init.body);
  };
  for(const role of ['editor','player']){
    assert.equal((await post('sync',cookies.player,JSON.stringify({role,action:{op:'advance'}}))).status,403);
  }
  globalThis.addEventListener=()=>{};
  function client(role){
    let live,menu,submit;
    const root={dataset:{}};
    const game=createPlateGame(null,{sharedJungleGround:hub=>live?.register(sharedJungleWorld(hub))??sharedJungleWorld(hub),
      composeWorldLayout:base=>live?.compose(base)??base});
    const ctx={show:data=>{menu=data;},currentVisit:()=>()=>true,edit:(_label,_value,fn)=>{submit=fn;}};
    live=joinLevelOne({role,game,root,devices:PLATE_DEVICES,library:createPieceLibrary(PLATE_DEVICES),
      toast:v=>notices.push(v),park(){},release(){},open:()=>ctx,close(){},active:()=>true});
    game.start();
    const c={game,live,root,draw(){
      const frame=live.view(game.getState());
      live.drawn(live.monitor(frame)??frame);
      return arrivalBank(frame)[0].x;
    },solid:()=>game.getState().map.space.solids.some(s=>s.deviceId==='arrival-atlas'),
    press(id){const item=menu.items.find(i=>i.id===id);assert.ok(item,JSON.stringify(menu));item.run();},
    move(){submit('421 -6590 20 s9-tee-01-005');},menu:()=>menu};
    clients.push(c);
    live.connect(role==='editor'?'Host':'Pilot');
    return c;
  }
  const host=client('editor'),player=client('player');
  async function check(active,draft,x){
    for(let n=0;n<100;n++){
      if(clients.every(c=>c.draw()===x&&c.root.dataset.liveRevision===String(active)&&
        c.root.dataset.livePreview===String(draft)))return;
      await wait(30);
    }
    assert.fail(JSON.stringify([notices,host.menu(),clients.map(c=>c.root.dataset)]));
  }
  await check(0,0,401);
  host.live.commands();
  host.press('mode');
  host.live.commands();
  player.game.press('forward');
  for(let i=0;i<8;i++)player.game.step();
  player.game.clearInput();
  assert.notEqual(player.game.getState().actor.z,host.game.getState().actor.z);
  const poses=clients.map(c=>structuredClone(c.game.getState().actor));
  host.press('layout');host.press('cabinet-0');host.press('position');host.move();
  await check(0,1,421);
  assert.deepEqual(clients.map(c=>c.solid()),[false,false]);
  host.press('stage');
  async function cycle(){
    for(let n=0;n<100&&!host.menu().items.some(i=>i.id==='cycle');n++)await wait(20);
    host.press('cycle');
  }
  await cycle();
  await check(1,1,421);
  assert.deepEqual(clients.map(c=>c.solid()),[true,true]);
  host.press('undo');
  await check(1,0,401);
  assert.deepEqual(clients.map(c=>c.solid()),[true,true]);
  await cycle();
  await check(0,0,401);
  assert.deepEqual(clients.map(c=>c.solid()),[false,false]);
  assert.deepEqual(clients.map(c=>c.game.getState().actor),poses);
  const saved=openLevelRevisions(state).snapshot();
  assert.equal(saved.previous,1);
  assert.equal(saved.active.source.revision,0);
});
