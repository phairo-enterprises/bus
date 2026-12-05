/** Opt-in placement binding. Does not replace default unplaced extension.
 * Distinct control positions are not proof of a functioning hydraulic circuit. */
import {CAMPAIGN_EXTENSION} from './firsthand-extension.mjs';
import {CAMPAIGN_GEOMETRY_OBJECTS,CAMPAIGN_GEOMETRY_OFFSETS,CAMPAIGN_PLACEMENTS} from './geometry.mjs';
const placements = {
 ...CAMPAIGN_PLACEMENTS,
 OBSERVE_TOVAN_ON_DUTY: {objectId:'node:J0',anchorSpace:'avatar',anchor:{u:200,v:30}},
 REPORT_TOVAN_ON_DUTY: {objectId:'campaign:highfold',anchor:{u:0,v:0}}
};
const mechanismRooms={'archive-return':'campaign:valve','reservoir-test':'campaign:reservoir','public-feed':'campaign:public-gallery','test-floor-feed':'campaign:test-gallery','shelter-feed':'campaign:shelter-gallery','preserve-circuit':'campaign:regulator'};
export function createPlacedCampaignExtension(){return structuredClone({...CAMPAIGN_EXTENSION,schema:'reconstructed-campaign-extension.provisional-geometry.v1',status:'geometry candidate; circuit and authority integration pending',objects:CAMPAIGN_GEOMETRY_OBJECTS,offsets:CAMPAIGN_GEOMETRY_OFFSETS,mechanisms:CAMPAIGN_EXTENSION.mechanisms.map(m=>({...m,objectId:mechanismRooms[m.id]})),interactions:CAMPAIGN_EXTENSION.interactions.map(i=>({...i,...placements[i.id]}))});}
