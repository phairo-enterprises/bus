import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCardApi} from '../local-world/cards/server.mjs';
import {openMatch} from '../local-world/cards/match.mjs';
import {cardTableOrigin} from '../plate/card-table.js';

test('the cabinet uses the game site or the selected shared card host',()=>{
  const title='https://backupstrats.com';
  const launched=(url,server)=>({location:new URL(url),localStorage:{getItem:()=>server?
    JSON.stringify({server,database:'backup-strats-world'}):null}});
  assert.equal(cardTableOrigin(launched(title)),title);
  assert.equal(cardTableOrigin(launched(title+'/?local-world=1')),'http://127.0.0.1:3181');
  assert.equal(cardTableOrigin(launched(title,'http://localhost:3180')),'http://127.0.0.1:3181');
  assert.equal(cardTableOrigin(launched(title,'https://room.example')),'https://room.example');
  assert.equal(cardTableOrigin(launched(title,'http://room.example')),title);
  assert.equal(cardTableOrigin(launched('http://127.0.0.1:3181/')),'http://127.0.0.1:3181');
});

test('two private seats replay the full Check journal after a host restart',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'backup-strats-'));
  let api,origin,server;
  const cookies={},visits={},states={},receipts=[];
  async function start() {
    server=createServer((req,res)=>api.handle(req,res));
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    origin='http://127.0.0.1:'+server.address().port;
    api=createCardApi({origin,dataDir:dir});
  }
  async function stop() {await new Promise(resolve=>server.close(resolve));await api.close();}
  async function request(player,kind,body={},expected=200,visit=visits[player]) {
    const response=await fetch(origin+'/api/cards/'+kind,{method:'POST',headers:{'Content-Type':'application/json',origin,'x-card-visit':visit,
      ...(cookies[player]?{cookie:cookies[player]}:{})},body:JSON.stringify(body)});
    const cookie=response.headers.get('set-cookie');if(cookie) cookies[player]=cookie.split(';')[0];
    const result=await response.json();assert.equal(response.status,expected,JSON.stringify(result));
    if (response.ok) states[player]=result;
    return result;
  }
  async function choose(seat,type,payload={}) {
    const state=await request(seat,'session');
    const choice=state.choices.find(c=>c.type===type && JSON.stringify(c.payload)===JSON.stringify(payload));
    assert.ok(choice,'r'+state.revision+' '+type+' '+JSON.stringify(payload)+' in '+JSON.stringify(state.choices));
    const input={requestId:'http-full-'+(receipts.length+1),revision:state.revision,choiceId:choice.id};
    await request(seat,'select',input);
    receipts.push({seat,input});
  }
  const end=async seat=>{await choose(seat,'DECLINE_BONUS');await choose(seat,'END_TURN');};
  await start();
  try {
    for (const seat of ['a','b','visitor']) {visits[seat]=randomUUID();await request(seat,'enter');}
    const table=await request('a','create');
    const second=await request('b','join',{invitation:table.invitation});
    assert.equal(second.seat,'b');assert.equal(second.matchId,table.matchId);
    await request('visitor','join',{invitation:table.invitation},409);
    await choose('a','ORDER_REVEAL');
    const bMenu=await request('b','session');
    const bReveal=bMenu.choices.find(choice=>choice.type==='ORDER_REVEAL');
    const bInput={choiceId:bReveal.id,revision:bMenu.revision,requestId:'http-full-2'};
    await Promise.all([
      request('a','select',receipts[0].input),
      request('a','select',{...receipts[0].input,requestId:'stale-a'},409),
      request('b','select',bInput),
      request('b','select',bInput)
    ]);
    receipts.push({seat:'b',input:bInput});
    assert.equal((await request('b','session')).revision,2);
    await choose('b','DEAL_CANDIDATE_ONE');
    assert.equal(states.b.revision,4);
    await choose('b','ACCEPT_FIRST_WITH_BONUS');
    const privateView=await request('a','session');assert.equal(privateView.view.handCountsBySeat.b,6);
    assert.ok(!JSON.stringify(privateView).includes('b-n6'));
    await choose('a','DEAL_CANDIDATE_ONE');await choose('a','ACCEPT_FIRST_NO_BONUS');
    await choose('a','SETUP_PERSONAL_PILES');await choose('b','PLAY_FIRST_CENTRAL',{cardId:'b-n4'});await end('b');
    await choose('a','PLAY_NUMBERED',{cardId:'a-n4',pileId:'central'});await choose('a','DRAW_BONUS');
    await choose('a','KEEP_DRAWN',{cardId:'a-fusion-power'});assert.equal(states.a.revision,15);
    const parked=states.a;await stop();await start();
    assert.deepEqual(await request('a','session'),parked);
    const retired=visits.a;
    visits.a=randomUUID();
    assert.deepEqual(await request('a','enter'),parked);
    await request('a','select',{revision:parked.revision,requestId:'revoked-a',choiceId:parked.choices[0].id},409,retired);
    assert.deepEqual(await request('a','select',receipts[0].input,200,retired),{accepted:true,focused:false});
    await request('a','leave',{},200,retired);
    await request('a','enter',{},409,retired);
    assert.deepEqual(await request('a','session'),parked);
    await request('b','select',receipts[0].input,409);
    assert.deepEqual(await request('a','select',receipts[0].input),parked);
    await choose('a','RETURN_EXCESS_FUSION',{cardId:'a-fusion-vanilla'});await choose('a','END_TURN');
    await choose('b','PLAY_NUMBERED',{cardId:'b-n3',pileId:'central'});await end('b');
    await choose('a','DRAW_BEGINNING');await choose('a','KEEP_DRAWN',{cardId:'a-fusion-vanilla'});
    await choose('a','PLAY_NUMBERED',{cardId:'a-n3',pileId:'central'});await choose('a','DRAW_BONUS');
    await choose('a','KEEP_DRAWN',{cardId:'a-n6'});await choose('a','RETURN_EXCESS_FUSION',{cardId:'a-fusion-vanilla'});await choose('a','END_TURN');
    await choose('b','PLAY_NUMBERED',{cardId:'b-n2',pileId:'central'});await end('b');
    await choose('a','PLAY_NUMBERED',{cardId:'a-n6',pileId:'a-pile'});await end('a');
    await choose('b','PLAY_NUMBERED',{cardId:'b-n1',pileId:'central'});await end('b');
    await choose('a','PLAY_NUMBERED',{cardId:'a-n2',pileId:'central'});await end('a');
    await choose('b','PLAY_NUMBERED',{cardId:'b-n6',pileId:'a-pile'});await choose('b','DECLARE_CHECK');await end('b');
    await choose('a','PLAY_NUMBERED',{cardId:'a-n1',pileId:'central'});await end('a');
    await choose('b','PLAY_NUMBERED',{cardId:'b-n5',pileId:'a-pile'});
    assert.equal(receipts.length,45);assert.equal(states.b.revision,47);assert.equal(states.b.view.phase,'CHECK_WIN_TERMINAL');
    for (const {seat,input} of receipts) assert.equal((await request(seat,'select',input)).revision,47);
    const db=new DatabaseSync(join(dir,'tables.sqlite'),{readOnly:true});
    let entries;
    try {entries=db.prepare('SELECT entry FROM journal WHERE match_id=? ORDER BY revision').all(table.matchId).map(row=>JSON.parse(row.entry));}
    finally {db.close();}
    assert.equal(entries.length,47);assert.equal(entries.filter(row=>row.kind==='extension').length,2);
    const state=entries.at(-1).result.nextState;
    assert.equal(state.result.winnerSeatId,'b');
    assert.equal(new Set(Object.values(state.zones).flatMap(zone=>zone.cardIds)).size,86);
    const ownership=state=>Object.fromEntries(Object.entries(state.cards).map(([id,card])=>[id,card.ownerSeatId]));
    assert.deepEqual(ownership(state),ownership(entries[0].result.nextState));
    assert.deepEqual(openMatch(table.matchId,entries).verify(),{journalEntries:47,revision:47,stateHash:entries.at(-1).result.receipt.nextStateHash});
  } finally {await stop();await rm(dir,{recursive:true,force:true});}
});
test('the published title keeps its explicit local-host seat isolated from cookies and other origins',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'card-title-'));
  const title='https://backupstrats.com';
  let api;
  const host=createServer((req,res)=>api.handle(req,res));
  await new Promise(r=>host.listen(0,'127.0.0.1',r));
  const origin='http://127.0.0.1:'+host.address().port;
  const endpoint=origin+'/api/cards/';
  api=createCardApi({dataDir:dir,origin,titleOrigin:title});
  const visit=randomUUID();
  const secret=()=>randomUUID().replaceAll('-','')+randomUUID().replaceAll('-','');
  const post=(kind,player,site=title)=>fetch(endpoint+kind,{method:'POST',headers:{
    'Content-Type':'application/json',Origin:site,'X-Card-Visit':visit,...(player?{'X-Card-Player':player}:{})
  },body:'{}'});
  try {
    const preflight=await fetch(endpoint+'enter',{method:'OPTIONS',headers:{Origin:title,'Access-Control-Request-Method':'POST'}});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),title);
    const player=secret(),other=secret();
    assert.equal((await post('enter',null)).status,401);
    assert.equal((await post('enter',player,'https://example.invalid')).status,403);
    const entry=await post('enter',player);assert.equal(entry.headers.get('set-cookie'),null);
    assert.deepEqual(await entry.json(),{seat:null});
    const created=await (await post('create',player)).json();assert.equal(created.seat,'a');
    const outsider=await post('enter',other);assert.deepEqual(await outsider.json(),{seat:null});
    assert.equal((await (await post('session',player)).json()).matchId,created.matchId);
  }finally{
    await new Promise(r=>host.close(r));await api.close();await rm(dir,{recursive:true,force:true});
  }
});
