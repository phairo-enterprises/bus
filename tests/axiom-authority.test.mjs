import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {axiomCommand} from '../spacetimedb/src/axiom-service.mjs';

const digest=text=>createHash('sha256').update(text).digest('hex');
function table(primary,{unique=[],indices=[]}={}){
  const rows=new Map(),clone=structuredClone;
  const t={insert(row){assert(!rows.has(row[primary]));rows.set(row[primary],clone(row));}};
  t[primary]={find:key=>rows.has(key)?clone(rows.get(key)):undefined,
    update(row){assert(rows.has(row[primary]));rows.set(row[primary],clone(row));},delete:key=>rows.delete(key)};
  for(const col of unique)t[col]={find:key=>[...rows.values()].filter(row=>row[col]===key).map(row=>clone(row))[0]};
  for(const col of indices)t[col]={filter:key=>[...rows.values()].filter(row=>row[col]===key).map(row=>clone(row))};
  return t;
}
function setup(){
  const db={worldAdmission:table('sessionKey'),worldSeat:table('id'),globPlayer:table('owner'),axiomEntry:table('id',{unique:['ordinal']}),
    axiomCatalog:table('id'),axiomEvidenceGroup:table('id'),axiomEvidenceMember:table('id'),axiomViewer:table('owner'),axiomRank:table('id',{indices:['group']}),
    axiomVisit:table('id'),axiomRequest:table('id'),axiomPart:table('id'),axiomHistory:table('id')};
  const env={};
  let count=0n;
  function join(letter,whole=0n){
    const owner=letter.repeat(64),session=randomUUID(),tx={db,env,timestamp:{microsSinceUnixEpoch:0n},sender:{toHexString:()=>owner}};
    const serial=++count;
    db.worldAdmission.insert({sessionKey:owner+'/'+session,serial});
    db.worldSeat.insert({id:serial.toString(16).padStart(16,'0'),body:'{"lastSeen":0}'});
    if(whole)db.globPlayer.insert({owner,balance:whole,sets:0n,mined:0n,latest:'',abilities:0});
    const call=(p,s=session)=>axiomCommand(tx,s,JSON.stringify(p),digest);
    return {owner,session,tx,call,act:(type,fields={})=>call({type,id:randomUUID(),...fields})};
  }
  function tariff(fixed='1'){
    env.NETWORK_COST_POLICY=JSON.stringify({id:'view-001',unit:'gravy-globs',decimals:3,rates:{spacetimedb:{fixed,requestBytes:'0',responseBytes:'0',executionUs:'0',energy:'0'}}});
  }
  return {db,join,env,tariff};
}
function submit(participant,title){
  const r=participant.act('category',{title,description:'A community-defined criterion.',subject:'Game reviews'});
  assert(r.ok);return r.receipt;
}

test('sender-bound support uses real fractional Gravy Globs, preserves private chains and settles retries once',()=>{
  const {db,join,tariff}=setup(),author=join('a'),viewer=join('b',1n),other=join('c');
  const first=submit(author,'Movement'),second=submit(author,'Camera');
  assert.equal(viewer.call({type:'summary'},author.session).status,401);
  assert.equal(author.act('subscribe',{targetId:first}).code,'self_support');
  const opaque=randomUUID(),packet={id:opaque,type:'view',actor:author.owner,targetId:first,viewCost:222};
  const initial=viewer.call(packet);
  assert.equal(initial.viewCost,null);
  assert.equal(viewer.act('subscribe',{targetId:first}).code,'gauge_declined');
  tariff();
  assert.deepEqual(viewer.call(packet),initial);
  const measured=viewer.act('view',{targetId:first});
  assert.equal(measured.viewCost,1);
  const already=viewer.act('view',{targetId:first});
  assert.equal(already.unchanged,true);assert.equal(already.receipt,measured.receipt);
  assert.equal(viewer.act('super',{id:already.receipt,targetId:first,amount:5}).code,'request_conflict');
  viewer.act('view',{targetId:second});
  const donation={id:randomUUID(),type:'super',targetId:first,amount:100};
  const paid=viewer.call(donation);
  assert.deepEqual(paid.settlement,{targetId:first,fee:'1',contribution:'100',decimals:3,recipient:author.owner});
  assert.deepEqual(viewer.call(donation),paid);
  assert.equal(other.call(donation).code,'request_conflict');
  assert.equal(viewer.call({...donation,amount:99}).code,'request_conflict');
  assert.equal(viewer.act('allocate',{targetId:first,amount:2}).code,'gauge_declined');
  assert(viewer.act('allocate',{targetId:first,amount:1}).ok);
  const own=viewer.call({type:'summary'}),pub=other.call({type:'summary'}),to=author.call({type:'summary'});
  assert.equal(own.viewer.available,898);
  assert.equal(own.viewer.redirectable,0);
  assert.equal(to.viewer.available,101);
  assert.equal(db.axiomCatalog.id.find(0).networkFees,'1');
  assert.equal(db.globPlayer.owner.find(viewer.owner).balance,0n);
  const lead=pub.categories.find(x=>x.id===first);
  assert.equal(lead.supporters,1);assert.equal(lead.rank,1);assert.equal(lead.selected,true);
  assert.equal(lead.viewingCostCovered,1);assert.equal(lead.donations,100);assert.equal(lead.redirected,1);
  assert(!JSON.stringify(pub).includes(viewer.owner));assert.deepEqual(pub.viewer.targets,[]);
  const history=viewer.call({type:'history'}),theirs=other.call({type:'history',owner:viewer.owner});
  assert.deepEqual(theirs.records,[]);assert.equal(history.records.length,5);
  let previous=null;
  for(const record of history.records){
    assert.equal(record.previous,previous);
    previous=digest(JSON.stringify(['wf-axiom-history/v1',viewer.owner,record.sequence,record.previous,record.payload]));
    assert.equal(record.hash,previous);
  }
  assert.equal(own.viewer.historyHead,previous);
  assert.equal(author.call({type:'history'}).records.filter(r=>r.payload.incoming).length,2);
  assert(!('description' in lead));assert.equal(other.call({type:'inspect',targetId:first}).code,'view_required');
  other.act('view',{targetId:first});
  const inspect=other.call({type:'inspect',targetId:first});
  assert.equal(inspect.entry.description,'A community-defined criterion.');
  assert(inspect.contributions.some(p=>p.receipt===paid.receipt&&p.kind==='donation'));
  viewer.tx.timestamp.microsSinceUnixEpoch=30000000n;
  assert.equal(viewer.call({type:'summary'}).status,401);
});

