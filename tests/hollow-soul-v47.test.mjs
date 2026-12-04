import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createV47Edition} from '../plate/hollow-soul-v47.js';

// Original v47 comparison supplied with its archive and source-file hashes.
// These exercise the cabinet against accepted-record fixtures, not a live authority.
const originalDialogue=JSON.parse(await readFile(new URL('./fixtures/crosswell-original-dialogue.json',import.meta.url),'utf8'));
const originalT1=JSON.parse(await readFile(new URL('./fixtures/crosswell-t1-inspection.json',import.meta.url),'utf8'));

const counter={type:'STORY_INTERACT',payload:{interactionId:'ASK_COUNTER'}};
const bits=value=>new Uint32Array(new Float32Array([value]).buffer)[0];
const makeBody=(id,x,y)=>({id,positionBits:{u:bits(x),v:bits(y)}});
const origin=10n**40n;
function chart(room) {
  const polygon=[{x:-8,z:-136},{x:8,z:-136},{x:8,z:-120},{x:-8,z:-120}];
  const vertices=polygon.map(({x,z})=>({x:String(origin+BigInt(x*1000)),y:'0',z:String(origin+BigInt(z*1000))}));
  return {origin:{x:String(origin),y:'0',z:String(origin)},unitsPerMeter:1000,
    records:[{objectId:room,topPolygon:polygon,vertices,triangles:[0,2,1,0,3,2]}]};
}
function fixture(waterline=false) {
  const room=waterline?'node:J0':'starter:A0';
  return {schema:'experimental-long-route-play.v1',remainingActions:4000,
    state:{revision:waterline?471:0,rules:{
      travel:{avatar:{objectId:room},bike:{objectId:waterline?room:'starter:A2'}},mode:waterline?'riding':'on-foot',
      bodies:{avatar:makeBody('recovery-avatar',200,waterline?23:-98),bike:makeBody('bike',100,waterline?-57:-114)},
      combat:{yawBits:bits(0)},bikeNavigation:{yawBits:bits(Math.PI/2)},resource:{units:waterline?24:160},
      pocket:{phase:'unentered'},encounter:{objectId:'node:R1I'},laneTrial:{activeAttemptId:null,attempts:[]},
      playerResources:{hp:3,maxHP:3,remainingPortions:3},regionalStory:{records:[]},imperialStory:{records:[]},
      returnWorks:{records:[],inspections:{}},returnRepair:{records:[]},serviceRoute:{records:[]},finalRelease:{}}},
    scenario:{combatObjectIds:['node:R1I'],avatarContactIds:[],bikeContactIds:['starter:AW:to']},
    contacts:waterline?[{objectId:'starter:AW',contactId:'starter:AW:to'}]:[],
    interactions:waterline?[{type:'DISMOUNT',payload:{bikeId:'bike'}}]:[counter],
    renderBindings:{bodies:{avatar:{offsetU:-200,offsetV:-30},bike:{offsetU:-100,offsetV:50}},
      imperialMarkers:[],machine:{stages:[]},returnWorksProjection:{cues:[]}}};
}

test('v47 maps original geometry without losing integer precision and shows only recorded dialogue',async()=>{
  const snap=fixture(), calls=[];
  const client=createV47Edition({edition:'crosswell',request:async(path,options)=>{
    calls.push([path,options]);
    if(path.endsWith('scene'))return chart('starter:A0');
    if(path.endsWith('state'))return snap;
    const {requestId,expectedRevision,type,payload}=options.body;
    assert.deepEqual([expectedRevision,type,payload],[0,counter.type,counter.payload]);
    if(calls.filter(([p])=>p.endsWith('action')).length===1)throw Error('Lost response');
    snap.state.revision=1;
    snap.state.rules.regionalStory.records.push({interactionId:'ASK_COUNTER',sequence:1,actorID:'recovery-avatar',
      actionID:requestId,variant:'first'});
    return {...snap,accepted:true,duplicate:true,receipt:{actionId:requestId,revision:1}};
  }});
  const start=await client.open(), floor=start.exploreFloor(start,8,430);
  assert.deepEqual(start.avatar,{name:'recovery-avatar',x:200,y:-98,facing:0});
  assert.deepEqual(floor.vertices,[[0,-430,128],[128,-430,128],[128,-430,0],[0,-430,0]]);
  assert.deepEqual(start.records,[]);
  assert.equal(start.editionActions.find(a=>a.action==='interact').label,'Ask at the counter');
  await assert.rejects(client.input('interact'),/Lost response/);
  const accepted=await client.retry();
  assert.deepEqual(calls.at(-1),calls.at(-2));
  assert.equal(accepted.records[0].id,'ASK_COUNTER');
  assert.equal(accepted.conversation.lines.at(-1).text,'Waterline first. Kilnreach, if the mill road opens.');
  assert.equal((await client.open()).records.length,1);
  assert.equal(calls.filter(([path])=>path.endsWith('scene')).length,1);
});

