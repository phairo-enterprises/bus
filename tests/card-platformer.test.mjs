import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import {mkdtemp,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCardApi} from '../local-world/cards/server.mjs';
import {openMatch,originalTourCardJournal} from '../local-world/cards/match.mjs';

test('two private card seats restore and continue the original 28-frame replay',async()=>{
  const dir=await realpath(await mkdtemp(join(tmpdir(),'card-platformer-'))),seats={};
  let server,api,origin;
  async function start(){
    server=createServer((req,res)=>api.handle(req,res));
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
    api=createCardApi({dataDir:dir,origin});
  }
  async function stop(){await new Promise(resolve=>server.close(resolve));await api.close();}
  async function request(id,kind,body={},expected=200,visit){
    const player=seats[id]??={visit:randomUUID(),playId:randomUUID()};
    const response=await fetch(origin+'/api/cards/'+kind,{method:'POST',headers:{origin,'Content-Type':'application/json',
      'X-Card-Visit':visit??player.visit,...(player.cookie?{cookie:player.cookie}:{})},
      body:JSON.stringify({...(kind.startsWith('smb-')?{playId:player.playId}:{}),...body})});
    if(response.headers.has('set-cookie'))player.cookie=response.headers.get('set-cookie').split(';')[0];
    const reply=await response.json();assert.equal(response.status,expected,JSON.stringify(reply).slice(0,300));return reply;
  }
  const input=(tick,controls={})=>({tick,requestId:randomUUID(),confirm:true,controls:{left:false,right:true,jump:false,run:true,...controls}});
  await start();
  try{
    for(const who of ['a','b','guest'])await request(who,'enter');
    const card=await request('a','create');await request('b','join',{invitation:card.invitation});
    await request('guest','smb-enter',{},403);
    const a=await request('a','smb-enter',{checkpoint:'original-28'});
    assert.equal(a.stateHash,'sha256:d037503f93878397f37b8fdd210fda83de43a1a6c6268d4fbd2a2ecebd4ef6f2');
    assert.equal(a.observer.tick,'28');assert.equal(a.observer.strawman.actorId,'a');
    assert.ok(!('state' in a || 'frames' in a || 'sessionId' in a || 'choices' in a || 'profile' in a));
    const b=await request('b','smb-enter');
    assert.equal(b.observer.recipient,'b');assert.equal(b.observer.perception.projection.self.id,'b');
    const first=input('28'),second=input('28',{jump:true});
    const unbound=await request('a','smb-fingerprint',{enabled:false});
    assert.equal(unbound.observer.cabinetControl.fingerprint,false);
    assert.equal((await request('a','smb-fingerprint',{enabled:false})).observer.epoch,unbound.observer.epoch);
    await request('a','smb-fingerprint',{enabled:true});
    assert.equal((await request('a','smb-input',first)).waiting,true);
    assert.equal((await request('a','smb-input',first)).observer.tick,'28');
    const frame=await request('b','smb-input',second);assert.equal(frame.observer.tick,'29');
    assert.equal((await request('a','smb-input',first)).stateHash,frame.stateHash);
    await request('b','smb-input',first,409);
    await request('a','smb-input',{...first,controls:{...first.controls,left:true}},409);
    await request('a','smb-input',{...input('29'),seat:'b'},400);
    const oldPlayId=seats.a.playId;seats.a.playId=randomUUID();
    await request('a','smb-enter');await request('a','smb-leave',{playId:oldPlayId});
    await request('a','smb-enter',{playId:oldPlayId},409);
    assert.equal((await request('a','smb-state')).observer.tick,'29');
    const oldVisit=seats.b.visit;seats.b.visit=randomUUID();await request('b','enter');
    await request('b','smb-input',input('29'),409,oldVisit);
    const before=await request('a','smb-input',input('29'));assert.equal(before.observer.tick,'30');
    await stop();await start();
    seats.a.playId=randomUUID();const after=await request('a','smb-enter');
    assert.equal(after.observer.tick,'30');assert.equal(after.stateHash,before.stateHash);
    assert.equal((await request('a','smb-input',first)).observer.tick,'30');
    assert.equal((await request('a','session')).revision,card.revision);
    const choice=card.choices[0];
    const continued=await request('a','select',{requestId:randomUUID(),revision:card.revision,choiceId:choice.id});
    assert.equal(continued.revision,card.revision+1);
    assert.equal((await request('a','smb-state')).stateHash,after.stateHash);
    const archive=await api.exportPlatformer(card.matchId,join(dir,'private-replay'));
    assert.equal(archive.completedTick,'30');assert.equal(archive.stateHash,after.stateHash);
    const guestTable=await request('guest','create');
    await assert.rejects(api.importPlatformer(guestTable.matchId,archive.directory,'0'.repeat(64)));
    await api.importPlatformer(guestTable.matchId,archive.directory,archive.sha256);
    assert.equal((await request('guest','smb-enter')).stateHash,after.stateHash);
    await assert.rejects(api.importPlatformer(card.matchId,archive.directory,archive.sha256),/already has/);
    for(const [source,revision,tick,cardHash,smbHash] of [
      ['original-28',1,'28','sha256:d66f6960e7e780a16dfcee5bdb51c9d769124f0a00ad8ebc35c00cc96fa389ce',a.stateHash],
      ['continued-32',3,'32','sha256:7b637e1ffd3343a73271e554cceddea3917f1d80bd49943b20de3d2201baa695','sha256:9ef6b82c7ae2300b9c3eebab74b0147d0c9c70984e95d946ea7f8b2d37303be6']
    ]){
      await request(source,'enter');
      const paired=await request(source,'create',{checkpoint:source});
      assert.equal(paired.rulesVersion,'0.21.0-seer-decline-order-local');assert.equal(paired.revision,revision);
      assert.equal(openMatch(paired.matchId,originalTourCardJournal(paired.matchId,revision).map(item=>item.entry),true).verify().stateHash,cardHash);
      const opening=await request(source,'smb-enter');assert.equal(opening.observer.tick,tick);assert.equal(opening.stateHash,smbHash);
      const partner=source+'-partner';await request(partner,'enter');const peer=await request(partner,'join',{invitation:paired.invitation});
      if(revision===1){
        const reveal=peer.choices.find(choice=>choice.type==='ORDER_REVEAL');
        assert.equal((await request(partner,'select',{requestId:randomUUID(),revision,choiceId:reveal.id})).revision,2);
      }
      await stop();await start();
      assert.equal((await request(source,'session')).revision,revision===1?2:3);
      assert.equal((await request(source,'smb-enter')).stateHash,smbHash);
    }
  }finally{await stop();await rm(dir,{recursive:true,force:true});}
});