test('rank and ties span catalog pages; no-priced, variable or unpaid operations cannot create money',()=>{
  const {join,tariff,env}=setup(),author=join('a'),viewer=join('b'),third=join('c');
  const cats=Array.from({length:26},(_,i)=>submit(author,'Criterion '+i));
  tariff('0');
  const reviews=cats.slice(0,2).map((c,i)=>author.act('review',{subject:'World',title:'Review '+i,categoryId:c,description:'Observed movement.',timely:3,timeless:null}));
  assert(reviews.every(r=>r.ok));
  assert.equal(viewer.act('fund',{amount:999}).status,400);
  for(const cat of [cats[0],cats[25]]){viewer.act('view',{targetId:cat});assert(viewer.act('subscribe',{targetId:cat}).ok);}
  assert.equal(viewer.act('super',{targetId:cats[0],amount:1}).code,'gauge_declined');
  let first=viewer.call({type:'summary'}),second=viewer.call({type:'summary',offset:first.nextOffset});
  assert.equal(first.categories.length,24);assert.equal(first.categories[0].rank,1);assert.equal(second.categories[1].rank,1);
  third.act('view',{targetId:cats[25]});third.act('subscribe',{targetId:cats[25]});
  first=viewer.call({type:'summary'});
  assert.equal(first.categories[0].rank,2);assert.equal(first.categories[0].selected,false);
  assert.equal(viewer.call({type:'inspect',targetId:cats[25]}).entry.rank,1);
  const variable=JSON.parse(env.NETWORK_COST_POLICY);
  variable.rates.spacetimedb.responseBytes='1';env.NETWORK_COST_POLICY=JSON.stringify(variable);
  third.act('view',{targetId:cats[1]});assert.equal(third.act('subscribe',{targetId:cats[1]}).code,'gauge_declined');
});

test('fractional donations carry into the ordinary recipient wallet and exact tariffs survive a denomination change',()=>{
  const {join,db,env,tariff}=setup(),author=join('a'),viewer=join('b',2n);
  tariff('1');
  const cat=submit(author,'Network cost');
  const self=author.act('view',{targetId:cat});
  assert(self.unchanged);assert.equal(author.call({type:'inspect',targetId:cat}).visit,null);
  viewer.act('view',{targetId:cat});
  const previous=JSON.parse(env.NETWORK_COST_POLICY);
  previous.decimals=4;previous.rates.spacetimedb.fixed='12';env.NETWORK_COST_POLICY=JSON.stringify(previous);
  assert.equal(viewer.call({type:'summary'}).viewCost,null);
  const paid=viewer.act('super',{targetId:cat,amount:1100});assert(paid.ok);
  assert.equal(db.globPlayer.owner.find(author.owner).balance,1n);
  assert.equal(db.axiomViewer.owner.find(author.owner).change,'100');
  assert.equal(viewer.call({type:'summary'}).viewer.available,899);
  assert.equal(viewer.call({type:'inspect',targetId:cat}).visit.subscribed,true);
  assert.equal(author.call({type:'inspect',targetId:cat}).entry.authoredByViewer,true);
  const next=submit(author,'Second view');
  previous.rates.spacetimedb.fixed='20';env.NETWORK_COST_POLICY=JSON.stringify(previous);
  viewer.act('view',{targetId:next});assert.equal(viewer.call({type:'inspect',targetId:next}).visit.viewCost,2);
});