test('Waterline uses its own slot, original bike coordinates and heading, and accepted contact ID',async()=>{
  const snap=fixture(true);
  const client=createV47Edition({edition:'waterline',request:async(path,options)=>{
    assert.ok(path.startsWith('v47/waterline/api/'));
    if(path.endsWith('scene'))return chart('node:J0');
    if(path.endsWith('state'))return snap;
    const command=options.body;
    assert.deepEqual([command.type,command.expectedRevision,command.payload],['HANDOFF_CONTACT',471,{contactId:'starter:AW:to'}]);
    return {...snap,state:{...snap.state,revision:472},accepted:true,receipt:{actionId:command.requestId,revision:472}};
  }});
  const opened=await client.open();
  assert.equal(opened.mode,'riding');
  assert.equal(opened.room,'node:J0');
  assert.deepEqual(opened.bike,{x:200,y:23,room:'node:J0'});
  assert.equal(opened.avatar.facing,Math.fround(Math.PI/2));
  assert.equal(opened.resourceUnits,24);
  await assert.rejects(client.input('cross:invented'),/unavailable/);
  assert.equal((await client.input('cross:starter:AW:to')).revision,472);
});

function storyClient(snap,apply,{loseFirstResponses=false,reply=value=>value}={}) {
  const calls=[],receipts=new Map();
  const client=createV47Edition({edition:'crosswell',request:async(path,options)=>{
    if(path.endsWith('scene'))return chart(snap.state.rules.travel.avatar.objectId);
    if(path.endsWith('state'))return structuredClone(snap);
    const command=structuredClone(options.body),duplicate=receipts.has(command.requestId);
    calls.push(command);
    if(!duplicate) {
      assert.equal(command.expectedRevision,snap.state.revision);
      apply(command,++snap.state.revision);
      receipts.set(command.requestId,{actionId:command.requestId,revision:snap.state.revision});
      if(loseFirstResponses)throw Error('Lost accepted response');
    }
    return reply({...structuredClone(snap),accepted:true,duplicate,receipt:receipts.get(command.requestId)},command);
  }});
  return {client,calls};
}

