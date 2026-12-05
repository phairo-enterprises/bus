import test from 'node:test';
import assert from 'node:assert/strict';
import {openHollowSoulCampaign} from '../../campaign.mjs';
import {reachImperialJunction} from '../../experiments/object-local-motion/imperial-authority-test-fixture.mjs';

for(const soulRole of ['real','hollow']){
  test('The '+soulRole+' protagonist sees the actual cost and effect before eating',()=>{
    const profile={startProfile:'A',soulRole,matchId:'food-preview-'+soulRole};
    const game=openHollowSoulCampaign(profile);
    assert.equal(game.getFoodPreview().available,false);
    let afterMeal,save;
    const driver={...game,interact(type,options){
      if(type!=='USE_FOOD')return game.interact(type,options);
      const before=game.getAcceptedState(),preview=game.getFoodPreview();
      const offer=game.getAvailableInteractions().find(o=>o.type===type);
      assert.deepEqual(offer.preview,preview);
      assert.match(offer.label,/Eat · HP 2 → 3 · portions 3 → 2/);
      assert.deepEqual(game.getAcceptedState(),before);
      const receipt=game.interact(type,options);
      afterMeal=game.getAcceptedState();
      save=game.exportReplay();
      const resources=afterMeal.rules.playerResources,core=game.getCoreTaskSummary();
      assert.equal(resources.hp,preview.hpAfter);
      assert.equal(resources.remainingPortions,preview.portionsAfter);
      assert.equal(core.tasks.find(t=>t.taskID==='eating').count,preview.eatingAfter);
      assert.equal(preview.eatingAfter-preview.eatingBefore,soulRole==='hollow'?1:0);
      assert.equal(core.currentCoreTask?.taskID??null,preview.coreAfter);
      assert.equal(game.getAvailableInteractions().find(o=>o.type===type),undefined);
      return receipt;
    }};
    reachImperialJunction(driver,{exerciseEncounter:true});
    assert.ok(afterMeal);
    const reopened=openHollowSoulCampaign({...profile,replay:save});
    assert.deepEqual(reopened.getAcceptedState(),afterMeal);
    assert.equal(reopened.getFoodPreview().available,false);
    console.log(soulRole,'meal reopened at',afterMeal.revision);
  });
}
