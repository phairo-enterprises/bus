import {archiveRoad} from './engine-game/campaign/archive-road.mjs';
import {worksRoute} from './engine-game/campaign/works-route.mjs';
import {measureGateRoute} from './engine-game/campaign/measure-gate-route.mjs';
import {kilnreachRoad} from './engine-game/campaign/kilnreach-road.mjs';
import {pumpWalk} from './engine-game/campaign/pump-walk.mjs';
import {outsideApproach} from './engine-game/campaign/outside-approach.mjs';
import {lowerSluicePage} from './engine-game/campaign/lower-sluice.mjs';
import {dryIntakePage} from './engine-game/campaign/dry-intake.mjs';
import {measureGateLocalScene} from './engine-game/campaign/measure-gate-local-scene.mjs';
import {presentCorvinOperation} from './engine-game/campaign/corvin-operation-scene.mjs';
import {presentRegionalScene,regionalJournal} from './engine-game/campaign/regional-journal.mjs';
import {previewCourseFinish} from './engine-game/campaign/course-preview.mjs';
import {previewFood} from './engine-game/campaign/food-preview.mjs';
import {footCoursePage} from "./engine-game/campaign/foot-course-page.mjs";
import {buriedPumpPage} from "./engine-game/campaign/buried-pump-page.mjs";
import {enrichArchiveCabinetScene} from './engine-game/campaign/archive-cabinet-scene.mjs';
import {archiveInvestigationLeads} from './engine-game/campaign/archive-investigation-leads.mjs';
import {worksJournal,worksJournalPage} from './engine-game/campaign/works-journal.mjs';
import {imperialWorksPage} from './engine-game/campaign/imperial-works-page.mjs';
import {barGuide} from './engine-game/campaign/sever/bar-guide.mjs';
import {reservoirWalk} from './engine-game/campaign/sever/reservoir-walk.mjs';
import {createMaintenanceCampaignSession} from './experiments/object-local-motion/maintenance-session.mjs';
import {nativeBarProps} from './engine-game/campaign/sever/native-bar-props.mjs';
const MAINTENANCE_REPLAY='hollow-soul-maintenance-replay.v1';
const barLocations={
  'campaign:shelter-gallery':['south notch','The north passage to the station remains open.'],
  'campaign:test-gallery':['low ledge','The floor controls still operate separately.'],
  'campaign:intake':['lower step','The main crossing remains open.']
};
import {regulatorReturn} from './engine-game/campaign/transfer/regulator-return.mjs';
import {createLoadedCampaignSession} from './experiments/object-local-motion/loaded-session.mjs';
import * as originalCycle from './engine-game/campaign/transfer/loaded-cycle.mjs';
import * as recoverableCycle from './engine-game/campaign/transfer/recoverable-cycle.mjs';
import {createRecoverableCampaignSession} from './experiments/object-local-motion/recoverable-session.mjs';
const RECOVERABLE_REPLAY='hollow-soul-transfer-recoverable-replay.v1';
const LOADED_REPLAY='hollow-soul-transfer-loaded-replay.v1';
import {createHandlingCampaignSession} from './experiments/object-local-motion/handling-session.mjs';
import {handlingText,handlingView} from './engine-game/campaign/transfer/handling.mjs';
const HANDLING_REPLAY='hollow-soul-transfer-handling-replay.v1';
import {regionalCampaignPage} from './engine-game/campaign/regional-page.mjs';
import {waterlineGuide} from './engine-game/campaign/waterline-guide.mjs';
import {nativeSledJournal} from './engine-game/campaign/test-floor/native-sled-scenes.mjs';
import { testFloorContent } from './engine-game/campaign/test-floor/content.mjs';
// Game entry for a caller that owns slot storage and supplies its starting profile.
import { createIntegratedCampaignSession } from './experiments/object-local-motion/campaign-session.mjs';
import { createExperimentalLongRouteSession } from './experiments/object-local-motion/long-route-session.mjs';
import { exampleLongRouteInputs } from './experiments/object-local-motion/example-long-route-bindings.mjs';
import { integratedCampaignInputs } from './engine-game/campaign/integrated-bindings.mjs';
import { getCampaignContent } from './engine-game/campaign/progression.mjs';
import { createReservoirCampaignSession } from './experiments/object-local-motion/reservoir-session.mjs';
import { reservoirCampaignInputs } from './engine-game/campaign/reservoir-bindings.mjs';
import { getCampaignContent as getReservoirContent } from './engine-game/campaign/reservoir-progression.mjs';
import { hashValue } from './engine-game/vendor/authority/state/hash-state.js';