// Narrow adapter fixtures use the original donor's actual record/receipt fields.
// The matched native campaign reaches the diagnostic stroke at 4031, jaw v=.5;
// HOLD at 4082 resets that same jaw to v=1.75. No authority is created by these fixtures.
function t1Client(options) {
  const snap=fixture(),rules=snap.state.rules,actorID='recovery-avatar';
  snap.state.revision=3918;
  rules.travel.avatar.objectId='works:O0';
  rules.bodies.avatar=makeBody(actorID,244,164);
  const request={type:'REQUEST_RETURN_WORKS',sequence:3887,actorID,actionID:'t1-admission',condition:'intact',knowledgeBranch:'no-clue'};
  rules.returnWorks={actorID,request,records:[request],inspections:{intact:null,damaged:null},
    piece:{condition:'intact'},phase:'initial',cycle:{updates:[]}};
  rules.returnRepair={actorID,records:[],t1Placement:'tray',t2:{placement:'rack'},cycles:[],inspections:{returns:[]},
    diagnosticReceipt:null,jaw:{body:makeBody('return-works-receiving-jaw',0,1.75)}};
  const works=rules.returnWorks,repair=rules.returnRepair;
  const inspection={type:'INSPECT_RETURN_PIECE',payload:{pieceId:'return-works-T1'}};
  snap.interactions=[inspection];
  function cause(type,sequence,actionID){return {type,sequence,actionID,actorID};}
  const fixtureClient=storyClient(snap,(command,sequence)=>{
    if(command.type==='INSPECT_RETURN_PIECE') {
      assert.deepEqual(command.payload,inspection.payload);
      if(!works.inspections[works.piece.condition]) {
        const record={...cause(command.type,sequence,command.requestId),payload:command.payload,
          condition:works.piece.condition,knowledgeBranch:null};
        works.inspections[works.piece.condition]=record;
        works.records.push(record);
      }
    }else {
      assert.equal(command.type,'STORE_DAMAGED_T1');
      repair.records.push({...cause(command.type,sequence,command.requestId),receipt:null});
      repair.t1Placement='rack';
      snap.interactions=[];
    }
  },options);
  return {...fixtureClient,snap,rules,
    damage(){
      snap.state.revision=4045;works.piece.condition='damaged';works.phase='returned';
      repair.diagnosticReceipt={pieceId:'return-works-T1',plateContact:true,
        jawBeforeBits:{u:bits(0),v:bits(1.75)},jawAfterBits:{u:bits(0),v:bits(.5)}};
      repair.jaw.body.positionBits=structuredClone(repair.diagnosticReceipt.jawAfterBits);
      repair.records.push({...cause('DIAGNOSTIC_RECEIVER_STROKE',4031,'t1-diagnostic'),receipt:structuredClone(repair.diagnosticReceipt)});
    },
    hold(){
      snap.state.revision=4116;
      const hold=cause('HOLD_RETURN_FEED',4082,'t1-hold');
      rules.serviceRoute.hold=hold;rules.serviceRoute.records.push(hold);
      repair.records.push({...hold,type:'RETRACT_RECEIVER_JAW',receipt:null});
      repair.jaw.body.positionBits=structuredClone(repair.diagnosticReceipt.jawBeforeBits);
      snap.interactions=[inspection,{type:'STORE_DAMAGED_T1',payload:{pieceId:'return-works-T1'}}];
    }
  };
}
const t1Rows=view=>view.records.filter(record=>record.id==='INSPECT_RETURN_PIECE');
const touchingT1=[...originalT1.dialogue.damagedBase,originalT1.dialogue.contact];
const retractedT1=[...originalT1.dialogue.damagedBase,originalT1.dialogue.retracted];
async function firstT1Inspections(f) {
  await f.client.open();const intact=await f.client.input('interact');
  f.damage();await f.client.open();const damaged=await f.client.input('interact');
  return {intact,damaged};
}

test('the first damaged T1 inspection and its offer include the original receiver diagnosis',async()=>{
  const f=t1Client();
  await f.client.open();
  const intact=await f.client.input('interact');
  assert.deepEqual(intact.conversation.lines,originalT1.dialogue.intact);
  f.damage();const offered=await f.client.open();
  assert.equal(offered.editionActions.find(a=>a.action==='interact').label,'Inspect T1 and receiver');
  const damaged=await f.client.input('interact');
  assert.deepEqual(damaged.conversation.lines,touchingT1);
  assert.equal(damaged.conversation.label,'Inspect T1 and receiver');
  assert.deepEqual(t1Rows(damaged).map(row=>[row.revision,row.lines]),[[3919,originalT1.dialogue.intact],[4046,touchingT1]]);
});

test('accepted T1 rereads speak from the live receiver state without earning another inspection row',async()=>{
  const f=t1Client();
  await f.client.open();const intact=await f.client.input('interact');
  const intactAgain=await f.client.input('interact');
  assert.deepEqual(intactAgain.conversation?.lines,originalT1.dialogue.intact);
  assert.deepEqual(t1Rows(intactAgain),t1Rows(intact));
  f.damage();await f.client.open();const damaged=await f.client.input('interact');
  const repeated=await f.client.input('interact');
  assert.deepEqual(repeated.conversation?.lines,touchingT1);
  assert.equal(repeated.conversation.actionId,f.calls.at(-1).requestId);
  assert.equal(repeated.conversation.revision,4047);
  assert.deepEqual(t1Rows(repeated),t1Rows(damaged));
  f.hold();await f.client.open();const retracted=await f.client.input('interact');
  assert.deepEqual(retracted.conversation?.lines,retractedT1);
  assert.equal(retracted.conversation.revision,4117);
  assert.deepEqual(t1Rows(retracted),t1Rows(damaged));
});

