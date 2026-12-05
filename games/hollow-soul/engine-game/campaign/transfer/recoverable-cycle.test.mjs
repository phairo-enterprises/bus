import test from 'node:test';
import assert from 'node:assert/strict';
import {cycleView,cycleOptions,cyclePage,validateCycle} from './recoverable-cycle.mjs';
import {openHollowSoulCampaign,upgradeHollowSoulCampaign} from '../../../campaign.mjs';
import {createLoadedCampaignSession} from '../../../experiments/object-local-motion/loaded-session.mjs';
import {neutralTransferInputs} from './preparation.mjs';
import {encodeLocalBody,decodeLocalBody} from '../../../experiments/object-local-motion/fp32-wire.mjs';

const start='START_TRANSFER_LOADED_CYCLE', advance='ADVANCE_TRANSFER_LOADED_CYCLE', reset='RESET_TRANSFER_LOADED_CYCLE';
const back='RETURN_TRANSFER_SLED', rearm='REARM_TRANSFER_TEST';
test('every interrupted stroke returns its remaining distance and retains the earlier attempt',()=>{
  const base=openHollowSoulCampaign().getAcceptedState().rules;
  for(let stop=0;stop<8;stop++){
    const r=structuredClone(base), actorID=r.bodies.avatar.id;
    r.travel.avatar.objectId='campaign:dry-exit';
    r.bodies.avatar=encodeLocalBody({...decodeLocalBody(r.bodies.avatar),position:{u:330,v:220}});
    r.transferPreparation={phase:'seated',ownerID:actorID,isolated:true,records:[
      {type:'SEAT_TRANSFER_COMPONENT',actionID:'seat',actorID,sequence:1}]};
    const use=type=>{
      assert.ok(cycleOptions(r).some(o=>o.type===type));
      const sequence=r.loadedCycle.length+2, actionID='test-'+sequence;
      r.loadedCycle.push({type,actorID,actionID,sequence});
      validateCycle(r,{logicalTime:sequence,lastActionId:actionID});
    };
    use(start);
    for(let i=0;i<stop;i++) use(advance);
    use(reset);
    const stopped=cyclePage(r,reset);
    const distance=stop<=4?stop:8-stop;
    for(let i=distance;i>0;i--){
      assert.equal(cycleView(r).positionHalfU,658+i);
      assert.deepEqual(cycleOptions(r).map(x=>x.type),[back]);
      use(back);
    }
    assert.deepEqual(cycleOptions(r).map(x=>x.type),[rearm]);
    use(rearm);
    assert.equal(cycleView(r).operatorID,null);
    assert.equal(cycleView(r).interruptedAttempts,1);
    assert.deepEqual(cyclePage(r,reset),stopped);
    use(start);
    for(let i=0;i<8;i++) use(advance);
    use(reset);
    assert.equal(cycleView(r).passed,true);
    assert.deepEqual(cycleOptions(r),[]);
  }
});
test('both prior loaded-test starts retain their histories through reopen and upgrade',()=>{
  for(const startProfile of ['A','B']){
    const profile={startProfile}, old=createLoadedCampaignSession({...neutralTransferInputs(profile),matchId:'recovery-'+startProfile});
    old.navigationUpdate({heading:'north',move:true,attack:false,defend:false});
    const replay=old.exportReplay();
    assert.deepEqual(openHollowSoulCampaign({...profile,replay}).exportReplay(),replay);
    const {session}=upgradeHollowSoulCampaign({...profile,replay});
    assert.deepEqual(session.getAcceptedState().rules.loadedCycle,old.getAcceptedState().rules.loadedCycle);
    assert.deepEqual(old.exportReplay(),replay);
  }
});