import { readSampleGauge, labelGaugeActions } from './engine-game/campaign/sample-fixture/gauge.mjs';

import { createShelterCampaignSession } from './experiments/object-local-motion/shelter-session.mjs';

import { createTestFloorCampaignSession } from './experiments/object-local-motion/test-floor-session.mjs';

import { createFirsthandCampaignSession } from './experiments/object-local-motion/firsthand-session.mjs';
import { CAMPAIGN_EXTENSION as firsthandData } from './engine-game/campaign/data/firsthand-extension.mjs';
import { firsthandCampaignInputs } from './engine-game/campaign/firsthand-bindings.mjs';
import { getCampaignContent as getFirsthandContent } from './engine-game/campaign/firsthand-progression.mjs';

import { createInletCampaignSession } from './experiments/object-local-motion/inlet-session.mjs';
import { nativeInletScene } from './engine-game/campaign/public-inlet/native-inlet.mjs';

import {createTransferCampaignSession} from './experiments/object-local-motion/transfer-session.mjs';
import {neutralTransferInputs,transferPreparationHistory} from './engine-game/campaign/transfer/preparation.mjs';

import {createSurveyCampaignSession} from './experiments/object-local-motion/survey-session.mjs';
import {surveyActions,surveyContent,surveyLabel} from './engine-game/campaign/waterline-survey.mjs';

import {createDocketCampaignSession} from './experiments/object-local-motion/docket-session.mjs';
import {DOCKET_TYPES,docketContent,docketLabel} from './engine-game/campaign/docket/chapter.mjs';

const DOCKET_REPLAY='hollow-soul-waterline-docket-replay.v1';
const SURVEY_REPLAY = 'hollow-soul-waterline-survey-replay.v1';
const TRANSFER_REPLAY = 'hollow-soul-transfer-preparation-replay.v1';
const transferLabels = {
  INSPECT_TRANSFER_EQUIPMENT:'Inspect the transfer equipment at the rack',
  INSPECT_TRANSFER_RECEIVER:'Inspect the empty transfer receiver',
  ISOLATE_TRANSFER_RECEIVER:'Isolate the inspected receiver'
};
const INLET_REPLAY = 'hollow-soul-inlet-replay.v1';
const FIRSTHAND_REPLAY = 'hollow-soul-firsthand-replay.v1';
const TEST_FLOOR_REPLAY = 'hollow-soul-test-floor-replay.v1';
const SHELTER_REPLAY = 'hollow-soul-shelter-replay.v1';
const HIGHFOLD_REPLAY = 'reconstructed-integrated-campaign-replay.v1';
const RESERVOIR_REPLAY = 'reconstructed-reservoir-campaign-replay.v1';
const need = (condition, code) => { if (!condition) throw Error(code); };

function withContent(session, content) {
  return Object.freeze({
    ...session,
    getCampaignContent(interactionId = null) {
      const rules = session.getAcceptedState().rules;
      const page = content(rules, interactionId);
      return regionalCampaignPage(rules, session, page, interactionId);
    }
  });
}