test('T1 journal entries retain their event-time facts through HOLD, storage and reopen',async()=>{
  const f=t1Client();await firstT1Inspections(f);
  f.hold();const held=await f.client.open();
  const expected=[[3919,originalT1.dialogue.intact],[4046,touchingT1]];
  assert.deepEqual(t1Rows(held).map(row=>[row.revision,row.lines]),expected);
  const inspected=await f.client.input('interact');
  const stored=await f.client.input('STORE_DAMAGED_T1:return-works-T1');
  assert.deepEqual(stored.conversation.lines,[originalT1.dialogue.storeAction]);
  assert.equal(stored.revision,4118);
  assert.equal(stored.editionActions.some(action=>action.action.startsWith('INSPECT_RETURN_PIECE')),false);
  const reopened=await f.client.open();
  assert.equal(reopened.conversation,undefined);
  assert.deepEqual(t1Rows(reopened),t1Rows(inspected));
  assert.deepEqual(t1Rows(reopened).map(row=>[row.revision,row.lines]),expected);
  await assert.rejects(f.client.input('INSPECT_RETURN_PIECE:return-works-T1'),/unavailable/);
});

test('lost T1 inspection responses retry the same accepted actions and keep both one-time observations',async()=>{
  const f=t1Client({loseFirstResponses:true});await f.client.open();
  await assert.rejects(f.client.input('interact'),/Lost accepted response/);
  const intact=await f.client.retry();
  assert.deepEqual(intact.conversation.lines,originalT1.dialogue.intact);
  assert.deepEqual(f.calls[0],f.calls[1]);
  f.damage();await f.client.open();
  await assert.rejects(f.client.input('interact'),/Lost accepted response/);
  const damaged=await f.client.retry();
  assert.deepEqual(damaged.conversation?.lines,touchingT1);
  assert.deepEqual(f.calls[2],f.calls[3]);
  await assert.rejects(f.client.input('interact'),/Lost accepted response/);
  const repeated=await f.client.retry();
  assert.deepEqual(repeated.conversation?.lines,touchingT1);
  assert.deepEqual(f.calls[4],f.calls[5]);
  assert.notEqual(f.calls[2].requestId,f.calls[4].requestId);
  assert.deepEqual(t1Rows(repeated),t1Rows(damaged));
  assert.equal(t1Rows(await f.client.open()).length,2);
});

test('a duplicated T1 receipt with newer accepted state uses that live state without rewriting the journal',async()=>{
  const f=t1Client();const {damaged}=await firstT1Inspections(f);
  let lost=true;
  const retryClient=storyClient(f.snap,()=>{}, {reply:value=>{
    if(lost){lost=false;throw Error('Lost accepted response');}
    return value;
  }});
  await retryClient.client.open();
  await assert.rejects(retryClient.client.input('interact'),/Lost accepted response/);
  f.hold();
  const duplicate=await retryClient.client.retry();
  assert.equal(duplicate.revision,4116);
  assert.equal(duplicate.conversation?.revision,4047);
  assert.deepEqual(duplicate.conversation?.lines,retractedT1);
  assert.deepEqual(t1Rows(duplicate),t1Rows(damaged));
  assert.deepEqual(retryClient.calls[0],retryClient.calls[1]);
});

test('a lost first intact inspection reply can describe later damage without creating its observation',async()=>{
  const f=t1Client({loseFirstResponses:true});await f.client.open();
  await assert.rejects(f.client.input('interact'),/Lost accepted response/);
  // Another client completes the ordinary cycle before the first reply is retried.
  // The damaged piece exists, but no damaged inspection has yet been accepted.
  f.damage();
  const repeatedReceipt=await f.client.retry();
  assert.equal(repeatedReceipt.revision,4045);
  assert.equal(repeatedReceipt.conversation.revision,3919);
  assert.deepEqual(repeatedReceipt.conversation.lines,touchingT1);
  assert.deepEqual(t1Rows(repeatedReceipt).map(row=>[row.revision,row.lines]),[[3919,originalT1.dialogue.intact]]);
  assert.equal(f.rules.returnWorks.inspections.damaged,null);
  assert.deepEqual(f.calls[0],f.calls[1]);
});

