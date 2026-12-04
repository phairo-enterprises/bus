import test from 'node:test';
import assert from 'node:assert/strict';
import {selectCampaignDialogue} from './reservoir-dialogue.mjs';

const actorID='recovery-avatar',otherID='unplayed-counterpart';
const sceneSequence=20;
function rules(notice=null) {
  return {
    bodies:{avatar:{id:actorID}},
    regionalStory:{records:[]},
    finalRelease:{notice},
    campaign:{
      facts:[{actorID,fact:'READ_CANCELLATION',actionID:'cancellation-own'}],
      records:[{actorID,interactionId:'READ_ARCHIVE_CANCELLATION',actionID:'cancellation-own',sequence:10}]
    }
  };
}
const speak=r=>selectCampaignDialogue(r,'SPEAK_CORVIN',sceneSequence);
const observation=(overrides={})=>({
  actorID,run:1,actionID:'sample-observed',sequence:12,level:8,remainingSource:8,
  capacity:8,cartridgeId:'candidate:reservoir-small-cartridge',
  conclusion:'bounded sample reached mark; no full-receiver proof',...overrides
});
const sample=r=>selectCampaignDialogue(r,'TEST_SAFE_SAMPLE',sceneSequence);

for(const [name,notice,corroborated] of [
  ['own prior',{actorID,sequence:5,actionID:'notice-own'},true],
  ['foreign prior',{actorID:otherID,sequence:5,actionID:'notice-other'},false],
  ['own future',{actorID,sequence:30,actionID:'notice-future'},false],
  ['same sequence',{actorID,sequence:sceneSequence,actionID:'notice-same'},false],
  ['absent',null,false]
]) {
  test('Corvin uses '+name+' notice evidence consistently',()=>{
    const r=rules(notice),before=structuredClone(r),content=speak(r);
    assert.equal(content.variant,corroborated?'records-corroborated':'narrow-admission');
    assert.deepEqual(content.evidence.filter(e=>e.fact==='READ_ARCHIVE_NOTICE'),
      corroborated?[{fact:'READ_ARCHIVE_NOTICE',actionID:notice.actionID}]:[]);
    assert.equal(content.lines[0].text,corroborated
      ?'I signed the relief. Then the replacement was canceled. I never reopened it.'
      :'I did not go back.');
    assert.deepEqual(r,before);
  });
}

test('a later notice leaves the earlier Corvin scene unchanged',()=>{
  const r=rules(),earlier=speak(r);
  r.finalRelease.notice={actorID,sequence:30,actionID:'notice-learned-later'};
  assert.deepEqual(speak(r),earlier);
  const later=selectCampaignDialogue(r,'SPEAK_CORVIN',31);
  assert.equal(later.variant,'records-corroborated');
  assert.deepEqual(later.evidence.find(e=>e.fact==='READ_ARCHIVE_NOTICE'),
    {fact:'READ_ARCHIVE_NOTICE',actionID:'notice-learned-later'});
});

test('an own notice alone cannot corroborate a foreign cancellation',()=>{
  const r=rules({actorID,sequence:5,actionID:'notice-own'});
  r.campaign.facts[0].actorID=otherID;
  r.campaign.records[0].actorID=otherID;
  assert.equal(speak(r).variant,'narrow-admission');
});

test('sample dialogue uses the actor-owned earlier observation and its recorded supply',()=>{
  const r=rules();
  r.sampleFixture={
    observations:[observation({actorID:otherID,sequence:2}),observation()],
    level:0,source:0,drained:16
  };
  const before=structuredClone(r),content=sample(r);
  assert.equal(content.causeSequence,12);
  assert.equal(content.variant,'local-observation');
  assert.equal(content.lines[0].text,'It held.');
  assert.equal(content.lines[1].text,'Sample limit reached. Supply remains outside the cartridge.');
  assert.equal(content.lines[2].text,'It cannot hold all of it here.');
  assert.match(content.lines[3].text,/Sample fixture only/);
  assert.match(content.presentationSource,/own prior sample observation/);
  assert.deepEqual(r,before);
});

for(const [name,fixture] of [
  ['no fixture',undefined],
  ['no observation',{observations:[]}],
  ['foreign observation',{observations:[observation({actorID:otherID})]}],
  ['future observation',{observations:[observation({sequence:30})]}],
  ['same-sequence observation',{observations:[observation({sequence:sceneSequence})]}]
]) {
  test('sample dialogue retains the original fallback with '+name,()=>{
    const r=rules();
    if(fixture!==undefined)r.sampleFixture=fixture;
    const content=sample(r);
    assert.deepEqual(content.lines,[{speaker:'HERO',text:'It cannot hold all of it here.'}]);
    assert.equal(Object.hasOwn(content,'causeSequence'),false);
    assert.equal(Object.hasOwn(content,'presentationSource'),false);
  });
}

test('a later sample observation does not rewrite earlier sample dialogue',()=>{
  const r=rules(),earlier=sample(r);
  r.sampleFixture={observations:[observation({sequence:30,remainingSource:0})]};
  assert.deepEqual(sample(r),earlier);
  const later=selectCampaignDialogue(r,'TEST_SAFE_SAMPLE',31);
  assert.equal(later.causeSequence,30);
  assert.equal(later.lines[1].text,'Sample limit reached. The finite sample supply is exhausted.');
});

test('sample evidence does not enrich an unrelated campaign scene',()=>{
  const r=rules({actorID,sequence:5,actionID:'notice-own'}),before=speak(r);
  r.sampleFixture={observations:[observation()]};
  assert.deepEqual(speak(r),before);
});