export function openHollowSoulCampaign({ replay = null, matchId = replay?.matchId, ...profile } = {}) {
  const slot = matchId === undefined ? { replay } : { matchId, replay };
  if (replay?.schema === 'experimental-object-local-long-route-replay.v1') {
    return createExperimentalLongRouteSession({ ...exampleLongRouteInputs(profile), ...slot });
  }

  if (replay?.schema === HIGHFOLD_REPLAY) {
    return withContent(createIntegratedCampaignSession({ ...integratedCampaignInputs(profile), ...slot }), getCampaignContent);
  }
  need(replay === null || [RESERVOIR_REPLAY,SHELTER_REPLAY,TEST_FLOOR_REPLAY,FIRSTHAND_REPLAY,INLET_REPLAY,TRANSFER_REPLAY,SURVEY_REPLAY,DOCKET_REPLAY,HANDLING_REPLAY,LOADED_REPLAY,RECOVERABLE_REPLAY,MAINTENANCE_REPLAY].includes(replay.schema), 'CAMPAIGN_REPLAY_VERSION');
  const versions = { [RECOVERABLE_REPLAY]:createRecoverableCampaignSession, [LOADED_REPLAY]:createLoadedCampaignSession, [HANDLING_REPLAY]:createHandlingCampaignSession, [DOCKET_REPLAY]:createDocketCampaignSession, [SURVEY_REPLAY]:createSurveyCampaignSession, [TRANSFER_REPLAY]:createTransferCampaignSession, [INLET_REPLAY]:createInletCampaignSession, [FIRSTHAND_REPLAY]:createFirsthandCampaignSession, [RESERVOIR_REPLAY]:createReservoirCampaignSession, [SHELTER_REPLAY]:createShelterCampaignSession, [TEST_FLOOR_REPLAY]:createTestFloorCampaignSession };
  const create = versions[replay?.schema] ?? createMaintenanceCampaignSession;
  const maintenance = create === createMaintenanceCampaignSession;
  const recoverable = maintenance || create === createRecoverableCampaignSession;
  const {cycleLabels,cyclePage,cycleView}=recoverable?recoverableCycle:originalCycle;
  const loaded = recoverable || create === createLoadedCampaignSession;
  const handling = loaded || create === createHandlingCampaignSession;
  const docket = handling || create === createDocketCampaignSession;
  const survey = docket || create === createSurveyCampaignSession;
  const transfer = survey || create === createTransferCampaignSession;
  const inlet = transfer || create === createInletCampaignSession;
  const firsthand = inlet || create === createFirsthandCampaignSession;
  const usesSled = firsthand || create === createTestFloorCampaignSession;
  const readContent = firsthand ? getFirsthandContent : getReservoirContent;
  const inputs = transfer ? neutralTransferInputs : firsthand ? firsthandCampaignInputs : reservoirCampaignInputs;
  const content = usesSled ? (rules, id) => {
    if (loaded && (!id || Object.hasOwn(cycleLabels,id))) {
      const page=cyclePage(rules,id);
      if (id || (page && page.sequence>Math.max(rules.campaign.dialogueReceipts.at(-1)?.sequence??0,
          rules.waterlineWork.records.at(-1)?.sequence??0,rules.waterlineSurvey.at(-1)?.sequence??0,
          rules.regionalStory.records.at(-1)?.sequence??0,rules.publicInlet.outlet?.sequence??0,
          rules.transferPreparation.records.at(-1)?.sequence??0))) return page;
    }
    if (docket && (DOCKET_TYPES.includes(id) || (!id && rules.waterlineWork.records.length))) {
      const page=docketContent(rules,id);
      if (id || page.sequence>Math.max(rules.campaign.dialogueReceipts.at(-1)?.sequence??0,
          rules.publicInlet.outlet?.sequence??0,rules.transferPreparation.records.at(-1)?.sequence??0,
          rules.regionalStory.records.at(-1)?.sequence??0,rules.waterlineSurvey.at(-1)?.sequence??0)) return page;
    }
    if (survey && (surveyActions.includes(id) || (!id && rules.waterlineSurvey.length))) {
      const page = surveyContent(rules,id);
      if (id || page.sequence > Math.max(rules.campaign.dialogueReceipts.at(-1)?.sequence ?? 0,
          rules.publicInlet.outlet?.sequence ?? 0,rules.transferPreparation.records.at(-1)?.sequence ?? 0,
          rules.regionalStory.records.at(-1)?.sequence ?? 0)) return page;
    }
    if (handling && (!id || Object.hasOwn(handlingText,id))) {
      const rec=rules.transferPreparation.records.findLast(row=>(!id || row.type===id) && row.actorID===rules.bodies.avatar.id);
      if (rec && handlingText[rec.type] && (id || rec.sequence>Math.max(rules.campaign.dialogueReceipts.at(-1)?.sequence??0,rules.publicInlet.outlet?.sequence??0))) {
        const [label,text]=handlingText[rec.type];
        return {...rec,label,variant:rec.type,lines:[{speaker:'ACTION',text}]};
      }
    }
    const current = id ?? rules.campaign.dialogueReceipts.findLast(record => record.actorID === rules.bodies.avatar.id)?.interactionId;
    if (transfer && !id) {
      const latest = transferPreparationHistory(rules).at(-1);
      if (latest && latest.sequence > Math.max(rules.campaign.dialogueReceipts.at(-1)?.sequence ?? 0, rules.publicInlet.outlet?.sequence ?? 0)) {
        return {...latest,label:transferLabels[latest.type],variant:latest.type};
      }
    }
    if (inlet && !id && rules.publicInlet.outlet && rules.publicInlet.outlet.sequence >
        (rules.campaign.dialogueReceipts.at(-1)?.sequence ?? 0)) {
      const scene = nativeInletScene(rules);
      if (scene) return {...scene,actorID:rules.bodies.avatar.id,sequence:scene.causeSequence,variant:'gravity-fed-public-outlet',label:'Public outlet'};
    }
    const page = testFloorContent(readContent(rules, id), current);
    if (page && current === 'ISOLATE_TEST_FLOOR') {
      return {...page, lines:[...page.lines,
        {speaker:'HERO', text:'The sled still needs to be stopped and checked at its control.'}]};
    }
    return page;
  } : getReservoirContent;
  const game = withContent(create({ ...inputs(profile), ...slot }), content);
  const getSampleGauge = () => readSampleGauge(game.getAcceptedState().rules);
  return Object.freeze({
    ...game,
    getSampleGauge,
    ...(maintenance ? {getRegionalJournal:()=>regionalJournal(game.getAcceptedState().rules),
      getFoodPreview:()=>previewFood(game.getAcceptedState()),getArchiveInvestigationLeads:()=>archiveInvestigationLeads(game.getAcceptedState().rules),getReturnWorksJournal:()=>worksJournal(game.getAcceptedState().rules),getMaintenanceBars:()=>nativeBarProps(game.getAcceptedState().rules)} : {}),
    ...(loaded ? {getTransferLoadTest:()=>cycleView(game.getAcceptedState().rules)} : {}),
    ...(handling ? {getTransferCustody:()=>handlingView(game.getAcceptedState().rules)} : {}),
    getCampaignContent(interactionId = null) {
      let page = game.getCampaignContent(interactionId);
      if (maintenance && (!interactionId || interactionId==='LOWER_MAINTENANCE_BAR')) {
        const last=game.getAcceptedState().rules.maintenanceBars.records.at(-1);
        if(last && (!page || last.sequence>page.sequence)){
          const [where,observation]=barLocations[last.roomId];
          page={...last,variant:last.type,label:'Lower the bar across the '+where,
            lines:[{speaker:'OBSERVATION',text:'The bar is down across the '+where+'. '+observation}]};
        }
      }
      if (usesSled && (!interactionId || ['STOP_SLED','ADVANCE_SLED','VERIFY_SLED'].includes(interactionId))) {
        const rules = game.getAcceptedState().rules;
        const lastStroke = rules.testSled.records.at(-1);
        if (lastStroke && (interactionId || !page || lastStroke.sequence > page.sequence)) {
          const scene = nativeSledJournal(rules).findLast(row => !interactionId || row.interactionId === interactionId);
          if (scene && (!page || scene.sequence > page.sequence)) page = {...scene, variant:scene.interactionId};
        }
      }
      if (maintenance) {
        const rules = game.getAcceptedState().rules;
        page = imperialWorksPage(rules,page,interactionId);
        page = presentRegionalScene(rules,page);
        page = worksJournalPage(rules,page,interactionId);
        page = buriedPumpPage(rules,page,interactionId);
        page = footCoursePage(rules,page,interactionId,game.getAvailableContacts);
        page = enrichArchiveCabinetScene(rules,page);
        page = presentCorvinOperation(rules,page);
        if (!interactionId) {
          page = lowerSluicePage(rules,page,game.getAvailableContacts);
          page = dryIntakePage(rules,page,game.getAvailableContacts);
          if (!page?.route) {
            const lead = worksRoute(rules,game) || archiveRoad(rules,game) || measureGateRoute(rules,game);
            if (lead) page = {...(page ?? {label:"Measure Gate"}),route:lead,
              lines:[...(page?.lines ?? []),{speaker:"ROUTE",text:lead.text}]};
          }
          page = barGuide(rules,game,page);
          const local = measureGateLocalScene(rules);
          if (local) {
            const route = page?.route;
            return { ...local, label:'Measure Gate', context:'present-location',
              ...(route ? {route,lines:[...local.lines,{speaker:'ROUTE',text:route.text}]} : {}) };
          }
        }
        if (!interactionId && ['AF02','AF04','AF09'].includes(page?.sceneId)) {
          const leads = archiveInvestigationLeads(rules);
          if (leads.length) {
            const notes = leads.map(lead => {
              const place = lead.id === 'SPEAK_NELL' ? 'Highfold' : 'Quiet Station';
              const status = lead.status === 'followed-up' ? 'Conversation recorded' : 'Optional follow-up';
              return {speaker:'NOTEBOOK',text:status + ' · ' + place + ' · ' + lead.label};
            });
            page = {...page,lines:[...page.lines,...notes]};
          }
        }
      }
      if (!firsthand || interactionId || !page || page.route) return page;
      const rules = game.getAcceptedState().rules;
      const position=game.getAcceptedBodies().avatar.position;
      const route = (loaded && regulatorReturn(rules,position,game.getAvailableContacts,cycleView)) ||
        (maintenance && reservoirWalk(rules,position,game.getAvailableContacts,game.getAvailableInteractions)) ||
        waterlineGuide(rules,position,
        game.getAvailableContacts,game.getAvailableInteractions) ||
        (maintenance && (outsideApproach(rules,page,game) || kilnreachRoad(rules,page,game)));
      if (!route && maintenance) {
        const walk = pumpWalk(rules,page,game);
        if (walk) {
          const lines = page.lines.filter(line=>line.speaker!=='ROUTE');
          return {...page,route:walk,lines:[...lines,{speaker:'ROUTE',text:walk.text}]};
        }
      }
      if (!route) return page;
      return {...page,route,lines:[...page.lines,{speaker:'ROUTE',text:route.text}]};
    },
    getAvailableInteractions() {
      const options = labelGaugeActions(game.getAvailableInteractions(), getSampleGauge());
      return options.map(option => {
        if (maintenance && option.type==='FINISH_COURSE') {
          const preview = previewCourseFinish(game.getAcceptedState());
          if (preview.available) {
            const effect = preview.soulRole==='real' ? 'Hollow core stays the same' :
              'Hollow racing '+preview.racingBefore+' → '+preview.racingAfter+' · core after finish: '+preview.coreAfter;
            return {...option,preview,label:'Record the run · '+effect};
          }
        }
        if (maintenance && option.type==='USE_FOOD') {
          const preview = previewFood(game.getAcceptedState());
          const core = preview.soulRole==='real' ? 'hollow core stays the same' :
            'core after eating: '+preview.coreAfter;
          return {...option,preview,label:'Eat · HP '+preview.hpBefore+' → '+preview.hpAfter+
            ' · portions '+preview.portionsBefore+' → '+preview.portionsAfter+' · '+core};
        }
        if (maintenance && option.type==='LOWER_MAINTENANCE_BAR') return {...option,label:'Lower the bar across the '+barLocations[option.payload.objectId][0]};
        if (loaded && option.type === 'RESET_TRANSFER_LOADED_CYCLE') {
          const complete=cycleView(game.getAcceptedState().rules).phase==='completed';
          return {...option,label:complete?'Reset the control and record the completed test':recoverable?'Stop early and return the sled for another attempt':'Stop early (ends this test without a pass)'};
        }
        if (loaded && Object.hasOwn(cycleLabels,option.type)) return {...option,label:cycleLabels[option.type]};
        if (handling && option.type === 'PICKUP_TRANSFER_COMPONENT') {
          return {...option,label:'Lift the sealed assembly (closes the Preserve route)'};
        }
        if (handling && Object.hasOwn(handlingText,option.type)) return {...option,label:handlingText[option.type][0]};
        if (DOCKET_TYPES.includes(option.type)) return {...option,label:docketLabel(option.type)};
        if (surveyActions.includes(option.type)) return {...option,label:surveyLabel(option.type)};
        if (Object.hasOwn(transferLabels,option.type)) return {...option,label:transferLabels[option.type]};
        if (option.type === 'TRACE_INLET_JUNCTION') return {...option,label:'Trace the gravity-fed inlet junction'};
        if (option.type === 'OBSERVE_PUBLIC_OUTLET') return {...option,label:'Check the public outlet after isolation'};
        const id = option.payload?.interactionId;
        if (firsthand && (id === 'OBSERVE_TOVAN_ON_DUTY' || id === 'REPORT_TOVAN_ON_DUTY')) {
          return {...option, label:firsthandData.interactions.find(scene => scene.id === id).label};
        }
        if (option.type === 'STOP_SLED') return { ...option, label: 'Apply the sled stop' };
        if (option.type === 'ADVANCE_SLED') return { ...option, label: 'Monitor the stopping sled (' + game.getAcceptedState().rules.testSled.updates + '/10)' };
        if (option.type === 'VERIFY_SLED') return { ...option, label: 'Verify the settled return sled' };
        if (usesSled && option.payload?.interactionId === 'ISOLATE_TEST_FLOOR') return {...option, label:'Isolate power to the return sled'};
        if (option.type === 'TAKE_SHELTER_BRACE') return { ...option, label: 'Take the shelter brace from the rack' };
        if (option.type === 'PIN_SHELTER_BRACE') return { ...option, label: 'Pin the brace at the shelter return' };
        return option;
      });
    }
  });
}