for(const fault of ['action identity','receipt revision','rejected action']) {
  test(`an inspection ${fault} mismatch cannot produce a response before a valid retry`,async()=>{
    let invalid=true;
    const f=t1Client({reply:value=>{
      if(!invalid)return value;
      invalid=false;
      if(fault==='rejected action')return {...value,accepted:false};
      return {...value,receipt:{...value.receipt,...(fault==='action identity'?{actionId:'other-action'}:{revision:value.receipt.revision+1})}};
    }});
    await f.client.open();
    await assert.rejects(f.client.input('interact'),/did not confirm/);
    const retried=await f.client.retry();
    assert.deepEqual(retried.conversation.lines,originalT1.dialogue.intact);
    assert.deepEqual(f.calls[0],f.calls[1]);
    assert.equal(t1Rows(retried).length,1);
  });
}

test('another actor cannot supply T1 journal observations or an accepted repeat response',async()=>{
  const f=t1Client();await firstT1Inspections(f);
  for(const record of f.rules.returnWorks.records)record.actorID='unplayed-counterpart';
  for(const record of f.rules.returnRepair.records)record.actorID='unplayed-counterpart';
  const opened=await f.client.open();
  assert.deepEqual(t1Rows(opened),[]);
  const repeated=await f.client.input('interact');
  assert.equal(repeated.conversation,undefined);
  assert.deepEqual(t1Rows(repeated),[]);
});

function daviClient(options) {
  const snap=fixture(),rules=snap.state.rules;
  snap.state.revision=originalDialogue.davi.receipt.arrivalRevision;
  rules.travel.avatar.objectId='works:P0';
  rules.bodies.avatar=makeBody('recovery-avatar',232,166);
  rules.returnWorks={request:null,records:[],inspections:{},piece:{condition:'intact'},phase:'initial',cycle:{updates:[]}};
  rules.returnRepair={records:[],t2:{placement:'rack'},cycles:[]};
  snap.interactions=[{type:'REQUEST_RETURN_WORKS',payload:{}}];
  return storyClient(snap,(command,sequence)=>{
    assert.equal(command.type,'REQUEST_RETURN_WORKS');
    if(!rules.returnWorks.request) {
      const record={type:command.type,sequence,actorID:rules.bodies.avatar.id,
        actionID:command.requestId,knowledgeBranch:'no-clue'};
      rules.returnWorks.request=record;
      rules.returnWorks.records.push(record);
    }
  },options);
}

test('a new Davi request returns the original repeat line without duplicating the admission journal',async()=>{
  const {client,calls}=daviClient();
  const opened=await client.open();
  assert.equal(opened.editionActions.find(a=>a.action==='interact').label,originalDialogue.davi.label);
  const first=await client.input('interact');
  assert.deepEqual(first.conversation.lines,originalDialogue.davi.firstResponseWithoutClue);
  assert.equal(first.records.length,1);
  const repeated=await client.input('interact');
  assert.deepEqual(repeated.conversation?.lines,originalDialogue.davi.repeatResponse);
  assert.equal(repeated.conversation.actionId,calls[1].requestId);
  assert.equal(repeated.conversation.revision,first.revision+1);
  assert.notEqual(calls[0].requestId,calls[1].requestId);
  assert.deepEqual(repeated.records,first.records);
  const reopened=await client.open();
  assert.deepEqual(reopened.records,first.records);
  assert.equal(reopened.conversation,undefined);
});

test('Davi transport retries preserve the first response and the later repeat request identities',async()=>{
  const {client,calls}=daviClient({loseFirstResponses:true});
  await client.open();
  await assert.rejects(client.input('interact'),/Lost accepted response/);
  const first=await client.retry();
  assert.deepEqual(first.conversation.lines,originalDialogue.davi.firstResponseWithoutClue);
  assert.deepEqual(calls[0],calls[1]);
  await assert.rejects(client.input('interact'),/Lost accepted response/);
  const repeated=await client.retry();
  assert.deepEqual(repeated.conversation?.lines,originalDialogue.davi.repeatResponse);
  assert.deepEqual(calls[2],calls[3]);
  assert.notEqual(calls[0].requestId,calls[2].requestId);
  assert.deepEqual(repeated.records,first.records);
  assert.deepEqual((await client.open()).records,first.records);
});

