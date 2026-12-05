import test from 'node:test';
import assert from 'node:assert/strict';
import {waterlineGuide} from './waterline-guide.mjs';

function fixture() {
  const actorID='recovery-avatar';
  return {bodies:{avatar:{id:actorID}},mode:'on-foot',resource:{units:8},travel:{avatar:{objectId:'campaign:highfold'}},
    campaign:{facts:[{actorID,fact:'PROVISIONAL_ROUTE_COMPLETE'}],records:[{actorID,interactionId:'COMMIT_PRESERVE'}]}};
}
test('a route belongs to its Preserve protagonist and follows their personal sighting',()=>{
  const r=fixture(),actorID=r.bodies.avatar.id,p={u:160,v:240};
  const read=()=>waterlineGuide(r,p,()=>[],()=>[{payload:{interactionId:'REPORT_TOVAN_ON_DUTY'}}]);
  assert.equal(read().heading,'south');
  r.campaign.facts.push({actorID:'other',fact:'SAW_TOVAN_ON_DUTY'});
  assert.equal(read().heading,'south');
  r.campaign.facts.push({actorID,fact:'SAW_TOVAN_ON_DUTY'});
  assert.equal(read().interactionId,'REPORT_TOVAN_ON_DUTY');
  r.campaign.records[0].actorID='other';
  assert.equal(read(),null);
  r.campaign.records[0].actorID=actorID;
  r.campaign.facts.push({actorID,fact:'REPORTED_TOVAN_ON_DUTY'});
  assert.equal(read(),null);
});
test('crossings require an offered contact and guidance parks the returning bike at the cairn',()=>{
  const r=fixture();
  r.travel.avatar.objectId='edge:G1R';
  r.mode='riding';
  const p={u:200,v:41};
  const guide=contacts=>waterlineGuide(r,p,()=>contacts,()=>[]);
  assert.equal(guide([]).command,'DISMOUNT');
  assert.equal(guide([{contactId:'G1R:from'}]).contact,'G1R:from');
  r.resource.units=0;
  assert.equal(guide([{contactId:'G1R:from'}]).command,'DISMOUNT');
  r.resource.units=8;
  r.travel.avatar.objectId='old-service:J0';
  r.campaign.facts.push({actorID:r.bodies.avatar.id,fact:'SAW_TOVAN_ON_DUTY'});
  assert.equal(waterlineGuide(r,{u:160,v:180},()=>[],()=>[]).command,'DISMOUNT');
});
