import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {attestWorldObjective,chargePlateFee,currencyCommand,recordWorldObjective,spendPortalUses,worldCurrencyBalance} from '../spacetimedb/src/creator-currency.mjs';
import {attestGlobPlay,collectGlobSet,printGravyGlobs,recordGlobFunding} from '../spacetimedb/src/glob-service.mjs';
import {applyPlateParticipation} from '../spacetimedb/src/plate-participation.mjs';
import {createWorldSeat} from '../spacetimedb/src/world/authority.mjs';

function table(key,indices=[]){
  const rows=new Map(),t={insert(r){assert(!rows.has(r[key]));rows.set(r[key],{...r});return r;},iter:()=>rows.values()};
  t[key]={find:k=>rows.get(k),update(r){assert(rows.has(r[key]));rows.set(r[key],{...r});},delete:k=>rows.delete(k)};
  for(const i of indices)t[i]={filter:v=>[...rows.values()].filter(r=>r[i]===v)};
  return t;
}
function world(){
  const db={worldAdmission:table('sessionKey'),worldSeat:table('id'),globPlayer:table('owner'),creatorCurrency:table('id'),
    currencyWallet:table('id',['owner']),currencyObjective:table('id',['owner']),currencyReceipt:table('id'),currencyOffer:table('id'),
    currencyReward:table('id',['currency']),currencyClaim:table('id'),
    globFunding:table('reference',['available']),globReserve:table('key'),globCompletion:table('id',['pendingOwner']),
    globHumanProof:table('evidence'),globTrialEvidence:table('completionId'),serverDonation:table('reference')};
  let serial=0n;
  function join(letter){
    const owner=letter.repeat(64),session=randomUUID();serial++;
    const tx={db,env:{},timestamp:{microsSinceUnixEpoch:0n},sender:{toHexString:()=>owner}};
    db.worldAdmission.insert({sessionKey:owner+'/'+session,serial});db.worldSeat.insert({id:serial.toString(16).padStart(16,'0'),body:JSON.stringify({lastSeen:0})});
    return {owner,session,tx,act:(action,details={},request=randomUUID())=>currencyCommand(tx,session,JSON.stringify({action,...details,request}),printGravyGlobs)};
  }
  return {db,join};
}
test('printing, mining, exchange and spending preserve independent verified progress across retries',()=>{
  const {db,join}=world(),alice=join('a'),bob=join('b'),carol=join('c'),verifier=join('d');
  const issued=alice.act('create',{name:'Road reward',objective:'driving',units:'21',required:'5',reward:'7'});
  const id=issued.currency;assert(id);
  assert.equal(worldCurrencyBalance(db,alice.owner,id),0n);
  assert.equal(bob.act('print',{currency:id,units:'20'}).status,403);
  assert.equal(bob.act('mine',{currency:id}).code,'not_earned');
  const raw=JSON.stringify({owner:bob.owner,objective:'driving',proofId:'course-15',units:'15'});
  assert.equal(attestWorldObjective(bob.tx,raw).status,403);
  verifier.tx.env.WORLD_OBJECTIVE_VERIFIER=verifier.owner;
  assert(attestWorldObjective(verifier.tx,raw).ok);assert(attestWorldObjective(verifier.tx,raw).ok);
  const mine=randomUUID();assert.equal(bob.act('mine',{currency:id},mine).mined,'21');
  assert.equal(bob.act('mine',{currency:id},mine).mined,'21');assert.equal(bob.act('mine',{currency:id}).code,'not_earned');
  const point='portal.point.use';
  assert(recordWorldObjective(db,carol.owner,point,'crossing/1',1).ok);
  const offer=bob.act('offer',{give:id,giveUnits:'3',take:point,takeUnits:'1'}).offer;
  assert.equal(worldCurrencyBalance(db,bob.owner,id),18n);
  assert.equal(alice.act('accept',{offer}).code,'insufficient_balance');
  assert(carol.act('accept',{offer}).ok);assert.equal(carol.act('accept',{offer}).status,404);
  assert.equal(worldCurrencyBalance(db,bob.owner,point),1n);
  assert.equal(worldCurrencyBalance(db,carol.owner,id),3n);
  assert.equal(db.currencyObjective.id.find(JSON.stringify([bob.owner,point])),undefined);
  assert(spendPortalUses(db,bob.owner,{[point]:1},'one').ok);
  assert(spendPortalUses(db,bob.owner,{[point]:1},'one').ok);
  assert.equal(worldCurrencyBalance(db,bob.owner,point),0n);
  assert.equal(db.currencyObjective.id.find(JSON.stringify([carol.owner,point])).total,1n);
  const second=bob.act('offer',{give:id,giveUnits:'2',take:point,takeUnits:'2'}).offer;
  assert.equal(carol.act('cancel',{offer:second}).status,403);
  assert(bob.act('cancel',{offer:second}).ok);assert.equal(worldCurrencyBalance(db,bob.owner,id),18n);
  assert.equal(JSON.parse(JSON.stringify(alice.act('view'))).currencies[0].reserve,'0');
  assert.equal(bob.act('addObjective',{currency:id,objective:point,required:'1',reward:'2'}).status,403);
  assert(alice.act('addObjective',{currency:id,objective:point,required:'1',reward:'2'}).ok);
  assert(alice.act('print',{currency:id,units:'2'}).ok);
  assert.equal(bob.act('mine',{currency:id,objective:point}).code,'not_earned');
  assert.equal(carol.act('mine',{currency:id,objective:point}).mined,'2');
});
test('donations leave all game units untouched and World human proof releases a printed Glob lot once',()=>{
  const {db,join}=world(),issuer=join('a'),player=join('b'),witness=join('c');
  issuer.tx.env.GLOB_FUNDING_ISSUER=issuer.owner;
  assert.deepEqual(recordGlobFunding(issuer.tx,JSON.stringify({reference:'donation1',cashMinor:'5',currency:'USD',units:'9999',unitsPerSet:'9'})),{reference:'donation1',donation:true});
  assert.equal(db.globReserve.key.find(1),undefined);
  const id=player.owner+'/run';
  db.globCompletion.insert({id,nonce:'run',owner:player.owner,count:9,level:'safeside-jungle',steps:300n,humanEvidence:'',minedUnits:0n});
  issuer.tx.env.GLOB_PRINT_ISSUER=issuer.owner;
  assert.equal(issuer.act('printGlobs',{units:'20',reward:'2'}).unmined,'20');
  assert.equal(collectGlobSet(player.tx,player.session,id).status,'awaiting_human_proof');
  witness.tx.env.GLOB_PLAY_VERIFIER=witness.owner;
  const proof=JSON.stringify({completionId:id,evidence:'human-verifier/1'});
  assert.equal(attestGlobPlay(witness.tx,proof).minedUnits,'2');assert.equal(attestGlobPlay(witness.tx,proof).minedUnits,'2');
  assert.equal(db.globReserve.key.find(1).remaining,18n);
  assert.equal(db.currencyObjective.id.find(JSON.stringify([player.owner,'subgame-zero.all-globs'])).total,1n);
  const reward=issuer.act('create',{name:'Collection',objective:'subgame-zero.set',units:'5',required:'1',reward:'5'});
  assert.equal(player.act('mine',{currency:reward.currency,objective:'subgame-zero.all-globs'}).mined,'5');
  assert.equal(player.act('mine',{currency:reward.currency,objective:'subgame-zero.set'}).code,'not_earned');
  assert(chargePlateFee(db,player.owner,1,'name/1').ok);assert(chargePlateFee(db,player.owner,1,'name/1').ok);
  assert.equal(worldCurrencyBalance(db,player.owner,'gravy-globs'),1n);
  assert.equal(db.globPlayer.owner.find(player.owner).mined,1n);
});
test('shared city movement meters come from actual host steps, without counting a teleport or retry',()=>{
  const seat=createWorldSeat('s','Rider',0,{x:0,y:0,z:0}),catalog={version:0,support:{halo:2,gears:1},linkPlates:[]},units={walking:0,running:0};
  const travel=(mode,n)=>{units[mode]+=n;};
  const step=(at,command,retry=false)=>applyPlateParticipation(seat,{action:'',x:0,z:0,...command},at,retry,0,()=>catalog,travel);
  step(0,{action:'platePlay:halo'});step(0,{x:1});
  // Dash after one walking metre, then retry while still on the slab.
  for(let at=30;at<=570;at+=30)step(at,{x:1,plateMove:at===510?'dash':undefined});
  assert.ok(seat.plateRun);
  assert(units.walking>0);assert(units.running>0);
  const before={...units};step(570,{},true);step(570,{pose:{x:100000,z:100000,y:0}});
  assert.deepEqual(units,before);
});