for(const comparison of originalDialogue.imperial.clientComparison.cases) {
  const {workApproach,type,payload,labelExpected,original:speakers}=comparison;
  test(`the ${workApproach} ${type} offer, accepted dialogue and reopened journal match the original`,async()=>{
    const snap=fixture(),rules=snap.state.rules,clue=originalDialogue.imperial.originalClues[workApproach];
    rules.imperialStory.workApproach=workApproach;
    rules.travel.avatar.objectId=clue.objectId;
    rules.bodies.avatar=makeBody('recovery-avatar',clue.anchor.u,clue.anchor.v);
    snap.interactions=[{type,payload}];
    // Another actor's records must not supply this actor's conversation or journal.
    rules.imperialStory.records.push({type,sequence:0,actorID:'other-avatar',actionID:'other-clue'});
    const {client,calls}=storyClient(snap,(command,sequence)=>{
      assert.deepEqual([command.type,command.payload],[type,payload]);
      const record={type,sequence,actorID:rules.bodies.avatar.id,actionID:command.requestId,workApproach,...payload};
      rules.imperialStory.records.push(record);
      if(type==='INSPECT_IMPERIAL_CLUE')rules.imperialStory.clue=record;
    });
    const opened=await client.open();
    assert.equal(opened.editionActions.find(a=>a.action==='interact').label,labelExpected);
    assert.deepEqual(opened.records,[]);
    const accepted=await client.input('interact');
    assert.equal(accepted.conversation.label,labelExpected);
    assert.deepEqual(accepted.conversation.lines.map(line=>line.speaker),speakers);
    if(type==='INSPECT_IMPERIAL_CLUE') {
      assert.equal(calls[0].payload.clueId,clue.id);
      assert.deepEqual(accepted.conversation.lines,clue.lines);
    }
    assert.equal(accepted.records.length,1);
    assert.equal(accepted.records[0].actionId,calls[0].requestId);
    assert.deepEqual((await client.open()).records,accepted.records);
  });
}

function archiveNoticeFixture({tovanConversationActionID=null, reply}={}) {
  const snap=fixture(), rules=snap.state.rules;
  snap.state.revision=4934;
  rules.travel.avatar.objectId='old-service:A0';
  const type='READ_ARCHIVE_NOTICE', payload={noticeId:'archive-N1'};
  snap.interactions=[{type,payload}];
  const result=storyClient(snap,(command,sequence)=>{
    assert.equal(command.type,type);
    assert.deepEqual(command.payload,payload);
    rules.finalRelease.notice??={type,payload,sequence,actorID:rules.bodies.avatar.id,
      actionID:command.requestId,tovanConversationActionID};
  },{reply});
  return {...result,snap};
}

for(const tovanConversationActionID of [null,'tovan-visit']) {
  test(`an accepted N1 reread displays the earned notice with Tovan visit ${Boolean(tovanConversationActionID)}`,async()=>{
    const {client,calls}=archiveNoticeFixture({tovanConversationActionID});
    await client.open();
    const first=await client.input('READ_ARCHIVE_NOTICE:archive-N1');
    const repeated=await client.input('READ_ARCHIVE_NOTICE:archive-N1');
    assert.deepEqual(first.conversation.lines.map(line=>line.speaker),
      tovanConversationActionID?['NOTICE N1','HERO','HERO']:['NOTICE N1','HERO']);
    assert.deepEqual(repeated.conversation,{...first.conversation,actionId:calls[1].requestId,revision:4936});
    assert.deepEqual(repeated.records,[first.conversation]);
    const reopened=await client.open();
    assert.equal(reopened.conversation,undefined);
    assert.deepEqual(reopened.records,repeated.records);
  });
}

test('a reread requires a confirmed receipt and a prior N1 owned by the actor',async()=>{
  let fault=null;
  const {client,snap}=archiveNoticeFixture({reply:value=>{
    if(fault==='rejected')return {...value,accepted:false};
    if(fault==='stale')return {...value,receipt:{...value.receipt,revision:value.receipt.revision-1}};
    return value;
  }});
  await client.open();
  const first=await client.input('interact');
  fault='rejected';
  await assert.rejects(client.input('interact'),/did not confirm/);
  fault='stale';
  await assert.rejects(client.retry(),/did not confirm/);
  fault=null;
  const retry=await client.retry();
  assert.deepEqual(retry.conversation.lines,first.conversation.lines);
  assert.deepEqual(retry.records,[first.conversation]);
  snap.state.rules.finalRelease.notice.actorID='other-avatar';
  await client.open();
  const other=await client.input('interact');
  assert.equal(other.conversation,undefined);
  assert.equal(other.records.length,0);
});