/** Explicit same-profile upgrade. Validate the old authority first, then replay
 * every accepted action into the new version. No positions or story facts are
 * injected. Keep the source journal and this receipt with the upgraded slot. */
export function upgradeHollowSoulCampaign({ replay, ...profile } = {}) {
  need([HIGHFOLD_REPLAY,RESERVOIR_REPLAY,SHELTER_REPLAY,TEST_FLOOR_REPLAY,FIRSTHAND_REPLAY,INLET_REPLAY,TRANSFER_REPLAY,SURVEY_REPLAY,DOCKET_REPLAY,HANDLING_REPLAY,LOADED_REPLAY,RECOVERABLE_REPLAY].includes(replay?.schema), 'CAMPAIGN_UPGRADE_SOURCE_VERSION');
  const source = openHollowSoulCampaign({ ...profile, replay });
  const before = source.getAcceptedState();
  need([RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,TRANSFER_REPLAY,INLET_REPLAY,FIRSTHAND_REPLAY,TEST_FLOOR_REPLAY].includes(replay.schema) || !before.rules.campaign.records.some(r => r.interactionId === 'VERIFY_PRESERVE_CIRCUIT'), 'CAMPAIGN_UPGRADE_PRESERVE_ALREADY_VERIFIED');
  need([RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,TRANSFER_REPLAY,INLET_REPLAY,FIRSTHAND_REPLAY,TEST_FLOOR_REPLAY,SHELTER_REPLAY].includes(replay.schema) || !before.rules.campaign.records.some(r => r.interactionId === 'SECURE_SHELTER_RETURN'), 'CAMPAIGN_UPGRADE_SHELTER_ALREADY_SECURED');
  need(replay.schema !== HIGHFOLD_REPLAY || !before.rules.campaign.records.some(r => r.interactionId === 'TEST_SAFE_SAMPLE'), 'CAMPAIGN_UPGRADE_SAMPLE_ALREADY_TESTED');
  const target = openHollowSoulCampaign({ ...profile, matchId: replay.matchId });
  const ruleset = target.getAcceptedState().ruleset;
  for (const entry of replay.actions) {
    target.submit({ ...entry.action, rulesetId: ruleset.id, rulesetVersion: ruleset.version });
  }
  const gameplay = state => {
    const { ruleset: version, previousStateHash, rules, ...envelope } = state;
    const { bindingHash, waterlineWork, loadedCycle, maintenanceBars, ...retained } = rules;
    if ([RECOVERABLE_REPLAY,LOADED_REPLAY].includes(replay.schema)) retained.loadedCycle=loadedCycle;
    if ([RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY].includes(replay.schema)) retained.waterlineWork=waterlineWork;
    if (![RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY].includes(replay.schema)) delete retained.waterlineSurvey;
    if (![RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,TRANSFER_REPLAY].includes(replay.schema)) delete retained.transferPreparation;
    if (![RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,INLET_REPLAY,TRANSFER_REPLAY].includes(replay.schema)) delete retained.publicInlet;
    if (![RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,TRANSFER_REPLAY,INLET_REPLAY,FIRSTHAND_REPLAY,TEST_FLOOR_REPLAY].includes(replay.schema)) delete retained.testSled;
    if (![RECOVERABLE_REPLAY,LOADED_REPLAY,HANDLING_REPLAY,DOCKET_REPLAY,SURVEY_REPLAY,TRANSFER_REPLAY,INLET_REPLAY,FIRSTHAND_REPLAY,TEST_FLOOR_REPLAY,SHELTER_REPLAY].includes(replay.schema)) delete retained.shelterBrace;
    if (replay.schema === HIGHFOLD_REPLAY) delete retained.sampleFixture;
    return { ...envelope, rules: retained };
  };
  need(hashValue(gameplay(before)) === hashValue(gameplay(target.getAcceptedState())), 'CAMPAIGN_UPGRADE_STATE_MISMATCH');
  const candidate = target.exportReplay();
  need(candidate.actionSerial <= replay.actionSerial, 'CAMPAIGN_UPGRADE_SERIAL_MISMATCH');
  const { replayHash: ignored, ...body } = candidate;
  body.actionSerial = replay.actionSerial;
  const upgraded = { ...body, replayHash: hashValue(body) };
  const session = candidate.actionSerial === replay.actionSerial
    ? target
    : openHollowSoulCampaign({ ...profile, replay: upgraded });
  return Object.freeze({
    session,
    receipt: Object.freeze({
      schema: 'hollow-soul-campaign-upgrade.v1',
      sourceReplayHash: replay.replayHash,
      targetReplayHash: upgraded.replayHash,
      acceptedActions: replay.actions.length,
      actionSerial: replay.actionSerial,
      sourceVersion: replay.schema,
      targetVersion: MAINTENANCE_REPLAY
    })
  });
}