test('coasting a grounded ball under clutch does not earn walking or running metres',()=>{
  const seat=createWorldSeat('clutch','Rider',0,{x:0,y:0,z:0}),catalog={version:0,support:{halo:2,gears:1},linkPlates:[]};
  const units={walking:0,running:0},travel=(mode,n)=>{units[mode]+=n;};
  const step=(at,command)=>applyPlateParticipation(seat,{action:'',x:0,z:0,...command},at,false,0,()=>catalog,travel);
  step(0,{action:'platePlay:halo'});step(0,{x:1});
  for(let at=30;at<510;at+=30)step(at,{x:1});
  step(510,{clutch:true});
  const start=seat.plateRun.body.x,before={...units},partial=seat.plateRun.walking;
  for(let at=540;at<=810;at+=30)step(at,{clutch:true});
  assert(seat.plateRun.body.x>start);assert.equal(seat.plateRun.walking,partial);assert.deepEqual(units,before);
});

test('holding the old approach past the edge ends the shared run before a late dash',()=>{
  const seat=createWorldSeat('late','Rider',0,{x:0,y:0,z:0}),catalog={version:0,support:{halo:2,gears:1},linkPlates:[]};
  const units={walking:0,running:0},travel=(mode,n)=>{units[mode]+=n;};
  const step=(at,command)=>applyPlateParticipation(seat,{action:'',x:0,z:0,...command},at,false,0,()=>catalog,travel);
  step(0,{action:'platePlay:halo'});step(0,{x:1});
  for(let at=30;at<=840;at+=30)step(at,{x:1});
  assert.ok(seat.plateRun);
  step(870,{x:1});
  assert.equal(seat.plateRun,undefined);
  const before={...units};
  assert.ok(before.walking>0);assert.equal(before.running,0);
  for(let at=900;at<=1500;at+=30)step(at,{x:1,plateMove:at===1200?'dash':undefined});
  assert.deepEqual(units,before);
});
